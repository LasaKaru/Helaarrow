import * as THREE from 'three';
import { toon } from '../render/Materials';

export const BRIDGE_LIFE = 14;
export const VINE_LIFE = 20;
const BRIDGE_HALF = 1.1;

interface Bridge {
  a: THREE.Vector3;
  b: THREE.Vector3;
  t: number;
  mesh: THREE.Mesh;
}

export interface Vine {
  x: number;
  z: number;
  /** Outward normal from the wall (where the climber stands). */
  nx: number;
  nz: number;
  y0: number;
  y1: number;
  t: number;
  mesh: THREE.Group;
}

const bridgeMat = toon(0x1e3bd6);
const vineMat = toon(0x5a3fd6);
const leafMat = toon(0x8f6bff);
const leafGeo = new THREE.OctahedronGeometry(0.22, 0).scale(1, 0.4, 1.6);

/**
 * Ink painted into the world (README §8): Azure bridges you can walk on and
 * Dream vines you can climb. Both fade after a while. Pure geometry
 * queries, so the player controller can stand and climb on them.
 */
export class InkPaint {
  readonly group = new THREE.Group();
  private readonly bridges: Bridge[] = [];
  private readonly vines: Vine[] = [];

  addBridge(a: THREE.Vector3, b: THREE.Vector3): void {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const geo = new THREE.BoxGeometry(BRIDGE_HALF * 2, 0.22, Math.hypot(len, b.y - a.y));
    const mesh = new THREE.Mesh(geo, bridgeMat);
    mesh.position.copy(a).lerp(b, 0.5).setY((a.y + b.y) / 2 - 0.11);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    mesh.rotation.x = -Math.atan2(b.y - a.y, len);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.set(1, 1, 0.01);
    this.group.add(mesh);
    this.bridges.push({ a: a.clone(), b: b.clone(), t: 0, mesh });
    while (this.bridges.length > 4) this.remove(this.bridges, 0);
  }

  addVine(x: number, z: number, nx: number, nz: number, y0: number, y1: number): void {
    const group = new THREE.Group();
    const h = y1 - y0;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      pts.push(new THREE.Vector3(Math.sin(k * 14) * 0.18, k * h, Math.cos(k * 14) * 0.12));
    }
    const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.09, 5), vineMat);
    group.add(stem);
    for (let i = 0; i < Math.round(h * 2.2); i++) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      const k = (i + 0.5) / Math.round(h * 2.2);
      leaf.position.set(Math.sin(i * 2.4) * 0.3, k * h, Math.cos(i * 2.4) * 0.2);
      leaf.rotation.set(0.4, i * 2.4, 0.3);
      group.add(leaf);
    }
    group.position.set(x, y0, z);
    group.scale.set(1, 0.01, 1);
    this.group.add(group);
    this.vines.push({ x, z, nx, nz, y0, y1, t: 0, mesh: group });
    while (this.vines.length > 4) this.remove(this.vines, 0);
  }

  private remove<T extends { mesh: THREE.Object3D }>(list: T[], i: number): void {
    const item = list[i];
    this.group.remove(item.mesh);
    item.mesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry !== leafGeo) m.geometry.dispose();
    });
    list.splice(i, 1);
  }

  update(dt: number): void {
    for (let i = this.bridges.length - 1; i >= 0; i--) {
      const b = this.bridges[i];
      b.t += dt;
      // Paint on over 0.35 s, peel away over the last second.
      const grow = Math.min(1, b.t / 0.35), fade = Math.min(1, (BRIDGE_LIFE - b.t) / 1);
      b.mesh.scale.set(Math.max(0.01, fade), 1, Math.max(0.01, grow));
      if (b.t >= BRIDGE_LIFE) this.remove(this.bridges, i);
    }
    for (let i = this.vines.length - 1; i >= 0; i--) {
      const v = this.vines[i];
      v.t += dt;
      const grow = Math.min(1, v.t / 0.8), fade = Math.min(1, (VINE_LIFE - v.t) / 1);
      v.mesh.scale.set(Math.max(0.01, fade), Math.max(0.01, grow), Math.max(0.01, fade));
      if (v.t >= VINE_LIFE) this.remove(this.vines, i);
    }
  }

  /** Highest bridge surface under (x, z) no higher than y + step, or -Infinity. */
  bridgeHeight(x: number, z: number, y: number, step = 0.6): number {
    let best = -Infinity;
    for (const b of this.bridges) {
      if (b.t < 0.2 || b.t > BRIDGE_LIFE - 0.4) continue;
      const abx = b.b.x - b.a.x, abz = b.b.z - b.a.z;
      const l2 = abx * abx + abz * abz || 1;
      const t = ((x - b.a.x) * abx + (z - b.a.z) * abz) / l2;
      if (t < 0 || t > 1) continue;
      const px = b.a.x + abx * t, pz = b.a.z + abz * t;
      if (Math.hypot(x - px, z - pz) > BRIDGE_HALF) continue;
      const hgt = b.a.y + (b.b.y - b.a.y) * t;
      if (hgt <= y + step && hgt > best) best = hgt;
    }
    return best;
  }

  /** A fully grown vine the climber at (x, y, z) is touching, if any. */
  vineAt(x: number, z: number, y: number): Vine | null {
    for (const v of this.vines) {
      if (v.t < 0.8 || v.t > VINE_LIFE - 0.5) continue;
      if (y < v.y0 - 0.5 || y > v.y1 + 0.2) continue;
      if (Math.hypot(x - v.x, z - v.z) < 1.1) return v;
    }
    return null;
  }

  clear(): void {
    while (this.bridges.length) this.remove(this.bridges, 0);
    while (this.vines.length) this.remove(this.vines, 0);
  }
}
