import * as THREE from 'three';
import { LOD, camDist2 } from '../render/Lod';
import { CULLED_LAYER } from '../render/PropCull';
import { aimBoneWorld, solveTwoBone, clamp, damp, lerp, smoothstep } from '../core/math';
import { F, addPose, blendPose, clipDrift, clipsReady, fixQuats, newPose, restPose, sampleAt, sampleTime, track, type ClipSetId, type Track } from './Clips';

/**
 * Procedural humanoid rig (README §5, §19).
 *
 * Bones are plain Object3Ds whose local -Y axis runs along the limb. Pose is
 * produced every frame by a procedural gait (phase-driven foot placement on
 * the real terrain) plus analytic two-bone IK for legs and arms. Upper-body
 * actions (bow draw, club swing, glide) are expressed as hand targets in
 * chest space, so the same rig drives the heroine and every Yaksha.
 */

export interface RigDims {
  scale: number;
  hipHeight: number;
  hipWidth: number;
  thigh: number;
  shin: number;
  ankle: number;
  spine: number;
  chest: number;
  neck: number;
  shoulderWidth: number;
  shoulderHeight: number;
  upperArm: number;
  foreArm: number;
}

export const HERO_DIMS: RigDims = {
  scale: 1, hipHeight: 0.93, hipWidth: 0.095, thigh: 0.43, shin: 0.42, ankle: 0.07,
  spine: 0.11, chest: 0.2, neck: 0.17, shoulderWidth: 0.165, shoulderHeight: 0.16, upperArm: 0.27, foreArm: 0.25,
};

export const YAKSHA_DIMS: RigDims = {
  scale: 1, hipHeight: 1.12, hipWidth: 0.1, thigh: 0.53, shin: 0.52, ankle: 0.07,
  spine: 0.13, chest: 0.24, neck: 0.16, shoulderWidth: 0.19, shoulderHeight: 0.2, upperArm: 0.33, foreArm: 0.31,
};

export type UpperMode = 'relaxed' | 'bow' | 'glide' | 'club' | 'throw' | 'bash' | 'climb' | 'melee';
/** Hero weapon moves (shared/weapons.ts SwingStyle). */
export type MeleeStyle = 'slash' | 'backslash' | 'thrust' | 'overhead' | 'spin' | 'slam' | 'throw';

export interface AnimInput {
  dt: number;
  /** Horizontal speed in m/s. */
  speed: number;
  /** Movement direction in body space (x right, z forward), normalised or zero. */
  moveX: number;
  moveZ: number;
  grounded: boolean;
  verticalVelocity: number;
  crouch: number;
  sprint: boolean;
  upper: UpperMode;
  /** Bow: 0..1 draw. Club/throw/bash: action phase 0..1 (0 = rest). */
  action: number;
  /** Club: 0 = rest, 1 = windup, 2 = strike, 3 = recover. */
  actionStage: number;
  aimPitch: number;
  lookYaw: number;
  /** Dodge roll progress 0..1 or -1. */
  roll: number;
  /** Death fall progress 0..1 (0 = alive). */
  fall: number;
  /** Hit flinch impulse 0..1. */
  flinch: number;
  /** Seated (driving): world-space hand targets on the handlebar/wheel. */
  seated: { handL: THREE.Vector3; handR: THREE.Vector3 } | null;
  /** Standing with both hands on something (world space): a musket being reloaded (V8). */
  hands?: { handL: THREE.Vector3; handR: THREE.Vector3 } | null;
  /** Social emote id (shared/emotes.ts) or -1, and seconds since it started. */
  emote: number;
  emoteT: number;
  groundAt: (x: number, z: number) => number;
  /** Melee: the move being played (action 0..1 runs through it) and when it lands. */
  melee?: MeleeStyle | null;
  hitAt?: number;
  /** Both hands on the weapon (spear, mace). */
  twoHanded?: boolean;
  /** Swan dive (leap of faith) 0..1: body pitched forward, arms spread. */
  dive?: number;
  /** Which way a dying body falls, body-relative (0 = backward, π/2 = toward its left, π = forward). */
  fallDir?: number;
  /** On a wall or vine (feet find holds), as opposed to hanging from a rope or ledge. */
  wall?: boolean;
  /** Something to turn the head toward (world space), or null (P1). */
  lookAt?: THREE.Vector3 | null;
  /** Keep to the procedural motion (e.g. a body pinned to a wall). */
  noClip?: boolean;
  /** Seen from its own eyes: the bow is held out to the left and lower, clear of the sight line. */
  firstPerson?: boolean;
  /** How this body dies (P2): an authored death, a topple, or a snap/crumple/launch. */
  deathKind?: 'clip' | 'topple' | 'crumple' | 'snap' | 'launch';
  /** Which way the last blow came from, body-relative (0 = from the front, π/2 = from its left). */
  hitDir?: number;
}

export function defaultAnimInput(groundAt: (x: number, z: number) => number): AnimInput {
  return {
    dt: 0, speed: 0, moveX: 0, moveZ: 1, grounded: true, verticalVelocity: 0, crouch: 0, sprint: false,
    upper: 'relaxed', action: 0, actionStage: 0, aimPitch: 0, lookYaw: 0, roll: -1, fall: 0, flinch: 0, seated: null, emote: -1, emoteT: 0, groundAt,
  };
}

const V = (): THREE.Vector3 => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _g = V(), _h = V();
const _up = new THREE.Vector3(0, 1, 0);
const _down = new THREE.Vector3(0, -1, 0);
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _m = new THREE.Matrix4();

export class Humanoid {
  /** Placed at the character's feet; yaw lives here. */
  readonly root = new THREE.Group();
  readonly fallRoot = new THREE.Group();
  readonly rollRoot = new THREE.Group();
  readonly hips = new THREE.Group();
  readonly spine = new THREE.Group();
  readonly chest = new THREE.Group();
  readonly neck = new THREE.Group();
  readonly head = new THREE.Group();
  readonly upperArmL = new THREE.Group();
  readonly foreArmL = new THREE.Group();
  readonly handL = new THREE.Group();
  readonly upperArmR = new THREE.Group();
  readonly foreArmR = new THREE.Group();
  readonly handR = new THREE.Group();
  readonly thighL = new THREE.Group();
  readonly shinL = new THREE.Group();
  readonly footL = new THREE.Group();
  readonly thighR = new THREE.Group();
  readonly shinR = new THREE.Group();
  readonly footR = new THREE.Group();
  /** Free socket oriented each frame (bow, club). Lives under root. */
  readonly socketL = new THREE.Group();
  readonly socketR = new THREE.Group();
  /** Meshes hidden in first-person view. */
  readonly headMeshes: THREE.Object3D[] = [];

  private phase = 0;
  private smoothSpeed = 0;
  private smoothCrouch = 0;
  private airBlend = 0;
  private bowBlend = 0;
  private glideBlend = 0;
  private emoteBlend = 0;
  private diveBlend = 0;
  private emoteId = -1;
  private emoteT = 0;
  private lean = 0;
  private time = 0;
  private rollPivot: number;
  /** The proportions the rig was built with (a character style rescales from these). */
  private readonly baseDims: RigDims;
  /** World-space foot locks for planted feet (reduces sliding). */
  readonly footWorld = [new THREE.Vector3(), new THREE.Vector3()];

  // --- Authored clips (P1) -----------------------------------------------------------------
  /** Baked clips this body follows ('human', 'ogre'), or null for procedural motion only. */
  clipSet: ClipSetId | null = null;
  /** The clip pose this frame, the set's rest pose, and scratch poses for blending. */
  private readonly cpose = newPose();
  private readonly crest = newPose();
  private readonly cA = newPose();
  private readonly cB = newPose();
  private readonly cC = newPose();
  private crestOk = false;
  /** How much the clip drives the body (fades in and out with the mode). */
  private clipW = 0;
  /** Scales the clip's foot travel so its stride matches the speed (no foot sliding). */
  private clipStride = 1;
  private lastStride = 0.62;
  private strafeX = 0;
  private clipMode: 'none' | 'loco' | 'death' = 'none';
  private hitT = -1;
  private hitName = 'hit';
  private lastFlinch = 0;
  private deathT = -1;
  private deathTrack: Track | null = null;
  private deathYaw = 0;
  /** Head turned toward something (smoothed). */
  private lookYawS = 0;
  private lookPitchS = 0;

  constructor(readonly dims: RigDims) {
    this.dims = { ...dims };
    this.baseDims = { ...dims };
    const d = this.dims;
    this.root.add(this.fallRoot);
    this.fallRoot.add(this.rollRoot);
    this.rollPivot = d.hipHeight * 0.55;
    this.rollRoot.position.y = this.rollPivot;
    this.rollRoot.add(this.hips);
    this.hips.position.y = d.hipHeight - this.rollPivot;
    this.hips.add(this.spine);
    this.spine.position.y = d.spine;
    this.spine.add(this.chest);
    this.chest.position.y = d.chest;
    this.chest.add(this.neck);
    this.neck.position.y = d.shoulderHeight + 0.02;
    this.neck.add(this.head);
    this.head.position.y = d.neck * 0.55;

    const arm = (sign: number, upper: THREE.Group, fore: THREE.Group, hand: THREE.Group): void => {
      this.chest.add(upper);
      upper.position.set(sign * d.shoulderWidth, d.shoulderHeight, -0.01);
      upper.add(fore);
      fore.position.y = -d.upperArm;
      fore.add(hand);
      hand.position.y = -d.foreArm;
    };
    arm(1, this.upperArmL, this.foreArmL, this.handL);
    arm(-1, this.upperArmR, this.foreArmR, this.handR);

    const leg = (sign: number, thigh: THREE.Group, shin: THREE.Group, foot: THREE.Group): void => {
      this.hips.add(thigh);
      thigh.position.set(sign * d.hipWidth, -0.04, 0);
      thigh.add(shin);
      shin.position.y = -d.thigh;
      shin.add(foot);
      foot.position.y = -d.shin;
    };
    leg(1, this.thighL, this.shinL, this.footL);
    leg(-1, this.thighR, this.shinR, this.footR);

    this.root.add(this.socketL);
    this.root.add(this.socketR);
    this.root.scale.setScalar(d.scale);
    this.root.userData.humanoid = this;
    // The skeleton in parent-first order (G24).
    const bones = new Set<THREE.Object3D>([this.fallRoot, this.rollRoot, this.hips, this.spine, this.chest, this.neck, this.head,
      this.upperArmL, this.foreArmL, this.handL, this.upperArmR, this.foreArmR, this.handR,
      this.thighL, this.shinL, this.footL, this.thighR, this.shinR, this.footR, this.socketL, this.socketR]);
    this.root.traverse((o) => { if (bones.has(o)) this.bones.push(o); });
  }

  private readonly bones: THREE.Object3D[] = [];
  /** Meshes whose shadows were switched off while far from the camera (G24). */
  private shadowless: THREE.Object3D[] | null = null;

  /** Does this character cast shadows right now (false when far from the camera)? */
  get castsShadows(): boolean {
    return this.shadowless === null;
  }

  /** May vanish entirely far from the camera (townsfolk; never enemies, allies or players). */
  cullable = false;
  /** 0 full, 1 without small details (eyes, brows, buckles), 2 not drawn at all (G24). */
  lodLevel: 0 | 1 | 2 = 0;

  /** Level of detail from the camera distance; returns false when the character isn't drawn (skip posing it). */
  private viewLod(): boolean {
    this.root.updateWorldMatrix(true, false);
    const e = this.root.matrixWorld.elements;
    const d2 = camDist2(e[12], e[13], e[14]);
    const s2 = this.dims.scale * this.dims.scale;
    const level = this.cullable && d2 > LOD.rigCull * LOD.rigCull * s2 ? 2 : d2 > LOD.rigDetail * LOD.rigDetail * s2 ? 1 : 0;
    if (level !== this.lodLevel) {
      this.lodLevel = level;
      this.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.userData.detail === undefined) {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          m.userData.detail = m.geometry.boundingSphere!.radius * Math.max(m.scale.x, m.scale.y, m.scale.z) < 0.07;
        }
        m.layers.set(level === 2 || (level === 1 && m.userData.detail) ? CULLED_LAYER : 0);
      });
    }
    this.shadowLod(d2);
    return level < 2;
  }

  /** A character is dozens of small meshes in the shadow pass: far away, drop them (G24). */
  private shadowLod(d2: number): void {
    const far = d2 > LOD.rigShadow * LOD.rigShadow;
    if (far && !this.shadowless) {
      const off: THREE.Object3D[] = [];
      this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.castShadow) { o.castShadow = false; off.push(o); } });
      this.shadowless = off;
    } else if (!far && this.shadowless) {
      for (const o of this.shadowless) o.castShadow = true;
      this.shadowless = null;
    }
  }

  /**
   * Refresh the skeleton's world matrices only (G24). IK in the middle of a
   * frame needs the bones, not the dozens of meshes riding on them; the
   * renderer brings those up to date once, when it draws.
   */
  updateBones(): void {
    this.root.updateWorldMatrix(true, false);
    for (const b of this.bones) {
      if (b.matrixAutoUpdate) b.updateMatrix();
      b.matrixWorld.multiplyMatrices(b.parent!.matrixWorld, b.matrix);
    }
  }

  /**
   * Restyle the skeleton (chunky characters): leg and arm lengths and the shoulder width as fractions
   * of what the rig was built with. The walk, the foot planting and the arm reach all follow, since
   * they read these lengths.
   */
  setProportions(leg: number, arm: number, shoulder: number): void {
    const b = this.baseDims, d = this.dims;
    d.thigh = b.thigh * leg;
    d.shin = b.shin * leg;
    d.upperArm = b.upperArm * arm;
    d.foreArm = b.foreArm * arm;
    d.shoulderWidth = b.shoulderWidth * shoulder;
    d.hipHeight = b.hipHeight - (b.thigh + b.shin) * (1 - leg);
    this.rollPivot = d.hipHeight * 0.55;
    this.rollRoot.position.y = this.rollPivot;
    this.hips.position.y = d.hipHeight - this.rollPivot;
    this.shinL.position.y = this.shinR.position.y = -d.thigh;
    this.footL.position.y = this.footR.position.y = -d.shin;
    this.foreArmL.position.y = this.foreArmR.position.y = -d.upperArm;
    this.handL.position.y = this.handR.position.y = -d.foreArm;
    this.upperArmL.position.x = d.shoulderWidth;
    this.upperArmR.position.x = -d.shoulderWidth;
  }

  /** The proportions the rig was built with. */
  get base(): Readonly<RigDims> {
    return this.baseDims;
  }

  /** Uniformly rescale the character (height slider, giants). */
  setScale(s: number): void {
    this.dims.scale = s;
    this.root.scale.setScalar(s);
  }

  /** Orient an object in world space: +Y along `up`, +Z toward `forward`. */
  orientSocket(socket: THREE.Object3D, pos: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3): void {
    _a.copy(up).normalize();
    _b.copy(forward).addScaledVector(_a, -forward.dot(_a));
    if (_b.lengthSq() < 1e-6) _b.set(0, 0, 1);
    _b.normalize();
    _c.crossVectors(_a, _b).normalize();
    _m.makeBasis(_c, _a, _b);
    _q.setFromRotationMatrix(_m);
    const parent = socket.parent!;
    parent.updateWorldMatrix(true, false);
    socket.position.copy(parent.worldToLocal(_d.copy(pos)));
    parent.getWorldQuaternion(socket.quaternion).invert().multiply(_q);
    socket.updateMatrixWorld(true);
  }

  update(inp: AnimInput): void {
    // Far townsfolk aren't drawn, so they aren't posed either (G24).
    if (!this.viewLod()) return;
    const d = this.dims;
    const dt = inp.dt;
    this.time += dt;
    const s = d.scale;
    const speed = inp.speed / s;
    this.smoothSpeed = damp(this.smoothSpeed, speed, 10, dt);
    this.smoothCrouch = damp(this.smoothCrouch, inp.crouch, 12, dt);
    this.airBlend = damp(this.airBlend, inp.grounded ? 0 : 1, inp.grounded ? 18 : 8, dt);
    this.bowBlend = damp(this.bowBlend, inp.upper === 'bow' ? 1 : 0, 14, dt);
    this.glideBlend = damp(this.glideBlend, inp.upper === 'glide' ? 1 : 0, 6, dt);

    const sp = this.smoothSpeed;
    const runF = smoothstep(1.5, 4.5, sp);
    const sprintF = smoothstep(5, 8, sp);
    const stride = lerp(0.62, 1.05, runF) + sprintF * 0.35;
    this.lastStride = stride;
    if (inp.grounded) this.phase += (Math.PI * sp) / Math.max(stride, 0.1) * dt;
    const moving = smoothstep(0.15, 0.8, sp);

    // Emotes blend out as soon as the character moves.
    if (inp.emote >= 0) {
      this.emoteId = inp.emote;
      this.emoteT = inp.emoteT;
    }
    this.emoteBlend = damp(this.emoteBlend, inp.emote >= 0 && !inp.seated ? 1 - moving : 0, 7, dt);
    const eb = this.emoteBlend;
    const et = this.emoteT;
    const em = eb > 0.001 ? this.emoteId : -1;

    // --- Root-level poses: death fall and dodge roll ---------------------------------------
    this.diveBlend = damp(this.diveBlend, inp.dive ?? 0, 6, dt);
    // Deaths topple away from the killing blow, with a little bounce as the body lands.
    const fd = inp.fallDir ?? 0;
    const topple = inp.fall * Math.PI * 0.5 + (inp.fall >= 1 ? 0 : Math.sin(inp.fall * Math.PI) * 0.08);
    this.fallRoot.rotation.x = -topple * Math.cos(fd) + this.diveBlend * 1.15;
    this.fallRoot.rotation.z = -topple * Math.sin(fd);
    this.fallRoot.position.y = Math.sin(inp.fall * Math.PI) * 0.15;
    this.rollRoot.rotation.x = inp.roll >= 0 ? inp.roll * Math.PI * 2 : 0;

    // --- Hips & spine ------------------------------------------------------------------------
    const bob = Math.abs(Math.sin(this.phase)) * lerp(0.025, 0.06, runF) * moving * (1 - this.airBlend);
    const breathe = Math.sin(this.time * 2.1) * 0.006;
    const rollTuck = inp.roll >= 0 ? Math.sin(inp.roll * Math.PI) * 0.35 : 0;
    let hipY = d.hipHeight - this.rollPivot - bob + breathe - this.smoothCrouch * 0.32 - rollTuck;

    // Lower the hips when a foot needs to reach lower ground (slopes).
    this.root.updateWorldMatrix(true, false);
    const rootPos = this.root.getWorldPosition(_e);
    const rootGround = rootPos.y;
    let minFoot = 0;
    for (const sign of [1, -1]) {
      _f.set(sign * d.hipWidth, 0, 0);
      this.root.localToWorld(_f);
      const g = (inp.groundAt(_f.x, _f.z) - rootGround) / s;
      minFoot = Math.min(minFoot, g);
    }
    hipY += Math.max(minFoot, -0.25) * (1 - this.airBlend);
    // Seated: the root is placed on the seat and the hips rest on it.
    if (inp.seated) hipY = 0.06 - this.rollPivot;
    // Emote body motion: cheering bounce, dance sway, resting crouch, the Ayubowan bow.
    let hipX = 0, hipYaw = 0, bow = 0, chestYaw = 0, headPitch = 0, headRoll = 0;
    if (em === 2) {
      hipY += Math.abs(Math.sin(et * 7)) * 0.05 * eb;
      headPitch = -0.25;
    } else if (em === 3) {
      hipY += (Math.abs(Math.sin(et * 5)) * 0.04 - 0.07) * eb;
      hipX = Math.sin(et * 5) * 0.06;
      hipYaw = Math.sin(et * 2.5) * 0.35;
      chestYaw = Math.sin(et * 2.5 + 1) * 0.25;
      headRoll = Math.sin(et * 5) * 0.12;
    } else if (em === 5) {
      hipY -= 0.36 * eb;
      bow = 0.18;
      headPitch = 0.15;
    } else if (em === 1) {
      bow = 0.38 * smoothstep(0.4, 1.0, et) * (1 - smoothstep(1.9, 2.5, et));
      headPitch = bow * 0.6;
    } else if (em === 0) {
      headRoll = 0.15;
    } else if (em === 4) {
      chestYaw = -0.2;
    } else if (em === 6) {
      // Sit: hips down onto the bench seat (0.53 m), leaning back a touch.
      hipY -= 0.39 * eb;
      bow = -0.06;
      headPitch = 0.05 + Math.sin(et * 0.7) * 0.05;
    } else if (em === 7) {
      // Chat: lively shoulders and a nodding, tilting head.
      chestYaw = Math.sin(et * 1.3) * 0.16;
      headPitch = Math.sin(et * 2.3) * 0.09;
      headRoll = Math.sin(et * 1.7) * 0.07;
    } else if (em === 8) {
      // Cower: crouched low, curled over, head down.
      hipY -= 0.46 * eb;
      bow = 0.55;
      headPitch = 0.45;
      headRoll = Math.sin(et * 23) * 0.02;
    } else if (em === 9) {
      // Look out: scan the horizon.
      chestYaw = Math.sin(et * 0.8) * 0.45;
      headPitch = -0.12;
    } else if (em === 10) {
      // Arms crossed, weight on one hip.
      hipX = 0.045;
      hipYaw = 0.18;
      headRoll = 0.07;
    }
    this.hips.position.y = hipY;
    this.hips.position.x = hipX * eb;
    this.hips.rotation.set(0, Math.sin(this.phase) * 0.12 * moving * (1 - this.bowBlend) + hipYaw * eb, Math.cos(this.phase) * 0.04 * moving);

    const targetLean = (0.06 * runF + 0.16 * sprintF) * (1 - this.bowBlend) + this.smoothCrouch * 0.25 - inp.flinch * 0.35 + this.glideBlend * 0.35;
    this.lean = damp(this.lean, targetLean, 8, dt);
    const pitch = inp.aimPitch * this.bowBlend;
    this.spine.rotation.set(this.lean * 0.5 - pitch * 0.35 + bow * eb, -this.hips.rotation.y * 0.6, -this.hips.rotation.z * 0.5);
    this.chest.rotation.set(this.lean * 0.5 - pitch * 0.55 + bow * 0.5 * eb, -this.hips.rotation.y * 0.5 + inp.lookYaw * 0.25 + chestYaw * eb, 0);
    this.neck.rotation.set(-pitch * 0.1 - this.lean * 0.4, inp.lookYaw * 0.35, 0);
    this.head.rotation.set(-inp.aimPitch * (1 - this.bowBlend) * 0.4 + inp.flinch * 0.2 + headPitch * eb, inp.lookYaw * 0.4, headRoll * eb);
    // Authored clips (P1): the hips, chest and head follow the clip, blended over the procedural pose.
    this.computeClip(inp, moving, runF, eb);
    this.clipW = damp(this.clipW, this.clipMode === 'none' ? 0 : 1, this.clipMode === 'death' ? 14 : 8, dt);
    const deathClip = this.clipMode === 'death' && this.clipW > 0.01;
    if (deathClip) {
      this.fallRoot.rotation.set(0, this.deathYaw, 0);
      this.fallRoot.position.y = 0;
    }
    if (this.clipW > 0.001) this.applyClipBody(deathClip ? 0 : Math.max(minFoot, -0.25) * (1 - this.airBlend), deathClip);
    this.updateBones();

    // --- Legs ---------------------------------------------------------------------------------
    if (inp.seated) this.solveSeatedLegs();
    else if (em === 6 && eb > 0.35 && inp.fall < 0.05) this.solveSeatedLegs(0.03, 0.44);
    else if (deathClip) this.solveClipLimbs(true);
    else if (inp.fall < 0.05) this.solveLegs(inp, stride, runF, moving);
    else this.relaxLegs(inp.fall);

    // --- Arms ---------------------------------------------------------------------------------
    if (deathClip) this.solveClipLimbs(false);
    else if (inp.fall < 0.05) this.solveArms(inp, runF, moving);
    else this.relaxArms(inp.fall);

    // --- Head turns toward what it is looking at (P1) ------------------------------------------
    this.lookToward(inp);
  }

  /** How much authored clips drive the body right now (0..1), and in which mode. */
  get clipWeight(): number {
    return this.clipW;
  }

  get clipState(): 'none' | 'loco' | 'death' {
    return this.clipMode;
  }

  /** Choose and sample this frame's clip pose: a death, or walking/running/strafing (with hit reactions over it). */
  private computeClip(inp: AnimInput, moving: number, runF: number, eb: number): void {
    const set = this.clipSet;
    this.clipMode = 'none';
    if (!set || inp.noClip || !clipsReady(set)) return;
    if (!this.crestOk) this.crestOk = !!restPose(set, this.crest);
    const dt = inp.dt;
    if (inp.fall <= 0.001) {
      this.deathT = -1;
    } else {
      if (this.deathT < 0) {
        this.deathT = 0;
        // Deaths vary: this body's own, the other kind's, or the old topple.
        const pick = Math.floor(this.limpSeed * 3) % 3;
        const kind = inp.deathKind;
        this.deathTrack = kind ? (kind === 'clip' ? track(pick === 1 ? (set === 'human' ? 'ogre' : 'human') : set, 'death') : null) : pick === 2 ? null : track(pick === 0 ? set : set === 'human' ? 'ogre' : 'human', 'death');
        this.deathYaw = 0;
        if (this.deathTrack) {
          // Turn the clip so the body falls the way the blow pushed it (fallDir 0 = backward, π/2 = its left).
          const drift = clipDrift(this.deathTrack);
          const fd = inp.fallDir ?? 0;
          if (Math.hypot(drift.x, drift.z) > 0.05) this.deathYaw = Math.atan2(Math.sin(fd), -Math.cos(fd)) - Math.atan2(drift.x, drift.z);
        }
      }
      this.deathT += dt;
      if (this.deathTrack) {
        sampleTime(this.deathTrack, this.deathT * 1.1, false, this.cpose);
        this.clipMode = 'death';
      }
      return;
    }
    const loco = inp.grounded && !inp.seated && inp.roll < 0 && inp.upper !== 'climb' && inp.upper !== 'glide' && (inp.dive ?? 0) < 0.05 && eb < 0.05;
    if (!loco) return;
    const idle = track(set, 'idle')!, walk = track(set, 'walk'), run = track(set, 'run');
    this.clipStride = 1;
    this.strafeX = 0;
    sampleTime(idle, this.time, true, this.cpose);
    if (moving > 0.001 && walk && run) {
      const u = this.phase / (Math.PI * 2);
      sampleAt(walk, u, true, this.cA);
      sampleAt(run, u, true, this.cB);
      const amp = lerp(walk.amp, run.amp, runF) * this.dims.hipHeight;
      this.clipStride = amp > 0.02 ? clamp((this.lastStride * 0.5) / amp, 0.35, 1.25) : 1;
      blendPose(this.cA, this.cA, this.cB, runF);
      // Strafing and backing off: the sideways and backward runs.
      const back = track(set, 'runBack'), left = track(set, 'runLeft'), right = track(set, 'runRight');
      const mx = inp.moveX, mz = inp.moveZ;
      if (back && left && right && mz < 0.92) {
        const wf = Math.max(0, mz), wb = Math.max(0, -mz), wl = Math.max(0, mx), wr = Math.max(0, -mx);
        this.strafeX = (wl + wr) / (wf + wb + wl + wr || 1);
        const sum = wf + wb + wl + wr || 1;
        this.cB.fill(0);
        addPose(this.cB, this.cA, wf / sum);
        if (wb > 0) addPose(this.cB, sampleAt(back, u, true, this.cC), wb / sum);
        if (wl > 0) addPose(this.cB, sampleAt(left, u, true, this.cC), wl / sum);
        if (wr > 0) addPose(this.cB, sampleAt(right, u, true, this.cC), wr / sum);
        fixQuats(this.cB);
        this.cA.set(this.cB);
      }
      blendPose(this.cpose, this.cpose, this.cA, moving);
    }
    // A blow lands: a hit reaction over the upper body.
    if ((inp.flinch > this.lastFlinch + 0.25 && inp.flinch > 0.3) || (this.hitT < 0 && inp.flinch > 0.6)) {
      this.hitT = 0;
      this.hitName = Math.random() < 0.5 || !track(set, 'hit2') ? 'hit' : 'hit2';
    }
    this.lastFlinch = inp.flinch;
    if (this.hitT >= 0) {
      const h = track(set, this.hitName);
      this.hitT += dt;
      if (!h || this.hitT >= h.dur) this.hitT = -1;
      else {
        sampleTime(h, this.hitT, false, this.cA);
        const w = Math.sin(Math.PI * Math.min(1, this.hitT / h.dur)) * 0.9;
        // Upper body only: hips' turn, chest, head, arms.
        for (const q of [F.qHips, F.qChest, F.qHead]) {
          _q.fromArray(this.cpose, q).slerp(_q2.fromArray(this.cA, q), w).toArray(this.cpose, q);
        }
        for (let j = F.handL; j < F.handL + 12; j++) this.cpose[j] += (this.cA[j] - this.cpose[j]) * w;
      }
    }
    this.clipMode = 'loco';
  }

  /** Hips height and offset, and the turns of hips, chest and head, from the clip pose. */
  private applyClipBody(slope: number, death: boolean): void {
    const d = this.dims, P = this.cpose, R = this.crest, W = this.clipW;
    const k = d.hipHeight;
    let hy = d.hipHeight * (P[F.hips + 1] / Math.max(0.2, R[F.hips + 1])) - this.rollPivot + (death ? 0 : slope - this.smoothCrouch * 0.32);
    // Never higher than the legs can reach the ground from (the procedural hips know the stride).
    if (!death) hy = Math.min(hy, this.hips.position.y + 0.03);
    this.hips.position.y = lerp(this.hips.position.y, hy, W);
    this.hips.position.x += (P[F.hips] - R[F.hips]) * k * W;
    this.hips.position.z = lerp(this.hips.position.z, (P[F.hips + 2] - R[F.hips + 2]) * k, W);
    // Hips: the clip's turn (relative to the frame the body stands in).
    _q.fromArray(P, F.qHips);
    this.hips.quaternion.slerp(_q, W);
    // Chest and head: their turns in the body's frame, less while aiming (the bow needs the spine).
    const aim = 1 - this.bowBlend * 0.85;
    _q2.copy(this.hips.quaternion).multiply(this.spine.quaternion).invert();
    _q3.fromArray(P, F.qChest);
    this.chest.quaternion.slerp(_q2.multiply(_q3), W * aim);
    _q2.copy(this.hips.quaternion).multiply(this.spine.quaternion).multiply(this.chest.quaternion).multiply(this.neck.quaternion).invert();
    _q3.fromArray(P, F.qHead);
    this.head.quaternion.slerp(_q2.multiply(_q3), W * aim * 0.8);
  }

  /** A clip's foot (frame space): our rest stance moved by the clip's change from its own rest. */
  private clipFoot(i: number, out: THREE.Vector3): THREE.Vector3 {
    const d = this.dims, P = this.cpose, R = this.crest, k = d.hipHeight;
    const o = i === 0 ? F.footL : F.footR;
    const sign = i === 0 ? 1 : -1;
    const f = this.clipMode === 'loco' ? this.clipStride : 1;
    // Sideways runs cross the feet a long way: keep a strafe compact.
    const fx = f * (1 - 0.5 * Math.abs(this.strafeX));
    return out.set(sign * d.hipWidth + (P[o] - R[o]) * k * fx, Math.max(0, P[o + 1]) * k * Math.min(1, f * 1.2), 0.02 + (P[o + 2] - R[o + 2]) * k * f);
  }

  private clipKnee(i: number, out: THREE.Vector3): THREE.Vector3 {
    const d = this.dims, P = this.cpose, R = this.crest, k = d.hipHeight;
    const o = i === 0 ? F.kneeL : F.kneeR;
    const sign = i === 0 ? 1 : -1;
    return out.set(sign * d.hipWidth * 1.3 + (P[o] - R[o]) * k, d.shin + (P[o + 1] - R[o + 1]) * k, 0.25 + (P[o + 2] - R[o + 2]) * k);
  }

  /**
   * Hand target and elbow pole (chest space) from the clip: our relaxed hang
   * moved by the clip's change from its rest, turned into the chest's frame.
   */
  private clipHand(i: number, hand: THREE.Vector3, pole: THREE.Vector3): void {
    const d = this.dims, P = this.cpose, R = this.crest;
    const armLen = d.upperArm + d.foreArm;
    const sign = i === 0 ? 1 : -1;
    const oh = i === 0 ? F.handL : F.handR, oe = i === 0 ? F.elbowL : F.elbowR;
    // The chest's turn within the body frame (fallRoot): the clip's deltas are in that frame.
    this.fallRoot.getWorldQuaternion(_q);
    this.chest.getWorldQuaternion(_q2);
    _q3.copy(_q2).invert().multiply(_q);
    _e.set((P[oh] - R[oh]) * armLen, (P[oh + 1] - R[oh + 1]) * armLen, (P[oh + 2] - R[oh + 2]) * armLen).applyQuaternion(_q3);
    hand.set(sign * (d.shoulderWidth + 0.07), d.shoulderHeight - armLen * 0.92, 0.04).add(_e);
    _e.set((P[oe] - R[oe]) * 2, (P[oe + 1] - R[oe + 1]) * 2, (P[oe + 2] - R[oe + 2]) * 2).applyQuaternion(_q3);
    pole.set(sign * 0.4, -0.2, -0.8).add(_e);
  }

  /** Death clip: legs reach the clip's feet (no ground snapping), arms follow its hands. */
  private solveClipLimbs(legs: boolean): void {
    const d = this.dims, s = d.scale;
    if (legs) {
      this.fallRoot.getWorldDirection(_g);
      for (let i = 0; i < 2; i++) {
        const thigh = i === 0 ? this.thighL : this.thighR;
        const shin = i === 0 ? this.shinL : this.shinR;
        const foot = i === 0 ? this.footL : this.footR;
        this.clipFoot(i, _a);
        _a.y += d.ankle;
        this.fallRoot.localToWorld(_a);
        thigh.getWorldPosition(_b);
        this.clipKnee(i, _c);
        this.fallRoot.localToWorld(_c);
        solveTwoBone(_b, _a, _c, d.thigh * s, d.shin * s, _h);
        aimBoneWorld(thigh, _f.subVectors(_h, _b), _g);
        aimBoneWorld(shin, _f.subVectors(_a, _h), _g);
        aimBoneWorld(foot, _down, _g);
      }
      return;
    }
    const tL = new THREE.Vector3(), tR = new THREE.Vector3(), pL = new THREE.Vector3(), pR = new THREE.Vector3();
    this.clipHand(0, tL, pL);
    this.clipHand(1, tR, pR);
    this.solveArm(this.upperArmL, this.foreArmL, tL, pL);
    this.solveArm(this.upperArmR, this.foreArmR, tR, pR);
  }

  /** Turn the head (and a little of the neck) toward `lookAt`, within what a neck can do. */
  private lookToward(inp: AnimInput): void {
    // A headshot snaps the head back as the body goes (P2).
    if (inp.deathKind === 'snap' && inp.fall > 0) {
      const k = Math.min(1, inp.fall * 4);
      this.head.rotateX(-0.85 * k);
      this.neck.rotateX(-0.35 * k);
      this.neck.updateMatrixWorld(true);
    }
    // A blow from the side twists the chest away from it.
    if (this.hitT >= 0 && inp.hitDir !== undefined && inp.fall < 0.05) {
      const env = Math.sin(Math.PI * Math.min(1, this.hitT / 0.45));
      if (env > 0) {
        this.chest.rotateY(-Math.sin(inp.hitDir) * 0.35 * env);
        this.chest.rotateX(-Math.cos(inp.hitDir) * 0.12 * env);
        this.chest.updateMatrixWorld(true);
      }
    }
    let yaw = 0, pitch = 0;
    if (inp.lookAt && inp.fall < 0.05) {
      this.head.getWorldPosition(_a);
      _b.copy(inp.lookAt).sub(_a);
      this.chest.getWorldQuaternion(_q).invert();
      _b.applyQuaternion(_q);
      if (_b.lengthSq() > 0.04) {
        yaw = clamp(Math.atan2(_b.x, _b.z), -1.15, 1.15);
        pitch = clamp(Math.atan2(_b.y, Math.hypot(_b.x, _b.z)), -0.5, 0.45);
        // Nothing behind the shoulder: let it go rather than snapping round.
        if (Math.abs(Math.atan2(_b.x, _b.z)) > 2) yaw = pitch = 0;
      }
    }
    this.lookYawS = damp(this.lookYawS, yaw, 6, inp.dt);
    this.lookPitchS = damp(this.lookPitchS, pitch, 6, inp.dt);
    if (Math.abs(this.lookYawS) + Math.abs(this.lookPitchS) < 0.002) return;
    this.neck.rotateY(this.lookYawS * 0.35);
    this.head.rotateY(this.lookYawS * 0.65);
    this.head.rotateX(-this.lookPitchS * 0.8);
    this.neck.updateMatrixWorld(true);
  }

  private solveLegs(inp: AnimInput, stride: number, runF: number, moving: number): void {
    const d = this.dims;
    const s = d.scale;
    const lift = lerp(0.1, 0.24, runF);
    this.root.getWorldDirection(_g); // forward (+Z)
    _g.y = 0;
    _g.normalize();
    const mvx = inp.moveX, mvz = inp.moveZ;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? 1 : -1;
      const thigh = i === 0 ? this.thighL : this.thighR;
      const shin = i === 0 ? this.shinL : this.shinR;
      const foot = i === 0 ? this.footL : this.footR;
      const ph = this.phase + (i === 0 ? 0 : Math.PI);
      const swing = Math.cos(ph) * stride * 0.5 * moving;
      const up = Math.max(0, Math.sin(ph)) * lift * moving;

      // Target in root-local space (unscaled units).
      const width = d.hipWidth * (1 + this.smoothCrouch * 0.4);
      let tx = sign * width + mvx * swing;
      let tz = mvz * swing + 0.02;
      let ty: number;
      // Airborne: tuck and dangle.
      if (this.airBlend > 0.01) {
        const tuck = clamp(0.25 + inp.verticalVelocity * 0.03, 0.05, 0.45);
        tx = lerp(tx, sign * width, this.airBlend);
        tz = lerp(tz, sign * 0.08 + (i === 0 ? 0.12 : -0.1), this.airBlend);
        ty = lerp(0, tuck + (i === 0 ? 0.12 : 0), this.airBlend);
      } else {
        ty = 0;
      }
      if (inp.roll >= 0) ty += Math.sin(inp.roll * Math.PI) * 0.25;
      // Authored stride (P1): the clip's foot, still put down on the real ground.
      let upNow = up;
      if (this.clipMode === 'loco' && this.clipW > 0.001) {
        this.clipFoot(i, _e);
        tx = lerp(tx, _e.x, this.clipW);
        tz = lerp(tz, _e.z, this.clipW);
        upNow = lerp(up, _e.y, this.clipW);
      }
      // World foot position with terrain height.
      _a.set(tx, 0, tz);
      this.root.localToWorld(_a);
      const ground = inp.groundAt(_a.x, _a.z);
      const footY = ground + (d.ankle + upNow + ty) * s;
      _a.y = this.airBlend > 0.5 ? this.root.position.y + (d.ankle + ty) * s : lerp(footY, this.root.position.y + (d.ankle + ty) * s, this.airBlend);
      if (inp.upper === 'climb' && inp.wall) {
        // Climbing: toes on the wall, stepping up opposite to the reaching hand.
        const step = Math.sin(inp.action * Math.PI * 2 + (i === 0 ? Math.PI : 0));
        _a.set(sign * width * 1.1, d.ankle + 0.12 + 0.16 * step, 0.16);
        this.root.localToWorld(_a);
      }
      this.footWorld[i].copy(_a);

      thigh.getWorldPosition(_b);
      // Knee points forward and slightly outward (or where the clip's knee goes).
      _c.copy(_b).addScaledVector(_g, 1).add(_d.set(sign * 0.15, 0, 0).applyQuaternion(this.root.quaternion));
      if (this.clipMode === 'loco' && this.clipW > 0.001) {
        this.clipKnee(i, _d);
        this.root.localToWorld(_d).addScaledVector(_g, 0.4);
        _c.lerp(_d, this.clipW);
      }
      solveTwoBone(_b, _a, _c, d.thigh * s, d.shin * s, _h);
      aimBoneWorld(thigh, _f.subVectors(_h, _b), _g);
      aimBoneWorld(shin, _f.subVectors(_a, _h), _g);
      // Feet lie along the slope they stand on (P1); close up only, as it costs two ground probes.
      if (this.lodLevel === 0 && this.airBlend < 0.5 && inp.upper !== 'climb') {
        const toe = inp.groundAt(_a.x + _g.x * 0.18 * s, _a.z + _g.z * 0.18 * s);
        const heel = inp.groundAt(_a.x - _g.x * 0.1 * s, _a.z - _g.z * 0.1 * s);
        const tilt = clamp(Math.atan2(toe - heel, 0.28 * s), -0.6, 0.6);
        _f.copy(_g).multiplyScalar(Math.cos(tilt)).add(_d.set(0, Math.sin(tilt), 0));
        _e.copy(_f).cross(_up).cross(_f).normalize();
        aimBoneWorld(foot, _e.lengthSq() > 0.5 ? _e : _down, _f);
      } else aimBoneWorld(foot, _down, _g);
    }
  }

  /** Knees forward, feet on the footboard. */
  /** Seated legs: feet planted at (footY, footZ) in root space below/ahead of the seat. */
  private solveSeatedLegs(footY = -0.38, footZ = 0.5): void {
    const d = this.dims;
    const s = d.scale;
    this.root.getWorldDirection(_g);
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? 1 : -1;
      const thigh = i === 0 ? this.thighL : this.thighR;
      const shin = i === 0 ? this.shinL : this.shinR;
      const foot = i === 0 ? this.footL : this.footR;
      _a.set(sign * (d.hipWidth + 0.04), footY, footZ);
      this.root.localToWorld(_a);
      thigh.getWorldPosition(_b);
      _c.copy(_b).addScaledVector(_g, 1).add(_d.set(0, 0.6, 0));
      solveTwoBone(_b, _a, _c, d.thigh * s, d.shin * s, _h);
      aimBoneWorld(thigh, _f.subVectors(_h, _b), _g);
      aimBoneWorld(shin, _f.subVectors(_a, _h), _g);
      aimBoneWorld(foot, _down, _g);
    }
  }

  /** Seed for each body's own sprawl, so the dead do not all land the same way. */
  private readonly limpSeed = Math.random() * 10;

  /** Limp legs: they splay and one knee folds as the body goes down. */
  private relaxLegs(fall = 1): void {
    const k = smoothstep(0, 1, fall), r = this.limpSeed;
    this.thighL.rotation.set(-0.35 * k * Math.sin(r), 0, 0.28 * k);
    this.thighR.rotation.set(-0.5 * k * Math.cos(r * 1.7), 0, -0.22 * k);
    this.shinL.rotation.set(0.15 + 0.7 * k * (0.5 + 0.5 * Math.sin(r * 2.3)), 0, 0);
    this.shinR.rotation.set(0.15 + 0.4 * k * (0.5 + 0.5 * Math.cos(r)), 0, 0);
    for (const t of [this.footL, this.footR]) t.rotation.set(0.4 * k, 0, 0);
  }

  /** Limp arms: flung out with the fall, then lying where they landed; the head lolls. */
  private relaxArms(fall = 1): void {
    const k = smoothstep(0, 1, fall), r = this.limpSeed;
    this.upperArmL.rotation.set(-0.6 * k * Math.sin(r * 1.3), 0.3 * k, 0.9 + 0.8 * k * (0.5 + 0.5 * Math.sin(r)));
    this.upperArmR.rotation.set(-0.6 * k * Math.cos(r * 0.7), -0.3 * k, -0.9 - 0.8 * k * (0.5 + 0.5 * Math.cos(r * 1.9)));
    this.foreArmL.rotation.set(-0.3 - 0.6 * k * (0.5 + 0.5 * Math.sin(r * 3.1)), 0, 0);
    this.foreArmR.rotation.set(-0.3 - 0.5 * k * (0.5 + 0.5 * Math.cos(r * 2.2)), 0, 0);
    this.head.rotation.set(0.2 * k, 0.5 * k * Math.sin(r), 0.35 * k * Math.cos(r));
  }

  /** Chest-space hand targets for each upper-body mode. */
  private solveArms(inp: AnimInput, runF: number, moving: number): void {
    const d = this.dims;
    const swing = Math.sin(this.phase) * lerp(0.12, 0.32, runF) * moving * (1 - this.bowBlend);
    const armLen = d.upperArm + d.foreArm;
    const relaxL = _a.set(d.shoulderWidth + 0.07, d.shoulderHeight - armLen * 0.92, swing * 0.9 + 0.04);
    const relaxR = _b.set(-d.shoulderWidth - 0.07, d.shoulderHeight - armLen * 0.92, -swing * 0.9 + 0.04);
    // Bent arms when running.
    relaxL.y += runF * 0.14 * moving;
    relaxR.y += runF * 0.14 * moving;
    relaxL.z += runF * 0.08 * moving;
    relaxR.z += runF * 0.08 * moving;
    let poleL = _c.set(0.4, -0.2, -0.8);
    let poleR = _d.set(-0.4, -0.2, -0.8);
    const tL = _e.copy(relaxL);
    const tR = _f.copy(relaxR);
    // Authored arm swing (P1) for the relaxed arms; actions below take over as before.
    if (this.clipMode === 'loco' && this.clipW > 0.001) {
      const cl = this.clipTmp[0], cr = this.clipTmp[1], pl = this.clipTmp[2], pr = this.clipTmp[3];
      this.clipHand(0, cl, pl);
      this.clipHand(1, cr, pr);
      const w = this.clipW * (1 - this.bowBlend) * (1 - this.glideBlend);
      tL.lerp(cl, w);
      tR.lerp(cr, w);
      poleL = poleL.lerp(pl, w);
      poleR = poleR.lerp(pr, w);
    }

    if (this.bowBlend > 0.001) {
      // Bow arm extended toward the aim, string hand pulled to the cheek.
      const reach = armLen * 0.97;
      // First person: out to the left and a little lower, so the bow frames the shot instead of blocking it.
      const fx = inp.firstPerson ? 0.06 : 0, fy = inp.firstPerson ? -0.05 : 0;
      const bowHand = _g.set(0.05 + fx, d.shoulderHeight + 0.04 + fy, reach);
      const draw = clamp(inp.action, 0, 1);
      const nock = _h.set(0.02 + fx, d.shoulderHeight + 0.05 + fy, reach - 0.06);
      const anchor = new THREE.Vector3(-0.04, d.shoulderHeight + 0.13, 0.1);
      const stringHand = nock.lerp(anchor, draw);
      tL.lerp(bowHand, this.bowBlend);
      tR.lerp(stringHand, this.bowBlend);
      poleL = poleL.lerp(new THREE.Vector3(0.8, -0.6, 0), this.bowBlend);
      poleR = poleR.lerp(new THREE.Vector3(-0.9, 0.2, -0.4), this.bowBlend);
    }
    if (this.glideBlend > 0.001) {
      tL.lerp(new THREE.Vector3(d.shoulderWidth + armLen * 0.85, d.shoulderHeight + 0.15, -0.1), this.glideBlend);
      tR.lerp(new THREE.Vector3(-d.shoulderWidth - armLen * 0.85, d.shoulderHeight + 0.15, -0.1), this.glideBlend);
    }
    if (inp.upper === 'club') {
      // Club over the shoulder at rest; raise, smash, recover.
      const restR = new THREE.Vector3(-d.shoulderWidth - 0.12, d.shoulderHeight - 0.1, 0.18);
      const raised = new THREE.Vector3(-d.shoulderWidth * 0.6, d.shoulderHeight + armLen * 0.75, -0.12);
      const smashed = new THREE.Vector3(-0.05, d.shoulderHeight - armLen * 0.7, armLen * 0.8);
      const a = clamp(inp.action, 0, 1);
      let t: THREE.Vector3;
      if (inp.actionStage === 1) t = restR.clone().lerp(raised, smoothstep(0, 1, a));
      else if (inp.actionStage === 2) t = raised.clone().lerp(smashed, smoothstep(0, 1, a));
      else if (inp.actionStage === 3) t = smashed.clone().lerp(restR, smoothstep(0, 1, a));
      else t = restR;
      tR.copy(t);
      poleR = new THREE.Vector3(-0.8, -0.4, -0.3);
      if (inp.actionStage === 1 || inp.actionStage === 2) tL.set(d.shoulderWidth + 0.15, d.shoulderHeight - 0.25, 0.25);
    } else if (inp.upper === 'throw') {
      const a = clamp(inp.action, 0, 1);
      const back = new THREE.Vector3(-d.shoulderWidth - 0.1, d.shoulderHeight + armLen * 0.6, -armLen * 0.5);
      const front = new THREE.Vector3(-0.05, d.shoulderHeight + 0.1, armLen * 0.95);
      if (inp.actionStage === 1) tR.lerp(back, smoothstep(0, 1, a));
      else if (inp.actionStage === 2) tR.copy(back.lerp(front, smoothstep(0, 1, a)));
      else if (inp.actionStage === 3) tR.copy(front.lerp(tR, a));
      poleR = new THREE.Vector3(-0.8, -0.3, -0.4);
    } else if (inp.upper === 'climb') {
      // Hand over hand up the face: one arm reaches while the other pulls.
      const ph = Math.sin(inp.action * Math.PI * 2);
      tL.set(d.shoulderWidth + 0.06, d.shoulderHeight + armLen * (0.5 + 0.32 * ph), armLen * 0.5);
      tR.set(-d.shoulderWidth - 0.06, d.shoulderHeight + armLen * (0.5 - 0.32 * ph), armLen * 0.5);
      poleL = new THREE.Vector3(0.9, -0.5, 0);
      poleR = new THREE.Vector3(-0.9, -0.5, 0);
    } else if (inp.upper === 'melee' && inp.melee) {
      this.meleeArms(inp, d.shoulderWidth, d.shoulderHeight, armLen, tL, tR, poleL, poleR);
    } else if (inp.upper === 'bash') {
      const a = Math.sin(clamp(inp.action, 0, 1) * Math.PI);
      tL.lerp(new THREE.Vector3(0.0, d.shoulderHeight + 0.05, armLen * 0.95), a);
    }

    if (this.emoteBlend > 0.001 && this.emoteId >= 0) {
      const w = this.emoteBlend;
      const et = this.emoteT;
      const sh = d.shoulderHeight, sw = d.shoulderWidth;
      const L = new THREE.Vector3(), R = new THREE.Vector3();
      let pL = new THREE.Vector3(0.6, -0.5, -0.4), pR = new THREE.Vector3(-0.6, -0.5, -0.4);
      let useL = true;
      switch (this.emoteId) {
        case 0: // Wave: right hand up by the head, waggling.
          R.set(-sw - 0.2 + Math.sin(et * 10) * 0.1, sh + armLen * 0.72, 0.1);
          pR.set(-1, -0.4, 0);
          useL = false;
          break;
        case 1: // Ayubowan: palms together at the chest.
          L.set(0.03, sh - 0.17, 0.2);
          R.set(-0.03, sh - 0.17, 0.2);
          pL.set(1, -0.7, -0.2);
          pR.set(-1, -0.7, -0.2);
          break;
        case 2: { // Cheer: both arms up, pumping.
          const pump = Math.sin(et * 7) * 0.08;
          L.set(sw + 0.24, sh + armLen * 0.86 + pump, 0.05);
          R.set(-sw - 0.24, sh + armLen * 0.86 - pump, 0.05);
          pL.set(1, 0, -0.3);
          pR.set(-1, 0, -0.3);
          break;
        }
        case 3: { // Kandyan dance: arms out, elbows up, alternating.
          const k = Math.sin(et * 5);
          L.set(sw + armLen * 0.68, sh + 0.12 + k * 0.16, 0.12);
          R.set(-sw - armLen * 0.68, sh + 0.12 - k * 0.16, 0.12);
          pL.set(0.2, 1, -0.3);
          pR.set(-0.2, 1, -0.3);
          break;
        }
        case 4: // Point ahead, other hand on the hip.
          R.set(-0.1, sh + 0.22, armLen * 0.96);
          L.set(sw + 0.13, sh - 0.42, -0.03);
          pR.set(-0.8, -0.3, -0.3);
          pL.set(1, 0, -0.6);
          break;
        case 6: // Sit: hands resting on the thighs.
          L.set(sw * 0.9, sh - armLen * 0.78, 0.34);
          R.set(-sw * 0.9, sh - armLen * 0.78, 0.34);
          pL.set(1, -0.2, -0.6);
          pR.set(-1, -0.2, -0.6);
          break;
        case 7: { // Chat: open-palmed gestures, out of step.
          const a = Math.sin(et * 2.6), b = Math.sin(et * 2.6 + 2);
          R.set(-sw - 0.06, sh - 0.24 + a * 0.08, armLen * 0.62 + b * 0.06);
          L.set(sw + 0.06, sh - 0.3 + b * 0.06, armLen * 0.5 + a * 0.05);
          pL.set(1, -0.8, -0.2);
          pR.set(-1, -0.8, -0.2);
          break;
        }
        case 8: // Cower: arms wrapped over the head.
          L.set(sw * 0.2, sh + 0.3, 0.14);
          R.set(-sw * 0.2, sh + 0.33, 0.12);
          pL.set(1, 0.3, 0.4);
          pR.set(-1, 0.3, 0.4);
          break;
        case 9: // Look out: right hand shading the eyes, left on the hip.
          R.set(-0.04, sh + 0.27, 0.2);
          L.set(sw + 0.13, sh - 0.42, -0.03);
          pR.set(-1, 0, -0.2);
          pL.set(1, 0, -0.6);
          break;
        case 10: // Arms crossed over the chest.
          L.set(-0.07, sh - 0.2, 0.17);
          R.set(0.07, sh - 0.16, 0.19);
          pL.set(1, -0.4, 0.1);
          pR.set(-1, -0.4, 0.1);
          break;
        default: // Rest: forearms on the knees.
          L.set(sw * 0.75, sh - armLen * 0.95, 0.3);
          R.set(-sw * 0.75, sh - armLen * 0.95, 0.3);
          break;
      }
      if (useL) {
        tL.lerp(L, w);
        poleL = poleL.clone().lerp(pL, w);
      }
      tR.lerp(R, w);
      poleR = poleR.clone().lerp(pR, w);
    }

    if (this.diveBlend > 0.01) {
      // Swan dive: arms spread wide like wings.
      const w = this.diveBlend;
      tL.lerp(new THREE.Vector3(d.shoulderWidth + armLen * 0.95, d.shoulderHeight + 0.08, 0.05), w);
      tR.lerp(new THREE.Vector3(-d.shoulderWidth - armLen * 0.95, d.shoulderHeight + 0.08, 0.05), w);
      poleL = poleL.clone().lerp(new THREE.Vector3(0, -1, -0.3), w);
      poleR = poleR.clone().lerp(new THREE.Vector3(0, -1, -0.3), w);
    }

    const grip = inp.seated ?? inp.hands ?? null;
    if (grip && inp.upper !== 'bow') {
      // Hands on the handlebar / steering wheel, or on a gun being reloaded (given in world space).
      tL.copy(grip.handL);
      this.chest.worldToLocal(tL);
      tR.copy(grip.handR);
      this.chest.worldToLocal(tR);
      poleL = new THREE.Vector3(0.7, -0.6, -0.2);
      poleR = new THREE.Vector3(-0.7, -0.6, -0.2);
    }
    this.solveArm(this.upperArmL, this.foreArmL, tL, poleL);
    this.solveArm(this.upperArmR, this.foreArmR, tR, poleR);
  }

  private readonly clipTmp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly _sh = new THREE.Vector3();
  private readonly _tw = new THREE.Vector3();
  private readonly _pw = new THREE.Vector3();
  private readonly _el = new THREE.Vector3();
  private readonly _fw = new THREE.Vector3();
  private readonly _tmp = new THREE.Vector3();

  /**
   * Weapon moves: the right (weapon) hand travels windup → strike → follow-through,
   * fast through the blow and eased either side of it. Two-handed weapons bring the
   * left hand along a little below the right on the haft.
   */
  private meleeArms(inp: AnimInput, sw: number, sh: number, L: number, tL: THREE.Vector3, tR: THREE.Vector3, poleL: THREE.Vector3, poleR: THREE.Vector3): void {
    const a = clamp(inp.action, 0, 1);
    const hit = clamp(inp.hitAt ?? 0.4, 0.1, 0.8);
    const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
    const rest = V(-sw - 0.12, sh - L * 0.55, L * 0.35);
    let wind: THREE.Vector3, strike: THREE.Vector3;
    switch (inp.melee) {
      case 'slash': wind = V(-sw - L * 0.7, sh + L * 0.35, -L * 0.2); strike = V(sw + L * 0.5, sh - L * 0.35, L * 0.75); break;
      case 'backslash': wind = V(sw + L * 0.45, sh + L * 0.3, L * 0.2); strike = V(-sw - L * 0.8, sh - L * 0.25, L * 0.6); break;
      case 'thrust': wind = V(-sw - 0.05, sh - 0.12, -L * 0.25); strike = V(-0.06, sh + 0.02, L * 1.02); break;
      case 'overhead': wind = V(-sw * 0.5, sh + L * 0.85, -L * 0.25); strike = V(-0.05, sh - L * 0.75, L * 0.8); break;
      case 'spin': wind = V(-sw - L * 0.6, sh - 0.05, -L * 0.3); strike = V(-sw - L * 0.95, sh - 0.05, L * 0.15); break;
      case 'slam': wind = V(-0.05, sh + L * 0.95, -L * 0.1); strike = V(-0.02, sh - L * 0.95, L * 0.7); break;
      default: wind = V(-sw - 0.1, sh + L * 0.6, -L * 0.5); strike = V(-0.05, sh + 0.1, L * 0.95); break; // throw
    }
    const fast = 0.22;
    let t: THREE.Vector3;
    if (a < hit) t = rest.clone().lerp(wind, smoothstep(0, 1, a / hit));
    else if (a < hit + fast) t = wind.clone().lerp(strike, smoothstep(0, 1, (a - hit) / fast));
    else t = strike.clone().lerp(rest, smoothstep(0, 1, (a - hit - fast) / Math.max(0.05, 1 - hit - fast)));
    tR.copy(t);
    poleR.set(-0.8, -0.3, -0.4);
    if (inp.twoHanded) {
      tL.copy(t).add(V(sw * 0.6, -0.12, -0.1));
      poleL.set(0.8, -0.4, -0.3);
    } else if (inp.melee === 'thrust' || inp.melee === 'throw') {
      tL.set(sw + 0.18, sh - 0.1, L * 0.55);
    }
  }

  private solveArm(upper: THREE.Object3D, fore: THREE.Object3D, targetChest: THREE.Vector3, poleDirChest: THREE.Vector3): void {
    const d = this.dims;
    const s = d.scale;
    upper.getWorldPosition(this._sh);
    this._tw.copy(targetChest);
    this.chest.localToWorld(this._tw);
    // Pole: shoulder + direction (chest space → world).
    this.chest.getWorldQuaternion(_q);
    this._pw.copy(poleDirChest).applyQuaternion(_q).add(this._sh);
    solveTwoBone(this._sh, this._tw, this._pw, d.upperArm * s, d.foreArm * s, this._el);
    this._fw.set(0, 0, 1).applyQuaternion(_q);
    aimBoneWorld(upper, this._tmp.subVectors(this._el, this._sh), this._fw);
    aimBoneWorld(fore, this._tmp.subVectors(this._tw, this._el), this._fw);
  }

  /** World position of a hand. */
  handWorld(left: boolean, out: THREE.Vector3): THREE.Vector3 {
    return (left ? this.handL : this.handR).getWorldPosition(out);
  }

  chestUp(out: THREE.Vector3): THREE.Vector3 {
    this.chest.getWorldQuaternion(_q);
    return out.copy(_up).applyQuaternion(_q);
  }

  chestForward(out: THREE.Vector3): THREE.Vector3 {
    this.chest.getWorldQuaternion(_q);
    return out.set(0, 0, 1).applyQuaternion(_q);
  }

  headWorld(out: THREE.Vector3): THREE.Vector3 {
    return this.head.getWorldPosition(out);
  }
}
