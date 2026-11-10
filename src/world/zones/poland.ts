import * as THREE from 'three';
import { terrainHeight, POLAND, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const P = POLAND;

interface PMats {
  granite: THREE.MeshToonMaterial; snow: THREE.MeshToonMaterial; brick: THREE.MeshToonMaterial; brickDark: THREE.MeshToonMaterial;
  tile: THREE.MeshToonMaterial; slate: THREE.MeshToonMaterial; timber: THREE.MeshToonMaterial; plank: THREE.MeshToonMaterial;
  salt: THREE.MeshToonMaterial; saltGlow: THREE.MeshToonMaterial; limestone: THREE.MeshToonMaterial; cave: THREE.MeshToonMaterial;
  dragon: THREE.MeshToonMaterial; bison: THREE.MeshToonMaterial; bisonDark: THREE.MeshToonMaterial; bark: THREE.MeshToonMaterial;
  white: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): PMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    granite: t(0x8a8a86, 0.3), snow: t(0xf4f6f8, 0.15), brick: t(0xa8452e, 0.2), brickDark: t(0x7a3222, 0.2),
    tile: t(0x8a3a28, 0.15), slate: t(0x4a5058, 0.15), timber: t(0x4a3222, 0.08), plank: t(0x8a6a44, 0.1),
    salt: t(0xeae6dc, 0.15), saltGlow: t(0xf2d8b0, 0.05), limestone: t(0xd8d4c4, 0.3), cave: t(0x1a1814, 0.02),
    dragon: t(0x3a5a3a, 0.1), bison: t(0x5a3a22, 0.1), bisonDark: t(0x3a2414, 0.1), bark: t(0x4a3a2a, 0.12),
    white: t(0xf2ede0, 0.1),
  };
}

/**
 * Poland (Act XVIII): the granite Tatras along the north with snow on Rysy
 * and Giewont's sleeping profile, Morskie Oko with its mountain hut, the
 * shaft house and salt heaps of Wieliczka, Malbork's red-brick castle on its
 * mound, the fallen giants and grazing bison of Białowieża, and Wawel's
 * limestone crag with the Dragon's Den and the dragon's statue at its foot.
 */
export function buildPoland(k: ZoneKit): void {
  const m = mats(k);
  buildTatras(k, m);
  buildOko(k, m);
  buildMine(k, m);
  buildMalbork(k, m);
  buildForest(k, m);
  buildDen(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The Tatras: grey granite crags along the ridge, snow on the high tops ---------------------------------
function buildTatras(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const r = rng(2001);
  for (let i = 0; i < 22; i++) {
    const x = -300 + i * 28 + (r() - 0.5) * 14, z = P.ridge0 + 60 + r() * 70;
    if (Math.hypot(x - P.lake[0], z - P.lake[1]) < P.lakeR + 14) continue;
    const y = ground(x, z), s = 4 + r() * 6;
    B.add(roughen(new THREE.DodecahedronGeometry(s, 0), 0.25, 2000 + i), m.granite, x, y + s * 0.3, z, r(), r() * TAU, r());
    k.colliders.add({ kind: 'cyl', x, z, r: s * 0.8, y0: y - 2, y1: y + s * 0.9 });
  }
  // Snow on Rysy and on the knight's brow.
  for (const [px, pz, rr] of [[...P.rysy, 16], [...P.giewont, 12]] as const) {
    B.add(new THREE.ConeGeometry(rr, rr * 0.7, 9), m.snow, px, ground(px, pz) + rr * 0.15, pz);
  }
  // Giewont's cross on the summit.
  const [gx, gz] = P.giewont;
  const gy = ground(gx, gz);
  B.add(BOX, m.white, gx, gy + 4, gz, 0, 0, 0, 0.5, 8, 0.5);
  B.add(BOX, m.white, gx, gy + 6, gz, 0, 0, 0, 3.2, 0.5, 0.5);
}

// --- Morskie Oko: granite boulders on the shore and the old mountain hut ------------------------------------
function buildOko(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const [lx, lz] = P.lake;
  const r = rng(2002);
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, d = P.lakeR + 2 + r() * 6;
    const x = lx + Math.cos(a) * d, z = lz + Math.sin(a) * d, y = ground(x, z), s = 0.8 + r() * 1.6;
    B.add(new THREE.DodecahedronGeometry(s, 0), m.granite, x, y + s * 0.4, z, r(), r(), r());
    k.colliders.add({ kind: 'cyl', x, z, r: s * 0.8, y0: y - 1, y1: y + s });
  }
  // The schronisko: a stone ground floor, timber upper floor and steep shingle roof on the south shore.
  const hx = lx + 18, hz = lz - P.lakeR - 14, hy = ground(hx, hz);
  block(k, m.granite, hx, hy, hz, 10, 3, 7);
  block(k, m.plank, hx, hy + 3, hz, 10.4, 2.6, 7.4);
  B.add(new THREE.ConeGeometry(7.6, 5, 4), m.timber, hx, hy + 8.1, hz, 0, Math.PI / 4, 0);
  B.add(BOX, m.cave, hx, hy + 1.1, hz - 3.55, 0, 0, 0, 1.2, 2.2, 0.1);
  k.avoid.push([hx, hz, 9]);
}

// --- Wieliczka: the shaft house over the shaft, heaps of rock salt, carts and a glowing salt chapel door --
function buildMine(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const [mx, mz] = P.mine;
  const y = 7;
  // The shaft house: a tall timber tower with its winding wheel.
  const sx = mx - 6, sz = mz + 6;
  block(k, m.plank, sx, y, sz, 6, 9, 6);
  B.add(new THREE.ConeGeometry(5, 4, 4), m.tile, sx, y + 11, sz, 0, Math.PI / 4, 0);
  for (const [dx, dz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) B.add(BOX, m.timber, sx + dx, y + 16, sz + dz, 0, 0, 0, 0.4, 10, 0.4);
  B.add(new THREE.TorusGeometry(2.2, 0.25, 6, 18), m.timber, sx, y + 20.4, sz, 0, 0, 0);
  // Rock salt heaped in the yard, and carts on their rails.
  const r = rng(2003);
  for (let i = 0; i < 5; i++) {
    const a = 1.2 + i * 0.8, d = 10 + r() * 3;
    const x = mx + Math.cos(a) * d, z = mz + Math.sin(a) * d, s = 1.4 + r();
    B.add(new THREE.ConeGeometry(s * 1.4, s * 1.6, 8), m.salt, x, y + s * 0.8, z);
    k.colliders.add({ kind: 'cyl', x, z, r: s, y0: y - 1, y1: y + s * 1.4 });
  }
  for (let i = 0; i < 3; i++) {
    const x = mx + 4 + i * 2.4, z = mz - 6;
    B.add(BOX, m.timber, x, y + 0.7, z, 0, 0, 0, 1.8, 0.9, 1.2);
    B.add(BOX, m.salt, x, y + 1.25, z, 0, 0, 0, 1.6, 0.3, 1.0);
  }
  for (const dx of [-0.6, 0.6]) B.add(BOX, m.timber, mx + 6.4 + dx, y + 0.05, mz - 6, 0, 0, 0, 0.12, 0.1, 14);
  // The chapel door into the hill: an arch of salt with warm light inside.
  const cx = mx + 8, cz = mz + 10;
  block(k, m.salt, cx - 2.2, y, cz, 1.2, 4, 1.2);
  block(k, m.salt, cx + 2.2, y, cz, 1.2, 4, 1.2);
  B.add(BOX, m.salt, cx, y + 4.4, cz, 0, 0, 0, 5.6, 0.8, 1.2);
  B.add(BOX, m.saltGlow, cx, y + 2, cz + 0.2, 0, 0, 0, 3.2, 4, 0.1);
  k.avoid.push([mx, mz, 22]);
}

// --- Malbork: red-brick walls and towers on the mound, the high castle with its steep roofs --------------
function buildMalbork(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const [cx, cz] = P.malbork;
  const y = P.malborkTop;
  // The curtain wall: a square with towers at the corners and a gate on the south.
  const half = 18, wallH = 7;
  for (const [dx, dz, w, d] of [[0, half, half * 2, 1.6], [-half, 0, 1.6, half * 2], [half, 0, 1.6, half * 2]] as const) block(k, m.brick, cx + dx, y, cz + dz, w, wallH, d);
  for (const side of [-1, 1]) block(k, m.brick, cx + side * (half / 2 + 3), y, cz - half, half - 6, wallH, 1.6);
  B.add(BOX, m.brickDark, cx, y + wallH - 0.6, cz - half, 0, 0, 0, 6, 1.2, 1.7);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = cx + dx * half, tz = cz + dz * half;
    k.batch.add(CYL, m.brick, tx, y + 5.5, tz, 0, 0, 0, 4.4, 11, 4.4);
    B.add(new THREE.ConeGeometry(2.8, 5, 10), m.tile, tx, y + 13.5, tz);
    k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2.2, y0: y - 2, y1: y + 11 });
  }
  // The High Castle: a tall brick block with a steep tile roof and the great tower.
  block(k, m.brick, cx, y, cz + 6, 20, 12, 12);
  B.add(new THREE.ConeGeometry(14.5, 7, 4), m.tile, cx, y + 15.5, cz + 6, 0, Math.PI / 4, 0);
  block(k, m.brickDark, cx + 8, y, cz - 4, 5, 22, 5);
  B.add(new THREE.ConeGeometry(3.8, 7, 4), m.slate, cx + 8, y + 25.5, cz - 4, 0, Math.PI / 4, 0);
  for (let i = 0; i < 5; i++) B.add(BOX, m.cave, cx - 8 + i * 4, y + 7, cz - 0.05, 0, 0, 0, 1, 2.6, 0.1);
  k.avoid.push([cx, cz, half + 6]);
}

// --- Białowieża: fallen giants, moss-green stumps and a little herd of wisent ------------------------------
function buildForest(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const [fx, fz] = P.forest;
  const r = rng(2004);
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, d = 10 + r() * (P.forestR - 20);
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z), len = 8 + r() * 8, yaw = r() * TAU;
    B.add(CYL, m.bark, x, y + 0.5, z, Math.PI / 2, yaw, 0, 1.1, len, 1.1);
    k.colliders.add({ kind: 'box', x, z, hx: 0.55, hz: len / 2, yaw, y0: y - 1, y1: y + 1.1 });
  }
  for (let i = 0; i < 10; i++) {
    const a = r() * TAU, d = 8 + r() * (P.forestR - 20);
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z), s = 0.8 + r() * 0.6;
    B.add(CYL, m.bark, x, y + 0.6 * s, z, 0, 0, 0, 1.6 * s, 1.2 * s, 1.6 * s);
  }
  // Wisent grazing in a glade: heavy forequarters, a hump, a low head and short horns.
  const gx = fx + 30, gz = fz - 20;
  for (let i = 0; i < 4; i++) {
    const x = gx + Math.cos(i * 1.7) * 6, z = gz + Math.sin(i * 1.7) * 5, y = ground(x, z), yaw = r() * TAU;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (fwd: number): [number, number] => [x + s * fwd, z + c * fwd];
    B.add(BOX, m.bison, x, y + 1.25, z, 0, yaw, 0, 1.3, 1.1, 2.4);
    const [hx, hz] = at(0.7);
    B.add(BOX, m.bisonDark, hx, y + 1.55, hz, 0, yaw, 0, 1.5, 1.5, 1.2);
    const [nx, nz] = at(1.5);
    B.add(BOX, m.bisonDark, nx, y + 0.95, nz, 0.5, yaw, 0, 0.8, 0.8, 0.9);
    for (const [lf, ls] of [[0.8, -0.45], [0.8, 0.45], [-0.8, -0.45], [-0.8, 0.45]]) {
      B.add(BOX, m.bisonDark, x + s * lf + c * ls, y + 0.4, z + c * lf - s * ls, 0, yaw, 0, 0.28, 0.8, 0.28);
    }
    k.colliders.add({ kind: 'cyl', x, z, r: 1.3, y0: y - 1, y1: y + 2.2 });
  }
}

// --- Wawel: the limestone crag, the Dragon's Den in its foot and the dragon statue that breathes fire -----
function buildDen(k: ZoneKit, m: PMats): void {
  const B = k.batch;
  const [wx, wz] = P.wawel;
  const r = rng(2005);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = 6 + r() * 12;
    const x = wx + Math.cos(a) * d, z = wz + Math.sin(a) * d, y = ground(x, z), s = 2 + r() * 3;
    B.add(roughen(new THREE.DodecahedronGeometry(s, 0), 0.2, 2050 + i), m.limestone, x, y + s * 0.2, z, r(), r(), r());
    k.colliders.add({ kind: 'cyl', x, z, r: s * 0.75, y0: y - 2, y1: y + s * 0.9 });
  }
  // The cave mouth facing the meadow, dark inside.
  const [fx, fz] = P.field;
  const yaw = Math.atan2(fx - wx, fz - wz);
  const cx = wx + Math.sin(yaw) * 18, cz = wz + Math.cos(yaw) * 18, cy = ground(cx, cz);
  B.add(new THREE.CylinderGeometry(3.4, 3.4, 1, 16, 1, false, 0, Math.PI), m.cave, cx, cy + 0.2, cz, Math.PI / 2, yaw + Math.PI / 2, 0, 1, 2.2, 1);
  for (const side of [-1, 1]) block(k, m.limestone, cx + Math.cos(yaw) * side * 4.2, cy, cz - Math.sin(yaw) * side * 4.2, 2.4, 5, 3, yaw);
  // The dragon's statue on its rock: coiled, wings up, mouth open to the sky.
  const sx = cx + Math.cos(yaw) * 8 + Math.sin(yaw) * 3, sz = cz - Math.sin(yaw) * 8 + Math.cos(yaw) * 3, sy = ground(sx, sz);
  block(k, m.limestone, sx, sy, sz, 3, 1.6, 3);
  const top = sy + 1.6;
  B.add(new THREE.TorusGeometry(0.9, 0.35, 6, 14), m.dragon, sx, top + 0.4, sz, Math.PI / 2, 0, 0);
  B.add(CYL, m.dragon, sx, top + 1.6, sz, 0.3, yaw, 0, 0.5, 2.4, 0.5);
  B.add(BOX, m.dragon, sx + Math.sin(yaw) * 0.5, top + 2.9, sz + Math.cos(yaw) * 0.5, -0.5, yaw, 0, 0.6, 0.5, 1.1);
  for (const side of [-1, 1]) B.add(BOX, m.dragon, sx + Math.cos(yaw) * side * 0.9, top + 2.1, sz - Math.sin(yaw) * side * 0.9, 0, yaw, side * 0.6, 0.1, 1.4, 1.2);
  // Sheep bones scattered on the meadow's edge.
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, d = 30 + r() * 8;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z);
    B.add(CYL, m.white, x, y + 0.1, z, Math.PI / 2, r() * TAU, 0, 0.12, 0.8 + r() * 0.6, 0.12);
  }
  k.avoid.push([wx, wz, 26]);
}

function buildHorizon(k: ZoneKit): void {
  // The Tatras rising far to the north with snow on top, green hills of the lowland to the west, south and east.
  const ranges: [number, number, number, number, number, number][] = [
    [0, 660, 90, 760, 2091, 0x7a7a7a], [-640, 60, 34, 640, 2092, 0x4a6a3a], [0, -660, 30, 700, 2093, 0x5a7a3a], [640, 40, 30, 640, 2094, 0x5a6a3a],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  for (const dx of [-260, -60, 160]) {
    const x = dx * HORIZON_SCALE, z = 700 * HORIZON_SCALE;
    k.farBatch.add(new THREE.ConeGeometry(70, 50, 10), k.mats.far(0xf4f4f6, 0.4), x, terrainHeight(x, z) + 80, z);
  }
}
