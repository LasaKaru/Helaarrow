import * as THREE from 'three';
import { CULLED_LAYER } from '../render/PropCull';
import { Humanoid, HERO_DIMS, type AnimInput } from './Humanoid';
import { Cape } from './Cape';
import { limbGeometry, latheGeometry, sphereShell, bowGeometry, arrowGeometry, disposeOwnedGeometry, mergeRigParts } from './parts';
import { buildCharm, buildEars, buildHair, buildOutfit, buildHeadgear, type BuiltParts } from './HeroParts';
import { GUNS, type GunId } from '../../shared/firearms';
import { characterToon, flat } from '../render/Materials';
import type { PlayerLook, CapeStyle } from '../../shared/protocol';
import { buildWeapon } from './WeaponModels';
import { RiggedBody } from './RiggedBody';
import { dressModel } from '../../shared/dress';
import type { WeaponId } from '../../shared/weapons';

const BOW_LENGTH = 1.5;

export type FaceMood = 'calm' | 'happy' | 'hurt' | 'scared' | 'focus' | 'fierce';

/** Eye openness, brow tilt (inner end down > 0) and lift, mouth width and height per expression. */
const FACES: Record<FaceMood, { eye: number; brow: number; browY: number; mw: number; mh: number }> = {
  calm: { eye: 1, brow: 0, browY: 0, mw: 1, mh: 1 },
  happy: { eye: 0.6, brow: -0.1, browY: 0.004, mw: 1.7, mh: 1.6 },
  hurt: { eye: 0.35, brow: -0.4, browY: 0.003, mw: 1.3, mh: 2.4 },
  scared: { eye: 1.25, brow: -0.45, browY: 0.007, mw: 0.7, mh: 3.4 },
  focus: { eye: 0.7, brow: 0.22, browY: -0.002, mw: 0.8, mh: 0.8 },
  fierce: { eye: 0.8, brow: 0.38, browY: -0.003, mw: 1.5, mh: 1.4 },
};

/** Offset so the grip (z=0.1 in bow space) sits in the hand. */
const BOW_Z = -0.1;

type MatKey = 'skin' | 'hair' | 'top' | 'topDark' | 'skirt' | 'legs' | 'boots' | 'bow' | 'gold' | 'scarf' | 'leather' | 'armor';

const CAPE_DIMS: Record<CapeStyle, { width: number; length: number; cols: number; rows: number } | null> = {
  long: { width: 0.5, length: 1.0, cols: 8, rows: 12 },
  short: { width: 0.46, length: 0.55, cols: 8, rows: 8 },
  scarf: { width: 0.12, length: 0.85, cols: 3, rows: 10 },
  none: null,
};

/**
 * The Sigil-Archer and every roster hero: a stylised anime archer whose
 * hair, outfit, cape, headgear, colours and body proportions are all
 * rebuilt live from a PlayerLook (README §15.1) — built entirely from code.
 */
/** A face detail's colour when none is chosen (X6). */
const FACE_DEFAULT: Record<string, string> = { scar: '#8a3a32', paint: '#c8281e', tattoo: '#2a3a6a', freckles: '#a86a4a' };

/** The character style every human figure is drawn in (V6); set from the settings. */
export const characterStyle = { chunky: false };
/** A chunky figure is drawn this much larger, so it stands as tall as a slender one (heads, hit areas and the camera stay where they were). */
export const CHUNKY_SCALE = 1.16;
/** The scale a human figure should be drawn at in the current style. */
export function styleScale(scale = 1): number {
  return scale * (characterStyle.chunky ? CHUNKY_SCALE : 1);
}

/** Body proportions by age: overall scale, leg and arm length, shoulder and body width, head size. */
const AGE = {
  adult: { scale: 1, leg: 1, arm: 1, shoulder: 1, wide: 1, head: 1 },
  child: { scale: 0.66, leg: 0.86, arm: 0.88, shoulder: 0.9, wide: 0.92, head: 1.38 },
  toddler: { scale: 0.48, leg: 0.6, arm: 0.7, shoulder: 0.95, wide: 1.3, head: 2.05 },
} as const;

const _lip = new THREE.Color(0xa83a3a);

export class HeroModel {
  readonly rig = new Humanoid(HERO_DIMS);
  cape: Cape;
  private capeStyle: CapeStyle;
  private readonly mats: Record<MatKey, THREE.MeshToonMaterial>;
  /** This figure's own eye, brow and lip colours. */
  private readonly irisMat = new THREE.MeshBasicMaterial({ color: 0x4a2fa8 });
  private readonly browMat = new THREE.MeshBasicMaterial({ color: 0x2a2050 });
  private readonly lipMat = new THREE.MeshBasicMaterial({ color: 0xb06a5a });
  private readonly string: THREE.Line;
  private readonly stringPos: Float32Array;
  private readonly nocked: THREE.Mesh;
  private anchors: THREE.Vector3[] = [];
  private readonly back = new THREE.Vector3();
  private firstPerson = false;
  private readonly capeColor = new THREE.Color();
  private scene: THREE.Object3D | null = null;
  private hair: BuiltParts | null = null;
  private outfit: BuiltParts | null = null;
  private headgear: BuiltParts | null = null;
  private ears: BuiltParts | null = null;
  private charm: BuiltParts | null = null;
  /** The archer's own kit, hidden by clothes that bring their own (or none): villagers carry no quiver. */
  private readonly gear = { belt: [] as THREE.Mesh[], plate: [] as THREE.Mesh[], pauldrons: [] as THREE.Mesh[], sleeves: [] as THREE.Mesh[], cuffs: [] as THREE.Mesh[], quiver: [] as THREE.Mesh[], hands: [] as THREE.Mesh[] };
  /** Boot and foot meshes: skin-coloured when barefoot. */
  private readonly bootMeshes: THREE.Mesh[] = [];
  /** Face detail decals (X6). */
  private faceMarks: THREE.Mesh[] = [];
  private readonly baseHead: THREE.Object3D[] = [];
  /** Torso and limb meshes widened by the build slider (with their base scale). */
  private readonly bodyMeshes: { mesh: THREE.Object3D; x: number; z: number }[] = [];
  private look: PlayerLook;
  private readonly lastHead = new THREE.Vector3();
  private readonly swayVel = new THREE.Vector2();
  private readonly swayAngle = new THREE.Vector2();

  constructor(look: PlayerLook) {
    this.look = { ...look };
    this.rig.clipSet = 'human';
    // Each surface says what it is made of, for the Living World's character shading (R3).
    const m = (c: string | number): THREE.MeshToonMaterial => characterToon(c);
    const cloth = (c: string | number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => characterToon(c, { side, surface: 'cloth' });
    this.mats = {
      skin: characterToon(look.skin, { surface: 'skin' }), hair: characterToon(look.hair, { side: THREE.DoubleSide, surface: 'hair' }), top: cloth(look.top),
      topDark: cloth(look.top), skirt: cloth(look.skirt, THREE.DoubleSide), legs: cloth(look.legs),
      boots: characterToon(0x2a2733), bow: characterToon(look.bow), gold: characterToon(0xe2a72e, { surface: 'metal' }), scarf: cloth(look.cape, THREE.DoubleSide),
      leather: characterToon(0x6e4426, { surface: 'cloth' }),
      armor: characterToon(0x7a3a24, { surface: 'metal' }),
    };
    this.mats.topDark.color.multiplyScalar(0.62);
    const r = this.rig;
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, body = false): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      parent.add(mesh);
      if (body) this.bodyMeshes.push({ mesh, x: sx, z: sz });
      return mesh;
    };

    // Pelvis.
    add(r.hips, latheGeometry('hero-pelvis', [[0.115, -0.1], [0.135, -0.04], [0.13, 0.04]]), this.mats.legs, 0, 0, 0, 1, 1, 0.82, true);
    // Waist + belt.
    add(r.spine, latheGeometry('hero-waist', [[0.125, -0.06], [0.105, 0.08], [0.12, 0.2]]), this.mats.top, 0, 0, 0, 1, 1, 0.8, true);
    const belt = add(r.spine, new THREE.TorusGeometry(0.125, 0.017, 6, 20), this.mats.gold, 0, -0.03, 0, 1, 1, 0.82, true);
    belt.rotation.x = Math.PI / 2;
    this.gear.belt.push(belt);
    // Chest / bodice.
    add(r.chest, latheGeometry('hero-chest', [[0.12, 0], [0.148, 0.08], [0.14, 0.15], [0.09, 0.2], [0.04, 0.22]]), this.mats.top, 0, 0, 0, 1, 1, 0.76, true);
    this.gear.plate.push(add(r.chest, latheGeometry('hero-plate', [[0.1, 0.03], [0.128, 0.09], [0.11, 0.15], [0.06, 0.17]], 10), this.mats.topDark, 0, 0, 0.03, 1, 1, 0.75, true));
    // Shoulder pauldrons.
    for (const s of [1, -1]) {
      const p = add(r.chest, sphereShell(0.075, 0, Math.PI * 2, 0, Math.PI * 0.55), this.mats.topDark, s * 0.17, 0.165, -0.01, 1, 0.8, 1);
      p.rotation.z = -s * 0.5;
      this.gear.pauldrons.push(p);
    }
    // Neck + scarf.
    add(r.neck, limbGeometry(0.12, 0.04, 0.045), this.mats.skin, 0, 0.1, 0);
    add(r.neck, new THREE.TorusGeometry(0.065, 0.028, 6, 16), this.mats.scarf, 0, -0.005, 0, 1, 1, 0.85).rotation.x = Math.PI / 2;

    // Head.
    const hm = (mesh: THREE.Object3D): THREE.Object3D => { this.baseHead.push(mesh); return mesh; };
    hm(add(r.head, new THREE.SphereGeometry(0.112, 24, 18), this.mats.skin, 0, 0.075, 0.005, 0.95, 1.06, 1));
    // Large anime eyes: white, violet iris, pupil, highlight, lash line and brow.
    for (const s of [1, -1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(s * 0.043, 0.058, 0.101);
      eyeGroup.rotation.y = s * 0.36;
      r.head.add(eyeGroup);
      this.eyes.push(eyeGroup);
      const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1): void => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, 1);
        eyeGroup.add(mesh);
        hm(mesh);
      };
      part(new THREE.CircleGeometry(0.026, 16), flat(0xffffff), 0, 0, 0, 0.85, 1.25);
      part(new THREE.CircleGeometry(0.019, 16), this.irisMat, 0, -0.004, 0.001, 0.85, 1.3);
      part(new THREE.CircleGeometry(0.01, 12), flat(0x150d2e), 0, -0.004, 0.002, 0.85, 1.2);
      part(new THREE.CircleGeometry(0.006, 8), flat(0xffffff), -s * 0.006, 0.008, 0.003);
      part(new THREE.PlaneGeometry(0.05, 0.006), flat(0x1a1424), 0, 0.03, 0.002);
      const brow = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.006), this.browMat);
      brow.position.set(0, 0.052, 0.0);
      brow.rotation.z = s * -0.12;
      eyeGroup.add(brow);
      this.brows.push(brow);
      hm(brow);
    }
    // A small nose and soft lips: the face reads as a face up close, not only as eyes.
    hm(add(r.head, new THREE.SphereGeometry(0.011, 10, 8), this.mats.skin, 0, 0.032, 0.112, 0.95, 0.85, 1));
    const lips = hm(add(r.head, new THREE.SphereGeometry(0.012, 10, 6), this.lipMat, 0, 0.01, 0.106, 1.35, 0.42, 0.6)) as THREE.Mesh;
    lips.castShadow = false;
    const mouth = hm(add(r.head, new THREE.PlaneGeometry(0.018, 0.004), flat(0x7a2a2a), 0, 0.012, 0.113)) as THREE.Mesh;
    mouth.castShadow = false;
    this.mouth = mouth;

    // Arms.
    for (const s of [1, -1]) {
      const upper = s > 0 ? r.upperArmL : r.upperArmR;
      const fore = s > 0 ? r.foreArmL : r.foreArmR;
      const hand = s > 0 ? r.handL : r.handR;
      add(upper, limbGeometry(0.27, 0.045, 0.037), this.mats.skin, 0, 0, 0, 1, 1, 1, true);
      this.gear.sleeves.push(add(fore, limbGeometry(0.25, 0.044, 0.036), this.mats.topDark, 0, 0, 0, 1, 1, 1, true));
      this.gear.cuffs.push(add(fore, limbGeometry(0.1, 0.056, 0.052), this.mats.top, 0, -0.04, 0, 1, 1, 1, true));
      this.gear.hands.push(add(hand, new THREE.SphereGeometry(0.04, 10, 8), this.mats.skin, 0, -0.035, 0.005, 0.85, 1.15, 0.75));
    }
    // Boots and feet (legs themselves belong to the outfit).
    for (const s of [1, -1]) {
      const shin = s > 0 ? r.shinL : r.shinR;
      const foot = s > 0 ? r.footL : r.footR;
      this.bootMeshes.push(add(shin, limbGeometry(0.24, 0.06, 0.05), this.mats.boots, 0, -0.17, 0, 1, 1, 1, true));
      const f = add(foot, limbGeometry(0.17, 0.04, 0.036), this.mats.boots, 0, -0.03, -0.04);
      this.bootMeshes.push(f);
      f.rotation.x = -Math.PI / 2;
    }
    // Hip quiver (keeps the back clear for the cape).
    const quiver = add(r.hips, new THREE.CylinderGeometry(0.05, 0.042, 0.42, 10), m(0x5a3a2a), -0.17, -0.12, -0.06);
    this.gear.quiver.push(quiver);
    quiver.rotation.set(-0.35, 0, -0.18);
    const flet = [0xf2d22e, 0xe8452a, 0x2348e8, 0xe0179a];
    flet.forEach((c, i) => {
      const f = add(quiver, new THREE.ConeGeometry(0.018, 0.08, 4), flat(c), (i - 1.5) * 0.018, 0.26, (i % 2) * 0.015);
      f.castShadow = false;
    });

    // Bow (oriented every frame through socketL).
    add(r.socketL, bowGeometry(BOW_LENGTH), this.mats.bow, 0, 0, BOW_Z);
    add(r.socketL, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), this.mats.boots, 0, 0, 0);
    this.stringPos = new Float32Array(9);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.stringPos, 3));
    this.string = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0x1a1a1a }));
    this.string.frustumCulled = false;
    r.socketL.add(this.string);
    this.nocked = add(r.socketL, arrowGeometry(), m(0x2a2420));
    this.nocked.visible = false;

    this.capeStyle = look.capeStyle;
    this.cape = this.makeCape(look.capeStyle, look.cape);
    this.capeColor.set(look.cape);
    this.rebuildParts(look, true);
    this.faceColours(look);
  }

  /**
   * Everyone wears a rigged model (the style gap): a person given none gets the one that fits their look
   * (shared/dress.ts). Off, only looks that name a model wear one.
   */
  static autoDress = true;
  /** A rigged model worn in place of the figure built in code (look.model), once it has loaded. */
  private body: RiggedBody | null = null;
  /** The meshes of the figure built in code: only these are hidden under a model (gear added later stays). */
  private readonly figure = new Set<THREE.Object3D>();
  private poseTick = 0;
  /** The figure's meshes hidden while a model is worn. */
  private readonly hiddenFigure = new Set<THREE.Object3D>();

  /** Put on a model (or take it off, back to the figure built in code). */
  private wear(id: PlayerLook['model']): void {
    if (this.body?.id === id && id !== undefined) return;
    if (!this.body && id === undefined) return;
    this.body?.dispose();
    this.body = null;
    for (const o of this.hiddenFigure) o.visible = true;
    this.hiddenFigure.clear();
    if (!id) return;
    const body = new RiggedBody(id, this.rig, () => {
      // Loaded: fit the skeleton to it and put the figure away. Until then the figure stands in.
      this.stylize();
      this.hideFigure();
    });
    this.body = body;
  }

  /** Hide every mesh of the figure except what the hands hold, while a model is worn. */
  private hideFigure(): void {
    if (!this.body?.model) return;
    for (const o of this.figure) {
      if (o.visible) {
        o.visible = false;
        this.hiddenFigure.add(o);
      }
    }
  }

  /** Wearing a rigged model (loaded and shown)? */
  get wearsModel(): boolean {
    return this.body?.model != null;
  }

  private makeCape(style: CapeStyle, color: string): Cape {
    const d = CAPE_DIMS[style] ?? CAPE_DIMS.long!;
    const cape = new Cape(d.width, d.length, color, d.cols, d.rows);
    cape.colliders.push(
      { center: new THREE.Vector3(), radius: 0.19 },
      { center: new THREE.Vector3(), radius: 0.2 },
      { center: new THREE.Vector3(), radius: 0.11 },
      { center: new THREE.Vector3(), radius: 0.11 },
      { center: new THREE.Vector3(), radius: 0.09 },
      { center: new THREE.Vector3(), radius: 0.09 },
    );
    cape.mesh.visible = style !== 'none';
    this.anchors = Array.from({ length: cape.columnCount }, () => new THREE.Vector3());
    return cape;
  }

  /** Rebuild the swappable part sets when their style changes. */
  private rebuildParts(look: PlayerLook, force = false): void {
    const prev = this.look;
    const swap = (old: BuiltParts | null, make: () => BuiltParts): BuiltParts => {
      if (old) for (const o of old.meshes) {
        o.removeFromParent();
        disposeOwnedGeometry(o);
      }
      return make();
    };
    if (force || prev.hairStyle !== look.hairStyle) this.hair = swap(this.hair, () => buildHair(look.hairStyle, this.rig, this.mats));
    if (force || prev.outfit !== look.outfit) this.outfit = swap(this.outfit, () => buildOutfit(look.outfit, this.rig, this.mats));
    if (force || prev.headgear !== look.headgear) this.headgear = swap(this.headgear, () => buildHeadgear(look.headgear, this.rig, this.mats));
    if (force || prev.charm !== look.charm) this.charm = swap(this.charm, () => (look.charm ? buildCharm(look.charm, this.rig) : { meshes: [], head: [], sway: [] }));
    // Village clothes leave out the archer's kit (bare forearms, no plate, belt or quiver); armour brings its own.
    const village = look.outfit === 'wrap' || look.outfit === 'rags' || look.outfit === 'drape';
    const armour = look.outfit === 'samurai';
    for (const o of this.gear.plate) o.visible = !village;
    for (const o of [...this.gear.belt, ...this.gear.pauldrons, ...this.gear.quiver]) o.visible = !village && !armour;
    for (const o of this.gear.sleeves) o.material = village ? this.mats.skin : this.mats.topDark;
    for (const o of this.gear.cuffs) o.visible = !village;
    // Armour comes with dark gloves.
    for (const o of this.gear.hands) o.material = armour ? this.mats.boots : this.mats.skin;
    // Bare feet: the boots become skin, and the shin's boot shaft thins to an ankle.
    this.bootMeshes.forEach((b, i) => {
      b.material = look.barefoot ? this.mats.skin : this.mats.boots;
      // Barefoot: no boot shaft on the shin, and a slimmer foot.
      if (i % 2 === 0) b.visible = !look.barefoot;
      else b.scale.set(look.barefoot ? 0.85 : 1, 1, look.barefoot ? 0.8 : 1);
    });
    if (force || prev.ears !== look.ears) this.ears = swap(this.ears, () => (look.ears === 'pointed' ? buildEars(this.rig, this.mats) : { meshes: [], head: [], sway: [] }));
    if (force || prev.face !== look.face || prev.faceColor !== look.faceColor) this.buildFace(look);
    if (force || prev.capeStyle !== look.capeStyle) {
      if (!force) {
        const scene = this.scene;
        this.cape.mesh.removeFromParent();
        this.cape.mesh.geometry.dispose();
        this.cape.material.dispose();
        this.cape = this.makeCape(look.capeStyle, look.cape);
        if (scene) scene.add(this.cape.mesh);
      }
      this.capeStyle = look.capeStyle;
    }
    // Head meshes (hidden in first person) = base face + hair + headgear.
    const head = this.rig.headMeshes;
    head.length = 0;
    head.push(...this.baseHead, ...(this.hair?.head ?? []), ...(this.headgear?.head ?? []), ...(this.ears?.head ?? []), ...this.faceMarks);
    this.setFirstPerson(this.firstPerson);
    // Body proportions.
    this.rig.setScale(look.height);
    for (const b of this.bodyMeshes) b.mesh.scale.set(b.x * look.build, b.mesh.scale.y, b.z * look.build);
    for (const o of this.outfit?.meshes ?? []) {
      if (o.parent === this.rig.thighL || o.parent === this.rig.thighR || o.parent === this.rig.shinL || o.parent === this.rig.shinR) {
        o.scale.x = look.build;
        o.scale.z = look.build;
      }
    }
    this.look = { ...look };
    // The figure as built now (a shield or a stuck arrow added later is not part of it).
    this.figure.clear();
    const keep = new Set<THREE.Object3D>([this.rig.socketL, this.rig.socketR]);
    const walk = (o: THREE.Object3D): void => {
      if (keep.has(o) || o === this.body?.model) return;
      if ((o as THREE.Mesh).isMesh) this.figure.add(o);
      for (const c of o.children) walk(c);
    };
    walk(this.rig.root);
    const worn = look.model ?? (HeroModel.autoDress && !look.ownFigure ? dressModel(look) : undefined);
    if (force || this.body?.id !== worn) this.wear(worn);
    this.stylize();
    this.hideFigure();
  }

  private readonly styleBase = new WeakMap<THREE.Object3D, { px: number; py: number; pz: number; sx: number; sy: number; sz: number }>();
  private chunkyFace: THREE.Group | null = null;

  /**
   * The character style (V6). Chunky: short thick legs, a wide stocky trunk, a big head, large hands
   * and feet, and a nose and ears on the face. Each part is restyled from the shape it was built
   * with, so switching back and forth, or changing outfit, never compounds.
   */
  private stylize(): void {
    const on = characterStyle.chunky;
    const r = this.rig;
    // A worn model brings its own shape: the skeleton only takes its arm length and shoulders.
    const fit = this.body?.fit;
    if (fit) {
      r.setProportions(fit.leg, fit.arm, fit.shoulder);
      r.setScale(this.look.height);
      return;
    }
    // Children and toddlers (townsfolk and villagers): smaller, with shorter limbs and a bigger head.
    const ag = this.look.age === 'toddler' ? AGE.toddler : this.look.age === 'child' ? AGE.child : AGE.adult;
    const leg = (on ? 0.62 : 1) * ag.leg, arm = (on ? 0.86 : 1) * ag.arm, wide = (on ? 1.32 : 1) * ag.wide;
    r.setProportions(leg, arm, (on ? 1.34 : 1) * ag.shoulder);
    r.setScale(styleScale(this.look.height) * ag.scale);
    const restyle = (bone: THREE.Object3D, len: number, thick: number, spread = 1): void => {
      for (const o of bone.children) {
        if (!(o as THREE.Mesh).isMesh) continue;
        let b = this.styleBase.get(o);
        if (!b) {
          b = { px: o.position.x, py: o.position.y, pz: o.position.z, sx: o.scale.x, sy: o.scale.y, sz: o.scale.z };
          this.styleBase.set(o, b);
        }
        o.position.set(b.px * spread, b.py * len, b.pz * spread);
        o.scale.set(b.sx * thick, b.sy * len, b.sz * thick);
      }
    };
    for (const b of [r.thighL, r.thighR, r.shinL, r.shinR]) restyle(b, leg, on ? 1.5 : 1);
    for (const b of [r.upperArmL, r.upperArmR, r.foreArmL, r.foreArmR]) restyle(b, arm, on ? 1.55 : 1);
    restyle(r.hips, 1, wide, wide);
    restyle(r.spine, 1, on ? 1.42 : 1, wide);
    restyle(r.chest, 1, wide, wide);
    restyle(r.neck, 1, on ? 1.5 : 1);
    r.head.scale.setScalar((on ? 1.5 : 1) * ag.head);
    r.handL.scale.setScalar(on ? 1.75 : 1);
    r.handR.scale.setScalar(on ? 1.75 : 1);
    r.footL.scale.setScalar(on ? 1.5 : 1);
    r.footR.scale.setScalar(on ? 1.5 : 1);
    if (on && !this.chunkyFace) {
      // A broad nose and a pair of ears: the features a big head needs to read at a distance.
      const g = new THREE.Group();
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), this.mats.skin);
      nose.position.set(0, 0.03, 0.112);
      nose.scale.set(1.25, 0.95, 1);
      g.add(nose);
      for (const s of [1, -1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), this.mats.skin);
        ear.name = 'round-ear';
        ear.position.set(s * 0.108, 0.058, 0.0);
        ear.scale.set(0.45, 1, 0.75);
        g.add(ear);
      }
      r.head.add(g);
      this.chunkyFace = g;
      this.baseHead.push(...g.children);
      r.headMeshes.push(...g.children);
    }
    if (this.chunkyFace) {
      this.chunkyFace.visible = on && !this.firstPerson;
      // Pointed ears take the place of the round ones.
      for (const o of this.chunkyFace.children) if (o.name === 'round-ear') o.visible = this.look.ears !== 'pointed';
    }
  }

  get root(): THREE.Group {
    return this.rig.root;
  }

  addTo(scene: THREE.Object3D): void {
    this.scene = scene;
    scene.add(this.rig.root);
    scene.add(this.cape.mesh);
  }

  removeFrom(scene: THREE.Object3D): void {
    scene.remove(this.rig.root);
    scene.remove(this.cape.mesh);
    this.scene = null;
  }

  /** Release GPU resources (remote players leaving). */
  dispose(): void {
    this.body?.dispose();
    this.body = null;
    disposeOwnedGeometry(this.rig.root);
    this.cape.mesh.geometry.dispose();
    this.cape.material.dispose();
    (this.string.material as THREE.Material).dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    for (const m of [this.irisMat, this.browMat, this.lipMat]) m.dispose();
  }

  /** Face details (X6): small decals on the face, in their colour. */
  private buildFace(look: PlayerLook): void {
    for (const m of this.faceMarks) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.faceMarks = [];
    const kind = look.face ?? 'none';
    if (kind === 'none') return;
    const colour = look.faceColor ?? FACE_DEFAULT[kind];
    const mat = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: colour, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rz = 0): void => {
      const m = new THREE.Mesh(geo, mat());
      m.position.set(x, y, z);
      m.rotation.set(0, ry, rz);
      this.rig.head.add(m);
      this.faceMarks.push(m);
    };
    // The face sits on the head's front; the eyes are at y≈0.058, x≈±0.043.
    if (kind === 'scar') {
      add(new THREE.PlaneGeometry(0.007, 0.07), 0.046, 0.05, 0.1, 0.36, 0.45);
    } else if (kind === 'paint') {
      for (const sd of [1, -1]) {
        add(new THREE.PlaneGeometry(0.045, 0.009), sd * 0.045, 0.036, 0.097, sd * 0.4);
        add(new THREE.PlaneGeometry(0.045, 0.009), sd * 0.045, 0.024, 0.096, sd * 0.4);
      }
    } else if (kind === 'tattoo') {
      // A line down the chin and three dots on each cheek (the brow hides under the hair).
      for (const sd of [1, -1]) for (const [dx, dy] of [[0.052, 0.034], [0.06, 0.024], [0.052, 0.014]]) add(new THREE.CircleGeometry(0.006, 6), sd * dx, dy, 0.094, sd * 0.45);
      add(new THREE.PlaneGeometry(0.006, 0.03), 0, 0.0, 0.104);
    } else {
      for (const sd of [1, -1]) for (const [dx, dy] of [[0.035, 0.035], [0.048, 0.03], [0.04, 0.022], [0.056, 0.04]]) add(new THREE.CircleGeometry(0.004, 5), sd * dx, dy, 0.098, sd * 0.4);
    }
  }

  applyLook(look: PlayerLook): void {
    this.rebuildParts(look);
    this.faceColours(look);
    this.mats.skin.color.set(look.skin);
    this.mats.hair.color.set(look.hair);
    this.mats.top.color.set(look.top);
    this.mats.topDark.color.set(look.top).multiplyScalar(0.62);
    this.mats.skirt.color.set(look.skirt);
    this.mats.legs.color.set(look.legs);
    this.mats.bow.color.set(look.bow);
    this.mats.scarf.color.set(look.cape);
    this.capeColor.set(look.cape);
  }

  /** Eyes in the look's colour, brows a shade of the hair, lips a deeper tone of the skin. */
  private faceColours(look: PlayerLook): void {
    this.irisMat.color.set(look.eyes ?? '#4a2fa8');
    this.browMat.color.set(look.hair).multiplyScalar(0.55);
    this.lipMat.color.set(look.skin).lerp(_lip, 0.45).multiplyScalar(0.82);
  }

  /** Cape colour (ink-reactive outfits pass the ink accent). */
  setCapeColor(c: THREE.Color, dt: number): void {
    this.cape.material.color.lerp(c, Math.min(1, dt * 6));
  }

  get baseCapeColor(): THREE.Color {
    return this.capeColor;
  }

  /**
   * Bake the current look into fewer draw calls. Only for characters whose
   * look never changes again (villagers): wardrobe edits and first-person
   * hiding need the separate meshes.
   */
  freeze(): void {
    // A body that wears a model keeps its figure's pieces apart (they are hidden, and come back if it is taken off).
    if (this.look.model || (HeroModel.autoDress && !this.look.ownFigure)) return;
    mergeRigParts(this.rig.root, new Set<THREE.Object3D>([this.nocked, this.cape.mesh, ...(this.mouth ? [this.mouth] : []), ...this.brows]));
  }

  setFirstPerson(on: boolean): void {
    if (on === this.firstPerson) return;
    this.firstPerson = on;
    for (const m of this.rig.headMeshes) m.visible = !on;
    if (!on) {
      // Back to third person: the bow and the drawing hand show again.
      this.rig.socketL.visible = this.weapon === 'bow';
      this.rig.foreArmR.visible = true;
    }
    this.hideFigure();
  }

  get isFirstPerson(): boolean {
    return this.firstPerson;
  }

  /** Visible/hidden for the whole character (crow form hides it). */
  /** Equipped weapon: the bow lives in the left hand, everything else in the right. */
  weapon: WeaponId = 'bow';
  /** False while the weapon is thrown (chakram / vel in flight). */
  weaponShown = true;
  private readonly weaponModels = new Map<WeaponId, THREE.Group>();

  setWeapon(id: WeaponId): void {
    this.weapon = id;
    for (const [k, m] of this.weaponModels) m.visible = k === id;
    if (id !== 'bow' && !this.weaponModels.has(id)) {
      const m = buildWeapon(id);
      this.rig.socketR.add(m);
      this.weaponModels.set(id, m);
    }
    this.rig.socketL.visible = id === 'bow';
  }

  private gun = false;
  private ramrod: THREE.Mesh | null = null;
  private reloadT: number | null = null;
  private readonly _gp = new THREE.Vector3();
  private readonly _gu = new THREE.Vector3();
  private readonly _gf = new THREE.Vector3();

  /**
   * Reload the musket (V8): 0..1 through it, or null when it is shouldered. The gun stands upright
   * in front of the body, the ramrod is drawn, rammed down the barrel twice and stowed again.
   */
  setReload(phase: number | null): void {
    this.reloadT = this.gun ? phase : null;
  }

  /** Where the ramrod's middle sits along the barrel (gun space z), and whether it is out of its pipe. */
  private rodAt(p: number): { z: number; out: boolean; blend: number } {
    const stowed = 0.3, drawn = 1.32;
    const ease = (t: number): number => t * t * (3 - 2 * t);
    if (p < 0.15) return { z: stowed, out: false, blend: 0 };
    if (p < 0.3) return { z: stowed + (drawn - stowed) * ease((p - 0.15) / 0.15), out: true, blend: ease((p - 0.15) / 0.15) };
    if (p < 0.75) {
      const u = (p - 0.3) / 0.45;
      return { z: drawn - 0.55 * (1 - Math.cos(u * Math.PI * 4)) / 2, out: true, blend: 1 };
    }
    if (p < 0.9) return { z: drawn + (stowed - drawn) * ease((p - 0.75) / 0.15), out: true, blend: 1 - ease((p - 0.75) / 0.15) };
    return { z: stowed, out: false, blend: 0 };
  }

  /** The upright gun's socket in the body's own space (in front of the belly, muzzle up). */
  private gunSocket(out: THREE.Vector3): THREE.Vector3 {
    // A pistol is held higher, at the chest; a musket stands on the ground in front of you.
    return out.set(0.06, this.rig.dims.hipHeight * (this.gunLen < 1 ? 1.05 : 0.55), 0.34);
  }

  /** Before the rig moves: set both hands on the reloading gun. */
  private reloadHands(input: AnimInput): void {
    if (this.reloadT === null) {
      input.hands = null;
      return;
    }
    const root = this.rig.root;
    root.updateMatrixWorld();
    const s = this.gunSocket(this._gp);
    const rod = this.rodAt(this.reloadT);
    // Gun space z runs up the barrel; its y (the barrel's height over the stock) faces forward.
    const L = this.gunLen;
    const handL = root.localToWorld(new THREE.Vector3(s.x, s.y + BOW_Z + 0.38 * L, s.z + 0.0));
    const top = (rod.out ? rod.z + 0.33 : 0.62) * L;
    const handR = root.localToWorld(new THREE.Vector3(s.x - 0.02, s.y + BOW_Z + top, s.z + (rod.out ? 0.03 : -0.02)));
    input.hands = { handL, handR };
  }

  /** After the rig moves: stand the gun upright and move the ramrod. */
  private reloadGun(): void {
    const rod = this.ramrod;
    if (this.reloadT === null) {
      if (rod) rod.position.set(0, -0.045, 0.3);
      return;
    }
    const r = this.rig, root = r.root;
    const p = root.localToWorld(this.gunSocket(this._gp));
    root.getWorldQuaternion(this._q);
    this._gu.set(0, 0, 1).applyQuaternion(this._q);
    this._gf.set(0, 1, 0).applyQuaternion(this._q);
    // A little tilted back toward the shoulder, the way a man rams a charge home.
    this._gf.addScaledVector(this._gu, -0.18).normalize();
    r.orientSocket(r.socketL, p, this._gu, this._gf);
    r.socketL.visible = true;
    if (rod) {
      const at = this.rodAt(this.reloadT);
      rod.position.set(0, -0.045 + (0.03 + 0.045) * at.blend, at.z);
    }
  }

  /** Carry a musket in the bow hand (V6): aimed the way a drawn bow is, so the stance reads as shouldering it. */
  setGun(kind: GunId | null = 'musket'): void {
    const s = this.rig.socketL;
    // The bow, its string and the nocked arrow are every child of the socket that is not a gun.
    for (const o of s.children) if (!this.gunGroups.has(o as THREE.Group)) o.visible = kind === null;
    if (kind && !this.gunBuilt.has(kind)) this.buildGun(kind);
    for (const [k, g] of this.gunBuilt) g.visible = k === kind;
    this.gun = kind !== null;
    this.gunLen = kind ? GUNS[kind].length : 1;
    this.ramrod = kind ? this.gunRods.get(kind) ?? null : null;
    if (!kind) this.reloadT = null;
  }

  private readonly gunBuilt = new Map<GunId, THREE.Group>();
  private readonly gunGroups = new Set<THREE.Group>();
  private readonly gunRods = new Map<GunId, THREE.Mesh>();
  private gunLen = 1;

  private buildGun(kind: GunId): void {
    const s = this.rig.socketL;
    const wood = characterToon(0x5a3a22), steel = characterToon(0x4a4a52, { surface: 'metal' }), brass = characterToon(0xc8a040, { surface: 'metal' });
    const g = new THREE.Group();
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.castShadow = true;
      g.add(m);
      return m;
    };
    // Stock, fore-end, barrel, lock and ramrod.
    part(new THREE.BoxGeometry(0.05, 0.11, 0.34), wood, 0, -0.035, -0.26, 0.12);
    part(new THREE.BoxGeometry(0.045, 0.06, 0.62), wood, 0, -0.01, 0.2);
    part(new THREE.CylinderGeometry(0.016, 0.02, 1.0, 8), steel, 0, 0.03, 0.42, Math.PI / 2);
    part(new THREE.BoxGeometry(0.02, 0.06, 0.1), brass, 0.035, 0.03, -0.04);
    this.gunRods.set(kind, part(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 5), steel, 0, -0.045, 0.3, Math.PI / 2));
    part(new THREE.TorusGeometry(0.024, 0.006, 5, 10), brass, 0, 0.02, 0.5);
    g.position.z = BOW_Z;
    // A pistol is the same lock and barrel, cut short.
    g.scale.set(kind === 'pistol' ? 0.85 : 1, kind === 'pistol' ? 0.85 : 1, GUNS[kind].length);
    s.add(g);
    this.gunBuilt.set(kind, g);
    this.gunGroups.add(g);
  }

  setVisible(v: boolean): void {
    this.rig.root.visible = v;
    this.cape.mesh.visible = v && this.capeStyle !== 'none';
    if (!v) this.cape.invalidate();
  }

  private readonly _s = new THREE.Vector3();
  private readonly _e = new THREE.Vector3();

  /** Point the weapon out from the shoulder through the hand, so swings sweep the blade. */
  private orientWeapon(input: AnimInput): void {
    const r = this.rig;
    r.handWorld(false, this._p);
    r.upperArmR.getWorldPosition(this._s);
    r.foreArmR.getWorldPosition(this._e);
    const radial = this._u.copy(this._p).sub(this._s).normalize();
    const fore = this._n.copy(this._p).sub(this._e).normalize();
    const up = radial.multiplyScalar(0.6).addScaledVector(fore, 0.4);
    if (input.upper !== 'melee') {
      // Carried: blade forward-down from the hip, mace resting low.
      r.chestForward(this._f);
      up.addScaledVector(this._f, 0.8).normalize();
    }
    r.chestForward(this._f);
    this._f.addScaledVector(up, -0.2);
    r.orientSocket(r.socketR, this._p, up.normalize(), this._f);
  }

  private readonly _p = new THREE.Vector3();
  private readonly _u = new THREE.Vector3();
  private readonly _f = new THREE.Vector3();
  private readonly _n = new THREE.Vector3();
  private readonly _q = new THREE.Quaternion();

  private readonly eyes: THREE.Group[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private readonly face = { eye: 1, brow: 0, browY: 0, mw: 1, mh: 1 };
  private blinkT = 2 + Math.random() * 3;
  /** Forced expression (cutscenes, NPC moods); null = read it from the animation. */
  mood: FaceMood | null = null;

  /** Expression from what the body is doing: hurt, scared, happy, focused, fierce or calm. */
  private moodFor(input: AnimInput): FaceMood {
    if (this.mood) return this.mood;
    if (input.fall > 0 || input.flinch > 0.3) return 'hurt';
    if (input.emote === 8) return 'scared';
    if (input.emote === 0 || input.emote === 2 || input.emote === 3) return 'happy';
    if (input.upper === 'club' || input.upper === 'throw' || input.upper === 'bash') return 'fierce';
    if ((input.upper === 'bow' && input.action > 0.3) || input.upper === 'melee') return 'focus';
    return 'calm';
  }

  private updateFace(input: AnimInput): void {
    const dt = input.dt;
    const m = this.moodFor(input);
    const T = FACES[m];
    const k = 1 - Math.exp(-12 * dt);
    const f = this.face;
    f.eye += (T.eye - f.eye) * k;
    f.brow += (T.brow - f.brow) * k;
    f.browY += (T.browY - f.browY) * k;
    f.mw += (T.mw - f.mw) * k;
    f.mh += (T.mh - f.mh) * k;
    // Blink every few seconds (not while dead).
    this.blinkT -= dt;
    if (this.blinkT < -0.12) this.blinkT = 2.5 + Math.random() * 3.5;
    const blink = this.blinkT < 0 && input.fall === 0 ? 0.1 : 1;
    for (const e of this.eyes) e.scale.y = f.eye * blink;
    // Brows live inside the eye groups: undo the eye squash so they stay put.
    const sy = Math.max(0.05, f.eye * blink);
    this.brows.forEach((b, i) => {
      const s = i === 0 ? 1 : -1;
      b.rotation.z = s * (-0.12 + f.brow);
      b.position.y = (0.052 + f.browY) / sy;
      b.scale.y = 1 / sy;
    });
    if (!this.mouth) return;
    // Syllable-like flaps while talking: two beats mixed so it never looks like a metronome.
    this.talkT = Math.max(0, this.talkT - dt);
    this.talkPhase += dt;
    // A recorded take drives the mouth by its loudness (G27); otherwise two beats fake the syllables.
    const level = this.talkT > 0 ? HeroModel.speechLevel?.() ?? null : null;
    const open = this.talkT > 0 ? (level !== null ? Math.min(1.2, level * 1.6) : Math.abs(Math.sin(this.talkPhase * 13)) * 0.7 + Math.abs(Math.sin(this.talkPhase * 7.3)) * 0.5) : 0;
    this.mouth.scale.set(f.mw * (1 - open * 0.15), f.mh * (1 + open * 3.2), 1);
  }

  /** Loudness (0..1) of a recorded voice take playing now, or null (G27). */
  static speechLevel: (() => number | null) | null = null;

  /** Seconds of speech left (lip movement) and its phase. */
  private talkT = 0;
  private talkPhase = 0;
  private mouth: THREE.Mesh | null = null;

  /** Move the mouth for `seconds` (a spoken line). */
  talk(seconds: number): void {
    this.talkT = Math.max(this.talkT, seconds);
  }

  get talking(): boolean {
    return this.talkT > 0;
  }

  update(input: AnimInput, aimDir: THREE.Vector3, showNocked: boolean): void {
    const r = this.rig;
    if (this.gun) this.reloadHands(input);
    r.update(input);
    this.cape.mesh.layers.set(r.lodLevel === 2 ? CULLED_LAYER : 0);
    if (r.lodLevel === 2) return;
    this.updateFace(input);
    // --- Bow socket -------------------------------------------------------------------------
    const aiming = input.upper === 'bow';
    r.handWorld(true, this._p);
    r.chestForward(this._f);
    if (aiming) {
      r.chestUp(this._u);
      // Slight cant of the bow like a real archer; in first person a stronger cant (the arm holds it out
      // to the left, see Humanoid), so the limb frames the shot instead of standing in it.
      this._u.applyAxisAngle(aimDir, this.firstPerson ? -0.5 : -0.12).normalize();
      this._f.copy(aimDir);
    } else {
      // Carried diagonally, tips forward-up, limbs curving outward.
      r.chestUp(this._u).multiplyScalar(0.55).addScaledVector(this._f, 0.85).normalize();
      r.chest.getWorldQuaternion(this._q);
      this._f.set(1, 0, 0).applyQuaternion(this._q);
    }
    r.orientSocket(r.socketL, this._p, this._u, this._f);
    if (this.gun) this.reloadGun();
    if (this.firstPerson) {
      // First person: the bow only comes up to aim (carried, it is a pole at the edge of the view), and the
      // drawing hand sits at your cheek, out of sight.
      if (this.weapon === 'bow') r.socketL.visible = aiming;
      r.foreArmR.visible = !(aiming && this.weapon === 'bow');
    }
    if (this.weapon !== 'bow') {
      this.orientWeapon(input);
      const m = this.weaponModels.get(this.weapon);
      if (m) m.visible = this.weaponShown;
    }

    // --- String + nocked arrow ----------------------------------------------------------------
    const h = BOW_LENGTH / 2;
    const s = this.stringPos;
    s[0] = 0; s[1] = h; s[2] = BOW_Z;
    s[6] = 0; s[7] = -h; s[8] = BOW_Z;
    if (aiming && input.action > 0.001) {
      r.handWorld(false, this._n);
      r.socketL.worldToLocal(this._n);
      s[3] = this._n.x; s[4] = this._n.y; s[5] = Math.min(this._n.z, BOW_Z);
    } else {
      s[3] = 0; s[4] = 0; s[5] = BOW_Z;
    }
    (this.string.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.nocked.visible = showNocked && aiming && !this.gun;
    if (this.nocked.visible) {
      this.nocked.position.set(s[3], s[4], s[5]);
      this._n.set(0.0, 0.0, 0.15).sub(this.nocked.position).normalize();
      this.nocked.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this._n);
    }

    // --- Cape ---------------------------------------------------------------------------------
    r.updateBones();
    if (this.body?.model) {
      // A worn model follows the skeleton, and brings its own cape.
      // Up close every frame; a little way off, every third (a village can hold several).
      if (r.lodLevel === 0 || this.poseTick++ % 3 === 0) this.body.pose(this.firstPerson, aiming && this.weapon === 'bow');
      this.cape.mesh.visible = false;
      // A model whose arms reach from its own shoulders holds the bow and the weapon where its hands are.
      for (const [socket, gap] of [[r.socketL, this.body.handGap[0]], [r.socketR, this.body.handGap[1]]] as const) {
        if (gap.lengthSq() < 1e-8) continue;
        socket.getWorldPosition(this._p).add(gap);
        socket.position.copy(socket.parent!.worldToLocal(this._p));
      }
    }
    this.updateSway(input.dt);
    const cols = this.anchors.length;
    const scarf = this.capeStyle === 'scarf';
    for (let i = 0; i < cols; i++) {
      const t = i / (cols - 1);
      // Scarves trail from the neck on the right shoulder; capes span both.
      const x = scarf ? -0.05 - t * 0.1 : 0.15 - t * 0.3;
      const z = scarf ? -0.06 : -0.07 - Math.sin(t * Math.PI) * 0.05;
      this.anchors[i].set(x, scarf ? 0.2 : 0.175, z);
      r.chest.localToWorld(this.anchors[i]);
    }
    r.chestForward(this.back).negate();
    const c = this.cape.colliders;
    c[0].center.set(0, 0.06, 0.0); r.chest.localToWorld(c[0].center);
    c[1].center.set(0, -0.06, 0); r.hips.localToWorld(c[1].center);
    c[2].center.set(0, -0.2, 0); r.thighL.localToWorld(c[2].center);
    c[3].center.set(0, -0.2, 0); r.thighR.localToWorld(c[3].center);
    c[4].center.set(0, -0.15, 0); r.shinL.localToWorld(c[4].center);
    c[5].center.set(0, -0.15, 0); r.shinR.localToWorld(c[5].center);
    this.cape.mesh.castShadow = r.castsShadows;
    if (this.cape.mesh.visible) this.cape.update(input.dt, this.anchors, this.back, input.groundAt);
  }

  /** Ponytails, twin tails and long hair lag behind head motion (spring). */
  private updateSway(dt: number): void {
    const pivots = this.hair?.sway ?? [];
    if (pivots.length === 0 || dt <= 0) return;
    const head = this.rig.headWorld(this._p);
    const vx = (head.x - this.lastHead.x) / dt, vz = (head.z - this.lastHead.z) / dt;
    this.lastHead.copy(head);
    // Head velocity in head space (approximate with root yaw).
    const yaw = this.rig.root.rotation.y;
    const lf = Math.cos(yaw) * vz + Math.sin(yaw) * vx;
    const ls = Math.cos(yaw) * vx - Math.sin(yaw) * vz;
    const target = new THREE.Vector2(THREE.MathUtils.clamp(lf * 0.12, -0.9, 0.9), THREE.MathUtils.clamp(-ls * 0.1, -0.6, 0.6));
    if (Math.abs(lf) > 50) target.set(0, 0); // teleports
    const k = 60, c = 9;
    this.swayVel.x += ((target.x - this.swayAngle.x) * k - this.swayVel.x * c) * dt;
    this.swayVel.y += ((target.y - this.swayAngle.y) * k - this.swayVel.y * c) * dt;
    this.swayAngle.addScaledVector(this.swayVel, dt);
    for (const p of pivots) p.rotation.set(this.swayAngle.x + 0.15, 0, this.swayAngle.y);
  }

  get currentLook(): PlayerLook {
    return this.look;
  }

  /** World position where arrows leave the bow. */
  arrowOrigin(out: THREE.Vector3): THREE.Vector3 {
    return this.rig.handWorld(true, out);
  }
}
