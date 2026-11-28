import * as THREE from 'three';
import { QuadBody } from './QuadBody';
import { flat, toonUniqueClean } from '../render/Materials';

export interface HorseLook {
  coat: number;
  mane: number;
  /** Saddle and bridle (riding horse), a collar and traces (carriage horse), or nothing at all (wild). */
  tack: 'saddle' | 'harness' | 'none';
  tackColor: number;
}

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  /** Gait phase offset (fraction of a stride). */
  off: number;
  front: boolean;
}

/** Stride offsets per leg [front-left, front-right, back-left, back-right] for each gait. */
const GAITS = {
  walk: [0.5, 0, 0.75, 0.25],
  trot: [0, 0.5, 0.5, 0],
  gallop: [0.1, 0.2, 0.55, 0.65],
} as const;

/**
 * Riding horse built from code: barrel body, arched neck, long head, mane
 * and tail, and four two-jointed legs that walk, trot and gallop with the
 * speed. Height at the withers is about 1.55 m.
 */
export class HorseModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly legs: Leg[] = [];
  private readonly materials: THREE.Material[] = [];
  private phase = Math.random();
  private t = Math.random() * 10;

  /** The black warhorse model (QuadBody), which takes the built horse's place once it has loaded. */
  private readonly quad: QuadBody;

  constructor(look: HorseLook) {
    const coat = this.mat(toonUniqueClean(look.coat));
    const mane = this.mat(toonUniqueClean(look.mane));
    const hoof = this.mat(toonUniqueClean(0x2a2420));
    const tack = this.mat(toonUniqueClean(look.tackColor));
    const brass = this.mat(toonUniqueClean(0xc8a040));
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    this.root.add(this.body);
    this.quad = new QuadBody('horse', () => this.wearModel());
    this.root.add(this.quad.root);
    // Barrel, chest and rump.
    mesh(new THREE.SphereGeometry(0.5, 16, 12), coat, this.body, 0, 1.28, 0).scale.set(0.9, 0.95, 1.75);
    mesh(new THREE.SphereGeometry(0.42, 14, 10), coat, this.body, 0, 1.33, 0.62).scale.set(0.95, 1.05, 1);
    mesh(new THREE.SphereGeometry(0.44, 14, 10), coat, this.body, 0, 1.36, -0.6).scale.set(1, 1, 0.95);
    // Neck (pivots at the withers) and head.
    this.neck.position.set(0, 1.5, 0.8);
    this.body.add(this.neck);
    const n = mesh(new THREE.CylinderGeometry(0.17, 0.26, 0.85, 12), coat, this.neck, 0, 0.3, 0.16);
    n.rotation.x = 0.62;
    const head = new THREE.Group();
    head.position.set(0, 0.68, 0.42);
    this.neck.add(head);
    const skull = mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.62, 10), coat, head, 0, -0.06, 0.2);
    skull.rotation.x = 1.9;
    mesh(new THREE.SphereGeometry(0.15, 10, 8), coat, head, 0, 0.02, 0.0);
    for (const sx of [1, -1]) {
      mesh(new THREE.ConeGeometry(0.045, 0.16, 6), coat, head, sx * 0.08, 0.16, -0.04).rotation.z = -sx * 0.2;
      mesh(new THREE.SphereGeometry(0.028, 6, 5), flat(0x111111), head, sx * 0.11, 0.04, 0.12);
    }
    // Mane down the neck and forelock.
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const m = mesh(new THREE.BoxGeometry(0.05, 0.16, 0.16), mane, this.neck, 0, 0.68 - k * 0.62, 0.28 - k * 0.42);
      m.rotation.x = 0.6;
    }
    // Tail: a tapering switch that swishes.
    this.tail.position.set(0, 1.5, -1.0);
    this.body.add(this.tail);
    const tl = mesh(new THREE.ConeGeometry(0.11, 0.85, 8), mane, this.tail, 0, -0.38, -0.12);
    tl.rotation.x = Math.PI - 0.3;
    // Legs: thigh and cannon with a hoof; front knees bend forward, hocks back.
    for (const [x, z, front] of [[0.2, 0.62, true], [-0.2, 0.62, true], [0.2, -0.62, false], [-0.2, -0.62, false]] as const) {
      const hip = new THREE.Group();
      hip.position.set(x, 1.12, z);
      this.body.add(hip);
      mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.56, 8), coat, hip, 0, -0.28, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.56;
      hip.add(knee);
      mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.5, 8), coat, knee, 0, -0.25, 0);
      mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.08, 8), hoof, knee, 0, -0.52, 0.01);
      this.legs.push({ hip, knee, off: 0, front });
    }
    if (look.tack === 'saddle') {
      mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), tack, this.body, 0, 1.72, 0.02).scale.set(1, 1, 1);
      mesh(new THREE.BoxGeometry(0.5, 0.14, 0.12), tack, this.body, 0, 1.8, 0.28);
      mesh(new THREE.BoxGeometry(0.5, 0.18, 0.1), tack, this.body, 0, 1.82, -0.26);
      mesh(new THREE.BoxGeometry(0.92, 0.5, 0.02), this.mat(toonUniqueClean(0x1e3bd6)), this.body, 0, 1.52, 0.02).rotation.y = Math.PI / 2;
      for (const sx of [1, -1]) {
        mesh(new THREE.BoxGeometry(0.02, 0.5, 0.03), tack, this.body, sx * 0.34, 1.45, 0.08);
        mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 8), brass, this.body, sx * 0.34, 1.18, 0.08).rotation.y = Math.PI / 2;
      }
    } else if (look.tack === 'harness') {
      const collar = mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 16), tack, this.neck, 0, 0.1, 0.12);
      collar.rotation.x = Math.PI / 2 - 0.62;
      mesh(new THREE.BoxGeometry(0.85, 0.12, 0.3), tack, this.body, 0, 1.72, 0.05).rotation.y = Math.PI / 2;
      for (const sx of [1, -1]) mesh(new THREE.BoxGeometry(0.03, 0.04, 1.6), tack, this.body, sx * 0.42, 1.25, -0.6);
    }
    // Bridle.
    if (look.tack !== 'none') mesh(new THREE.TorusGeometry(0.13, 0.015, 4, 12), tack, head, 0, -0.08, 0.32).rotation.y = Math.PI / 2;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  /** Gait for a speed in m/s. */
  static gait(speed: number): keyof typeof GAITS {
    return speed > 10 ? 'gallop' : speed > 4.2 ? 'trot' : 'walk';
  }

  /** The model has loaded: hide the built horse (its tack too: the warhorse wears its own). */
  private wearModel(): void {
    const keep = this.quad.root;
    const walk = (o: THREE.Object3D): void => {
      if (o === keep) return;
      if ((o as THREE.Mesh).isMesh) o.visible = false;
      for (const c of o.children) walk(c);
    };
    walk(this.root);
  }

  /** Walk, trot or gallop at `speed` m/s; idle head bob and tail swish. */
  update(dt: number, speed: number): void {
    this.quad.update(dt, speed);
    this.t += dt;
    const gait = HorseModel.gait(speed);
    const offs = GAITS[gait];
    const rate = gait === 'gallop' ? 2.3 : gait === 'trot' ? 1.9 : Math.min(1, speed / 1.5) * 1.15;
    this.phase = (this.phase + dt * rate) % 1;
    const moving = speed > 0.3;
    const swing = gait === 'gallop' ? 0.7 : gait === 'trot' ? 0.5 : 0.32;
    this.legs.forEach((l, i) => {
      l.off = offs[i];
      const a = (this.phase + l.off) * Math.PI * 2;
      if (!moving) {
        l.hip.rotation.x *= 0.85;
        l.knee.rotation.x *= 0.85;
        return;
      }
      l.hip.rotation.x = Math.sin(a) * swing;
      // Lift the lower leg on the forward swing.
      const lift = Math.max(0, Math.cos(a)) * swing * 1.6;
      l.knee.rotation.x = l.front ? lift : -lift;
    });
    const bounce = moving ? Math.abs(Math.sin(this.phase * Math.PI * 2 * (gait === 'walk' ? 2 : 1))) * (gait === 'gallop' ? 0.09 : gait === 'trot' ? 0.06 : 0.02) : 0;
    this.body.position.y = bounce;
    this.body.rotation.x = gait === 'gallop' ? Math.sin(this.phase * Math.PI * 2) * 0.06 : 0;
    this.neck.rotation.x = (moving ? Math.sin(this.phase * Math.PI * 4) * 0.08 : Math.sin(this.t * 0.7) * 0.05 + 0.1) + (gait === 'gallop' ? 0.2 : 0);
    this.tail.rotation.z = Math.sin(this.t * 2.1) * (moving ? 0.15 : 0.35);
    this.tail.rotation.x = gait === 'gallop' ? -0.5 : 0;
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
