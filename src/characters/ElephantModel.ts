import * as THREE from 'three';
import { QuadBody } from './QuadBody';
import { flat, toonUniqueClean } from '../render/Materials';

export interface ElephantLook {
  /** Height at the shoulder, metres. */
  size: number;
  skin: number;
  tusks: boolean;
  /** Perahera caparison: embroidered cloth, gold trim and lights. */
  caparison: number | null;
  /** Roofed howdah over the seat (off for a rideable elephant). */
  canopy?: boolean;
}

/**
 * Sri Lankan elephant built from code: barrel body, domed head, fan ears,
 * a segmented trunk that curls, tusks, four pillar legs with a slow gait,
 * and an optional Perahera caparison with gold trim and little lamps.
 */
export class ElephantModel {
  readonly root = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly trunk: THREE.Group[] = [];
  private readonly ears: THREE.Mesh[] = [];
  private readonly tail: THREE.Group;
  private readonly materials: THREE.Material[] = [];
  private readonly lamps: THREE.Mesh[] = [];
  private phase = Math.random() * 6;
  private t = Math.random() * 10;

  /** The elephant model (QuadBody), which takes the built body's place once loaded; the caparison, lamps and howdah stay. */
  private readonly quad: QuadBody;

  constructor(look: ElephantLook) {
    const s = look.size / 2.6;
    const skin = this.mat(toonUniqueClean(look.skin));
    const ivory = this.mat(toonUniqueClean(0xf0e8d6));
    const eye = flat(0x111111);
    this.quad = new QuadBody('elephant', () => {
      this.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && (m.material === skin || m.material === ivory || m.material === eye)) m.visible = false;
      });
    }, s);
    this.root.add(this.quad.root);
    const body = new THREE.Group();
    body.scale.setScalar(s);
    this.root.add(body);
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    // Barrel body and rump.
    mesh(new THREE.SphereGeometry(1, 20, 14), skin, body, 0, 2.05, 0).scale.set(1.15, 1.0, 1.6);
    mesh(new THREE.SphereGeometry(0.95, 16, 12), skin, body, 0, 1.95, -1.15).scale.set(1.05, 0.95, 0.8);
    // Head, forehead domes, ears.
    const head = new THREE.Group();
    head.position.set(0, 2.5, 1.55);
    body.add(head);
    mesh(new THREE.SphereGeometry(0.72, 18, 14), skin, head, 0, 0, 0.1).scale.set(1, 1.05, 0.95);
    for (const sx of [1, -1]) mesh(new THREE.SphereGeometry(0.3, 12, 10), skin, head, sx * 0.24, 0.45, 0.25);
    for (const sx of [1, -1]) {
      const ear = mesh(new THREE.CircleGeometry(0.62, 18), skin, head, sx * 0.62, 0.05, -0.15);
      ear.rotation.set(0, sx * 1.25, 0);
      ear.scale.set(0.8, 1.05, 1);
      (ear.material as THREE.MeshToonMaterial).side = THREE.DoubleSide;
      this.ears.push(ear);
      // Small dark eye.
      mesh(new THREE.SphereGeometry(0.06, 8, 6), flat(0x111111), head, sx * 0.42, 0.12, 0.55);
    }
    // Trunk: a chain of tapering segments that curls.
    let parent: THREE.Object3D = head;
    let r = 0.26;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? -0.25 : -0.32, i === 0 ? 0.7 : 0);
      parent.add(seg);
      mesh(new THREE.CylinderGeometry(r, r * 0.86, 0.36, 10), skin, seg, 0, -0.16, 0);
      this.trunk.push(seg);
      parent = seg;
      r *= 0.86;
    }
    if (look.tusks) {
      for (const sx of [1, -1]) {
        const tusk = mesh(new THREE.ConeGeometry(0.08, 0.95, 8), ivory, head, sx * 0.24, -0.45, 0.55);
        tusk.rotation.set(1.2, 0, sx * 0.15);
      }
    }
    // Legs: pillars with toenails, pivoting at the hip.
    for (const [x, z] of [[0.62, 0.95], [-0.62, 0.95], [0.6, -1.1], [-0.6, -1.1]]) {
      const leg = new THREE.Group();
      leg.position.set(x, 1.55, z);
      body.add(leg);
      mesh(new THREE.CylinderGeometry(0.34, 0.31, 1.55, 12), skin, leg, 0, -0.78, 0);
      mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 12), ivory, leg, 0, -1.52, 0.04);
      this.legs.push(leg);
    }
    this.tail = new THREE.Group();
    this.tail.position.set(0, 2.3, -1.9);
    body.add(this.tail);
    mesh(new THREE.CylinderGeometry(0.04, 0.02, 0.9, 6), skin, this.tail, 0, -0.45, 0);

    if (look.caparison !== null) {
      const cloth = this.mat(toonUniqueClean(look.caparison, { side: THREE.DoubleSide }));
      const gold = this.mat(toonUniqueClean(0xe2a72e));
      // Draped body cloth and a head piece.
      mesh(new THREE.CylinderGeometry(1.22, 1.3, 2.6, 20, 1, true, -Math.PI * 0.62, Math.PI * 1.24), cloth, body, 0, 1.95, -0.1).rotation.set(Math.PI / 2, 0, 0);
      mesh(new THREE.TorusGeometry(1.25, 0.05, 6, 30, Math.PI * 1.24), gold, body, 0, 1.95, 1.15).rotation.set(0, 0, -Math.PI * 0.12);
      mesh(new THREE.TorusGeometry(1.25, 0.05, 6, 30, Math.PI * 1.24), gold, body, 0, 1.95, -1.4).rotation.set(0, 0, -Math.PI * 0.12);
      const face = mesh(new THREE.PlaneGeometry(0.9, 1.1), cloth, head, 0, 0.1, 0.78);
      face.rotation.x = -0.15;
      // Little lamps along the cloth.
      const lampMat = this.mat(new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI * 0.55 + (i / 13) * Math.PI * 1.1;
        for (const z of [1.1, -1.35]) {
          const lamp = mesh(new THREE.SphereGeometry(0.06, 6, 5), lampMat, body, Math.sin(a) * 1.32, 1.95 + Math.cos(a) * 1.32, z);
          lamp.castShadow = false;
          this.lamps.push(lamp);
        }
      }
      // A howdah-like canopy seat.
      mesh(new THREE.BoxGeometry(0.9, 0.35, 1.1), gold, body, 0, 3.15, -0.1);
      if (look.canopy !== false) mesh(new THREE.ConeGeometry(0.75, 0.6, 4), cloth, body, 0, 3.75, -0.1).rotation.y = Math.PI / 4;
      else for (const sx of [1, -1]) mesh(new THREE.BoxGeometry(0.06, 0.3, 1.1), gold, body, sx * 0.45, 3.4, -0.1);
    }
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  /** Walk (speed m/s) and idle motion: ear flaps, trunk curl, tail swish. */
  update(dt: number, speed: number): void {
    this.quad.update(dt, speed);
    this.t += dt;
    this.phase += dt * speed * 1.4;
    const swing = Math.min(1, speed / 1.2) * 0.32;
    this.legs.forEach((leg, i) => {
      const off = i === 0 || i === 3 ? 0 : Math.PI;
      leg.rotation.x = Math.sin(this.phase + off) * swing;
    });
    this.root.children[0].position.y = Math.abs(Math.sin(this.phase)) * 0.04 * (swing > 0 ? 1 : 0);
    this.trunk.forEach((seg, i) => {
      seg.rotation.x = 0.12 + Math.sin(this.t * 0.9 - i * 0.5) * 0.08 * (i / 6) + (i > 3 ? 0.12 : 0);
      seg.rotation.z = Math.sin(this.t * 0.6 - i * 0.4) * 0.05;
    });
    this.ears.forEach((ear, i) => {
      ear.rotation.y = (i === 0 ? 1 : -1) * (1.25 + Math.sin(this.t * 1.7 + i) * 0.18);
    });
    this.tail.rotation.z = Math.sin(this.t * 2.3) * 0.4;
    for (let i = 0; i < this.lamps.length; i++) this.lamps[i].visible = Math.sin(this.t * 3 + i) > -0.6;
  }

  dispose(): void {
    this.quad.dispose();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
  }
}
