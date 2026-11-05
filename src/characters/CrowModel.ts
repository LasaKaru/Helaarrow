import * as THREE from 'three';
import { toonClean } from '../render/Materials';

/**
 * Ink crow familiar (ref 33–41 s). Body, head, beak, fanned tail and
 * two-segment wings with feather fingers; animated procedurally.
 */
export class CrowModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly wingL = new THREE.Group();
  private readonly wingR = new THREE.Group();
  private readonly tipL = new THREE.Group();
  private readonly tipR = new THREE.Group();
  private readonly tail = new THREE.Group();
  private flapPhase = 0;

  constructor() {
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
  }
}
