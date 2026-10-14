import * as THREE from 'three';
import { terrainHeight } from '../../../shared/terrain';
import type { ZoneKit } from './kit';

const BOX = new THREE.BoxGeometry(1, 1, 1);

/** Lowest and highest ground under a (rotated) rectangle. */
export function groundRange(x: number, z: number, hx: number, hz: number, yaw = 0): { lo: number; hi: number } {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const lx = -hx + (i / 6) * 2 * hx, lz = -hz + (j / 6) * 2 * hz;
    const h = terrainHeight(x + lx * c + lz * s, z - lx * s + lz * c);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return { lo, hi };
}

/**
 * A level stone (or timber) platform over uneven ground, so a site can sit
 * flat without reshaping the terrain heightfield. Returns the walkable top.
 */
export function plinth(k: ZoneKit, mat: THREE.Material, x: number, z: number, hx: number, hz: number, yaw = 0, lift = 0.5): number {
  const { lo, hi } = groundRange(x, z, hx, hz, yaw);
  const top = hi + lift;
  const bottom = lo - 1.5;
  k.batch.add(BOX, mat, x, (top + bottom) / 2, z, 0, yaw, 0, hx * 2, top - bottom, hz * 2);
  k.colliders.add({ kind: 'box', x, z, hx, hz, yaw, y0: bottom, y1: top });
  return top;
}

/** Steps down from a plinth edge to the ground, along local +Z from (x, z). */
export function steps(k: ZoneKit, mat: THREE.Material, x: number, z: number, top: number, width: number, yaw = 0): void {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < 8; i++) {
    const d = 0.4 + i * 0.7;
    const sx = x + s * d, sz = z + c * d;
    const g = terrainHeight(sx, sz);
    const y = top - (i + 1) * 0.4;
    if (y < g - 0.1) break;
    k.batch.add(BOX, mat, sx, (y + g - 0.5) / 2, sz, 0, yaw, 0, width, y - g + 0.5, 0.7);
    k.colliders.add({ kind: 'box', x: sx, z: sz, hx: width / 2, hz: 0.35, yaw, y0: g - 0.5, y1: y });
  }
}
