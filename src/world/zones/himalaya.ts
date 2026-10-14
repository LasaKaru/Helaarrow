import * as THREE from 'three';
import { terrainHeight, HIMAL, himalRiverZ, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import { GeoBatch } from '../GeoBatch';
import type { ZoneKit } from './kit';
import { hipRoof, massif, roughen } from './shapes';
import { buildCrystalCaves } from './caves';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface HMats {
  white: THREE.MeshToonMaterial; maroon: THREE.MeshToonMaterial; timber: THREE.MeshToonMaterial; slate: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial; rock: THREE.MeshToonMaterial; ice: THREE.MeshToonMaterial; snow: THREE.MeshToonMaterial;
  rope: THREE.MeshToonMaterial; ink: THREE.MeshToonMaterial; flags: THREE.MeshToonMaterial[]; blue: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): HMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    white: t(0xf4f2ec, 0.12), maroon: t(0x7a1a1a, 0.06), timber: t(0x3a2014, 0.05), slate: t(0x5a5e66, 0.2),
    gold: k.mats.gold, rock: t(0x7a746c, 0.35), ice: t(0xc8e4f0, 0.15), snow: t(0xfbfbfa, 0.1),
    rope: t(0x8a6a44, 0.1), ink: k.mats.ink, blue: t(0x2a4aa8, 0.06),
    flags: [0x2a4aa8, 0xf4f0e6, 0xc8281e, 0x3a8a3a, 0xf2c22e].map((c) => t(c, 0.05)),
  };
}

/**
 * The High Himalaya (README §12.7): the Tiger's Nest clinging to its cliff,
 * a white dzong above the gorge, the Great Chorten watching with painted
 * eyes, rope bridges sagging over the river, a mani wall, a glacier on
 * the northern slopes with an avalanche that thunders down now and again,
 * the Windhorse Plateau (the Migoi's arena) and a wall of snow peaks.
 */
export function buildHimalaya(k: ZoneKit): void {
  const m = mats(k);
  buildTigersNest(k, m);
  buildDzong(k, m);
  buildChorten(k, m);
  buildBridges(k, m);
  buildManiWall(k, m);
  buildGlacier(k, m);
  buildPlateau(k, m);
  buildAvalanche(k, m);
  buildCrystalCaves(k);
  buildHorizon(k);
}

/** A string of prayer flags from a to b, sagging in the middle. */
function flagLine(B: GeoBatch, m: HMats, ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag = 1.5, n = 24): void {
  const yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
  for (let i = 1; i < n; i++) {
    const f = i / n;
    B.add(BOX, m.flags[i % 5], ax + (bx - ax) * f, ay + (by - ay) * f - Math.sin(f * Math.PI) * sag - 0.25, az + (bz - az) * f, 0, yaw, 0, 0.4, 0.45, 0.02);
  }
}

/** A white monastery building with a maroon band and a roof (gilded or slate). */
function temple(k: ZoneKit, m: HMats, x: number, y: number, z: number, w: number, d: number, h: number, yaw: number, gilded: boolean): void {
  const B = k.batch;
  B.add(BOX, m.white, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  B.add(BOX, m.maroon, x, y + h - 0.5, z, 0, yaw, 0, w + 0.1, 1, d + 0.1);
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  for (let i = -1; i <= 1; i++) B.add(BOX, m.ink, x + fx * (d / 2 + 0.03) + rx * i * w * 0.28, y + h * 0.55, z + fz * (d / 2 + 0.03) + rz * i * w * 0.28, 0, yaw, 0, 0.9, 1.2, 0.05);
  B.add(hipRoof(w, d, Math.min(w, d) * 0.35, 0.7), gilded ? m.gold : m.slate, x, y + h, z, 0, yaw, 0);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- Taktsang: the Tiger's Nest ------------------------------------------------------------------------
function buildTigersNest(k: ZoneKit, m: HMats): void {
  const [lx, lz] = HIMAL.ledge;
  const g = HIMAL.ledgeTop;
  const B = k.batch;
  // The sheer face of the crag behind the ledge.
  const crags: [number, number, number, number, number][] = [[0, 26, 10, 26, 61], [-16, 27, 20, 18, 62], [16, 27, 16, 20, 63], [-4, 30, 40, 20, 64], [6, 32, 58, 14, 65]];
  for (const [dx, dz, dy, r, seed] of crags) {
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.22, seed, 0.18), m.rock, lx + dx, g + dy, lz + dz, 0, seed * 0.05, 0, r, r * 1.3, r * 0.42);
  }
  k.colliders.add({ kind: 'box', x: lx, z: lz + 27, hx: 24, hz: 9, yaw: 0, y0: g - 30, y1: g + 64 });
  // Temples stepping along the ledge and up the cliff, gilded roofs catching the sun.
  temple(k, m, lx, g, lz - 2, 11, 7, 7, 0, true);
  temple(k, m, lx - 10, g, lz + 2, 7, 6, 8.5, 0.15, false);
  temple(k, m, lx + 10, g, lz + 2.5, 6, 6, 11, -0.1, true);
  temple(k, m, lx + 1, g, lz + 7, 8, 5, 14, 0, false);
  // Stilted balconies on timber brackets over the drop.
  B.add(BOX, m.timber, lx, g + 3.4, lz - 7.4, 0, 0, 0, 10, 0.25, 2.4);
  for (let i = -2; i <= 2; i++) B.add(BOX, m.timber, lx + i * 2.2, g + 2.4, lz - 7.4, 0.5, 0, 0, 0.2, 2.2, 0.2);
  k.colliders.add({ kind: 'box', x: lx, z: lz - 7.4, hx: 5, hz: 1.2, yaw: 0, y0: g + 3.2, y1: g + 3.55 });
  flagLine(B, m, lx - 14, g + 14, lz + 10, lx + 16, g + 10, lz + 8, 3, 30);
  flagLine(B, m, lx - 6, g + 6, lz - 2, lx - 24, g - 10, lz - 26, 2, 22);
  k.avoid.push([lx, lz, 24]);
}

// --- The White Dzong ------------------------------------------------------------------------------------
function buildDzong(k: ZoneKit, m: HMats): void {
  const [cx, cz] = HIMAL.dzong;
  const g = 12;
  const B = k.batch;
  const HX = 25, HZ = 18, H = 11;
  // Battered white walls round the courtyard, a maroon band under the eaves, a gate in the south wall.
  for (const [x0, z0, x1, z1] of [[-HX, HZ, HX, HZ], [-HX, -HZ, -4, -HZ], [4, -HZ, HX, -HZ], [-HX, -HZ, -HX, HZ], [HX, -HZ, HX, HZ]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    const x = cx + (x0 + x1) / 2, z = cz + (z0 + z1) / 2;
    B.add(BOX, m.white, x, g + H / 2, z, 0, yaw, 0, 2.6, H, len + 2.6);
    B.add(BOX, m.maroon, x, g + H - 0.7, z, 0, yaw, 0, 2.8, 1.4, len + 2.8);
    for (let i = 0; i < Math.floor(len / 5); i++) {
      const f = (i + 0.5) / Math.floor(len / 5) - 0.5;
      const ox = Math.sin(yaw) * f * len, oz = Math.cos(yaw) * f * len;
      const nx = Math.cos(yaw), nz = -Math.sin(yaw);
      for (const s of [-1, 1]) B.add(BOX, m.ink, x + ox + nx * s * 1.32, g + H * 0.62, z + oz + nz * s * 1.32, 0, yaw, 0, 0.06, 1.2, 0.8);
    }
    B.add(hipRoof(2.6, len + 2.6, 1.4, 0.8), m.slate, x, g + H, z, 0, yaw, 0);
    k.colliders.add({ kind: 'box', x, z, hx: 1.3, hz: len / 2 + 1.3, yaw, y0: g - 4, y1: g + H });
  }
  // The gate: a timber door deep in the wall, with a painted lintel.
  B.add(BOX, m.timber, cx, g + 6.6, cz - HZ, 0, 0, 0, 8.2, 1.2, 3);
  B.add(BOX, m.flags[4], cx, g + 7.6, cz - HZ - 1.52, 0, 0, 0, 7.6, 0.6, 0.06);
  // The Utse: the great central tower, five storeys, golden roof.
  const ux = cx, uz = cz + 2;
  B.add(new THREE.CylinderGeometry(6 * Math.SQRT2, 7 * Math.SQRT2, 20, 4, 1), m.white, ux, g + 10, uz, 0, Math.PI / 4, 0);
  B.add(BOX, m.maroon, ux, g + 19.4, uz, 0, 0, 0, 12.4, 1.4, 12.4);
  for (let fl = 0; fl < 4; fl++) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, half = 7 - fl * 0.25 - 0.1;
    for (const s of [-1, 0, 1]) B.add(BOX, fl === 3 ? m.flags[4] : m.ink, ux + Math.sin(a) * half + Math.cos(a) * s * 2.6, g + 4 + fl * 4.2, uz + Math.cos(a) * half - Math.sin(a) * s * 2.6, 0, a, 0, 1.1, 1.5, 0.08);
  }
  B.add(hipRoof(12, 12, 3.4, 1.6), m.gold, ux, g + 20, uz);
  B.add(BOX, m.white, ux, g + 24.2, uz, 0, 0, 0, 3.6, 1.6, 3.6);
  B.add(hipRoof(3.6, 3.6, 1.8, 0.8), m.gold, ux, g + 25, uz);
  B.add(new THREE.CylinderGeometry(0.2, 0.6, 2.6, 8), m.gold, ux, g + 28, uz);
  k.colliders.add({ kind: 'box', x: ux, z: uz, hx: 6.6, hz: 6.6, yaw: 0, y0: g - 2, y1: g + 20 });
  // A flagstone court, prayer wheels along the inner walls, and a tall flag pole.
  B.add(BOX, m.slate, cx, g + 0.05, cz, 0, 0, 0, HX * 2 - 3, 0.1, HZ * 2 - 3);
  for (let i = 0; i < 16; i++) B.add(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 10), i % 2 ? m.gold : m.maroon, cx - HX + 3 + i * 2.9, g + 1.2, cz + HZ - 2.2);
  B.add(CYL, m.timber, cx - 16, g + 7, cz - 8, 0, 0, 0, 0.18, 14, 0.18);
  B.add(BOX, m.white, cx - 15.3, g + 11, cz - 8, 0, 0, 0, 1.2, 6, 0.03);
  k.colliders.add({ kind: 'cyl', x: cx - 16, z: cz - 8, r: 0.2, y0: g - 1, y1: g + 14 });
  k.avoid.push([cx, cz, 34]);
}

// --- The Great Chorten -------------------------------------------------------------------------------------
function buildChorten(k: ZoneKit, m: HMats): void {
  const [cx, cz] = HIMAL.chorten;
  const g = 9;
  const B = k.batch;
  // The mandala of terraces.
  let y = g;
  for (const [half, h] of [[20, 1.2], [16, 1.2], [13, 1.2]] as const) {
    B.add(BOX, m.white, cx, y + h / 2, cz, 0, 0, 0, half * 2, h, half * 2);
    k.colliders.add({ kind: 'box', x: cx, z: cz, hx: half, hz: half, yaw: 0, y0: y - 2, y1: y + h });
    y += h;
  }
  // The great white dome.
  B.add(new THREE.SphereGeometry(10, 28, 14, 0, TAU, 0, Math.PI / 2), m.white, cx, y, cz, 0, 0, 0, 1, 0.75, 1);
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 9.4, y0: y - 1, y1: y + 6 });
  // The harmika with the all-seeing eyes on its four faces, and the thirteen gilded steps to the sky.
  const hy = y + 7.5;
  B.add(BOX, m.gold, cx, hy + 1.6, cz, 0, 0, 0, 4.6, 3.2, 4.6);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
    const ex = cx + fx * 2.34, ez = cz + fz * 2.34;
    for (const s of [-1, 1]) {
      B.add(new THREE.SphereGeometry(0.42, 10, 6), m.white, ex + rx * s * 0.9, hy + 2, ez + rz * s * 0.9, 0, a, 0, 1.4, 0.55, 0.15);
      B.add(new THREE.SphereGeometry(0.2, 8, 6), m.blue, ex + rx * s * 0.9 + fx * 0.05, hy + 1.95, ez + rz * s * 0.9 + fz * 0.05, 0, a, 0, 1, 1, 0.2);
      B.add(BOX, m.ink, ex + rx * s * 0.9 + fx * 0.04, hy + 2.42, ez + rz * s * 0.9 + fz * 0.04, 0, a, s * 0.12, 1.1, 0.12, 0.05);
    }
    B.add(BOX, m.maroon, ex + fx * 0.04, hy + 1.3, ez + fz * 0.04, 0, a, 0, 0.18, 0.8, 0.05);
  }
  for (let i = 0; i < 13; i++) B.add(new THREE.CylinderGeometry(2 - i * 0.12, 2.1 - i * 0.12, 0.42, 4), m.gold, cx, hy + 3.4 + i * 0.46, cz, 0, Math.PI / 4, 0);
  B.add(new THREE.ConeGeometry(0.5, 1.6, 8), m.gold, cx, hy + 10, cz);
  // Prayer flags from the spire to the corners of the mandala; prayer wheels round the base.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) flagLine(B, m, cx, hy + 9, cz, cx + sx * 19, g + 1.6, cz + sz * 19, 2.4, 28);
  for (let i = 0; i < 48; i++) {
    const side = Math.floor(i / 12), f = ((i % 12) / 12 - 0.5 + 1 / 24) * 39;
    const [x, z] = side === 0 ? [cx + f, cz + 20.6] : side === 1 ? [cx + 20.6, cz - f] : side === 2 ? [cx - f, cz - 20.6] : [cx - 20.6, cz + f];
    B.add(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 10), i % 3 ? m.maroon : m.gold, x, g + 0.8, z);
  }
  k.avoid.push([cx, cz, 26]);
}

// --- The rope bridges over the gorge ------------------------------------------------------------------------
function buildBridges(k: ZoneKit, m: HMats): void {
  const B = k.batch;
  for (const bx of HIMAL.bridges) {
    const rz = himalRiverZ(bx);
    const z0 = rz - 24, z1 = rz + 24;
    const y0 = terrainHeight(bx, z0), y1 = terrainHeight(bx, z1);
    const N = 32, sag = 3;
    // Planks hung on a catenary between the two banks; each one is walkable.
    for (let i = 0; i < N; i++) {
      const f = (i + 0.5) / N;
      const z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * sag;
      B.add(BOX, m.timber, bx, y, z, 0, 0, 0, 1.6, 0.12, (z1 - z0) / N - 0.12);
      k.colliders.add({ kind: 'box', x: bx, z, hx: 0.8, hz: (z1 - z0) / N / 2, yaw: 0, y0: y - 0.4, y1: y + 0.06 });
      if (i % 2 === 0) for (const s of [-1, 1]) B.add(BOX, m.rope, bx + s * 0.85, y + 0.55, z, 0, 0, 0, 0.04, 1.1, 0.04);
    }
    // Hand ropes and the flag-hung posts at each end.
    for (const s of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const fa = i / N, fb = (i + 1) / N;
        const za = z0 + (z1 - z0) * fa, zb = z0 + (z1 - z0) * fb;
        const ya = y0 + (y1 - y0) * fa - Math.sin(fa * Math.PI) * sag + 1.1, yb = y0 + (y1 - y0) * fb - Math.sin(fb * Math.PI) * sag + 1.1;
        B.add(BOX, m.rope, bx + s * 0.85, (ya + yb) / 2, (za + zb) / 2, Math.atan2(ya - yb, zb - za), 0, 0, 0.06, 0.06, Math.hypot(zb - za, yb - ya) + 0.05);
      }
      for (const [z, y] of [[z0, y0], [z1, y1]]) {
        B.add(CYL, m.timber, bx + s * 1.1, y + 2.2, z, 0, 0, 0, 0.3, 4.4, 0.3);
        k.colliders.add({ kind: 'cyl', x: bx + s * 1.1, z, r: 0.2, y0: y - 1, y1: y + 4.4 });
      }
    }
    flagLine(B, m, bx - 1.1, y0 + 4.2, z0, bx - 1.1, y1 + 4.2, z1, 4, 40);
    flagLine(B, m, bx + 1.1, y0 + 4.2, z0, bx + 1.1, y1 + 4.2, z1, 4, 40);
  }
}

// --- A mani wall along the road to the city ---------------------------------------------------------------
function buildManiWall(k: ZoneKit, m: HMats): void {
  const B = k.batch;
  const [ax, az, bx, bz] = [-120, -158, -180, -192];
  const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
  const rr = rng(1818);
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f, y = terrainHeight(x, z);
    B.add(BOX, m.rock, x, y + 0.7, z, 0, yaw, 0, 1.4, 1.4, len / n + 0.2);
    // Carved mani stones, painted, stacked along the top.
    for (let j = 0; j < 3; j++) B.add(BOX, rr() < 0.3 ? m.flags[Math.floor(rr() * 5)] : m.white, x + (rr() - 0.5) * 0.6, y + 1.55, z + (rr() - 0.5) * 0.8, 0, rr(), 0.3, 0.5, 0.3, 0.4);
    k.colliders.add({ kind: 'box', x, z, hx: 0.7, hz: len / n / 2 + 0.1, yaw, y0: y - 1, y1: y + 1.4 });
  }
  for (const [x, z] of [[ax, az], [bx, bz]]) {
    const y = terrainHeight(x, z);
    B.add(BOX, m.white, x, y + 1, z, 0, 0, 0, 2.6, 2, 2.6);
    B.add(new THREE.SphereGeometry(1.1, 12, 8, 0, TAU, 0, Math.PI / 2), m.white, x, y + 2, z, 0, 0, 0, 1, 1.2, 1);
    B.add(new THREE.ConeGeometry(0.3, 1.6, 8), m.gold, x, y + 4, z);
    k.colliders.add({ kind: 'box', x, z, hx: 1.3, hz: 1.3, yaw: 0, y0: y - 1, y1: y + 3 });
  }
}

// --- The glacier on the northern slopes -------------------------------------------------------------------
function buildGlacier(k: ZoneKit, m: HMats): void {
  const [gx, gz] = HIMAL.glacier;
  const B = k.batch;
  const rr = rng(2626);
  // A tongue of ice slabs pouring down from the snowfield, scored with crevasses.
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const z = gz + 120 - t * 140, x = gx + Math.sin(t * 2.4) * 18 + (rr() - 0.5) * 12;
    const w = 34 - t * 16;
    const y = terrainHeight(x, z);
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.15, i + 50, 0.1), i % 3 ? m.ice : m.snow, x, y + 0.6, z, 0, rr() * 0.4, 0, w / 2, 2.4, 9);
    if (i % 2 === 0) B.add(BOX, m.blue, x + (rr() - 0.5) * w * 0.4, y + 1.6, z, 0, (rr() - 0.5) * 0.4, 0, w * 0.4, 0.1, 0.5);
  }
  // Seracs: tumbled blue ice towers at the snout.
  for (let i = 0; i < 9; i++) {
    const x = gx + (rr() - 0.5) * 30, z = gz - 22 + (rr() - 0.5) * 12, y = terrainHeight(x, z);
    const h = 3 + rr() * 5;
    B.add(roughen(new THREE.BoxGeometry(1, 1, 1, 2, 3, 2), 0.2, i + 80, 0.1), m.ice, x, y + h / 2, z, 0, rr() * 3, 0, 2 + rr() * 2, h, 2 + rr() * 2);
    k.colliders.add({ kind: 'cyl', x, z, r: 1.6, y0: y - 1, y1: y + h });
  }
}

// --- The Windhorse Plateau: the Migoi's arena ---------------------------------------------------------------
function buildPlateau(k: ZoneKit, m: HMats): void {
  const [cx, cz] = HIMAL.field;
  const g = 16;
  const B = k.batch;
  // Stone cairns round the field, each with a flag pole, flags strung between them.
  const poles: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const x = cx + Math.sin(a) * 36, z = cz + Math.cos(a) * 36;
    for (let j = 0; j < 6; j++) B.add(new THREE.DodecahedronGeometry(0.7 - j * 0.08, 0), m.rock, x + (j % 2) * 0.3, g + 0.4 + j * 0.5, z);
    B.add(CYL, m.timber, x, g + 4, z, 0, 0, 0, 0.12, 8, 0.12);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.8, y0: g - 1, y1: g + 3 });
    poles.push([x, z]);
  }
  poles.forEach(([x, z], i) => {
    const [nx, nz] = poles[(i + 1) % poles.length];
    flagLine(B, m, x, g + 7.8, z, nx, g + 7.8, nz, 2, 30);
  });
}

// --- An avalanche that thunders down the north-east face now and again ---------------------------------------
function buildAvalanche(k: ZoneKit, m: HMats): void {
  const b = new GeoBatch();
  const rr = rng(3939);
  for (let i = 0; i < 26; i++) b.add(new THREE.IcosahedronGeometry(2 + rr() * 4, 1), rr() < 0.3 ? m.ice : m.snow, (rr() - 0.5) * 34, rr() * 6, (rr() - 0.5) * 16);
  const mass = b.build(false, false);
  mass.visible = false;
  k.group.add(mass);
  const [sx, sz, ex, ez] = [280, 470, 250, 330];
  const PERIOD = 140, RUN = 12;
  k.updaters.push((t) => {
    const phase = t % PERIOD;
    if (phase > RUN + 4) {
      mass.visible = false;
      return;
    }
    mass.visible = true;
    const f = Math.min(1, phase / RUN);
    const e = f * f * (3 - 2 * f);
    const x = sx + (ex - sx) * e, z = sz + (ez - sz) * e;
    mass.position.set(x, terrainHeight(x, z) + 1, z);
    // The cloud swells as it falls, then settles.
    const s = 0.6 + e * 1.2 - Math.max(0, (phase - RUN) / 4) * 0.8;
    mass.scale.set(s, s * (1 - Math.max(0, (phase - RUN) / 4) * 0.7), s);
    mass.rotation.y = Math.atan2(ex - sx, ez - sz);
  });
}

// --- Horizon: the wall of snow peaks ------------------------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number][] = [[0, 640, 260, 420, 71], [-460, 520, 200, 320, 72], [460, 520, 220, 320, 73], [-640, -80, 140, 320, 74], [640, -120, 150, 320, 75], [-120, -640, 110, 380, 76], [320, -560, 120, 300, 77]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    const y = terrainHeight(x, z) - 8;
    k.farBatch.add(massif(w, w * 0.5, h * 1.2, seed), k.mats.far(0x8a8e96, 0.45), x, y, z, 0, yaw, 0);
    k.farBatch.add(massif(w * 0.6, w * 0.3, h * 0.5, seed + 20), k.mats.far(0xf8f8f6, 0.35), x, y + h * 0.8, z, 0, yaw, 0);
  }
}
