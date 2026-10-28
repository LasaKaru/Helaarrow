import * as THREE from 'three';
import { terrainHeight, YALA, yalaCoastX, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { dagoba, hipRoof, massif, roughen } from './shapes';
import { bell } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const Y = YALA;

interface YMats {
  white: THREE.MeshToonMaterial; stone: THREE.MeshToonMaterial; granite: THREE.MeshToonMaterial; dark: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  timber: THREE.MeshToonMaterial; thatch: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial; hull: THREE.MeshToonMaterial; mud: THREE.MeshToonMaterial;
  salt: THREE.MeshToonMaterial; brine: THREE.MeshToonMaterial; sand: THREE.MeshToonMaterial; weed: THREE.MeshToonMaterial; bleached: THREE.MeshToonMaterial;
  coral: THREE.MeshToonMaterial[]; paint: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): YMats {
  const t = (c: number, b = 0.15, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);
  return {
    white: k.mats.white, stone: t(0xc8bca4, 0.3), granite: t(0x8a8278, 0.3), dark: t(0x3a3632, 0.2), gold: k.mats.gold,
    timber: t(0x5a3a22, 0.08), thatch: k.mats.thatch, tile: t(0xb4562e, 0.12), hull: t(0x4a3020, 0.1), mud: t(0x7a5a3a, 0.2),
    salt: t(0xf8f6f0, 0.05), brine: t(0xbfd8dc, 0.1), sand: t(0xe6d4a8, 0.2), weed: t(0x3a7a4a, 0.1, THREE.DoubleSide), bleached: t(0xf2efe6, 0.05),
    coral: [0xe8583a, 0xf2a03a, 0xc84a8a, 0x8a4ac8, 0xf2d84a, 0x3ab4a8].map((c) => t(c, 0.04, THREE.DoubleSide)),
    paint: [0xc8321e, 0xe8a02a, 0x2a6aa8, 0x3a8a4a, 0xf4f0e6].map((c) => t(c, 0.06)),
  };
}

/**
 * The Southern Shore (Act XII): inland, Yala's leopard country — Sithulpawwa's
 * granite dome with its dagoba and stair, Elephant Rock, the leopard rocks,
 * waterholes, the safari lodge and the salt pans where the Salt Witch holds
 * court; along the east, the sea — stilt fishermen in the surf off Kirinda,
 * the coral garden of Hikkaduwa with shoals of fish and grazing turtles (and
 * a white patch where the coral is dying), the wreck off Trincomalee, and Swami
 * Rock with its temple and stair up from the beach.
 */
export function buildYala(k: ZoneKit): void {
  const m = mats(k);
  buildSithulpawwa(k, m);
  buildRocks(k, m);
  buildWaterholes(k, m);
  buildLodge(k, m);
  buildSaltPans(k, m);
  buildShore(k, m);
  buildReef(k, m);
  buildWreck(k, m);
  buildSwamiRock(k, m);
  buildSeaLife(k);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

/** A rounded granite boulder with a collider. */
function boulder(k: ZoneKit, mat: THREE.Material, x: number, z: number, s: number, seed: number, sink = 0.35, stretch = 1): void {
  const y = ground(x, z);
  k.batch.add(roughen(new THREE.IcosahedronGeometry(1, 2), 0.14, seed, 0.1), mat, x, y + s * (0.6 - sink), z, 0, seed * 0.7, 0, s * stretch, s * 0.62, s);
  k.colliders.add({ kind: 'cyl', x, z, r: s * 0.9 * Math.max(1, stretch * 0.8), y0: y - 1, y1: y + s * (1.2 - sink) });
}

/** Steps along a polyline, each a slab level at its front edge and tall enough to meet the slope behind. */
function stair(k: ZoneKit, mat: THREE.Material, pts: [number, number][], width: number, top?: number): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    for (let s = 0; s < len; s += 1.5) {
      const f = s / len;
      const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
      const fx = x + Math.sin(yaw) * 0.75, fz = z + Math.cos(yaw) * 0.75;
      const front = Math.min(ground(fx, fz), top ?? Infinity), back = ground(x - Math.sin(yaw) * 0.75, z - Math.cos(yaw) * 0.75);
      const hi = Math.max(front, back) + 0.1, h = Math.abs(front - back) + 0.4;
      k.batch.add(BOX, mat, x, hi - h / 2, z, 0, yaw, 0, width, h, 1.6);
    }
  }
}

// --- Sithulpawwa: the granite dome with its dagoba, its stair and the cave temple at its foot -----------
function buildSithulpawwa(k: ZoneKit, m: YMats): void {
  const [x, z] = Y.sithulpawwa;
  const top = Y.sithulTop;
  const B = k.batch;
  // Bare granite showing through the dome's skin, in great weathered slabs.
  const r = rng(1401);
  for (let i = 0; i < 26; i++) {
    const a = r() * TAU, d = 12 + r() * 26;
    const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
    B.add(roughen(new THREE.IcosahedronGeometry(1, 1), 0.1, 1400 + i, 0.08), m.granite, sx, ground(sx, sz) - 0.6, sz, 0, r() * TAU, 0, 4 + r() * 4, 1.4, 3 + r() * 3);
  }
  // The white dagoba on the levelled summit, with a low wall and a flag.
  B.add(new THREE.CylinderGeometry(8.5, 8.5, 0.25, 32), m.stone, x, top + 0.05, z);
  dagoba(3.4).forEach((geo, i) => B.add(geo, i === 3 ? m.gold : m.white, x, top + 0.15, z));
  k.colliders.add({ kind: 'cyl', x, z, r: 4.2, y0: top - 1, y1: top + 8 });
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.3) continue;
    block(k, m.white, x + Math.sin(a) * 8.2, top - 0.3, z + Math.cos(a) * 8.2, 2.5, 1, 0.4, a);
  }
  // The stair straight up the eastern face.
  const stairPts: [number, number][] = [];
  for (let d = 46; d >= 8; d -= 2) stairPts.push([x + d, z - 2]);
  stair(k, m.stone, stairPts, 2.4, top);
  // The cave temple under the southern overhang: a white wall with a doorway, and a drip ledge cut over it.
  const cx = x - 4, cz = z - 34, cy = ground(cx, cz);
  block(k, m.white, cx - 4, cy, cz, 5, 3.2, 0.6);
  block(k, m.white, cx + 4, cy, cz, 5, 3.2, 0.6);
  B.add(BOX, m.dark, cx, cy + 1.2, cz + 0.1, 0, 0, 0, 3, 2.4, 0.3);
  B.add(BOX, m.granite, cx, cy + 4.2, cz - 0.6, 0.15, 0, 0, 16, 0.5, 2.2);
  B.add(new THREE.ConeGeometry(0.12, 0.3, 6), k.mats.glow, cx + 0.8, cy + 1.6, cz + 0.4);
  k.avoid.push([x, z, 44]);
}

// --- Elephant Rock and the leopard rocks --------------------------------------------------------------
function buildRocks(k: ZoneKit, m: YMats): void {
  const B = k.batch;
  // Elephant Rock: a lying elephant of granite — body, head, a trunk curling down, and an ear.
  const [ex, ez] = Y.elephantRock;
  const ey = ground(ex, ez);
  B.add(roughen(new THREE.SphereGeometry(1, 20, 14), 0.05, 1501, 0.05), m.granite, ex, ey + 2.4, ez, 0, 0.4, 0, 9, 5.6, 6);
  B.add(roughen(new THREE.SphereGeometry(1, 16, 12), 0.05, 1502, 0.05), m.granite, ex + Math.cos(0.4) * 9, ey + 4.4, ez - Math.sin(0.4) * 9, 0, 0.4, 0, 3.6, 3.8, 3.4);
  B.add(new THREE.CylinderGeometry(0.9, 1.6, 6, 10), m.granite, ex + Math.cos(0.4) * 12, ey + 2.2, ez - Math.sin(0.4) * 12, 0, 0, 0.35);
  B.add(new THREE.SphereGeometry(1, 12, 8), m.granite, ex + Math.cos(0.4) * 8, ey + 5.2, ez - Math.sin(0.4) * 8 + 2.6, 0, 0.4, 0, 0.6, 2.6, 2.4);
  k.colliders.add({ kind: 'box', x: ex + Math.cos(0.4) * 2, z: ez - Math.sin(0.4) * 2, hx: 11, hz: 6, yaw: 0.4 + Math.PI / 2, y0: ey - 1, y1: ey + 7.6 });
  k.avoid.push([ex, ez, 16]);
  // Leopard Rocks: a heap of sun-warmed boulders, one flat-topped for lying out on.
  const [lx, lz] = Y.leopardRocks;
  const r = rng(1601);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r() * 0.5, d = i === 0 ? 0 : 5 + r() * 7;
    boulder(k, m.granite, lx + Math.cos(a) * d, lz + Math.sin(a) * d, i === 0 ? 5 : 2 + r() * 2.5, 1600 + i, i === 0 ? 0.5 : 0.35, i === 0 ? 1.4 : 1);
  }
  k.avoid.push([lx, lz, 18]);
  // Granite outcrops scattered over the park.
  for (let i = 0; i < 14; i++) {
    const x = -340 + r() * 480, z = -340 + r() * 680;
    if (x > yalaCoastX(z) - 40 || Math.hypot(x - Y.sithulpawwa[0], z - Y.sithulpawwa[1]) < 60 || Math.hypot(x - Y.lodge[0], z - Y.lodge[1]) < 40 || Math.hypot(x + 250, z + 230) < 110 || Math.hypot(x, z + 192) < 30) continue;
    if (Y.waterholes.some(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) < wr + 14) || Math.hypot(x - Y.field[0], z - Y.field[1]) < 70) continue;
    for (let j = 0; j < 3; j++) boulder(k, m.granite, x + (r() - 0.5) * 8, z + (r() - 0.5) * 8, 2 + r() * 3, 1700 + i * 3 + j);
    k.avoid.push([x, z, 10]);
  }
}

// --- Waterholes --------------------------------------------------------------------------------------
function buildWaterholes(k: ZoneKit, m: YMats): void {
  const B = k.batch;
  const r = rng(1801);
  for (const [x, z, wr] of Y.waterholes) {
    // Still brown-green water over the mud, a cracked rim, dead trees standing in the shallows.
    B.add(new THREE.CylinderGeometry(wr * 0.95, wr * 0.95, 0.06, 28), k.mats.water, x, 4.7, z);
    B.add(new THREE.CylinderGeometry(wr * 1.25, wr * 1.25, 0.05, 28), m.mud, x, ground(x + wr * 1.1, z) - 0.02, z);
    for (let i = 0; i < 3; i++) {
      const a = r() * TAU, d = wr * (0.3 + r() * 0.5);
      const tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, h = 4 + r() * 3;
      B.add(new THREE.CylinderGeometry(0.12, 0.25, h, 6), m.timber, tx, 4.4 + h / 2, tz, (r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2);
      for (let j = 0; j < 3; j++) B.add(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5), m.timber, tx, 4.4 + h * (0.55 + j * 0.15), tz, 0, r() * TAU, 0.9 + r() * 0.4);
    }
    for (let i = 0; i < 8; i++) B.add(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 8), k.mats.lotus, x + (r() - 0.5) * wr * 1.2, 4.75, z + (r() - 0.5) * wr * 1.2);
    k.avoid.push([x, z, wr * 1.4]);
  }
}

// --- The safari lodge ---------------------------------------------------------------------------------
function buildLodge(k: ZoneKit, m: YMats): void {
  const [x, z] = Y.lodge;
  const y = 6.5;
  const B = k.batch;
  // An open timber pavilion under a deep thatch, with a raised viewing deck facing the park.
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, -1], [0, 1]]) {
    B.add(new THREE.CylinderGeometry(0.2, 0.22, 3.4, 8), m.timber, x + sx * 6, y + 1.7, z + sz * 4);
    k.colliders.add({ kind: 'cyl', x: x + sx * 6, z: z + sz * 4, r: 0.25, y0: y - 1, y1: y + 3.4 });
  }
  B.add(BOX, m.timber, x, y + 0.2, z, 0, 0, 0, 13, 0.4, 9);
  B.add(hipRoof(15, 11, 3.2, 1), m.thatch, x, y + 3.4, z);
  block(k, m.timber, x - 3, y + 0.4, z + 2, 4, 0.8, 1.2);
  // The viewing deck on stilts, with a rail.
  const dx = x + 12, dz = z + 6;
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) B.add(new THREE.CylinderGeometry(0.15, 0.15, 3, 6), m.timber, dx + sx * 2.6, y + 1.5, dz + sz * 2.6);
  B.add(BOX, m.timber, dx, y + 3.05, dz, 0, 0, 0, 6, 0.2, 6);
  for (const s of [-1, 1]) {
    B.add(BOX, m.timber, dx + s * 3, y + 3.7, dz, 0, 0, 0, 0.1, 0.1, 6);
    B.add(BOX, m.timber, dx, y + 3.7, dz + s * 3, 0, 0, 0, 6, 0.1, 0.1);
  }
  k.colliders.add({ kind: 'box', x: dx, z: dz, hx: 3, hz: 3, yaw: 0, y0: y + 2.9, y1: y + 3.15 });
  // Cabins round the clearing.
  for (let i = 0; i < 4; i++) {
    const a = 0.8 + i * 0.9, cx = x + Math.cos(a) * 17, cz = z + Math.sin(a) * 17;
    block(k, m.white, cx, y, cz, 4, 2.4, 3.4, a);
    B.add(hipRoof(4.8, 4.2, 1.6, 0.4), m.thatch, cx, y + 2.4, cz, 0, a, 0);
  }
  // The gate sign on its two posts.
  for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.15, 0.15, 4, 6), m.timber, x - 8 + s * 2.4, ground(x - 8, z - 18) + 2, z - 18);
  B.add(BOX, m.paint[1], x - 8, ground(x - 8, z - 18) + 3.6, z - 18, 0, 0, 0, 5, 1, 0.15);
  k.avoid.push([x, z, 24]);
}

// --- The salt pans: the Warden's arena ----------------------------------------------------------------
function buildSaltPans(k: ZoneKit, m: YMats): void {
  const [x, z] = Y.field;
  const y = 3.6;
  const B = k.batch;
  // A grid of shallow pans divided by low earth dykes; the middle drained and crusted white for the fight.
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const px = x + i * 9, pz = z + j * 9;
    if (Math.hypot(px - x, pz - z) > 46) continue;
    const middle = Math.hypot(px - x, pz - z) < 26;
    B.add(BOX, middle ? m.salt : (i + j) % 3 === 0 ? m.salt : m.brine, px, y + 0.03, pz, 0, 0, 0, 8.4, 0.05, 8.4);
  }
  for (let i = -4; i <= 5; i++) {
    B.add(BOX, m.mud, x + (i - 0.5) * 9, y + 0.12, z, 0, 0, 0, 0.6, 0.2, 82);
    B.add(BOX, m.mud, x, y + 0.12, z + (i - 0.5) * 9, 0, 0, 0, 82, 0.2, 0.6);
  }
  // Heaps of raked salt round the edge, and the rakers' huts.
  const r = rng(1901);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + r() * 0.2, d = 38 + r() * 6;
    const hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d, hs = 1.4 + r() * 1.2;
    B.add(new THREE.ConeGeometry(hs, hs * 1.1, 10), m.salt, hx, ground(hx, hz) + hs * 0.55, hz);
    k.colliders.add({ kind: 'cyl', x: hx, z: hz, r: hs * 0.8, y0: ground(hx, hz) - 1, y1: ground(hx, hz) + hs });
  }
  for (const a of [2.2, 2.7]) {
    const hx = x + Math.cos(a) * 52, hz = z + Math.sin(a) * 52, hy = ground(hx, hz);
    block(k, m.mud, hx, hy, hz, 3.4, 2, 3, a);
    B.add(hipRoof(4, 3.6, 1.4, 0.3), m.thatch, hx, hy + 2, hz, 0, a, 0);
  }
  k.avoid.push([x, z, 50]);
}

// --- The shore: fishing boats on the sand and stilt fishermen in the surf ------------------------------
function buildShore(k: ZoneKit, m: YMats): void {
  const B = k.batch;
  const r = rng(2001);
  // Outrigger boats drawn up on the beach.
  for (let i = 0; i < 9; i++) {
    const z = -330 + i * 72 + r() * 20;
    if (Math.abs(z - Y.swami[1]) < 60) continue;
    const x = yalaCoastX(z) - 8 - r() * 6, y = ground(x, z);
    const yaw = Math.PI / 2 + (r() - 0.5) * 0.4;
    B.add(BOX, m.hull, x, y + 0.35, z, 0, yaw, 0, 0.9, 0.6, 6);
    B.add(new THREE.ConeGeometry(0.45, 1.4, 4), m.hull, x + Math.sin(yaw) * 3.6, y + 0.35, z + Math.cos(yaw) * 3.6, Math.PI / 2, yaw, 0, 1, 1, 0.6);
    B.add(BOX, m.paint[i % m.paint.length], x, y + 0.66, z, 0, yaw, 0, 0.92, 0.06, 6);
    for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 4), m.timber, x + Math.cos(yaw) * 1.3, y + 0.75, z - Math.sin(yaw) * 1.3 + s * 0, Math.PI / 2, yaw + s * 0.5, 0);
    B.add(BOX, m.timber, x + Math.cos(yaw) * 2.4, y + 0.3, z - Math.sin(yaw) * 2.4, 0, yaw, 0, 0.3, 0.3, 4);
  }
  // Stilt fishermen off Kirinda: poles in the surf with a crossbar seat, each with a figure fishing.
  const robe = k.palette.blend(toonUnique(0xf4f0e6), 0xf4f0e6, 'stone', 0.1);
  const skin = toonUnique(0x6a4430);
  for (let i = 0; i < 7; i++) {
    const z = 0 + i * 9 + r() * 4, x = yalaCoastX(z) + 7 + r() * 6;
    const yb = ground(x, z);
    const lean = (r() - 0.5) * 0.15;
    B.add(new THREE.CylinderGeometry(0.07, 0.09, Y.waterLevel + 2.4 - yb, 5), m.timber, x, (yb + Y.waterLevel + 2.4) / 2, z, lean, 0, 0);
    B.add(BOX, m.timber, x, Y.waterLevel + 1.6, z, 0, 0, 0, 0.9, 0.08, 0.1);
    B.add(new THREE.CylinderGeometry(0.16, 0.22, 0.8, 8), robe, x, Y.waterLevel + 2.05, z);
    B.add(new THREE.SphereGeometry(0.13, 8, 6), skin, x, Y.waterLevel + 2.6, z);
    B.add(new THREE.CylinderGeometry(0.015, 0.015, 3.2, 4), m.timber, x + 1.2, Y.waterLevel + 2.3, z, 0, 0, -1.1);
  }
  k.avoid.push([150, 40, 30]);
}

// --- The coral garden of Hikkaduwa ---------------------------------------------------------------------
function buildReef(k: ZoneKit, m: YMats): void {
  const [cx, cz] = Y.reef;
  const B = k.batch;
  const r = rng(2101);
  // White coral where the Salt Witch's tide has touched the reef: a patch on its seaward side.
  const bleach = (x: number, z: number): boolean => Math.hypot(x - (cx + 18), z - (cz + 8)) < 12;
  for (let i = 0; i < 150; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 42;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = ground(x, z);
    if (y > Y.waterLevel - 1.2) continue;
    const col = bleach(x, z) ? m.bleached : m.coral[Math.floor(r() * m.coral.length)];
    const kind = r();
    if (kind < 0.35) {
      // Branching coral: a fan of tapering arms.
      for (let j = 0; j < 5; j++) B.add(new THREE.CylinderGeometry(0.04, 0.1, 1 + r() * 0.8, 5), col, x + (r() - 0.5) * 0.6, y + 0.5, z + (r() - 0.5) * 0.6, (r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2);
    } else if (kind < 0.6) {
      // Brain coral: a squat dome.
      const s = 0.5 + r() * 0.8;
      B.add(roughen(new THREE.SphereGeometry(1, 10, 6, 0, TAU, 0, Math.PI / 2), 0.12, 2100 + i, 0.1), col, x, y - 0.05, z, 0, 0, 0, s * 1.3, s, s * 1.3);
    } else if (kind < 0.8) {
      // Sea fan: a flat lacy disc standing on edge.
      B.add(new THREE.CircleGeometry(0.8 + r() * 0.5, 10), col, x, y + 0.8, z, 0, r() * TAU, 0, 1, 1.2, 1);
    } else {
      // Table coral: a plate on a stem.
      const s = 0.8 + r() * 0.9;
      B.add(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), col, x, y + 0.3, z);
      B.add(new THREE.CylinderGeometry(s, s * 0.8, 0.12, 12), col, x, y + 0.65, z);
    }
  }
  // Sea grass in the shallows between the beach and the reef.
  for (let i = 0; i < 220; i++) {
    const z = cz - 60 + r() * 120, x = yalaCoastX(z) + 6 + r() * 30, y = ground(x, z);
    if (y > Y.waterLevel - 0.6) continue;
    B.add(new THREE.PlaneGeometry(0.12, 0.8 + r() * 0.8), m.weed, x, y + 0.5, z, (r() - 0.5) * 0.4, r() * TAU, 0);
  }
  // Sand pockets and a few anemone-pink giant clams.
  for (let i = 0; i < 8; i++) {
    const a = r() * TAU, d = r() * 30;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = ground(x, z);
    B.add(new THREE.CylinderGeometry(2 + r() * 2, 2.4, 0.08, 12), m.sand, x, y + 0.02, z);
    B.add(new THREE.SphereGeometry(0.5, 10, 6, 0, TAU, 0, Math.PI / 2), m.coral[2], x + 0.8, y, z, 0, 0, 0, 1.2, 0.5, 0.8);
  }
}

// --- The wreck off Trincomalee -------------------------------------------------------------------------
function buildWreck(k: ZoneKit, m: YMats): void {
  const [x, z] = Y.wreck;
  const y = Y.wreckBed;
  const B = k.batch;
  const yaw = 0.5, roll = 0.5;
  // The hull lying on her side: a long keel-heavy box with a pointed bow, her deck planks open to the sea.
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(x, y + 1.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const part = new THREE.Matrix4();
  const add = (g: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): void => {
    part.compose(new THREE.Vector3(lx, ly, lz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    B.addMatrix(g, mat, part.premultiply(frame));
  };
  for (const s of [-1, 1]) add(BOX, m.hull, s * 2.2, 0.6, 0, 0, 0, s * 0.18, 0.3, 3.4, 18);
  add(BOX, m.hull, 0, -1.1, 0, 0, 0, 0, 4.6, 0.4, 18);
  add(new THREE.ConeGeometry(2.4, 5, 4, 1, true), m.hull, 0, 0.4, 11.4, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.8);
  add(BOX, m.hull, 0, 0.6, -9, 0, 0, 0, 4.6, 3.4, 0.3);
  for (let i = 0; i < 9; i++) add(BOX, m.timber, 0, 2.2, -7.5 + i * 1.9, 0, 0, 0, 4.2, 0.12, i % 3 === 1 ? 0.4 : 1.4);
  // A broken mast lying across the sand, and the stump of another.
  add(new THREE.CylinderGeometry(0.22, 0.28, 3, 8), m.timber, 0, 3.5, 3);
  B.add(new THREE.CylinderGeometry(0.2, 0.26, 12, 8), m.timber, x + 7, y + 0.3, z - 3, Math.PI / 2, 0, 0.3);
  B.add(BOX, m.timber, x + 9, y + 0.4, z + 2, 0, 0.8, 0, 6, 0.2, 0.2);
  // The bell, still hanging on its frame at the bow, and the anchor out on its chain.
  const bx = x + Math.sin(yaw) * 8, bz = z + Math.cos(yaw) * 8;
  bell(B, k.mats.bronze, m.timber, bx, y + 3.4, bz, 0.45);
  B.add(BOX, m.timber, bx, y + 3.6, bz, 0, yaw, 0, 1.6, 0.15, 0.15);
  B.add(new THREE.TorusGeometry(0.9, 0.12, 6, 12, Math.PI), m.dark, x - 10, y + 0.5, z + 6, 0, 0.4, Math.PI);
  B.add(BOX, m.dark, x - 10, y + 1.3, z + 6, 0, 0.4, 0, 0.18, 1.8, 0.18);
  k.colliders.add({ kind: 'box', x, z, hx: 2.8, hz: 10, yaw, y0: y - 1, y1: y + 4 });
  // Weed and coral settling on the timbers.
  const r = rng(2201);
  for (let i = 0; i < 24; i++) {
    const a = r() * TAU, d = 3 + r() * 12;
    const wx = x + Math.cos(a) * d, wz = z + Math.sin(a) * d;
    B.add(new THREE.PlaneGeometry(0.15, 1.2 + r()), m.weed, wx, ground(wx, wz) + 0.6, wz, 0, r() * TAU, 0);
    if (i % 3 === 0) B.add(roughen(new THREE.SphereGeometry(0.5, 8, 5, 0, TAU, 0, Math.PI / 2), 0.12, 2200 + i, 0.1), m.coral[i % m.coral.length], wx, ground(wx, wz), wz);
  }
}

// --- Swami Rock: the headland and its temple, with a stair up from the beach ---------------------------
function buildSwamiRock(k: ZoneKit, m: YMats): void {
  const [x, z] = Y.swami;
  const top = Y.swamiTop;
  const B = k.batch;
  // Black cliffs: boulders heaped round the headland's seaward foot.
  const r = rng(2301);
  for (let i = 0; i < 22; i++) {
    const a = -1.3 + (i / 21) * 2.6, d = 30 + r() * 14;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 2300 + i, 0.15), m.dark, bx, ground(bx, bz) - 1 + r() * 2, bz, 0, r() * TAU, 0, 3 + r() * 3, 4 + r() * 5, 3 + r() * 3);
  }
  // The temple: a paved court with a parapet, the shrine, and a painted gopuram tower over the gate.
  B.add(new THREE.CylinderGeometry(10.5, 10.5, 0.25, 32), m.stone, x, top + 0.05, z);
  for (let i = 0; i < 26; i++) {
    const a = ((i + 0.5) / 26) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.3) continue;
    block(k, m.white, x + Math.sin(a) * 10.4, top - 0.2, z + Math.cos(a) * 10.4, 2.6, 1.1, 0.4, a);
  }
  block(k, m.white, x + 3, top, z, 6, 4, 5);
  B.add(hipRoof(6.8, 5.8, 1.4, 0.3), m.tile, x + 3, top + 4, z);
  B.add(new THREE.ConeGeometry(0.5, 1.6, 8), m.gold, x + 3, top + 6.2, z);
  // The gopuram: tiers narrowing upward, painted in bands, with a barrel roof and finials.
  const gx = x - 7, gz = z;
  let gy = top;
  for (let i = 0; i < 6; i++) {
    const w = 6 - i * 0.8, d = 4 - i * 0.45, h = i === 0 ? 3.2 : 1.3;
    block(k, i === 0 ? m.white : m.paint[i % m.paint.length], gx, gy, gz, d, h, w);
    gy += h;
  }
  B.add(new THREE.CylinderGeometry(0.9, 0.9, 2.4, 10, 1, false, 0, Math.PI), m.gold, gx, gy, gz, Math.PI / 2, 0, 0);
  for (const s of [-1, 0, 1]) B.add(new THREE.ConeGeometry(0.16, 0.7, 6), m.gold, gx, gy + 1.1, gz + s * 0.8);
  B.add(BOX, m.dark, gx - 1.8, top + 1.2, gz, 0, 0, 0, 0.1, 2.4, 1.6);
  // The stair from the beach up the landward slope to the gate.
  const coast = yalaCoastX(z);
  const pts: [number, number][] = [];
  for (let s = 0; s <= 1.0001; s += 0.1) pts.push([coast - 16 + (x - 11 - coast + 16) * s, z - 26 + 26 * Math.sin(s * Math.PI / 2)]);
  stair(k, m.stone, pts, 2.2, top);
  k.avoid.push([x, z, 46]);
}

// --- Life in the sea: shoals of fish and turtles grazing round the reef and the wreck ------------------
function buildSeaLife(k: ZoneKit): void {
  const schools: { c: [number, number]; y: number; r: number; n: number; speed: number; colour: number }[] = [
    { c: [Y.reef[0] - 10, Y.reef[1]], y: -0.2, r: 7, n: 22, speed: 0.5, colour: 0xf2d84a },
    { c: [Y.reef[0] + 12, Y.reef[1] - 14], y: -0.6, r: 5, n: 16, speed: -0.7, colour: 0x3ab4e8 },
    { c: [Y.reef[0] + 4, Y.reef[1] + 18], y: 0.2, r: 6, n: 18, speed: 0.6, colour: 0xe8583a },
    { c: [Y.wreck[0], Y.wreck[1]], y: Y.wreckBed + 4, r: 9, n: 26, speed: 0.35, colour: 0xd8dce4 },
    { c: [Y.wreck[0] - 6, Y.wreck[1] + 10], y: Y.wreckBed + 2.5, r: 5, n: 14, speed: -0.5, colour: 0xf2a03a },
  ];
  const total = schools.reduce((s, sc) => s + sc.n, 0);
  const fish = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.45, 5).rotateX(Math.PI / 2), toonUnique(0xffffff), total);
  const c = new THREE.Color();
  const r = rng(2401);
  const each: { s: number; a: number; dr: number; dy: number }[] = [];
  schools.forEach((sc, si) => {
    for (let i = 0; i < sc.n; i++) {
      fish.setColorAt(each.length, c.set(sc.colour));
      each.push({ s: si, a: r() * TAU, dr: (r() - 0.5) * 2.4, dy: (r() - 0.5) * 1.6 });
    }
  });
  fish.frustumCulled = false;
  k.group.add(fish);
  // Turtles: a shell, a head and four flippers, gliding in slow loops over the reef.
  const turtles: { g: THREE.Group; flips: THREE.Mesh[]; c: [number, number]; r: number; y: number; ph: number }[] = [];
  const shellMat = toonUnique(0x6a5a2a), skinMat = toonUnique(0x8a9a6a);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), shellMat);
    shell.scale.set(1, 0.4, 1.25);
    g.add(shell);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), skinMat);
    head.position.set(0, 0.05, 0.95);
    g.add(head);
    const flips: THREE.Mesh[] = [];
    for (const [fx, fz] of [[0.7, 0.4], [-0.7, 0.4], [0.5, -0.6], [-0.5, -0.6]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.3), skinMat);
      f.position.set(fx, 0, fz);
      g.add(f);
      flips.push(f);
    }
    k.group.add(g);
    turtles.push({ g, flips, c: i < 3 ? [Y.reef[0] + (i - 1) * 14, Y.reef[1] + (i % 2) * 10] : [Y.wreck[0] + 6, Y.wreck[1]], r: 6 + i * 2, y: i < 3 ? 0.2 : Y.wreckBed + 5, ph: i * 1.7 });
  }
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  k.updaters.push((time) => {
    each.forEach((f, i) => {
      const sc = schools[f.s];
      const a = f.a + time * sc.speed;
      const rr = sc.r + f.dr + Math.sin(time * 0.7 + f.a) * 0.6;
      p.set(sc.c[0] + Math.cos(a) * rr, sc.y + f.dy + Math.sin(time * 1.3 + f.a * 3) * 0.3, sc.c[1] + Math.sin(a) * rr);
      q.setFromAxisAngle(up, -a + (sc.speed > 0 ? Math.PI : 0));
      fish.setMatrixAt(i, mx.compose(p, q, s1));
    });
    fish.instanceMatrix.needsUpdate = true;
    for (const t of turtles) {
      const a = t.ph + time * 0.12;
      t.g.position.set(t.c[0] + Math.cos(a) * t.r, t.y + Math.sin(time * 0.4 + t.ph) * 0.4, t.c[1] + Math.sin(a) * t.r);
      t.g.rotation.y = -a;
      t.flips.forEach((f, j) => { f.rotation.z = Math.sin(time * 1.6 + t.ph + (j < 2 ? 0 : 1.5)) * 0.5 * (j % 2 ? -1 : 1); });
    }
  });
}

function buildHorizon(k: ZoneKit): void {
  // Low blue hills inland to the west and north; the open sea to the east.
  const ranges: [number, number, number, number, number][] = [[-640, -60, 70, 460, 141], [-480, 480, 60, 420, 142], [-500, -480, 55, 400, 143], [0, 660, 45, 420, 144]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.4, h, seed, 4), k.mats.far(seed % 2 ? 0x6a7a5a : 0x7a7a6a, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
