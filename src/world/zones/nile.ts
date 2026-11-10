import * as THREE from 'three';
import { terrainHeight, NILE, nileRiverX, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const N = NILE;

interface NMats {
  lime: THREE.MeshToonMaterial; sand: THREE.MeshToonMaterial; quartzite: THREE.MeshToonMaterial; dark: THREE.MeshToonMaterial;
  blue: THREE.MeshToonMaterial; red: THREE.MeshToonMaterial; reed: THREE.MeshToonMaterial; bronze: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): NMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    lime: t(0xece2c8, 0.2), sand: t(0xd8b878, 0.3), quartzite: t(0xa8785a, 0.3), dark: t(0x1a1410, 0.1),
    blue: t(0x2a5aa8, 0.08), red: t(0xa8452e, 0.1), reed: t(0x8a9a4a, 0.15), bronze: t(0x8a6a2a, 0.1),
  };
}

/**
 * The Nile (Act XXII): gilded capstones and mortuary temples at the pyramids of Giza, the Sphinx lying before them,
 * the Colossi of Memnon on the west bank, painted tomb doorways down the walls of the Valley of the Kings with the
 * broken scales of the weighing on its floor, reeds and papyrus along the banks, shadufs at the water's edge, and
 * the desert ridges on the horizon.
 */
export function buildNile(k: ZoneKit): void {
  const m = mats(k);
  buildPyramids(k, m);
  buildSphinx(k, m);
  buildColossi(k, m);
  buildValley(k, m);
  buildBanks(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The pyramids: a gilded capstone on each, a mortuary temple and causeway at the foot of the east face -------
function buildPyramids(k: ZoneKit, m: NMats): void {
  const B = k.batch;
  for (const [px, pz, half, height] of N.pyramids) {
    const top = N.desertH + height;
    const cap = Math.min(4, height * 0.12);
    B.add(new THREE.ConeGeometry(cap * Math.SQRT2 * (half / height), cap, 4), k.mats.gold, px, top - cap / 2 + 0.05, pz, 0, Math.PI / 4, 0);
    // The temple against the east face, and the causeway running east from it.
    const tx = px + half + 6;
    block(k, m.lime, tx, N.desertH - 0.5, pz, 8, 4.5, 14);
    for (let i = 0; i < 4; i++) B.add(CYL, m.quartzite, tx - 3.4, N.desertH + 2, pz - 4.5 + i * 3, 0, 0, 0, 0.9, 5, 0.9);
    block(k, m.lime, tx + 4 + 14, N.desertH - 0.6, pz, 28, 1.4, 4);
  }
}

// --- The Sphinx: a lion of the living rock, paws forward, with a king's head in a striped headcloth, facing east ------
function buildSphinx(k: ZoneKit, m: NMats): void {
  const B = k.batch;
  const [sx, sz] = N.sphinx;
  const y = ground(sx, sz);
  block(k, m.sand, sx - 4, y - 0.5, sz, 18, 6, 7);
  block(k, m.sand, sx + 8, y - 0.5, sz - 2, 8, 2, 1.8);
  block(k, m.sand, sx + 8, y - 0.5, sz + 2, 8, 2, 1.8);
  block(k, m.sand, sx + 3, y + 5, sz, 5, 6, 6);
  B.add(BOX, m.sand, sx + 4.6, y + 9, sz, 0, 0, 0, 3, 4, 3.6);
  // The headcloth with its blue stripes falling either side of the face.
  for (const sd of [-1, 1]) {
    B.add(BOX, m.sand, sx + 4, y + 7.6, sz + sd * 2.1, 0, 0, 0, 2.4, 4.2, 0.9);
    for (let i = 0; i < 3; i++) B.add(BOX, m.blue, sx + 4, y + 6.4 + i * 1.2, sz + sd * 2.56, 0, 0, 0, 2.4, 0.3, 0.05);
  }
  B.add(BOX, m.sand, sx + 3.8, y + 11.2, sz, 0, 0, 0, 3.6, 0.8, 4.4);
}

// --- The Colossi of Memnon: two seated giants on their plinths, hands on their knees, looking east over the river ----
function buildColossi(k: ZoneKit, m: NMats): void {
  const B = k.batch;
  const [cx, cz] = N.colossi;
  for (const sd of [-1, 1]) {
    const z = cz + sd * 9;
    const y = ground(cx, z);
    block(k, m.quartzite, cx, y - 0.5, z, 6, 3, 5);
    block(k, m.quartzite, cx - 0.6, y + 2.5, z, 4.4, 5, 4);
    B.add(BOX, m.quartzite, cx + 1.4, y + 4.4, z, 0, 0, 0, 3.4, 1.4, 3.8);
    for (const lz of [-1, 1]) B.add(BOX, m.quartzite, cx + 2.6, y + 3, z + lz * 1.1, 0, 0, 0, 1.2, 3, 1.4);
    B.add(BOX, m.quartzite, cx - 0.8, y + 9.5, z, 0, 0, 0, 3, 5, 3.4);
    B.add(BOX, m.quartzite, cx - 0.6, y + 13.4, z, 0, 0, 0, 2.2, 2.8, 2.2);
    B.add(BOX, m.quartzite, cx - 1.1, y + 13, z, 0, 0, 0, 1.6, 3.6, 3.4);
    k.colliders.add({ kind: 'box', x: cx - 0.8, z, hx: 1.6, hz: 1.8, yaw: 0, y0: y + 2, y1: y + 15 });
  }
}

// --- The Valley of the Kings: tomb doorways down both walls of the wadi, and the broken scales of the weighing -------
function buildValley(k: ZoneKit, m: NMats): void {
  const B = k.batch;
  const r = rng(2401);
  for (let i = 0; i < 6; i++) {
    for (const sd of [-1, 1]) {
      const x = N.cliffX - 20 - i * 26 + (r() - 0.5) * 6;
      const z = N.valleyZ + sd * (N.valleyHalf + 3);
      const y = ground(x, z - sd * 6);
      const yaw = sd > 0 ? Math.PI : 0;
      B.add(BOX, m.dark, x, y + 2, z, 0, yaw, 0, 2.6, 4, 0.4);
      B.add(BOX, m.lime, x, y + 4.4, z - sd * 0.1, 0, yaw, 0, 3.6, 0.8, 0.5);
      for (const jx of [-1.6, 1.6]) B.add(BOX, m.lime, x + jx, y + 2, z - sd * 0.1, 0, yaw, 0, 0.6, 4, 0.5);
      B.add(BOX, m.blue, x, y + 4.4, z - sd * 0.38, 0, yaw, 0, 2.8, 0.2, 0.05);
    }
  }
  // The scales: a tall post with a beam, one pan hanging empty, the other fallen in the sand.
  const [fx, fz] = N.field;
  const y = N.desertH;
  const sx = fx + 14, sz = fz;
  B.add(CYL, m.bronze, sx, y + 3, sz, 0, 0, 0, 0.35, 6, 0.35);
  k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 0.4, y0: y - 1, y1: y + 6 });
  B.add(BOX, m.bronze, sx, y + 6.1, sz, 0, 0, 0.35, 0.25, 0.25, 5);
  B.add(new THREE.CylinderGeometry(0.9, 0.7, 0.2, 14), m.bronze, sx, y + 4.2, sz - 2.3);
  B.add(new THREE.CylinderGeometry(0.9, 0.7, 0.2, 14), m.bronze, sx + 1.4, y + 0.15, sz + 2.6, 0.5, 0, 0.3);
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2, d = 20 + r() * 12;
    block(k, m.lime, fx + Math.cos(a) * d, y - 0.3, fz + Math.sin(a) * d, 1 + r() * 2, 0.8 + r() * 1.2, 1 + r() * 2, r() * 3);
  }
}

// --- The banks: reeds and papyrus at the water's edge, and shadufs lifting water into the fields -------------------
function buildBanks(k: ZoneKit, m: NMats): void {
  const B = k.batch;
  const r = rng(2402);
  for (let z = -400; z <= 400; z += 14) {
    if (N.fords.some((fz) => Math.abs(z - fz) < 14)) continue;
    for (const sd of [-1, 1]) {
      const x = nileRiverX(z) + sd * (N.riverHalf + 4 + r() * 3);
      for (let j = 0; j < 4; j++) B.add(BOX, m.reed, x + (r() - 0.5) * 3, N.waterLevel + 1, z + (r() - 0.5) * 10, 0, r(), 0, 0.12, 2.4, 0.12);
    }
  }
  for (const z of [-200, -90, 60, 170, 300]) {
    const x = nileRiverX(z) + N.riverHalf + 10;
    const y = ground(x, z);
    B.add(CYL, m.quartzite, x, y + 1.2, z, 0, 0, 0, 0.3, 2.4, 0.3);
    B.add(CYL, m.quartzite, x, y + 2.4, z, 0, 0, 1.2, 0.14, 6, 0.14);
    B.add(new THREE.SphereGeometry(0.4, 8, 6), m.sand, x - 2.6, y + 3.9, z);
    B.add(new THREE.CylinderGeometry(0.35, 0.25, 0.6, 8), m.red, x + 2.4, y + 0.9, z);
  }
}

function buildHorizon(k: ZoneKit): void {
  // Low red desert ridges east and west, and the Theban hills to the south-west.
  const ranges: [number, number, number, number, number, number][] = [
    [660, 40, 26, 700, 2491, 0xc89a6a], [-660, 80, 36, 700, 2492, 0xb88a5a], [-300, -640, 40, 600, 2493, 0xa87a50], [100, 680, 20, 700, 2494, 0xd8b080],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 6), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
}
