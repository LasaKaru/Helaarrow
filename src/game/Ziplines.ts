import * as THREE from 'three';
import { toon } from '../render/Materials';
import type { CityInfo } from '../world/City';
import type { Player } from '../player/Player';
import { disposeTree } from '../render/dispose';

/** Zipline speed (m/s) and how far below the rope the hero hangs. */
export const ZIP_SPEED = 13;
const HANG = 1.95;

interface Rope {
  curve: THREE.QuadraticBezierCurve3;
  len: number;
  mesh: THREE.Mesh;
}

export interface ZipHost {
  colliders: { add(c: { kind: 'cyl'; x: number; z: number; r: number; y0: number; y1: number }): void };
  sound(kind: 'start' | 'end'): void;
  stat(): void;
}

/**
 * Ziplines (README §8.6): ropes from each city's viewpoint summit down to
 * the plaza, and from two gatehouse tops down to the ring street. Press
 * interact at the high end to slide down; jump to let go early.
 */
export class Ziplines {
  readonly group = new THREE.Group();
  private ropes: Rope[] = [];
  private ride: { rope: Rope; t: number } | null = null;
  private readonly ropeMat = toon(0x2a2018);
  private readonly poleMat = toon(0x4a3422);

  constructor(private readonly host: ZipHost) {}

  load(city: CityInfo): void {
    this.clear();
    const c = city.def;
    const y = city.y;
    const RW = c.r - 3, RR = Math.round(c.r * 0.58);
    const post = (x: number, z: number): THREE.Vector3 => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.8, 8), this.poleMat);
      pole.position.set(x, y + 1.9, z);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), this.poleMat);
      arm.position.set(x, y + 3.75, z);
      this.group.add(pole, arm);
      this.host.colliders.add({ kind: 'cyl', x, z, r: 0.2, y0: y - 1, y1: y + 3.8 });
      return new THREE.Vector3(x, y + 3.7, z);
    };
    // Summit → plaza.
    for (const v of city.viewpoints.slice(0, 1)) {
      const dx = v.pos.x - c.x, dz = v.pos.z - c.z, dl = Math.hypot(dx, dz) || 1;
      const end = post(c.x + (dx / dl) * 10 + (-dz / dl) * 4, c.z + (dz / dl) * 10 + (dx / dl) * 4);
      this.add(v.pos.clone().setY(v.pos.y + HANG + 0.3), end);
    }
    // Gatehouse tops → ring street.
    for (const a of [0, Math.PI]) {
      const fx = Math.cos(a), fz = -Math.sin(a);
      const top = new THREE.Vector3(c.x + Math.sin(a) * RW + fx * 4.5, y + 10 + HANG + 0.2, c.z + Math.cos(a) * RW + fz * 4.5);
      const b = a + 0.55;
      const end = post(c.x + Math.sin(b) * (RR + 2.4), c.z + Math.cos(b) * (RR + 2.4));
      this.add(top, end);
    }
  }

  private add(a: THREE.Vector3, b: THREE.Vector3): void {
    const len = a.distanceTo(b);
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= len * 0.05;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 5, false), this.ropeMat);
    this.group.add(mesh);
    this.ropes.push({ curve, len, mesh });
  }

  clear(): void {
    for (const r of this.ropes) this.group.remove(r.mesh);
    // Ropes and the posts that hold them (I4: the posts were left behind).
    disposeTree(this.group);
    for (const r of this.ropes) r.mesh.geometry.dispose();
    this.group.clear();
    this.ropes = [];
    this.ride = null;
  }

  get riding(): boolean {
    return this.ride !== null;
  }

  /** Prompt at the high end of a rope; press to ride. */
  interact(p: Player, pressed: boolean, key: string): string | null {
    if (this.ride || p.isCrow || p.vehicle) return null;
    for (const r of this.ropes) {
      const a = r.curve.v0;
      if (Math.hypot(p.pos.x - a.x, p.pos.z - a.z) < 2.4 && p.pos.y > a.y - HANG - 2.5 && p.pos.y < a.y) {
        if (pressed) {
          this.ride = { rope: r, t: 0.01 };
          this.host.sound('start');
          return null;
        }
        return `<b>[${key}]</b> Ride the zipline`;
      }
    }
    return null;
  }

  /** Slide the hero along the rope (after the player's own update). */
  update(dt: number, p: Player, jump: boolean): void {
    const r = this.ride;
    if (!r) {
      p.hanging = false;
      return;
    }
    r.t += (ZIP_SPEED * dt) / r.rope.len;
    const done = r.t >= 1 || jump || p.downed || p.isCrow;
    const t = Math.min(1, r.t);
    const at = r.rope.curve.getPoint(t);
    const tan = r.rope.curve.getTangent(t);
    p.pos.set(at.x, at.y - HANG, at.z);
    p.vel.copy(tan).multiplyScalar(ZIP_SPEED);
    p.yaw = Math.atan2(tan.x, tan.z);
    p.grounded = false;
    p.hanging = !done;
    if (done) {
      this.ride = null;
      p.vel.multiplyScalar(0.55);
      if (jump) p.vel.y = 4;
      this.host.sound('end');
      this.host.stat();
    }
  }

  get count(): number {
    return this.ropes.length;
  }
}
