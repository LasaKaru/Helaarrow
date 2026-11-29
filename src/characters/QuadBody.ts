import * as THREE from 'three';
import { loadModel } from '../core/gltf';
import { wearTurn } from '../core/modelLoads';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { toonUnique } from '../render/Materials';

/**
 * A rigged four-legged animal (a .glb from Tripo's animal rigger: a spine, a head, a tail and four leg
 * chains, named loosely) walked by code. The legs are found from the skeleton itself: chains that end
 * near the ground and are not the tail. At load each leg is straightened under the body (the models come
 * caught mid-stride); then a gait swings them about the body's side-to-side axis, the head nods and the
 * tail swishes.
 */
const QUADS = {
  // The black warhorse: every horse (ridden, tamed, in traffic, under enemy riders) and a companion.
  horse: { file: 'models/horse.glb', back: 1.45 },
  // The silver demon lion: a companion.
  lion: { file: 'models/lion.glb', back: 0.95 },
  // The elephant (rigged from a static model by the build, sandbox/README): wild herds, the Perahera tuskers,
  // the ones you tame and ride. `back` is its spine height at the built elephant's size 2.6.
  elephant: { file: 'models/elephant.glb', back: 2.05 },
} as const;
export type QuadId = keyof typeof QUADS;

/** Every animal's file (the idle prefetch). */
export const QUAD_FILES: string[] = Object.values(QUADS).map((q) => q.file);

interface LegDef {
  /** Bone names root (hip or shoulder) to foot. */
  chain: string[];
  front: boolean;
  /** +1 the animal's left, -1 its right. */
  side: number;
}

interface QuadTemplate {
  scene: THREE.Object3D;
  /** Turns the model's forward to +z; model units to metres; the soles' height (model units). */
  yaw: number;
  scale: number;
  sole: number;
  legs: LegDef[];
  head: string | null;
  tail: string | null;
  /** Side-to-side axis, model space (the swing axis). */
  lateral: THREE.Vector3;
  /** Each bone's world rotation in the straightened rest pose (model space). */
  rest: Map<string, THREE.Quaternion>;
}

const cache = new Map<QuadId, Promise<QuadTemplate>>();

const _q = new THREE.Quaternion(), _p = new THREE.Quaternion();

function load(id: QuadId): Promise<QuadTemplate> {
  let p = cache.get(id);
  if (p) return p;
  p = loadModel(QUADS[id].file, (gltf) => build(gltf.scene, QUADS[id].back), (t) => t.scene);
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}

/** Start loading an animal ahead of need. */
export function preloadQuad(id: QuadId): void {
  void load(id).catch(() => undefined);
}

function build(scene: THREE.Object3D, back: number): QuadTemplate {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const src = m.material as THREE.MeshStandardMaterial;
    const mat = toonUnique(0xffffff, { clean: true, side: THREE.DoubleSide });
    if (src.map) mat.map = src.map;
    src.dispose();
    m.material = mat;
    m.castShadow = true;
    m.frustumCulled = false;
  });
  const bones: THREE.Bone[] = [];
  scene.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
  const at = (b: THREE.Object3D): THREE.Vector3 => b.getWorldPosition(new THREE.Vector3());
  const height = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).y;
  const named = (re: RegExp): THREE.Bone[] => bones.filter((b) => re.test(b.name));
  // Forward: from the tail to the head, level.
  const heads = named(/Head/), tails = named(/Tail/);
  const headTip = heads.length ? at(heads[heads.length - 1]) : new THREE.Vector3(0, 0, 1);
  const tailRoot = tails.length ? at(tails[0]) : new THREE.Vector3(0, 0, -1);
  const fwd = headTip.clone().sub(tailRoot).setY(0).normalize();
  const lateral = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
  const centre = headTip.clone().add(tailRoot).multiplyScalar(0.5);
  // Legs: leaf bones near the ground, not on the tail, walked up to where they branch from the body.
  const boneKids = (b: THREE.Object3D): THREE.Object3D[] => b.children.filter((c) => (c as THREE.Bone).isBone);
  const onTail = (b: THREE.Object3D): boolean => { for (let o: THREE.Object3D | null = b; o; o = o.parent) if (/Tail/.test(o.name)) return true; return false; };
  const legs: LegDef[] = [];
  for (const foot of bones) {
    if (boneKids(foot).length || at(foot).y > height * 0.3 || onTail(foot)) continue;
    const chain: THREE.Object3D[] = [foot];
    let o = foot.parent;
    while (o && (o as THREE.Bone).isBone && boneKids(o).length === 1 && !/Spine|Root|Head/.test(o.name)) { chain.unshift(o); o = o.parent; }
    if (chain.length < 3) continue;
    const root = at(chain[0]);
    legs.push({ chain: chain.map((b) => b.name), front: root.clone().sub(centre).dot(fwd) > 0, side: Math.sign(at(foot).sub(centre).dot(lateral)) || 1 });
  }
  // Straighten each leg under its root: the standing pose the gait swings from.
  const down = new THREE.Vector3(0, -1, 0);
  for (const leg of legs) {
    for (let i = 0; i < leg.chain.length - 1; i++) {
      const b = scene.getObjectByName(leg.chain[i])!, c = scene.getObjectByName(leg.chain[i + 1])!;
      scene.updateMatrixWorld(true);
      const cur = at(c).sub(at(b)).normalize();
      _q.setFromUnitVectors(cur, down).multiply(b.getWorldQuaternion(_p));
      b.parent!.getWorldQuaternion(_p);
      b.quaternion.copy(_p.invert().multiply(_q));
    }
  }
  scene.updateMatrixWorld(true);
  const rest = new Map<string, THREE.Quaternion>();
  for (const b of bones) rest.set(b.name, b.getWorldQuaternion(new THREE.Quaternion()));
  const sole = Math.min(...legs.map((l) => at(scene.getObjectByName(l.chain[l.chain.length - 1])!).y));
  // As tall at the back as asked: the highest spine bone.
  const spineTop = Math.max(...named(/Spine/).map((b) => at(b).y), sole + height * 0.5);
  return {
    scene, yaw: Math.atan2(fwd.x, fwd.z), scale: back / (spineTop - sole), sole, legs,
    head: heads[0]?.name ?? null, tail: tails[0]?.name ?? null, lateral, rest,
  };
}

/** One moving bone: its rest rotation (local) and the local axis it swings about. */
interface Swing { bone: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3 }

/** One animal of a kind, walked by code. */
export class QuadBody {
  /** The animal (in its holder), once loaded: add `root` where it should stand. */
  readonly root = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private legs: { hip: Swing; knee: Swing | null; front: boolean; side: number }[] = [];
  private head: Swing | null = null;
  private tail: Swing | null = null;
  private phase = Math.random();
  private t = Math.random() * 10;
  private gone = false;
  /** 0..1: settled on its haunches (a resting companion). */
  sit = 0;

  /** `scale`: this animal's size against its kind's (a calf, a great tusker). */
  constructor(readonly id: QuadId, onReady?: () => void, scale = 1) {
    this.root.scale.setScalar(scale);
    // Animals take turns with the figures putting their model on (src/core/modelLoads.ts).
    load(id).then((t) => wearTurn().then(() => {
      if (this.gone) return;
      this.wear(t);
      onReady?.();
    }), (err: unknown) => console.warn(`[animal] ${QUADS[id].file} did not load`, err));
  }

  get ready(): boolean {
    return this.model !== null;
  }

  private wear(t: QuadTemplate): void {
    const m = cloneSkinned(t.scene);
    const holder = new THREE.Group();
    holder.rotation.y = -t.yaw;
    holder.scale.setScalar(t.scale);
    m.position.y = -t.sole;
    holder.add(m);
    this.root.add(holder);
    const swing = (name: string | null, axisModel: THREE.Vector3): Swing | null => {
      if (!name) return null;
      const bone = m.getObjectByName(name), rest = t.rest.get(name);
      if (!bone || !rest) return null;
      return { bone, rest: bone.quaternion.clone(), axis: axisModel.clone().applyQuaternion(rest.clone().invert()).normalize() };
    };
    this.legs = t.legs.map((l) => ({ hip: swing(l.chain[0], t.lateral)!, knee: swing(l.chain[1], t.lateral), front: l.front, side: l.side })).filter((l) => l.hip);
    this.head = swing(t.head, t.lateral);
    this.tail = swing(t.tail, new THREE.Vector3(0, 1, 0));
    this.model = m;
  }

  /** Walk, trot or gallop at `speed` m/s (a stride of about `stride` m); `alert` lifts the head. */
  update(dt: number, speed: number, alert = false): void {
    if (!this.model) return;
    this.t += dt;
    const moving = speed > 0.3;
    const gallop = speed > 9, trot = speed > 4;
    this.phase = (this.phase + dt * (gallop ? 2.3 : trot ? 1.9 : Math.min(1, speed / 1.5) * 1.15)) % 1;
    const swingAmp = gallop ? 0.6 : trot ? 0.45 : 0.3;
    const turn = (s: Swing, angle: number): void => { s.bone.quaternion.copy(s.rest).multiply(_q.setFromAxisAngle(s.axis, angle)); };
    for (const l of this.legs) {
      // A trot pairs the diagonals; a gallop runs the fronts together and the hinds together.
      const off = gallop ? (l.front ? 0 : 0.45) + (l.side > 0 ? 0.08 : 0) : (l.front === l.side > 0 ? 0 : 0.5);
      const a = (this.phase + off) * Math.PI * 2;
      const swing = moving ? Math.sin(a) * swingAmp : 0;
      // On the forward swing the lower leg folds (a front knee back, a hind hock forward).
      const lift = moving ? Math.max(0, Math.cos(a)) * swingAmp * 1.4 : 0;
      const haunch = !l.front ? this.sit : 0;
      turn(l.hip, -swing + haunch * 1.1);
      if (l.knee) turn(l.knee, (l.front ? lift : -lift) - haunch * 1.6);
    }
    if (this.head) turn(this.head, (moving ? Math.sin(this.phase * Math.PI * 4) * 0.06 : Math.sin(this.t * 0.7) * 0.04) + (alert ? -0.25 : 0));
    if (this.tail) turn(this.tail, Math.sin(this.t * 2.1) * (moving ? 0.15 : 0.35));
    const bounce = moving ? Math.abs(Math.sin(this.phase * Math.PI * 2 * (trot ? 1 : 2))) * (gallop ? 0.08 : trot ? 0.05 : 0.02) : 0;
    this.root.position.y = bounce - this.sit * 0.12;
    this.root.rotation.x = -this.sit * 0.25;
  }

  dispose(): void {
    this.gone = true;
    this.root.removeFromParent();
    this.model = null;
  }
}
