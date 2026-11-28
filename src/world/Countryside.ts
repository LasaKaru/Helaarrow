import * as THREE from 'three';
import { toonUnique } from '../render/Materials';
import { GeoBatch } from './GeoBatch';
import { dagoba, hipRoof } from './zones/shapes';
import { stoneLantern, torii } from './zones/eastern';
import { prang } from './zones/khmer';
import { burmeseStupa } from './zones/burmese';
import type { ZoneKit } from './zones/kit';
import type { FoliageRule, Species } from './Foliage';
import { terrainHeight, roadDistance, ZoneId, MEADOWS } from '../../shared/terrain';
import { PLANTED, planCountryside, type Feature } from '../../shared/countryside';
import { MISSIONS } from '../../shared/missions';
import { campsFor, shrinesFor } from '../../shared/outposts';
import { loreFor, loreSpot } from '../../shared/lore';
import { CHAPTERS } from '../../shared/story';
import { BOUNTIES } from '../../shared/bounties';
import { ARCHERY } from '../../shared/archery';
import { SCROLLS } from '../../shared/scrolls';
import { HARBOUR } from '../../shared/harbour';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const CONE = new THREE.ConeGeometry(0.5, 1, 10);
const PYRAMID = new THREE.ConeGeometry(0.71, 1, 4, 1).rotateY(Math.PI / 4);
const ROCK = new THREE.DodecahedronGeometry(1, 0);
const BALL = new THREE.IcosahedronGeometry(0.5, 1);
const TAU = Math.PI * 2;
/** Countryside geometry is merged per 160 m cell, so off-screen cells drop out of the view. */
const CELL = 160;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tree species for groves, orchards and meadows, by land: [species, canopy, trunk]. */
const GROVES: Record<ZoneId, [Species, number, number][]> = {
  [ZoneId.Meadows]: [['inkTree', 0x2a2a2a, 0x1a1a1a], ['broadleaf', 0x8a8a86, 0x3a3a3a]],
  [ZoneId.Lanka]: [['banyan', 0x2f6a34, 0x6a5a48], ['broadleaf', 0x3a6a32, 0x5a4a3a], ['palm', 0x3f7a3a, 0x7a6248]],
  [ZoneId.Wonders]: [['olive', 0x7a8a5a, 0x5a4a3a], ['cypress', 0x24482a, 0x4a3a2a]],
  [ZoneId.Highlands]: [['cypress', 0x1e3a24, 0x5a3a2a], ['silverOak', 0x7a9a5a, 0xd8d4c8]],
  [ZoneId.Yamato]: [['pine', 0x24402a, 0x4a3a2e], ['sakura', 0xf2b8c8, 0x3a2a24], ['cypress', 0x1e3424, 0x5a3a2a]],
  [ZoneId.Joseon]: [['pine', 0x2a4a2e, 0x8a4a2a], ['maple', 0xc8401e, 0x3a2a1e]],
  [ZoneId.Anuradhapura]: [['banyan', 0x2f6a34, 0x7a6a58], ['broadleaf', 0x3a5a2a, 0x4a3a2a], ['palm', 0x4a7a3a, 0x7a6248]],
  [ZoneId.SilkRoad]: [['palm', 0x4a7a3a, 0x8a6a48], ['cypress', 0x4a6a2a, 0x8a7a5a]],
  [ZoneId.Angkor]: [['banyan', 0x1e4a24, 0x9a8a78], ['broadleaf', 0x2a5a2a, 0x5a4a3a], ['bamboo', 0x5a8a2a, 0x7a9a3a]],
  [ZoneId.Himalaya]: [['cypress', 0x1e3a2a, 0x4a3a2a], ['pine', 0x2a4a34, 0x5a4030]],
  [ZoneId.Margin]: [['inkTree', 0x2a2a2a, 0x1a1a1a], ['broadleaf', 0xb8b6b0, 0x5a5a58]],
  [ZoneId.Bagan]: [['palm', 0x3a5a2a, 0x6a5a44], ['banyan', 0x4a6a2a, 0x5a4a3a], ['broadleaf', 0x6a7a3a, 0x5a4a3a]],
  [ZoneId.Lankapura]: [['broadleaf', 0x2a5a2a, 0x4a3a2a], ['banyan', 0x2f6a34, 0x7a6a58], ['palm', 0x3a6a2a, 0x7a6248]],
  [ZoneId.Kandy]: [['broadleaf', 0x2f5a2a, 0x4a3a2a], ['silverOak', 0x5f8a58, 0x8a7a68], ['palm', 0x3f7a3a, 0x7a6248]],
  [ZoneId.China]: [['bamboo', 0x4a8a3a, 0x6a8a4a], ['pine', 0x2a4a2a, 0x4a3a2a], ['broadleaf', 0x3a6a2a, 0x5a4a3a]],
  [ZoneId.Rus]: [['pine', 0x2a4a2a, 0x4a3a2a], ['broadleaf', 0x4a6a2a, 0xe8e4dc], ['pine', 0x24442a, 0x4a3a2a]],
  [ZoneId.Amazon]: [['broadleaf', 0x2a6a2a, 0x5a4a3a], ['palm', 0x3a7a2a, 0x6a5a40], ['broadleaf', 0x3a7a32, 0x4a3a2a]],
  [ZoneId.Rhine]: [['pine', 0x1e3a24, 0x4a3a2a], ['broadleaf', 0x4a7a2a, 0x5a4a3a], ['pine', 0x24442a, 0x4a3a2a]],
  [ZoneId.Anatolia]: [['broadleaf', 0x7a8a3a, 0x6a5a44], ['pine', 0x3a5a2a, 0x5a4a3a], ['broadleaf', 0x8a9a4a, 0x7a6a50]],
  [ZoneId.Poland]: [['broadleaf', 0x4a7a2a, 0x5a4a3a], ['pine', 0x2a4a2a, 0x4a3a2a], ['broadleaf', 0x6a8a3a, 0x8a8a7a]],
  [ZoneId.France]: [['broadleaf', 0x5a8a3a, 0x5a4a3a], ['cypress', 0x2a4a2a, 0x4a3a2a], ['olive', 0x7a8a5a, 0x6a5a44]],
  [ZoneId.Mexico]: [['cypress', 0x3a5a2a, 0x5a4a3a], ['broadleaf', 0x5a7a2a, 0x5a4a3a], ['palm', 0x5a8a3a, 0x7a6a4a]],
  [ZoneId.Ayutthaya]: [['palm', 0x4a8a2a, 0x7a6a4a], ['banyan', 0x3a6a2a, 0x6a5a44], ['broadleaf', 0x4a7a2a, 0x5a4a3a]],
  [ZoneId.Nile]: [['palm', 0x5a8a2a, 0x7a6a4a], ['broadleaf', 0x5a7a2a, 0x6a5a44], ['bush', 0x7a8a3a, 0x6a5a44]],
  [ZoneId.Yala]: [['broadleaf', 0x5a6a2a, 0x5a4a3a], ['banyan', 0x4a6a2a, 0x6a5a48], ['palm', 0x4a7a32, 0x7a6248]],
};
/** Fruit-tree canopies (orchards) and wildflower colours (meadows). */
const FRUIT = [0x6a8a3a, 0x7a9a4a, 0x5a7a32];
const FLOWERS = [0xe0679a, 0xf2c22e, 0xf4efe4, 0x9a6ad8, 0xe0102f];

/** What the countryside built: its meshes and the trees and bushes for the foliage system to plant. */
export interface Countryside {
  group: THREE.Group;
  features: Feature[];
  plants: FoliageRule[];
  /** Tops of the cottage chimneys (W2): where their smoke rises from. */
  smokes: [number, number, number][];
}

/** Spots the countryside keeps clear of: mission givers and points, camps, shrines, lore, story goals, bounties, ranges (H7). */
function reserved(zone: ZoneId): [number, number, number][] {
  const out: [number, number, number][] = [];
  const m = MISSIONS[zone];
  for (const n of m.npcs) out.push([n.pos[0], n.pos[1], 6]);
  for (const ms of m.missions) for (const p of ms.points) out.push([p[0], p[1], 8]);
  for (const c of campsFor(zone)) out.push([c.x, c.z, 22]);
  for (const s of shrinesFor(zone)) out.push([s.x, s.z, 7]);
  for (const p of loreFor(zone)) {
    const [x, z] = loreSpot(p);
    out.push([x, z, 5]);
  }
  for (const ch of CHAPTERS) {
    if (ch.zone !== zone) continue;
    for (const st of ch.steps) {
      const g = st.goal as { x?: number; z?: number; radius?: number };
      if (typeof g.x === 'number' && typeof g.z === 'number') out.push([g.x, g.z, Math.max(10, g.radius ?? 0)]);
    }
  }
  for (const b of BOUNTIES[zone] ?? []) for (const mk of b.marks) out.push([mk.x, mk.z, 8]);
  for (const a of ARCHERY) if (a.zone === zone) {
    out.push([a.judge[0], a.judge[1], 10]);
    for (const t of a.targets) out.push([t.x, t.z, 6]);
  }
  for (const s of SCROLLS) if (s.zone === zone) out.push([s.at[0], s.at[1], 26]);
  if (zone === ZoneId.Lanka) out.push([HARBOUR.bell[0], HARBOUR.bell[1], 20]);
  if (zone === ZoneId.Meadows) out.push([MEADOWS.home[0], MEADOWS.home[1], 18]);
  return out;
}

/**
 * Countryside (H7): plans the land's open cells (shared/countryside.ts) and
 * builds each built feature in the land's own style, merged per cell.
 * Planted features come back as foliage rules with fixed spots.
 */
export function buildCountryside(k: ZoneKit, zone: ZoneId, dry: (x: number, z: number) => boolean): Countryside {
  const features = planCountryside(zone, {
    avoid: [...k.avoid, ...reserved(zone)],
    dry,
    roadDist: roadDistance,
    height: terrainHeight,
  });
  const batches = new Map<string, GeoBatch>();
  const batchAt = (x: number, z: number): GeoBatch => {
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let b = batches.get(key);
    if (!b) batches.set(key, (b = new GeoBatch()));
    return b;
  };
  const p = k.palette;
  const tone = (c: number, blend = 0.15): THREE.MeshToonMaterial => p.blend(toonUnique(c), c, 'stone', blend);
  const mats = {
    soil: tone(0x7a6248, 0.3), crop: tone(zone === ZoneId.Yamato || zone === ZoneId.Joseon || zone === ZoneId.Angkor || zone === ZoneId.Bagan || zone === ZoneId.Lankapura || zone === ZoneId.Kandy || zone === ZoneId.Lanka || zone === ZoneId.Anuradhapura ? 0x6a9a3a : 0xd8b84a, 0.15),
    hay: k.mats.thatch, cloth: tone(0xb5121b, 0.1), cloth2: tone(0x2a4aa8, 0.1), cloth3: tone(0xd8a83a, 0.1),
    wall: zone === ZoneId.SilkRoad || zone === ZoneId.Wonders ? k.mats.sandstone : zone === ZoneId.Highlands || zone === ZoneId.Himalaya ? k.mats.stone : k.mats.white,
    water: k.mats.water,
  };
  const plants = new Map<string, FoliageRule>();
  const plant = (species: Species, canopy: number, trunk: number, x: number, z: number, s: number): void => {
    const key = `${species}|${canopy}`;
    let rule = plants.get(key);
    if (!rule) plants.set(key, (rule = { species, count: 0, canopy, trunk, at: [] }));
    rule.at!.push([x, z, s]);
  };
  const smokes: [number, number, number][] = [];
  for (const f of features) {
    const r = rng(f.seed);
    if (PLANTED.has(f.kind)) {
      plantFeature(f, zone, r, plant);
      continue;
    }
    const B = batchAt(f.x, f.z);
    const b: Builder = { B, k, m: mats, r, zone, smokes };
    BUILDERS[f.kind]?.(b, f);
    k.avoid.push([f.x, f.z, f.r]);
  }
  const group = new THREE.Group();
  group.name = 'countryside';
  for (const b of batches.values()) group.add(b.build(true, true));
  return { group, features, plants: [...plants.values()], smokes };
}

function plantFeature(f: Feature, zone: ZoneId, r: () => number, plant: (s: Species, canopy: number, trunk: number, x: number, z: number, scale: number) => void): void {
  const kinds = GROVES[zone];
  if (f.kind === 'grove') {
    // A forest patch: trees on a loose grid with jitter, thinning toward the edge, bushes in the gaps.
    const spacing = 5.2;
    for (let x = -f.r; x <= f.r; x += spacing) {
      for (let z = -f.r; z <= f.r; z += spacing) {
        const jx = x + (r() - 0.5) * spacing * 0.8, jz = z + (r() - 0.5) * spacing * 0.8;
        const d = Math.hypot(jx, jz) / f.r;
        if (d > 1 || r() < d * d * 0.7) continue;
        const [sp, canopy, trunk] = kinds[r() < 0.7 ? 0 : 1 + Math.floor(r() * (kinds.length - 1))];
        plant(sp, canopy, trunk, f.x + jx, f.z + jz, 0.8 + r() * 0.6);
        if (r() < 0.35) plant('bush', 0x3a5a2e, 0x3a2a1e, f.x + jx + 2, f.z + jz + 1.5, 0.6 + r() * 0.6);
      }
    }
  } else if (f.kind === 'orchard') {
    // Rows of fruit trees.
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    const canopy = FRUIT[Math.floor(r() * FRUIT.length)];
    for (let a = -f.r; a <= f.r; a += 4.6) {
      for (let b = -f.r * 0.7; b <= f.r * 0.7; b += 4.6) {
        if (Math.hypot(a, b) > f.r) continue;
        plant('broadleaf', canopy, 0x5a4a3a, f.x + a * c + b * s, f.z - a * s + b * c, 0.45 + r() * 0.15);
      }
    }
  } else {
    // A meadow of wildflowers.
    const n = Math.round((f.r * f.r) / 5);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * f.r;
      plant('bush', FLOWERS[Math.floor(r() * FLOWERS.length)], 0x3a2a1e, f.x + Math.sin(a) * d, f.z + Math.cos(a) * d, 0.3 + r() * 0.25);
    }
  }
}

interface Builder {
  B: GeoBatch;
  k: ZoneKit;
  m: { soil: THREE.Material; crop: THREE.Material; hay: THREE.Material; cloth: THREE.Material; cloth2: THREE.Material; cloth3: THREE.Material; wall: THREE.Material; water: THREE.Material };
  r: () => number;
  zone: ZoneId;
  smokes: [number, number, number][];
}

/** Local frame of a feature: (lx, lz) → world (x, z). */
const frame = (f: Feature) => {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return (lx: number, lz: number): [number, number] => [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
};

function box(b: Builder, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, solid = false): void {
  b.B.add(BOX, mat, x, y, z, 0, yaw, 0, sx, sy, sz);
  if (solid) b.k.colliders.add({ kind: 'box', x, z, hx: sx / 2, hz: sz / 2, yaw, y0: y - sy / 2 - 1, y1: y + sy / 2 });
}

function fence(b: Builder, f: Feature, hw: number, hd: number): void {
  const w = frame(f);
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.round(len / 3));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const [x, z] = w(ax + (bx - ax) * t, az + (bz - az) * t);
      const y = terrainHeight(x, z);
      b.B.add(CYL, b.k.mats.wood, x, y + 0.55, z, 0, 0, 0, 0.14, 1.1, 0.14);
      // Rails to the next post (leave a gate gap on the first side).
      if (i === 0 && j === Math.floor(n / 2)) continue;
      const [x2, z2] = w(ax + (bx - ax) * ((j + 1) / n), az + (bz - az) * ((j + 1) / n));
      const y2 = terrainHeight(x2, z2);
      const seg = Math.hypot(x2 - x, z2 - z);
      const yaw = Math.atan2(x2 - x, z2 - z);
      const tilt = Math.atan2(y2 - y, seg);
      for (const h of [0.45, 0.85]) b.B.add(BOX, b.k.mats.wood, (x + x2) / 2, (y + y2) / 2 + h, (z + z2) / 2, -tilt, yaw, 0, 0.08, 0.1, seg);
    }
  }
}

function cropRows(b: Builder, f: Feature, hw: number, hd: number, cx = 0, cz = 0): void {
  const w = frame(f);
  const tea = b.zone === ZoneId.Lanka;
  for (let lz = -hd + 1; lz <= hd - 1; lz += 1.7) {
    for (let lx = -hw + 1; lx <= hw - 1; lx += 1.4) {
      const [x, z] = w(cx + lx, cz + lz);
      const y = terrainHeight(x, z);
      if (tea) b.B.add(BALL, b.k.mats.tea, x, y + 0.35, z, 0, 0, 0, 1.1, 0.8, 1.1);
      else b.B.add(BOX, b.m.crop, x, y + 0.3, z, 0, b.r() * TAU, 0, 0.5, 0.6 + b.r() * 0.3, 0.5);
    }
    // A strip of tilled earth under the row.
    const [x0, z0] = w(cx, cz + lz);
    b.B.add(BOX, b.m.soil, x0, terrainHeight(x0, z0) + 0.03, z0, 0, b.r() * 0 + f.yaw, 0, hw * 2 - 1, 0.08, 0.9);
  }
}

function haystack(b: Builder, x: number, z: number): void {
  const y = terrainHeight(x, z);
  b.B.add(CYL, b.m.hay, x, y + 0.8, z, 0, 0, 0, 2.2, 1.6, 2.2);
  b.B.add(CONE, b.m.hay, x, y + 2.2, z, 0, 0, 0, 2.4, 1.3, 2.4);
  b.k.colliders.add({ kind: 'cyl', x, z, r: 1.1, y0: y - 1, y1: y + 2.6 });
}

function cottage(b: Builder, f: Feature, lx: number, lz: number): void {
  const [x, z] = frame(f)(lx, lz);
  const wd = 6 + b.r() * 2, dp = 5 + b.r() * 1.5, ht = 3 + b.r() * 0.6;
  let lo = Infinity, hi = -Infinity;
  for (const [ox, oz] of [[0, 0], [wd / 2, dp / 2], [-wd / 2, dp / 2], [wd / 2, -dp / 2], [-wd / 2, -dp / 2]]) {
    const h = terrainHeight(x + ox, z + oz);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  const y = hi;
  // Plinth over the slope, walls, roof, door, windows and a chimney.
  box(b, b.k.mats.stone, x, (y + lo) / 2 - 0.4, z, wd + 0.5, y - lo + 0.9, dp + 0.5, f.yaw);
  box(b, b.m.wall, x, y + ht / 2, z, wd, ht, dp, f.yaw, true);
  const roofMat = b.zone === ZoneId.SilkRoad ? b.m.wall : b.zone === ZoneId.Yamato || b.zone === ZoneId.Joseon || b.zone === ZoneId.Himalaya ? b.k.mats.roof : b.k.mats.thatch;
  if (b.zone === ZoneId.SilkRoad) box(b, roofMat, x, y + ht + 0.2, z, wd + 0.3, 0.4, dp + 0.3, f.yaw);
  else b.B.add(hipRoof(wd, dp, 2.4, 0.5), roofMat, x, y + ht, z, 0, f.yaw, 0);
  const fw = frame({ ...f, x, z });
  const [dx, dz] = fw(0, dp / 2 + 0.02);
  box(b, b.k.mats.wood, dx, y + 1.05, dz, 1.1, 2.1, 0.1, f.yaw);
  for (const s of [-1, 1]) {
    const [wx, wz] = fw(s * wd * 0.3, dp / 2 + 0.02);
    box(b, b.k.mats.ink, wx, y + 1.9, wz, 0.8, 0.8, 0.08, f.yaw);
  }
  const [cx2, cz2] = fw(wd * 0.3, -dp * 0.2);
  box(b, b.k.mats.stone, cx2, y + ht + 1.6, cz2, 0.7, 2, 0.7, f.yaw);
  b.smokes.push([cx2, y + ht + 2.7, cz2]);
}

const BUILDERS: Partial<Record<Feature['kind'], (b: Builder, f: Feature) => void>> = {
  field(b, f) {
    const hw = f.r * 0.85, hd = f.r * 0.6;
    cropRows(b, f, hw, hd);
    fence(b, f, hw + 0.6, hd + 0.6);
    if (b.r() < 0.6) {
      // A scarecrow.
      const [x, z] = frame(f)(hw * 0.3, 0);
      const y = terrainHeight(x, z);
      b.B.add(CYL, b.k.mats.wood, x, y + 1.2, z, 0, 0, 0, 0.12, 2.4, 0.12);
      b.B.add(BOX, b.k.mats.wood, x, y + 1.8, z, 0, f.yaw, 0, 1.6, 0.1, 0.1);
      b.B.add(BOX, b.m.cloth3, x, y + 1.6, z, 0, f.yaw, 0, 0.6, 0.8, 0.3);
      b.B.add(BALL, b.m.hay, x, y + 2.45, z, 0, 0, 0, 0.5, 0.5, 0.5);
      b.B.add(CONE, b.k.mats.thatch, x, y + 2.8, z, 0, 0, 0, 0.8, 0.4, 0.8);
    }
  },
  farmstead(b, f) {
    cottage(b, f, -f.r * 0.35, -f.r * 0.25);
    cropRows(b, f, f.r * 0.4, f.r * 0.3, f.r * 0.35, f.r * 0.35);
    fence(b, { ...f, x: frame(f)(f.r * 0.35, f.r * 0.35)[0], z: frame(f)(f.r * 0.35, f.r * 0.35)[1] }, f.r * 0.45, f.r * 0.35);
    for (const [lx, lz] of [[f.r * 0.45, -f.r * 0.45], [f.r * 0.7, -f.r * 0.2]]) {
      const [x, z] = frame(f)(lx, lz);
      haystack(b, x, z);
    }
  },
  ruin(b, f) {
    // Broken walls round a square, a fallen column, rubble.
    const w = frame(f);
    const s = f.r * 0.7;
    for (let side = 0; side < 4; side++) {
      for (let i = -2; i <= 2; i++) {
        if (b.r() < 0.3) continue;
        const along = (i / 2.5) * s;
        const [lx, lz] = side === 0 ? [along, -s] : side === 1 ? [s, along] : side === 2 ? [-along, s] : [-s, -along];
        const [x, z] = w(lx, lz);
        const h = 0.8 + b.r() * 3.2;
        const y = terrainHeight(x, z);
        box(b, b.k.mats.stone, x, y + h / 2 - 0.3, z, side % 2 === 0 ? s * 0.42 : 0.9, h, side % 2 === 0 ? 0.9 : s * 0.42, f.yaw, true);
      }
    }
    const [cx, cz] = w(b.r() * 2 - 1, b.r() * 2 - 1);
    b.B.add(CYL, b.k.mats.stone, cx, terrainHeight(cx, cz) + 0.4, cz, Math.PI / 2, b.r() * TAU, 0, 0.8, 4.5, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = b.r() * TAU, d = b.r() * s;
      const [x, z] = w(Math.sin(a) * d, Math.cos(a) * d);
      b.B.add(ROCK, b.k.mats.stone, x, terrainHeight(x, z) + 0.15, z, b.r(), b.r() * TAU, 0, 0.4 + b.r() * 0.4, 0.3, 0.5);
    }
  },
  outcrop(b, f) {
    const w = frame(f);
    const n = 3 + Math.floor(b.r() * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + b.r(), d = i === 0 ? 0 : f.r * (0.4 + b.r() * 0.45);
      const [x, z] = w(Math.sin(a) * d, Math.cos(a) * d);
      const s = i === 0 ? 2.6 + b.r() * 1.6 : 1.1 + b.r() * 1.4;
      const y = terrainHeight(x, z);
      b.B.add(ROCK, b.k.mats.rock, x, y + s * 0.45, z, b.r(), b.r() * TAU, b.r() * 0.3, s * 1.2, s, s);
      b.k.colliders.add({ kind: 'cyl', x, z, r: s * 0.95, y0: y - 1, y1: y + s * 1.25 });
    }
  },
  camp(b, f) {
    // A traveller's camp: a tent or two, a fire ring, crates and log seats.
    const w = frame(f);
    const tents = 1 + (b.r() < 0.5 ? 1 : 0);
    for (let i = 0; i < tents; i++) {
      const [x, z] = w(i === 0 ? -2.6 : 2.8, i === 0 ? -1.5 : -2.2);
      const y = terrainHeight(x, z);
      b.B.add(PYRAMID, i === 0 ? b.m.cloth : b.m.cloth3, x, y + 1.3, z, 0, f.yaw + 0.3 * i, 0, 3.2, 2.6, 3.6);
      b.k.colliders.add({ kind: 'cyl', x, z, r: 1.5, y0: y - 1, y1: y + 2.4 });
    }
    const [fx, fz] = w(0, 1.6);
    const fy = terrainHeight(fx, fz);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      b.B.add(ROCK, b.k.mats.stoneDark, fx + Math.sin(a) * 0.75, fy + 0.1, fz + Math.cos(a) * 0.75, 0, a, 0, 0.22, 0.18, 0.22);
    }
    for (const a of [0.4, 2.0, 3.6]) b.B.add(CYL, b.k.mats.wood, fx, fy + 0.2, fz, Math.PI / 2.6, a, 0, 0.12, 1.2, 0.12);
    b.B.add(CONE, b.k.mats.glow, fx, fy + 0.4, fz, 0, 0, 0, 0.5, 0.7, 0.5);
    for (const [lx, lz] of [[-1.8, 2.8], [1.9, 2.9]]) {
      const [x, z] = w(lx, lz);
      b.B.add(CYL, b.k.mats.wood, x, terrainHeight(x, z) + 0.25, z, Math.PI / 2, f.yaw, 0, 0.45, 1.8, 0.45);
    }
    const [bx, bz] = w(3.4, 1.2);
    box(b, b.k.mats.wood, bx, terrainHeight(bx, bz) + 0.4, bz, 0.8, 0.8, 0.8, f.yaw + 0.3, true);
  },
  stones(b, f) {
    const w = frame(f);
    if (b.zone === ZoneId.Himalaya) {
      // Cairns and a line of prayer flags.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + b.r();
        const [x, z] = w(Math.sin(a) * f.r * 0.6, Math.cos(a) * f.r * 0.6);
        let y = terrainHeight(x, z);
        for (let s = 0; s < 5; s++) {
          const sz = 0.9 - s * 0.14;
          b.B.add(ROCK, b.k.mats.stone, x, y + sz * 0.35, z, 0, b.r() * TAU, 0, sz, sz * 0.5, sz);
          y += sz * 0.55;
        }
      }
      const colors = [b.m.cloth2, b.k.mats.white, b.m.cloth, b.k.mats.foliage, b.m.cloth3];
      const [ax, az] = w(-f.r * 0.6, 0), [bx2, bz2] = w(f.r * 0.6, 0);
      const ya = terrainHeight(ax, az) + 3, yb = terrainHeight(bx2, bz2) + 3;
      b.B.add(CYL, b.k.mats.wood, ax, ya - 1.5, az, 0, 0, 0, 0.1, 3, 0.1);
      b.B.add(CYL, b.k.mats.wood, bx2, yb - 1.5, bz2, 0, 0, 0, 0.1, 3, 0.1);
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        b.B.add(BOX, colors[i % colors.length], ax + (bx2 - ax) * t, ya + (yb - ya) * t - Math.sin(t * Math.PI) * 0.5 - 0.25, az + (bz2 - az) * t, 0, f.yaw, 0, 0.5, 0.45, 0.04);
      }
      return;
    }
    // A ring of standing stones round a low altar.
    const mat = b.zone === ZoneId.Margin ? b.k.mats.ink : b.k.mats.stone;
    const n = 7 + Math.floor(b.r() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const [x, z] = w(Math.sin(a) * f.r * 0.75, Math.cos(a) * f.r * 0.75);
      const h = 2.2 + b.r() * 1.6;
      const y = terrainHeight(x, z);
      b.B.add(BOX, mat, x, y + h / 2 - 0.3, z, (b.r() - 0.5) * 0.15, a, (b.r() - 0.5) * 0.15, 0.9, h, 0.55);
      b.k.colliders.add({ kind: 'cyl', x, z, r: 0.5, y0: y - 1, y1: y + h - 0.3 });
    }
    box(b, mat, f.x, terrainHeight(f.x, f.z) + 0.3, f.z, 2.2, 0.6, 1.2, f.yaw, true);
  },
  wayshrine(b, f) {
    const x = f.x, z = f.z, y = terrainHeight(x, z);
    const B = b.B, k = b.k;
    box(b, k.mats.stone, x, y + 0.25, z, 2.2, 0.7, 2.2, f.yaw, true);
    const top = y + 0.6;
    switch (b.zone) {
      case ZoneId.Lanka: case ZoneId.Anuradhapura: case ZoneId.Lankapura: case ZoneId.Kandy: case ZoneId.Yala:
        dagoba(0.8).forEach((g, i) => B.add(g, i === 3 ? k.mats.gold : k.mats.white, x, top, z));
        break;
      case ZoneId.Himalaya:
        dagoba(0.8).forEach((g, i) => B.add(g, i === 3 ? k.mats.gold : k.mats.white, x, top, z));
        break;
      case ZoneId.Bagan:
        burmeseStupa(0.8, 2).forEach((g, i) => B.add(g, i < 2 ? k.mats.white : k.mats.gold, x, top, z));
        break;
      case ZoneId.Yamato:
        torii(B, b.m.cloth, k.mats.ink, x, y, z + 1.6, f.yaw, 2.4, 3, true);
        stoneLantern(B, k.mats.stone, k.mats.glow, x, top, z, 0.8);
        break;
      case ZoneId.Joseon:
        stoneLantern(B, k.mats.stone, k.mats.glow, x - 0.5, top, z, 0.7);
        for (const s of [-1, 1]) B.add(CYL, k.mats.wood, x + s * 1.6, y + 1.3, z + 1.2, 0, 0, 0, 0.35, 2.6, 0.35);
        break;
      case ZoneId.Angkor:
        B.add(prang(0.7, 2.6, 4), k.mats.sandstone, x, top, z);
        break;
      case ZoneId.SilkRoad: {
        box(b, b.m.wall, x, top + 0.8, z, 1.6, 1.6, 1.6, f.yaw);
        const dome = new THREE.SphereGeometry(0.8, 12, 6, 0, TAU, 0, Math.PI / 2);
        B.add(dome, b.k.mats.white, x, top + 1.6, z);
        break;
      }
      case ZoneId.Margin:
        B.add(PYRAMID, k.mats.ink, x, top + 1.4, z, 0, f.yaw, 0, 0.7, 2.8, 0.7);
        break;
      default:
        // A wayside pillar with a little roof and a lantern niche.
        box(b, k.mats.stone, x, top + 0.9, z, 0.6, 1.8, 0.6, f.yaw);
        B.add(hipRoof(0.9, 0.9, 0.5, 0.15), k.mats.roof, x, top + 1.8, z, 0, f.yaw, 0);
        B.add(BOX, k.mats.glow, x, top + 1.35, z, 0, f.yaw, 0, 0.25, 0.25, 0.62);
    }
  },
  well(b, f) {
    const x = f.x, z = f.z, y = terrainHeight(x, z);
    b.B.add(CYL, b.k.mats.stone, x, y + 0.45, z, 0, 0, 0, 1.8, 0.9, 1.8);
    b.B.add(CYL, b.m.water, x, y + 0.8, z, 0, 0, 0, 1.3, 0.05, 1.3);
    b.k.colliders.add({ kind: 'cyl', x, z, r: 0.95, y0: y - 1, y1: y + 0.9 });
    const fw = frame(f);
    for (const s of [-1, 1]) {
      const [px, pz] = fw(s * 0.95, 0);
      b.B.add(BOX, b.k.mats.wood, px, y + 1.4, pz, 0, f.yaw, 0, 0.14, 2, 0.14);
    }
    b.B.add(BOX, b.k.mats.wood, x, y + 2.35, z, 0, f.yaw, 0, 2.2, 0.12, 0.12);
    b.B.add(hipRoof(1.6, 1.0, 0.7, 0.2), b.k.mats.thatch, x, y + 2.45, z, 0, f.yaw, 0);
    b.B.add(CYL, b.k.mats.wood, x, y + 1.6, z, 0, 0, 0, 0.35, 0.35, 0.35);
  },
  logs(b, f) {
    const w = frame(f);
    for (let i = 0; i < 3; i++) {
      const [x, z] = w((b.r() - 0.5) * f.r, (b.r() - 0.5) * f.r);
      const len = 3 + b.r() * 4;
      const rad = 0.3 + b.r() * 0.3;
      const yaw = b.r() * TAU;
      const y = terrainHeight(x, z);
      b.B.add(CYL, b.k.mats.wood, x, y + rad * 0.8, z, Math.PI / 2, yaw, 0, rad * 2, len, rad * 2);
      b.k.colliders.add({ kind: 'box', x, z, hx: rad, hz: len / 2, yaw, y0: y - 1, y1: y + rad * 1.6 });
    }
    const [sx, sz] = w(f.r * 0.5, -f.r * 0.3);
    b.B.add(CYL, b.k.mats.wood, sx, terrainHeight(sx, sz) + 0.3, sz, 0, 0, 0, 0.9, 0.6, 0.9);
  },
};
