import * as THREE from 'three';
import { burmeseStupa } from './zones/burmese';
import { toonUnique } from '../render/Materials';
import { villageHeight, type VillageDef } from '../../shared/terrain';
import { HOUSES } from '../../shared/townlife';
import type { ZoneKit } from './zones/kit';
import { eaveRoof, ridge, stoneLantern, torii } from './zones/eastern';
import { dagoba, hipRoof } from './zones/shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const TAU = Math.PI * 2;

/** What the game needs about a built village (villagers, map, missions). */
export interface VillageInfo {
  def: VillageDef;
  y: number;
  /** Where villagers stand: x, z, facing, and what they are doing there. */
  spots: { x: number; z: number; yaw: number; kind: 'door' | 'field' | 'well' | 'chat' }[];
  /** Every house (W2): its centre and which way its front faces, for chimney smoke and washing lines. */
  houses: { x: number; z: number; yaw: number }[];
}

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

/** A triangular prism roof (gassho-zukuri): ridge along local X, span d, height h. */
function aFrame(w: number, d: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * A village (README §12.8): houses round a centre (a shrine and well in
 * Japan, a great tree and jar terrace in Korea, a Bo tree shrine and a
 * well sweep in Lanka), fields and drying racks outside the ring, fences,
 * and spots where villagers live their day.
 */
export function buildVillage(k: ZoneKit, def: VillageDef): VillageInfo {
  // Bagan villages (Act IX) are bamboo houses on stilts like the Khmer ones — with a nat shrine, a whitewashed stupa and toddy palms.
  if (def.style === 'bagan') {
    const info = buildVillage(k, { ...def, style: 'stilt' });
    const y = villageHeight(def.key);
    const white = k.palette.blend(toonUnique(0xf2ece0), 0xf2ece0, 'stone', 0.12);
    const [sx, sz] = [def.x - def.r * 0.45, def.z + def.r * 0.4];
    burmeseStupa(1.6, 2).forEach((g, i) => k.batch.add(g, i < 2 ? white : k.mats.gold, sx, y, sz));
    k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 1.9, y0: y - 1, y1: y + 4 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4, d = def.r + 3 + (i % 2) * 4;
      const px = def.x + Math.sin(a) * d, pz = def.z + Math.cos(a) * d, ph = 9 + (i % 3) * 1.5;
      k.batch.add(new THREE.CylinderGeometry(0.18, 0.28, ph, 7), k.mats.wood, px, y + ph / 2, pz);
      for (let f = 0; f < 7; f++) {
        const fa = (f / 7) * Math.PI * 2;
        k.batch.add(new THREE.ConeGeometry(0.28, 2.6, 4), k.mats.foliageDark, px + Math.sin(fa) * 1.1, y + ph + 0.1, pz + Math.cos(fa) * 1.1, Math.PI / 2 - 0.5, fa, 0);
      }
      k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.3, y0: y - 1, y1: y + ph });
    }
    return { ...info, def };
  }
  const y = villageHeight(def.key);
  const B = k.batch;
  const p = k.palette;
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => p.blend(toonUnique(c), c, 'stone', b);
  const japanese = def.style === 'gassho' || def.style === 'minka';
  const lanka = def.style === 'gama' || def.style === 'stilt';
  const steppe = def.style === 'yurt' || def.style === 'adobe';
  const himal = def.style === 'stone' || def.style === 'tent';
  const m = {
    thatch: k.mats.thatch, wood: t(0x4a3020, 0.08), woodLight: t(0x8a6a44, 0.1), plaster: t(0xf0e8d8, 0.12), mud: t(0xb89a6a, 0.15),
    tile: t(0x3c4046, 0.15), stone: t(0x9a968e, 0.3), lacquer: t(0xc8321e, 0.06), black: t(0x1e1a18, 0.05), jar: t(0x5a3420, 0.1),
    pepper: t(0xc8281e, 0.05), green: t(0x4a7a2e, 0.15), water: k.mats.water, paper: t(0xf4f0e6, 0.08), redTile: t(0xa8452e, 0.15), blue: t(0x5a8ab8, 0.08),
  };
  const r = rng(def.key.length * 131 + Math.round(def.x * 7 - def.z * 3));
  const info: VillageInfo = { def, y, spots: [], houses: [] };
  const { x: cx, z: cz } = def;
  k.avoid.push([cx, cz, def.r + 4]);

  // --- The centre --------------------------------------------------------------------------
  if (himal) {
    // A small white chorten, a mani-stone cairn, and a tall pole of prayer flags (and a fire ring in the nomad camp).
    B.add(BOX, m.plaster, cx + 3, y + 0.6, cz - 2, 0, 0, 0, 2.2, 1.2, 2.2);
    B.add(new THREE.SphereGeometry(0.9, 12, 8, 0, TAU, 0, Math.PI / 2), m.plaster, cx + 3, y + 1.2, cz - 2, 0, 0, 0, 1, 1.2, 1);
    B.add(new THREE.ConeGeometry(0.28, 1.4, 8), k.mats.gold, cx + 3, y + 2.9, cz - 2);
    k.colliders.add({ kind: 'box', x: cx + 3, z: cz - 2, hx: 1.1, hz: 1.1, yaw: 0, y0: y - 1, y1: y + 2.2 });
    for (let j = 0; j < 14; j++) B.add(new THREE.DodecahedronGeometry(0.35 + (j % 3) * 0.1, 0), m.stone, cx - 3 + (j % 4) * 0.6, y + 0.3 + Math.floor(j / 4) * 0.4, cz + 2 + (j % 2) * 0.4);
    B.add(CYL, m.wood, cx, y + 4, cz, 0, 0, 0, 0.14, 8, 0.14);
    const flagCols = [0x2a4aa8, 0xf4f0e6, 0xc8281e, 0x3a8a3a, 0xf2c22e].map((c) => t(c, 0.05));
    for (let j = 0; j < 5; j++) B.add(BOX, flagCols[j], cx + 0.3, y + 7.4 - j * 0.9, cz, 0, 0, 0, 0.6, 0.8, 0.03);
    // Lines of prayer flags from the pole out to the houses.
    for (let l = 0; l < 3; l++) {
      const a = (l / 3) * TAU + 0.6, ex = cx + Math.sin(a) * def.r * 0.6, ez = cz + Math.cos(a) * def.r * 0.6;
      for (let j = 1; j < 12; j++) {
        const f2 = j / 12;
        B.add(BOX, flagCols[j % 5], cx + (ex - cx) * f2, y + 7.6 - f2 * 4.5 - Math.sin(f2 * Math.PI) * 0.8, cz + (ez - cz) * f2, 0, a + Math.PI / 2, 0, 0.35, 0.4, 0.02);
      }
    }
    k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 0.2, y0: y - 1, y1: y + 8 });
    if (def.style === 'tent') {
      for (let j = 0; j < 9; j++) B.add(new THREE.DodecahedronGeometry(0.3, 0), m.stone, cx - 4 + Math.sin((j / 9) * TAU) * 1, y + 0.2, cz - 3 + Math.cos((j / 9) * TAU) * 1);
      B.add(new THREE.ConeGeometry(0.35, 0.7, 6), k.mats.glow, cx - 4, y + 0.35, cz - 3);
    }
    info.spots.push({ x: cx - 2, z: cz + 3.4, yaw: Math.PI, kind: 'well' });
  } else if (steppe) {
    if (def.style === 'yurt') {
      // A fire ring with a cooking pot, and the tug: a tall standard hung with horse-hair.
      for (let j = 0; j < 9; j++) B.add(new THREE.DodecahedronGeometry(0.3, 0), m.stone, cx + Math.sin((j / 9) * TAU) * 1.1, y + 0.2, cz + Math.cos((j / 9) * TAU) * 1.1);
      B.add(new THREE.ConeGeometry(0.4, 0.8, 6), k.mats.glow, cx, y + 0.4, cz);
      B.add(new THREE.SphereGeometry(0.45, 10, 8, 0, TAU, Math.PI / 2, Math.PI / 2), m.black, cx, y + 1.1, cz);
      for (const a of [0, 2.1, 4.2]) B.add(CYL, m.wood, cx + Math.sin(a) * 0.6, y + 0.8, cz + Math.cos(a) * 0.6, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35, 0.06, 1.8, 0.06);
      B.add(CYL, m.wood, cx + 3.4, y + 3.6, cz - 2, 0, 0, 0, 0.12, 7.2, 0.12);
      B.add(new THREE.ConeGeometry(0.45, 1.6, 8), m.black, cx + 3.4, y + 6.4, cz - 2, Math.PI, 0, 0);
      B.add(new THREE.ConeGeometry(0.1, 0.5, 6), k.mats.gold, cx + 3.4, y + 7.4, cz - 2);
      k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.3, y0: y - 1, y1: y + 0.5 });
      k.colliders.add({ kind: 'cyl', x: cx + 3.4, z: cz - 2, r: 0.2, y0: y - 1, y1: y + 7 });
    } else {
      // A shaduf well with its counterweighted sweep, a great mulberry tree and a clay tandir oven.
      B.add(new THREE.CylinderGeometry(1, 1, 0.9, 12, 1, true), m.mud, cx - 4, y + 0.45, cz + 2.5);
      B.add(CYL, m.wood, cx - 5.6, y + 1.3, cz + 2.5, 0, 0, 0, 0.16, 2.6, 0.16);
      B.add(CYL, m.wood, cx - 4.6, y + 2.6, cz + 2.5, 0, 0, 1.2, 0.1, 5.4, 0.1);
      B.add(new THREE.SphereGeometry(0.45, 8, 6), m.stone, cx - 7.1, y + 1.9, cz + 2.5);
      k.colliders.add({ kind: 'cyl', x: cx - 4, z: cz + 2.5, r: 1.05, y0: y - 1, y1: y + 0.9 });
      B.add(new THREE.CylinderGeometry(0.6, 0.9, 4.4, 10), m.wood, cx + 2, y + 2.2, cz - 2);
      for (const [dx, dy, dz, rr] of [[0, 6, 0, 3], [2, 5.2, 1, 2.2], [-1.8, 5.4, -1, 2.3]] as const) B.add(new THREE.IcosahedronGeometry(rr, 1), k.mats.foliage, cx + 2 + dx, y + dy, cz - 2 + dz, 0, 0, 0, 1, 0.8, 1);
      k.colliders.add({ kind: 'cyl', x: cx + 2, z: cz - 2, r: 0.9, y0: y - 1, y1: y + 4.4 });
      B.add(new THREE.SphereGeometry(0.9, 12, 8, 0, TAU, 0, Math.PI / 2), m.mud, cx + 4.5, y + 0.4, cz + 2, 0, 0, 0, 1, 1.3, 1);
      B.add(BOX, m.mud, cx + 4.5, y + 0.2, cz + 2, 0, 0, 0, 2, 0.4, 2);
      k.colliders.add({ kind: 'cyl', x: cx + 4.5, z: cz + 2, r: 1, y0: y - 1, y1: y + 1.5 });
    }
    info.spots.push({ x: cx - 2.4, z: cz + 2.5, yaw: Math.PI / 2, kind: 'well' });
  } else if (def.style === 'stilt') {
    // A spirit house (neak ta) on a pole with offerings, a rain-water jar terrace and a great tamarind.
    B.add(CYL, m.wood, cx + 3, y + 0.9, cz - 2, 0, 0, 0, 0.16, 1.8, 0.16);
    B.add(BOX, m.lacquer, cx + 3, y + 2.1, cz - 2, 0, 0, 0, 1, 0.8, 0.8);
    B.add(eaveRoof(1, 0.8, 0.6, 0.35, 0.4, 3), k.mats.gold, cx + 3, y + 2.5, cz - 2);
    k.colliders.add({ kind: 'cyl', x: cx + 3, z: cz - 2, r: 0.4, y0: y - 1, y1: y + 2.6 });
    B.add(new THREE.CylinderGeometry(0.8, 1.2, 5, 10), m.wood, cx, y + 2.5, cz);
    for (const [dx, dy, dz, rr] of [[0, 7, 0, 3.4], [2.4, 6, 1.2, 2.5], [-2.2, 6.2, -1.3, 2.6]] as const) B.add(new THREE.IcosahedronGeometry(rr, 1), k.mats.foliageDark, cx + dx, y + dy, cz + dz, 0, 0, 0, 1, 0.75, 1);
    k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.2, y0: y - 1, y1: y + 5 });
    for (let j = 0; j < 5; j++) {
      B.add(new THREE.SphereGeometry(0.6, 10, 8), m.jar, cx - 5 + j * 1.3, y + 0.7, cz + 3, 0, 0, 0, 1, 1.25, 1);
      B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 10), m.jar, cx - 5 + j * 1.3, y + 1.4, cz + 3);
    }
    k.colliders.add({ kind: 'box', x: cx - 2.4, z: cz + 3, hx: 3.4, hz: 0.7, yaw: 0, y0: y - 1, y1: y + 1.4 });
    info.spots.push({ x: cx - 2.4, z: cz + 4.4, yaw: Math.PI, kind: 'well' });
  } else if (lanka) {
    // A bodhighara: the village Bo tree on a white-washed platform, a little dagoba, and a well with a sweep pole.
    B.add(new THREE.CylinderGeometry(3.2, 3.4, 0.9, 16), m.plaster, cx, y + 0.45, cz);
    B.add(new THREE.CylinderGeometry(0.8, 1.2, 5, 10), m.wood, cx, y + 3.4, cz);
    for (const [dx, dy, dz, rr] of [[0, 8, 0, 3.6], [2.6, 6.8, 1.2, 2.6], [-2.4, 7, -1.4, 2.7], [0.8, 9.6, -1, 2.2], [-1, 6.4, 2.4, 2.2]] as const) B.add(new THREE.IcosahedronGeometry(rr, 1), k.mats.foliage, cx + dx, y + dy, cz + dz, 0, 0, 0, 1, 0.75, 1);
    // Prayer flags strung from the tree (blue, yellow, red, white, saffron).
    const flags = [0x2a4aa8, 0xf2c22e, 0xc8281e, 0xf4f0e6, 0xe8902a].map((c) => t(c, 0.05));
    for (let j = 0; j < 15; j++) B.add(BOX, flags[j % 5], cx - 3 + j * 0.5, y + 4.6 - Math.sin((j / 14) * Math.PI) * 0.6, cz + 3.2, 0, 0, 0, 0.3, 0.4, 0.02);
    k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 3.3, y0: y - 1, y1: y + 0.9 });
    dagoba(1.1).forEach((g, i) => B.add(g, i === 3 ? k.mats.gold : k.mats.white, cx + 4.6, y, cz - 3));
    k.colliders.add({ kind: 'cyl', x: cx + 4.6, z: cz - 3, r: 1.4, y0: y - 1, y1: y + 2.6 });
    const wx = cx - 5, wz = cz + 3;
    B.add(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 12, 1, true), m.stone, wx, y + 0.4, wz);
    B.add(CYL, m.wood, wx - 1.6, y + 1.3, wz, 0, 0, 0, 0.18, 2.6, 0.18);
    B.add(CYL, m.wood, wx - 0.4, y + 2.7, wz, 0, 0, 1.1, 0.1, 5, 0.1);
    k.colliders.add({ kind: 'cyl', x: wx, z: wz, r: 1, y0: y - 1, y1: y + 0.8 });
    info.spots.push({ x: wx + 1.6, z: wz, yaw: -Math.PI / 2, kind: 'well' });
  } else if (japanese) {
    // A village shrine: a torii, a small hokora on stone, a stone lantern and a well with a bucket.
    torii(B, m.lacquer, m.black, cx, y, cz - 3.5, 0, 2.8, 3.4, true);
    for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: cx + s * 1.4, z: cz - 3.5, r: 0.25, y0: y - 1, y1: y + 3.4 });
    B.add(BOX, m.stone, cx, y + 0.4, cz, 0, 0, 0, 2.4, 0.8, 2);
    B.add(BOX, m.wood, cx, y + 1.5, cz, 0, 0, 0, 1.4, 1.4, 1.2);
    B.add(eaveRoof(1.4, 1.2, 0.7, 0.45, 0.2, 3), m.thatch, cx, y + 2.2, cz);
    k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 1.2, hz: 1, yaw: 0, y0: y - 1, y1: y + 2.3 });
    stoneLantern(B, m.stone, k.mats.glow, cx + 2.6, y, cz - 1.5, 0.9);
    const wx = cx - 4, wz = cz + 2.5;
    B.add(new THREE.CylinderGeometry(0.9, 0.9, 0.9, 12, 1, true), m.stone, wx, y + 0.45, wz);
    for (const s of [-1, 1]) B.add(BOX, m.wood, wx + s * 0.9, y + 1.2, wz, 0, 0, 0, 0.12, 2.4, 0.12);
    B.add(BOX, m.wood, wx, y + 2.4, wz, 0, 0, 0, 2, 0.12, 0.12);
    k.colliders.add({ kind: 'cyl', x: wx, z: wz, r: 1, y0: y - 1, y1: y + 0.9 });
    info.spots.push({ x: wx + 1.6, z: wz, yaw: -Math.PI / 2, kind: 'well' });
  } else {
    // A great zelkova tree with a straw rope, a sotdae bird pole, and the jangdokdae jar terrace.
    B.add(new THREE.CylinderGeometry(0.7, 1.1, 5, 10), m.wood, cx, y + 2.5, cz);
    for (const [dx, dy, dz, rr] of [[0, 7.2, 0, 3.4], [2.2, 6.2, 1, 2.4], [-2, 6.4, -1.2, 2.5], [0.6, 8.6, -0.8, 2]] as const) B.add(new THREE.IcosahedronGeometry(rr, 1), k.mats.foliage, cx + dx, y + dy, cz + dz, 0, 0, 0, 1, 0.75, 1);
    B.add(new THREE.TorusGeometry(0.95, 0.06, 4, 16), m.thatch, cx, y + 1.6, cz, Math.PI / 2, 0, 0);
    k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.1, y0: y - 1, y1: y + 5 });
    B.add(CYL, m.wood, cx + 3, y + 3.5, cz - 2, 0, 0, 0, 0.12, 7, 0.12);
    B.add(new THREE.ConeGeometry(0.18, 0.6, 6), m.wood, cx + 3, y + 7.2, cz - 2, 0, 0, Math.PI / 2);
    const jx = cx - 5, jz = cz + 3;
    B.add(BOX, m.stone, jx, y + 0.3, jz, 0, 0.3, 0, 4.4, 0.6, 2.6);
    for (let i = 0; i < 9; i++) {
      const ox = jx - 1.6 + (i % 3) * 1.4 + (r() - 0.5) * 0.3, oz = jz - 0.8 + Math.floor(i / 3) * 0.8;
      const s = 0.8 + r() * 0.5;
      B.add(new THREE.SphereGeometry(0.45 * s, 10, 8), m.jar, ox, y + 0.6 + 0.4 * s, oz, 0, 0, 0, 1, 1.25, 1);
      B.add(new THREE.CylinderGeometry(0.3 * s, 0.3 * s, 0.1, 10), m.jar, ox, y + 0.6 + 0.92 * s, oz);
    }
    k.colliders.add({ kind: 'box', x: jx, z: jz, hx: 2.2, hz: 1.3, yaw: 0.3, y0: y - 1, y1: y + 1.4 });
    info.spots.push({ x: jx, z: jz - 2.2, yaw: 0, kind: 'well' });
  }
  info.spots.push({ x: cx + 2, z: cz + 3.4, yaw: Math.PI, kind: 'chat' }, { x: cx + 2.6, z: cz + 2.4, yaw: -Math.PI / 2, kind: 'chat' });

  // --- Houses round the centre ----------------------------------------------------------------
  const n = def.houses;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.35 + (r() - 0.5) * 0.25;
    const rad = def.r * ((def.style === 'gassho' ? 0.78 : 0.62) + r() * 0.1);
    const hx = cx + Math.sin(a) * rad, hz = cz + Math.cos(a) * rad;
    const yaw = a + Math.PI; // front faces the centre
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx: number, lz: number): [number, number] => [hx + lx * c + lz * s, hz - lx * s + lz * c];
    const add = (mat: THREE.Material, lx: number, yy: number, lz: number, sx: number, sy: number, sz: number): void => {
      const [x, z] = at(lx, lz);
      B.add(BOX, mat, x, yy, z, 0, yaw, 0, sx, sy, sz);
    };
    const [dx, dz] = at(0, 4.6);
    info.spots.push({ x: dx, z: dz, yaw, kind: 'door' });
    info.houses.push({ x: hx, z: hz, yaw });
    // A chimney stack where the style builds one (W2); the smoke itself is the game's.
    const shape = HOUSES[def.style];
    if (shape.stack) add(def.style === 'adobe' || def.style === 'mas' ? m.mud : m.stone, shape.smoke[0], y + shape.smoke[1] - shape.stack / 2, shape.smoke[2], 0.7, shape.stack, 0.7);
    if (def.style === 'gassho') {
      // Gassho-zukuri: hands joined in prayer — a huge steep thatch roof over a low timber frame.
      const w = 7, d = 10;
      add(m.wood, 0, y + 1.2, 0, w, 2.4, d);
      add(m.paper, 0, y + 1.2, d / 2 + 0.05, w * 0.7, 1.6, 0.05);
      for (let j = -2; j <= 2; j++) add(m.black, j * 1.2, y + 1.2, d / 2 + 0.08, 0.08, 1.6, 0.05);
      B.add(aFrame(w + 1.4, d + 1.6, 8), m.thatch, ...pos3(at(0, 0), y + 2.3), 0, yaw + Math.PI / 2, 0);
      for (const sz of [-1, 1]) {
        add(m.wood, 0, y + 4.8, sz * (w / 2 + 0.72), 2.6, 3.6, 0.1);
        add(m.paper, 0, y + 4.6, sz * (w / 2 + 0.75), 1.4, 1, 0.05);
      }
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + 6);
    } else if (def.style === 'minka') {
      // Minka: plaster and timber under a hipped thatch roof with a smoke ridge.
      const w = 8, d = 6;
      add(m.plaster, 0, y + 1.4, 0, w, 2.8, d);
      for (const lx of [-w / 2, -w / 4, 0, w / 4, w / 2]) add(m.wood, lx, y + 1.4, d / 2 + 0.04, 0.2, 2.8, 0.08);
      add(m.wood, 0, y + 2.75, d / 2 + 0.06, w, 0.18, 0.08);
      add(m.paper, -w * 0.25, y + 1.3, d / 2 + 0.06, 2.2, 1.6, 0.04);
      add(m.wood, w * 0.2, y + 1.1, d / 2 + 0.06, 1.4, 2.2, 0.05);
      B.add(eaveRoof(w, d, 3.2, 1.1, 0.15), m.thatch, ...pos3(at(0, 0), y + 2.8), 0, yaw, 0);
      ridge(B, m.wood, ...pos3(at(0, 0), y + 5.9), yaw, w - d + 1.2, 0.2);
      // A veranda (engawa) along the front.
      add(m.woodLight, 0, y + 0.45, d / 2 + 0.7, w, 0.12, 1.2);
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + 3.8);
    } else if (def.style === 'choga') {
      // Choga-jip: low mud walls, a round thatch roof bound with straw rope, inside a stone wall.
      const w = 6.4, d = 4.6;
      add(m.mud, 0, y + 1.1, 0, w, 2.2, d);
      for (const lx of [-w / 2, 0, w / 2]) add(m.wood, lx, y + 1.1, d / 2 + 0.04, 0.22, 2.2, 0.1);
      add(m.paper, -1.4, y + 1.2, d / 2 + 0.05, 1.2, 1.2, 0.04);
      add(m.paper, 1.4, y + 1.2, d / 2 + 0.05, 1.2, 1.2, 0.04);
      B.add(new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2), m.thatch, ...pos3(at(0, 0), y + 2.1), 0, yaw, 0, w / 2 + 0.9, 1.6, d / 2 + 0.9);
      for (let j = -2; j <= 2; j++) {
        const [x, z] = at(j * 1.1, 0);
        B.add(new THREE.TorusGeometry(1, 0.03, 3, 18, Math.PI), m.wood, x, y + 2.1, z, 0, yaw + Math.PI / 2, 0, (d / 2 + 0.9) * 0.98, 1.6, 1);
      }
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + 3.4);
      // The doldam: a dry-stone wall round the yard, open toward the centre.
      for (let j = 0; j < 14; j++) {
        const ang = (j / 14) * TAU;
        if (Math.abs(ang - Math.PI) < 0.5) continue;
        const [x, z] = at(Math.sin(ang) * 5.6, Math.cos(ang) * 4.6 - 0.6);
        B.add(new THREE.DodecahedronGeometry(0.55, 0), m.stone, x, y + 0.5, z, 0, ang, 0, 1.3, 1, 0.8);
        k.colliders.add({ kind: 'cyl', x, z, r: 0.55, y0: y - 1, y1: y + 1 });
      }
    } else if (def.style === 'yurt') {
      // A yurt: felt walls on a lattice, a domed roof round the smoke ring, a painted red door.
      const R = 3, felt = i % 3 === 1 ? m.mud : m.plaster;
      B.add(new THREE.CylinderGeometry(R, R, 2.1, 20), felt, ...pos3(at(0, 0), y + 1.05));
      B.add(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.18, 20), m.lacquer, ...pos3(at(0, 0), y + 1.9));
      B.add(new THREE.ConeGeometry(R + 0.25, 1.5, 20), felt, ...pos3(at(0, 0), y + 2.85));
      B.add(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12), m.wood, ...pos3(at(0, 0), y + 3.55));
      add(m.lacquer, 0, y + 0.85, R - 0.02, 1.1, 1.7, 0.12);
      for (let j = -2; j <= 2; j++) add(m.wood, j * 0.22, y + 0.85, R + 0.05, 0.05, 1.6, 0.03);
      k.colliders.add({ kind: 'cyl', x: hx, z: hz, r: R, y0: y - 1, y1: y + 3.5 });
    } else if (def.style === 'adobe') {
      // An adobe house: thick mud-brick walls under a flat poplar-beam roof, a blue door and a dome over the best room.
      const w = 7, d = 5.4;
      add(m.mud, 0, y + 1.5, 0, w, 3, d);
      add(m.mud, 0, y + 3.25, d / 2 - 0.15, w, 0.5, 0.3);
      add(m.mud, 0, y + 3.25, -d / 2 + 0.15, w, 0.5, 0.3);
      for (let j = 0; j < 5; j++) add(m.wood, -w / 2 + 0.7 + j * 1.4, y + 2.7, d / 2 + 0.2, 0.14, 0.14, 0.4);
      add(m.water, 0, y + 1.2, d / 2 + 0.04, 1.3, 2.4, 0.05);
      add(m.wood, 0, y + 1.2, d / 2 + 0.07, 1.1, 2.2, 0.05);
      if (i % 2 === 0) B.add(new THREE.SphereGeometry(1.6, 12, 8, 0, TAU, 0, Math.PI / 2), m.mud, ...pos3(at(-w * 0.2, -0.2), y + 3));
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + 3);
    } else if (def.style === 'stone') {
      // A Himalayan farmhouse: whitewashed stone walls that lean inwards, a timber top floor, firewood stacked along the roof edge.
      const w = 7.4, d = 6;
      // A square frustum: turn the 4-sided cylinder to put its faces square, then stretch it to the plan (in that order, or it shears into a rhombus).
      const walls = new THREE.CylinderGeometry((w / 2 - 0.3) * Math.SQRT2, (w / 2) * Math.SQRT2, 3.4, 4, 1).rotateY(Math.PI / 4).scale(1, 1, d / w);
      B.add(walls, m.plaster, ...pos3(at(0, 0), y + 1.7), 0, yaw, 0);
      add(m.wood, 0, y + 4.4, 0, w - 0.6, 2, d - 0.5);
      for (let j = -1; j <= 1; j++) add(m.paper, j * 2, y + 4.4, (d - 0.5) / 2 + 0.04, 1.1, 1, 0.04);
      add(m.black, 0, y + 1.3, d / 2 - 0.12, 1.1, 2.2, 0.06);
      for (const j of [-1, 1]) add(m.black, j * 2.2, y + 2.2, d / 2 - 0.13, 0.9, 0.9, 0.05);
      add(m.mud, 0, y + 5.5, 0, w - 0.4, 0.2, d - 0.3);
      for (const sz of [-1, 1]) add(m.woodLight, 0, y + 5.85, sz * ((d - 0.5) / 2), w - 0.6, 0.5, 0.5);
      solidBox(k, at(0, 0), w / 2 - 0.2, d / 2 - 0.2, yaw, y, y + 5.6);
    } else if (def.style === 'tent') {
      // A nomad's black tent of woven yak hair, low and wide, pegged out with guy ropes; a white kitchen tent beside some.
      const w = 7, d = 5.4;
      B.add(new THREE.ConeGeometry(1, 1, 4, 1), i % 3 === 2 ? m.plaster : m.black, ...pos3(at(0, 0), y + 1.3), 0, yaw + Math.PI / 4, 0, w * 0.72, 2.6, d * 0.72);
      add(m.wood, 0, y + 1.4, 0, 0.12, 2.8, 0.12);
      for (const [lx, lz] of [[-w / 2 - 1.2, -d / 2], [w / 2 + 1.2, -d / 2], [-w / 2 - 1.2, d / 2], [w / 2 + 1.2, d / 2]]) {
        const [px, pz] = at(lx, lz);
        B.add(CYL, m.woodLight, px, y + 0.25, pz, 0, 0, 0, 0.06, 0.5, 0.06);
      }
      k.colliders.add({ kind: 'box', x: hx, z: hz, hx: w * 0.4, hz: d * 0.4, yaw, y0: y - 1, y1: y + 2.4 });
    } else if (def.style === 'stilt') {
      // A Khmer stilt house: teak posts, a woven-bamboo room up a ladder, a steep palm-thatch gable.
      const w = 7, d = 5, up = 2.3;
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) add(m.wood, sx * (w / 2 - 0.2), y + up / 2, sz * (d / 2 - 0.2), 0.24, up, 0.24);
      add(m.woodLight, 0, y + up, 0, w + 0.4, 0.2, d + 0.4);
      add(m.mud, 0, y + up + 1.4, 0, w, 2.8, d);
      add(m.black, 0, y + up + 1, d / 2 + 0.03, 1, 1.8, 0.05);
      for (let j = 0; j < 6; j++) add(m.wood, 0, y + 0.3 + j * 0.38, d / 2 + 0.7 + (5 - j) * 0.13, 0.9, 0.06, 0.12);
      B.add(aFrame(w + 1, d + 1.4, 3.2), m.thatch, ...pos3(at(0, 0), y + up + 2.8), 0, yaw + Math.PI / 2, 0);
      k.colliders.add({ kind: 'box', x: hx, z: hz, hx: w / 2, hz: d / 2, yaw, y0: y + up - 0.1, y1: y + up + 2.8 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const [px, pz] = at(sx * (w / 2 - 0.2), sz * (d / 2 - 0.2));
        k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.15, y0: y - 1, y1: y + up });
      }
    } else if (def.style === 'izba') {
      // An izba: walls of round logs with notched corners, white carved window frames, a steep shingled gable with a carved horse on the ridge.
      const w = 7, d = 5.6, wallH = 3;
      for (let j = 0; j < 9; j++) {
        const yy = y + 0.17 + j * 0.33;
        for (const sz of [-1, 1]) add(m.wood, 0, yy, sz * d / 2, w + 0.6, 0.34, 0.34);
        for (const sx of [-1, 1]) add(m.woodLight, sx * w / 2, yy + 0.16, 0, 0.34, 0.34, d + 0.6);
      }
      for (const lx of [-w * 0.27, w * 0.27]) {
        add(m.paper, lx, y + 1.7, d / 2 + 0.18, 1.0, 1.0, 0.04);
        add(m.plaster, lx, y + 1.7, d / 2 + 0.2, 1.3, 0.14, 0.05);
        add(m.plaster, lx, y + 2.3, d / 2 + 0.2, 1.4, 0.34, 0.05);
        add(m.plaster, lx, y + 1.1, d / 2 + 0.2, 1.3, 0.12, 0.05);
      }
      add(m.black, 0, y + 1.05, d / 2 + 0.18, 1.0, 2.1, 0.05);
      B.add(aFrame(w + 1.2, d + 1.4, 3.4), i % 3 === 1 ? m.thatch : m.stone, ...pos3(at(0, 0), y + wallH), 0, yaw + Math.PI / 2, 0);
      add(m.plaster, 0, y + wallH + 3.0, d / 2 + 0.75, 0.6, 0.8, 0.06);
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + wallH + 3);
    } else if (def.style === 'fachwerk') {
      // A half-timbered house: white plaster between dark oak posts and braces, the upper floor jettied out, a steep red tile roof, geraniums at the windows.
      const w = 6.4, d = 5, f1 = 3, f2 = 2.6;
      add(m.plaster, 0, y + f1 / 2, 0, w, f1, d);
      add(m.plaster, 0, y + f1 + f2 / 2, 0, w + 0.5, f2, d + 0.5);
      for (const [fy, fh, fw, fd] of [[y, f1, w, d], [y + f1, f2, w + 0.5, d + 0.5]] as const) {
        for (let j = 0; j <= 4; j++) add(m.wood, -fw / 2 + (j * fw) / 4, fy + fh / 2, fd / 2 + 0.03, 0.22, fh, 0.06);
        add(m.wood, 0, fy + 0.11, fd / 2 + 0.03, fw, 0.22, 0.06);
        add(m.wood, 0, fy + fh - 0.11, fd / 2 + 0.03, fw, 0.22, 0.06);
        for (const sx of [-1, 1]) add(m.wood, sx * fw * 0.375, fy + fh / 2, fd / 2 + 0.04, 0.18, fh * 1.1, 0.05);
      }
      for (const lx of [-w * 0.28, w * 0.28]) {
        add(m.paper, lx, y + f1 + f2 / 2, (d + 0.5) / 2 + 0.05, 0.9, 0.9, 0.04);
        add(m.wood, lx, y + f1 + 0.5, (d + 0.5) / 2 + 0.25, 1.1, 0.25, 0.35);
        add(m.pepper, lx, y + f1 + 0.72, (d + 0.5) / 2 + 0.25, 1.0, 0.2, 0.3);
      }
      add(m.black, 0, y + 1.05, d / 2 + 0.05, 1.0, 2.1, 0.05);
      B.add(aFrame(w + 1.2, d + 1.6, 4.4), m.redTile, ...pos3(at(0, 0), y + f1 + f2), 0, yaw + Math.PI / 2, 0);
      solidBox(k, at(0, 0), w / 2 + 0.25, d / 2 + 0.25, yaw, y, y + f1 + f2 + 4.4);
    } else if (def.style === 'mas') {
      // A mas: thick walls of honey-coloured stone, a low roof of round Roman tiles, blue shutters, and a climbing vine over the door.
      const w = 7, d = 5.4, wallH = 3.2;
      add(m.mud, 0, y + wallH / 2, 0, w, wallH, d);
      for (const lx of [-w * 0.3, w * 0.3]) {
        add(m.paper, lx, y + 1.8, d / 2 + 0.04, 0.7, 0.9, 0.04);
        for (const sx of [-1, 1]) add(m.blue, lx + sx * 0.52, y + 1.8, d / 2 + 0.05, 0.32, 1.0, 0.05);
      }
      add(m.blue, 0, y + 1.05, d / 2 + 0.05, 1.0, 2.1, 0.05);
      add(m.green, 0, y + 2.45, d / 2 + 0.25, 2.2, 0.5, 0.5);
      B.add(hipRoof(w + 0.4, d + 0.4, 1.4, 0.3), m.redTile, ...pos3(at(0, 0), y + wallH), 0, yaw, 0);
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + wallH + 1.4);
    } else if (def.style === 'chata') {
      // A chata: walls of squared logs (or whitewashed and painted all over with flowers, as at Zalipie), a very steep
      // shingled roof coming down low, and a little gable window up under the ridge.
      const w = 6.4, d = 5.2, wallH = 2.6;
      const painted = i % 2 === 1;
      if (painted) {
        add(m.plaster, 0, y + wallH / 2, 0, w, wallH, d);
        for (let j = 0; j < 7; j++) {
          const fx = -w / 2 + 0.6 + (j * (w - 1.2)) / 6, fy = y + 0.7 + (j % 3) * 0.6;
          add(m.pepper, fx, fy, d / 2 + 0.03, 0.34, 0.34, 0.04);
          add(m.paper, fx, fy + 0.26, d / 2 + 0.04, 0.16, 0.16, 0.04);
        }
      } else {
        for (let j = 0; j < 8; j++) {
          const yy = y + 0.16 + j * 0.325;
          for (const sz of [-1, 1]) add(m.wood, 0, yy, sz * d / 2, w + 0.4, 0.32, 0.3);
          for (const sx of [-1, 1]) add(m.wood, sx * w / 2, yy + 0.16, 0, 0.3, 0.32, d + 0.4);
        }
      }
      for (const lx of [-w * 0.28, w * 0.28]) add(m.paper, lx, y + 1.5, d / 2 + 0.17, 0.8, 0.9, 0.04);
      add(m.black, 0, y + 1.0, d / 2 + 0.17, 0.95, 2.0, 0.05);
      B.add(aFrame(w + 1.4, d + 1.6, 5.2), m.woodLight, ...pos3(at(0, 0), y + wallH), 0, yaw + Math.PI / 2, 0);
      add(m.paper, 0, y + wallH + 2.2, d / 2 + 0.85, 0.5, 0.6, 0.04);
      solidBox(k, at(0, 0), w / 2 + 0.2, d / 2 + 0.2, yaw, y, y + wallH + 5.2);
    } else if (def.style === 'konak') {
      // A konak: a white stone ground floor, a timber-framed upper floor jettied out on brackets, a shallow hipped roof of red tile.
      const w = 6.6, d = 5.2, f1 = 2.8, f2 = 2.6;
      add(m.plaster, 0, y + f1 / 2, 0, w, f1, d);
      add(m.mud, 0, y + f1 + f2 / 2, 0.4, w + 0.8, f2, d + 0.8);
      for (let j = 0; j <= 5; j++) add(m.wood, -(w + 0.8) / 2 + (j * (w + 0.8)) / 5, y + f1 + f2 / 2, (d + 0.8) / 2 + 0.43, 0.18, f2, 0.06);
      for (const sx of [-1, 0, 1]) add(m.wood, sx * w * 0.35, y + f1 - 0.25, d / 2 + 0.4, 0.2, 0.5, 0.9);
      for (const lx of [-w * 0.3, 0, w * 0.3]) add(m.paper, lx, y + f1 + f2 / 2, (d + 0.8) / 2 + 0.46, 0.7, 1.1, 0.04);
      add(m.black, 0, y + 1.05, d / 2 + 0.05, 1.0, 2.1, 0.05);
      B.add(new THREE.ConeGeometry(Math.hypot(w + 1.6, d + 1.6) / 2, 1.8, 4), m.redTile, ...pos3(at(0, 0.4), y + f1 + f2 + 0.9), 0, yaw + Math.PI / 4, 0);
      solidBox(k, at(0, 0.2), w / 2 + 0.4, d / 2 + 0.4, yaw, y, y + f1 + f2 + 1.8);
    } else if (def.style === 'gama') {
      // A wattle-and-daub hut: mud walls, a raised front veranda (pila) and a hipped roof of plaited cadjan.
      const w = 6.4, d = 4.6;
      add(m.mud, 0, y + 0.25, 0.7, w + 0.8, 0.5, d + 2.2);
      add(m.mud, 0, y + 1.4, 0, w, 2.3, d);
      add(m.plaster, 0, y + 0.9, d / 2 + 0.03, w, 0.9, 0.04);
      add(m.black, 0, y + 1.5, d / 2 + 0.05, 1.1, 2, 0.05);
      for (const lx of [-w / 2, -w / 6, w / 6, w / 2]) add(m.wood, lx, y + 1.5, d / 2 + 1.2, 0.18, 2.1, 0.18);
      B.add(hipRoof(w, d + 2.2, 2.6, 0.6), m.thatch, ...pos3(at(0, 0.7), y + 2.5), 0, yaw, 0);
      solidBox(k, at(0, 0), w / 2, d / 2, yaw, y, y + 3.6);
    } else {
      // Giwa-jip: a tiled hanok on its stone platform, upswept eaves and a painted rafter band.
      const w = 8, d = 5;
      add(m.stone, 0, y + 0.3, 0.3, w + 1.4, 0.6, d + 1.8);
      add(m.plaster, 0, y + 1.9, 0, w, 2.6, d);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(m.wood, sx * (w / 2 + 0.02), y + 1.9, sz * (d / 2 + 0.02), 0.26, 2.6, 0.26);
      for (const lx of [-w * 0.27, w * 0.27]) {
        add(m.paper, lx, y + 1.9, d / 2 + 0.06, 1.5, 1.6, 0.04);
        for (let j = -1; j <= 1; j++) add(m.wood, lx + j * 0.45, y + 1.9, d / 2 + 0.08, 0.05, 1.6, 0.03);
      }
      add(m.green, 0, y + 3.3, 0, w + 0.4, 0.3, d + 0.4);
      B.add(eaveRoof(w, d, 2.3, 1.4, 0.95), m.tile, ...pos3(at(0, 0), y + 3.4), 0, yaw, 0);
      ridge(B, m.tile, ...pos3(at(0, 0), y + 5.7), yaw, w - d + 1, 0.5);
      solidBox(k, at(0, 0), w / 2 + 0.7, d / 2 + 0.9, yaw, y, y + 3.3);
    }
  }

  // --- Fields, racks and fences outside the ring ------------------------------------------------
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 1.1;
    const fx = cx + Math.sin(a) * (def.r + 6), fz = cz + Math.cos(a) * (def.r + 6);
    const fy = villageHeight(def.key);
    const yaw = a;
    const w = 12, d = 8;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx: number, lz: number): [number, number] => [fx + lx * c + lz * s, fz - lx * s + lz * c];
    if (himal) {
      // Terraced barley strips with dry-stone walls, and a yak pen of stacked stone.
      B.add(BOX, m.green, fx, fy + 0.06, fz, 0, yaw, 0, w, 0.12, d);
      for (let row = 0; row < 6; row++) B.add(BOX, m.thatch, ...pos3(at(0, -d / 2 + 0.7 + row * 1.3), fy + 0.22), 0, yaw, 0, w - 0.6, 0.24, 0.3);
      for (const sz of [-1, 1]) B.add(BOX, m.stone, ...pos3(at(0, sz * (d / 2 + 0.3)), fy + 0.4), 0, yaw, 0, w + 0.6, 0.8, 0.5);
      for (const sx of [-1, 1]) B.add(BOX, m.stone, ...pos3(at(sx * (w / 2 + 0.3), 0), fy + 0.4), 0, yaw, 0, 0.5, 0.8, d + 1);
      info.spots.push({ x: fx, z: fz, yaw: yaw + Math.PI, kind: 'field' });
      continue;
    }
    if (def.style === 'yurt') {
      // A corral of posts and rails where the horses spend the night.
      for (let j = 0; j < 14; j++) {
        const a2 = (j / 14) * TAU;
        const px = fx + Math.sin(a2) * 5, pz = fz + Math.cos(a2) * 5;
        B.add(CYL, m.wood, px, fy + 0.7, pz, 0, 0, 0, 0.12, 1.4, 0.12);
        const a3 = a2 + TAU / 28;
        B.add(BOX, m.woodLight, fx + Math.sin(a3) * 5, fy + 1.1, fz + Math.cos(a3) * 5, 0, a3 + Math.PI / 2, 0, 0.08, 0.08, 2.3);
        k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.12, y0: fy - 1, y1: fy + 1.4 });
      }
      info.spots.push({ x: fx + 5.8, z: fz, yaw: -Math.PI / 2, kind: 'field' });
      continue;
    }
    if (def.style === 'adobe') {
      // A melon patch and a grape trellis, watered by a little irrigation channel.
      B.add(BOX, m.mud, fx, fy + 0.05, fz, 0, yaw, 0, w, 0.1, d);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 7; col++) {
        const [x, z] = at(-w / 2 + 1.2 + col * 1.6, -d / 2 + 1.2 + row * 1.8);
        B.add(new THREE.SphereGeometry(0.32, 8, 6), (row + col) % 3 ? m.green : k.mats.gold, x, fy + 0.3, z, 0, 0, 0, 1.3, 0.8, 1);
      }
      B.add(BOX, m.water, ...pos3(at(0, d / 2 + 0.6), fy + 0.08), 0, yaw, 0, w, 0.04, 0.5);
      for (const lx of [-4, 0, 4]) {
        B.add(CYL, m.wood, ...pos3(at(lx, d / 2 + 2), fy + 1.1), 0, 0, 0, 0.1, 2.2, 0.1);
        B.add(new THREE.IcosahedronGeometry(0.7, 0), m.green, ...pos3(at(lx, d / 2 + 2), fy + 2.3), 0, 0, 0, 1.6, 0.5, 1);
      }
      B.add(BOX, m.wood, ...pos3(at(0, d / 2 + 2), fy + 2.2), 0, yaw, 0, 9, 0.08, 0.08);
      info.spots.push({ x: fx, z: fz, yaw: yaw + Math.PI, kind: 'field' });
      continue;
    }
    if (japanese || lanka) {
      // A flooded rice paddy with rows of green shoots and a low earth bank.
      B.add(BOX, m.water, fx, fy + 0.06, fz, 0, yaw, 0, w, 0.04, d);
      for (let row = 0; row < 6; row++) for (let col = 0; col < 9; col++) {
        const [x, z] = at(-w / 2 + 0.8 + col * 1.3, -d / 2 + 0.8 + row * 1.25);
        B.add(new THREE.ConeGeometry(0.12, 0.45, 4), m.green, x, fy + 0.28, z);
      }
      for (const sz of [-1, 1]) B.add(BOX, m.mud, ...pos3(at(0, sz * (d / 2 + 0.2)), fy + 0.15), 0, yaw, 0, w + 0.8, 0.3, 0.4);
      if (lanka) {
        // A pela: a palm-thatched watch hut on stilts, where the farmer keeps the elephants off the crop.
        const [hx2, hz2] = at(w / 2 + 2, 0);
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(CYL, m.wood, hx2 + sx * 0.8, fy + 1.6, hz2 + sz * 0.8, 0, 0, 0, 0.14, 3.2, 0.14);
        B.add(BOX, m.woodLight, hx2, fy + 3.1, hz2, 0, yaw, 0, 2, 0.14, 2);
        B.add(hipRoof(2, 2, 1.4, 0.4), m.thatch, hx2, fy + 3.2, hz2, 0, yaw, 0);
        k.colliders.add({ kind: 'box', x: hx2, z: hz2, hx: 1, hz: 1, yaw, y0: fy + 3, y1: fy + 3.2 });
        info.spots.push({ x: fx, z: fz, yaw: yaw + Math.PI, kind: 'field' });
        continue;
      }
      // Hazagake: a drying rack hung with rice sheaves.
      const [rx, rz] = at(0, d / 2 + 1.6);
      for (const lx of [-4, 0, 4]) B.add(CYL, m.wood, ...pos3(at(lx, d / 2 + 1.6), fy + 1.2), 0, 0, 0, 0.1, 2.4, 0.1);
      B.add(BOX, m.wood, rx, fy + 2.1, rz, 0, yaw, 0, 8.4, 0.08, 0.08);
      for (let j = -6; j <= 6; j++) B.add(BOX, m.thatch, ...pos3(at(j * 0.6, d / 2 + 1.6), fy + 1.7), 0, yaw, 0, 0.45, 0.9, 0.3);
      info.spots.push({ x: fx, z: fz, yaw: yaw + Math.PI, kind: 'field' });
    } else {
      // A vegetable field (cabbages and red peppers) and a mat of peppers drying in the sun.
      B.add(BOX, m.mud, fx, fy + 0.05, fz, 0, yaw, 0, w, 0.1, d);
      for (let row = 0; row < 5; row++) for (let col = 0; col < 8; col++) {
        const [x, z] = at(-w / 2 + 1 + col * 1.4, -d / 2 + 1 + row * 1.5);
        B.add(new THREE.SphereGeometry(0.28, 6, 5), row % 2 ? m.green : m.pepper, x, fy + 0.25, z, 0, 0, 0, 1, 0.7, 1);
      }
      const [px, pz] = at(0, d / 2 + 2);
      B.add(BOX, m.thatch, px, fy + 0.05, pz, 0, yaw, 0, 3, 0.04, 2);
      for (let j = 0; j < 20; j++) B.add(BOX, m.pepper, px + (r() - 0.5) * 2.6, fy + 0.09, pz + (r() - 0.5) * 1.6, 0, r() * Math.PI, 0, 0.18, 0.06, 0.06);
      info.spots.push({ x: fx, z: fz, yaw: yaw + Math.PI, kind: 'field' });
    }
    // A brushwood fence on the field's far side.
    for (let j = -6; j <= 6; j++) B.add(BOX, m.woodLight, ...pos3(at(j, -d / 2 - 0.8), fy + 0.5), 0, yaw, 0.1 * (j % 2), 0.1, 1, 0.1);
    B.add(BOX, m.woodLight, ...pos3(at(0, -d / 2 - 0.8), fy + 0.8), 0, yaw, 0, 13, 0.08, 0.08);
  }
  // A water wheel by the lakeside village (Ōmi).
  if (def.style === 'minka' && def.key === 'omi') {
    const wx = cx + def.r + 2, wz = cz - 6, wy = villageHeight(def.key);
    B.add(new THREE.TorusGeometry(2.2, 0.15, 6, 20), m.wood, wx, wy + 2.4, wz, 0, Math.PI / 2, 0);
    for (let j = 0; j < 8; j++) B.add(BOX, m.wood, wx, wy + 2.4, wz, (j / 8) * Math.PI, Math.PI / 2, 0, 0.12, 4.4, 0.5);
    B.add(BOX, m.wood, wx, wy + 2.4, wz, 0, 0, Math.PI / 2, 0.3, 1.2, 0.3);
  }
  return info;
}

const pos3 = (p: [number, number], y: number): [number, number, number] => [p[0], y, p[1]];

function solidBox(k: ZoneKit, at: [number, number], hx: number, hz: number, yaw: number, y: number, top: number): void {
  k.colliders.add({ kind: 'box', x: at[0], z: at[1], hx, hz, yaw, y0: y - 2, y1: top });
}
