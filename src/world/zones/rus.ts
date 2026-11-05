import * as THREE from 'three';
import { terrainHeight, RUS, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const R = RUS;

interface RMats {
  log: THREE.MeshToonMaterial; logDark: THREE.MeshToonMaterial; shingle: THREE.MeshToonMaterial; white: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial; bone: THREE.MeshToonMaterial; iron: THREE.MeshToonMaterial; granite: THREE.MeshToonMaterial;
  birch: THREE.MeshToonMaterial; red: THREE.MeshToonMaterial; blue: THREE.MeshToonMaterial; flag: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): RMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    log: t(0x7a5434, 0.12), logDark: t(0x4a3222, 0.1), shingle: t(0x9aa2a6, 0.2), white: t(0xf2eee4, 0.12),
    gold: k.mats.gold, bone: t(0xe8dcc0, 0.12), iron: t(0x2c2a2a, 0.1), granite: t(0x6a6a70, 0.3),
    birch: t(0xf0ece2, 0.1), red: t(0xb8281e, 0.06), blue: t(0x2a5a9a, 0.08), flag: t(0x3a3a40, 0.2),
  };
}

/**
 * The Birch Kingdom (Act XIV): the many-domed wooden church on its island in
 * Lake Svetloyar, the golden domes of drowned Kitezh just under the water,
 * Baba Yaga's hut on its hen's legs behind a fence of bones, the stone at the
 * crossroads, the great oak with its golden chain on the hill of Buyan,
 * Koschei's black tower on its crag and his court of iron cages, and dark
 * taiga ridges on the horizon.
 */
export function buildRus(k: ZoneKit): void {
  const m = mats(k);
  buildKizhi(k, m);
  buildKitezh(k, m);
  buildHut(k, m);
  buildCrossroads(k, m);
  buildOak(k, m);
  buildTower(k, m);
  buildCourt(k, m);
  buildBirches(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** An onion dome of radius r and height h, its base at the origin. */
function onion(r: number, h: number): THREE.BufferGeometry {
  return lathe([[r * 0.78, 0], [r, h * 0.16], [r * 0.98, h * 0.36], [r * 0.76, h * 0.56], [r * 0.42, h * 0.74], [r * 0.16, h * 0.9], [0.02, h]], 18);
}

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

/** An octagonal log drum of radius r and height h, its base at y. */
function drum(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, r: number, h: number): void {
  k.batch.add(new THREE.CylinderGeometry(r, r, h, 8), mat, x, y + h / 2, z, 0, Math.PI / 8, 0);
}

// --- Kizhi: the Church of the Transfiguration, all wood and twenty-two silver domes, on its island ---------
function buildKizhi(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [cx, cz] = R.kizhi;
  const y = ground(cx, cz);
  // The church: a log octagon rising in three tiers, each ringed with domes on little barrel gables.
  const tiers: [number, number, number, number][] = [[6.2, 7, 8, 1.4], [4.6, 5, 8, 1.2], [3.2, 4.5, 4, 1.0]];
  let base = y;
  drum(k, m.log, cx, base, cz, 7.8, 1.2);
  base += 1.2;
  for (const [r, h, domes, dr] of tiers) {
    drum(k, m.log, cx, base, cz, r, h);
    for (let i = 0; i < domes; i++) {
      const a = (i / domes) * TAU + Math.PI / 8;
      const x = cx + Math.sin(a) * (r + 0.6), z = cz + Math.cos(a) * (r + 0.6);
      B.add(BOX, m.shingle, x, base + h + 0.4, z, 0, a, 0, dr * 1.4, 0.8, 1.2);
      B.add(new THREE.CylinderGeometry(dr * 0.4, dr * 0.45, 0.9, 8), m.log, x, base + h + 1.2, z);
      B.add(onion(dr, dr * 2.2), m.shingle, x, base + h + 1.6, z);
      B.add(BOX, m.gold, x, base + h + 1.6 + dr * 2.3, z, 0, 0, 0, 0.08, 0.7, 0.08);
    }
    base += h;
  }
  // The crowning dome, the biggest of all.
  B.add(new THREE.CylinderGeometry(1.4, 1.6, 2.4, 8), m.log, cx, base + 1.2, cz);
  B.add(onion(2.2, 4.6), m.shingle, cx, base + 2.4, cz);
  B.add(BOX, m.gold, cx, base + 7.6, cz, 0, 0, 0, 0.12, 1.6, 0.12);
  B.add(BOX, m.gold, cx, base + 7.9, cz, 0, 0, 0, 0.9, 0.12, 0.12);
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 7.4, y0: y - 1, y1: base });
  // The bell tower beside it: a log tower with an open belfry under a tall shingled tent roof.
  const bx = cx + 15, bz = cz - 6;
  const by = ground(bx, bz);
  drum(k, m.log, bx, by, bz, 2.6, 7);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(CYL, m.logDark, bx + Math.sin(a) * 2.2, by + 8.4, bz + Math.cos(a) * 2.2, 0, 0, 0, 0.3, 2.8, 0.3);
  }
  B.add(new THREE.ConeGeometry(2.4, 0.6, 12), m.bone, bx, by + 8.6, bz, Math.PI, 0, 0);
  B.add(new THREE.ConeGeometry(3.0, 7, 8), m.shingle, bx, by + 13.3, bz, 0, Math.PI / 8, 0);
  B.add(onion(0.7, 1.6), m.shingle, bx, by + 16.6, bz);
  k.colliders.add({ kind: 'cyl', x: bx, z: bz, r: 2.6, y0: by - 1, y1: by + 9.8 });
  // A log fence round the churchyard, and a jetty out into the lake toward the shore.
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    if (Math.abs(a - Math.PI * 1.5) < 0.15) continue;
    const x = cx + Math.sin(a) * 21, z = cz + Math.cos(a) * 21;
    B.add(BOX, m.logDark, x, ground(x, z) + 0.6, z, 0, a + Math.PI / 2, 0, 3.4, 1.2, 0.3);
  }
  // A landing stage on the island's east side, and the ferry jetty on the far shore where Grigory waits.
  const jy = R.waterLevel + 0.5;
  const pier = (x0: number, z0: number, dir: number, len: number): void => {
    for (let d = 0; d < len; d += 2) {
      const x = x0 + dir * d, z = z0;
      B.add(BOX, m.log, x, jy, z, 0, 0, 0, 2, 0.25, 2.6);
      if (d % 6 === 0) for (const s of [-1, 1]) B.add(CYL, m.logDark, x, jy - 1.5, z + s * 1.2, 0, 0, 0, 0.25, 3, 0.25);
    }
    k.colliders.add({ kind: 'box', x: x0 + (dir * len) / 2, z: z0, hx: len / 2 + 1, hz: 1.3, yaw: 0, y0: jy - 0.3, y1: jy + 0.12 });
  };
  pier(cx + R.kizhiR * 1.1, cz, 1, 12);
  pier(R.jetty[0], R.jetty[1], -1, 22);
  k.avoid.push([cx, cz, R.kizhiR + 2]);
}

// --- Kitezh: the drowned city — white walls and gold domes glinting just under the lake --------------------
function buildKitezh(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [kx, kz] = R.kitezh;
  const top = R.waterLevel;
  // A ring of white church walls standing on the lake bed, their domes rising to just below the surface.
  const churches: [number, number, number][] = [[0, 0, 1.0], [-14, 8, 0.7], [12, 10, 0.75], [-8, -14, 0.65], [14, -10, 0.6]];
  for (const [ox, oz, s] of churches) {
    const x = kx + ox, z = kz + oz, bed = ground(x, z);
    const h = top - 1.6 * s - bed;
    if (h < 1) continue;
    B.add(BOX, m.white, x, bed + h / 2, z, 0, 0.3, 0, 6 * s, h, 6 * s);
    B.add(new THREE.CylinderGeometry(1.6 * s, 1.6 * s, 0.8, 10), m.white, x, top - 1.6 * s + 0.4, z);
    B.add(onion(1.8 * s, 2.4 * s), m.gold, x, top - 1.2 * s, z);
    B.add(BOX, m.gold, x, top + 1.2 * s, z, 0, 0, 0, 0.1, 1.2 * s, 0.1);
  }
  // A bell on the bed beside the great church: the bells of Kitezh still ring.
  B.add(new THREE.CylinderGeometry(0.5, 1.2, 1.6, 12, 1, true), m.gold, kx + 5, ground(kx + 5, kz + 5) + 0.8, kz + 5);
}

// --- Baba Yaga's hut: a log izba on two hen's legs, behind a fence of bones lit by skull lamps -------------
function buildHut(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [hx, hz] = R.hut;
  const y = ground(hx, hz);
  const lift = 3.2;
  // The legs: thighs, shins and splayed toes.
  for (const s of [-1, 1]) {
    const lx = hx + s * 1.3;
    B.add(new THREE.CylinderGeometry(0.55, 0.4, 2.0, 8), m.bone, lx, y + lift - 0.6, hz - 0.4, 0.5, 0, 0);
    B.add(new THREE.CylinderGeometry(0.3, 0.22, 2.0, 7), m.red, lx, y + 1.0, hz + 0.1, -0.35, 0, 0);
    for (const a of [-0.7, 0, 0.7, Math.PI]) B.add(new THREE.ConeGeometry(0.14, 1.2, 5), m.red, lx + Math.sin(a) * 0.5, y + 0.12, hz + 0.1 + Math.cos(a) * 0.5, Math.PI / 2, a, 0);
    k.colliders.add({ kind: 'cyl', x: lx, z: hz, r: 0.6, y0: y - 1, y1: y + lift });
  }
  // The hut: a log box with carved white window frames and a steep shingled roof, smoke curling from the chimney.
  const hy = y + lift;
  for (let i = 0; i < 9; i++) B.add(CYL, m.log, hx, hy + 0.2 + i * 0.32, hz, 0, 0, Math.PI / 2, 0.34, 5.2, 0.34);
  B.add(BOX, m.log, hx, hy + 1.5, hz, 0, 0, 0, 4.8, 3, 4);
  B.add(BOX, m.white, hx, hy + 1.6, hz + 2.05, 0, 0, 0, 1.3, 1.1, 0.1);
  B.add(BOX, m.logDark, hx, hy + 1.6, hz + 2.1, 0, 0, 0, 0.9, 0.8, 0.06);
  B.add(new THREE.ConeGeometry(3.9, 3.4, 4), m.shingle, hx, hy + 4.6, hz, 0, Math.PI / 4, 0, 1, 1, 0.85);
  B.add(BOX, m.granite, hx + 1.2, hy + 5.4, hz - 0.6, 0, 0, 0, 0.6, 1.8, 0.6);
  k.colliders.add({ kind: 'box', x: hx, z: hz, hx: 2.5, hz: 2.2, yaw: 0, y0: hy, y1: hy + 6 });
  // The fence of bones, each post topped with a skull whose eyes glow at dusk.
  const r = rng(1601);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    if (Math.abs(a) < 0.2 || Math.abs(a - TAU) < 0.2) continue;
    const x = hx + Math.sin(a) * (R.hutR - 4), z = hz + Math.cos(a) * (R.hutR - 4), gy = ground(x, z);
    const h = 2.2 + r() * 0.5;
    B.add(CYL, m.bone, x, gy + h / 2, z, 0, 0, (r() - 0.5) * 0.15, 0.22, h, 0.22);
    B.add(new THREE.SphereGeometry(0.34, 8, 6), m.bone, x, gy + h + 0.25, z);
    for (const e of [-0.12, 0.12]) B.add(new THREE.SphereGeometry(0.07, 5, 4), k.mats.glow, x + Math.sin(a + Math.PI) * 0.3 + Math.cos(a) * e, gy + h + 0.3, z + Math.cos(a + Math.PI) * 0.3 - Math.sin(a) * e);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.25, y0: gy - 1, y1: gy + h + 0.5 });
  }
  // Her mortar and pestle, and a cauldron on the fire.
  const mx = hx - 6, mz = hz + 5, my = ground(mx, mz);
  B.add(new THREE.CylinderGeometry(0.9, 0.6, 1.4, 12), m.logDark, mx, my + 0.7, mz);
  B.add(CYL, m.log, mx + 0.3, my + 1.6, mz, 0, 0, 0.3, 0.16, 2.4, 0.16);
  const cx = hx + 6, cz = hz + 6, cy = ground(cx, cz);
  B.add(new THREE.SphereGeometry(0.9, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), m.iron, cx, cy + 1.0, cz);
  B.add(new THREE.SphereGeometry(0.35, 6, 4), k.mats.glow, cx, cy + 0.25, cz);
  k.avoid.push([hx, hz, R.hutR]);
}

// --- The stone at the crossroads: "go right and lose your horse, go left and lose yourself" ---------------
function buildCrossroads(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [sx, sz] = R.stone;
  const y = ground(sx, sz);
  B.add(roughen(new THREE.DodecahedronGeometry(1.6, 1), 0.12, 1602), m.granite, sx, y + 1.2, sz, 0, 0.4, 0, 1.2, 1.4, 0.8);
  B.add(BOX, m.white, sx + 0.05, y + 1.5, sz + 1.25, 0, 0, 0, 1.6, 1.0, 0.05);
  for (let i = 0; i < 3; i++) B.add(BOX, m.iron, sx + 0.05, y + 1.8 - i * 0.28, sz + 1.29, 0, 0, 0, 1.2, 0.05, 0.02);
  k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 1.7, y0: y - 1, y1: y + 2.6 });
  // A fallen bogatyr's helmet and spear beside it.
  B.add(new THREE.ConeGeometry(0.35, 0.8, 10), m.iron, sx + 2.2, y + 0.3, sz + 0.6, 0.5, 0, 1.2);
  B.add(CYL, m.logDark, sx - 2, y + 0.15, sz + 1.4, 0, 0.6, Math.PI / 2, 0.08, 3.2, 0.08);
}

// --- The oak of Buyan: a vast oak with a golden chain wound round it, and the chest hanging in its arms ----
function buildOak(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [ox, oz] = R.oak;
  const y = ground(ox, oz);
  B.add(roughen(new THREE.CylinderGeometry(1.8, 2.8, 12, 12), 0.08, 1603), m.logDark, ox, y + 6, oz);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    B.add(new THREE.CylinderGeometry(0.5, 0.9, 9, 8), m.logDark, ox + Math.sin(a) * 3.5, y + 13, oz + Math.cos(a) * 3.5, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
  }
  for (const [dx, dy, dz, s] of [[0, 17, 0, 7], [-6, 14, 2, 5], [6, 15, -2, 5.4], [2, 14, 6, 4.6], [-3, 15, -6, 4.8]]) {
    B.add(new THREE.IcosahedronGeometry(1, 1), k.mats.foliageDark, ox + dx, y + dy, oz + dz, 0, 0, 0, s, s * 0.62, s);
  }
  // The golden chain spiralling up the trunk.
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = t * TAU * 3.2;
    const r = 2.9 - t * 0.9;
    B.add(new THREE.TorusGeometry(0.22, 0.06, 5, 10), m.gold, ox + Math.sin(a) * r, y + 1 + t * 9.5, oz + Math.cos(a) * r, 0, a, (i % 2) * Math.PI / 2);
  }
  // The iron-bound chest on chains from the lowest bough: Koschei's death is inside.
  const cx = ox + 4.2, cz = oz + 3.2, cy = y + 6.4;
  B.add(BOX, m.log, cx, cy, cz, 0, 0.6, 0, 1.4, 1.0, 0.9);
  for (const dx of [-0.5, 0.5]) B.add(BOX, m.iron, cx + dx * Math.cos(0.6), cy, cz - dx * Math.sin(0.6), 0, 0.6, 0, 0.1, 1.05, 0.95);
  B.add(CYL, m.iron, cx, cy + 2.4, cz, 0, 0, 0, 0.05, 3.6, 0.05);
  k.colliders.add({ kind: 'cyl', x: ox, z: oz, r: 2.8, y0: y - 1, y1: y + 12 });
  k.avoid.push([ox, oz, 12]);
}

// --- Koschei's tower: black stone on a crag, one green window --------------------------------------------
function buildTower(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [tx, tz] = R.tower;
  const top = ground(tx, tz);
  const r = rng(1604);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = 10 + r() * 16;
    const x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d, y = ground(x, z);
    const h = 6 + r() * 10;
    B.add(roughen(new THREE.CylinderGeometry(1.0, 2.6 + r() * 1.5, h, 6), 0.15, 1610 + i, 0.05), m.granite, x, y + h / 2 - 1, z, 0, r() * TAU, 0);
    k.colliders.add({ kind: 'cyl', x, z, r: 2.4, y0: y - 1, y1: y + h });
  }
  B.add(new THREE.CylinderGeometry(3.6, 4.4, 22, 8), m.iron, tx, top + 11, tz, 0, Math.PI / 8, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(BOX, m.iron, tx + Math.sin(a) * 3.9, top + 22.6, tz + Math.cos(a) * 3.9, 0, a, 0, 1.2, 1.4, 0.6);
  }
  B.add(new THREE.ConeGeometry(4.4, 9, 8), m.flag, tx, top + 27.8, tz, 0, Math.PI / 8, 0);
  B.add(BOX, k.mats.glow, tx, top + 17, tz + 3.75, 0, 0, 0, 1.0, 1.8, 0.1);
  k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 4.4, y0: top - 1, y1: top + 23 });
  k.avoid.push([tx, tz, 26]);
}

// --- Koschei's court: black flagstones, iron cages and standing stones -----------------------------------
function buildCourt(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [fx, fz] = R.field;
  const y = ground(fx, fz);
  B.add(new THREE.CylinderGeometry(30, 30, 0.2, 40), m.flag, fx, y + 0.02, fz);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const x = fx + Math.sin(a) * 28, z = fz + Math.cos(a) * 28;
    if (z < fz - 24 && Math.abs(x - fx) < 8) continue;
    block(k, m.granite, x, y, z, 1.4, 4 + (i % 3), 1.0, a);
  }
  // Cages hanging from gibbets: the princes Koschei turned to stone.
  for (const [ox, oz] of [[-16, 10], [16, 12], [0, 20]]) {
    const x = fx + ox, z = fz + oz;
    B.add(CYL, m.iron, x, y + 3, z, 0, 0, 0, 0.18, 6, 0.18);
    B.add(BOX, m.iron, x + 1.2, y + 5.9, z, 0, 0, 0, 2.6, 0.18, 0.18);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU;
      B.add(CYL, m.iron, x + 2.4 + Math.sin(a) * 0.7, y + 4.4, z + Math.cos(a) * 0.7, 0, 0, 0, 0.05, 1.8, 0.05);
    }
    B.add(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 10), m.iron, x + 2.4, y + 3.5, z);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.3, y0: y - 1, y1: y + 6 });
  }
  // His throne of antlers and bone at the north edge.
  block(k, m.flag, fx, y, fz + 26, 3, 0.8, 2.4);
  B.add(BOX, m.bone, fx, y + 2.6, fz + 27, 0, 0, 0, 2.4, 3.6, 0.4);
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) B.add(new THREE.ConeGeometry(0.12, 1.6, 5), m.bone, fx + s * (0.8 + j * 0.4), y + 4.8 + j * 0.3, fz + 27, 0, 0, -s * (0.3 + j * 0.25));
}

// --- Birch groves: white trunks with black flecks round the lake and along the roads ---------------------
function buildBirches(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const r = rng(1605);
  const groves: [number, number][] = [[-120, 40], [-60, 170], [100, 180], [140, -40], [-150, -120], [60, -110]];
  for (const [gx, gz] of groves) {
    for (let i = 0; i < 16; i++) {
      const a = r() * TAU, d = r() * 22;
      const x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, y = ground(x, z);
      if (k.avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      const h = 8 + r() * 5;
      B.add(new THREE.CylinderGeometry(0.16, 0.24, h, 6), m.birch, x, y + h / 2, z, (r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.08);
      for (let j = 0; j < 4; j++) B.add(BOX, m.iron, x + 0.2, y + 1.5 + j * 1.8 + r(), z, 0, r() * TAU, 0, 0.06, 0.12, 0.3);
      B.add(new THREE.SphereGeometry(1, 8, 6), k.mats.foliage, x, y + h - 0.4, z, 0, 0, 0, 1.8, 2.6, 1.8);
      k.colliders.add({ kind: 'cyl', x, z, r: 0.25, y0: y - 1, y1: y + h });
    }
  }
}

function buildHorizon(k: ZoneKit): void {
  // Dark taiga ridges all round, and the domes of a far monastery to the east.
  const ranges: [number, number, number, number, number][] = [[-500, 420, 60, 520, 161], [480, 380, 70, 480, 162], [600, -200, 55, 460, 163], [-560, -300, 65, 480, 164], [0, -640, 50, 600, 165]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 6), k.mats.far(seed % 2 ? 0x2a3a2e : 0x3a4a3e, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  const mx = 640 * HORIZON_SCALE, mz = 60 * HORIZON_SCALE, my = terrainHeight(mx, mz);
  k.farBatch.add(new THREE.BoxGeometry(60, 30, 40), k.mats.far(0xe8e4dc, 0.5), mx, my + 15, mz);
  for (const [dx, dz, s] of [[0, 0, 1.4], [-18, 12, 0.9], [18, 12, 0.9], [-18, -12, 0.9], [18, -12, 0.9]]) {
    k.farBatch.add(onion(8 * s, 18 * s), k.mats.far(0xd8a830, 0.45), mx + dx, my + 30, mz + dz);
  }
}
