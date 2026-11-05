import * as THREE from 'three';
import { terrainHeight, CHINA, chinaRiverX, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';
import { eaveRoof, pavilion, stoneLantern } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const C = CHINA;

interface CMats {
  sandstone: THREE.MeshToonMaterial; terracotta: THREE.MeshToonMaterial; clayDark: THREE.MeshToonMaterial; earth: THREE.MeshToonMaterial;
  granite: THREE.MeshToonMaterial; lacquer: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  bamboo: THREE.MeshToonMaterial; paddy: THREE.MeshToonMaterial; stone: THREE.MeshToonMaterial; paper: THREE.MeshToonMaterial; dark: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): CMats {
  const t = (c: number, b = 0.15, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);
  return {
    sandstone: t(0xb8604a, 0.3), terracotta: t(0xa8643a, 0.2), clayDark: t(0x7a4a2e, 0.2), earth: t(0x8a6a4a, 0.3),
    granite: t(0x9a968c, 0.3), lacquer: t(0xb8321e, 0.08), tile: t(0x4a4e54, 0.15), gold: k.mats.gold,
    bamboo: t(0xc8b070, 0.12), paddy: k.mats.water, stone: t(0xc8c4b8, 0.3), paper: t(0xf2e6c8, 0.06, THREE.DoubleSide), dark: t(0x2a2622, 0.2),
  };
}

/**
 * The Middle Kingdom (Act XIII): the Giant Buddha carved into the red cliff
 * above the Li River, bamboo rafts on the water, the Terracotta Army standing
 * in rows in its pit with the Lishan mound and its spirit way behind, paddy
 * water shining on the Dragon's Backbone, the stone stair up the Yellow
 * Mountain to its summit pavilion and the welcoming pine, the Firecracker
 * Court hung with red lanterns where Nian comes, and karst towers on the
 * horizon.
 */
export function buildChina(k: ZoneKit): void {
  const m = mats(k);
  buildBuddha(k, m);
  buildRiver(k, m);
  buildPits(k, m);
  buildMound(k, m);
  buildTerraces(k, m);
  buildHuangshan(k, m);
  buildCourt(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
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
      const front = Math.min(ground(x + Math.sin(yaw) * 0.75, z + Math.cos(yaw) * 0.75), top ?? Infinity);
      const back = ground(x - Math.sin(yaw) * 0.75, z - Math.cos(yaw) * 0.75);
      const hi = Math.max(front, back) + 0.1, h = Math.abs(front - back) + 0.4;
      k.batch.add(BOX, mat, x, hi - h / 2, z, 0, yaw, 0, width, h, 1.6);
    }
  }
}

// --- The Giant Buddha: seated in a niche cut into the cliff's west face, looking at the river -----------
function buildBuddha(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [bx, bz] = C.buddha;
  const top = C.buddhaTop;
  // The figure sits against the cliff, facing west (−x), its feet at the water's edge.
  const fx = bx - 20, base = Math.max(ground(fx - 6, bz), C.waterLevel) + 0.2;
  const s = 1.0;
  // The niche: a darker recess behind the body.
  B.add(BOX, m.clayDark, fx + 3.5, base + 13, bz, 0, 0, 0, 2, 26, 22);
  // Legs folded on a lotus plinth, the body, the arms resting on the knees, the head with its curls and long ears.
  B.add(new THREE.CylinderGeometry(9, 9.5, 2.4, 24), m.sandstone, fx - 2, base + 1.2, bz);
  B.add(new THREE.SphereGeometry(1, 16, 12), m.sandstone, fx - 4, base + 4, bz, 0, 0, 0, 5, 3, 8.5);
  B.add(new THREE.CylinderGeometry(4.6, 6, 11, 18), m.sandstone, fx, base + 10.5, bz);
  for (const side of [-1, 1]) {
    B.add(CYL, m.sandstone, fx - 1.6, base + 10.5, bz + side * 6, 0.35, 0, side * 0.15, 2.4 * s, 9, 2.4 * s);
    B.add(new THREE.SphereGeometry(1.4, 10, 8), m.sandstone, fx - 4.4, base + 5.8, bz + side * 4.6);
  }
  B.add(new THREE.SphereGeometry(4.2, 20, 16), m.sandstone, fx - 0.4, base + 19.6, bz);
  B.add(new THREE.SphereGeometry(3.2, 16, 12), m.clayDark, fx + 0.2, base + 22.2, bz, 0, 0, 0, 1, 0.7, 1);
  for (const side of [-1, 1]) B.add(BOX, m.sandstone, fx + 0.4, base + 18.4, bz + side * 4.2, 0, 0, 0, 1.2, 4.2, 0.6);
  k.colliders.add({ kind: 'cyl', x: fx - 1, z: bz, r: 8, y0: base - 1, y1: base + 24 });
  // The pilgrims' stair down the cliff beside the Buddha, from the top to the water.
  const pts: [number, number][] = [];
  for (let d = 0; d <= 26; d += 2) pts.push([bx - 2 - d * 0.75, bz + 14 + d * 0.15]);
  stair(k, m.stone, pts, 2.2, top);
  // A small temple on the clifftop behind the head, where the incense burns.
  pavilion(B, { plinth: m.stone, post: m.lacquer, roof: m.tile, trim: m.gold }, bx + 6, top, bz, Math.PI / 2, 6, 5, 3);
  k.colliders.add({ kind: 'box', x: bx + 6, z: bz, hx: 4, hz: 3.5, yaw: 0, y0: top - 1, y1: top + 1 });
  B.add(new THREE.CylinderGeometry(0.6, 0.8, 1, 8), m.gold, bx - 6, top + 0.5, bz);
  k.avoid.push([bx, bz, 32]);
}

// --- The Li River: bamboo rafts, and cormorant fishermen's lamps on poles ---------------------------------
function buildRiver(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const r = rng(1501);
  for (let i = 0; i < 9; i++) {
    const z = -380 + i * 90 + r() * 30;
    const x = chinaRiverX(z) + (r() - 0.5) * 14;
    const yaw = Math.atan2(chinaRiverX(z + 1) - chinaRiverX(z - 1), 2) + (r() - 0.5) * 0.3;
    const y = C.waterLevel + 0.15;
    for (let j = -3; j <= 3; j++) B.add(CYL, m.bamboo, x + Math.cos(yaw) * j * 0.32, y, z - Math.sin(yaw) * j * 0.32, Math.PI / 2, yaw, 0, 0.3, 7, 0.3);
    B.add(CYL, m.bamboo, x, y + 1.6, z, 0, 0, 0, 0.08, 3.2, 0.08);
    B.add(new THREE.SphereGeometry(0.3, 8, 6), k.mats.glow, x, y + 3.3, z);
  }
}

// --- The Terracotta Army: rows of clay soldiers between earthen walls, horses and a chariot at the front ---
function buildPits(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [px, pz] = C.pits;
  const floor = C.pitFloor;
  const r = rng(1502);
  // Earth walls dividing the pit into corridors running east–west.
  for (let row = -2; row <= 2; row++) {
    if (row === 0) continue;
    const wz = pz + row * 6.2;
    block(k, m.earth, px, floor, wz, C.pitW * 2 - 6, 2.6, 1.2);
  }
  // The soldiers: ranks facing east, each a little different.
  for (let row = -2; row <= 2; row++) {
    const cz = pz + row * 6.2 + 3.1 * (row < 0 ? 1 : row > 0 ? -1 : 0);
    for (let col = 0; col < 22; col++) {
      const x = px - C.pitW + 6 + col * 2.8;
      for (const lane of [-1, 1]) {
        const z = cz + lane * 1.1 + (r() - 0.5) * 0.2;
        const h = 1.75 + r() * 0.1;
        B.add(new THREE.CylinderGeometry(0.32, 0.42, h * 0.7, 8), m.terracotta, x, floor + h * 0.35, z);
        B.add(new THREE.SphereGeometry(0.2, 8, 6), m.terracotta, x, floor + h * 0.82, z);
        B.add(BOX, m.clayDark, x, floor + h * 0.95, z, 0, 0, 0, 0.18, 0.12, 0.18);
        if (col % 4 === 0) B.add(CYL, m.clayDark, x + 0.3, floor + h * 0.6, z, 0, 0, 0, 0.05, 1.8, 0.05);
      }
    }
  }
  // Clay horses and a chariot at the head of the army.
  for (const dz of [-3, 3]) {
    const x = px + C.pitW - 6, z = pz + dz;
    B.add(BOX, m.terracotta, x, floor + 1.2, z, 0, 0, 0, 2.2, 1.0, 0.7);
    B.add(BOX, m.terracotta, x + 1.2, floor + 1.9, z, 0, 0, 0.6, 0.5, 1.2, 0.4);
    for (const [lx, lz] of [[-0.8, -0.25], [-0.8, 0.25], [0.8, -0.25], [0.8, 0.25]]) B.add(CYL, m.terracotta, x + lx, floor + 0.35, z + lz, 0, 0, 0, 0.18, 0.7, 0.18);
  }
  B.add(new THREE.TorusGeometry(0.9, 0.12, 6, 16), m.clayDark, px + C.pitW - 9, floor + 0.9, pz - 1.2, 0, 0, 0);
  B.add(new THREE.TorusGeometry(0.9, 0.12, 6, 16), m.clayDark, px + C.pitW - 9, floor + 0.9, pz + 1.2, 0, 0, 0);
  // A wooden walkway along the north edge, for the keeper.
  const wy = 5.2;
  B.add(BOX, m.dark, px, wy, pz - C.pitD - 2.5, 0, 0, 0, C.pitW * 2, 0.2, 2.4);
  k.avoid.push([px, pz, C.pitW + 8]);
}

// --- The Lishan mound and its spirit way of stone guardians -----------------------------------------------
function buildMound(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [mx, mz] = C.mound;
  const top = ground(mx, mz);
  // An altar and two cypresses on the summit.
  block(k, m.stone, mx, top, mz, 4, 1.2, 2.5);
  B.add(new THREE.CylinderGeometry(0.4, 0.6, 1.4, 8), m.gold, mx, top + 1.9, mz);
  // The spirit way: paired guardians, horses and lions, lining the path south from the mound.
  for (let i = 0; i < 6; i++) {
    const z = mz - 46 - i * 8;
    for (const side of [-1, 1]) {
      const x = mx + side * 5, y = ground(x, z);
      if (i % 2 === 0) {
        block(k, m.stone, x, y, z, 1.4, 0.6, 1.4);
        B.add(new THREE.CylinderGeometry(0.45, 0.6, 2.6, 8), m.stone, x, y + 1.9, z);
        B.add(new THREE.SphereGeometry(0.42, 8, 6), m.stone, x, y + 3.5, z);
      } else {
        B.add(BOX, m.stone, x, y + 1, z, 0, 0, 0, 1.0, 1.4, 2.2);
        B.add(BOX, m.stone, x, y + 2, z + 1, 0, 0, 0, 0.8, 0.9, 0.8);
        k.colliders.add({ kind: 'box', x, z, hx: 0.6, hz: 1.2, yaw: 0, y0: y - 1, y1: y + 2.4 });
      }
    }
  }
}

// --- The Dragon's Backbone: water standing in the flat paddies on every terrace ---------------------------
function buildTerraces(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [tx, tz] = C.terraces;
  const r = rng(1503);
  let placed = 0;
  for (let i = 0; i < 900 && placed < 140; i++) {
    const a = r() * TAU, d = 18 + r() * (C.terraceR - 24);
    const x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
    const y = ground(x, z);
    // Only where the step is flat: the riser edges stay dry.
    if (Math.abs(ground(x + 1.6, z) - y) > 0.06 || Math.abs(ground(x, z + 1.6) - y) > 0.06 || Math.abs(ground(x - 1.6, z) - y) > 0.06 || Math.abs(ground(x, z - 1.6) - y) > 0.06) continue;
    B.add(new THREE.CylinderGeometry(1.7, 1.7, 0.05, 10), m.paddy, x, y + 0.06, z);
    placed++;
  }
  // A few farmers' straw shelters on the slope.
  for (let i = 0; i < 4; i++) {
    const a = 0.8 + i * 1.5, d = 40 + i * 8;
    const x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d, y = ground(x, z);
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(CYL, m.bamboo, x + ox, y + 1, z + oz, 0, 0, 0, 0.12, 2, 0.12);
    B.add(eaveRoof(3, 3, 0.9, 0.4, 0.2), k.mats.thatch, x, y + 2, z);
  }
}

// --- The Yellow Mountain: a stone stair winding up to the summit pavilion and the welcoming pine ----------
function buildHuangshan(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [hx, hz] = C.huangshan;
  const top = C.huangTop;
  const r = rng(1504);
  // Granite pinnacles round the crown.
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = 16 + r() * 34;
    const x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d, y = ground(x, z);
    const h = 8 + r() * 14;
    B.add(roughen(new THREE.CylinderGeometry(1.2, 3 + r() * 2, h, 7), 0.15, 1510 + i, 0.05), m.granite, x, y + h / 2 - 1, z, 0, r() * TAU, 0);
    k.colliders.add({ kind: 'cyl', x, z, r: 3, y0: y - 1, y1: y + h });
  }
  // The pilgrims' stair: a spiral from the south foot up to the summit.
  const pts: [number, number][] = [];
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const rad = 120 * (1 - t) + 11 * t, ang = Math.PI + t * Math.PI * 1.6;
    pts.push([hx + Math.sin(ang) * rad, hz + Math.cos(ang) * rad]);
  }
  stair(k, m.granite, pts, 2.4, top);
  // The summit pavilion, with stone lanterns.
  pavilion(B, { plinth: m.stone, post: m.lacquer, roof: m.tile, trim: m.gold }, hx, top, hz, 0, 5, 5, 3, { tiers: 2 });
  k.colliders.add({ kind: 'box', x: hx, z: hz, hx: 3.5, hz: 3.5, yaw: 0, y0: top - 1, y1: top + 1 });
  for (const [ox, oz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) stoneLantern(B, m.stone, k.mats.glow, hx + ox, top, hz + oz, 0.9);
  // The welcoming pine: a crooked old pine leaning out over the stair with one long arm held out.
  const px = hx - 9, pz = hz - 4;
  B.add(new THREE.CylinderGeometry(0.4, 0.7, 6, 8), k.mats.wood, px, top + 3, pz, 0, 0, 0.25);
  B.add(new THREE.CylinderGeometry(0.25, 0.4, 7, 7), k.mats.wood, px - 3, top + 5, pz, 0, 0, 1.2);
  for (const [ox, oy, s] of [[0, 6.5, 2.2], [-5, 5.6, 2.6], [-2.5, 7.4, 1.8], [1.6, 5.8, 1.6]]) B.add(new THREE.SphereGeometry(1, 10, 6), k.mats.foliageDark, px + ox, top + oy, pz, 0, 0, 0, s * 1.4, s * 0.45, s);
  k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.8, y0: top - 1, y1: top + 6 });
  k.avoid.push([hx, hz, 16]);
}

// --- The Firecracker Court: red lanterns on poles, strings of firecrackers and a gateway ------------------
function buildCourt(k: ZoneKit, m: CMats): void {
  const B = k.batch;
  const [fx, fz] = C.field;
  const y = 4.5;
  // Paving.
  B.add(new THREE.CylinderGeometry(30, 30, 0.2, 40), m.stone, fx, y + 0.02, fz);
  // A paifang gateway at the south edge.
  for (const side of [-1, 1]) block(k, m.lacquer, fx + side * 5, y, fz - 31, 1, 7, 1);
  B.add(BOX, m.lacquer, fx, y + 6.4, fz - 31, 0, 0, 0, 12, 0.7, 1);
  B.add(eaveRoof(13, 2.2, 1.2, 0.8, 0.6), m.tile, fx, y + 7.2, fz - 31);
  B.add(BOX, m.gold, fx, y + 5.5, fz - 31.6, 0, 0, 0, 3.4, 1.0, 0.1);
  // Lantern poles round the court, and firecracker strings hanging from the tallest.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const x = fx + Math.sin(a) * 28, z = fz + Math.cos(a) * 28;
    if (z < fz - 24 && Math.abs(x - fx) < 8) continue;
    B.add(CYL, m.dark, x, y + 2.5, z, 0, 0, 0, 0.14, 5, 0.14);
    B.add(new THREE.SphereGeometry(0.55, 10, 8), m.lacquer, x, y + 4.6, z, 0, 0, 0, 1, 0.85, 1);
    B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.15, 10), m.gold, x, y + 5.1, z);
    if (i % 4 === 0) for (let j = 0; j < 8; j++) B.add(CYL, m.lacquer, x + 0.3, y + 4 - j * 0.42, z, 0, 0, 0, 0.12, 0.34, 0.12);
  }
}

function buildHorizon(k: ZoneKit): void {
  // Karst towers standing in rows into the haze in the west and south; green mountains to the north and east.
  const r = rng(1505);
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * 0.55 + r() * Math.PI * 1.0, d = 560 + r() * 160;
    const x = Math.sin(a) * d * HORIZON_SCALE, z = Math.cos(a) * d * HORIZON_SCALE;
    const h = 60 + r() * 70, w = 40 + r() * 40;
    k.farBatch.add(new THREE.CylinderGeometry(w * 0.35, w * 0.6, h, 9), k.mats.far(i % 2 ? 0x5a7a5a : 0x6a8a6a, 0.55), x, terrainHeight(x, z) + h / 2 - 8, z);
    k.farBatch.add(new THREE.SphereGeometry(w * 0.35, 9, 6), k.mats.far(i % 2 ? 0x5a7a5a : 0x6a8a6a, 0.55), x, terrainHeight(x, z) + h - 8, z);
  }
  const ranges: [number, number, number, number, number][] = [[200, 660, 80, 460, 151], [640, 100, 70, 420, 152], [560, -460, 60, 400, 153]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.4, h, seed, 5), k.mats.far(seed % 2 ? 0x5a6a5a : 0x6a7a6a, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
