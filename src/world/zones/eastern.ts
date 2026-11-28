import * as THREE from 'three';
import type { GeoBatch } from '../GeoBatch';
import { placeProp } from '../ModelProps';

/**
 * East Asian building kit (README §12.7): the curved tile roof shared by
 * Japanese and Korean architecture, plus pagodas, torii, stone lanterns and
 * bell pavilions. Used by the Yamato and Joseon zones and by the Kyōhana
 * (edo) and Hanyang (hanok) secret cities.
 */

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const roofCache = new Map<string, THREE.BufferGeometry>();

/**
 * Hipped tile roof with upswept eaves: footprint w × d (ridge along local X),
 * height h, eaves overhanging by `over`, corners lifted by `lift` (gentle in
 * Japan, strong in Korea). Both faces are built so the underside of the
 * eaves reads from the street.
 */
export function eaveRoof(w: number, d: number, h: number, over = 1, lift = 0.6, n = 10): THREE.BufferGeometry {
  const key = [w, d, h, over, lift, n].map((v) => v.toFixed(2)).join('|');
  const hit = roofCache.get(key);
  if (hit) return hit;
  const X = w / 2 + over, Z = d / 2 + over;
  const rx = Math.max(0, (w - d) / 2);
  const curve = (t: number): number => lift * Math.pow(Math.abs(t), 3);
  const v: number[] = [];
  const tri = (a: number[], b: number[], c: number[]): void => {
    v.push(...a, ...b, ...c, ...a, ...c, ...b);
  };
  // Long sides (front +Z, back -Z): a strip from the eave line up to the ridge.
  for (const sz of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const t0 = -1 + (2 * i) / n, t1 = -1 + (2 * (i + 1)) / n;
      const p0 = [t0 * X, curve(t0), sz * Z], p1 = [t1 * X, curve(t1), sz * Z];
      const r0 = [Math.max(-rx, Math.min(rx, t0 * X)), h, 0], r1 = [Math.max(-rx, Math.min(rx, t1 * X)), h, 0];
      if (sz > 0) { tri(p0, p1, r1); tri(p0, r1, r0); } else { tri(p1, p0, r0); tri(p1, r0, r1); }
    }
  }
  // Hip ends (±X): a fan from the ridge end down to the eave line.
  for (const sx of [1, -1]) {
    const apex = [sx * rx, h, 0];
    for (let i = 0; i < n; i++) {
      const t0 = -1 + (2 * i) / n, t1 = -1 + (2 * (i + 1)) / n;
      const p0 = [sx * X, curve(t0), t0 * Z], p1 = [sx * X, curve(t1), t1 * Z];
      if (sx > 0) tri(p1, p0, apex); else tri(p0, p1, apex);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  roofCache.set(key, g);
  return g;
}

/** Ridge beam with raised ends (Korean yongmaru / Japanese ridge tiles). */
export function ridge(B: GeoBatch, mat: THREE.Material, x: number, y: number, z: number, yaw: number, len: number, ends = 0.5): void {
  B.add(BOX, mat, x, y + 0.15, z, 0, yaw, 0, len, 0.3, 0.35);
  for (const s of [-1, 1]) B.add(BOX, mat, x + Math.cos(yaw) * s * len / 2, y + 0.15 + ends / 2, z - Math.sin(yaw) * s * len / 2, 0, yaw, 0, 0.35, 0.3 + ends, 0.4);
}

export interface PagodaMats { body: THREE.Material; roof: THREE.Material; trim: THREE.Material; finial: THREE.Material }

/**
 * A wooden pagoda: `tiers` storeys, each smaller, each under its own deep
 * eave roof, topped with a bronze spire of rings. Returns the top of the
 * last storey (for a viewpoint) and each storey's size (for colliders).
 */
export function pagoda(B: GeoBatch, m: PagodaMats, x: number, y: number, z: number, tiers: number, base: number, yaw = 0, lift = 0.7, storey = 3.6): { top: number; storeys: { half: number; y0: number; y1: number }[] } {
  let h = y;
  B.add(BOX, m.trim, x, y + 0.4, z, 0, yaw, 0, base + 2, 0.8, base + 2);
  h += 0.8;
  const storeys: { half: number; y0: number; y1: number }[] = [];
  let top = h;
  for (let i = 0; i < tiers; i++) {
    const s = base * (1 - i * 0.12);
    B.add(BOX, m.body, x, h + storey / 2, z, 0, yaw, 0, s, storey, s);
    // Corner posts in lacquer.
    for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = Math.cos(yaw), sn = Math.sin(yaw), lx = px * s / 2, lz = pz * s / 2;
      B.add(BOX, m.trim, x + lx * c + lz * sn, h + storey / 2, z - lx * sn + lz * c, 0, yaw, 0, 0.35, storey, 0.35);
    }
    storeys.push({ half: s / 2, y0: h, y1: h + storey });
    h += storey;
    top = h;
    B.add(eaveRoof(s, s, storey * 0.42, s * 0.32 + 0.8, lift), m.roof, x, h - 0.3, z, 0, yaw, 0);
    h += storey * 0.18;
  }
  // Sōrin spire: a stack of bronze rings and a jewel on the top roof.
  const sp = top + storey * 0.4;
  B.add(CYL, m.finial, x, sp + 3, z, 0, 0, 0, 0.35, 6, 0.35);
  for (let i = 0; i < 9; i++) B.add(new THREE.TorusGeometry(0.55, 0.1, 5, 12), m.finial, x, sp + 1 + i * 0.5, z, Math.PI / 2, 0, 0);
  B.add(new THREE.SphereGeometry(0.45, 10, 8), m.finial, x, sp + 6.3, z);
  return { top, storeys };
}

/**
 * A torii gate facing ±Z (yaw rotates it): two posts, the tie beam (nuki)
 * and the upswept black-capped top beam (kasagi) in vermilion lacquer.
 */
export function torii(B: GeoBatch, lacquer: THREE.Material, black: THREE.Material, x: number, y: number, z: number, yaw: number, span = 4, height = 5, modelled = false): void {
  // The red lacquered gate as a model (public/models/torii.glb), as wide as the built one's top beam.
  if (modelled) {
    B.addProp(placeProp('torii', x, y, z, yaw, span + 2.6, height + 0.55));
    return;
  }
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (lx: number): [number, number] => [x + lx * c, z - lx * s];
  for (const side of [-1, 1]) {
    const [px, pz] = at(side * span / 2);
    B.add(new THREE.CylinderGeometry(0.22, 0.28, height, 10), lacquer, px, y + height / 2, pz);
    B.add(CYL, black, px, y + 0.25, pz, 0, 0, 0, 0.62, 0.5, 0.62);
  }
  B.add(BOX, lacquer, x, y + height * 0.78, z, 0, yaw, 0, span + 1, 0.3, 0.3);
  B.add(BOX, lacquer, x, y + height + 0.05, z, 0, yaw, 0, span + 2, 0.32, 0.42);
  B.add(BOX, black, x, y + height + 0.32, z, 0, yaw, 0, span + 2.6, 0.24, 0.5);
  for (const side of [-1, 1]) {
    const [ex, ez] = at(side * (span / 2 + 1.25));
    B.add(BOX, black, ex, y + height + 0.42, ez, 0, yaw, side * -0.25, 0.5, 0.22, 0.5);
  }
  B.add(BOX, black, x, y + height * 0.9, z, 0, yaw, 0, 0.5, height * 0.2, 0.18);
}

/** A stone lantern (tōrō): base, pillar, glowing firebox, pyramid cap and jewel. */
export function stoneLantern(B: GeoBatch, stone: THREE.Material, glow: THREE.Material, x: number, y: number, z: number, scale = 1): void {
  const k = scale;
  B.add(new THREE.CylinderGeometry(0.45 * k, 0.55 * k, 0.3 * k, 6), stone, x, y + 0.15 * k, z);
  B.add(new THREE.CylinderGeometry(0.16 * k, 0.2 * k, 1.1 * k, 8), stone, x, y + 0.85 * k, z);
  B.add(new THREE.CylinderGeometry(0.42 * k, 0.32 * k, 0.18 * k, 6), stone, x, y + 1.45 * k, z);
  B.add(BOX, stone, x, y + 1.78 * k, z, 0, 0, 0, 0.5 * k, 0.5 * k, 0.5 * k);
  B.add(BOX, glow, x, y + 1.78 * k, z, 0, 0, 0, 0.52 * k, 0.3 * k, 0.3 * k);
  B.add(new THREE.ConeGeometry(0.62 * k, 0.45 * k, 4), stone, x, y + 2.25 * k, z, 0, Math.PI / 4, 0);
  B.add(new THREE.SphereGeometry(0.12 * k, 8, 6), stone, x, y + 2.55 * k, z);
}

/**
 * An open pavilion: `cols` × `rows` lacquered columns on a stone plinth under
 * one or two eave roofs (Korean jeongja, bell pavilions, temple gates).
 */
export function pavilion(B: GeoBatch, m: { plinth: THREE.Material; post: THREE.Material; roof: THREE.Material; trim: THREE.Material }, x: number, y: number, z: number, yaw: number, w: number, d: number, postH: number, opts: { tiers?: number; lift?: number; plinth?: number } = {}): number {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pl = opts.plinth ?? 0.8;
  B.add(BOX, m.plinth, x, y + pl / 2, z, 0, yaw, 0, w + 1.6, pl, d + 1.6);
  const cols = Math.max(2, Math.round(w / 3) + 1), rows = Math.max(2, Math.round(d / 3) + 1);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (i > 0 && i < cols - 1 && j > 0 && j < rows - 1) continue;
    const lx = -w / 2 + (i / (cols - 1)) * w, lz = -d / 2 + (j / (rows - 1)) * d;
    B.add(new THREE.CylinderGeometry(0.2, 0.24, postH, 10), m.post, x + lx * c + lz * s, y + pl + postH / 2, z - lx * s + lz * c);
  }
  // Painted bracket band (dancheong) under the eaves.
  B.add(BOX, m.trim, x, y + pl + postH - 0.2, z, 0, yaw, 0, w + 0.5, 0.45, d + 0.5);
  let top = y + pl + postH;
  const tiers = opts.tiers ?? 1;
  const lift = opts.lift ?? 0.8;
  for (let t = 0; t < tiers; t++) {
    const k = 1 - t * 0.35;
    B.add(eaveRoof(w * k, d * k, Math.min(w, d) * 0.32 * k + 0.6, 1.2 + w * 0.08, lift), m.roof, x, top, z, 0, yaw, 0);
    top += Math.min(w, d) * 0.32 * k + 0.6;
    if (t < tiers - 1) {
      B.add(BOX, m.post, x, top + 0.6, z, 0, yaw, 0, w * (1 - (t + 1) * 0.35), 1.6, d * (1 - (t + 1) * 0.35));
      top += 1.2;
    }
  }
  return top;
}

/** A bronze temple bell hung in its frame (struck at the hour). */
export function bell(B: GeoBatch, bronze: THREE.Material, wood: THREE.Material, x: number, y: number, z: number, scale = 1): void {
  B.add(new THREE.CylinderGeometry(0.75 * scale, 0.95 * scale, 1.9 * scale, 16), bronze, x, y - 1.1 * scale, z);
  B.add(new THREE.SphereGeometry(0.75 * scale, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), bronze, x, y - 0.15 * scale, z);
  B.add(BOX, wood, x, y + 0.2 * scale, z, 0, 0, 0, 0.2, 0.5, 0.2);
}
