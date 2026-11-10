import * as THREE from 'three';
import { terrainHeight, FRANCE, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const F = FRANCE;

interface FMats {
  granite: THREE.MeshToonMaterial; abbey: THREE.MeshToonMaterial; slate: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  white: THREE.MeshToonMaterial; lavender: THREE.MeshToonMaterial; lavenderDark: THREE.MeshToonMaterial; soil: THREE.MeshToonMaterial;
  menhir: THREE.MeshToonMaterial; door: THREE.MeshToonMaterial; bark: THREE.MeshToonMaterial; bone: THREE.MeshToonMaterial;
  snow: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): FMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    granite: t(0x8a8478, 0.3), abbey: t(0xc8bca4, 0.25), slate: t(0x4a525c, 0.15), gold: t(0xd8b03a, 0.05),
    white: t(0xf2ece0, 0.15), lavender: t(0x8a6ac8, 0.06), lavenderDark: t(0x6a4aa8, 0.06), soil: t(0xa8865a, 0.2),
    menhir: t(0x8a8a82, 0.3), door: t(0x2a2018, 0.05), bark: t(0x4a3a2a, 0.12), bone: t(0xe8e0d0, 0.1),
    snow: t(0xf4f6f8, 0.15),
  };
}

/**
 * France (Act XIX): Mont-Saint-Michel's walls, houses and abbey climbing its
 * island to the archangel on the spire, Chambord's white château with its
 * forest of chimneys, the purple rows of lavender on the plateau, the long
 * lines of Carnac's standing stones, the Beast's clearing in the Gévaudan
 * pines, and the snow of Mont Blanc on the eastern horizon.
 */
export function buildFrance(k: ZoneKit): void {
  const m = mats(k);
  buildMount(k, m);
  buildChambord(k, m);
  buildLavender(k, m);
  buildCarnac(k, m);
  buildClearing(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- Mont-Saint-Michel: ramparts round the foot, houses up the slope, the abbey and its spire on top ------
function buildMount(k: ZoneKit, m: FMats): void {
  const B = k.batch;
  const [mx, mz] = F.mont;
  const r = rng(2101);
  // Ramparts and round towers round the shore of the island.
  const wr = F.montR * 0.85;
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU, a1 = ((i + 1) / 14) * TAU;
    if (i === 10) continue; // the gate, facing the shore
    const x0 = mx + Math.cos(a0) * wr, z0 = mz + Math.sin(a0) * wr, x1 = mx + Math.cos(a1) * wr, z1 = mz + Math.sin(a1) * wr;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = ground(cx, cz) - 0.5;
    block(k, m.granite, cx, y, cz, Math.hypot(x1 - x0, z1 - z0) + 0.4, 4.5, 1.2, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2);
    if (i % 3 === 0) {
      B.add(CYL, m.granite, x0, ground(x0, z0) + 2.5, z0, 0, 0, 0, 3, 6, 3);
      B.add(new THREE.ConeGeometry(1.8, 2, 10), m.slate, x0, ground(x0, z0) + 6.5, z0);
    }
  }
  // Houses stacked up the slope.
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, d = 6 + r() * (F.montR * 0.55);
    const x = mx + Math.cos(a) * d, z = mz + Math.sin(a) * d, y = ground(x, z) - 0.3;
    const w = 2.6 + r() * 1.2, h = 3 + r() * 2;
    B.add(BOX, r() < 0.5 ? m.abbey : m.white, x, y + h / 2, z, 0, a, 0, w, h, w * 0.8);
    B.add(new THREE.ConeGeometry(w * 0.75, 1.8, 4), m.slate, x, y + h + 0.9, z, 0, a + Math.PI / 4, 0);
  }
  // The abbey on the summit: a tall church under a slate roof, and the spire with the gilded archangel.
  const top = ground(mx, mz);
  block(k, m.abbey, mx, top - 1, mz - 1, 6, 9, 11);
  B.add(new THREE.ConeGeometry(4.8, 4, 4), m.slate, mx, top + 10, mz - 1, 0, Math.PI / 4, 0);
  block(k, m.abbey, mx, top - 1, mz + 4, 4, 13, 4);
  B.add(new THREE.ConeGeometry(1.8, 12, 8), m.slate, mx, top + 18, mz + 4);
  B.add(BOX, m.gold, mx, top + 24.8, mz + 4, 0, 0, 0, 0.5, 1.6, 0.5);
  B.add(BOX, m.gold, mx, top + 25.2, mz + 4, 0, 0, 0.6, 1.4, 0.2, 0.3);
  k.avoid.push([mx, mz, F.montR + 2]);
}

// --- Chambord: a white keep with round corner towers, conical slate roofs and a skyline of chimneys -------
function buildChambord(k: ZoneKit, m: FMats): void {
  const B = k.batch;
  const [cx, cz] = F.chambord;
  const y = F.chambordTop;
  // The main body and its wings.
  block(k, m.white, cx, y, cz, 30, 9, 14);
  block(k, m.white, cx, y, cz + 2, 14, 13, 14);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = cx + sx * 15, tz = cz + sz * 7;
    B.add(CYL, m.white, tx, y + 5.5, tz, 0, 0, 0, 7, 11, 7);
    B.add(new THREE.ConeGeometry(4, 4, 14), m.slate, tx, y + 13, tz);
    k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 3.5, y0: y - 2, y1: y + 11 });
  }
  B.add(new THREE.ConeGeometry(8.5, 5, 4), m.slate, cx, y + 15.5, cz + 2, 0, Math.PI / 4, 0);
  // The lantern over the double staircase, and a crowd of chimneys and turrets on the roof.
  B.add(CYL, m.white, cx, y + 20, cz + 2, 0, 0, 0, 3, 5, 3);
  B.add(new THREE.ConeGeometry(2, 3.5, 10), m.slate, cx, y + 24.2, cz + 2);
  B.add(new THREE.SphereGeometry(0.5, 8, 6), m.gold, cx, y + 26.3, cz + 2);
  const r = rng(2102);
  for (let i = 0; i < 18; i++) {
    const x = cx - 13 + r() * 26, z = cz - 5 + r() * 10;
    if (Math.abs(x - cx) < 7 && Math.abs(z - cz - 2) < 7) continue;
    B.add(BOX, m.white, x, y + 9 + 1.6, z, 0, 0, 0, 0.8, 3.2, 0.8);
    B.add(BOX, m.slate, x, y + 12.4, z, 0, 0, 0, 1.0, 0.4, 1.0);
  }
  for (let i = 0; i < 7; i++) B.add(BOX, m.door, cx - 12 + i * 4, y + 4, cz - 7.05, 0, 0, 0, 1.2, 2.6, 0.1);
  k.avoid.push([cx, cz, 30]);
}

// --- Provence: long purple rows of lavender across the plateau --------------------------------------------
function buildLavender(k: ZoneKit, m: FMats): void {
  const B = k.batch;
  const [lx, lz] = F.lavender;
  const R = F.lavenderR - 4;
  for (let row = -R; row <= R; row += 3) {
    const half = Math.sqrt(Math.max(0, R * R - row * row));
    if (half < 4) continue;
    const z = lz + row;
    B.add(BOX, (row / 3) % 2 === 0 ? m.lavender : m.lavenderDark, lx, F.lavenderH + 0.45, z, 0, 0, 0, half * 2, 0.9, 1.3);
    B.add(BOX, m.soil, lx, F.lavenderH + 0.03, z + 1.5, 0, 0, 0, half * 2, 0.06, 1.7);
  }
  // A stone hut for the distillery at the plateau's edge.
  const hx = lx + R + 8, hz = lz - 10, hy = ground(hx, hz);
  block(k, m.abbey, hx, hy, hz, 6, 3.2, 5);
  B.add(new THREE.ConeGeometry(4.6, 1.6, 4), m.slate, hx, hy + 4, hz, 0, Math.PI / 4, 0);
  k.avoid.push([lx, lz, F.lavenderR + 4]);
}

// --- Carnac: standing stones in long straight rows, tallest at the west end ------------------------------
function buildCarnac(k: ZoneKit, m: FMats): void {
  const B = k.batch;
  const [cx, cz] = F.carnac;
  const r = rng(2103);
  for (let row = 0; row < 7; row++) {
    for (let i = 0; i < 12; i++) {
      const x = cx - 30 + i * 5.2 + (r() - 0.5) * 0.8, z = cz - 15 + row * 5 + (r() - 0.5) * 0.8;
      const h = 1.2 + (12 - i) * 0.18 + r() * 0.6, y = ground(x, z);
      B.add(roughen(new THREE.BoxGeometry(0.9, h, 0.7), 0.12, 2100 + row * 12 + i), m.menhir, x, y + h / 2 - 0.1, z, 0, r() * 0.4, (r() - 0.5) * 0.1);
      k.colliders.add({ kind: 'cyl', x, z, r: 0.5, y0: y - 1, y1: y + h });
    }
  }
  k.avoid.push([cx, cz, 36]);
}

// --- The Gévaudan: the Beast's clearing among the pines, gnawed bones and a ring of dark boulders ---------
function buildClearing(k: ZoneKit, m: FMats): void {
  const B = k.batch;
  const [fx, fz] = F.field;
  const r = rng(2104);
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, d = 30 + r() * 10;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z), s = 1 + r() * 2;
    B.add(new THREE.DodecahedronGeometry(s, 0), m.granite, x, y + s * 0.4, z, r(), r(), r());
    k.colliders.add({ kind: 'cyl', x, z, r: s * 0.8, y0: y - 1, y1: y + s });
  }
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = 8 + r() * 24;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z);
    B.add(CYL, m.bone, x, y + 0.1, z, Math.PI / 2, r() * TAU, 0, 0.14, 0.7 + r() * 0.8, 0.14);
  }
  // A fallen pine across the clearing's edge, and the hollow under its roots where the Beast sleeps.
  const lx = fx + 26, lz = fz + 18, ly = ground(lx, lz);
  B.add(CYL, m.bark, lx, ly + 0.7, lz, Math.PI / 2, 0.6, 0, 1.4, 16, 1.4);
  B.add(new THREE.CylinderGeometry(2.4, 2.4, 1, 14, 1, false, 0, Math.PI), m.door, lx + 6, ly + 0.2, lz + 4, Math.PI / 2, 0.6, 0, 1, 1.4, 1);
  k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 0.7, hz: 8, yaw: 0.6, y0: ly - 1, y1: ly + 1.4 });
}

function buildHorizon(k: ZoneKit): void {
  // Green hills west and south, the dark Gévaudan to the north, and the Alps with Mont Blanc's snow far to the east.
  const ranges: [number, number, number, number, number, number][] = [
    [0, 660, 50, 760, 2191, 0x3a4a2a], [-640, 60, 28, 640, 2192, 0x5a7a3a], [0, -660, 26, 700, 2193, 0x6a8a3a], [660, 80, 80, 700, 2194, 0x7a7a80],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  const bx = 700 * HORIZON_SCALE, bz = 60 * HORIZON_SCALE;
  k.farBatch.add(new THREE.ConeGeometry(150, 140, 14), k.mats.far(0x8a8a90, 0.55), bx, terrainHeight(bx, bz) + 66, bz);
  k.farBatch.add(new THREE.ConeGeometry(70, 60, 14), k.mats.far(0xf4f4f6, 0.4), bx, terrainHeight(bx, bz) + 106, bz);
}
