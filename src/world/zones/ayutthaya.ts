import * as THREE from 'three';
import { terrainHeight, AYUTTHAYA, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const A = AYUTTHAYA;

interface AMats {
  laterite: THREE.MeshToonMaterial; brick: THREE.MeshToonMaterial; stucco: THREE.MeshToonMaterial; stone: THREE.MeshToonMaterial;
  bark: THREE.MeshToonMaterial; leaf: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial; teak: THREE.MeshToonMaterial;
  sail: THREE.MeshToonMaterial; thatch: THREE.MeshToonMaterial; fruit: THREE.MeshToonMaterial; fruit2: THREE.MeshToonMaterial;
  sand: THREE.MeshToonMaterial; pearl: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): AMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    laterite: t(0x9a5a3a, 0.3), brick: t(0xa8553a, 0.28), stucco: t(0xd8d0c0, 0.2), stone: t(0x8a8478, 0.3),
    bark: t(0x6a5a44, 0.2), leaf: t(0x3a6a2a, 0.15), wood: t(0x7a5a3a, 0.15), teak: t(0x4a3222, 0.12),
    sail: t(0xa8452e, 0.1), thatch: t(0xb8a070, 0.18), fruit: t(0xe8a02a, 0.06), fruit2: t(0x8ab83a, 0.06),
    sand: t(0xe8dcc0, 0.2), pearl: t(0xb8f0d8, 0.04),
  };
}

/**
 * Ayutthaya and Hạ Long Bay (Act XXI): the three bell chedis of Wat Phra Si Sanphet on their platform among broken
 * brick walls and Buddha bases; the stone Buddha's head held in the roots of a banyan; the boats of the floating
 * market on their canal; the plank railings of the bridge into the city; junks with ribbon sails and the floating
 * houses of the fishermen in the bay; the beached boats and the pale glow of the dragon's pearl in the hidden
 * cove; and the far stone islands of the bay on the eastern horizon, with blue hills to the west.
 */
export function buildAyutthaya(k: ZoneKit): void {
  const m = mats(k);
  buildSanphet(k, m);
  buildBanyan(k, m);
  buildMarket(k, m);
  buildBridges(k, m);
  buildBay(k, m);
  buildCove(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

/** An Ayutthaya bell chedi, base at y = 0: square stepped plinth, a tall bell, a box throne, and a ringed spire. */
function chediParts(r: number): THREE.BufferGeometry[] {
  const plinth = lathe([[r * 1.5, 0], [r * 1.5, r * 0.3], [r * 1.32, r * 0.3], [r * 1.32, r * 0.6], [r * 1.15, r * 0.6], [r * 1.15, r * 0.9]], 4);
  plinth.rotateY(Math.PI / 4);
  const bell: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    bell.push([r * (1.05 - 0.35 * t * t) * Math.sin(0.5 + t * 1.05) / Math.sin(1.55), r * (0.9 + t * 1.6)]);
  }
  bell.push([r * 0.36, r * 2.5]);
  const throne = new THREE.BoxGeometry(r * 0.62, r * 0.36, r * 0.62);
  throne.translate(0, r * 2.68, 0);
  const rings: [number, number][] = [[r * 0.24, r * 2.86]];
  for (let i = 0; i < 9; i++) rings.push([r * (0.22 - i * 0.02), r * (2.95 + i * 0.22)], [r * (0.17 - i * 0.017), r * (3.06 + i * 0.22)]);
  rings.push([r * 0.02, r * 5.2]);
  return [plinth, lathe(bell, 24), throne, lathe(rings, 12)];
}

// --- Wat Phra Si Sanphet: three chedis in a row on a laterite platform, broken walls and Buddha bases round them -------
function buildSanphet(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [cx, cz] = A.sanphet;
  const y = A.sanphetH;
  block(k, m.laterite, cx, y - 0.6, cz, 62, 1.4, 22);
  const parts = chediParts(5.4);
  for (const dx of [-20, 0, 20]) {
    parts.forEach((g, i) => B.add(g, i === 0 ? m.brick : m.stucco, cx + dx, y + 0.8, cz));
    k.colliders.add({ kind: 'cyl', x: cx + dx, z: cz, r: 7.4, y0: y - 1, y1: y + 0.8 + 5.4 * 0.9 });
    k.colliders.add({ kind: 'cyl', x: cx + dx, z: cz, r: 5.2, y0: y + 4, y1: y + 0.8 + 5.4 * 2.5 });
  }
  // The broken brick walls of the viharn behind them, and rows of headless Buddha bases in front.
  const r = rng(2301);
  for (let i = 0; i < 9; i++) {
    const wx = cx - 32 + i * 8, h = 1.4 + r() * 3.2;
    block(k, m.brick, wx, y - 0.2, cz + 15, 6.6, h, 1.2);
  }
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) block(k, m.brick, cx + sd * 34, y - 0.2, cz - 8 + i * 8, 1.2, 1.6 + r() * 2.6, 6.4);
  for (let i = 0; i < 7; i++) {
    const bx = cx - 24 + i * 8;
    block(k, m.laterite, bx, y - 0.1, cz - 14, 2.4, 1.1, 2);
    B.add(new THREE.SphereGeometry(0.7, 10, 8), m.stone, bx, y + 1.5, cz - 14, 0, 0, 0, 1, 0.8, 0.9);
  }
}

// --- The Buddha's head in the banyan roots ----------------------------------------------------------------------
function buildBanyan(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [bx, bz] = A.buddha;
  const y = ground(bx, bz);
  // The trunk behind, a crown of leaves, aerial roots dropping all round.
  B.add(new THREE.CylinderGeometry(1.6, 2.6, 9, 10), m.bark, bx, y + 4.5, bz + 2.2);
  k.colliders.add({ kind: 'cyl', x: bx, z: bz + 2.2, r: 2.4, y0: y - 1, y1: y + 9 });
  const r = rng(2302);
  for (let i = 0; i < 6; i++) B.add(new THREE.SphereGeometry(4.5 + r() * 2.5, 10, 8), m.leaf, bx + (r() - 0.5) * 12, y + 10 + r() * 3, bz + 2 + (r() - 0.5) * 12);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, d = 3 + r() * 5;
    B.add(CYL, m.bark, bx + Math.cos(a) * d, y + 4.5, bz + 2.2 + Math.sin(a) * d, 0, 0, 0, 0.25, 9, 0.25);
  }
  // The head, at the height of a kneeling man, held by the roots that wrap round it.
  const hy = y + 1.1;
  B.add(new THREE.SphereGeometry(0.62, 16, 12), m.stone, bx, hy, bz, 0, 0, 0, 1, 1.18, 0.95);
  B.add(new THREE.SphereGeometry(0.3, 10, 8), m.stone, bx, hy + 0.78, bz - 0.04);
  B.add(new THREE.ConeGeometry(0.14, 0.4, 8), m.stone, bx, hy + 1.1, bz - 0.04);
  for (const sd of [-1, 1]) B.add(BOX, m.stone, bx + sd * 0.62, hy - 0.05, bz, 0, 0, 0, 0.1, 0.45, 0.16);
  for (let i = 0; i < 7; i++) {
    const a = -0.4 + (i / 6) * (Math.PI + 0.8);
    B.add(new THREE.TorusGeometry(0.78, 0.12, 6, 12, 1.4), m.bark, bx, hy - 0.2 + i * 0.06, bz + 0.1, 0.2, a, 0.4 + (i % 3) * 0.3);
  }
}

// --- The floating market: boats heaped with fruit along the canal at Damnoen Saduak --------------------------------
function buildMarket(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [[ax, az], [bx, bz]] = A.canal;
  const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
  const yaw = Math.atan2(dx, dz);
  const r = rng(2303);
  for (let i = 0; i < 12; i++) {
    const s = len * (0.32 + i * 0.03) + (r() - 0.5) * 2;
    const side = (i % 2 ? 1 : -1) * 1.8;
    const x = ax + dx * s + dz * side, z = az + dz * s - dx * side;
    const y = A.waterLevel + 0.15;
    B.add(BOX, m.teak, x, y, z, 0, yaw + (r() - 0.5) * 0.2, 0, 1.2, 0.5, 4.6);
    B.add(BOX, m.teak, x + dx * 2.4, y + 0.2, z + dz * 2.4, 0.4, yaw, 0, 0.5, 0.3, 0.8);
    for (let j = 0; j < 5; j++) B.add(new THREE.SphereGeometry(0.22, 6, 5), j % 2 ? m.fruit : m.fruit2, x + (r() - 0.5) * 0.8, y + 0.4, z + (r() - 0.5) * 3);
    // The vendor's conical hat over the stern.
    B.add(new THREE.ConeGeometry(0.42, 0.24, 10), m.thatch, x - dx * 1.4, y + 1.0, z - dz * 1.4);
  }
}

// --- The plank bridge into the city: railings along both edges of the dry crossing ---------------------------------
function buildBridges(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  for (const [[ax, az], [bx, bz]] of A.bridges) {
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
    const yaw = Math.atan2(dx, dz);
    for (const side of [-1, 1]) {
      for (let s = 0; s <= len; s += 4) {
        const x = ax + dx * s + dz * side * (A.bridgeHalf - 0.3), z = az + dz * s - dx * side * (A.bridgeHalf - 0.3);
        B.add(CYL, m.teak, x, ground(x, z) + 0.6, z, 0, 0, 0, 0.18, 1.2, 0.18);
      }
      const mx = (ax + bx) / 2 + dz * side * (A.bridgeHalf - 0.3), mz = (az + bz) / 2 - dx * side * (A.bridgeHalf - 0.3);
      B.add(BOX, m.teak, mx, ground(mx, mz) + 1.1, mz, 0, yaw, 0, 0.12, 0.12, len);
    }
  }
}

/** A junk with three battened ribbon sails, at the waterline. */
function junk(k: ZoneKit, m: AMats, x: number, z: number, yaw: number, scale = 1): void {
  const B = k.batch;
  const y = A.waterLevel;
  const s = scale;
  B.add(BOX, m.teak, x, y + 0.5 * s, z, 0, yaw, 0, 3.2 * s, 1.4 * s, 12 * s);
  const f = (lx: number, lz: number): [number, number] => [x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz];
  const [sx, sz] = f(0, -5.2 * s);
  B.add(BOX, m.teak, sx, y + 1.6 * s, sz, 0, yaw, 0, 3 * s, 1.2 * s, 2.4 * s);
  for (const [lz, h] of [[3.6, 7], [0, 9], [-3.4, 6]] as const) {
    const [mx, mz] = f(0, lz * s);
    B.add(CYL, m.wood, mx, y + (1.2 + h / 2) * s, mz, 0, 0, 0, 0.2 * s, h * s, 0.2 * s);
    B.add(BOX, m.sail, mx, y + (1.6 + h * 0.55) * s, mz - 0.1, 0, yaw + Math.PI / 2, 0, 0.08 * s, h * 0.8 * s, h * 0.5 * s);
    for (let i = 0; i < 5; i++) B.add(BOX, m.wood, mx, y + (1.6 + h * 0.2 + i * h * 0.16) * s, mz - 0.12, 0, yaw + Math.PI / 2, 0, 0.1 * s, 0.08 * s, h * 0.52 * s);
  }
  k.colliders.add({ kind: 'box', x, z, hx: 1.6 * s, hz: 6 * s, yaw, y0: y - 1, y1: y + 1.2 * s });
}

// --- The bay: junks at anchor among the stone islands, and the floating houses of Cửa Vạn on their rafts -----------
function buildBay(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  junk(k, m, 250, -110, 0.6, 1.1);
  junk(k, m, 345, -10, -0.4);
  junk(k, m, 230, 170, 1.9, 0.9);
  junk(k, m, 360, 190, 2.6);
  const r = rng(2304);
  for (let i = 0; i < 6; i++) {
    const x = 196 + (i % 3) * 9, z = -96 + Math.floor(i / 3) * 12 + (r() - 0.5) * 2;
    const y = A.waterLevel + 0.2;
    B.add(BOX, m.wood, x, y, z, 0, 0, 0, 6.4, 0.5, 7.4);
    k.colliders.add({ kind: 'box', x, z, hx: 3.2, hz: 3.7, yaw: 0, y0: y - 1, y1: y + 0.25 });
    block(k, m.wood, x, y + 0.25, z + 0.6, 4.2, 2.4, 4.4);
    B.add(new THREE.ConeGeometry(3.6, 1.6, 4), m.thatch, x, y + 3.45, z + 0.6, 0, Math.PI / 4, 0);
    for (let j = 0; j < 4; j++) B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 8), m.stucco, x - 2.5 + j * 1.6, y + 0.4, z - 3.1);
  }
}

// --- The hidden cove: beached boats, driftwood, and the pearl's glow where the serpent lies -------------------------
function buildCove(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [fx, fz] = A.field;
  const y = A.fieldH;
  const r = rng(2305);
  for (let i = 0; i < 4; i++) {
    const a = 0.3 + i * 1.5, d = 26 + r() * 4;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
    B.add(BOX, m.teak, x, y + 0.3, z, 0.2, a + 1.2, 0.35, 1.3, 0.6, 5);
  }
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2, d = 18 + r() * 12;
    B.add(CYL, m.bark, fx + Math.cos(a) * d, y + 0.2, fz + Math.sin(a) * d, Math.PI / 2, r() * 3, 0, 0.3, 3 + r() * 3, 0.3);
  }
  // The dragon's pearl, half sunk in the sand where the serpent coils.
  B.add(new THREE.SphereGeometry(1.1, 16, 12), m.pearl, fx, y + 0.5, fz + 6);
  for (let i = 0; i < 5; i++) block(k, m.stone, fx - 16 + i * 8, y - 0.4, fz + 40 + (r() - 0.5) * 3, 3 + r() * 2, 1.6 + r() * 1.8, 3 + r() * 2, r() * 3);
}

function buildHorizon(k: ZoneKit): void {
  // Blue hills to the west and north over the rice plain; and the stone islands of the bay, rank on rank, to the east.
  const ranges: [number, number, number, number, number, number][] = [
    [-660, 40, 44, 640, 2391, 0x5a7a6a], [-200, 660, 36, 700, 2392, 0x6a8a6a], [-200, -660, 30, 700, 2393, 0x6a7a6a],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  const r = rng(2394);
  for (let i = 0; i < 26; i++) {
    const a = -1.2 + (i / 25) * 2.4, d = (620 + r() * 220) * HORIZON_SCALE;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 60 + r() * 90, rad = 24 + r() * 26;
    k.farBatch.add(new THREE.CylinderGeometry(rad * 0.7, rad, h, 9), k.mats.far(i % 2 ? 0x5a7a62 : 0x6a8a72, 0.5), x, A.waterLevel + h / 2, z, 0, r() * 3, 0);
    k.farBatch.add(new THREE.SphereGeometry(rad * 0.72, 9, 6), k.mats.far(0x4a6a42, 0.5), x, A.waterLevel + h, z, 0, 0, 0, 1, 0.45, 1);
  }
}
