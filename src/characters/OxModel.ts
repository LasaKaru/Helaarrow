import * as THREE from 'three';
import { flat, toonUniqueClean } from '../render/Materials';

/**
 * A humped zebu ox built from code (G3): deep body, shoulder hump, dewlap,
 * a heavy head with swept horns and a wooden yoke, and four plodding legs.
 * It pulls the bullock carts on the roads. About 1.4 m at the hump.
 */
export class OxModel {
  readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly materials: THREE.Material[] = [];
  private phase = Math.random();
  private t = Math.random() * 10;

  constructor(coat: number, horn = 0xd8ccb0) {
    const hide = this.mat(toonUniqueClean(coat));
    const dark = this.mat(toonUniqueClean(new THREE.Color(coat).multiplyScalar(0.6).getHex()));
    const hornM = this.mat(toonUniqueClean(horn));
    const wood = this.mat(toonUniqueClean(0x6a4a2a));
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    // Body, the hump over the shoulders and a hanging dewlap.
    mesh(new THREE.SphereGeometry(0.5, 14, 10), hide, this.root, 0, 1.0, 0).scale.set(0.95, 0.9, 1.7);
    mesh(new THREE.SphereGeometry(0.24, 10, 8), hide, this.root, 0, 1.42, 0.45).scale.set(0.9, 1, 1.1);
    mesh(new THREE.BoxGeometry(0.08, 0.36, 0.5), dark, this.root, 0, 0.72, 0.72);
    // Head, low and forward, with swept-back horns and ears.
    this.head.position.set(0, 1.12, 0.86);
    this.root.add(this.head);
    const skull = mesh(new THREE.BoxGeometry(0.28, 0.3, 0.5), hide, this.head, 0, -0.08, 0.2);
    skull.rotation.x = 0.5;
    mesh(new THREE.BoxGeometry(0.24, 0.18, 0.16), dark, this.head, 0, -0.26, 0.42);
    for (const sx of [1, -1]) {
      const h = mesh(new THREE.ConeGeometry(0.045, 0.34, 6), hornM, this.head, sx * 0.14, 0.18, 0.02);
      h.rotation.set(-0.5, 0, -sx * 0.5);
      mesh(new THREE.BoxGeometry(0.16, 0.05, 0.08), hide, this.head, sx * 0.2, 0.04, 0.05).rotation.z = sx * 0.3;
      mesh(new THREE.SphereGeometry(0.025, 6, 5), flat(0x111111), this.head, sx * 0.13, 0.02, 0.24);
    }
    // The yoke across the neck, in front of the hump.
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), wood, this.root, 0, 1.42, 0.72).rotation.z = Math.PI / 2;
    // Tail with a dark tuft.
    this.tail.position.set(0, 1.2, -0.85);
    this.root.add(this.tail);
    mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.7, 5), hide, this.tail, 0, -0.35, -0.04);
    mesh(new THREE.SphereGeometry(0.06, 6, 5), dark, this.tail, 0, -0.72, -0.05).scale.set(1, 1.8, 1);
    for (const [x, z] of [[0.22, 0.55], [-0.22, 0.55], [0.22, -0.55], [-0.22, -0.55]] as const) {
      const hip = new THREE.Group();
      hip.position.set(x, 0.85, z);
      this.root.add(hip);
      mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.8, 7), hide, hip, 0, -0.4, 0);
      mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.08, 7), dark, hip, 0, -0.82, 0.01);
      this.legs.push(hip);
    }
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  /** Plod at `speed` m/s; idle head bob and tail swish. */
  update(dt: number, speed: number): void {
    this.t += dt;
    const moving = speed > 0.2;
    this.phase = (this.phase + dt * Math.min(1.2, speed * 0.85)) % 1;
    this.legs.forEach((leg, i) => {
      const a = (this.phase + [0.5, 0, 0.75, 0.25][i]) * Math.PI * 2;
      leg.rotation.x = moving ? Math.sin(a) * 0.3 : leg.rotation.x * 0.85;
    });
    this.head.rotation.x = moving ? Math.sin(this.phase * Math.PI * 4) * 0.06 : Math.sin(this.t * 0.6) * 0.08 + 0.1;
    this.tail.rotation.z = Math.sin(this.t * 1.7) * 0.3;
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
  }
}
