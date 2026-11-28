import * as THREE from 'three';
import { ElephantModel } from './ElephantModel';
import { QuadBody } from './QuadBody';
import { flat, toonUniqueClean } from '../render/Materials';
import { PET_OUTFITS, type PetId, type PetOutfit } from '../../shared/pets';

export type PetPose = 'stand' | 'walk' | 'run' | 'sit' | 'alert' | 'happy';

interface Quad {
  len: number;
  hgt: number;
  body: number;
  belly: number;
  ear: 'dog' | 'cat' | 'round';
  tail: 'wag' | 'curl' | 'brush';
  snout: number;
}

const QUADS: Partial<Record<PetId, Quad>> = {
  dog: { len: 0.85, hgt: 0.42, body: 0xb07a3a, belly: 0xf0dcc0, ear: 'dog', tail: 'wag', snout: 0.14 },
  cat: { len: 0.6, hgt: 0.27, body: 0xe08a2a, belly: 0xfaf0e0, ear: 'cat', tail: 'curl', snout: 0.05 },
  mongoose: { len: 0.7, hgt: 0.18, body: 0x8a7a5a, belly: 0xb8a888, ear: 'round', tail: 'brush', snout: 0.09 },
};

/**
 * Companion pets built from code (README §15.4): a little quadruped rig
 * (dog, cat, mongoose) with a trotting gait, wagging tail and a sit pose,
 * a strutting peacock, and an elephant calf on the tusker model.
 */
export class PetModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private tail: THREE.Group | null = null;
  private fan: THREE.Group | null = null;
  private calf: ElephantModel | null = null;
  /** The lion or the warhorse: a rigged model walked by code. */
  private quad: QuadBody | null = null;
  private readonly mats: THREE.Material[] = [];
  private phase = 0;
  private t = 0;
  private sit = 0;
  private fanOpen = 0;
  private readonly q: Quad | null;
  /** Where outfit pieces attach: on top of the head and round the neck (accessories are modelled for a 0.1 m head). */
  private readonly headAnchor = new THREE.Group();
  private readonly neckAnchor = new THREE.Group();
  private outfit: THREE.Group | null = null;
  outfitId: PetOutfit = 'none';

  constructor(readonly id: PetId) {
    this.root.add(this.body);
    this.q = QUADS[id] ?? null;
    if (this.q) this.buildQuad(this.q);
    else if (id === 'peacock') this.buildPeacock();
    else if (id === 'lion' || id === 'horse') {
      this.quad = new QuadBody(id);
      this.body.add(this.quad.root);
    }
    else if (id === 'calf') {
      this.calf = new ElephantModel({ size: 1.15, skin: 0x7a706a, tusks: false, caparison: null });
      this.body.add(this.calf.root);
    }
    this.placeAnchors();
  }

  private placeAnchors(): void {
    const q = this.q;
    if (q) {
      const hs = q.len * 0.17;
      this.headAnchor.position.set(0, hs * 0.9, -hs * 0.05);
      this.headAnchor.scale.setScalar(hs / 0.1);
      this.head.add(this.headAnchor);
      this.neckAnchor.position.set(0, q.hgt * 0.3, q.len * 0.4);
      this.neckAnchor.rotation.x = -0.5;
      this.neckAnchor.scale.setScalar((hs / 0.1) * 0.95);
      this.body.add(this.neckAnchor);
    } else if (this.calf) {
      this.headAnchor.position.set(0, 1.42, 0.72);
      this.headAnchor.scale.setScalar(3);
      this.neckAnchor.position.set(0, 0.98, 0.45);
      this.neckAnchor.rotation.x = -0.35;
      this.neckAnchor.scale.setScalar(3.4);
      this.body.add(this.headAnchor, this.neckAnchor);
    } else {
      this.headAnchor.position.set(0, 0.29, 0.07);
      this.headAnchor.scale.setScalar(0.7);
      this.neckAnchor.position.set(0, 0.02, 0);
      this.neckAnchor.rotation.x = 0.3;
      this.neckAnchor.scale.setScalar(0.5);
      this.head.add(this.headAnchor, this.neckAnchor);
    }
  }

  /** Dress the pet: a bandana, bell collar, tartan scarf, garland, bonnet or crown. */
  setOutfit(id: PetOutfit): void {
    // (The lion and the warhorse come dressed: outfits are for the little companions.)
    if (this.quad) return;
    if (this.outfitId === id) return;
    this.outfitId = id;
    if (this.outfit) {
      this.outfit.removeFromParent();
      this.outfit.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      this.outfit = null;
    }
    const def = PET_OUTFITS[id];
    if (def.slot === 'none') return;
    const g = new THREE.Group();
    const main = this.mat(def.color, THREE.DoubleSide);
    const gold = this.mat(0xe2a72e);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => this.mesh(geo, m, g, x, y, z);
    switch (id) {
      case 'bandana': {
        add(new THREE.TorusGeometry(0.1, 0.014, 6, 16), main);
        const tri = add(new THREE.ConeGeometry(0.1, 0.13, 3), main, 0, -0.1, 0.03);
        tri.rotation.set(Math.PI, 0, 0);
        tri.scale.z = 0.35;
        break;
      }
      case 'bell':
        add(new THREE.TorusGeometry(0.1, 0.013, 6, 16), main);
        add(new THREE.SphereGeometry(0.026, 8, 6), gold, 0, -0.11, 0.02);
        break;
      case 'tartan': {
        add(new THREE.TorusGeometry(0.105, 0.028, 6, 16), main);
        add(new THREE.TorusGeometry(0.106, 0.01, 4, 16), this.mat(0x1e4a2a), 0, 0, 0.012);
        for (const s of [1, -1]) {
          const tail = add(new THREE.BoxGeometry(0.045, 0.14, 0.012), main, s * 0.05, -0.12, 0.03);
          tail.rotation.z = s * 0.25;
        }
        break;
      }
      case 'garland':
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          add(new THREE.SphereGeometry(0.024, 6, 5), i % 2 ? main : this.mat(0xf2d22e), Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
        }
        break;
      case 'bonnet': {
        add(new THREE.SphereGeometry(0.09, 12, 8), main, 0, 0.02, 0).scale.set(1, 0.35, 1);
        add(new THREE.TorusGeometry(0.075, 0.012, 6, 16), this.mat(0x8a1a1a), 0, 0.005, 0).rotation.x = Math.PI / 2;
        add(new THREE.SphereGeometry(0.026, 8, 6), this.mat(0xb5121b), 0, 0.055, 0);
        break;
      }
      case 'crown':
        add(new THREE.CylinderGeometry(0.06, 0.065, 0.045, 12, 1, true), gold, 0, 0.02, 0);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          add(new THREE.ConeGeometry(0.016, 0.04, 4), gold, Math.sin(a) * 0.06, 0.06, Math.cos(a) * 0.06);
        }
        add(new THREE.SphereGeometry(0.012, 6, 5), this.mat(0xb5121b), 0, 0.03, 0.065);
        break;
    }
    (def.slot === 'head' ? this.headAnchor : this.neckAnchor).add(g);
    this.outfit = g;
  }

  private mat(c: number, side: THREE.Side = THREE.FrontSide): THREE.Material {
    const m = toonUniqueClean(c, { side });
    this.mats.push(m);
    return m;
  }

  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  }

  private buildQuad(q: Quad): void {
    const fur = this.mat(q.body), belly = this.mat(q.belly), dark = flat(0x1a1a1a);
    const { len, hgt } = q;
    this.body.position.y = hgt;
    // Torso: a stretched sphere with a paler belly.
    this.mesh(new THREE.SphereGeometry(1, 14, 10), fur, this.body, 0, 0.04, 0).scale.set(len * 0.24, hgt * 0.42, len * 0.55);
    this.mesh(new THREE.SphereGeometry(1, 12, 8), belly, this.body, 0, -0.03, 0.02).scale.set(len * 0.2, hgt * 0.3, len * 0.42);
    // Head on a short neck.
    this.head.position.set(0, hgt * 0.42, len * 0.5);
    this.body.add(this.head);
    const hs = len * 0.17;
    this.mesh(new THREE.SphereGeometry(hs, 12, 10), fur, this.head, 0, 0, 0);
    this.mesh(new THREE.SphereGeometry(hs * 0.62, 10, 8), belly, this.head, 0, -hs * 0.3, hs * 0.75).scale.set(1, 0.8, 0.6 + q.snout * 6);
    this.mesh(new THREE.SphereGeometry(hs * 0.18, 8, 6), dark, this.head, 0, -hs * 0.15, hs * (1.1 + q.snout * 3));
    for (const s of [1, -1]) {
      this.mesh(new THREE.SphereGeometry(hs * 0.13, 8, 6), dark, this.head, s * hs * 0.45, hs * 0.25, hs * 0.8);
      if (q.ear === 'cat') {
        const e = this.mesh(new THREE.ConeGeometry(hs * 0.35, hs * 0.7, 4), fur, this.head, s * hs * 0.5, hs * 0.85, 0);
        e.rotation.z = -s * 0.25;
      } else if (q.ear === 'dog') {
        const e = this.mesh(new THREE.SphereGeometry(hs * 0.4, 8, 6), this.mat(new THREE.Color(q.body).multiplyScalar(0.7).getHex()), this.head, s * hs * 0.75, hs * 0.35, -hs * 0.1);
        e.scale.set(0.45, 1.1, 0.8);
        e.rotation.z = s * 0.4;
      } else {
        this.mesh(new THREE.SphereGeometry(hs * 0.22, 8, 6), fur, this.head, s * hs * 0.6, hs * 0.6, -hs * 0.2);
      }
    }
    // Legs hinge at the hip / shoulder.
    for (const [lx, lz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const leg = new THREE.Group();
      leg.position.set(lx * len * 0.14, 0, lz * len * 0.34);
      this.body.add(leg);
      this.mesh(new THREE.CylinderGeometry(len * 0.045, len * 0.035, hgt, 6), fur, leg, 0, -hgt / 2, 0);
      this.mesh(new THREE.SphereGeometry(len * 0.05, 6, 5), belly, leg, 0, -hgt, len * 0.015);
      this.legs.push(leg);
    }
    // Tail.
    const tail = new THREE.Group();
    tail.position.set(0, hgt * 0.2, -len * 0.52);
    this.body.add(tail);
    const tl = q.tail === 'brush' ? len * 0.6 : q.tail === 'curl' ? len * 0.65 : len * 0.42;
    const tr = q.tail === 'brush' ? len * 0.07 : len * 0.035;
    const tm = this.mesh(new THREE.CylinderGeometry(tr * 0.5, tr, tl, 6), q.tail === 'brush' ? this.mat(0x5a4a3a) : fur, tail, 0, tl / 2, 0);
    if (q.tail === 'brush') tm.scale.set(1.4, 1, 1.4);
    tail.rotation.x = q.tail === 'curl' ? -0.3 : -0.9;
    this.tail = tail;
  }

  private buildPeacock(): void {
    const blue = this.mat(0x1e5ad6);
    this.mesh(new THREE.SphereGeometry(0.2, 10, 8), blue, this.body, 0, 0.55, 0).scale.set(0.9, 1, 1.4);
    this.head.position.set(0, 0.82, 0.18);
    this.body.add(this.head);
    this.mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 6), blue, this.head, 0, 0, 0).rotation.x = 0.3;
    this.mesh(new THREE.SphereGeometry(0.07, 8, 6), blue, this.head, 0, 0.21, 0.07);
    for (let k = -1; k <= 1; k++) this.mesh(new THREE.SphereGeometry(0.02, 5, 4), blue, this.head, k * 0.025, 0.33, 0.06);
    this.mesh(new THREE.ConeGeometry(0.02, 0.07, 4), flat(0xe8c060), this.head, 0, 0.2, 0.15).rotation.x = Math.PI / 2;
    const legMat = this.mat(0x8a8a8a);
    for (const s of [1, -1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.06, 0.4, 0);
      this.body.add(leg);
      this.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4), legMat, leg, 0, -0.2, 0);
      this.legs.push(leg);
    }
    const fan = new THREE.Group();
    fan.position.set(0, 0.55, -0.2);
    this.body.add(fan);
    const green = this.mat(0x2f8a4a, THREE.DoubleSide);
    const eye = flat(0x1e3bd6), ring = flat(0xf2c22e);
    for (let k = 0; k < 13; k++) {
      const f = new THREE.Group();
      f.rotation.z = (k / 12 - 0.5) * Math.PI * 0.95;
      fan.add(f);
      this.mesh(new THREE.PlaneGeometry(0.16, 1.1), green, f, 0, 0.55, 0);
      this.mesh(new THREE.CircleGeometry(0.07, 10), ring, f, 0, 0.95, 0.005);
      this.mesh(new THREE.CircleGeometry(0.04, 8), eye, f, 0, 0.95, 0.01);
    }
    this.fan = fan;
  }

  /** Animate: speed in m/s, a pose, and dt. */
  update(dt: number, speed: number, pose: PetPose): void {
    this.t += dt;
    if (this.quad) {
      // The lion settles on its haunches when you rest; both lift their heads at danger.
      const sitting = pose === 'sit' && speed < 0.15 && this.id === 'lion';
      this.quad.sit += ((sitting ? 1 : 0) - this.quad.sit) * (1 - Math.exp(-5 * dt));
      this.quad.update(dt, speed, pose === 'alert');
      return;
    }
    if (this.calf) {
      this.calf.update(dt, speed);
      return;
    }
    const stride = this.q ? this.q.len * 1.1 : 0.35;
    this.phase += (speed / Math.max(0.2, stride)) * dt * Math.PI;
    const moving = speed > 0.15;
    const sitting = pose === 'sit' && !moving;
    this.sit += ((sitting ? 1 : 0) - this.sit) * (1 - Math.exp(-6 * dt));
    const swing = moving ? Math.min(0.9, 0.35 + speed * 0.07) : 0;
    this.legs.forEach((leg, i) => {
      const diag = this.legs.length === 4 ? (i === 0 || i === 3 ? 0 : Math.PI) : i * Math.PI;
      leg.rotation.x = Math.sin(this.phase + diag) * swing;
      // Sitting folds the hind legs forward.
      if (this.q && i >= 2) leg.rotation.x = leg.rotation.x * (1 - this.sit) - 1.2 * this.sit;
    });
    if (this.q) {
      const hgt = this.q.hgt;
      this.body.position.y = hgt * (1 - this.sit * 0.45) + (moving ? Math.abs(Math.sin(this.phase)) * hgt * 0.08 : 0);
      this.body.rotation.x = -this.sit * 0.45;
      this.head.rotation.x = this.sit * 0.4 + (pose === 'alert' ? -0.3 : 0) + Math.sin(this.t * 1.7) * 0.04;
      this.head.rotation.y = pose === 'alert' ? 0 : Math.sin(this.t * 0.6) * 0.25 * (moving ? 0.3 : 1);
      if (this.tail) {
        const wag = pose === 'happy' ? 14 : pose === 'alert' ? 0 : moving ? 8 : 3;
        const amp = this.q.tail === 'wag' ? 0.6 : 0.25;
        this.tail.rotation.z = Math.sin(this.t * wag) * amp;
        this.tail.rotation.x = pose === 'alert' ? -1.3 : this.q.tail === 'curl' ? -0.3 + Math.sin(this.t * 0.8) * 0.2 : -0.9;
      }
    } else {
      // Peacock: head bob while strutting, fan opens when happy.
      this.head.position.z = 0.18 + (moving ? Math.sin(this.phase * 2) * 0.04 : 0);
      this.fanOpen += ((pose === 'happy' ? 1 : 0) - this.fanOpen) * (1 - Math.exp(-4 * dt));
      if (this.fan) {
        this.fan.rotation.x = -1.35 + this.fanOpen * 1.35;
        this.fan.scale.setScalar(0.55 + this.fanOpen * 0.45);
        this.fan.children.forEach((f, k) => { f.rotation.z = (k / 12 - 0.5) * Math.PI * (0.25 + this.fanOpen * 0.7); });
      }
    }
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const m of this.mats) m.dispose();
    this.calf?.dispose();
    this.quad?.dispose();
  }
}
