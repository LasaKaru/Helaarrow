import * as THREE from 'three';
import { Humanoid, YAKSHA_DIMS, type AnimInput } from './Humanoid';
import { limbGeometry, latheGeometry, sphereShell, clubGeometry, disposeOwnedGeometry, mergeRigParts } from './parts';
import { toonUnique, flat } from '../render/Materials';

export interface YakshaLook {
  scale: number;
  body: number;
  armor: number;
  weapon: 'club' | 'rock';
  crownSpikes: number;
}

/**
 * Yaksha (the "ogres" of the reference): tall, slender, red-skinned masked
 * demons with horned crowns, strapped harnesses and huge spiked clubs.
 */
const TELEGRAPH = new THREE.Color(0xff1a2e);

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
    const r = this.rig;
    const mat = (c: number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => {
      const m = toonUnique(c, { side });
      this.materials.push(m);
      this.baseEmissive.push(m.emissive.clone());
      return m;
    };
    const body = mat(look.body);
    const armor = mat(look.armor);
    const armorDark = mat(new THREE.Color(look.armor).multiplyScalar(0.55).getHex());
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
    add(r.head, sphereShell(0.108, 0, Math.PI * 2, 0, Math.PI * 0.38), armor, 0, 0.1, -0.005, 1, 1.05, 1);
    const spikes = look.crownSpikes;
    for (let k = 0; k < spikes; k++) {
      const a = (k / spikes) * Math.PI * 2;
      const sp = add(r.head, new THREE.ConeGeometry(0.02, 0.1 + (k % 2) * 0.04, 5), armorDark, Math.sin(a) * 0.085, 0.19, Math.cos(a) * 0.085);
      sp.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
    }
    for (const s of [1, -1]) {
      const horn = add(r.head, new THREE.ConeGeometry(0.03, 0.22, 6), armorDark, s * 0.09, 0.17, -0.01);
      horn.rotation.set(0.2, 0, -s * 0.75);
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
  }

  get root(): THREE.Group {
    return this.rig.root;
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

  update(input: AnimInput, burning: boolean): void {
    const r = this.rig;
    r.update(input);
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
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this._q);
    r.orientSocket(r.socketR, this._h, dir, fwd);
    if (this.rock) this.rock.visible = input.upper === 'throw' && input.actionStage !== 3;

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
    for (const m of this.materials) m.dispose();
    disposeOwnedGeometry(this.rig.root);
  }
}
