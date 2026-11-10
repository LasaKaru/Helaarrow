import * as THREE from 'three';
import { terrainHeight, MEXICO, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const M = MEXICO;

interface MMats {
  stone: THREE.MeshToonMaterial; stoneDark: THREE.MeshToonMaterial; stucco: THREE.MeshToonMaterial; red: THREE.MeshToonMaterial;
  turquoise: THREE.MeshToonMaterial; garden: THREE.MeshToonMaterial; mud: THREE.MeshToonMaterial; flowers: THREE.MeshToonMaterial;
  reed: THREE.MeshToonMaterial; snow: THREE.MeshToonMaterial; smoke: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): MMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    stone: t(0x8a7a6a, 0.3), stoneDark: t(0x5a4e44, 0.3), stucco: t(0xeae0cc, 0.15), red: t(0xa8452e, 0.12),
    turquoise: t(0x2aa8a0, 0.08), garden: t(0x5a8a2a, 0.15), mud: t(0x6a5a40, 0.2), flowers: t(0xe8a02a, 0.06),
    reed: t(0x8a9a4a, 0.15), snow: t(0xf4f6f8, 0.15), smoke: t(0xb8b4ac, 0.3),
  };
}

/**
 * The Valley of Mexico (Act XX): the stone faces and stairs of the Pyramids of
 * the Sun and the Moon over the terrain's terraces, the platforms along the
 * Avenue of the Dead, the Great Ball Court with its sloping walls and stone
 * rings, the chinampas of Xochimilco in the lake shallows, the low walls of
 * the causeways, and Popocatépetl smoking beside Iztaccíhuatl on the horizon.
 */
export function buildMexico(k: ZoneKit): void {
  const m = mats(k);
  buildPyramid(k, m, M.sun, M.sunHalf, M.sunH, 0);
  buildPyramid(k, m, M.moon, M.moonHalf, M.moonH, 1);
  buildAvenue(k, m);
  buildCourt(k, m);
  buildChinampas(k, m);
  buildCauseways(k, m);
  buildHorizon(k, m);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The pyramids: stone faces over each of the terrain's terraces, a stair up the front, a shrine on top ---
function buildPyramid(k: ZoneKit, m: MMats, c: readonly [number, number], half: number, height: number, which: number): void {
  const B = k.batch;
  const [cx, cz] = c;
  const base = M.teoBase;
  // Walk in from the foot along the x axis to find where each terrace reaches its full height.
  const tiers = Math.round(height / 4);
  for (let tier = 1; tier <= tiers; tier++) {
    const top = base + tier * 4;
    let w = half;
    for (let d = half; d >= 0; d -= 0.5) {
      if (ground(cx + d, cz) >= top - 0.05) { w = d; break; }
    }
    B.add(BOX, tier % 2 ? m.stone : m.stoneDark, cx, top - 2.02, cz, 0, 0, 0, w * 2, 4, w * 2);
  }
  // The stair up the face that looks onto the avenue, and the little shrine on the summit.
  const face = which === 0 ? -1 : 1;
  const sx = which === 0 ? cx + face * half * 0.62 : cx, sz = which === 0 ? cz : cz - half * 0.62;
  const yaw = which === 0 ? Math.PI / 2 : 0;
  const len = Math.hypot(half * 0.75, height);
  B.add(BOX, m.stoneDark, sx, base + height / 2, sz, which === 0 ? 0 : Math.atan2(height, half * 0.75), yaw, which === 0 ? -Math.atan2(height, half * 0.75) * face : 0, 4, 0.6, len);
  const ty = ground(cx, cz);
  block(k, m.stucco, cx, ty, cz, 5, 3.5, 5);
  B.add(BOX, which === 0 ? m.red : m.turquoise, cx, ty + 3.8, cz, 0, 0, 0, 5.6, 0.6, 5.6);
}

// --- The Avenue of the Dead: low stepped platforms down both sides --------------------------------------------
function buildAvenue(k: ZoneKit, m: MMats): void {
  for (let z = M.avenueZ0 + 6; z < M.avenueZ1 - 20; z += 18) {
    for (const side of [-1, 1]) {
      const x = M.avenueX + side * 15;
      if (Math.hypot(x - M.sun[0], z - M.sun[1]) < M.sunHalf * 1.5) continue;
      const y = ground(x, z);
      block(k, m.stone, x, y - 0.5, z, 6, 2.4, 9);
      block(k, m.stoneDark, x, y + 1.9, z, 4, 1.2, 6);
    }
  }
}

// --- The Great Ball Court: two long sloping walls, each with a stone ring high up, and end zones -------------
function buildCourt(k: ZoneKit, m: MMats): void {
  const B = k.batch;
  const [fx, fz] = M.field;
  const y = 7;
  for (const side of [-1, 1]) {
    const x = fx + side * 31;
    // The sloping bench and the vertical wall above it.
    B.add(BOX, m.stucco, x - side * 2, y + 1, fz, 0, 0, side * 0.7, 6, 2, 46);
    block(k, m.stucco, x, y, fz, 2.4, 6, 46);
    B.add(BOX, m.red, x - side * 1.25, y + 5.6, fz, 0, 0, 0, 0.1, 0.8, 46);
    // The stone ring, set in the wall at the middle.
    B.add(new THREE.TorusGeometry(1.2, 0.3, 8, 18), m.stone, x - side * 1.3, y + 4.4, fz, 0, Math.PI / 2, 0);
  }
  for (const end of [-1, 1]) block(k, m.stucco, fx, y, fz + end * 26, 30, 3, 2.4);
}

// --- The chinampas: long garden plots in the lake shallows off Xochimilco, with reeds and flowers -----------
function buildChinampas(k: ZoneKit, m: MMats): void {
  const B = k.batch;
  const r = rng(2201);
  const cx = 260, cz = -250, R = 84 + M.lakeIn + 18;
  for (let i = 0; i < 9; i++) {
    const a = 2.55 + i * 0.07;
    const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
    const yaw = -a;
    B.add(BOX, m.mud, x, M.waterLevel + 0.15, z, 0, yaw, 0, 3.2, 0.5, 14);
    B.add(BOX, i % 3 === 0 ? m.flowers : m.garden, x, M.waterLevel + 0.55, z, 0, yaw, 0, 2.6, 0.3, 13);
    for (let j = 0; j < 4; j++) B.add(BOX, m.reed, x + (r() - 0.5) * 3, M.waterLevel + 0.9, z + (r() - 0.5) * 12, 0, r(), 0, 0.15, 1.6, 0.15);
  }
}

// --- The causeways: low stone walls along both edges, with openings for the canoes ----------------------------
function buildCauseways(k: ZoneKit, m: MMats): void {
  const B = k.batch;
  for (const [[ax, az], [bx, bz]] of M.causeways) {
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
    const yaw = Math.atan2(dx, dz);
    for (let s = 6; s < len - 6; s += 14) {
      if (Math.abs(s - len / 2) < 8) continue;
      for (const side of [-1, 1]) {
        const x = ax + dx * s + dz * side * (M.causewayHalf - 0.4), z = az + dz * s - dx * side * (M.causewayHalf - 0.4);
        B.add(BOX, m.stone, x, ground(x, z) + 0.4, z, 0, yaw, 0, 0.5, 0.8, 11);
      }
    }
  }
}

function buildHorizon(k: ZoneKit, m: MMats): void {
  // Mountains all round the valley, and to the south-east the volcanoes: Popocatépetl smoking, Iztaccíhuatl lying asleep.
  const ranges: [number, number, number, number, number, number][] = [
    [0, 660, 50, 760, 2291, 0x5a6a3a], [-640, 60, 44, 640, 2292, 0x6a6a4a], [0, -660, 40, 700, 2293, 0x5a5a4a], [660, 80, 40, 640, 2294, 0x6a6a5a],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  const px = 560 * HORIZON_SCALE, pz = -520 * HORIZON_SCALE, py = terrainHeight(px, pz);
  k.farBatch.add(new THREE.ConeGeometry(170, 170, 16), k.mats.far(0x6a6460, 0.55), px, py + 80, pz);
  k.farBatch.add(new THREE.ConeGeometry(60, 60, 16), k.mats.far(0xf4f4f6, 0.4), px, py + 136, pz);
  for (let i = 0; i < 4; i++) k.farBatch.add(new THREE.SphereGeometry(26 + i * 8, 10, 8), m.smoke, px + i * 22, py + 176 + i * 22, pz - i * 10);
  const ix = 720 * HORIZON_SCALE, iz = -300 * HORIZON_SCALE;
  k.farBatch.add(massif(380, 130, 120, 2295, 5), k.mats.far(0x6a6460, 0.55), ix, terrainHeight(ix, iz) - 4, iz, 0, 0.6, 0);
  k.farBatch.add(massif(300, 90, 30, 2296, 4), k.mats.far(0xf4f4f6, 0.4), ix, terrainHeight(ix, iz) + 92, iz, 0, 0.6, 0);
}
