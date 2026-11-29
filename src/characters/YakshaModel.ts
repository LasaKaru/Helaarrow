import * as THREE from 'three';
import { Humanoid, YAKSHA_DIMS, type AnimInput } from './Humanoid';
import { limbGeometry, latheGeometry, sphereShell, clubGeometry, disposeOwnedGeometry, mergeRigParts } from './parts';
import { characterToon, flat, type CharSurface } from '../render/Materials';
import type { MaskDef } from '../../shared/masks';
import type { HeadStyle } from '../../shared/families';
import { characterStyle } from './HeroModel';
import { RiggedBody, type ModelId } from './RiggedBody';

export interface YakshaLook {
  scale: number;
  body: number;
  armor: number;
  weapon: 'club' | 'rock';
  crownSpikes: number;
  /** Eastern families (F26) wear their own heads; default two horns. */
  head?: HeadStyle;
  /** Tusks jutting up from the jaw (the Anime look's orc-like horde). */
  tusks?: boolean;
  /** A rigged 3D model worn over the skeleton instead (src/characters/RiggedBody.ts), with its own weapon. */
  model?: ModelId;
}

/** The Anime look's horde (set by the game): grey-green hides, leather gear, tusks and wild manes. */
export const yakshaStyle = { anime: false };

/**
 * Yaksha (the "ogres" of the reference): tall, slender, red-skinned masked
 * demons with horned crowns, strapped harnesses and huge spiked clubs.
 */
const TELEGRAPH = new THREE.Color(0xff1a2e);

function lookKey(l: YakshaLook): string {
  return `${l.scale}|${l.body}|${l.armor}|${l.weapon}|${l.crownSpikes}|${l.head ?? ''}|${l.tusks ? 't' : ''}|${characterStyle.chunky ? 'c' : ''}|${l.model ?? ''}`;
}

/**
 * The chunky style (V6) for Yakshas: what the heroes have — short sturdy legs, a big head, big hands and feet,
 * broad shoulders, thick limbs — but kept a demon's: the arms stay long and the whole figure a little taller.
 */
export const YAKSHA_CHUNKY = { leg: 0.72, arm: 0.92, shoulder: 1.3, wide: 1.3, limb: 1.5, head: 1.45, hand: 1.6, foot: 1.4, height: 1.1, belly: 1.08 } as const;
/**
 * The Anime look's horde: bulky brutes like the orcs of the reference film. A barrel chest and gut on
 * short heavy legs, massive arms that hang low, huge fists, broad shoulders and a heavy, low-set head.
 */
export const YAKSHA_ORC = { leg: 0.8, arm: 1.02, shoulder: 1.6, wide: 1.75, limb: 2.0, head: 1.3, hand: 1.9, foot: 1.55, height: 1.02, belly: 1.25 } as const;
type Proportions = { readonly [K in keyof typeof YAKSHA_CHUNKY]: number };

export class YakshaModel {
  readonly rig: Humanoid;
  private readonly materials: THREE.MeshToonMaterial[] = [];
  private readonly flashColor = new THREE.Color(0xffffff);
  private readonly baseEmissive: THREE.Color[] = [];
  readonly weapon: THREE.Mesh | null;
  readonly rock: THREE.Mesh | null;
  private flash = 0;

  constructor(look: YakshaLook) {
    this.rig = new Humanoid({ ...YAKSHA_DIMS, scale: look.scale });
    // Heavy, wide-stanced motion from the ogre clips (P1).
    this.rig.clipSet = 'ogre';
    const r = this.rig;
    const mat = (c: number, side: THREE.Side = THREE.FrontSide, surface: CharSurface = 'plain'): THREE.MeshToonMaterial => {
      const m = characterToon(c, { side, surface });
      this.materials.push(m);
      this.baseEmissive.push(m.emissive.clone());
      return m;
    };
    // Demon hide takes the skin's warm light, armour the metal's shine (R3).
    const body = mat(look.body, THREE.FrontSide, 'skin');
    const armor = mat(look.armor, THREE.FrontSide, 'metal');
    const armorDark = mat(new THREE.Color(look.armor).multiplyScalar(0.55).getHex(), THREE.FrontSide, 'metal');
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Pelvis + loincloth plates.
    add(r.hips, latheGeometry('yk-pelvis', [[0.1, -0.1], [0.125, -0.03], [0.11, 0.05]]), armorDark, 0, 0, 0, 1, 1, 0.8);
    add(r.hips, new THREE.BoxGeometry(0.16, 0.3, 0.02), armor, 0, -0.19, 0.1).rotation.x = 0.08;
    add(r.hips, new THREE.BoxGeometry(0.18, 0.34, 0.02), armor, 0, -0.2, -0.1).rotation.x = -0.08;
    // Slender waist and chest.
    add(r.spine, latheGeometry('yk-waist', [[0.11, -0.04], [0.085, 0.08], [0.11, 0.22]]), body, 0, 0, 0, 1, 1, 0.78);
    add(r.spine, new THREE.TorusGeometry(0.1, 0.022, 6, 16), armorDark, 0, 0.0, 0, 1, 1, 0.8).rotation.x = Math.PI / 2;
    add(r.chest, latheGeometry('yk-chest', [[0.11, 0], [0.145, 0.1], [0.15, 0.18], [0.08, 0.24], [0.04, 0.26]]), body, 0, 0, 0, 1, 1, 0.72);
    // Cross harness straps.
    for (const s of [1, -1]) {
      const strap = add(r.chest, new THREE.TorusGeometry(0.15, 0.014, 5, 20), armorDark, 0, 0.11, 0, 1, 1.25, 0.78);
      strap.rotation.set(0, 0, s * 0.55);
    }
    // Spiked pauldron on the club arm, plain on the other.
    const pR = add(r.chest, sphereShell(0.09, 0, Math.PI * 2, 0, Math.PI * 0.55), armor, -0.2, 0.2, 0, 1, 0.8, 1);
    pR.rotation.z = 0.6;
    for (let k = 0; k < 4; k++) {
      const sp = add(pR, new THREE.ConeGeometry(0.018, 0.09, 5), armorDark, Math.cos(k * 1.6) * 0.05, 0.08, Math.sin(k * 1.6) * 0.05);
      sp.rotation.set(Math.sin(k) * 0.3, 0, Math.cos(k) * 0.3);
    }
    add(r.chest, sphereShell(0.075, 0, Math.PI * 2, 0, Math.PI * 0.5), armor, 0.19, 0.2, 0, 1, 0.75, 1).rotation.z = -0.6;
    add(r.neck, limbGeometry(0.12, 0.04, 0.05), body, 0, 0.1, 0);

    // Head: elongated red mask-face, white glaring eyes, horned crown.
    add(r.head, new THREE.SphereGeometry(0.1, 20, 16), body, 0, 0.08, 0.005, 0.92, 1.2, 1);
    for (const s of [1, -1]) {
      const eye = add(r.head, new THREE.CircleGeometry(0.024, 12), flat(0xffffff), s * 0.038, 0.085, 0.093, 1.2, 0.55, 1);
      eye.rotation.set(0, s * 0.35, s * 0.35);
      eye.castShadow = false;
      const pupil = add(r.head, new THREE.CircleGeometry(0.008, 8), flat(0x111111), s * 0.036, 0.083, 0.097);
      pupil.rotation.y = s * 0.35;
      pupil.castShadow = false;
    }
    const mouth = add(r.head, new THREE.PlaneGeometry(0.05, 0.008), flat(0x220000), 0, 0.02, 0.1);
    mouth.castShadow = false;
    this.mouth = mouth;
    if (look.tusks) {
      // Pointed ears swept out to the sides, a broad jaw, two tusks from it, and a heavy brow over the eyes.
      for (const s of [1, -1]) {
        const ear = add(r.head, new THREE.ConeGeometry(0.022, 0.1, 5), body, s * 0.1, 0.09, -0.01, 0.6, 1, 1);
        ear.rotation.set(-0.3, 0, -s * 1.25);
      }
      add(r.head, new THREE.SphereGeometry(0.075, 12, 8), body, 0, 0.02, 0.04, 1.25, 0.7, 1);
      for (const s of [1, -1]) {
        const tusk = add(r.head, new THREE.ConeGeometry(0.013, 0.06, 6), flat(0xf0e8d6), s * 0.032, 0.035, 0.098);
        tusk.rotation.set(0.25, 0, -s * 0.25);
      }
      add(r.head, new THREE.BoxGeometry(0.11, 0.022, 0.03), body, 0, 0.115, 0.088).rotation.x = -0.25;
    }
    add(r.head, sphereShell(0.108, 0, Math.PI * 2, 0, Math.PI * 0.38), armor, 0, 0.1, -0.005, 1, 1.05, 1);
    const spikes = look.crownSpikes;
    for (let k = 0; k < spikes; k++) {
      const a = (k / spikes) * Math.PI * 2;
      const sp = add(r.head, new THREE.ConeGeometry(0.02, 0.1 + (k % 2) * 0.04, 5), armorDark, Math.sin(a) * 0.085, 0.19, Math.cos(a) * 0.085);
      sp.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
    }
    const head = look.head ?? 'horns';
    if (head === 'horns') {
      for (const s of [1, -1]) {
        const horn = add(r.head, new THREE.ConeGeometry(0.03, 0.22, 6), armorDark, s * 0.09, 0.17, -0.01);
        horn.rotation.set(0.2, 0, -s * 0.75);
      }
    } else if (head === 'one-horn') {
      // Dokkaebi: a single horn from the brow, and a shaggy topknot.
      add(r.head, new THREE.ConeGeometry(0.035, 0.24, 6), armorDark, 0, 0.24, 0.03).rotation.x = 0.25;
      add(r.head, new THREE.SphereGeometry(0.06, 8, 6), armorDark, 0, 0.18, -0.07, 1.2, 0.8, 1);
    } else if (head === 'ram') {
      // Migoi: curled ram horns and a shaggy mane.
      for (const s of [1, -1]) {
        const curl = add(r.head, new THREE.TorusGeometry(0.065, 0.028, 6, 12, Math.PI * 1.6), armorDark, s * 0.14, 0.15, -0.01);
        curl.rotation.set(0, s * Math.PI / 2, 0.4);
      }
      add(r.head, sphereShell(0.135, Math.PI, Math.PI, 0, Math.PI * 0.7), body, 0, 0.07, -0.02, 1.05, 1.2, 1);
    } else if (head === 'hood') {
      // Naga: a spread cobra hood behind the head.
      add(r.head, sphereShell(0.2, Math.PI, Math.PI, 0, Math.PI * 0.8), mat(look.armor, THREE.DoubleSide), 0, 0.05, -0.05, 0.95, 1.3, 0.35);
    } else if (head === 'wrap') {
      // Ghul: a sand-wrap round the brow, its tail hanging down the back.
      add(r.head, new THREE.TorusGeometry(0.1, 0.03, 6, 16), armorDark, 0, 0.14, 0, 1, 1, 0.95).rotation.x = Math.PI / 2;
      add(r.head, new THREE.BoxGeometry(0.06, 0.22, 0.015), armorDark, 0, 0.02, -0.11).rotation.x = 0.2;
    } else if (head === 'qing') {
      // Jiangshi (X5): an official's round cap with a flat brim, and a paper talisman over the face.
      add(r.head, new THREE.CylinderGeometry(0.13, 0.13, 0.015, 16), armorDark, 0, 0.17, 0);
      add(r.head, new THREE.CylinderGeometry(0.08, 0.095, 0.09, 14), armorDark, 0, 0.215, 0);
      add(r.head, new THREE.SphereGeometry(0.02, 8, 6), mat(0xc8201e), 0, 0.27, 0);
      add(r.head, new THREE.PlaneGeometry(0.05, 0.12), mat(0xf2d64a, THREE.DoubleSide), 0, 0.06, 0.112).rotation.x = -0.1;
    } else if (head === 'antlers') {
      // Leshy (X5): branching antlers like dead birch.
      for (const s of [1, -1]) {
        const beam = add(r.head, new THREE.CylinderGeometry(0.012, 0.022, 0.26, 5), armorDark, s * 0.07, 0.25, -0.02);
        beam.rotation.set(0, 0, -s * 0.5);
        for (let k = 0; k < 3; k++) {
          const tine = add(r.head, new THREE.CylinderGeometry(0.006, 0.012, 0.1, 4), armorDark, s * (0.1 + k * 0.035), 0.27 + k * 0.05, -0.02);
          tine.rotation.set(0, 0, s * 0.6);
        }
      }
    } else if (head === 'mane') {
      // Curupira (X5): a crest of flame-red hair.
      for (let k = 0; k < 7; k++) {
        const a = (k / 6 - 0.5) * 2.2;
        const flame = add(r.head, new THREE.ConeGeometry(0.03, 0.16 - Math.abs(a) * 0.03, 5), armor, Math.sin(a) * 0.07, 0.18, Math.cos(a) * 0.03 - 0.03);
        flame.rotation.set(-0.3, 0, -a * 0.35);
      }
    } else if (head === 'pointed') {
      // Kobold (X5): a tall pointed miner's cap that flops over.
      add(r.head, new THREE.ConeGeometry(0.105, 0.26, 10), armor, 0, 0.24, -0.02).rotation.x = -0.25;
      add(r.head, new THREE.TorusGeometry(0.1, 0.018, 6, 14), armorDark, 0, 0.13, 0).rotation.x = Math.PI / 2;
    }

    // Arms and legs (long, thin).
    for (const s of [1, -1]) {
      const upper = s > 0 ? r.upperArmL : r.upperArmR;
      const fore = s > 0 ? r.foreArmL : r.foreArmR;
      const hand = s > 0 ? r.handL : r.handR;
      add(upper, limbGeometry(0.33, 0.042, 0.034), body);
      add(fore, limbGeometry(0.31, 0.036, 0.03), body);
      add(fore, limbGeometry(0.14, 0.045, 0.042), armorDark, 0, -0.1, 0);
      add(hand, new THREE.SphereGeometry(0.042, 8, 6), body, 0, -0.035, 0, 0.9, 1.1, 0.8);
      const thigh = s > 0 ? r.thighL : r.thighR;
      const shin = s > 0 ? r.shinL : r.shinR;
      const foot = s > 0 ? r.footL : r.footR;
      add(thigh, limbGeometry(0.53, 0.062, 0.042), body);
      add(shin, limbGeometry(0.52, 0.042, 0.03), body);
      add(shin, limbGeometry(0.2, 0.05, 0.045), armor, 0, -0.05, 0.01);
      const f = add(foot, limbGeometry(0.17, 0.035, 0.03), armorDark, 0, -0.03, -0.03);
      f.rotation.x = -Math.PI / 2;
    }

    if (look.weapon === 'club') {
      this.weapon = add(r.socketR, clubGeometry(1.45, 0.11), mat(0x2e2e33));
      this.weapon.position.y = -0.12;
      this.rock = null;
    } else {
      this.weapon = null;
      this.rock = add(r.socketR, new THREE.DodecahedronGeometry(0.16, 0), mat(0x9a9890));
    }
    // Fold each bone's decorative pieces into one draw per material (README §26).
    mergeRigParts(r.root, new Set([this.weapon, this.rock].filter((m): m is THREE.Mesh => !!m)));
    this.chunky = characterStyle.chunky;
    // A worn model brings its own shape (the skeleton takes it when the model has loaded).
    if (look.model) { /* no restyle */ } else if (look.tusks) this.chunkify(YAKSHA_ORC);
    else if (this.chunky) this.chunkify(YAKSHA_CHUNKY);
    this.key = lookKey(look);
    this.baseMaterials = this.materials.length;
    this.baseScale = r.root.scale.clone();
    r.root.traverse((o) => this.own.add(o));
    if (look.model) this.body = new RiggedBody(look.model, r, () => this.wearBody(), true);
  }

  /** A rigged model worn in place of the figure built in code, once it has loaded. */
  private body: RiggedBody | null = null;

  /** Wearing a rigged model (loaded and shown)? */
  get wearsModel(): boolean {
    return this.body?.model != null;
  }

  /** The model has loaded: fit the skeleton to it, put the figure (and its club) away, flash and glow on it. */
  private wearBody(): void {
    const body = this.body!, r = this.rig, model = body.model!;
    const fit = body.fit!;
    r.setProportions(fit.leg, fit.arm, fit.shoulder);
    // Only what the body was built with: a mask, a weak point or a stuck arrow stays.
    for (const o of this.own) if ((o as THREE.Mesh).isMesh) o.visible = false;
    model.traverse((o) => this.own.add(o));
    // Flash and glow on every part of it (a model may have several materials).
    for (const mat of body.ownMaterials) {
      this.materials.splice(this.baseMaterials, 0, mat);
      this.baseEmissive.splice(this.baseMaterials, 0, mat.emissive.clone());
      this.baseMaterials++;
    }
  }

  /** Drawn in the chunky style (V6). */
  readonly chunky: boolean;

  /** Restyle the merged body to the chunky proportions (each bone's pieces scaled about the bone, as HeroModel does). */
  private chunkify(c: Proportions): void {
    const r = this.rig;
    r.setProportions(c.leg, c.arm, c.shoulder);
    r.setScale(r.dims.scale * c.height);
    const keep = new Set([this.weapon, this.rock]);
    const restyle = (bone: THREE.Object3D, len: number, thick: number, spread = 1): void => {
      for (const o of bone.children) {
        if (!(o as THREE.Mesh).isMesh || keep.has(o as THREE.Mesh)) continue;
        o.position.set(o.position.x * spread, o.position.y * len, o.position.z * spread);
        o.scale.set(o.scale.x * thick, o.scale.y * len, o.scale.z * thick);
      }
    };
    for (const b of [r.thighL, r.thighR, r.shinL, r.shinR]) restyle(b, c.leg, c.limb);
    for (const b of [r.upperArmL, r.upperArmR, r.foreArmL, r.foreArmR]) restyle(b, c.arm, c.limb);
    restyle(r.hips, 1, c.wide, c.wide);
    restyle(r.spine, 1, c.wide * c.belly, c.wide);
    restyle(r.chest, 1, c.wide, c.wide);
    restyle(r.neck, 1, 1.4);
    r.head.scale.setScalar(c.head);
    r.handL.scale.setScalar(c.hand);
    r.handR.scale.setScalar(c.hand);
    r.footL.scale.setScalar(c.foot);
    r.footR.scale.setScalar(c.foot);
  }

  // --- Reuse (K5) ---------------------------------------------------------------------------
  /** Building a Yaksha makes dozens of meshes and materials: a wave of ten was a stall. Spent bodies wait here, by look. */
  private static readonly spare = new Map<string, YakshaModel[]>();
  /** Bodies built and reused so far (tests, diagnostics). */
  static built = 0;
  static reused = 0;
  private readonly key: string;
  private baseMaterials: number;
  private readonly baseScale: THREE.Vector3;
  /** Everything the body was built with; anything else hanging off it (a stuck arrow, a mask) goes on reuse. */
  private readonly own = new Set<THREE.Object3D>();

  /** A body for this look: a spent one if there is one, else a new one. */
  static take(look: YakshaLook): YakshaModel {
    const m = YakshaModel.spare.get(lookKey(look))?.pop();
    if (m) {
      YakshaModel.reused++;
      return m;
    }
    YakshaModel.built++;
    return new YakshaModel(look);
  }

  /** Hand a body back when its Yaksha is gone (it must already be out of the scene). */
  static give(m: YakshaModel): void {
    m.recycle();
    let list = YakshaModel.spare.get(m.key);
    if (!list) YakshaModel.spare.set(m.key, (list = []));
    if (list.length < 12) list.push(m);
    else m.dispose();
  }

  /** Free every spare body (leaving a land). */
  static drain(): void {
    for (const list of YakshaModel.spare.values()) for (const m of list) m.dispose();
    YakshaModel.spare.clear();
  }

  /** Back to how it was built: no mask, no glow, standing, nothing stuck in it. */
  private recycle(): void {
    if (this.mask) {
      this.mask.removeFromParent();
      disposeOwnedGeometry(this.mask);
      this.mask = null;
    }
    for (let i = this.materials.length - 1; i >= this.baseMaterials; i--) this.materials[i].dispose();
    this.materials.length = this.baseMaterials;
    this.baseEmissive.length = this.baseMaterials;
    for (let i = 0; i < this.materials.length; i++) this.materials[i].emissive.copy(this.baseEmissive[i]);
    const strays: THREE.Object3D[] = [];
    this.rig.root.traverse((o) => {
      if (!this.own.has(o)) strays.push(o);
    });
    for (const o of strays) o.removeFromParent();
    this.flash = 0;
    this.telegraph = 0;
    this.talkT = 0;
    this.mouth?.scale.set(1, 1, 1);
    const root = this.rig.root;
    root.visible = true;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.copy(this.baseScale);
  }

  get root(): THREE.Group {
    return this.rig.root;
  }

  private mask: THREE.Group | null = null;

  /** Put on a Sanni mask (built on the head bone, kept out of the rig merge). */
  setMask(def: MaskDef): void {
    const head = this.rig.head;
    const g = new THREE.Group();
    const m = (c: number): THREE.MeshToonMaterial => {
      const mat = characterToon(c);
      this.materials.push(mat);
      this.baseEmissive.push(mat.emissive.clone());
      return mat;
    };
    const face = m(def.face), crown = m(def.crown), accent = m(def.accent);
    const white = flat(def.key === 'maru' ? 0x111111 : 0xffffff), black = flat(def.key === 'maru' ? 0xb5121b : 0x111111);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(...s);
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };
    // Face plate with bulging eyes, heavy brows and bared teeth.
    add(sphereShell(0.125, Math.PI / 2 - 1.1, 2.2, 0.15, Math.PI * 0.8), face, 0, 0.08, 0.02, 0, 0, 0, [1.05, 1.25, 1.1]);
    for (const s of [1, -1]) {
      add(new THREE.SphereGeometry(0.034, 10, 8), white, s * 0.045, 0.1, 0.12);
      add(new THREE.SphereGeometry(0.014, 8, 6), black, s * 0.045, 0.1, 0.152);
      add(new THREE.BoxGeometry(0.07, 0.018, 0.03), accent, s * 0.045, 0.145, 0.125, 0, 0, s * -0.25);
    }
    add(new THREE.BoxGeometry(0.11, 0.03, 0.02), black, 0, 0.025, 0.135);
    for (let k = -2; k <= 2; k++) add(new THREE.ConeGeometry(0.008, 0.03, 4), white, k * 0.02, 0.03, 0.142, Math.PI, 0, 0);
    add(new THREE.ConeGeometry(0.02, 0.06, 6), face, 0, 0.065, 0.15, Math.PI / 2, 0, 0);
    // Crown by mask.
    switch (def.key) {
      case 'naga':
        for (let k = -3; k <= 3; k++) add(new THREE.ConeGeometry(0.05, 0.3, 6), k % 2 ? crown : accent, k * 0.045, 0.28, -0.06, -0.25, 0, -k * 0.22, [1, 1, 0.3]);
        break;
      case 'gini':
        for (let k = 0; k < 9; k++) {
          const a = (k / 8) * Math.PI - Math.PI / 2;
          add(new THREE.ConeGeometry(0.025, 0.16 + (k % 3) * 0.06, 5), k % 2 ? crown : accent, Math.sin(a) * 0.1, 0.22 + Math.cos(a) * 0.05, -0.01, 0, 0, -a * 0.5);
        }
        break;
      case 'kora':
        add(new THREE.BoxGeometry(0.2, 0.05, 0.06), crown, 0, 0.16, 0.11);
        for (const s of [1, -1]) add(new THREE.ConeGeometry(0.025, 0.1, 5), accent, s * 0.08, 0.2, 0.05, 0, 0, -s * 0.5);
        break;
      case 'bihiri':
        for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), crown, s * 0.14, 0.09, 0, 0, 0, Math.PI / 2);
        add(sphereShell(0.13, 0, Math.PI * 2, 0, Math.PI * 0.3), crown, 0, 0.12, 0);
        break;
      case 'maru':
        add(new THREE.TorusGeometry(0.13, 0.012, 6, 20, Math.PI), accent, 0, 0.12, 0.02);
        break;
      case 'deva':
        add(new THREE.TorusGeometry(0.2, 0.014, 6, 32), crown, 0, 0.15, -0.09);
        for (let k = 0; k < 5; k++) add(new THREE.ConeGeometry(0.018, 0.09, 5), accent, (k - 2) * 0.04, 0.22, 0.04);
        break;
    }
    head.add(g);
    this.mask = g;
  }

  /** The mask shatters (visual only; the AI applies the gameplay change). */
  breakMask(): void {
    if (this.mask) this.mask.visible = false;
  }

  /** Attack wind-up glow, 0..1 (set by the AI each frame). */
  telegraph = 0;

  hitFlash(): void {
    this.flash = 1;
  }

  private readonly _h = new THREE.Vector3();
  private readonly _e = new THREE.Vector3();
  private readonly _d = new THREE.Vector3();
  private readonly _z = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();
  private readonly _fwd = new THREE.Vector3();

  private talkT = 0;
  private talkPhase = 0;
  private mouth: THREE.Mesh | null = null;

  /** Snarl the jaw for `seconds` (a spoken bark). */
  talk(seconds: number): void {
    this.talkT = Math.max(this.talkT, seconds);
  }

  update(input: AnimInput, burning: boolean): void {
    const r = this.rig;
    r.update(input);
    if (this.mouth && (this.talkT > 0 || this.mouth.scale.y !== 1)) {
      this.talkT = Math.max(0, this.talkT - input.dt);
      this.talkPhase += input.dt;
      const open = this.talkT > 0 ? Math.abs(Math.sin(this.talkPhase * 9)) * 0.8 + Math.abs(Math.sin(this.talkPhase * 5.1)) * 0.6 : 0;
      this.mouth.scale.set(1 + open * 0.1, 1 + open * 4, 1);
      if (this.talkT <= 0) this.mouth.scale.set(1, 1, 1);
    }
    // Weapon socket follows the right hand; the club direction is authored
    // per attack stage in body space (rests on the shoulder, raised overhead
    // on windup, smashes forward-down on strike).
    r.handWorld(false, this._h);
    const rest = this._e.set(-0.3, 0.8, -0.5);
    const raised = this._d.set(0.05, 0.55, -0.85);
    const smash = this._z.set(0.0, -0.55, 0.85);
    const a = THREE.MathUtils.clamp(input.action, 0, 1);
    const k = a * a * (3 - 2 * a);
    let dir: THREE.Vector3;
    if (input.upper !== 'club' || input.actionStage === 0) dir = rest;
    else if (input.actionStage === 1) dir = rest.lerp(raised, k);
    else if (input.actionStage === 2) dir = raised.lerp(smash, k);
    else dir = smash.lerp(rest, k);
    dir.normalize();
    r.root.getWorldQuaternion(this._q);
    dir.applyQuaternion(this._q);
    const fwd = this._fwd.set(0, 0, 1).applyQuaternion(this._q);
    r.orientSocket(r.socketR, this._h, dir, fwd);
    if (this.rock) this.rock.visible = input.upper === 'throw' && input.actionStage !== 3 && !this.wearsModel;
    if (this.body?.model && r.lodLevel < 2) {
      // The model follows the skeleton; its own weapon points where the club would.
      r.updateBones();
      r.socketR.getWorldQuaternion(this._q);
      this.body.pose(false, false, this._d.set(0, 1, 0).applyQuaternion(this._q));
    }

    // Hit flash + burning glow.
    this.flash = Math.max(0, this.flash - input.dt * 7);
    for (let i = 0; i < this.materials.length; i++) {
      const m = this.materials[i];
      m.emissive.copy(this.baseEmissive[i]).lerp(this.flashColor, this.flash * 0.85);
      if (burning) m.emissive.r = Math.max(m.emissive.r, 0.35 + 0.2 * Math.sin(performance.now() * 0.02));
      if (this.telegraph > 0) m.emissive.lerp(TELEGRAPH, this.telegraph * (0.35 + 0.25 * Math.sin(performance.now() * 0.03)));
    }
  }

  dispose(): void {
    this.body?.dispose();
    for (const m of this.materials) m.dispose();
    disposeOwnedGeometry(this.rig.root);
  }
}
