import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BodyModel } from '../../shared/protocol';
import { characterToon } from '../render/Materials';
import { solveTwoBone } from '../core/math';
import { HERO_DIMS, type Humanoid } from './Humanoid';

/**
 * A rigged character model worn over the game's own skeleton (Humanoid), in place of the figure built
 * from code. The model is a .glb with a Mixamo skeleton in T-pose; the game never plays animations on
 * it. Every frame its bones copy the procedural rig: the body, neck and head turn as the rig's do, and
 * each arm and leg reaches, by two-bone IK, for the rig's own hand and foot. So the bow, the arrows,
 * the feet on the terrain and every move the rig already knows land where they always did.
 *
 * Test a new model in sandbox/model.html first (README in that file); then put it in public/models/
 * and name it here and in shared/protocol.ts (BODY_MODELS).
 */
const FILES: Record<BodyModel, string> = {
  arun: 'models/arun.glb',
};

// GLTFLoader drops the ':' from node names (mixamorig:LeftArm → mixamorigLeftArm).
const B = (n: string): string => `mixamorig${n}`;

/**
 * An auto-rigger weights a T-posed cape to the arms it hangs from, so lowering the arms bunches the cape
 * up behind the shoulders. Weight on an arm bone, carried by a point far from that arm, moves to the
 * upper back (Spine2): sleeves and bracers stay on the arms and the cape hangs from the shoulders.
 * `height` is the model's height in its own units. Returns how many vertices changed.
 */
export function fixArmWeights(mesh: THREE.SkinnedMesh, height: number): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const back = idx('Spine2');
  if (back < 0) return 0;
  // Each arm bone's segment in bind space, to its child.
  const seg = new Map<number, [THREE.Vector3, THREE.Vector3]>();
  const pos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  for (const side of ['Left', 'Right']) {
    for (const [a, b] of [['Shoulder', 'Arm'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) {
      const i = idx(side + a), j = idx(side + b);
      if (i >= 0 && j >= 0) seg.set(i, [pos(i), pos(j)]);
    }
    const hand = idx(side + 'Hand');
    if (hand >= 0) for (let i = 0; i < sk.bones.length; i++) if (sk.bones[i].name.startsWith(B(side + 'Hand'))) seg.set(i, [pos(hand), pos(hand)]);
  }
  const reach = height * 0.075;
  const g = mesh.geometry;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const v = new THREE.Vector3(), line = new THREE.Line3(), close = new THREE.Vector3();
  let changed = 0;
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    let moved = 0;
    for (let c = 0; c < 4; c++) {
      const j = J.getComponent(k, c), w = W.getComponent(k, c);
      const s2 = seg.get(j);
      if (!s2 || w === 0) continue;
      line.set(s2[0], s2[1]).closestPointToPoint(v, true, close);
      if (close.distanceTo(v) > reach) {
        moved += w;
        W.setComponent(k, c, 0);
      }
    }
    if (moved > 0) {
      // Onto Spine2: into its slot if it has one, else the emptied slot.
      let slot = -1;
      for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === back && W.getComponent(k, c) > 0) slot = c;
      if (slot < 0) for (let c = 0; c < 4; c++) if (W.getComponent(k, c) === 0) { slot = c; break; }
      J.setComponent(k, slot, back);
      W.setComponent(k, slot, W.getComponent(k, slot) + moved);
      changed++;
    }
  }
  J.needsUpdate = W.needsUpdate = true;
  return changed;
}

/** A loaded model, ready to clone: its scene in the T-pose and how it sits on the game's skeleton. */
interface Prepared {
  scene: THREE.Object3D;
  /** Model units to the rig's metres (the hip joints meet the rig's). */
  scale: number;
  /** The soles' height in model units (they stand on the rig's root). */
  sole: number;
  /** The hips bone from the rig's hip joints, in the rig's hips space (metres at scale 1). */
  hipOffset: THREE.Vector3;
  /** The model's ankle over its soles, in the rig's metres (its boots may stand taller than the rig's ankle). */
  ankle: number;
  /** Arm length and shoulder width against the rig's (Humanoid.setProportions). */
  arm: number;
  shoulder: number;
  /** Each bone's T-pose rotation in the model's own space. */
  rest: Map<string, THREE.Quaternion>;
  /** Turns a T-posed arm to hang at the side, the way the rig's arms rest: left, right. */
  armDown: [THREE.Quaternion, THREE.Quaternion];
}

const cache = new Map<BodyModel, Promise<Prepared>>();
let loader: GLTFLoader | null = null;

function prepare(id: BodyModel): Promise<Prepared> {
  let p = cache.get(id);
  if (p) return p;
  loader ??= new GLTFLoader();
  const url = `${import.meta.env?.BASE_URL ?? '/'}${FILES[id]}`;
  p = loader.loadAsync(url).then((gltf) => build(gltf.scene));
  // A failed load is tried again next time someone wears it.
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}

function build(scene: THREE.Object3D): Prepared {
  scene.updateMatrixWorld(true);
  const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
  // One draw for the whole body where the parts allow it (same material and skeleton, bound in place).
  const parts: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) parts.push(o as THREE.SkinnedMesh); });
  const src = parts[0]?.material as THREE.MeshStandardMaterial | undefined;
  const mat = characterToon(0xffffff, { surface: 'cloth', side: THREE.DoubleSide });
  if (src?.map) mat.map = src.map;
  const sameBind = parts.every((m) => m.bindMatrix.equals(parts[0].bindMatrix) && m.skeleton.bones.every((b, i) => b === parts[0].skeleton.bones[i]));
  let meshes = parts;
  const merged = sameBind && parts.length > 1 ? mergeGeometries(parts.map((m) => m.geometry)) : null;
  if (merged) {
    const one = new THREE.SkinnedMesh(merged, mat);
    one.name = 'body';
    parts[0].parent!.add(one);
    one.bind(parts[0].skeleton, parts[0].bindMatrix);
    for (const m of parts) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    meshes = [one];
  }
  for (const m of meshes) {
    m.material = mat;
    m.castShadow = true;
    m.receiveShadow = true;
    // The bones carry it well away from where it was bound (a roll, a fall): never culled by that.
    m.frustumCulled = false;
    fixArmWeights(m, height);
  }
  if (src) src.dispose();

  const bone = (n: string): THREE.Object3D => {
    const b = scene.getObjectByName(B(n));
    if (!b) throw new Error(`model has no ${B(n)} bone`);
    return b;
  };
  const at = (n: string): THREE.Vector3 => bone(n).getWorldPosition(new THREE.Vector3());
  const box = new THREE.Box3().setFromObject(scene);
  const legL = at('LeftUpLeg'), legR = at('RightUpLeg');
  const legMid = legL.clone().add(legR).multiplyScalar(0.5);
  // The rig's hip joints sit 0.04 under its hips.
  const scale = (HERO_DIMS.hipHeight - 0.04) / (legMid.y - box.min.y);
  const hipOffset = at('Hips').sub(legMid).multiplyScalar(scale).add(new THREE.Vector3(0, -0.04, 0));
  const armLen = (at('LeftForeArm').distanceTo(at('LeftArm')) + at('LeftHand').distanceTo(at('LeftForeArm'))) * scale;
  const rest = new Map<string, THREE.Quaternion>();
  scene.traverse((o) => { if ((o as THREE.Bone).isBone) rest.set(o.name, o.getWorldQuaternion(new THREE.Quaternion())); });
  const down = new THREE.Vector3(0, -1, 0);
  const along = (side: string): THREE.Vector3 => at(side + 'Hand').sub(at(side + 'Arm')).normalize();
  return {
    scene, scale, sole: box.min.y, hipOffset,
    ankle: (at('LeftFoot').y - box.min.y) * scale,
    arm: armLen / (HERO_DIMS.upperArm + HERO_DIMS.foreArm),
    shoulder: Math.abs(at('LeftArm').x - at('RightArm').x) * 0.5 * scale / HERO_DIMS.shoulderWidth,
    rest,
    armDown: [new THREE.Quaternion().setFromUnitVectors(along('Left'), down), new THREE.Quaternion().setFromUnitVectors(along('Right'), down)],
  };
}

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _r = new THREE.Vector3(), _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _j = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _w = new THREE.Quaternion();
const _fx = new THREE.Vector3(), _fy = new THREE.Vector3(), _fz = new THREE.Vector3(), _m = new THREE.Matrix4();

const posOf = (o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 => out.setFromMatrixPosition(o.matrixWorld);
const quatOf = (o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion => {
  o.matrixWorld.decompose(_v, out, _s);
  return out;
};

/** Give a bone this world rotation (its parent's matrices are current); its children follow. */
function setWorld(bone: THREE.Object3D, q: THREE.Quaternion): void {
  quatOf(bone.parent!, _p);
  bone.quaternion.copy(_p.invert().multiply(q));
  bone.updateMatrixWorld(true);
}

/** Turn a bone the least way so its child lies along `dir` (world space). */
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3): void {
  const cur = posOf(child, _a).sub(posOf(bone, _b));
  if (cur.lengthSq() < 1e-10 || dir.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(cur.normalize(), _d.copy(dir).normalize());
  setWorld(bone, _q.multiply(quatOf(bone, _w)));
}

interface Limb {
  a: THREE.Object3D; b: THREE.Object3D; c: THREE.Object3D;
  ra: THREE.Object3D; rb: THREE.Object3D; rc: THREE.Object3D;
  /** T-pose to the rig's rest for this limb (an arm hangs; a leg already does). */
  pre: THREE.Quaternion;
  leg: boolean;
}

const NONE = new THREE.Quaternion();

/** One character wearing a model. */
export class RiggedBody {
  /** The model on the rig, once it has loaded. */
  model: THREE.Object3D | null = null;
  /** How the rig should be proportioned to fit it (after it loads). */
  fit: { arm: number; shoulder: number } | null = null;
  private prep: Prepared | null = null;
  private readonly restLocal: [THREE.Object3D, THREE.Quaternion][] = [];
  private readonly restWorld = new Map<THREE.Object3D, THREE.Quaternion>();
  private copies: [THREE.Object3D, THREE.Object3D][] = [];
  private limbs: Limb[] = [];
  private hips: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  private drawArm: THREE.Object3D | null = null;
  private gone = false;

  constructor(readonly id: BodyModel, private readonly rig: Humanoid, onReady: () => void) {
    prepare(id).then((prep) => {
      if (this.gone) return;
      this.attach(prep);
      onReady();
    }, (err: unknown) => console.warn(`[model] ${FILES[id]} did not load; keeping the figure built in code`, err));
  }

  private attach(prep: Prepared): void {
    this.prep = prep;
    const m = cloneSkinned(prep.scene);
    m.scale.setScalar(prep.scale);
    m.position.y = -prep.sole * prep.scale;
    const bone = (n: string): THREE.Object3D => m.getObjectByName(B(n))!;
    m.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      this.restLocal.push([o, o.quaternion.clone()]);
      this.restWorld.set(o, prep.rest.get(o.name)!);
    });
    const r = this.rig;
    this.hips = bone('Hips');
    this.head = bone('Head');
    this.drawArm = bone('RightForeArm');
    this.copies = [[bone('Hips'), r.hips], [bone('Spine'), r.spine], [bone('Spine1'), r.chest], [bone('Spine2'), r.chest], [bone('Neck'), r.neck], [bone('Head'), r.head]];
    this.limbs = [
      { a: bone('LeftArm'), b: bone('LeftForeArm'), c: bone('LeftHand'), ra: r.upperArmL, rb: r.foreArmL, rc: r.handL, pre: prep.armDown[0], leg: false },
      { a: bone('RightArm'), b: bone('RightForeArm'), c: bone('RightHand'), ra: r.upperArmR, rb: r.foreArmR, rc: r.handR, pre: prep.armDown[1], leg: false },
      { a: bone('LeftUpLeg'), b: bone('LeftLeg'), c: bone('LeftFoot'), ra: r.thighL, rb: r.shinL, rc: r.footL, pre: NONE, leg: true },
      { a: bone('RightUpLeg'), b: bone('RightLeg'), c: bone('RightFoot'), ra: r.thighR, rb: r.shinR, rc: r.footR, pre: NONE, leg: true },
    ];
    this.fit = { arm: prep.arm, shoulder: prep.shoulder };
    this.model = m;
    r.root.add(m);
  }

  /** This bone turned the way the rig's bone is turned from its rest (`pre` first maps the T-pose to that rest). */
  private follow(bone: THREE.Object3D, rigBone: THREE.Object3D, pre: THREE.Quaternion = NONE): void {
    quatOf(rigBone, _q).multiply(pre).multiply(this.restWorld.get(bone)!);
    setWorld(bone, _q);
  }

  /**
   * Pose the model from the rig (after the rig has moved and its bones are current). In first person
   * the head shrinks away, and so does the drawing forearm while the bow is up, as the figure's do.
   */
  pose(firstPerson: boolean, hideDrawArm: boolean): void {
    const m = this.model, prep = this.prep;
    if (!m || !prep || !m.visible) return;
    for (const [b, q] of this.restLocal) b.quaternion.copy(q);
    this.head!.scale.setScalar(firstPerson ? 0.001 : 1);
    this.drawArm!.scale.setScalar(firstPerson && hideDrawArm ? 0.001 : 1);
    m.updateMatrixWorld(true);
    // The hips: where the rig's are (the model's hip joints on the rig's).
    const hips = this.hips!;
    this.rig.hips.localToWorld(_t.copy(prep.hipOffset));
    hips.parent!.worldToLocal(_t);
    hips.position.copy(_t);
    for (const [bone, rigBone] of this.copies) this.follow(bone, rigBone);
    for (const l of this.limbs) {
      // Turned as the rig's limb is (that keeps its twist), then bent so the hand or foot lands on the rig's.
      this.follow(l.a, l.ra, l.pre);
      this.follow(l.b, l.rb, l.pre);
      const root = posOf(l.a, _r);
      const l1 = root.distanceTo(posOf(l.b, _b)), l2 = posOf(l.b, _b).distanceTo(posOf(l.c, _c));
      posOf(l.rc, _t);
      posOf(l.rb, _pole);
      // A foot: the sole goes where the rig's sole is (the model's ankle may stand higher than the rig's).
      if (l.leg) _t.addScaledVector(this.footFrame(l.rc), (prep.ankle - HERO_DIMS.ankle) * this.rig.dims.scale);
      solveTwoBone(root, _t, _pole, l1, l2, _j);
      aim(l.a, l.b, _d.subVectors(_j, root));
      aim(l.b, l.c, _c.subVectors(_t, posOf(l.b, _b)));
      if (l.leg) {
        // Toes where the rig's foot points, sole level with the body's up. Not the rig foot's own rotation:
        // the authored clips roll it half a turn about the toe line, which would stand the model on its toes.
        this.footFrame(l.rc);
        _q.setFromRotationMatrix(_m.makeBasis(_fx, _fy, _fz)).multiply(this.restWorld.get(l.c)!);
        setWorld(l.c, _q);
      } else this.follow(l.c, l.rc, l.pre);
    }
  }

  /**
   * The frame a foot stands in (into _fx left, _fy up, _fz toward the toes, world space): the toes the way
   * the rig's foot points (its +Z, whatever its roll), up the body's up. Returns the up.
   */
  private footFrame(rigFoot: THREE.Object3D): THREE.Vector3 {
    quatOf(rigFoot, _q);
    _fz.set(0, 0, 1).applyQuaternion(_q);
    quatOf(this.rig.root, _p);
    _fy.set(0, 1, 0).applyQuaternion(_p);
    _fx.crossVectors(_fy, _fz);
    if (_fx.lengthSq() < 1e-8) _fx.set(1, 0, 0).applyQuaternion(_p);
    _fx.normalize();
    _fy.crossVectors(_fz, _fx).normalize();
    return _fy;
  }

  dispose(): void {
    this.gone = true;
    // Geometry, material and textures are shared by every wearer of the model: only the clone goes.
    this.model?.removeFromParent();
    this.model = null;
  }
}

/** Start loading a model ahead of need (the hero picker, the menu). */
export function preloadBody(id: BodyModel): void {
  void prepare(id).catch(() => undefined);
}
