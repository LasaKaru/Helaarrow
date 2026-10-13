import * as THREE from 'three';
import { terrainHeight, HIGHLANDS, HORIZON_SCALE } from '../../../shared/terrain';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif, roughen, roundArchWall } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

/**
 * Northern Highlands (Act VI): Eilean Mhor Castle on its island in the
 * loch with a causeway to the shore, the Stones of Callan, a curving
 * viaduct across the glen, the Old Man of Storr, crofts and a broch, and
 * snow-capped bens on the horizon.
 */
export function buildHighlands(k: ZoneKit): void {
  buildCastle(k);
  buildStones(k);
  buildViaduct(k);
  buildStorr(k);
  buildCrofts(k);
  buildHorizon(k);
}

// --- Eilean Mhor Castle ----------------------------------------------------------------------
function buildCastle(k: ZoneKit): void {
  const [cx, cz] = HIGHLANDS.castle;
  const m = k.mats;
  const g = -5;
  // Curtain wall: an irregular octagon hugging the island, gate to the south.
  const R = 12, wallH = 7, sides = 8;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * TAU, a1 = ((i + 1) / sides) * TAU, am = (a0 + a1) / 2;
    const x = cx + Math.sin(am) * R, z = cz + Math.cos(am) * R;
    const len = 2 * R * Math.sin(Math.PI / sides) + 0.6;
    const yaw = am + Math.PI / 2;
    if (Math.abs(am - Math.PI) < 0.3) {
      // Gatehouse with a round arch.
      k.batch.add(roundArchWall(len, wallH + 2, 2.2, [{ x: 0, half: 1.8, spring: 3.2 }]), m.stoneDark, x, g, z, 0, yaw - Math.PI / 2, 0);
      for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: x + Math.cos(am) * s * (len / 2 - 1.2), z: z - Math.sin(am) * s * (len / 2 - 1.2), hx: 1.4, hz: 1.2, yaw, y0: g - 2, y1: g + wallH + 2 });
      continue;
    }
    k.batch.add(BOX, m.stoneDark, x, g + wallH / 2, z, 0, yaw, 0, len, wallH, 1.4);
    for (let c = -2; c <= 2; c++) k.batch.add(BOX, m.stoneDark, x + Math.cos(am) * c * len * 0.2, g + wallH + 0.4, z - Math.sin(am) * c * len * 0.2, 0, yaw, 0, len * 0.1, 0.8, 1.4);
    k.colliders.add({ kind: 'box', x, z, hx: len / 2, hz: 0.7, yaw, y0: g - 2, y1: g + wallH });
  }
  // Keep: a tall tower house with a round stair tower and corner turrets.
  const kx = cx + 2, kz = cz + 3;
  k.batch.add(BOX, m.stone, kx, g + 9, kz, 0, 0, 0, 9, 18, 7);
  k.colliders.add({ kind: 'box', x: kx, z: kz, hx: 4.5, hz: 3.5, yaw: 0, y0: g - 2, y1: g + 18 });
  for (let i = -2; i <= 2; i++) for (const sz of [-1, 1]) k.batch.add(BOX, m.stone, kx + i * 2, g + 18.5, kz + sz * 3.6, 0, 0, 0, 1, 1, 0.5);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    k.batch.add(new THREE.CylinderGeometry(1.1, 0.9, 4, 10), m.stone, kx + sx * 4.6, g + 17, kz + sz * 3.6);
    k.batch.add(new THREE.ConeGeometry(1.4, 3, 10), m.roof, kx + sx * 4.6, g + 20.5, kz + sz * 3.6);
  }
  k.batch.add(CYL, m.stone, kx - 5.5, g + 10, kz - 1, 0, 0, 0, 4, 20, 4);
  k.batch.add(new THREE.ConeGeometry(2.6, 4, 12), m.roof, kx - 5.5, g + 22, kz - 1);
  k.colliders.add({ kind: 'cyl', x: kx - 5.5, z: kz - 1, r: 2, y0: g - 2, y1: g + 20 });
  for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) k.batch.add(BOX, m.ink, kx + sx * 4.55, g + 4 + i * 3.6, kz, 0, 0, 0, 0.1, 1.6, 0.8);
  // Courtyard well and the Grey Lady's banner.
  k.batch.add(CYL, m.stoneDark, cx - 4, g + 0.5, cz - 5, 0, 0, 0, 2, 1, 2);
  k.batch.add(CYL, m.wood, kx, g + 21, kz, 0, 0, 0, 0.15, 6, 0.15);
  k.batch.add(BOX, m.far(0x8a8a90, 0), kx + 1.2, g + 22.6, kz, 0, 0, 0, 2.4, 1.6, 0.05);
  k.avoid.push([cx, cz, 26]);
  // The causeway: a low arched bridge from the gate to the south shore.
  const z0 = cz - R - 1, z1 = cz - 62, deck = -4.6;
  for (let z = z0; z > z1; z -= 6) {
    const pier = deck - (terrainHeight(cx, z) - 1);
    k.batch.add(BOX, m.stoneDark, cx, deck - pier / 2, z, 0, 0, 0, 3.6, pier, 1.4);
    k.batch.add(BOX, m.stone, cx, deck - 0.35, z - 3, 0, 0, 0, 3.6, 0.7, 6.1);
    for (const s of [-1, 1]) k.batch.add(BOX, m.stoneDark, cx + s * 1.7, deck + 0.4, z - 3, 0, 0, 0, 0.25, 0.8, 6.1);
  }
  const mid = (z0 + z1) / 2, len = z0 - z1;
  k.colliders.add({ kind: 'box', x: cx, z: mid, hx: 1.8, hz: len / 2, yaw: 0, y0: deck - 3, y1: deck });
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: cx + s * 1.7, z: mid, hx: 0.12, hz: len / 2, yaw: 0, y0: deck, y1: deck + 0.8 });
}

// --- The Stones of Callan ----------------------------------------------------------------------
function buildStones(k: ZoneKit): void {
  const [sx, sz] = HIGHLANDS.stones;
  const g = 6;
  const r = rng(1313);
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const h = randRange(r, 3.2, 5.6);
    const geo = roughen(new THREE.BoxGeometry(1.3, h, 0.6, 2, 4, 1), 0.12, i + 3, 0.02);
    const x = sx + Math.sin(a) * 14, z = sz + Math.cos(a) * 14;
    k.batch.add(geo, k.mats.rock, x, g + h / 2 - 0.3, z, randRange(r, -0.06, 0.06), a, randRange(r, -0.05, 0.05));
    k.colliders.add({ kind: 'cyl', x, z, r: 0.8, y0: g - 2, y1: g + h });
  }
  // The tall central stone and a recumbent altar.
  k.batch.add(roughen(new THREE.BoxGeometry(1.6, 7.5, 0.8, 2, 5, 1), 0.15, 99, 0.02), k.mats.rock, sx, g + 3.5, sz + 2);
  k.batch.add(BOX, k.mats.stoneDark, sx, g + 0.5, sz - 1.5, 0, 0.2, 0, 3.4, 1, 1.4);
  k.colliders.add({ kind: 'cyl', x: sx, z: sz + 2, r: 1, y0: g - 2, y1: g + 7.2 });
  // Avenue of stones leading north.
  for (let i = 1; i <= 5; i++) for (const s of [-1, 1]) {
    const x = sx + s * 3.5, z = sz + 16 + i * 5;
    k.batch.add(BOX, k.mats.rock, x, terrainHeight(x, z) + 1.4, z, 0, 0, 0, 0.9, 2.8, 0.5);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.6, y0: terrainHeight(x, z) - 2, y1: terrainHeight(x, z) + 2.8 });
  }
}

// --- The glen viaduct ------------------------------------------------------------------------
function buildViaduct(k: ZoneKit): void {
  const [vx, vz] = HIGHLANDS.viaduct;
  const deck = 11;
  const n = 16, span = 9.5;
  // A gentle curve, bowing north.
  const at = (t: number): [number, number] => [vx + (t - 0.5) * n * span, vz + Math.sin(t * Math.PI) * 22];
  for (let i = 0; i <= n; i++) {
    const [x, z] = at(i / n);
    const [x2, z2] = at(Math.min(1, (i + 1) / n));
    const yaw = Math.atan2(x2 - x, z2 - z);
    const ground = terrainHeight(x, z) - 1;
    const h = deck - ground;
    k.batch.add(BOX, k.mats.stone, x, ground + h / 2, z, 0, yaw, 0, 3.2, h, 2.4);
    k.colliders.add({ kind: 'box', x, z, hx: 1.2, hz: 1.6, yaw, y0: ground - 1, y1: deck });
    if (i === n) break;
    // Arch between piers and the deck above it.
    const mx = (x + x2) / 2, mz = (z + z2) / 2, len = Math.hypot(x2 - x, z2 - z);
    const arch = new THREE.TorusGeometry(len / 2 - 1.2, 0.7, 6, 14, Math.PI);
    k.batch.add(arch, k.mats.stone, mx, deck - 3, mz, 0, yaw + Math.PI / 2, 0, 1, 1, 2.6);
    k.batch.add(BOX, k.mats.stone, mx, deck - 0.6, mz, 0, yaw, 0, 3.4, 1.4, len + 0.4);
    for (const s of [-1, 1]) k.batch.add(BOX, k.mats.stoneDark, mx + Math.cos(yaw) * s * 1.6, deck + 0.35, mz - Math.sin(yaw) * s * 1.6, 0, yaw, 0, 0.2, 0.7, len + 0.4);
    k.colliders.add({ kind: 'box', x: mx, z: mz, hx: 1.7, hz: len / 2 + 0.2, yaw, y0: deck - 2, y1: deck });
  }
  k.avoid.push([vx, vz + 10, 30]);
}

// --- Old Man of Storr --------------------------------------------------------------------------
function buildStorr(k: ZoneKit): void {
  const x = 380, z = -200, g = terrainHeight(x, z) - 1;
  const pin = roughen(lathe([[6, 0], [5, 8], [3.6, 22], [4.2, 32], [3.2, 40], [1.6, 46], [0.01, 48]], 16), 1.2, 5, 0.05);
  k.batch.add(pin, k.mats.rock, x, g, z, 0.06, 0, -0.08);
  k.colliders.add({ kind: 'cyl', x, z, r: 5, y0: g - 2, y1: g + 44 });
  // The broken ridge behind it.
  for (const [dx, dz, h, s] of [[-18, 20, 26, 7], [14, 26, 30, 8], [-4, 40, 36, 9]] as const) {
    k.batch.add(roughen(new THREE.ConeGeometry(9, h, 7, 3), 1.6, s, 0.05), k.mats.rock, x + dx, terrainHeight(x + dx, z + dz) + h / 2 - 2, z + dz);
    k.colliders.add({ kind: 'cyl', x: x + dx, z: z + dz, r: 7, y0: -20, y1: terrainHeight(x + dx, z + dz) + h * 0.7 });
  }
  k.avoid.push([x, z + 20, 34]);
}

// --- Crofts and a broch -------------------------------------------------------------------------
function buildCrofts(k: ZoneKit): void {
  const m = k.mats;
  for (const [x, z, yaw] of [[34, -160, 0.4], [70, -128, -0.3], [-60, -168, 0.2], [150, -80, 1.2]] as const) {
    const g = terrainHeight(x, z);
    k.batch.add(BOX, m.white, x, g + 1.3, z, 0, yaw, 0, 7, 2.6, 4);
    const roof = new THREE.CylinderGeometry(2.4, 2.4, 7.4, 10, 1, false, -Math.PI / 2, Math.PI);
    roof.rotateZ(Math.PI / 2);
    k.batch.add(roof, m.thatch, x, g + 2.5, z, 0, yaw, 0, 1, 1, 0.9);
    k.batch.add(BOX, m.stoneDark, x + Math.cos(yaw) * 3.4, g + 3.4, z - Math.sin(yaw) * 3.4, 0, yaw, 0, 0.6, 1.8, 0.8);
    k.batch.add(BOX, m.ink, x + Math.sin(yaw) * 2.02, g + 1, z + Math.cos(yaw) * 2.02, 0, yaw, 0, 1, 2, 0.05);
    k.colliders.add({ kind: 'box', x, z, hx: 3.5, hz: 2, yaw, y0: g - 2, y1: g + 2.6 });
    k.avoid.push([x, z, 6]);
  }
  // A ruined Iron Age broch: a tapering drystone tower, broken on one side.
  const bx = 40, bz = -120, bg = terrainHeight(bx, bz);
  const broch = new THREE.CylinderGeometry(5.2, 6.4, 11, 20, 4, true, 0.4, TAU - 1.1);
  k.batch.add(roughen(broch, 0.25, 21, 0.02), m.stoneDark, bx, bg + 5.3, bz);
  for (let i = 0; i < 6; i++) {
    const a = 0.6 + (i / 6) * (TAU - 1.4);
    k.colliders.add({ kind: 'cyl', x: bx + Math.sin(a) * 5.8, z: bz + Math.cos(a) * 5.8, r: 1.6, y0: bg - 2, y1: bg + 10.5 });
  }
  k.avoid.push([bx, bz, 9]);
}

// --- Horizon: snow-capped bens --------------------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number][] = [[0, 520, 170, 320, 11], [380, 420, 140, 260, 12], [-400, 400, 150, 280, 13], [520, -80, 110, 240, 14], [-520, -60, 120, 260, 15], [-200, -520, 90, 260, 16], [260, -500, 100, 240, 17]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    const y = terrainHeight(x, z) - 6;
    k.farBatch.add(massif(w, w * 0.45, h * 1.2, seed), k.mats.far(0x6a7480, 0.5), x, y, z, 0, yaw, 0);
    // Snow caps: a paler, smaller copy riding the peaks.
    k.farBatch.add(massif(w * 0.7, w * 0.3, h * 0.5, seed), k.mats.far(0xf2f2f6, 0.4), x, y + h * 0.78, z, 0, yaw, 0);
  }
}
