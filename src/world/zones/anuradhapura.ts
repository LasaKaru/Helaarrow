import * as THREE from 'three';
import { terrainHeight, ANURADHA, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { dagoba, hipRoof, lathe, massif, roughen } from './shapes';
import { buildDambulla } from './caves';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface AMats {
  lime: THREE.MeshToonMaterial; limestone: THREE.MeshToonMaterial; granite: THREE.MeshToonMaterial; sand: THREE.MeshToonMaterial;
  brick: THREE.MeshToonMaterial; brickDark: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial;
  elephant: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial; water: THREE.MeshToonMaterial; rock: THREE.MeshToonMaterial;
  saffron: THREE.MeshToonMaterial; leaf: THREE.MeshToonMaterial; lotus: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): AMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    lime: k.mats.white, limestone: t(0xd8d0bc, 0.25), granite: t(0xb4ab9a, 0.3), sand: t(0xe8dcc0, 0.25),
    brick: t(0xa8553a, 0.2), brickDark: t(0x7a3a28, 0.2), tile: t(0xb0502e, 0.15), wood: t(0x5a3a22, 0.08),
    elephant: t(0xc8c0ae, 0.28), gold: k.mats.gold, water: k.mats.water, rock: t(0x8a7a6a, 0.35),
    saffron: t(0xe8902a, 0.06), leaf: k.mats.foliage, lotus: k.mats.lotus,
  };
}

/**
 * Kingdom of Anuradhapura (README §12.7): the first great capital of Lanka.
 * Ruwanweli Seya on its elephant wall, the red-brick mound of Jetavana,
 * the pillared vatadage of Thuparama, the Sacred Bo Tree on its golden
 * terraces, the Twin Ponds, the rock temple of Isurumuniya, the Samadhi
 * Buddha, the 1,600 pillars of the Brazen Palace, the old duel field, the
 * great tank with its bund and sluice, and Mihintale on the horizon.
 */
export function buildAnuradhapura(k: ZoneKit): void {
  const m = mats(k);
  buildRuwanweli(k, m);
  buildJetavana(k, m);
  buildThuparama(k, m);
  buildBodhi(k, m);
  buildPonds(k, m);
  buildIsurumuniya(k, m);
  buildSamadhi(k, m);
  buildBrazenPalace(k, m);
  buildDuelField(k, m);
  buildTank(k, m);
  buildRoadside(k, m);
  buildDambulla(k);
  buildHorizon(k);
}

/** A white dagoba: base rings, dome, harmika and gilt spire, with colliders for each part. */
function whiteDagoba(k: ZoneKit, m: AMats, x: number, y: number, z: number, r: number, body = m.lime, spire = true): void {
  const parts = dagoba(r);
  parts.forEach((g, i) => {
    if (i === 3 && !spire) return;
    k.batch.add(g, i === 3 ? m.gold : body, x, y, z);
  });
  k.colliders.add({ kind: 'cyl', x, z, r: r * 1.25, y0: y - 2, y1: y + r * 0.36 });
  k.colliders.add({ kind: 'cyl', x, z, r: r * 0.85, y0: y, y1: y + r * 1.15 });
  k.colliders.add({ kind: 'box', x, z, hx: r * 0.21, hz: r * 0.21, yaw: 0, y0: y, y1: y + r * 1.5 });
}

/** A half-moon threshold stone at the foot of a stair, facing `yaw`. */
function moonstone(k: ZoneKit, m: AMats, x: number, y: number, z: number, yaw: number, s = 1): void {
  const rings: [number, THREE.Material][] = [[1.9, m.granite], [1.6, m.sand], [1.25, m.granite], [0.9, m.limestone], [0.5, m.granite]];
  rings.forEach(([rad, mat], i) => k.batch.add(new THREE.CylinderGeometry(rad * s, rad * s, 0.06, 20, 1, false, -Math.PI / 2, Math.PI), mat, x, y + 0.04 + i * 0.012, z, 0, yaw, 0));
  k.batch.add(new THREE.CylinderGeometry(0.3 * s, 0.3 * s, 0.07, 12, 1, false, -Math.PI / 2, Math.PI), m.lotus, x, y + 0.11, z, 0, yaw, 0);
}

const GUARD_TOP = (() => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 12, 1, false, Math.PI / 2, Math.PI);
  g.rotateX(Math.PI / 2);
  return g;
})();

/** A guardstone (muragala) standing beside a stair. */
function guardstone(k: ZoneKit, m: AMats, x: number, y: number, z: number, yaw: number): void {
  k.batch.add(BOX, m.granite, x, y + 0.75, z, 0, yaw, 0, 1, 1.5, 0.2);
  k.batch.add(GUARD_TOP, m.granite, x, y + 1.5, z, 0, yaw, 0);
  k.colliders.add({ kind: 'box', x, z, hx: 0.5, hz: 0.12, yaw, y0: y - 1, y1: y + 2 });
}

/** A flight of steps climbing `h` metres towards `yaw` (local +Z points down the stair). */
function stair(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, yaw: number, width: number, h: number, steps: number): void {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rise = h / steps, run = 0.9;
  for (let i = 0; i < steps; i++) {
    const top = rise * (i + 1);
    const d = (steps - i - 0.5) * run;
    const sx = x + fx * d, sz = z + fz * d;
    k.batch.add(BOX, mat, sx, y + top / 2, sz, 0, yaw, 0, width, top, run);
    k.colliders.add({ kind: 'box', x: sx, z: sz, hx: width / 2, hz: run / 2, yaw, y0: y - 1, y1: y + top });
  }
}

// --- Ruwanweli Seya ---------------------------------------------------------------------------------
function buildRuwanweli(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.ruwanweli;
  const g = 3;
  const B = k.batch;
  // The sand terrace and the raised salapatala court on its elephant wall.
  const T1 = 1.0, T2 = 1.2, H1 = 36, H2 = 30;
  B.add(BOX, m.sand, cx, g + T1 / 2, cz, 0, 0, 0, H1 * 2, T1, H1 * 2);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: H1, hz: H1, yaw: 0, y0: g - 2, y1: g + T1 });
  B.add(BOX, m.limestone, cx, g + T1 + T2 / 2, cz, 0, 0, 0, H2 * 2, T2, H2 * 2);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: H2, hz: H2, yaw: 0, y0: g - 2, y1: g + T1 + T2 });
  // The elephant wall: a row of elephants shouldering the court on all four sides.
  const elephant = (ex: number, ez: number, yaw: number): void => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    B.add(BOX, m.elephant, ex, g + T1 + 0.5, ez, 0, yaw, 0, 1.6, 1.0, 0.5);
    B.add(new THREE.SphereGeometry(0.55, 10, 8), m.elephant, ex + fx * 0.35, g + T1 + 0.75, ez + fz * 0.35, 0, yaw, 0, 1, 1, 0.8);
    B.add(new THREE.CylinderGeometry(0.12, 0.18, 0.9, 8), m.elephant, ex + fx * 0.75, g + T1 + 0.35, ez + fz * 0.75, 0.25 * fz, 0, -0.25 * fx);
    for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.06, 0.4, 5), m.lime, ex + fx * 0.7 + Math.cos(yaw) * s * 0.25, g + T1 + 0.6, ez + fz * 0.7 - Math.sin(yaw) * s * 0.25, Math.PI / 2 * fz, 0, -Math.PI / 2 * fx);
  };
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (let i = -11; i <= 11; i++) {
      if (Math.abs(i) <= 2) continue; // the stairway
      elephant(cx + fx * (H2 + 0.1) + rx * i * 2.4, cz + fz * (H2 + 0.1) + rz * i * 2.4, yaw);
    }
    // Stairs up both terraces, with a moonstone and guardstones at the foot.
    const sx = cx + fx * H1, sz = cz + fz * H1;
    stair(k, m.granite, sx, g, sz, yaw, 6, T1, 2);
    const ux = cx + fx * H2, uz = cz + fz * H2;
    stair(k, m.granite, ux, g + T1, uz, yaw, 6, T2, 3);
    moonstone(k, m, sx + fx * 2.6, g, sz + fz * 2.6, yaw);
    for (const s of [-1, 1]) guardstone(k, m, sx + fx * 2 + rx * s * 3.6, g, sz + fz * 2 + rz * s * 3.6, yaw);
    // A vahalkada: the frontispiece against the dome's base, with its pillars and animal friezes.
    const vx = cx + fx * 23.6, vz = cz + fz * 23.6, top = g + T1 + T2;
    B.add(BOX, m.limestone, vx, top + 3.2, vz, 0, yaw, 0, 9, 6.4, 1.2);
    for (const s of [-1, 1]) {
      B.add(BOX, m.limestone, vx + rx * s * 4.2, top + 4, vz + rz * s * 4.2, 0, yaw, 0, 0.9, 8, 0.9);
      B.add(new THREE.SphereGeometry(0.5, 8, 6), m.lime, vx + rx * s * 4.2, top + 8.4, vz + rz * s * 4.2);
    }
    for (let row = 0; row < 3; row++) B.add(BOX, row % 2 ? m.elephant : m.sand, vx + fx * 0.62, top + 1.2 + row * 1.8, vz + fz * 0.62, 0, yaw, 0, 8.6, 0.5, 0.05);
    k.colliders.add({ kind: 'box', x: vx, z: vz, hx: 4.6, hz: 0.6, yaw, y0: top - 1, y1: top + 6.4 });
    // Lamp stands and a flower altar before each face.
    const ax = cx + fx * 26.5, az = cz + fz * 26.5;
    B.add(BOX, m.granite, ax, top + 0.45, az, 0, yaw, 0, 3.2, 0.9, 1.2);
    for (let j = -3; j <= 3; j++) B.add(new THREE.SphereGeometry(0.14, 6, 5), j % 2 ? m.lotus : m.lime, ax + rx * j * 0.4, top + 1, az + rz * j * 0.4);
    k.colliders.add({ kind: 'box', x: ax, z: az, hx: 1.6, hz: 0.6, yaw, y0: top - 1, y1: top + 0.9 });
  }
  // The Great Stupa itself: Dutugemunu's bubble of lime, a gilt spire with its crystal.
  const top = g + T1 + T2;
  whiteDagoba(k, m, cx, top, cz, 19);
  B.add(new THREE.OctahedronGeometry(0.9, 0), k.mats.glow, cx, top + 19 * 2.45 + 0.6, cz);
  // Prayer-flag lines from the spire down to the terrace corners.
  const flags = [0x2a4aa8, 0xf2c22e, 0xc8281e, 0xf4f0e6, 0xe8902a].map((c) => k.palette.blend(toonUnique(c), c, 'stone', 0.05));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const ax = cx + sx * (H2 - 1), az = cz + sz * (H2 - 1), ay = top + 0.5;
    const bx = cx + sx * 3, bz = cz + sz * 3, by = top + 19 * 1.5;
    for (let i = 1; i < 30; i++) {
      const f = i / 30;
      const sag = Math.sin(f * Math.PI) * 2.5;
      B.add(BOX, flags[i % 5], ax + (bx - ax) * f, ay + (by - ay) * f - sag, az + (bz - az) * f, 0, Math.atan2(bx - ax, bz - az), 0, 0.03, 0.45, 0.3);
    }
  }
  k.avoid.push([cx, cz, 48]);
}

// --- Jetavana ----------------------------------------------------------------------------------------
function buildJetavana(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.jetavana;
  const g = 3;
  const B = k.batch;
  B.add(BOX, m.brick, cx, g + 0.6, cz, 0, 0, 0, 62, 1.2, 62);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 31, hz: 31, yaw: 0, y0: g - 2, y1: g + 1.2 });
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    stair(k, m.brickDark, cx + fx * 31, g, cz + fz * 31, yaw, 7, 1.2, 3);
    moonstone(k, m, cx + fx * 34.4, g, cz + fz * 34.4, yaw);
  }
  // The brick mound: once the third tallest building in the world, now unplastered, with grass and saplings on its shoulders.
  const r = 22;
  const top = g + 1.2;
  whiteDagoba(k, m, cx, top, cz, r, m.brick, false);
  B.add(new THREE.CylinderGeometry(r * 0.12, r * 0.15, r * 0.3, 10), m.brickDark, cx, top + r * 1.65, cz);
  const rr = rng(911);
  for (let i = 0; i < 26; i++) {
    const a = rr() * TAU, el = 0.35 + rr() * 0.75;
    const px = cx + Math.cos(a) * Math.cos(el) * r, pz = cz + Math.sin(a) * Math.cos(el) * r;
    const py = top + r * 0.36 + Math.sin(el) * r * 0.92;
    B.add(new THREE.IcosahedronGeometry(0.8 + rr() * 1.2, 0), i % 3 ? m.leaf : k.mats.foliageDark, px, py, pz, 0, 0, 0, 1, 0.6, 1);
  }
  // Ruined monastery foundations in the grounds.
  for (const [dx, dz, w, d] of [[-44, 10, 14, 9], [-40, -26, 10, 12], [42, -30, 12, 8]] as const) {
    const x = cx + dx, z = cz + dz, y = terrainHeight(x, z);
    for (const [ox, oz, sx, sz] of [[0, d / 2, w, 0.8], [0, -d / 2, w, 0.8], [w / 2, 0, 0.8, d], [-w / 2, 0, 0.8, d]] as const) {
      B.add(BOX, m.brickDark, x + ox, y + 0.5, z + oz, 0, 0, 0, sx, 1 + ((ox + oz) % 2 === 0 ? 0.4 : 0), sz);
    }
    for (let i = 0; i < 4; i++) B.add(BOX, m.granite, x - w / 3 + (i % 2) * (w * 0.66), y + 1.4, z - d / 4 + Math.floor(i / 2) * (d / 2), 0, 0, 0, 0.45, 2.8, 0.45);
  }
  k.avoid.push([cx, cz, 50]);
}

// --- Thuparama vatadage ------------------------------------------------------------------------------
function buildThuparama(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.thuparama;
  const g = 4;
  const B = k.batch;
  B.add(new THREE.CylinderGeometry(13, 13.4, 1.4, 40), m.granite, cx, g + 0.7, cz);
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 13.2, y0: g - 2, y1: g + 1.4 });
  stair(k, m.granite, cx, g, cz - 13, Math.PI, 4, 1.4, 3);
  moonstone(k, m, cx, g, cz - 16.4, Math.PI, 0.9);
  for (const s of [-1, 1]) guardstone(k, m, cx + s * 2.6, g, cz - 15.6, Math.PI);
  const top = g + 1.4;
  whiteDagoba(k, m, cx, top, cz, 5.2);
  // Three rings of slender stone pillars with carved capitals: the vatadage that once carried a roof.
  for (const [rad, n, h] of [[7.2, 16, 5.4], [9.2, 20, 4.6], [11.4, 26, 3.8]] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.1;
      const x = cx + Math.sin(a) * rad, z = cz + Math.cos(a) * rad;
      B.add(new THREE.CylinderGeometry(0.2, 0.24, h, 8), m.limestone, x, top + h / 2, z);
      B.add(BOX, m.limestone, x, top + h + 0.2, z, 0, a, 0, 0.7, 0.4, 0.5);
      k.colliders.add({ kind: 'cyl', x, z, r: 0.25, y0: top - 1, y1: top + h + 0.4 });
    }
  }
  k.avoid.push([cx, cz, 20]);
}

// --- Sri Maha Bodhi ------------------------------------------------------------------------------------
function buildBodhi(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.bodhi;
  const g = 3.5;
  const B = k.batch;
  B.add(BOX, m.lime, cx, g + 0.6, cz, 0, 0, 0, 24, 1.2, 24);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 12, hz: 12, yaw: 0, y0: g - 2, y1: g + 1.2 });
  B.add(BOX, m.lime, cx, g + 1.8, cz, 0, 0, 0, 15, 1.2, 15);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 7.5, hz: 7.5, yaw: 0, y0: g - 2, y1: g + 2.4 });
  stair(k, m.granite, cx, g, cz - 12, Math.PI, 4, 1.2, 2);
  stair(k, m.granite, cx, g + 1.2, cz - 7.5, Math.PI, 3, 1.2, 2);
  moonstone(k, m, cx, g, cz - 14.4, Math.PI, 0.9);
  const top = g + 2.4;
  // The golden railing round the upper terrace.
  for (let i = 0; i < 48; i++) {
    const side = Math.floor(i / 12), f = (i % 12) / 12 - 0.5 + 1 / 24;
    const [x, z] = side === 0 ? [cx + f * 14.6, cz + 7.3] : side === 1 ? [cx + 7.3, cz - f * 14.6] : side === 2 ? [cx - f * 14.6, cz - 7.3] : [cx - 7.3, cz + f * 14.6];
    if (side === 2 && Math.abs(f) < 0.12) continue;
    B.add(CYL, m.gold, x, top + 0.6, z, 0, 0, 0, 0.12, 1.2, 0.12);
  }
  for (const [x, z, sx, sz] of [[cx, cz + 7.3, 14.6, 0.1], [cx + 7.3, cz, 0.1, 14.6], [cx - 7.3, cz, 0.1, 14.6]] as const) B.add(BOX, m.gold, x, top + 1.15, z, 0, 0, 0, sx, 0.1, sz);
  // The tree: a gnarled trunk propped on golden crutches, and a wide crown of heart-shaped leaves.
  B.add(new THREE.CylinderGeometry(0.9, 1.4, 6, 10), m.wood, cx, top + 3, cz);
  for (const [dx, dz, lean] of [[2.2, 0.6, 0.5], [-1.8, 1.4, -0.6], [0.4, -2.2, 0.55]] as const) {
    B.add(new THREE.CylinderGeometry(0.4, 0.6, 5.2, 8), m.wood, cx + dx * 0.6, top + 6.4, cz + dz * 0.6, dz * 0.25, 0, -lean);
    B.add(CYL, m.gold, cx + dx * 1.5, top + 2.6, cz + dz * 1.5, 0, 0, 0, 0.14, 5.2, 0.14);
  }
  const rr = rng(1031);
  for (let i = 0; i < 16; i++) {
    const a = rr() * TAU, d = 1.5 + rr() * 5.5;
    B.add(new THREE.IcosahedronGeometry(1.8 + rr() * 1.6, 1), i % 4 === 0 ? k.mats.foliageDark : m.leaf, cx + Math.cos(a) * d, top + 8 + rr() * 4, cz + Math.sin(a) * d, 0, 0, 0, 1, 0.7, 1);
  }
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.3, y0: top - 1, y1: top + 7 });
  // Oil-lamp stands round the lower terrace.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const x = cx + Math.sin(a) * 15.5, z = cz + Math.cos(a) * 15.5, y = terrainHeight(x, z);
    B.add(BOX, m.granite, x, y + 0.6, z, 0, a, 0, 0.5, 1.2, 0.5);
    B.add(new THREE.CylinderGeometry(0.5, 0.25, 0.3, 10), m.tile, x, y + 1.35, z);
    B.add(new THREE.ConeGeometry(0.12, 0.35, 6), k.mats.glow, x, y + 1.65, z);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.35, y0: y - 1, y1: y + 1.5 });
  }
  k.avoid.push([cx, cz, 20]);
}

// --- Kuttam Pokuna: the twin ponds ----------------------------------------------------------------------
function buildPonds(k: ZoneKit, m: AMats): void {
  const [px, pz] = ANURADHA.ponds;
  const g = 3;
  const B = k.batch;
  for (const [cz, hx, hz] of [[pz + 20, 6, 10], [pz - 9, 6, 15]] as const) {
    // Stone treads on each step of the carved pit (the terrain steps down a metre at a time).
    for (let s = 0; s < 4; s++) {
      const o = 1 - 0.075 * s, i = 1 - 0.075 * (s + 1);
      const y = g - s + 0.03;
      const tx = hx * (o - i), tz = hz * (o - i);
      for (const sd of [-1, 1]) {
        B.add(BOX, m.granite, px + sd * hx * (o + i) / 2, y, cz, 0, 0, 0, tx, 0.08, hz * o * 2);
        B.add(BOX, m.granite, px, y, cz + sd * hz * (o + i) / 2, 0, 0, 0, hx * o * 2, 0.08, tz);
      }
    }
    // The water, and a low kerb round the rim.
    B.add(BOX, m.water, px, ANURADHA.pondLevel, cz, 0, 0, 0, hx * 1.7, 0.06, hz * 1.7);
    for (const sd of [-1, 1]) {
      B.add(BOX, m.limestone, px + sd * (hx + 0.3), g + 0.25, cz, 0, 0, 0, 0.6, 0.5, hz * 2 + 1.2);
      B.add(BOX, m.limestone, px, g + 0.25, cz + sd * (hz + 0.3), 0, 0, 0, hx * 2 + 1.2, 0.5, 0.6);
    }
    // Lotus pads on the water.
    const rr = rng(Math.round(cz * 7));
    for (let j = 0; j < 7; j++) B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10), k.mats.tea, px + (rr() - 0.5) * hx * 1.3, ANURADHA.pondLevel + 0.05, cz + (rr() - 0.5) * hz * 1.3);
  }
  // The five-hooded naga stone that guards the north pond's inlet.
  const nx = px, nz = pz + 31.6;
  B.add(BOX, m.granite, nx, g + 1, nz, 0, 0, 0, 1.4, 2, 0.4);
  for (let i = -2; i <= 2; i++) B.add(new THREE.SphereGeometry(0.32, 8, 6), m.granite, nx + i * 0.32, g + 2.2 - Math.abs(i) * 0.12, nz - 0.1, 0, 0, 0, 1, 1.3, 0.5);
  k.colliders.add({ kind: 'box', x: nx, z: nz, hx: 0.7, hz: 0.3, yaw: 0, y0: g - 1, y1: g + 2.4 });
  k.avoid.push([px, pz, 30]);
}

// --- Isurumuniya ---------------------------------------------------------------------------------------
function buildIsurumuniya(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.isurumuniya;
  const g = 2;
  const B = k.batch;
  // The great boulders the temple is built against.
  const rocks: [number, number, number, number][] = [[0, 12, 11, 1], [-10, 16, 8, 2], [9, 15, 7.5, 3], [3, 22, 7, 4]];
  for (const [dx, dz, r, seed] of rocks) {
    B.add(roughen(new THREE.DodecahedronGeometry(r, 1), 0.18, seed, 0.1), m.rock, cx + dx, g + r * 0.55, cz + dz, 0, seed, 0, 1.1, 0.8, 1);
    k.colliders.add({ kind: 'cyl', x: cx + dx, z: cz + dz, r: r * 0.95, y0: g - 2, y1: g + r * 1.2 });
  }
  // Elephants carved into the rock at the water's edge, bathing.
  for (const s of [-1, 0, 1]) {
    const ex = cx + s * 3.2, ez = cz + 2.2;
    B.add(new THREE.SphereGeometry(0.9, 10, 8), m.granite, ex, g + 0.9, ez, 0, 0, 0, 1.2, 0.9, 0.5);
    B.add(new THREE.CylinderGeometry(0.15, 0.25, 1.1, 8), m.granite, ex, g + 0.4, ez - 0.45, 0.3, 0, 0);
  }
  // The little image house on the rock's south face, and a white dagoba on the summit.
  const sx = cx + 8, sz = cz + 4;
  B.add(BOX, m.lime, sx, g + 1.8, sz, 0, 0, 0, 6, 3.6, 4.4);
  B.add(hipRoof(6, 4.4, 2.2, 0.6), m.tile, sx, g + 3.6, sz);
  B.add(BOX, k.mats.ink, sx, g + 1.4, sz - 2.22, 0, 0, 0, 1.2, 2.2, 0.06);
  k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 3, hz: 2.2, yaw: 0, y0: g - 1, y1: g + 3.6 });
  moonstone(k, m, sx, g, sz - 3.4, Math.PI, 0.7);
  whiteDagoba(k, m, cx, g + 11 * 1.15, cz + 12, 2.4);
  // The pool before the rock.
  B.add(new THREE.CylinderGeometry(1, 1, 0.06, 28), m.water, cx, g - 1.1, cz - 10, 0, 0, 0, 9, 1, 5.4);
  k.avoid.push([cx, cz + 10, 26]);
}

// --- Samadhi Buddha -----------------------------------------------------------------------------------
function buildSamadhi(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.samadhi;
  const g = 2.5;
  const B = k.batch;
  B.add(BOX, m.granite, cx, g + 0.4, cz, 0, 0, 0, 7, 0.8, 6);
  // Seated in deep meditation, hands resting in his lap.
  const y = g + 0.8;
  B.add(new THREE.SphereGeometry(1.6, 14, 10), m.limestone, cx, y + 0.55, cz, 0, 0, 0, 1.25, 0.45, 0.95);
  B.add(new THREE.CylinderGeometry(0.85, 1.15, 2, 12), m.limestone, cx, y + 1.9, cz);
  B.add(new THREE.SphereGeometry(0.58, 12, 10), m.limestone, cx, y + 3.3, cz);
  B.add(new THREE.SphereGeometry(0.32, 10, 8), m.limestone, cx, y + 3.85, cz);
  B.add(new THREE.SphereGeometry(0.42, 10, 8), m.limestone, cx, y + 1.05, cz - 0.8, 0, 0, 0, 1.4, 0.5, 0.7);
  for (const s of [-1, 1]) B.add(new THREE.SphereGeometry(0.35, 8, 6), m.limestone, cx + s * 1.05, y + 2.5, cz, 0, 0, 0, 0.8, 1.4, 0.8);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 3.5, hz: 3, yaw: 0, y0: g - 1, y1: g + 0.8 });
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.8, y0: g, y1: y + 3.4 });
  // Flowers on the altar slab before him.
  B.add(BOX, m.granite, cx, g + 0.5, cz - 4, 0, 0, 0, 3, 1, 0.9);
  for (let i = -4; i <= 4; i++) B.add(new THREE.SphereGeometry(0.13, 6, 5), i % 2 ? m.lotus : m.lime, cx + i * 0.3, g + 1.08, cz - 4);
  k.colliders.add({ kind: 'box', x: cx, z: cz - 4, hx: 1.5, hz: 0.45, yaw: 0, y0: g - 1, y1: g + 1 });
  k.avoid.push([cx, cz, 10]);
}

// --- Lovamahapaya: the Brazen Palace ----------------------------------------------------------------------
function buildBrazenPalace(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.brazen;
  const g = 3;
  const B = k.batch;
  const N = 20, S = 2.4;
  B.add(BOX, m.granite, cx, g + 0.2, cz, 0, 0, 0, N * S + 2, 0.4, N * S + 2);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: N * S / 2 + 1, hz: N * S / 2 + 1, yaw: 0, y0: g - 2, y1: g + 0.4 });
  const rr = rng(1600);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = cx + (i - (N - 1) / 2) * S, z = cz + (j - (N - 1) / 2) * S;
    const h = 2.6 + rr() * 1.0 - (rr() < 0.08 ? 1.6 : 0);
    B.add(BOX, m.limestone, x, g + 0.4 + h / 2, z, 0, (rr() - 0.5) * 0.06, 0, 0.5, h, 0.5);
    k.colliders.add({ kind: 'box', x, z, hx: 0.25, hz: 0.25, yaw: 0, y0: g - 1, y1: g + 0.4 + h });
  }
  k.avoid.push([cx, cz, 30]);
}

// --- The duel field of the elephant kings (Riri Yaka's arena) ---------------------------------------------
function buildDuelField(k: ZoneKit, m: AMats): void {
  const [cx, cz] = ANURADHA.field;
  const g = 3;
  const B = k.batch;
  // A ring of stone war elephants facing the field, and broken pillars between them.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const x = cx + Math.sin(a) * 36, z = cz + Math.cos(a) * 36, yaw = a + Math.PI;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    B.add(BOX, m.granite, x, g + 0.5, z, 0, yaw, 0, 3, 1, 4.4);
    B.add(new THREE.SphereGeometry(1.5, 10, 8), m.elephant, x, g + 2.6, z, 0, yaw, 0, 1.1, 1, 1.6);
    B.add(new THREE.SphereGeometry(0.95, 10, 8), m.elephant, x + fx * 2.1, g + 3.1, z + fz * 2.1);
    B.add(new THREE.CylinderGeometry(0.2, 0.32, 2.2, 8), m.elephant, x + fx * 2.7, g + 2.1, z + fz * 2.7);
    for (const [lx, lz] of [[-0.8, -1.2], [0.8, -1.2], [-0.8, 1.2], [0.8, 1.2]]) {
      B.add(CYL, m.elephant, x + lx * Math.cos(yaw) + lz * fx, g + 1.3, z - lx * Math.sin(yaw) + lz * fz, 0, 0, 0, 0.6, 1.2, 0.6);
    }
    k.colliders.add({ kind: 'box', x, z, hx: 1.6, hz: 2.6, yaw, y0: g - 1, y1: g + 4 });
    const pa = a + Math.PI / 8, px = cx + Math.sin(pa) * 38, pz = cz + Math.cos(pa) * 38;
    const ph = 1.4 + (i % 3) * 1.1;
    B.add(BOX, m.limestone, px, g + ph / 2, pz, 0, pa, 0, 0.7, ph, 0.7);
    k.colliders.add({ kind: 'box', x: px, z: pz, hx: 0.35, hz: 0.35, yaw: pa, y0: g - 1, y1: g + ph });
  }
}

// --- Tissa Wewa: the tank, its bund and sluice ----------------------------------------------------------------
function buildTank(k: ZoneKit, m: AMats): void {
  const A = ANURADHA;
  const B = k.batch;
  // The bisokotuwa: a stone sluice in the bund that let the water out to the paddies.
  const sx = A.tank[0] + A.tankA * 1.18, sz = A.tank[1] - 12, y = terrainHeight(sx, sz);
  B.add(BOX, m.granite, sx, y + 0.6, sz, 0, 0, 0, 3.4, 1.8, 6);
  B.add(BOX, k.mats.ink, sx, y + 0.5, sz, 0, 0, 0, 3.5, 0.8, 1.2);
  for (const s of [-1, 1]) B.add(BOX, m.granite, sx + 1.6, y + 2, sz + s * 2.4, 0, 0, 0, 0.5, 2.6, 0.5);
  k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 1.7, hz: 3, yaw: 0, y0: y - 2, y1: y + 1.5 });
  // Lotus pads and blooms along the shallows.
  const rr = rng(77);
  for (let i = 0; i < 70; i++) {
    const a = rr() * TAU, e = 0.82 + rr() * 0.14;
    const x = A.tank[0] + Math.cos(a) * A.tankA * e, z = A.tank[1] + Math.sin(a) * A.tankB * e;
    B.add(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 10), k.mats.tea, x, A.tankLevel + 0.05, z);
    if (i % 3 === 0) B.add(new THREE.SphereGeometry(0.22, 8, 6), k.mats.lotus, x + 0.2, A.tankLevel + 0.3, z);
  }
  // Bathing steps and a boat jetty on the eastern shore, near Wewa Gama.
  const jx = A.tank[0] + A.tankA * 0.98, jz = A.tank[1] - 26, jy = Math.max(A.tankLevel, terrainHeight(jx, jz));
  B.add(BOX, m.wood, jx - 6, A.tankLevel + 0.5, jz, 0, 0, 0, 12, 0.2, 1.6);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) B.add(CYL, m.wood, jx - 12 + i * 2.8, A.tankLevel - 0.5, jz + s * 0.7, 0, 0, 0, 0.16, 2.2, 0.16);
  k.colliders.add({ kind: 'box', x: jx - 6, z: jz, hx: 6, hz: 0.8, yaw: 0, y0: A.tankLevel - 2, y1: Math.max(jy, A.tankLevel + 0.6) });
}

// --- Along the roads: ambalama rest houses, inscriptions and wayside shrines ----------------------------------
function buildRoadside(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  // Ambalamas: open rest pavilions where travellers slept, on stone posts under a hipped tile roof.
  for (const [x, z, yaw] of [[12, -120, 0], [96, 112, 0.7], [-160, -138, 0.4], [220, 6, 0.5]] as const) {
    const y = terrainHeight(x, z);
    B.add(BOX, m.granite, x, y + 0.25, z, 0, yaw, 0, 6, 0.5, 4.4);
    for (const [lx, lz] of [[-2.6, -1.8], [2.6, -1.8], [-2.6, 1.8], [2.6, 1.8], [0, -1.8], [0, 1.8]]) {
      const px = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), pz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      B.add(BOX, m.granite, px, y + 1.6, pz, 0, yaw, 0, 0.32, 2.7, 0.32);
      k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.2, y0: y - 1, y1: y + 2.9 });
    }
    B.add(hipRoof(6, 4.4, 2, 0.7), m.tile, x, y + 2.95, z, 0, yaw, 0);
    k.colliders.add({ kind: 'box', x, z, hx: 3, hz: 2.2, yaw, y0: y - 1, y1: y + 0.5 });
    k.avoid.push([x, z, 5]);
  }
  // Stone pillar inscriptions and little wayside devales with a white dagoba.
  for (const [x, z] of [[-8, -40], [60, 70], [-40, 120], [150, -60], [-90, -85]] as const) {
    const y = terrainHeight(x, z);
    B.add(BOX, m.limestone, x, y + 1.1, z, 0, 0.3, 0, 0.6, 2.2, 0.6);
    B.add(new THREE.ConeGeometry(0.42, 0.4, 4), m.limestone, x, y + 2.4, z, 0, 0.3 + Math.PI / 4, 0);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.4, y0: y - 1, y1: y + 2.4 });
  }
  for (const [x, z] of [[30, -150], [-150, 60], [170, 120]] as const) {
    const y = terrainHeight(x, z);
    B.add(BOX, m.lime, x, y + 0.4, z, 0, 0, 0, 2.6, 0.8, 2.6);
    whiteDagoba(k, m, x, y + 0.8, z, 0.9);
    k.avoid.push([x, z, 3]);
  }
}

// --- Horizon: Mihintale, Abhayagiri and the Ritigala range ---------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number][] = [[660, 200, 70, 220, 21], [520, -260, 50, 260, 22], [-620, 120, 90, 240, 23], [-560, -320, 110, 260, 24], [140, -620, 40, 320, 25], [380, 560, 45, 260, 26]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.5, h * 1.2, seed), k.mats.far(0x8a9a72, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  // Mihintale: the Mahaseya dagoba white on its hilltop, where the teaching first came to Lanka.
  const mx = 660 * HORIZON_SCALE, mz = 200 * HORIZON_SCALE, my = terrainHeight(mx, mz) - 6 + 70 * 1.2 * 0.92;
  dagoba(9).forEach((g, i) => k.farBatch.add(g, i === 3 ? k.mats.far(0xe2a72e, 0.3) : k.mats.far(0xfbfaf6, 0.3), mx, my, mz));
  // Abhayagiri: the vast dagoba of the northern monastery.
  const ax = -60, az = 640, ay = terrainHeight(ax, az) - 2;
  dagoba(30).forEach((g, i) => k.farBatch.add(g, i === 3 ? k.mats.far(0xe2a72e, 0.35) : k.mats.far(0xe8e0d0, 0.35), ax, ay, az));
  // A distant gopuram-like rock fortress silhouette for scale.
  k.farBatch.add(lathe([[40, 0], [34, 30], [22, 60], [8, 72], [0.5, 74]], 10), k.mats.far(0x9a8a72, 0.55), -520 * HORIZON_SCALE, terrainHeight(-520 * HORIZON_SCALE, 420 * HORIZON_SCALE) - 4, 420 * HORIZON_SCALE);
}
