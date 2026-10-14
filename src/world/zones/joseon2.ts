import * as THREE from 'three';
import { terrainHeight, JOSEON } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { eaveRoof, pavilion, ridge, stoneLantern } from './eastern';
import { plinth, steps } from './plinth';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);

interface KMats {
  wood: THREE.MeshToonMaterial; darkWood: THREE.MeshToonMaterial; plaster: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial;
  granite: THREE.MeshToonMaterial; mud: THREE.MeshToonMaterial; onggi: THREE.MeshToonMaterial; cabbage: THREE.MeshToonMaterial;
  chili: THREE.MeshToonMaterial; red: THREE.MeshToonMaterial; green: THREE.MeshToonMaterial; sand: THREE.MeshToonMaterial;
  turf: THREE.MeshToonMaterial; straw: THREE.MeshToonMaterial; hanji: THREE.MeshToonMaterial; masks: THREE.MeshToonMaterial[];
  silk: THREE.MeshToonMaterial[]; black: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): KMats {
  const t = (c: number, b = 0.12): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    wood: t(0x8a5a32, 0.08), darkWood: t(0x4a2e1a, 0.06), plaster: t(0xefe8dc, 0.12), tile: t(0x3c4046, 0.15), granite: t(0xb4aea2, 0.3),
    mud: t(0xb89a72, 0.12), onggi: t(0x5a3424, 0.08), cabbage: k.palette.blend(toonUnique(0x9ac86a), 0x9ac86a, 'grassTip', 0.1),
    chili: t(0xc8281e, 0.04), red: t(0xb8321e, 0.06), green: t(0x2f7a5a, 0.06), sand: t(0xe0cfa8, 0.12),
    turf: k.palette.blend(toonUnique(0x6a8a3a), 0x6a8a3a, 'grassTip', 0.25), straw: t(0xd8c088, 0.1), hanji: t(0xf6f0e2, 0.08),
    masks: [0xe8d8b8, 0xc8321e, 0x2a2a2a, 0xe8a83a].map((c) => t(c, 0.05)),
    silk: [0xc8321e, 0x2a5aa8, 0xe8c02a, 0x2f8a4a, 0xf4f0e6].map((c) => t(c, 0.05)), black: t(0x1e1a18, 0.04),
  };
}

/**
 * More of old Korea for the Joseon Valley (F9): a hanok guesthouse round its
 * courtyard, a kimjang yard of onggi jars and cabbages, a royal tomb with its
 * stone guardians, a mask-dance yard near Hahoe and a ssireum sand ring.
 */
export function buildJoseonExtras(k: ZoneKit): void {
  const m = mats(k);
  buildGuesthouse(k, m);
  buildKimchiYard(k, m);
  buildRoyalTomb(k, m);
  buildMaskStage(k, m);
  buildSsireum(k, m);
}

/** A hanok wing: stone footing, wooden frame with paper doors, a tile roof with strongly upswept eaves. */
function wing(k: ZoneKit, m: KMats, x: number, y: number, z: number, w: number, d: number, yaw: number, h = 2.8): void {
  const B = k.batch;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  B.add(BOX, m.granite, x, y + 0.3, z, 0, yaw, 0, w + 0.8, 0.6, d + 0.8);
  B.add(BOX, m.plaster, x, y + 0.6 + h / 2, z, 0, yaw, 0, w, h, d);
  const n = Math.max(2, Math.round(w / 1.8));
  for (let i = 0; i <= n; i++) for (const sz of [-1, 1]) {
    const lx = -w / 2 + (i / n) * w, lz = sz * (d / 2 + 0.05);
    B.add(BOX, m.darkWood, x + lx * c + lz * s, y + 0.6 + h / 2, z - lx * s + lz * c, 0, yaw, 0, 0.2, h, 0.1);
    if (i < n && sz > 0) B.add(BOX, m.hanji, x + (lx + w / n / 2) * c + lz * s, y + 0.6 + h * 0.45, z - (lx + w / n / 2) * s + lz * c, 0, yaw, 0, w / n - 0.4, h * 0.7, 0.06);
  }
  // A wooden veranda (daecheong maru) along the courtyard side.
  B.add(BOX, m.wood, x + s * (d / 2 + 0.7), y + 0.7, z + c * (d / 2 + 0.7), 0, yaw, 0, w, 0.12, 1.3);
  B.add(eaveRoof(w, d, d * 0.42 + 0.5, 1.4, 0.9), m.tile, x, y + 0.6 + h, z, 0, yaw, 0);
  ridge(k.batch, m.tile, x, y + 0.6 + h + d * 0.42 + 0.5, z, yaw, Math.max(0.6, w - d + 1), 0.6);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2 + 0.4, hz: d / 2 + 0.4, yaw, y0: y - 1, y1: y + 0.6 + h });
}

/** An onggi earthenware jar: round-bellied, a lid on top. */
function onggi(k: ZoneKit, m: KMats, x: number, y: number, z: number, s: number): void {
  k.batch.add(new THREE.SphereGeometry(0.5, 12, 8), m.onggi, x, y + 0.5 * s, z, 0, 0, 0, s, s * 1.1, s);
  k.batch.add(new THREE.CylinderGeometry(0.32 * s, 0.36 * s, 0.14 * s, 12), m.onggi, x, y + 1.08 * s, z);
}

// --- Hanok guesthouse ------------------------------------------------------------------------------------
function buildGuesthouse(k: ZoneKit, m: KMats): void {
  const [x, z] = JOSEON.guesthouse;
  const top = plinth(k, m.granite, x, z, 14, 13, 0, 0.3);
  // An ㄷ-shaped house round a swept-earth courtyard, open to the south behind a gate.
  wing(k, m, x, top, z + 8, 18, 4.5, Math.PI);
  wing(k, m, x - 8, top, z - 1, 10, 4, Math.PI / 2);
  wing(k, m, x + 8, top, z - 1, 10, 4, -Math.PI / 2);
  k.batch.add(BOX, m.sand, x, top + 0.02, z - 1, 0, 0, 0, 11, 0.04, 12);
  // A wall with a tiled gate (soseul daemun) on the south side.
  for (const s of [-1, 1]) {
    k.batch.add(BOX, m.mud, x + s * 8, top + 1, z - 12.4, 0, 0, 0, 11, 2, 0.6);
    k.batch.add(eaveRoof(11, 0.6, 0.35, 0.3, 0.2, 2), m.tile, x + s * 8, top + 2, z - 12.4);
    k.colliders.add({ kind: 'box', x: x + s * 8, z: z - 12.4, hx: 5.5, hz: 0.3, yaw: 0, y0: top - 1, y1: top + 2.2 });
  }
  for (const s of [-1, 1]) k.batch.add(CYL, m.darkWood, x + s * 1.6, top + 1.6, z - 12.4, 0, 0, 0, 0.3, 3.2, 0.3);
  k.batch.add(eaveRoof(3.6, 1.4, 0.8, 0.6, 0.6), m.tile, x, top + 3.2, z - 12.4);
  steps(k, m.granite, x, z - 13, top, 3, Math.PI);
  // An ondol chimney at the back corner, the courtyard tree and a well.
  k.batch.add(BOX, m.mud, x + 12, top + 1.8, z + 11, 0, 0, 0, 0.8, 3.6, 0.8);
  k.batch.add(CYL, m.wood, x - 3, top + 1.6, z - 4, 0, 0, 0.1, 0.4, 3.2, 0.4);
  k.batch.add(new THREE.IcosahedronGeometry(2.2, 1), k.mats.foliage, x - 3.3, top + 4.2, z - 4);
  k.batch.add(new THREE.CylinderGeometry(0.8, 0.8, 0.8, 12), m.granite, x + 3, top + 0.4, z - 5);
  k.colliders.add({ kind: 'cyl', x: x + 3, z: z - 5, r: 0.8, y0: top - 1, y1: top + 0.8 });
  k.avoid.push([x, z, 22]);
}

// --- Kimjang yard: the jar terrace, cabbages salting, chilli drying --------------------------------------------
function buildKimchiYard(k: ZoneKit, m: KMats): void {
  const [x, z] = JOSEON.kimchi;
  const B = k.batch;
  const top = plinth(k, m.granite, x, z, 6, 4, 0, 0.6);
  // The jangdokdae: rows of onggi jars of soy, bean paste and chilli paste.
  const rr = rng(4410);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) onggi(k, m, x - 4.8 + i * 2.4, top, z - 2.2 + j * 2.2, 0.9 + rr() * 0.6 - j * 0.15);
  // A cabbage patch, cabbages halved and salting in wooden tubs, red chilli drying on mats.
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const cx = x - 8 + i * 2.8, cz = z + 9 + j * 2.4, g = terrainHeight(cx, cz);
    B.add(new THREE.SphereGeometry(0.55, 8, 6), m.cabbage, cx, g + 0.35, cz, 0, 0, 0, 1, 0.8, 1);
  }
  for (let i = 0; i < 3; i++) {
    const tx = x + 9, tz = z - 3 + i * 3, g = terrainHeight(tx, tz);
    B.add(new THREE.CylinderGeometry(1, 0.9, 0.7, 14), m.wood, tx, g + 0.35, tz);
    for (let c = 0; c < 4; c++) B.add(new THREE.SphereGeometry(0.4, 8, 6, 0, Math.PI), m.cabbage, tx + (c % 2 - 0.5) * 0.7, g + 0.72, tz + (c > 1 ? 0.3 : -0.3), -Math.PI / 2, 0, 0);
  }
  for (let i = 0; i < 2; i++) {
    const mx = x - 10, mz = z - 3 + i * 4, g = terrainHeight(mx, mz);
    B.add(BOX, m.straw, mx, g + 0.04, mz, 0, 0, 0, 3, 0.06, 2.4);
    for (let c = 0; c < 14; c++) B.add(new THREE.ConeGeometry(0.06, 0.4, 5), m.chili, mx - 1.3 + rr() * 2.6, g + 0.1, mz - 1 + rr() * 2, Math.PI / 2, rr() * 3, 0);
  }
  // Strings of persimmons drying under a straw-roofed rack.
  const px = x + 4, pz = z + 6, pg = terrainHeight(px, pz);
  for (const s of [-1, 1]) B.add(CYL, m.darkWood, px + s * 2, pg + 1.3, pz, 0, 0, 0, 0.14, 2.6, 0.14);
  B.add(eaveRoof(4.4, 1.2, 0.6, 0.3, 0.2, 2), m.straw, px, pg + 2.6, pz);
  for (let c = 0; c < 7; c++) for (let q = 0; q < 4; q++) B.add(new THREE.SphereGeometry(0.13, 6, 5), m.chili, px - 1.8 + c * 0.6, pg + 2.2 - q * 0.3, pz, 0, 0, 0, 1, 0.8, 1);
  k.avoid.push([x, z, 16]);
}

// --- A Joseon royal tomb (wangneung) -----------------------------------------------------------------------
function buildRoyalTomb(k: ZoneKit, m: KMats): void {
  const [x, z] = JOSEON.tomb;
  const B = k.batch;
  // The mound on its terrace, ringed by a carved stone screen and a balustrade.
  const top = plinth(k, m.turf, x, z + 10, 12, 10, 0, 1.2);
  B.add(new THREE.SphereGeometry(5.5, 24, 12, 0, TAU, 0, Math.PI / 2), m.turf, x, top, z + 12);
  B.add(new THREE.CylinderGeometry(5.6, 5.6, 1.1, 24, 1, true), m.granite, x, top + 0.55, z + 12);
  k.colliders.add({ kind: 'cyl', x, z: z + 12, r: 5.6, y0: top - 1, y1: top + 4.5 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    B.add(BOX, m.granite, x + Math.sin(a) * 7.2, top + 0.5, z + 12 + Math.cos(a) * 7.2, 0, a, 0, 0.25, 1, 0.25);
  }
  B.add(new THREE.TorusGeometry(7.2, 0.1, 4, 32), m.granite, x, top + 0.95, z + 12, Math.PI / 2, 0, 0);
  // Stone guardians facing south: rams and tigers, a lamp, civil and military officials, horses.
  const guard = (gx: number, gz: number, h: number, w: number, hat: boolean): void => {
    B.add(BOX, m.granite, x + gx, top + h / 2, z + gz, 0, 0, 0, w, h, w * 0.8);
    B.add(BOX, m.granite, x + gx, top + h + 0.3, z + gz, 0, 0, 0, w * 0.7, 0.6, w * 0.6);
    if (hat) B.add(BOX, m.granite, x + gx, top + h + 0.75, z + gz, 0, 0, 0, w * 0.85, 0.3, w * 0.7);
    k.colliders.add({ kind: 'box', x: x + gx, z: z + gz, hx: w / 2, hz: w * 0.4, yaw: 0, y0: top - 1, y1: top + h + 0.6 });
  };
  for (const s of [-1, 1]) {
    B.add(BOX, m.granite, x + s * 4, top + 0.5, z + 6, 0, 0, 0, 0.8, 0.9, 1.6);
    guard(s * 3, 2.5, 2, 0.9, true);
    guard(s * 3, -1.5, 2.2, 1, true);
    B.add(BOX, m.granite, x + s * 4.4, top + 0.7, z - 1.5, 0, 0, 0, 0.7, 1.2, 1.7);
  }
  stoneLantern(B, m.granite, k.mats.glow, x, top, z + 4.5, 1.2);
  B.add(BOX, m.granite, x, top + 0.4, z + 6.5, 0, 0, 0, 2, 0.8, 1);
  steps(k, m.granite, x, z, top, 4, Math.PI);
  // The T-shaped shrine below and the red spirit gate (hongsalmun) with its row of arrows.
  const sx = x, sz = z - 18, sg = terrainHeight(sx, sz);
  B.add(BOX, m.granite, sx, sg + 0.5, sz, 0, 0, 0, 9, 1, 5);
  B.add(BOX, m.red, sx, sg + 2.4, sz, 0, 0, 0, 7, 2.8, 3.4);
  B.add(BOX, m.red, sx, sg + 2.4, sz - 3, 0, 0, 0, 3.4, 2.8, 3);
  B.add(eaveRoof(7, 3.4, 1.8, 1.2, 0.8), m.tile, sx, sg + 3.8, sz);
  B.add(eaveRoof(3, 3, 1.6, 1, 0.8), m.tile, sx, sg + 3.8, sz - 3, 0, Math.PI / 2, 0);
  B.add(BOX, m.green, sx, sg + 3.65, sz, 0, 0, 0, 7.2, 0.3, 3.6);
  k.colliders.add({ kind: 'box', x: sx, z: sz - 1, hx: 4.5, hz: 3.5, yaw: 0, y0: sg - 1, y1: sg + 3.8 });
  const gz = z - 34, gg = terrainHeight(x, gz);
  for (const s of [-1, 1]) B.add(CYL, m.red, x + s * 3, gg + 3.5, gz, 0, 0, 0, 0.35, 7, 0.35);
  B.add(BOX, m.red, x, gg + 5.6, gz, 0, 0, 0, 6.6, 0.3, 0.3);
  B.add(BOX, m.red, x, gg + 6.8, gz, 0, 0, 0, 6.6, 0.3, 0.3);
  for (let i = 0; i < 13; i++) B.add(BOX, m.red, x - 3 + i * 0.5, gg + 7.4, gz, 0, 0, 0, 0.08, 1.4, 0.08);
  B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 12), m.silk[1], x, gg + 7.6, gz + 0.05, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: x + s * 3, z: gz, r: 0.35, y0: gg - 1, y1: gg + 7 });
  // The raised stone path for the spirit, from the gate to the shrine.
  for (let d = gz + 1; d < sz - 4.5; d += 1.2) B.add(BOX, m.granite, x, terrainHeight(x, d) + 0.12, d, 0, 0, 0, 1.4, 0.24, 1.1);
  k.avoid.push([x, z - 10, 32]);
}

// --- Mask-dance yard (talchum madang) near Hahoe ---------------------------------------------------------
function buildMaskStage(k: ZoneKit, m: KMats): void {
  const [x, z] = JOSEON.maskStage;
  const B = k.batch;
  // Dances are played on bare earth in the round: a ring of straw mats, a musicians' pavilion and masks on a rack.
  const top = plinth(k, m.sand, x, z, 11, 11, 0, 0.2);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    if (Math.abs(Math.sin(a)) > 0.95 && Math.cos(a) < 0) continue;
    B.add(BOX, m.straw, x + Math.sin(a) * 8.5, top + 0.05, z + Math.cos(a) * 8.5, 0, a, 0, 2.4, 0.08, 1.4);
  }
  const ptop = pavilion(B, { plinth: m.granite, post: m.red, roof: m.tile, trim: m.green }, x, top, z + 13, 0, 6, 3.4, 2.6);
  void ptop;
  k.colliders.add({ kind: 'box', x, z: z + 13, hx: 3.8, hz: 2.5, yaw: 0, y0: top - 1, y1: top + 0.8 });
  // Drums and a gong for the musicians.
  B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 14), m.red, x - 1.5, top + 1.3, z + 13, 0, 0, Math.PI / 2);
  B.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 14), m.silk[2], x + 1.5, top + 1.5, z + 13, Math.PI / 2, 0, 0);
  // The mask rack: the yangban noble, the foolish servant, the old widow, the monk and the bride.
  B.add(BOX, m.darkWood, x - 11, top + 1.6, z - 4, 0, Math.PI / 2, 0, 5, 0.15, 0.15);
  for (const s of [-1, 1]) B.add(CYL, m.darkWood, x - 11, top + 0.9, z - 4 + s * 2.4, 0, 0, 0, 0.14, 1.8, 0.14);
  for (let i = 0; i < 5; i++) {
    const mz = z - 6 + i, mm = m.masks[i % 4];
    B.add(new THREE.SphereGeometry(0.32, 10, 8, 0, Math.PI), mm, x - 10.9, top + 1.15, mz, 0, Math.PI / 2, 0, 1, 1.25, 0.6);
    B.add(BOX, m.black, x - 10.75, top + 1.25, mz - 0.1, 0, 0, 0, 0.02, 0.05, 0.12);
    B.add(BOX, m.black, x - 10.75, top + 1.25, mz + 0.1, 0, 0, 0, 0.02, 0.05, 0.12);
  }
  // Rope of five-colour streamers overhead, a guardian post (jangseung) pair at the entrance.
  for (let i = 0; i < 16; i++) {
    const t = i / 15, ax = x - 9 + t * 18, ay = top + 6 - Math.sin(t * Math.PI) * 1.4;
    B.add(BOX, m.silk[i % 5], ax, ay - 0.5, z, 0, 0, 0, 0.3, 1, 0.04);
  }
  for (const s of [-1, 1]) B.add(CYL, m.darkWood, x + s * 9.5, top + 3.2, z, 0, 0, 0, 0.2, 6.4, 0.2);
  for (const s of [-1, 1]) {
    B.add(CYL, m.wood, x + s * 2, top + 1.6, z - 12, 0, 0, 0, 0.5, 3.2, 0.5);
    B.add(new THREE.SphereGeometry(0.55, 10, 8), m.wood, x + s * 2, top + 3.3, z - 12, 0, 0, 0, 1, 1.2, 1);
    B.add(BOX, m.black, x + s * 2, top + 3.9, z - 12, 0, 0, 0, 1.1, 0.3, 1.1);
    k.colliders.add({ kind: 'cyl', x: x + s * 2, z: z - 12, r: 0.5, y0: top - 1, y1: top + 3.8 });
  }
  k.avoid.push([x, z, 20]);
}

// --- Ssireum sand ring ---------------------------------------------------------------------------------------
function buildSsireum(k: ZoneKit, m: KMats): void {
  const [x, z] = JOSEON.ssireum;
  const B = k.batch;
  const top = plinth(k, m.granite, x, z, 9, 9, 0, 0.3);
  B.add(new THREE.CylinderGeometry(6, 6.3, 0.4, 32), m.sand, x, top + 0.2, z);
  k.colliders.add({ kind: 'cyl', x, z, r: 6, y0: top - 1, y1: top + 0.4 });
  B.add(new THREE.TorusGeometry(6.1, 0.18, 6, 32), m.straw, x, top + 0.42, z, Math.PI / 2, 0, 0);
  // The prize: a yoke and a garland for the bull the champion takes home.
  const bx = x + 12, bz = z - 4, bg = terrainHeight(bx, bz);
  B.add(BOX, m.mud, bx, bg + 1.1, bz, 0, 0.4, 0, 1.2, 1.2, 2.6);
  B.add(BOX, m.mud, bx + Math.sin(0.4) * 1.5, bg + 1.5, bz + Math.cos(0.4) * 1.5, 0, 0.4, 0, 0.8, 0.8, 0.9);
  for (const [dx, dz] of [[-0.4, -0.9], [0.4, -0.9], [-0.4, 0.9], [0.4, 0.9]]) B.add(CYL, m.mud, bx + dx, bg + 0.3, bz + dz, 0, 0, 0, 0.2, 0.6, 0.2);
  B.add(new THREE.TorusGeometry(0.6, 0.12, 6, 14), m.silk[0], bx + Math.sin(0.4) * 1.2, bg + 1.5, bz + Math.cos(0.4) * 1.2, 0, 0.4, 0);
  k.colliders.add({ kind: 'box', x: bx, z: bz, hx: 0.6, hz: 1.4, yaw: 0.4, y0: bg - 1, y1: bg + 1.7 });
  // A great zelkova shading the crowd, and banners naming the villages that sent wrestlers.
  const tx = x - 13, tz = z + 6, tg = terrainHeight(tx, tz);
  B.add(new THREE.CylinderGeometry(0.7, 1.1, 6, 10), m.darkWood, tx, tg + 3, tz);
  for (const [dx, dy, dz, r] of [[0, 7.5, 0, 4.2], [2.5, 6.5, 1.5, 3], [-2.4, 6.6, -1.4, 3.2]]) B.add(new THREE.IcosahedronGeometry(r, 1), k.mats.foliage, tx + dx, tg + dy, tz + dz);
  k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 1, y0: tg - 1, y1: tg + 6 });
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + i * 0.3, fx = x + Math.sin(a + Math.PI) * 10, fz = z + Math.cos(a + Math.PI) * 10, fg = terrainHeight(fx, fz);
    B.add(CYL, m.darkWood, fx, fg + 2.5, fz, 0, 0, 0, 0.1, 5, 0.1);
    B.add(BOX, m.silk[i], fx + 0.45, fg + 3.2, fz, 0, 0, 0, 0.8, 3.4, 0.04);
  }
  k.avoid.push([x, z, 18]);
}
