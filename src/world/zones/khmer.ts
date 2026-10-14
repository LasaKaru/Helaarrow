import * as THREE from 'three';
import type { GeoBatch } from '../GeoBatch';
import { lathe } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const prangCache = new Map<string, THREE.BufferGeometry>();
/** An upright half disc (the naga's hood fan), facing local +Z. */
const HOOD = (() => {
  const g = new THREE.CylinderGeometry(1.6, 1.6, 0.18, 14, 1, false, Math.PI / 2, Math.PI);
  g.rotateX(Math.PI / 2);
  return g;
})();

/**
 * A prang: the lotus-bud tower of a Khmer temple, built up in stepped tiers
 * that narrow to a point. Base radius r at y = 0, height h. Square in plan
 * (4 segments, turned 45° so the faces line up with the axes).
 */
export function prang(r: number, h: number, tiers = 6): THREE.BufferGeometry {
  const key = `${r}|${h}|${tiers}`;
  let g = prangCache.get(key);
  if (g) return g;
  const p: [number, number][] = [[r, 0], [r, h * 0.28]];
  // Each tier: a ledge out, a bulge up, a waist in — like a corncob of lotus petals.
  for (let i = 0; i < tiers; i++) {
    const t0 = 0.28 + (i / tiers) * 0.62, t1 = 0.28 + ((i + 1) / tiers) * 0.62;
    const rr = r * (1 - (i / tiers) * 0.85);
    p.push([rr * 1.06, h * t0], [rr * 0.98, h * (t0 + t1) / 2], [rr * 0.82, h * t1]);
  }
  p.push([r * 0.12, h * 0.94], [0.001, h]);
  g = lathe(p, 4);
  g.rotateY(Math.PI / 4);
  // Lathe radius is to the corners; scale so the flat faces sit at ±r.
  g.scale(Math.SQRT2, 1, Math.SQRT2);
  prangCache.set(key, g);
  return g;
}

/**
 * The calm smiling faces of the Bayon, one on each side of a square tower:
 * brow, half-closed eyes, broad nose and the famous smile, in shallow relief.
 * `half` is the tower's half-width at height y (face centre), `s` the face size.
 */
export function towerFaces(B: GeoBatch, mat: THREE.Material, dark: THREE.Material, x: number, y: number, z: number, half: number, s: number, yaw = 0): void {
  for (let i = 0; i < 4; i++) {
    const a = yaw + (i * Math.PI) / 2;
    const fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
    const at = (lx: number, ly: number, lz: number): [number, number, number] => [x + fx * (half + lz) + rx * lx, y + ly, z + fz * (half + lz) + rz * lx];
    // The face plate, brow ridge, eyes, nose, lips and ear lobes.
    B.add(BOX, mat, ...at(0, 0, 0.05), 0, a, 0, s * 0.9, s * 1.2, 0.1);
    B.add(BOX, mat, ...at(0, s * 0.3, 0.14), 0, a, 0, s * 0.8, s * 0.08, 0.1);
    for (const sd of [-1, 1]) {
      B.add(BOX, dark, ...at(sd * s * 0.2, s * 0.18, 0.12), 0, a, 0, s * 0.22, s * 0.05, 0.05);
      B.add(BOX, mat, ...at(sd * s * 0.5, 0, 0.08), 0, a, 0, s * 0.1, s * 0.5, 0.12);
    }
    B.add(BOX, mat, ...at(0, -s * 0.02, 0.18), 0, a, 0, s * 0.16, s * 0.3, 0.18);
    B.add(BOX, dark, ...at(0, -s * 0.28, 0.14), 0, a, 0, s * 0.36, s * 0.05, 0.05);
    B.add(BOX, mat, ...at(0, -s * 0.33, 0.13), 0, a, 0, s * 0.3, s * 0.06, 0.08);
  }
}

/** A naga balustrade: a serpent body on short posts along a line, rearing into a seven-headed hood at the far end. */
export function nagaRail(B: GeoBatch, mat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
  B.add(new THREE.CylinderGeometry(0.28, 0.28, len, 8), mat, (x0 + x1) / 2, y + 0.9, (z0 + z1) / 2, Math.PI / 2, yaw, 0);
  const n = Math.max(2, Math.floor(len / 3));
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    B.add(BOX, mat, x0 + (x1 - x0) * f, y + 0.45, z0 + (z1 - z0) * f, 0, yaw, 0, 0.35, 0.9, 0.35);
  }
  // The hood: seven heads fanned out at the end of the rail.
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  B.add(new THREE.CylinderGeometry(0.4, 0.5, 1.6, 8), mat, x0, y + 1.1, z0);
  for (let j = -3; j <= 3; j++) {
    const lift = 2.4 - Math.abs(j) * 0.25;
    B.add(new THREE.SphereGeometry(0.32, 8, 6), mat, x0 + rx * j * 0.42 - fx * 0.2, y + lift, z0 + rz * j * 0.42 - fz * 0.2, 0, yaw, 0, 1, 1.2, 0.8);
  }
  B.add(HOOD, mat, x0 - fx * 0.35, y + 1.4, z0 - fz * 0.35, 0, yaw, 0);
}
