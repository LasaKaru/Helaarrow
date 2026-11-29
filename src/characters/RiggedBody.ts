import * as THREE from 'three';
import { loadModel } from '../core/gltf';
import { wearTurn } from '../core/modelLoads';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WornModel } from '../../shared/protocol';
import { characterToon, modelMaps } from '../render/Materials';
import { solveTwoBone } from '../core/math';
import type { Humanoid } from './Humanoid';

/**
 * A rigged character model worn over the game's own skeleton (Humanoid), in place of the figure built
 * from code. The model is a .glb with a Mixamo skeleton in T-pose; the game never plays animations on
 * it. Every frame its bones copy the procedural rig: the body, neck and head turn as the rig's do, and
 * each arm and leg reaches, by two-bone IK, for the rig's own hand and foot. So the bow, the arrows,
 * the feet on the terrain and every move the rig already knows land where they always did.
 *
 * Test a new model in sandbox/model.html first; then put it in public/models/ and add it to MODELS below
 * (and, for a hero's body, to shared/protocol.ts BODY_MODELS).
 */

// GLTFLoader drops the ':' from node names (mixamorig:LeftArm → mixamorigLeftArm).
const B = (n: string): string => `mixamorig${n}`;

/**
 * An auto-rigger weights a T-posed cape to the arms it hangs from, so lowering the arms bunches the cape
 * up behind the shoulders. Weight on an arm bone, carried by a point far from that arm, moves to the
 * upper back (Spine2): sleeves and bracers stay on the arms and the cape hangs from the shoulders.
 * `height` is the model's height in its own units. Returns how many vertices changed.
 */
export function fixArmWeights(mesh: THREE.SkinnedMesh, height: number, skipSides: readonly string[] = []): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const back = idx('Spine2');
  if (back < 0) return 0;
  // Each arm bone's segment in bind space, to its child.
  const seg = new Map<number, [THREE.Vector3, THREE.Vector3]>();
  const pos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  for (const side of ['Left', 'Right']) {
    // (An arm already re-weighted by rebindArm is left as it is.)
    if (skipSides.includes(side)) continue;
    for (const [a, b] of [['Shoulder', 'Arm'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) {
      const i = idx(side + a), j = idx(side + b);
      if (i >= 0 && j >= 0) seg.set(i, [pos(i), pos(j)]);
    }
    const hand = idx(side + 'Hand');
    if (hand >= 0) for (let i = 0; i < sk.bones.length; i++) if (sk.bones[i].name.startsWith(B(side + 'Hand'))) seg.set(i, [pos(hand), pos(hand)]);
  }
  // Hand and finger bones reach further (a long-fingered hand is far from its wrist).
  const reach = height * 0.075, handReach = height * 0.15;
  const isHand = new Set<number>();
  for (let i = 0; i < sk.bones.length; i++) if (/Hand/.test(sk.bones[i].name)) isHand.add(i);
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
      if (close.distanceTo(v) > (isHand.has(j) ? handReach : reach)) {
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

/**
 * Re-weight one arm whose hand bone an auto-rigger put astray (spec.wrist): every bit of weight on that arm's
 * bones goes to the bone whose real segment (shoulder to elbow, elbow to the true wrist) is nearest, if it is
 * near enough, the hand going with the forearm; whatever is far from the real arm (hair the rigger tied to
 * it) goes to the upper back. Returns how many vertices changed.
 */
export function rebindArm(mesh: THREE.SkinnedMesh, height: number, side: 'Left' | 'Right', wrist: THREE.Vector3): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const back = idx('Spine2'), sh = idx(side + 'Shoulder'), arm = idx(side + 'Arm'), fore = idx(side + 'ForeArm'), hand = idx(side + 'Hand');
  if (back < 0 || arm < 0 || fore < 0 || hand < 0) return 0;
  const pos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  const segs: [number, THREE.Line3, number][] = [
    [arm, new THREE.Line3(pos(arm), pos(fore)), height * 0.075],
    [fore, new THREE.Line3(pos(fore), wrist.clone()), height * 0.09],
    // The hand itself rides on the forearm: its own bone is astray.
    [fore, new THREE.Line3(wrist.clone(), wrist.clone()), height * 0.16],
  ];
  if (sh >= 0) segs.unshift([sh, new THREE.Line3(pos(sh), pos(arm)), height * 0.075]);
  const chain = new Set<number>();
  for (let i = 0; i < sk.bones.length; i++) if (sk.bones[i].name.startsWith(B(side + 'Hand'))) chain.add(i);
  for (const i of [sh, arm, fore]) if (i >= 0) chain.add(i);
  const g = mesh.geometry;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const v = new THREE.Vector3(), close = new THREE.Vector3();
  let changed = 0;
  for (let k = 0; k < P.count; k++) {
    let moved = 0;
    for (let c = 0; c < 4; c++) if (chain.has(J.getComponent(k, c))) { moved += W.getComponent(k, c); W.setComponent(k, c, 0); }
    if (moved === 0) continue;
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    let to = back, best = Infinity;
    for (const [bone, line, reach] of segs) {
      const d = line.closestPointToPoint(v, true, close).distanceTo(v);
      if (d <= reach && d < best) { best = d; to = bone; }
    }
    let slot = -1;
    for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === to && W.getComponent(k, c) > 0) slot = c;
    if (slot < 0) for (let c = 0; c < 4; c++) if (W.getComponent(k, c) === 0) { slot = c; break; }
    J.setComponent(k, slot, to);
    W.setComponent(k, slot, W.getComponent(k, slot) + moved);
    changed++;
  }
  // Fingertips the rigger tied to the body: whatever the mesh joins to the hand, close to the wrist, goes with it.
  const index = g.index;
  if (index) {
    const near = height * 0.16, onFore = (k: number): boolean => J.getComponent(k, 0) === fore && W.getComponent(k, 0) > 0.99;
    const adj = new Map<number, number[]>();
    const link = (x: number, y: number): void => { let l = adj.get(x); if (!l) adj.set(x, (l = [])); l.push(y); };
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t), b = index.getX(t + 1), c2 = index.getX(t + 2);
      link(a, b); link(b, a); link(b, c2); link(c2, b); link(c2, a); link(a, c2);
    }
    // Near the wrist and out at the hand's side of the body (not the chest the hand may touch).
    const close2 = (k: number): boolean => {
      v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
      return v.distanceTo(wrist) <= near && Math.abs(v.x) >= Math.abs(wrist.x) - height * 0.04;
    };
    // Vertices at one place are split by seams: weld by position, so a fingertip's other copies come along.
    const at = new Map<string, number[]>();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k);
      const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
      let l = at.get(key); if (!l) at.set(key, (l = [])); l.push(k);
      if (l.length > 1) for (const o of l) if (o !== k) { link(k, o); link(o, k); }
    }
    const queue: number[] = [], seen = new Set<number>();
    for (let k = 0; k < P.count; k++) if (onFore(k) && close2(k)) { queue.push(k); seen.add(k); }
    while (queue.length) {
      const k = queue.pop()!;
      for (const n of adj.get(k) ?? []) {
        if (seen.has(n) || !close2(n)) continue;
        seen.add(n);
        if (!onFore(n)) {
          J.setXYZW(n, fore, 0, 0, 0);
          W.setXYZW(n, 1, 0, 0, 0);
          changed++;
        }
        queue.push(n);
      }
    }
  }
  J.needsUpdate = W.needsUpdate = true;
  return changed;
}

/**
 * Weight on a hand or finger bone, carried by a point well away from that hand (an auto-rigger paints a
 * shoulder pad with the thumb of the hand resting on it), moves to the nearest bone of that arm, so it
 * does not stretch after the hand when the arm moves. `skip` keeps some vertices as they are (a held
 * weapon). Returns how many vertices changed.
 */
export function fixStrayHandWeights(mesh: THREE.SkinnedMesh, height: number, skip?: Set<number>): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const pos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  const handOf = new Map<number, { hand: THREE.Vector3; arm: [number, THREE.Line3][] }>();
  for (const side of ['Left', 'Right']) {
    const hand = idx(side + 'Hand');
    if (hand < 0) continue;
    const arm: [number, THREE.Line3][] = [];
    for (const [a, b] of [['Shoulder', 'Arm'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) {
      const i = idx(side + a), j = idx(side + b);
      if (i >= 0 && j >= 0) arm.push([i, new THREE.Line3(pos(i), pos(j))]);
    }
    const info = { hand: pos(hand), arm };
    for (let i = 0; i < sk.bones.length; i++) if (sk.bones[i].name.startsWith(B(side + 'Hand'))) handOf.set(i, info);
  }
  const reach = height * 0.12;
  const g = mesh.geometry;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const v = new THREE.Vector3(), close = new THREE.Vector3();
  let changed = 0;
  for (let k = 0; k < P.count; k++) {
    if (skip?.has(k)) continue;
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    let touched = false;
    for (let c = 0; c < 4; c++) {
      const info = handOf.get(J.getComponent(k, c)), w = W.getComponent(k, c);
      if (!info || w === 0 || info.hand.distanceTo(v) <= reach || info.arm.length === 0) continue;
      // The nearest bone of that arm takes it (into its own slot if it has one).
      let best = info.arm[0][0], bestD = Infinity;
      for (const [bone, line] of info.arm) {
        const d = line.closestPointToPoint(v, true, close).distanceTo(v);
        if (d < bestD) { bestD = d; best = bone; }
      }
      let slot = c;
      for (let o = 0; o < 4; o++) if (o !== c && J.getComponent(k, o) === best && W.getComponent(k, o) > 0) slot = o;
      W.setComponent(k, c, 0);
      J.setComponent(k, slot, best);
      W.setComponent(k, slot, W.getComponent(k, slot) + w);
      touched = true;
    }
    if (touched) changed++;
  }
  J.needsUpdate = W.needsUpdate = true;
  return changed;
}

/**
 * A weapon modelled into the body (Tripo welds a held axe to the hand and weights it to the head and neck
 * as well, so it bends when the arm moves). `mark` is a bone the weapon carries weight on; the weapon is
 * every marked vertex on the far side of x = `side` (model units, toward -X when `side` is below the
 * hand), plus every vertex within `radius` of the line from there through the hand to the pommel.
 */
export interface HeldRule {
  hand: 'Left' | 'Right';
  mark: string;
  side: number;
  radius: number;
}

/**
 * Bind a held weapon rigidly to its hand (see HeldRule). Returns the vertices that changed, and leaves the
 * weapon's vertex list on the geometry (userData.held) for the debug view.
 */
export function holdRigid(mesh: THREE.SkinnedMesh, rule: HeldRule): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const hand = idx(rule.hand + 'Hand'), mark = idx(rule.mark);
  if (hand < 0 || mark < 0) return 0;
  const g = mesh.geometry;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const v = new THREE.Vector3();
  const weightOn = (k: number, b: number): number => {
    let w = 0;
    for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === b) w += W.getComponent(k, c);
    return w;
  };
  // The head of the weapon: marked, beyond the side line.
  const pick = new Set<number>();
  const handAt = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[hand].clone().invert());
  const toward = Math.sign(rule.side - handAt.x) || -1;
  const marked = new Set<number>();
  // The bare haft just past the side line (between the head of the weapon and the hand) starts the haft's line.
  const c = new THREE.Vector3();
  let nc = 0;
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    if (weightOn(k, mark) <= 0.03 || (v.x - rule.side) * toward < 0) continue;
    marked.add(k);
    const beyond = (v.x - rule.side) * toward;
    if (beyond > rule.radius * 0.6 && beyond < rule.radius * 2) { c.add(v); nc++; }
  }
  if (nc < 4) return 0;
  c.divideScalar(nc);
  // It ends at the pommel: the point near the hand farthest out past it.
  const out = handAt.clone().sub(c).normalize();
  const pommel = handAt.clone();
  let best = -Infinity;
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    if (v.distanceTo(handAt) > handAt.distanceTo(c) * 0.55) continue;
    const d = v.clone().sub(c).dot(out);
    if (d > best) { best = d; pommel.copy(v); }
  }
  // The haft runs on, past where it starts, into the head of the weapon.
  const line = new THREE.Line3(c.clone().addScaledVector(c.clone().sub(pommel), 0.3), pommel), close = new THREE.Vector3();
  const blade = rule.radius * 3.5;
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    line.closestPointToPoint(v, true, close);
    // On the haft; or marked and well out in the head of the weapon (near the neck, only the haft itself).
    if (close.distanceTo(v) < rule.radius || (marked.has(k) && (v.x - rule.side) * toward > blade)) pick.add(k);
  }
  for (const k of pick) {
    J.setXYZW(k, hand, 0, 0, 0);
    W.setXYZW(k, 1, 0, 0, 0);
  }
  J.needsUpdate = W.needsUpdate = true;
  // The weapon was fused to the body where they touched: faces joining the two would stretch when the arm moves.
  const index = g.index;
  if (index) {
    const kept: number[] = [];
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t), b = index.getX(t + 1), c2 = index.getX(t + 2);
      const n = (pick.has(a) ? 1 : 0) + (pick.has(b) ? 1 : 0) + (pick.has(c2) ? 1 : 0);
      if (n === 0 || n === 3) kept.push(a, b, c2);
    }
    g.setIndex(kept);
  }
  g.userData.held = pick;
  // Which way the weapon points from the hand (bind space): to the middle of its head.
  const tip = new THREE.Vector3();
  let nt = 0;
  for (const k of marked) if (pick.has(k)) { tip.add(v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix)); nt++; }
  if (nt > 0) g.userData.heldAxis = tip.divideScalar(nt).sub(handAt).normalize();
  return pick.size;
}

/** How a model is worn. */
export interface ModelSpec {
  /** Under public/. */
  file: string;
  /** Its height in metres (before the wearer's own scale); absent: its hip joints meet the rig's (legs as long as the rig's). */
  height?: number;
  /** Move weight an auto-rigger put on the arms for a cape that hangs from them (fixArmWeights). */
  capeFix?: boolean;
  /** Move weight on a hand, carried well away from it (a shoulder pad), to the arm (fixStrayHandWeights). */
  handFix?: boolean;
  /** A weapon modelled into the body, made rigid in its hand. */
  held?: HeldRule;
  /** Worn mirrored: the model's left side follows the rig's right (its weapon is in the other hand). */
  mirror?: boolean;
  /**
   * The arms reach from the model's own shoulders, the rig's reach scaled to the model's arms, instead of
   * for the rig's hands: for a body far smaller than the skeleton's (a toddler), whose shoulders sit low.
   */
  armsFromShoulders?: boolean;
  /**
   * Where a hand really is (model units, bind pose), for a rig whose hand bone the auto-rigger put somewhere
   * else (Elowen's right hand bone sits in her hair while her raised hand is skinned to the forearm). The
   * forearm then reaches with that point.
   */
  wrist?: Partial<Record<'Left' | 'Right', readonly [number, number, number]>>;
}

/** Every model, heroes' (shared/protocol.ts BODY_MODELS) and enemies'. Test a new one in sandbox/model.html first. */
export const MODELS = {
  arun: { file: 'models/arun.glb', capeFix: true },
  // Kumara the forest ranger (the default hero): his own bow and quiver ride on his back.
  ranger: { file: 'models/ranger.glb' },
  // The village folk: toddlers, and the grown men at work in the fields and at the water.
  baby: { file: 'models/baby.glb', height: 0.8, armsFromShoulders: true },
  fisherman: { file: 'models/fisherman.glb' },
  // The village children and women.
  boy: { file: 'models/boy.glb', height: 1.3, armsFromShoulders: true },
  woman: { file: 'models/woman.glb' },
  // The saffron-robed monks who give quests, the drummers and street musicians, and the city watch.
  monk: { file: 'models/monk.glb' },
  musician: { file: 'models/musician.glb' },
  guard: { file: 'models/guard.glb' },
  // The oni-masked samurai of the Red Quill and of Yamato. Exported in a bent-kneed stance, so sized by height.
  samurai: { file: 'models/samurai.glb', height: 1.8 },
  // The black-cloaked ronin with two swords on his back: the Black Fletchers' captains and scouts.
  ronin: { file: 'models/ronin.glb' },
  // Elowen the elf (a hero): her long hair is weighted to her arms, so the cape fix hangs it from her shoulders.
  // Her torso is shorter than the skeleton's, so her arms reach from her own shoulders (her bow follows her hand).
  elowen: { file: 'models/elowen.glb', capeFix: true, armsFromShoulders: true, wrist: { Right: [-0.19, 0.76, 0.19] } },
  // Mei, who walked out of the Margin (an Unreal-rigged model).
  mei: { file: 'models/mei.glb' },
  // The old of every village and town (rigged from static Sketchfab models by our build: sandbox/README).
  oldman: { file: 'models/oldman.glb' },
  grandma: { file: 'models/grandma.glb', height: 1.55 },
  // The old warrior who leads a warband (the captain).
  elder: { file: 'models/elder.glb' },
  // The goblin raider (the Grunt's body): an axe welded to his left hand, which swings it where the Yaksha's right swung its club.
  goblin: { file: 'models/goblin.glb', height: 1.5, handFix: true, held: { hand: 'Left', mark: 'LeftHandThumb3', side: 0.02, radius: 0.025 }, mirror: true },
} as const satisfies Record<string, ModelSpec>;
export type ModelId = keyof typeof MODELS;

/** Every rigged person's file (the idle prefetch). */
export const BODY_FILES: string[] = Object.values(MODELS).map((m) => m.file);
// Every hero model is a model.
const _heroModelsAreModels: Record<WornModel, ModelSpec> = MODELS;
void _heroModelsAreModels;

/** A loaded model, ready to clone: its scene in the bind pose and its measurements, in its own units. */
interface Prepared {
  scene: THREE.Object3D;
  height: number;
  /** The soles. */
  sole: number;
  /** Between the hip joints, and the hips bone. */
  legMid: THREE.Vector3;
  hips: THREE.Vector3;
  /** The ankle over the soles. */
  ankle: number;
  armLen: number;
  /** Half the width between the shoulders (upper-arm joints). */
  shoulder: number;
  /** Each bone's bind rotation in the model's own space. */
  rest: Map<string, THREE.Quaternion>;
  /** Turns each arm from its bind pose to hang at the side, the way the rig's arms rest: left, right. */
  armDown: [THREE.Quaternion, THREE.Quaternion];
  /** A held weapon's direction from its hand, in the model's space. */
  heldAxis: THREE.Vector3 | null;
  /** Each side's true wrist (spec.wrist) in its forearm bone's own space. */
  wrist: Partial<Record<'Left' | 'Right', THREE.Vector3>>;
}

const cache = new Map<ModelId, Promise<Prepared>>();

function prepare(id: ModelId): Promise<Prepared> {
  let p = cache.get(id);
  if (p) return p;
  p = loadModel(MODELS[id].file, (gltf) => build(gltf.scene, MODELS[id]), (t) => t.scene);
  // A failed load is tried again next time someone wears it.
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}

/** Unreal Engine (UE4/UE5 mannequin) bone names, as Mixamo's: a model rigged that way wears the same rig. */
const UE_BONES: Record<string, string> = {
  pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head',
  clavicle_l: 'LeftShoulder', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', hand_l: 'LeftHand',
  clavicle_r: 'RightShoulder', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm', hand_r: 'RightHand',
  thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', ball_l: 'LeftToeBase',
  thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', ball_r: 'RightToeBase',
};

function build(scene: THREE.Object3D, spec: ModelSpec): Prepared {
  // An Unreal-rigged model: its bones take the Mixamo names the rest of this file reads.
  scene.traverse((o) => {
    const ue = UE_BONES[o.name.toLowerCase()];
    if (ue && (o as THREE.Bone).isBone) o.name = B(ue);
    else if ((o as THREE.Bone).isBone && /^(index|middle|ring|pinky|thumb)_0\d_[lr]$/i.test(o.name)) o.name = B(`${o.name.endsWith('_l') ? 'Left' : 'Right'}Hand${o.name}`);
  });
  scene.updateMatrixWorld(true);
  const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
  // One draw per texture where the parts allow it (same skeleton, bound in place): a model with several
  // materials (a face, a dress, an apron) keeps each part's own texture.
  const parts: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) parts.push(o as THREE.SkinnedMesh); });
  const sources = new Set<THREE.MeshStandardMaterial>();
  const sameBind = parts.every((m) => m.bindMatrix.equals(parts[0].bindMatrix) && m.skeleton.bones.every((b, i) => b === parts[0].skeleton.bones[i]));
  const groups = new Map<THREE.Texture | null, THREE.SkinnedMesh[]>();
  const firstSrc = new Map<THREE.Texture | null, THREE.MeshStandardMaterial>();
  for (const m of parts) {
    const src = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    sources.add(src);
    const key = src.map ?? null;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = []));
    if (!firstSrc.has(key)) firstSrc.set(key, src);
    g.push(m);
  }
  const meshes: THREE.SkinnedMesh[] = [];
  for (const [map, group] of groups) {
    const mat = characterToon(0xffffff, { surface: 'cloth', side: THREE.DoubleSide });
    // The model's colours, sharp at a slant, and its normal map (cloth folds, stitching, armour plates).
    modelMaps(mat, firstSrc.get(map)!);
    const merged = sameBind && group.length > 1 ? mergeGeometries(group.map((m) => m.geometry)) : null;
    if (merged) {
      const one = new THREE.SkinnedMesh(merged, mat);
      one.name = 'body';
      group[0].parent!.add(one);
      one.bind(group[0].skeleton, group[0].bindMatrix);
      for (const m of group) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      meshes.push(one);
    } else for (const m of group) { m.material = mat; meshes.push(m); }
  }
  let heldAxis: THREE.Vector3 | null = null;
  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
    // The bones carry it well away from where it was bound (a roll, a fall): never culled by that.
    m.frustumCulled = false;
    // An arm with an astray hand bone is re-weighted whole first; the cape fix then sees to the other.
    const rebound: string[] = [];
    for (const side of ['Left', 'Right'] as const) {
      const w = spec.wrist?.[side];
      if (w && rebindArm(m, height, side, new THREE.Vector3(...w)) >= 0) rebound.push(side);
    }
    if (spec.capeFix) fixArmWeights(m, height, rebound);
    if (spec.held && holdRigid(m, spec.held) > 0) heldAxis = (m.geometry.userData.heldAxis as THREE.Vector3 | undefined) ?? null;
    if (spec.handFix) fixStrayHandWeights(m, height, m.geometry.userData.held as Set<number> | undefined);
  }
  for (const src of sources) {
    for (const m of [src.normalMap, src.metalnessMap, src.roughnessMap]) m?.dispose();
    src.dispose();
  }

  const bone = (n: string): THREE.Object3D => {
    const b = scene.getObjectByName(B(n));
    if (!b) throw new Error(`model has no ${B(n)} bone`);
    return b;
  };
  const at = (n: string): THREE.Vector3 => bone(n).getWorldPosition(new THREE.Vector3());
  const box = new THREE.Box3().setFromObject(scene);
  const legMid = at('LeftUpLeg').add(at('RightUpLeg')).multiplyScalar(0.5);
  const rest = new Map<string, THREE.Quaternion>();
  scene.traverse((o) => { if ((o as THREE.Bone).isBone) rest.set(o.name, o.getWorldQuaternion(new THREE.Quaternion())); });
  const down = new THREE.Vector3(0, -1, 0);
  const wrist: Prepared['wrist'] = {};
  for (const side of ['Left', 'Right'] as const) {
    const w = spec.wrist?.[side];
    if (w) wrist[side] = new THREE.Vector3(...w).applyMatrix4(bone(side + 'ForeArm').matrixWorld.clone().invert());
  }
  // An arm's line to its true wrist where the hand bone is astray.
  const along = (side: 'Left' | 'Right'): THREE.Vector3 => (spec.wrist?.[side] ? new THREE.Vector3(...spec.wrist[side]!) : at(side + 'Hand')).sub(at(side + 'Arm')).normalize();
  return {
    wrist,
    scene, height, sole: box.min.y, legMid, hips: at('Hips'),
    ankle: at('LeftFoot').y - box.min.y,
    armLen: at('LeftForeArm').distanceTo(at('LeftArm')) + at('LeftHand').distanceTo(at('LeftForeArm')),
    shoulder: Math.abs(at('LeftArm').x - at('RightArm').x) * 0.5,
    rest,
    armDown: [new THREE.Quaternion().setFromUnitVectors(along('Left'), down), new THREE.Quaternion().setFromUnitVectors(along('Right'), down)],
    heldAxis,
  };
}

const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _r = new THREE.Vector3(), _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _j = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _w = new THREE.Quaternion(), _R = new THREE.Quaternion(), _turn = new THREE.Quaternion();
const _u1 = new THREE.Vector3(), _u2 = new THREE.Vector3();
const _fx = new THREE.Vector3(), _fy = new THREE.Vector3(), _fz = new THREE.Vector3(), _m = new THREE.Matrix4(), _rootInv = new THREE.Matrix4();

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
  aimTo(bone, posOf(child, _a), dir);
}

/** Turn a bone the least way so a point it carries (world space now) lies along `dir` from it. */
function aimTo(bone: THREE.Object3D, point: THREE.Vector3, dir: THREE.Vector3): void {
  const cur = _a.copy(point).sub(posOf(bone, _b));
  if (cur.lengthSq() < 1e-10 || dir.lengthSq() < 1e-10) return;
  _q.setFromUnitVectors(cur.normalize(), _d.copy(dir).normalize());
  setWorld(bone, _q.multiply(quatOf(bone, _w)));
}

interface Limb {
  a: THREE.Object3D; b: THREE.Object3D; c: THREE.Object3D;
  ra: THREE.Object3D; rb: THREE.Object3D; rc: THREE.Object3D;
  /** The bind pose to the rig's rest for this limb (an arm hangs; a leg already does). */
  pre: THREE.Quaternion;
  leg: boolean;
  /** This hand holds the weapon. */
  holds: boolean;
  /** The true wrist in the forearm's own space, where the hand bone is astray. */
  tip: THREE.Vector3 | null;
}

const NONE = new THREE.Quaternion();

/** One character wearing a model. */
export class RiggedBody {
  /** The model on the rig, once it has loaded. */
  model: THREE.Object3D | null = null;
  /** How the rig should be proportioned to fit it (after it loads): Humanoid.setProportions. */
  fit: { leg: number; arm: number; shoulder: number } | null = null;
  /** How far each of the model's hands is from the rig's (left, right; world space), where the arms reach from the model's own shoulders. */
  readonly handGap = [new THREE.Vector3(), new THREE.Vector3()] as const;
  /** This wearer's own material (ownMaterial), for a hit flash on it alone. */
  material: THREE.MeshToonMaterial | null = null;
  /** Every part's own material (a model with several textures has several). */
  readonly ownMaterials: THREE.MeshToonMaterial[] = [];
  private readonly spec: ModelSpec;
  private prep: Prepared | null = null;
  private hipOffset = new THREE.Vector3();
  private ankle = 0;
  private readonly restLocal: [THREE.Object3D, THREE.Quaternion][] = [];
  private readonly restWorld = new Map<THREE.Object3D, THREE.Quaternion>();
  private copies: [THREE.Object3D, THREE.Object3D][] = [];
  private limbs: Limb[] = [];
  private hips: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  private drawArm: THREE.Object3D | null = null;
  private gone = false;

  constructor(readonly id: ModelId, private readonly rig: Humanoid, onReady: () => void, private readonly ownMaterial = false) {
    this.spec = MODELS[id];
    // Figures take turns putting the model on (a couple a frame), so a crowd whose model has just arrived
    // does not all change in one frame.
    prepare(id).then((prep) => wearTurn().then(() => {
      if (this.gone) return;
      this.attach(prep);
      onReady();
    }), (err: unknown) => console.warn(`[model] ${this.spec.file} did not load; keeping the figure built in code`, err));
  }

  private attach(prep: Prepared): void {
    this.prep = prep;
    const spec = this.spec, base = this.rig.base;
    const m = cloneSkinned(prep.scene);
    // Its size: as tall as the spec says, or legs as long as the rig's; the rig then takes its proportions.
    const legY = prep.legMid.y - prep.sole;
    const k = spec.height ? spec.height / prep.height : (base.hipHeight - 0.04) / legY;
    const legs = base.thigh + base.shin;
    this.fit = {
      leg: spec.height ? THREE.MathUtils.clamp(1 - (base.hipHeight - 0.04 - legY * k) / legs, 0.3, 1.6) : 1,
      arm: prep.armLen * k / (base.upperArm + base.foreArm),
      shoulder: prep.shoulder * k / base.shoulderWidth,
    };
    // The rig's hip joints sit 0.04 under its hips.
    this.hipOffset.copy(prep.hips).sub(prep.legMid).multiplyScalar(k).add(new THREE.Vector3(0, -0.04, 0));
    this.ankle = prep.ankle * k;
    m.scale.setScalar(k);
    m.position.y = -prep.sole * k;
    if (this.ownMaterial) {
      m.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        const src = mesh.material as THREE.MeshToonMaterial;
        const own = src.clone();
        // A clone leaves the character shader behind.
        own.onBeforeCompile = src.onBeforeCompile;
        own.customProgramCacheKey = src.customProgramCacheKey;
        mesh.material = own;
        this.material ??= own;
        this.ownMaterials.push(own);
      });
    }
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
    // Mirrored, each side of the model follows the rig's other side.
    const mir = !!spec.mirror;
    const held = spec.held?.hand;
    this.limbs = [
      { a: bone('LeftArm'), b: bone('LeftForeArm'), c: bone('LeftHand'), ra: mir ? r.upperArmR : r.upperArmL, rb: mir ? r.foreArmR : r.foreArmL, rc: mir ? r.handR : r.handL, pre: prep.armDown[0], leg: false, holds: held === 'Left', tip: prep.wrist.Left ?? null },
      { a: bone('RightArm'), b: bone('RightForeArm'), c: bone('RightHand'), ra: mir ? r.upperArmL : r.upperArmR, rb: mir ? r.foreArmL : r.foreArmR, rc: mir ? r.handL : r.handR, pre: prep.armDown[1], leg: false, holds: held === 'Right', tip: prep.wrist.Right ?? null },
      { a: bone('LeftUpLeg'), b: bone('LeftLeg'), c: bone('LeftFoot'), ra: mir ? r.thighR : r.thighL, rb: mir ? r.shinR : r.shinL, rc: mir ? r.footR : r.footL, pre: NONE, leg: true, holds: false, tip: null },
      { a: bone('RightUpLeg'), b: bone('RightLeg'), c: bone('RightFoot'), ra: mir ? r.thighL : r.thighR, rb: mir ? r.shinL : r.shinR, rc: mir ? r.footL : r.footR, pre: NONE, leg: true, holds: false, tip: null },
    ];
    this.model = m;
    // Hidden until its first pose: a model just loaded would otherwise show its T-pose for a frame.
    m.visible = false;
    this.unposed = true;
    r.root.add(m);
  }

  /** Loaded but not yet posed (kept hidden till then). */
  private unposed = false;

  /** A rig bone's world position (mirrored across the body when the model is worn mirrored). */
  private rigPos(o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    posOf(o, out);
    if (!this.spec.mirror) return out;
    out.applyMatrix4(_rootInv);
    out.x = -out.x;
    return out.applyMatrix4(this.rig.root.matrixWorld);
  }

  /** A rig bone's world rotation (mirrored likewise). */
  private rigQuat(o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
    quatOf(o, out);
    if (!this.spec.mirror) return out;
    // In the body's own space a mirror across its middle keeps x and flips y and z of the rotation.
    out.premultiply(_w.copy(_R).invert());
    out.y = -out.y;
    out.z = -out.z;
    return out.premultiply(_R);
  }

  /** This bone turned the way the rig's bone is turned from its rest (`pre` first maps the bind pose to that rest). */
  private follow(bone: THREE.Object3D, rigBone: THREE.Object3D, pre: THREE.Quaternion = NONE): void {
    this.rigQuat(rigBone, _q).multiply(pre).multiply(this.restWorld.get(bone)!);
    setWorld(bone, _q);
  }

  /**
   * Pose the model from the rig (after the rig has moved and its bones are current). In first person
   * the head shrinks away, and so does the drawing forearm while the bow is up, as the figure's do.
   * `weaponDir` (world space, the rig's side) points a held weapon.
   */
  pose(firstPerson: boolean, hideDrawArm: boolean, weaponDir?: THREE.Vector3): void {
    const m = this.model, prep = this.prep;
    if (!m || !prep || (!m.visible && !this.unposed)) return;
    if (this.unposed) {
      this.unposed = false;
      m.visible = true;
    }
    const root = this.rig.root;
    quatOf(root, _R);
    _rootInv.copy(root.matrixWorld).invert();
    for (const [b, q] of this.restLocal) b.quaternion.copy(q);
    this.head!.scale.setScalar(firstPerson ? 0.001 : 1);
    this.drawArm!.scale.setScalar(firstPerson && hideDrawArm ? 0.001 : 1);
    m.updateMatrixWorld(true);
    // The hips: where the rig's are (the model's hip joints on the rig's).
    const hips = this.hips!;
    this.rig.hips.localToWorld(_t.copy(this.hipOffset));
    if (this.spec.mirror) this.rigPosFromWorld(_t);
    hips.parent!.worldToLocal(_t);
    hips.position.copy(_t);
    for (const [bone, rigBone] of this.copies) this.follow(bone, rigBone);
    const lift = (this.ankle - this.rig.base.ankle) * this.rig.dims.scale;
    for (const l of this.limbs) {
      // Turned as the rig's limb is (that keeps its twist), then bent so the hand or foot lands on the rig's.
      this.follow(l.a, l.ra, l.pre);
      this.follow(l.b, l.rb, l.pre);
      const at = posOf(l.a, _r);
      const l1 = at.distanceTo(posOf(l.b, _b)), l2 = posOf(l.b, _b).distanceTo(this.tipOf(l, _c));
      this.rigPos(l.rc, _t);
      this.rigPos(l.rb, _pole);
      if (!l.leg && this.spec.armsFromShoulders) {
        // From the model's shoulder: the rig's reach, scaled to the model's arm.
        const rs = this.rigPos(l.ra, _u1);
        const reach = rs.distanceTo(this.rigPos(l.rb, _u2)) + _u2.distanceTo(_t);
        const k = reach > 1e-6 ? (l1 + l2) / reach : 1;
        _t.sub(rs).multiplyScalar(k).add(at);
        _pole.sub(rs).multiplyScalar(k).add(at);
      }
      // A foot: the sole goes where the rig's sole is (the model's ankle may stand higher than the rig's).
      if (l.leg) _t.addScaledVector(this.footFrame(l.rc), lift);
      solveTwoBone(at, _t, _pole, l1, l2, _j);
      aim(l.a, l.b, _d.subVectors(_j, at));
      if (l.tip) aimTo(l.b, this.tipOf(l, _u2), _c.subVectors(_t, posOf(l.b, _b)));
      else aim(l.b, l.c, _c.subVectors(_t, posOf(l.b, _b)));
      if (l.leg) {
        // Toes where the rig's foot points, sole level with the body's up. Not the rig foot's own rotation:
        // the authored clips roll it half a turn about the toe line, which would stand the model on its toes.
        this.footFrame(l.rc);
        _q.setFromRotationMatrix(_m.makeBasis(_fx, _fy, _fz)).multiply(this.restWorld.get(l.c)!);
        setWorld(l.c, _q);
      } else {
        // (An astray hand bone carries nothing now: it stays as it hangs from the forearm.)
        if (!l.tip) this.follow(l.c, l.rc, l.pre);
        if (this.spec.armsFromShoulders) this.tipOf(l, this.handGap[l === this.limbs[0] ? 0 : 1]).sub(posOf(l.rc, _a));
      }
      if (l.holds && weaponDir && prep.heldAxis) this.pointWeapon(l.c, prep.heldAxis, weaponDir);
    }
  }

  /** Where a limb ends: its hand or foot bone, or its true wrist where the hand bone is astray. */
  private tipOf(l: Limb, out: THREE.Vector3): THREE.Vector3 {
    return l.tip ? out.copy(l.tip).applyMatrix4(l.b.matrixWorld) : posOf(l.c, out);
  }

  /** Mirror a world point across the body's middle (in place). */
  private rigPosFromWorld(p: THREE.Vector3): void {
    p.applyMatrix4(_rootInv);
    p.x = -p.x;
    p.applyMatrix4(this.rig.root.matrixWorld);
  }

  /** Turn the hand the least way so its weapon (bind-space `axis` from the hand) points along `dir`. */
  private pointWeapon(hand: THREE.Object3D, axis: THREE.Vector3, dir: THREE.Vector3): void {
    _d.copy(dir);
    if (this.spec.mirror) {
      _d.applyQuaternion(_w.copy(_R).invert());
      _d.x = -_d.x;
      _d.applyQuaternion(_R);
    }
    // Where the weapon points now: its bind direction carried by the hand's turn from its bind pose.
    quatOf(hand, _q);
    _a.copy(axis).applyQuaternion(_w.copy(this.restWorld.get(hand)!).invert()).applyQuaternion(_q);
    // (Not _p: setWorld works in it.)
    _turn.setFromUnitVectors(_a.normalize(), _d.normalize());
    setWorld(hand, _turn.multiply(quatOf(hand, _q)));
  }

  /**
   * The frame a foot stands in (into _fx left, _fy up, _fz toward the toes, world space): the toes the way
   * the rig's foot points (its +Z, whatever its roll), up the body's up. Returns the up.
   */
  private footFrame(rigFoot: THREE.Object3D): THREE.Vector3 {
    this.rigQuat(rigFoot, _q);
    _fz.set(0, 0, 1).applyQuaternion(_q);
    _fy.set(0, 1, 0).applyQuaternion(_R);
    _fx.crossVectors(_fy, _fz);
    if (_fx.lengthSq() < 1e-8) _fx.set(1, 0, 0).applyQuaternion(_R);
    _fx.normalize();
    _fy.crossVectors(_fz, _fx).normalize();
    return _fy;
  }

  dispose(): void {
    this.gone = true;
    // Geometry, the shared material and textures are kept for every wearer of the model: only the clone goes.
    this.model?.removeFromParent();
    this.model = null;
    for (const m of this.ownMaterials) m.dispose();
    this.ownMaterials.length = 0;
    this.material = null;
  }
}

/** Start loading a model ahead of need (the hero picker, a land with goblins). */
export function preloadBody(id: ModelId): void {
  void prepare(id).catch(() => undefined);
}
