import * as THREE from 'three';
import { loadModel } from '../core/gltf';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { modelMaps, toonClean, toonUnique } from '../render/Materials';

/**
 * The raven (public/models/raven.glb, a rigged model caught mid-flight): it faces along (-1, 0, 1) in
 * its own space, its wings are the bone_14 and bone_25 chains (with their second joints bone_16 and
 * bone_27), its tail tripo::Tail_0. The loader drops the ':' from names.
 */
/** The raven's file (the idle prefetch). */
export const RAVEN_FILE = 'models/raven.glb';
const RAVEN = { file: RAVEN_FILE, forward: new THREE.Vector3(-1, 0, 1).normalize(), wings: [['bone_14', 'bone_16', 1], ['bone_25', 'bone_27', -1]] as const, tail: 'tripoTail_0', span: ['bone_17', 'bone_28'] } as const;

interface RavenTemplate {
  scene: THREE.Object3D;
  /** Model units to the crow's body units (as wide as the built crow), and its middle. */
  scale: number;
  centre: THREE.Vector3;
  /** Each bone's bind rotation in the model's own space. */
  rest: Map<string, THREE.Quaternion>;
}

let ravenP: Promise<RavenTemplate> | null = null;

function loadRaven(): Promise<RavenTemplate> {
  if (ravenP) return ravenP;
  ravenP = loadModel(RAVEN.file, (gltf) => {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      const mat = toonUnique(0xffffff, { clean: true, side: THREE.DoubleSide });
      modelMaps(mat, src);
      src.dispose();
      m.material = mat;
      m.castShadow = true;
      m.frustumCulled = false;
    });
    const at = (n: string): THREE.Vector3 => scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    const rest = new Map<string, THREE.Quaternion>();
    scene.traverse((o) => { if ((o as THREE.Bone).isBone) rest.set(o.name, o.getWorldQuaternion(new THREE.Quaternion())); });
    const centre = new THREE.Box3().setFromObject(scene).getCenter(new THREE.Vector3());
    // As wide, wingtip to wingtip, as the crow built in code.
    return { scene, scale: 2.1 / at(RAVEN.span[0]).distanceTo(at(RAVEN.span[1])), centre, rest };
  }, (t) => t.scene);
  ravenP.catch(() => { ravenP = null; });
  return ravenP;
}

/** Start loading the raven ahead of need. */
export function preloadRaven(): void {
  void loadRaven().catch(() => undefined);
}

/** One raven's moving bone: its bind rotation and the local axis it turns about. */
interface Flap { bone: THREE.Object3D; bind: THREE.Quaternion; axis: THREE.Vector3; side: number }
const _fq = new THREE.Quaternion();

/**
 * Ink crow familiar (ref 33–41 s). Body, head, beak, fanned tail and
 * two-segment wings with feather fingers; animated procedurally.
 */
export class CrowModel {
  readonly root = new THREE.Group();
  /** The raven's wings (roots and tips) and tail, once it has loaded. */
  private raven: { wings: Flap[]; tips: Flap[]; tail: Flap | null } | null = null;
  private gone = false;
  private readonly body = new THREE.Group();
  private readonly wingL = new THREE.Group();
  private readonly wingR = new THREE.Group();
  private readonly tipL = new THREE.Group();
  private readonly tipR = new THREE.Group();
  private readonly tail = new THREE.Group();
  private flapPhase = 0;

  /** `detailed`: wear the raven model (a swarm of little crows keeps the light figure built in code). */
  constructor(detailed = true) {
    const black = toonClean(0x16161a);
    const grey = toonClean(0x3a3a44);
    const beakMat = toonClean(0x2a2a2a);
    this.root.add(this.body);
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      p.add(mesh);
      return mesh;
    };
    const torso = add(this.body, new THREE.SphereGeometry(0.22, 14, 10), black);
    torso.scale.set(0.9, 0.8, 1.6);
    const head = add(this.body, new THREE.SphereGeometry(0.13, 12, 10), black, 0, 0.08, 0.36);
    head.scale.set(0.9, 0.9, 1.1);
    const beak = add(this.body, new THREE.ConeGeometry(0.05, 0.2, 6), beakMat, 0, 0.06, 0.52);
    beak.rotation.x = Math.PI / 2;
    for (const s of [1, -1]) {
      const eye = add(this.body, new THREE.SphereGeometry(0.018, 6, 6), toonClean(0xf2d22e), s * 0.07, 0.12, 0.43);
      eye.castShadow = false;
    }
    this.body.add(this.tail);
    this.tail.position.set(0, 0.02, -0.32);
    for (let k = -3; k <= 3; k++) {
      const f = add(this.tail, new THREE.BoxGeometry(0.06, 0.012, 0.38), k % 2 === 0 ? black : grey, k * 0.035, 0, -0.18);
      f.rotation.y = k * 0.12;
    }
    const wing = (g: THREE.Group, tip: THREE.Group, s: number): void => {
      this.body.add(g);
      g.position.set(s * 0.14, 0.08, 0.05);
      const inner = add(g, new THREE.BoxGeometry(0.55, 0.03, 0.34), black, s * 0.28, 0, -0.04);
      inner.rotation.y = s * 0.05;
      g.add(tip);
      tip.position.set(s * 0.55, 0, 0);
      for (let k = 0; k < 6; k++) {
        const f = add(tip, new THREE.BoxGeometry(0.42, 0.015, 0.075), k % 2 ? grey : black, s * 0.22, 0, 0.1 - k * 0.07);
        f.rotation.y = -s * (0.08 * k - 0.1);
      }
    };
    wing(this.wingL, this.tipL, 1);
    wing(this.wingR, this.tipR, -1);
    this.root.scale.setScalar(1.6);
    if (detailed) loadRaven().then((t) => { if (!this.gone) this.wearRaven(t); }, () => undefined);
  }

  /** The raven has loaded: it takes the built crow's place, facing its way, and flaps its wings. */
  private wearRaven(t: RavenTemplate): void {
    const model = cloneSkinned(t.scene);
    model.position.copy(t.centre).negate();
    const holder = new THREE.Group();
    // Its forward, (-1, 0, 1), turned to the crow's (+z).
    holder.rotation.y = Math.PI / 4;
    holder.scale.setScalar(t.scale);
    holder.add(model);
    for (const o of [...this.body.children]) o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.visible = false; });
    this.body.add(holder);
    const flap = (name: string, side: number, axisModel: THREE.Vector3): Flap | null => {
      const bone = model.getObjectByName(name);
      const rest = t.rest.get(name);
      if (!bone || !rest) return null;
      // The model-space axis, in the bone's own frame: a turn about it there is a turn about that axis at rest.
      return { bone, bind: bone.quaternion.clone(), axis: axisModel.clone().applyQuaternion(rest.clone().invert()).normalize(), side };
    };
    const lateral = new THREE.Vector3(1, 0, 1).normalize();
    const wings: Flap[] = [], tips: Flap[] = [];
    for (const [root, tip, side] of RAVEN.wings) {
      const a = flap(root, side, RAVEN.forward), b = flap(tip, side, RAVEN.forward);
      if (a) wings.push(a);
      if (b) tips.push(b);
    }
    this.raven = { wings, tips, tail: flap(RAVEN.tail, 1, lateral) };
  }

  /** Wearing the raven (loaded)? */
  get wearsRaven(): boolean {
    return this.raven !== null;
  }

  dispose(): void {
    this.gone = true;
  }

  /**
   * @param flap 0 = glide, 1 = full flapping
   * @param bank roll angle (rad), @param pitch nose pitch (rad)
   */
  update(dt: number, flap: number, bank: number, pitch: number, boost: boolean): void {
    const freq = boost ? 11 : 7;
    this.flapPhase += dt * freq * (0.3 + flap);
    const a = Math.sin(this.flapPhase) * (0.15 + flap * 0.75);
    const tipA = Math.sin(this.flapPhase - 0.8) * (0.1 + flap * 0.6);
    const fold = boost ? 0.35 : 0;
    this.wingL.rotation.set(0, -fold, a);
    this.wingR.rotation.set(0, fold, -a);
    this.tipL.rotation.set(0, -fold * 0.8, tipA * 0.8);
    this.tipR.rotation.set(0, fold * 0.8, -tipA * 0.8);
    this.tail.rotation.x = -pitch * 0.4;
    this.body.rotation.set(-pitch, 0, -bank);
    this.body.position.y = -a * 0.06;
    const r = this.raven;
    if (r) {
      // The model is caught with its wings high: flap about a lower middle. A dive (boost) folds them in.
      const set = (f: Flap, angle: number): void => { f.bone.quaternion.copy(f.bind).multiply(_fq.setFromAxisAngle(f.axis, angle * f.side)); };
      for (const w of r.wings) set(w, a * 1.1 - 0.5 - fold);
      for (const w of r.tips) set(w, tipA * 0.9 - 0.15);
      if (r.tail) set(r.tail, pitch * 0.4);
    }
  }
}
