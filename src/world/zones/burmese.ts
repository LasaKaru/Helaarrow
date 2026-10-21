import * as THREE from 'three';
import { lathe } from './shapes';
import type { GeoBatch } from '../GeoBatch';

/**
 * Burmese building shapes (Act IX): the bell-shaped stupa on stepped
 * terraces with its long ringed spire and hti umbrella, the tiered
 * pyatthat roof, the sikhara of a Bagan temple, and the chinthe lions that
 * guard every gate. All stand on y = 0.
 */

/** A bell stupa of radius r on three square terraces; total height about 4.2 r. Returns [terraces, bell + spire]. */
export function burmeseStupa(r: number, terraces = 3): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  let y = 0;
  for (let i = 0; i < terraces; i++) {
    const w = r * (2.6 - i * 0.45), h = r * 0.28;
    out.push(new THREE.BoxGeometry(w, h, w).translate(0, y + h / 2, 0));
    y += h;
  }
  // Octagonal drum, the bell, the inverted bowl, ringed spire, banana bud and the hti.
  out.push(lathe([
    [r * 1.05, y], [r * 1.05, y + r * 0.18], [r * 0.95, y + r * 0.22], [r * 1.0, y + r * 0.5], [r * 0.95, y + r * 0.95],
    [r * 0.8, y + r * 1.25], [r * 0.55, y + r * 1.45], [r * 0.38, y + r * 1.6], [r * 0.4, y + r * 1.7], [r * 0.3, y + r * 1.8],
    [r * 0.26, y + r * 2.0], [r * 0.2, y + r * 2.05], [r * 0.18, y + r * 2.3], [r * 0.12, y + r * 2.35], [r * 0.1, y + r * 2.6],
    [r * 0.13, y + r * 2.75], [r * 0.06, y + r * 3.0], [r * 0.015, y + r * 3.25],
  ], 24));
  return out;
}

/** A pyatthat: `tiers` diminishing hipped roofs stacked over a w × w base, with a finial. Height about w * (0.5 + 0.35 tiers). */
export function pyatthat(w: number, tiers: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  let y = 0;
  for (let i = 0; i < tiers; i++) {
    const s = w * (1 - i * (0.7 / tiers));
    const h = s * 0.32;
    // Each tier: a flared roof (a short, wide four-sided pyramid frustum) on a small square neck.
    out.push(new THREE.CylinderGeometry(s * 0.32, s * 0.72, h, 4, 1).rotateY(Math.PI / 4).translate(0, y + h / 2, 0));
    y += h;
    out.push(new THREE.BoxGeometry(s * 0.42, s * 0.14, s * 0.42).translate(0, y + s * 0.07, 0));
    y += s * 0.14;
  }
  out.push(new THREE.ConeGeometry(w * 0.06, w * 0.5, 8).translate(0, y + w * 0.25, 0));
  return out;
}

/** The sikhara of a Bagan temple: a curved, ribbed tower of radius r and height h. */
export function sikhara(r: number, h: number): THREE.BufferGeometry {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push([r * (1 - t * 0.82) * (1 + Math.sin(t * Math.PI) * 0.12), h * t]);
  }
  pts.push([0.01, h * 1.02]);
  return lathe(pts, 8);
}

/** A chinthe: the seated temple lion, about 2.2 s tall, facing +z. */
export function chinthe(B: GeoBatch, body: THREE.Material, mane: THREE.Material, x: number, y: number, z: number, yaw: number, s = 1): void {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  const at = (lx: number, ly: number, lz: number): [number, number, number] => [x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c];
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const SPH = new THREE.SphereGeometry(0.5, 10, 8);
  // Plinth, haunches, upright chest, head with its flaring mane and an open mouth.
  B.add(BOX, mane, ...at(0, 0.3 * s, 0), 0, yaw, 0, 1.3 * s, 0.6 * s, 1.8 * s);
  B.add(SPH, body, ...at(0, 0.95 * s, -0.35 * s), 0, yaw, 0, 1.1 * s, 0.9 * s, 1.1 * s);
  B.add(SPH, body, ...at(0, 1.35 * s, 0.25 * s), 0.25, yaw, 0, 0.8 * s, 1.2 * s, 0.75 * s);
  B.add(SPH, mane, ...at(0, 2.0 * s, 0.35 * s), 0, yaw, 0, 1.0 * s, 0.9 * s, 0.7 * s);
  B.add(SPH, body, ...at(0, 1.95 * s, 0.6 * s), 0, yaw, 0, 0.62 * s, 0.6 * s, 0.6 * s);
  B.add(BOX, mane, ...at(0, 1.78 * s, 0.86 * s), 0, yaw, 0, 0.36 * s, 0.14 * s, 0.12 * s);
  for (const sd of [-1, 1]) B.add(BOX, body, ...at(sd * 0.28 * s, 0.85 * s, 0.6 * s), 0, yaw, 0, 0.18 * s, 1.0 * s, 0.2 * s);
}
