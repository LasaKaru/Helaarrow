import * as THREE from 'three';
import { terrainHeight, SILK, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import { GeoBatch } from '../GeoBatch';
import type { ZoneKit } from './kit';
import { massif, onionDome, pointedArchWall, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface SMats {
  adobe: THREE.MeshToonMaterial; adobeDark: THREE.MeshToonMaterial; adobePale: THREE.MeshToonMaterial; turquoise: THREE.MeshToonMaterial;
  lapis: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial; sandstone: THREE.MeshToonMaterial; bone: THREE.MeshToonMaterial;
  carpet: THREE.MeshToonMaterial; carpet2: THREE.MeshToonMaterial; camel: THREE.MeshToonMaterial; reed: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): SMats {
  const t = (c: number, b = 0.18): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    adobe: t(0xd2aa7a, 0.2), adobeDark: t(0xb08a5e, 0.22), adobePale: t(0xe6caa0, 0.18), turquoise: t(0x2a8a9a, 0.06),
    lapis: t(0x2a4a9a, 0.06), wood: t(0x5a3a22, 0.08), sandstone: t(0xc89a6a, 0.3), bone: t(0xece4d2, 0.2),
    carpet: t(0xa8323a, 0.08), carpet2: t(0x2a3a7a, 0.08), camel: t(0xb08452, 0.15), reed: t(0x7a8a3a, 0.15),
  };
}

/**
 * The Silk Road (README §12.7): a dune sea, a palm oasis with a water
 * wheel, a caravanserai where the roads meet, a mud-brick citadel on its
 * hill, wind-carved yardangs, a city the sand swallowed (each sandstorm
 * uncovers more of it), beacon towers along the road, a camel caravan
 * that walks it, the Singing Sands and the Heavenly Mountains.
 */
export function buildSilkRoad(k: ZoneKit): void {
  const m = mats(k);
  buildCaravanserai(k, m);
  buildCitadel(k, m);
  buildOasis(k, m);
  buildYardangs(k, m);
  buildBuriedCity(k, m);
  buildTowers(k, m);
  buildSingingSands(k, m);
  buildCaravan(k, m);
  buildHorizon(k);
}

/** A straight wall from (x0, z0) to (x1, z1) with a solid collider. */
function wall(k: ZoneKit, mat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number, h: number, t: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, t, h, len);
  k.colliders.add({ kind: 'box', x, z, hx: t / 2, hz: len / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The caravanserai -----------------------------------------------------------------------------
function buildCaravanserai(k: ZoneKit, m: SMats): void {
  const [cx, cz] = SILK.caravanserai;
  const g = 2.5, H = 22, WH = 6.5, gap = 3;
  const B = k.batch;
  // Outer walls with gates to the south, east and west.
  wall(k, m.adobe, cx - H, cz + H, cx + H, cz + H, g, WH, 1.4);
  for (const s of [-1, 1]) {
    wall(k, m.adobe, cx - H, cz - H, cx - gap, cz - H, g, WH, 1.4);
    wall(k, m.adobe, cx + gap, cz - H, cx + H, cz - H, g, WH, 1.4);
    wall(k, m.adobe, cx + s * H, cz - H, cx + s * H, cz - gap, g, WH, 1.4);
    wall(k, m.adobe, cx + s * H, cz + gap, cx + s * H, cz + H, g, WH, 1.4);
  }
  // Round corner towers.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    B.add(new THREE.CylinderGeometry(2.6, 3, WH + 2, 14), m.adobeDark, cx + sx * H, g + (WH + 2) / 2, cz + sz * H);
    k.colliders.add({ kind: 'cyl', x: cx + sx * H, z: cz + sz * H, r: 2.8, y0: g - 2, y1: g + WH + 2 });
  }
  // The great iwan portal on the south front, faced with turquoise tile.
  B.add(pointedArchWall(12, 12, 3, [{ x: 0, half: 2.6, spring: 6.4 }]), m.adobePale, cx, g, cz - H - 0.6, 0, Math.PI, 0);
  B.add(BOX, m.turquoise, cx, g + 10.6, cz - H - 2.15, 0, 0, 0, 11, 1.4, 0.1);
  B.add(BOX, m.lapis, cx, g + 9.4, cz - H - 2.15, 0, 0, 0, 7, 0.5, 0.1);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: cx + s * 4.3, z: cz - H - 0.6, hx: 1.7, hz: 1.5, yaw: 0, y0: g - 2, y1: g + 12 });
  // Arcaded rooms round the court: a pointed arcade with a flat roof back to the outer wall.
  const inner = H - 5;
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const half of [-1, 1]) {
      // Two arcade runs either side of the gate gap.
      const len = inner - gap - 1;
      const mid = half * (gap + 1 + len / 2);
      const ax = cx + fx * inner + rx * mid, az = cz + fz * inner + rz * mid;
      const arches = Array.from({ length: 3 }, (_, i) => ({ x: -len / 2 + len / 6 + (i * len) / 3, half: 1.3, spring: 2.6 }));
      B.add(pointedArchWall(len, 4.4, 0.8, arches), m.adobePale, ax, g, az, 0, yaw + Math.PI, 0);
      for (let i = 0; i <= 3; i++) {
        const px = ax + rx * (-len / 2 + (i * len) / 3), pz = az + rz * (-len / 2 + (i * len) / 3);
        k.colliders.add({ kind: 'box', x: px, z: pz, hx: 0.6, hz: 0.5, yaw, y0: g - 1, y1: g + 4.4 });
      }
      const rx2 = cx + fx * (inner + 2.5) + rx * mid, rz2 = cz + fz * (inner + 2.5) + rz * mid;
      B.add(BOX, m.adobeDark, rx2, g + 4.6, rz2, 0, yaw, 0, len, 0.4, 5.4);
      k.colliders.add({ kind: 'box', x: rx2, z: rz2, hx: len / 2, hz: 2.7, yaw, y0: g + 4.4, y1: g + 4.8 });
    }
  }
  // The court: a covered well, kneeling camels and bales of silk and spice.
  B.add(new THREE.CylinderGeometry(1.4, 1.5, 1, 12), m.adobePale, cx, g + 0.5, cz);
  B.add(new THREE.SphereGeometry(2.2, 12, 8, 0, TAU, 0, Math.PI / 2), m.turquoise, cx, g + 3.6, cz);
  for (let i = 0; i < 4; i++) B.add(CYL, m.wood, cx + Math.sin(i * 1.57 + 0.78) * 1.9, g + 1.8, cz + Math.cos(i * 1.57 + 0.78) * 1.9, 0, 0, 0, 0.18, 3.6, 0.18);
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 1.5, y0: g - 1, y1: g + 1 });
  for (const [dx, dz, yaw] of [[-8, 6, 0.6], [7, 8, -2.2], [-6, -8, 2.6]] as const) kneelingCamel(B, m, cx + dx, g, cz + dz, yaw);
  const rr = rng(2001);
  for (let i = 0; i < 10; i++) {
    const bx = cx + 10 + (rr() - 0.5) * 4, bz = cz - 8 + i * 1.4;
    B.add(BOX, i % 2 ? m.carpet : m.carpet2, bx, g + 0.5 + (i % 3) * 0.3, bz, 0, rr(), 0, 1.4, 1, 1);
  }
  k.colliders.add({ kind: 'box', x: cx + 10, z: cz - 1.7, hx: 2, hz: 7.5, yaw: 0, y0: g - 1, y1: g + 1.4 });
  k.avoid.push([cx, cz, 30]);
}

function kneelingCamel(B: GeoBatch, m: SMats, x: number, y: number, z: number, yaw: number): void {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  B.add(new THREE.SphereGeometry(0.8, 10, 8), m.camel, x, y + 0.6, z, 0, yaw, 0, 1, 0.7, 1.6);
  for (const s of [-0.4, 0.4]) B.add(new THREE.SphereGeometry(0.42, 8, 6), m.camel, x + fx * s, y + 1.15, z + fz * s);
  B.add(new THREE.CylinderGeometry(0.16, 0.24, 1.2, 8), m.camel, x + fx * 1.25, y + 1.05, z + fz * 1.25, 0.5 * fz, 0, -0.5 * fx);
  B.add(BOX, m.camel, x + fx * 1.6, y + 1.55, z + fz * 1.6, 0, yaw, 0, 0.28, 0.3, 0.6);
  B.add(BOX, m.carpet, x, y + 0.98, z, 0, yaw, 0, 1.3, 0.08, 1);
}

// --- The mud-brick citadel ------------------------------------------------------------------------
function buildCitadel(k: ZoneKit, m: SMats): void {
  const [cx, cz] = SILK.citadel;
  const g = SILK.citadelTop;
  const B = k.batch;
  // The curtain wall round the hilltop, crenellated, with round towers; a gate to the south-west.
  const R = 24, segs = 28;
  const ga = Math.PI * 1.2;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU, am = (a0 + a1) / 2;
    if (Math.abs(am - ga) < 0.12) continue;
    const len = R * (a1 - a0) + 0.4;
    const wx = cx + Math.sin(am) * R, wz = cz + Math.cos(am) * R;
    B.add(BOX, m.adobe, wx, g + 3.5, wz, 0, am, 0, len, 7, 1.6);
    for (const c of [-1, 1]) B.add(BOX, m.adobe, wx + Math.cos(am) * c * len * 0.25, g + 7.5, wz - Math.sin(am) * c * len * 0.25, 0, am, 0, len * 0.3, 1, 0.8);
    k.colliders.add({ kind: 'box', x: wx, z: wz, hx: len / 2, hz: 0.8, yaw: am, y0: g - 4, y1: g + 7 });
    if (i % 4 === 1) {
      const tx = cx + Math.sin(am) * (R + 1), tz = cz + Math.cos(am) * (R + 1);
      B.add(new THREE.CylinderGeometry(2.4, 3.2, 10, 12), m.adobeDark, tx, g + 4, tz);
      k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2.9, y0: g - 4, y1: g + 9 });
    }
  }
  const gx = cx + Math.sin(ga) * R, gz = cz + Math.cos(ga) * R;
  B.add(pointedArchWall(9, 10, 2.4, [{ x: 0, half: 2, spring: 5 }]), m.adobeDark, gx, g, gz, 0, ga, 0);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: gx + Math.cos(ga) * s * 3.4, z: gz - Math.sin(ga) * s * 3.4, hx: 1.2, hz: 1.2, yaw: ga, y0: g - 2, y1: g + 10 });
  // The stepped governor's keep in the middle, with its own towers and a dome over the hall.
  let y = g;
  for (const [w, d, h] of [[20, 16, 6], [14, 11, 5], [8, 7, 5]] as const) {
    B.add(BOX, m.adobe, cx, y + h / 2, cz + 2, 0, 0, 0, w, h, d);
    for (const s of [-1, 1]) for (let j = -2; j <= 2; j++) B.add(BOX, m.adobeDark, cx + j * (w / 5), y + h * 0.6, cz + 2 + s * (d / 2 + 0.03), 0, 0, 0, 0.7, 1.2, 0.06);
    k.colliders.add({ kind: 'box', x: cx, z: cz + 2, hx: w / 2, hz: d / 2, yaw: 0, y0: y - (y === g ? 3 : 0.2), y1: y + h });
    y += h;
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    B.add(new THREE.CylinderGeometry(1.6, 2, 13, 10), m.adobePale, cx + sx * 10, g + 6.5, cz + 2 + sz * 8);
    k.colliders.add({ kind: 'cyl', x: cx + sx * 10, z: cz + 2 + sz * 8, r: 1.9, y0: g - 2, y1: g + 13 });
  }
  B.add(onionDome(3, 18), m.turquoise, cx, y, cz + 2, 0, 0, 0, 1, 0.8, 1);
  k.avoid.push([cx, cz, 32]);
}

// --- The oasis --------------------------------------------------------------------------------------
function buildOasis(k: ZoneKit, m: SMats): void {
  const S = SILK;
  const B = k.batch;
  // Reed beds round the shore.
  const rr = rng(313);
  for (let i = 0; i < 90; i++) {
    const a = rr() * TAU, e = 0.92 + rr() * 0.14;
    const x = S.oasis[0] + Math.cos(a) * S.oasisA * e, z = S.oasis[1] + Math.sin(a) * S.oasisB * e;
    B.add(new THREE.ConeGeometry(0.08, 1.6 + rr(), 4), m.reed, x, S.oasisLevel + 0.8, z);
  }
  // A domed pavilion on the north shore for the travellers to rest in.
  const px = S.oasis[0] + 6, pz = S.oasis[1] + S.oasisB + 8, py = terrainHeight(px, pz);
  B.add(BOX, m.adobePale, px, py + 0.3, pz, 0, 0, 0, 7, 0.6, 7);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    B.add(CYL, m.adobePale, px + sx * 2.8, py + 2.4, pz + sz * 2.8, 0, 0, 0, 0.5, 4, 0.5);
    k.colliders.add({ kind: 'cyl', x: px + sx * 2.8, z: pz + sz * 2.8, r: 0.3, y0: py - 1, y1: py + 4.4 });
  }
  B.add(BOX, m.adobe, px, py + 4.6, pz, 0, 0, 0, 6.6, 0.6, 6.6);
  B.add(new THREE.SphereGeometry(3, 16, 10, 0, TAU, 0, Math.PI / 2), m.turquoise, px, py + 4.9, pz);
  k.colliders.add({ kind: 'box', x: px, z: pz, hx: 3.5, hz: 3.5, yaw: 0, y0: py - 1, y1: py + 0.6 });
  // A noria: the great wooden water wheel lifting water into the channel.
  const wx = S.oasis[0] + S.oasisA - 2, wz = S.oasis[1] - 6, wy = S.oasisLevel + 3.4;
  const wheel = new THREE.Group();
  const wb = new GeoBatch();
  wb.add(new THREE.TorusGeometry(3.6, 0.18, 6, 24), m.wood, 0, 0, 0, 0, Math.PI / 2, 0);
  for (let j = 0; j < 10; j++) wb.add(BOX, m.wood, 0, 0, 0, (j / 10) * Math.PI, 0, 0, 0.14, 7.2, 0.3);
  for (let j = 0; j < 16; j++) wb.add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 6), m.adobeDark, 0, Math.sin((j / 16) * TAU) * 3.6, Math.cos((j / 16) * TAU) * 3.6, 0, 0, Math.PI / 2);
  wheel.add(wb.build());
  wheel.position.set(wx, wy, wz);
  k.group.add(wheel);
  k.updaters.push((_t, dt) => { wheel.rotation.x += dt * 0.35; });
  for (const s of [-1, 1]) B.add(BOX, m.wood, wx + s * 0.8, wy - 0.6, wz, 0, 0, 0, 0.4, 6, 0.4);
  B.add(BOX, m.adobeDark, wx + 3, wy + 1.2, wz, 0, 0, 0, 6, 0.4, 0.8);
  k.avoid.push([S.oasis[0], S.oasis[1], S.oasisA + 4]);
}

// --- Yardangs: the wind-carved rocks --------------------------------------------------------------------
function buildYardangs(k: ZoneKit, m: SMats): void {
  const [cx, cz] = SILK.yardangs;
  const rr = rng(808);
  for (let i = 0; i < 16; i++) {
    const x = cx + (rr() - 0.5) * 90, z = cz + (rr() - 0.5) * 70;
    if (Math.hypot(x - cx, z - cz) < 10) continue;
    const h = 5 + rr() * 11, len = 12 + rr() * 16, w = 4 + rr() * 4;
    const y = terrainHeight(x, z);
    const g = roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, i + 3, 0.15);
    // Streamlined with the wind: blunt to the west, tapering to the east.
    k.batch.add(g, m.sandstone, x, y + h * 0.4, z, 0, Math.PI / 2 + (rr() - 0.5) * 0.2, 0, w, h, len);
    k.colliders.add({ kind: 'box', x, z, hx: len * 0.75, hz: w * 0.75, yaw: (rr() - 0.5) * 0.2, y0: y - 2, y1: y + h * 1.2 });
  }
  k.avoid.push([cx, cz, 50]);
}

// --- The Buried City: each sandstorm uncovers more of it --------------------------------------------------
function buildBuriedCity(k: ZoneKit, m: SMats): void {
  const [cx, cz] = SILK.buried;
  const g = 1.5;
  const B = k.batch;
  const RISE = 4.5;
  const ruins = new GeoBatch();
  const rr = rng(4040);
  // A colonnade, half its columns standing; arches; a dome; the colossal head of a forgotten king.
  for (let i = 0; i < 10; i++) {
    for (const s of [-1, 1]) {
      const x = cx - 18 + i * 4, z = cz + s * 6;
      const h = 4 + rr() * 5;
      if (rr() < 0.25) {
        ruins.add(CYL, m.sandstone, x + 1.2, g + 0.5, z + s * 1.5, Math.PI / 2, rr(), 0, 0.9, 4, 0.9);
        continue;
      }
      ruins.add(CYL, m.sandstone, x, g + h / 2, z, 0, 0, 0, 0.9, h, 0.9);
      ruins.add(BOX, m.sandstone, x, g + h + 0.2, z, 0, 0, 0, 1.3, 0.4, 1.3);
      // Only the always-visible stump is solid.
      k.colliders.add({ kind: 'cyl', x, z, r: 0.45, y0: g - 1, y1: g + Math.max(0.3, h - RISE) });
    }
  }
  ruins.add(pointedArchWall(10, 9, 1.6, [{ x: 0, half: 2.4, spring: 5 }]), m.sandstone, cx + 24, g, cz, 0, Math.PI / 2, 0);
  ruins.add(pointedArchWall(8, 7, 1.4, [{ x: 0, half: 2, spring: 4 }]), m.sandstone, cx - 24, g, cz + 3, 0, Math.PI / 2 + 0.2, 0);
  ruins.add(new THREE.SphereGeometry(6, 18, 10, 0, TAU, 0, Math.PI / 2), m.adobePale, cx + 4, g + 3, cz - 18);
  ruins.add(new THREE.CylinderGeometry(6, 6, 3, 18, 1, true), m.adobePale, cx + 4, g + 1.5, cz - 18);
  const hx = cx - 10, hz = cz - 16;
  ruins.add(new THREE.SphereGeometry(3.2, 14, 12), m.sandstone, hx, g + 3, hz, 0, 0, 0.25, 0.9, 1.2, 1);
  ruins.add(BOX, m.sandstone, hx + 0.4, g + 3.6, hz - 2.9, 0, 0, 0.25, 0.7, 1.6, 0.6);
  ruins.add(new THREE.CylinderGeometry(3.2, 2.6, 1.6, 12), m.lapis, hx - 0.4, g + 6.4, hz, 0, 0, 0.25);
  const grp = ruins.build();
  k.group.add(grp);
  // Sand drifts banked over the ruins.
  for (let i = 0; i < 9; i++) {
    const x = cx + (rr() - 0.5) * 50, z = cz + (rr() - 0.5) * 40;
    B.add(new THREE.SphereGeometry(1, 12, 8, 0, TAU, 0, Math.PI / 2), k.mats.sand, x, terrainHeight(x, z) - 0.2, z, 0, rr() * 3, 0, 6 + rr() * 6, 1.6 + rr() * 1.6, 4 + rr() * 4);
  }
  k.colliders.add({ kind: 'cyl', x: hx, z: hz, r: 3, y0: g - 1, y1: g + 2 });
  // The ruins rise as the dust blows (and sink back slowly when it settles).
  let reveal = 0.2;
  k.updaters.push((_t, dt) => {
    const target = Math.min(1, 0.2 + k.palette.weather.dust * 1.1);
    reveal += (target - reveal) * Math.min(1, dt * 0.08);
    grp.position.y = -(1 - reveal) * RISE;
  });
  k.avoid.push([cx, cz, 34]);
}

// --- Beacon towers along the road -----------------------------------------------------------------------
function buildTowers(k: ZoneKit, m: SMats): void {
  for (const [x, z] of [[150, -76], [228, -126], [-180, -32], [-260, -8], [40, 170]] as const) {
    const y = terrainHeight(x, z);
    k.batch.add(new THREE.CylinderGeometry(2.2, 3.4, 9, 4), m.adobeDark, x, y + 4.5, z, 0, Math.PI / 4, 0);
    for (let c = 0; c < 4; c++) k.batch.add(BOX, m.adobeDark, x + Math.sin((c / 4) * TAU) * 1.4, y + 9.4, z + Math.cos((c / 4) * TAU) * 1.4, 0, (c / 4) * TAU, 0, 1.2, 0.8, 0.5);
    k.batch.add(new THREE.ConeGeometry(0.5, 1, 6), k.mats.glow, x, y + 9.6, z);
    k.colliders.add({ kind: 'cyl', x, z, r: 2.6, y0: y - 2, y1: y + 9 });
    k.avoid.push([x, z, 4]);
  }
}

// --- The Singing Sands: Azhdaha's arena -------------------------------------------------------------------
function buildSingingSands(k: ZoneKit, m: SMats): void {
  const [cx, cz] = SILK.field;
  const g = 2;
  const B = k.batch;
  // The bleached ribs of something enormous that died here long ago.
  for (let i = 0; i < 9; i++) {
    const z = cz + 34 + (i - 4) * 3.2;
    const r = 7 - Math.abs(i - 4) * 0.9;
    B.add(new THREE.TorusGeometry(r, 0.35, 6, 16, Math.PI), m.bone, cx - 30, g, z, 0, 0, 0);
  }
  B.add(new THREE.CylinderGeometry(0.6, 0.6, 30, 8), m.bone, cx - 30, g + 0.5, cz + 34, Math.PI / 2, 0, 0);
  B.add(new THREE.SphereGeometry(3, 12, 10), m.bone, cx - 30, g + 2, cz + 52, 0, 0, 0, 1, 0.8, 1.6);
  k.colliders.add({ kind: 'box', x: cx - 30, z: cz + 36, hx: 7, hz: 16, yaw: 0, y0: g - 1, y1: g + 1 });
  // Broken carts and a lost caravan's goods half-sunk in the sand.
  for (const [dx, dz, yaw] of [[28, -10, 0.4], [-20, -26, 2.1], [30, 20, 1.2]] as const) {
    B.add(BOX, m.wood, cx + dx, g + 0.5, cz + dz, 0.2, yaw, 0.1, 2, 0.3, 3.4);
    B.add(new THREE.TorusGeometry(0.7, 0.1, 5, 12), m.wood, cx + dx + 1, g + 0.4, cz + dz, 0, yaw, 0.6);
    B.add(BOX, m.carpet, cx + dx - 0.5, g + 0.9, cz + dz + 0.5, 0, yaw, 0, 1, 0.6, 0.8);
  }
}

// --- A camel caravan that walks the road from the oasis to Marakanda ----------------------------------------
function buildCaravan(k: ZoneKit, m: SMats): void {
  // The route: oasis hamlet → oasis → caravanserai → the Silk Road east to the city gate.
  const path: [number, number][] = [[-120, -20], [-80, -20], [-30, -2], [0, -20], [68, -40], [112, -40], [180, -90], [250, -150], [280, -186]];
  const segs: number[] = [0];
  for (let i = 1; i < path.length; i++) segs.push(segs[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const L = segs[segs.length - 1];
  const at = (s: number): [number, number, number] => {
    // Walk there and back again.
    const u = ((s % (2 * L)) + 2 * L) % (2 * L);
    const d = u <= L ? u : 2 * L - u;
    let i = 1;
    while (i < segs.length - 1 && segs[i] < d) i++;
    const f = (d - segs[i - 1]) / (segs[i] - segs[i - 1]);
    const [ax, az] = path[i - 1], [bx, bz] = path[i];
    const back = u > L;
    return [ax + (bx - ax) * f, az + (bz - az) * f, Math.atan2(bx - ax, bz - az) + (back ? Math.PI : 0)];
  };
  const camel = (): THREE.Group => {
    const b = new GeoBatch();
    b.add(new THREE.SphereGeometry(0.8, 10, 8), m.camel, 0, 1.9, 0, 0, 0, 0, 0.9, 0.8, 1.6);
    for (const s of [-0.45, 0.45]) b.add(new THREE.SphereGeometry(0.45, 8, 6), m.camel, 0, 2.55, s);
    b.add(new THREE.CylinderGeometry(0.16, 0.26, 1.4, 8), m.camel, 0, 2.5, 1.35, 0.6, 0, 0);
    b.add(BOX, m.camel, 0, 3.1, 1.8, 0, 0, 0, 0.3, 0.32, 0.65);
    for (const [lx, lz] of [[-0.35, -0.8], [0.35, -0.8], [-0.35, 0.8], [0.35, 0.8]]) b.add(CYL, m.camel, lx, 0.8, lz, 0, 0, 0, 0.18, 1.6, 0.18);
    b.add(BOX, m.carpet, 0, 2.35, -0.05, 0, 0, 0, 1.5, 0.08, 1.2);
    for (const s of [-1, 1]) b.add(BOX, s > 0 ? m.carpet2 : m.adobePale, s * 0.75, 1.9, 0, 0, 0, 0, 0.4, 0.8, 0.9);
    const grp = new THREE.Group();
    grp.add(b.build());
    return grp;
  };
  const camels: THREE.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const c = camel();
    k.group.add(c);
    camels.push(c);
  }
  const SPEED = 1.4, GAP = 3.6;
  k.updaters.push((t) => {
    camels.forEach((c, i) => {
      const [x, z, yaw] = at(t * SPEED - i * GAP);
      c.position.set(x, terrainHeight(x, z) + Math.abs(Math.sin(t * 3 + i)) * 0.08, z);
      c.rotation.y = yaw;
    });
  });
}

// --- Horizon: the Heavenly Mountains and the far dunes ------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number, number][] = [[0, 640, 150, 360, 31, 0xa8a49a], [-420, 520, 130, 300, 32, 0xa8a49a], [420, 540, 140, 300, 33, 0xa8a49a], [-640, -100, 50, 300, 34, 0xd8b48a], [620, -200, 60, 280, 35, 0xc8a078], [-200, -640, 40, 320, 36, 0xd8b48a]];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    const y = terrainHeight(x, z) - 6;
    k.farBatch.add(massif(w, w * 0.5, h * 1.2, seed), k.mats.far(col, 0.5), x, y, z, 0, yaw, 0);
    // Snow on the northern peaks.
    if (z0 > 400) k.farBatch.add(massif(w * 0.5, w * 0.25, h * 0.45, seed + 10), k.mats.far(0xf4f2ee, 0.4), x, y + h * 0.82, z, 0, yaw, 0);
  }
}
