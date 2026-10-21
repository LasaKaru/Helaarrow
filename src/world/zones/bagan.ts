import * as THREE from 'three';
import { terrainHeight, roadDistance, BAGAN, baganRiverX, CITIES, VILLAGES, ZoneId, HORIZON_SCALE, PLAY_RADIUS } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif } from './shapes';
import { burmeseStupa, chinthe, pyatthat, sikhara } from './burmese';

const BOX = new THREE.BoxGeometry(1, 1, 1);

interface BMats {
  brick: THREE.MeshToonMaterial; brickDark: THREE.MeshToonMaterial; white: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  sand: THREE.MeshToonMaterial; teak: THREE.MeshToonMaterial; ink: THREE.MeshToonMaterial; cloth: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): BMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    brick: t(0xb8603a, 0.2), brickDark: t(0x8a4228, 0.2), white: t(0xf2ece0, 0.12), gold: k.mats.gold, sand: t(0xd8b888, 0.25),
    teak: t(0x5a3a22, 0.08), ink: k.mats.ink, cloth: [0xc8321e, 0xe8c02a, 0x2a8a5a, 0xf4f0e6].map((c) => t(c, 0.06)),
  };
}

/**
 * Bagan (Act IX): a dry plain of temples by the Irrawaddy. White Ananda
 * with its golden spire and four porches; golden Shwezigon on its terraces;
 * Dhammayangyi, the great brick pyramid; tall white Thatbyinnyu; gourd-shaped
 * Bupaya on the river bank; the monastery on top of Mount Popa; the
 * Ogress's sandy court; a couple of hundred small brick temples and stupas
 * scattered across the plain; and hot-air balloons drifting over it all.
 */
export function buildBagan(k: ZoneKit): void {
  const m = mats(k);
  buildAnanda(k, m);
  buildShwezigon(k, m);
  buildDhammayangyi(k, m);
  buildThatbyinnyu(k, m);
  buildBupaya(k, m);
  buildPopa(k, m);
  buildCourt(k, m);
  buildPlain(k, m);
  buildBalloons(k);
  buildHorizon(k);
}

function ground(x: number, z: number): number {
  return terrainHeight(x, z);
}

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- Ananda: the white cross-plan temple -------------------------------------------------------------
function buildAnanda(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.ananda;
  const y = ground(x, z);
  // The main block and four gabled porches, one for each standing Buddha.
  block(k, m.white, x, y, z, 26, 9, 26);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const px = x + Math.sin(a) * 16, pz = z + Math.cos(a) * 16;
    block(k, m.white, px, y, pz, 9, 7, 7, a);
    // Pediment flame-arch over the doorway and a dark doorway.
    k.batch.add(new THREE.ConeGeometry(4.2, 3.4, 4, 1).rotateY(Math.PI / 4), m.white, px, y + 8.6, pz, 0, a, 0, 1, 1, 0.5);
    k.batch.add(BOX, m.ink, px + Math.sin(a) * 3.55, y + 2.4, pz + Math.cos(a) * 3.55, 0, a, 0, 2.4, 4.4, 0.1);
    k.batch.add(new THREE.ConeGeometry(0.25, 1.4, 6), m.gold, px, y + 10.8, pz);
  }
  // Two receding roof terraces with little stupas at the corners.
  block(k, m.white, x, y + 9, z, 20, 2.6, 20);
  block(k, m.white, x, y + 11.6, z, 14, 2.6, 14);
  for (const [lvl, half] of [[11.6, 9], [14.2, 6]] as const) {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      burmeseStupa(0.55, 1).forEach((g, i) => k.batch.add(g, i === 0 ? m.white : m.gold, x + sx * half, y + lvl, z + sz * half));
    }
  }
  // The gilded sikhara and its hti.
  k.batch.add(sikhara(5, 16), m.gold, x, y + 14.2, z);
  k.batch.add(lathe([[0.5, 0], [0.9, 0.5], [0.2, 1.2], [0.05, 2.2]], 12), m.gold, x, y + 30.2, z);
  k.colliders.add({ kind: 'cyl', x, z, r: 4.4, y0: y + 14, y1: y + 26 });
  k.avoid.push([x, z, 30]);
}

// --- Shwezigon: the golden bell pagoda ---------------------------------------------------------------
function buildShwezigon(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.shwezigon;
  const y = ground(x, z);
  const parts = burmeseStupa(7, 3);
  parts.forEach((g, i) => k.batch.add(g, i < 3 ? m.white : m.gold, x, y, z));
  k.colliders.add({ kind: 'box', x, z, hx: 9.1, hz: 9.1, yaw: 0, y0: y - 2, y1: y + 2 });
  k.colliders.add({ kind: 'box', x, z, hx: 7.5, hz: 7.5, yaw: 0, y0: y, y1: y + 4 });
  k.colliders.add({ kind: 'cyl', x, z, r: 7.2, y0: y + 3, y1: y + 9 });
  k.colliders.add({ kind: 'cyl', x, z, r: 4.2, y0: y + 9, y1: y + 18 });
  // Stairways with chinthe at the foot on all four sides, and small shrines at the corners.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
    for (let st = 0; st < 5; st++) k.batch.add(BOX, m.white, x + fx * (9.6 + st * 0.6), y + 2 - st * 0.4 - 0.2, z + fz * (9.6 + st * 0.6), 0, a, 0, 3, 0.4, 0.6);
    for (const sd of [-1, 1]) chinthe(k.batch, m.white, m.gold, x + fx * 14 + rx * sd * 3, y, z + fz * 14 + rz * sd * 3, a, 1.4);
    const cx = x + (fx + rx) * 13, cz = z + (fz + rz) * 13;
    block(k, m.white, cx, y, cz, 3.2, 3, 3.2);
    pyatthat(3.6, 3).forEach((g) => k.batch.add(g, m.gold, cx, y + 3, cz));
  }
  k.avoid.push([x, z, 26]);
}

// --- Dhammayangyi: the great brick pyramid -----------------------------------------------------------
function buildDhammayangyi(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.dhamma;
  const y = ground(x, z);
  let h = y;
  // Six receding brick terraces, the top left broken where the spire fell long ago.
  for (let i = 0; i < 6; i++) {
    const w = 40 - i * 5, th = i === 0 ? 7 : 3.2;
    block(k, i % 2 ? m.brickDark : m.brick, x, h, z, w, th, w);
    // Little corner stupas along each terrace edge.
    if (i > 0 && i < 5) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) burmeseStupa(0.7, 1).forEach((g) => k.batch.add(g, m.brickDark, x + sx * (w / 2 - 1), h + th, z + sz * (w / 2 - 1)));
    h += th;
  }
  for (let r = 0; r < 6; r++) k.batch.add(new THREE.DodecahedronGeometry(1.2, 0), m.brickDark, x + Math.sin(r * 1.7) * 4, h + 0.6, z + Math.cos(r * 2.3) * 4, r, r * 0.7, 0);
  // Porches on each side, with the bricked-up doors that nobody can explain.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const px = x + Math.sin(a) * 22, pz = z + Math.cos(a) * 22;
    block(k, m.brick, px, y, pz, 10, 6, 5, a);
    k.batch.add(BOX, m.brickDark, px + Math.sin(a) * 2.55, y + 2.4, pz + Math.cos(a) * 2.55, 0, a, 0, 2.6, 4, 0.1);
  }
  k.avoid.push([x, z, 34]);
}

// --- Thatbyinnyu: the tallest white temple -----------------------------------------------------------
function buildThatbyinnyu(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.thatbyinnyu;
  const y = ground(x, z);
  block(k, m.white, x, y, z, 22, 9, 22);
  block(k, m.white, x, y + 9, z, 17, 2, 17);
  block(k, m.white, x, y + 11, z, 14, 8, 14);
  block(k, m.white, x, y + 19, z, 11, 2, 11);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    for (const [lvl, d] of [[2.4, 11.05], [13.4, 7.05]] as const) {
      for (const sd of [-1, 0, 1]) k.batch.add(BOX, m.ink, x + Math.sin(a) * d + Math.cos(a) * sd * 3.4, y + lvl + 1.4, z + Math.cos(a) * d - Math.sin(a) * sd * 3.4, 0, a, 0, 1.4, 2.6, 0.08);
    }
  }
  k.batch.add(sikhara(4.2, 13), m.white, x, y + 21, z);
  k.batch.add(lathe([[0.4, 0], [0.7, 0.4], [0.15, 1.1], [0.04, 2]], 12), m.gold, x, y + 34, z);
  k.colliders.add({ kind: 'cyl', x, z, r: 3.6, y0: y + 21, y1: y + 30 });
  k.avoid.push([x, z, 24]);
}

// --- Bupaya: the gourd stupa on the river bank -------------------------------------------------------
function buildBupaya(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.bupaya;
  const y = ground(x, z);
  block(k, m.white, x, y, z, 9, 2.2, 9);
  k.batch.add(lathe([[2.4, 0], [3.4, 1.2], [3.6, 2.8], [3.1, 4.6], [2.0, 5.8], [0.9, 6.4], [0.7, 7.2], [0.35, 8.6], [0.05, 9.6]], 24), m.gold, x, y + 2.2, z);
  k.colliders.add({ kind: 'cyl', x, z, r: 3.5, y0: y + 2, y1: y + 8 });
  // Steps down to the water.
  const dir = Math.sign(baganRiverX(z) - x) || -1;
  for (let i = 0; i < 8; i++) k.batch.add(BOX, m.white, x + dir * (5.5 + i * 1.2), y - 0.3 - i * 0.8, z, 0, 0, 0, 1.2, 0.6, 5);
  k.avoid.push([x, z, 14]);
}

// --- Mount Popa: Taung Kalat on its plug -------------------------------------------------------------
function buildPopa(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.popa;
  const y = BAGAN.popaTop;
  // A white wall round the summit, a cluster of gilded stupas and a teak shrine hall.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    k.batch.add(BOX, m.white, x + Math.sin(a) * 10.5, y + 0.6, z + Math.cos(a) * 10.5, 0, a, 0, 3.4, 1.2, 0.5);
  }
  burmeseStupa(2.4, 2).forEach((g, i) => k.batch.add(g, i < 2 ? m.white : m.gold, x, y, z));
  k.colliders.add({ kind: 'cyl', x, z, r: 2.8, y0: y - 1, y1: y + 9 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    burmeseStupa(0.9, 1).forEach((g) => k.batch.add(g, m.gold, x + Math.sin(a) * 6.5, y, z + Math.cos(a) * 6.5));
  }
  block(k, m.teak, x + 4, y, z - 5, 5, 2.4, 4, 0.3);
  pyatthat(5, 3).forEach((g) => k.batch.add(g, m.gold, x + 4, y + 2.4, z - 5, 0, 0.3, 0));
  // Forest and dark volcanic rock clinging to the steep flanks of the plug.
  const rr = rng(7333);
  for (let i = 0; i < 46; i++) {
    const a = rr() * TAU, d = 15 + rr() * 26;
    const fx = x + Math.sin(a) * d, fz = z + Math.cos(a) * d;
    const fy = ground(fx, fz);
    if (rr() < 0.3) k.batch.add(new THREE.DodecahedronGeometry(1, 0), k.mats.rock, fx, fy + 0.6, fz, rr(), rr() * TAU, 0, 2 + rr() * 2, 1.2 + rr(), 2 + rr() * 2);
    else k.batch.add(new THREE.IcosahedronGeometry(1, 1), rr() < 0.5 ? k.mats.foliage : k.mats.foliageDark, fx, fy + 1.6, fz, 0, 0, 0, 2.6 + rr() * 2, 2 + rr() * 1.4, 2.6 + rr() * 2);
  }
  // The long covered stairway up the south face, as a line of pavilion roofs.
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const sx = x + Math.sin(-0.2) * (14 + t * 26), sz = z - (14 + t * 26);
    const sy = ground(sx, sz);
    k.batch.add(new THREE.CylinderGeometry(0.6, 1.8, 1.2, 4, 1).rotateY(Math.PI / 4), m.brick, sx, sy + 3.2, sz);
  }
  k.avoid.push([x, z, 30]);
}

// --- The Ogress's Court: a sandy temple court ringed with ruins --------------------------------------
function buildCourt(k: ZoneKit, m: BMats): void {
  const [x, z] = BAGAN.field;
  const y = ground(x, z);
  k.batch.add(new THREE.CylinderGeometry(30, 30, 0.12, 40), m.sand, x, y + 0.05, z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const px = x + Math.sin(a) * 36, pz = z + Math.cos(a) * 36;
    const broken = i % 3 === 0;
    const parts = burmeseStupa(1.6, 2);
    (broken ? parts.slice(0, 2) : parts).forEach((g) => k.batch.add(g, i % 2 ? m.brick : m.brickDark, px, ground(px, pz), pz));
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 2.2, y0: ground(px, pz) - 1, y1: ground(px, pz) + (broken ? 2 : 6) });
  }
  k.avoid.push([x, z, 40]);
}

// --- The plain of temples ----------------------------------------------------------------------------
function buildPlain(k: ZoneKit, m: BMats): void {
  const r = rng(9041);
  const city = CITIES[ZoneId.Bagan];
  const keepOut: [number, number, number][] = [
    [BAGAN.ananda[0], BAGAN.ananda[1], 38], [BAGAN.shwezigon[0], BAGAN.shwezigon[1], 32], [BAGAN.dhamma[0], BAGAN.dhamma[1], 40],
    [BAGAN.thatbyinnyu[0], BAGAN.thatbyinnyu[1], 30], [BAGAN.bupaya[0], BAGAN.bupaya[1], 18], [BAGAN.field[0], BAGAN.field[1], 46],
    [BAGAN.popa[0], BAGAN.popa[1], 70], [city.x, city.z, city.r + 26], [0, -192, 24],
    ...VILLAGES[ZoneId.Bagan].map((v) => [v.x, v.z, v.r + 14] as [number, number, number]),
  ];
  let placed = 0;
  for (let tries = 0; tries < 2400 && placed < 210; tries++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (PLAY_RADIUS - 30);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.abs(x - baganRiverX(z)) < 40) continue;
    if (keepOut.some(([cx, cz, rr]) => Math.hypot(x - cx, z - cz) < rr)) continue;
    if (roadDistance(x, z) < 7) continue;
    if (k.avoid.some(([cx, cz, rr]) => Math.hypot(x - cx, z - cz) < rr * 0.8)) continue;
    const y = ground(x, z);
    const kind = r();
    const s = 0.7 + r() * 1.1;
    const mat = r() < 0.18 ? m.white : r() < 0.5 ? m.brickDark : m.brick;
    if (kind < 0.55) {
      // A brick stupa on its terraces.
      burmeseStupa(1.3 * s, 1 + Math.floor(r() * 3)).forEach((g, i) => k.batch.add(g, i === 3 && r() < 0.3 ? m.gold : mat, x, y, z));
      k.colliders.add({ kind: 'cyl', x, z, r: 1.7 * s, y0: y - 1, y1: y + 4 * s });
    } else if (kind < 0.9) {
      // A small square temple with a doorway and a sikhara.
      const w = 4.2 * s, yaw = Math.floor(r() * 4) * (Math.PI / 2);
      block(k, mat, x, y, z, w, 3.2 * s, w, yaw);
      k.batch.add(BOX, m.ink, x + Math.sin(yaw) * (w / 2 + 0.02), y + 1.2 * s, z + Math.cos(yaw) * (w / 2 + 0.02), 0, yaw, 0, 0.9 * s, 1.8 * s, 0.06);
      k.batch.add(sikhara(w * 0.42, 4.4 * s), mat, x, y + 3.2 * s, z, 0, yaw, 0);
    } else {
      // A ruin: a broken terrace and a scatter of fallen bricks.
      block(k, m.brickDark, x, y, z, 3.6 * s, 1.2 * s, 3.6 * s, r() * TAU);
      for (let j = 0; j < 4; j++) k.batch.add(BOX, m.brick, x + (r() - 0.5) * 5, y + 0.2, z + (r() - 0.5) * 5, 0, r() * TAU, 0, 0.8, 0.4, 0.5);
    }
    k.avoid.push([x, z, 4 * s]);
    placed++;
  }
}

// --- Hot-air balloons drifting over the plain at dawn ------------------------------------------------
function buildBalloons(k: ZoneKit): void {
  const colors = [0xc8321e, 0xe8c02a, 0x2a8a5a, 0xe8902a, 0xf4f0e6, 0x2a4a8a];
  const balloons: { g: THREE.Group; x: number; z: number; y: number; speed: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const env = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), toonUnique(colors[i % colors.length]));
    env.scale.set(1, 1.15, 1);
    g.add(env);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.4), toonUnique(0x6a4a2a));
    basket.position.y = -6.2;
    g.add(basket);
    k.group.add(g);
    balloons.push({ g, x: -300 + i * 90, z: -200 + ((i * 137) % 400), y: 50 + (i % 3) * 14, speed: 1.4 + (i % 4) * 0.3 });
  }
  k.updaters.push((time) => {
    for (const b of balloons) {
      // Drift east on the morning wind, wrapping round the plain.
      const x = ((b.x + time * b.speed + 360) % 720) - 360;
      b.g.position.set(x, ground(x, b.z) * 0.3 + b.y + Math.sin(time * 0.3 + b.z) * 2, b.z);
    }
  });
}

function buildHorizon(k: ZoneKit): void {
  // Low brown hills to the east and the blue line of the Shan hills far beyond; flat across the river to the west.
  const ranges: [number, number, number, number, number][] = [[620, 120, 70, 420, 91], [560, -380, 60, 380, 92], [120, 640, 80, 420, 93], [-200, 620, 60, 360, 94], [-640, 0, 40, 420, 95], [-300, -620, 50, 360, 96]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.4, h, seed, 3), k.mats.far(seed % 2 ? 0x8a7a6a : 0x6a7a8a, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
