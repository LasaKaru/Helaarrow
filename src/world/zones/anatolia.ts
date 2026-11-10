import * as THREE from 'three';
import { terrainHeight, ANATOLIA, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const A = ANATOLIA;

interface AMats {
  tuff: THREE.MeshToonMaterial; tuffDark: THREE.MeshToonMaterial; cap: THREE.MeshToonMaterial; travertine: THREE.MeshToonMaterial;
  pool: THREE.MeshToonMaterial; limestone: THREE.MeshToonMaterial; rubble: THREE.MeshToonMaterial; sandstone: THREE.MeshToonMaterial;
  dome: THREE.MeshToonMaterial; door: THREE.MeshToonMaterial; balloonA: THREE.MeshToonMaterial; balloonB: THREE.MeshToonMaterial;
  balloonC: THREE.MeshToonMaterial; basket: THREE.MeshToonMaterial; carving: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): AMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    tuff: t(0xe8d4b4, 0.25), tuffDark: t(0xc8a882, 0.25), cap: t(0x8a6a54, 0.25), travertine: t(0xf6f4ee, 0.2),
    pool: t(0x8fd8e0, 0.04), limestone: t(0xd8ccb0, 0.3), rubble: t(0xb8aa94, 0.3), sandstone: t(0xc89a6a, 0.25),
    dome: t(0x9a8a6a, 0.2), door: t(0x3a2a1e, 0.05), balloonA: t(0xd8283a, 0.05), balloonB: t(0xf2c22e, 0.05),
    balloonC: t(0x2a6ab8, 0.05), basket: t(0x8a6a44, 0.1), carving: t(0x8a7a64, 0.15),
  };
}

/**
 * Anatolia (Act XVII): the fairy chimneys of Cappadocia with cave doors and
 * balloons drifting over the valley, the white pools of Pamukkale, the
 * great stone heads on Mount Nemrut's summit terrace, the T-pillar circles
 * of Göbekli Tepe, the island church of Akdamar on Lake Van, Tepegöz's
 * stony plain, and the snow peak of Ararat on the horizon.
 */
export function buildAnatolia(k: ZoneKit): void {
  const m = mats(k);
  buildChimneys(k, m);
  buildBalloons(k, m);
  buildPamukkale(k, m);
  buildNemrut(k, m);
  buildGobekli(k, m);
  buildAkdamar(k, m);
  buildPlain(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- Cappadocia: soft tuff cones with dark basalt caps, some carved with doors and windows ----------------
function buildChimneys(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const r = rng(1901);
  const [vx, vz] = A.valley;
  let made = 0;
  for (let i = 0; i < 90 && made < 46; i++) {
    const a = r() * TAU, d = 14 + Math.sqrt(r()) * (A.valleyR - 18);
    const x = vx + Math.cos(a) * d, z = vz + Math.sin(a) * d;
    // Keep the village, its roads and the middle of the valley clear.
    if (Math.hypot(x - 40, z - 40) < 30) continue;
    const y = ground(x, z);
    const h = 7 + r() * 11, rad = 1.8 + r() * 1.6;
    B.add(roughen(new THREE.ConeGeometry(rad, h, 9), 0.08, 1910 + i, 0.03), made % 3 ? m.tuff : m.tuffDark, x, y + h / 2 - 0.3, z, 0, r() * TAU, 0);
    // The cap: a dark stone mushroom perched on the tip.
    if (made % 2 === 0) B.add(new THREE.SphereGeometry(rad * 0.75, 8, 6, 0, TAU, 0, Math.PI / 2), m.cap, x, y + h * 0.82, z, 0, 0, 0, 1, 0.6, 1);
    // Carved homes: a door and a window or two in the bigger cones.
    if (h > 12) {
      const fa = r() * TAU;
      B.add(BOX, m.door, x + Math.sin(fa) * rad * 0.62, y + 1.1, z + Math.cos(fa) * rad * 0.62, 0, fa, 0, 0.8, 1.8, 0.1);
      B.add(BOX, m.door, x + Math.sin(fa) * rad * 0.38, y + h * 0.45, z + Math.cos(fa) * rad * 0.38, 0, fa, 0, 0.5, 0.6, 0.1);
    }
    k.colliders.add({ kind: 'cyl', x, z, r: rad * 0.75, y0: y - 1, y1: y + h * 0.7 });
    k.avoid.push([x, z, rad + 1.5]);
    made++;
  }
}

// --- Hot-air balloons drifting over the valley at dawn ----------------------------------------------------
function buildBalloons(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const r = rng(1902);
  const cols = [m.balloonA, m.balloonB, m.balloonC];
  for (let i = 0; i < 11; i++) {
    const a = r() * TAU, d = 20 + r() * 120;
    const x = A.valley[0] + Math.cos(a) * d, z = A.valley[1] + Math.sin(a) * d;
    const y = ground(x, z) + 40 + r() * 50, s = 4 + r() * 2;
    B.add(new THREE.SphereGeometry(s, 14, 10), cols[i % 3], x, y, z, 0, 0, 0, 1, 1.15, 1);
    B.add(new THREE.ConeGeometry(s * 0.72, s * 1.1, 14, 1, true), cols[(i + 1) % 3], x, y - s * 1.05, z, Math.PI, 0, 0);
    B.add(BOX, m.basket, x, y - s * 1.9, z, 0, 0, 0, 1.4, 1.0, 1.4);
  }
}

// --- Pamukkale: white travertine terraces with turquoise pools on every step ------------------------------
function buildPamukkale(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [px, pz] = A.pamukkale;
  const r = rng(1903);
  // A cascade of shallow pools down the west face, each sitting on its terrace step.
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * 0.5 + (r() - 0.5) * 2.2, d = 14 + r() * (A.pamukkaleR - 18);
    const x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
    const y = ground(x, z), s = 2.4 + r() * 2.2;
    B.add(new THREE.CylinderGeometry(s + 0.4, s + 0.6, 0.6, 16), m.travertine, x, y + 0.1, z);
    B.add(new THREE.CylinderGeometry(s, s, 0.08, 16), m.pool, x, y + 0.42, z);
  }
  // A pool of the ancient spa on top, with fallen columns lying in it.
  const ty = ground(px, pz);
  B.add(new THREE.CylinderGeometry(7, 7, 0.1, 22), m.pool, px, ty + 0.06, pz);
  for (let i = 0; i < 4; i++) B.add(CYL, m.limestone, px - 3 + i * 2, ty + 0.4, pz + (i % 2 ? 2 : -2), 0, r() * TAU, Math.PI / 2, 0.8, 5, 0.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    block(k, m.limestone, px + Math.cos(a) * 10, ty, pz + Math.sin(a) * 10, 1, 4 + (i % 3), 1);
  }
}

// --- Mount Nemrut: the great stone heads of gods, an eagle and a lion, before the rubble tumulus -----------
function buildNemrut(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [nx, nz] = A.nemrut;
  const y = A.nemrutTop;
  // The tumulus of loose stone behind the terrace.
  B.add(roughen(new THREE.ConeGeometry(11, 10, 12), 0.1, 1920, 0.05), m.rubble, nx, y + 4.6, nz + 4);
  k.colliders.add({ kind: 'cyl', x: nx, z: nz + 4, r: 8, y0: y - 1, y1: y + 6 });
  // Five seated giants in a row, their heads fallen at their feet.
  for (let i = 0; i < 5; i++) {
    const x = nx - 8 + i * 4, z = nz - 6;
    block(k, m.limestone, x, y, z, 3, 3.6, 2.4);
    const hx = x + (i % 2 ? 0.6 : -0.6), hz = z - 3.2;
    B.add(new THREE.SphereGeometry(1.2, 10, 8), m.carving, hx, y + 1.2, hz, 0, 0, 0, 1, 1.25, 1);
    B.add(new THREE.ConeGeometry(1.1, 2.0, 10), m.carving, hx, y + 3.0, hz, 0, 0, i % 2 ? 0.1 : -0.1);
    B.add(BOX, m.door, hx, y + 1.3, hz - 1.1, 0, 0, 0, 0.8, 0.15, 0.05);
    k.colliders.add({ kind: 'cyl', x: hx, z: hz, r: 1.1, y0: y - 1, y1: y + 2.5 });
  }
  // The guardian eagle and lion at either end.
  for (const [sx, s] of [[-12, 1], [12, -1]] as const) {
    block(k, m.limestone, nx + sx, y, nz - 6, 2, 2, 2);
    B.add(new THREE.SphereGeometry(0.9, 8, 6), m.carving, nx + sx, y + 2.8, nz - 6, 0, 0, 0, 1, 1.2, 1.4);
    B.add(new THREE.ConeGeometry(0.35, 0.8, 6), m.carving, nx + sx + s * 0.2, y + 2.9, nz - 7.2, Math.PI / 2, 0, 0);
  }
  k.avoid.push([nx, nz, 16]);
}

// --- Göbekli Tepe: circles of T-shaped pillars carved with foxes, boars and birds -------------------------
function buildGobekli(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [gx, gz] = A.gobekli;
  const r = rng(1904);
  for (const [cx, cz, rad, n] of [[gx - 6, gz - 4, 7, 10], [gx + 9, gz + 5, 6, 8], [gx - 4, gz + 12, 5, 7]] as const) {
    const y = ground(cx, cz) - 0.6;
    // The sunken floor, and the two great pillars in the middle.
    B.add(new THREE.CylinderGeometry(rad + 0.6, rad + 0.6, 0.2, 18), m.sandstone, cx, y + 0.05, cz);
    for (const s of [-1, 1]) {
      block(k, m.limestone, cx + s * 1.4, y, cz, 0.5, 4.8, 1.4);
      B.add(BOX, m.limestone, cx + s * 1.4, y + 5.0, cz, 0, 0, 0, 0.6, 0.7, 2.6);
      B.add(BOX, m.carving, cx + s * 1.68, y + 2.6, cz, 0, 0, 0, 0.05, 1.6, 0.9);
    }
    // The ring of smaller pillars and the low wall between them.
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.1;
      const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
      block(k, m.limestone, x, y, z, 0.4, 3.0, 1.0, -a);
      B.add(BOX, m.limestone, x, y + 3.2, z, 0, -a, 0, 0.5, 0.5, 1.8);
    }
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU;
      B.add(BOX, m.rubble, cx + Math.cos(a) * (rad + 0.6), y + 0.6, cz + Math.sin(a) * (rad + 0.6), 0, -a, 0, 0.8, 1.2, 2.2);
    }
  }
  k.avoid.push([gx, gz, 22]);
}

// --- Akdamar: a little sandstone church with a conical dome, on its island in Lake Van -------------------
function buildAkdamar(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [ax, az] = A.akdamar;
  const y = A.akdamarH;
  block(k, m.sandstone, ax, y, az, 8, 7, 10);
  for (const [w, d] of [[12, 4], [4, 13]]) B.add(BOX, m.sandstone, ax, y + 3.5, az, 0, 0, 0, w, 7, d);
  B.add(new THREE.CylinderGeometry(2.2, 2.4, 4, 16), m.sandstone, ax, y + 9, az);
  B.add(new THREE.ConeGeometry(2.8, 3.4, 16), m.dome, ax, y + 12.7, az);
  // A carved frieze of vines round the walls.
  B.add(BOX, m.carving, ax, y + 5.2, az, 0, 0, 0, 8.1, 0.4, 10.1);
  // A jetty for the boats from the shore, and almond trees.
  for (let d = 0; d < 10; d += 2) B.add(BOX, m.basket, ax + 9 + d, A.waterLevel + 0.6, az, 0, 0, 0, 1.9, 0.2, 2.2);
  k.avoid.push([ax, az, A.akdamarR]);
}

// --- Tepegöz's plain: tumbled boulders, the bones of his flocks, and the cave mouth in the hill -----------
function buildPlain(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [fx, fz] = A.field;
  const r = rng(1905);
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = 28 + r() * 10;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = ground(x, z), s = 1.2 + r() * 2.2;
    B.add(new THREE.DodecahedronGeometry(s, 0), m.rubble, x, y + s * 0.5, z, r(), r(), r());
    k.colliders.add({ kind: 'cyl', x, z, r: s * 0.8, y0: y - 1, y1: y + s });
  }
  // A ring of standing stones where the shepherds tried to wall him out.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    block(k, m.limestone, fx + Math.cos(a) * 24, ground(fx + Math.cos(a) * 24, fz + Math.sin(a) * 24), fz + Math.sin(a) * 24, 1, 3 + (i % 3), 0.6, -a);
  }
}

function buildHorizon(k: ZoneKit): void {
  // Brown steppe ridges all round, and the snow cone of Ararat far to the east.
  const ranges: [number, number, number, number, number, number][] = [
    [0, 660, 50, 700, 191, 0x8a7a5a], [-640, 60, 40, 640, 192, 0x9a8a6a], [0, -660, 36, 700, 193, 0x7a6a4a],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  const ax = 680 * HORIZON_SCALE, az = 120 * HORIZON_SCALE;
  k.farBatch.add(new THREE.ConeGeometry(160, 150, 16), k.mats.far(0x8a7a6a, 0.55), ax, terrainHeight(ax, az) + 70, az);
  k.farBatch.add(new THREE.ConeGeometry(62, 58, 16), k.mats.far(0xf4f4f6, 0.4), ax, terrainHeight(ax, az) + 116, az);
}
