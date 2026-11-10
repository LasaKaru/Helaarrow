import * as THREE from 'three';
import { terrainHeight, AMAZON, amazonRiverZ, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const A = AMAZON;

interface AMats {
  bark: THREE.MeshToonMaterial; barkDark: THREE.MeshToonMaterial; plank: THREE.MeshToonMaterial; rope: THREE.MeshToonMaterial;
  lily: THREE.MeshToonMaterial; lilyRim: THREE.MeshToonMaterial; flower: THREE.MeshToonMaterial; darkWater: THREE.MeshToonMaterial;
  sandstone: THREE.MeshToonMaterial; clay: THREE.MeshToonMaterial; paint: THREE.MeshToonMaterial; sand: THREE.MeshToonMaterial;
  foam: THREE.MeshBasicMaterial; vine: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): AMats {
  const t = (c: number, b = 0.15, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);
  return {
    bark: t(0x9a8a72, 0.15), barkDark: t(0x4a3a2a, 0.1), plank: t(0x7a5a3a, 0.12), rope: t(0xb89a6a, 0.1),
    lily: t(0x3a7a2a, 0.12, THREE.DoubleSide), lilyRim: t(0x8a2a3a, 0.1), flower: t(0xf2e0ea, 0.06), darkWater: t(0x2a1a0e, 0.05, THREE.DoubleSide),
    sandstone: t(0x8a6a5a, 0.3), clay: t(0xc89a6a, 0.2), paint: t(0x8a2a1a, 0.08), sand: t(0xe8d8aa, 0.25),
    foam: new THREE.MeshBasicMaterial({ color: 0xf4f4f0, transparent: true, opacity: 0.8, side: THREE.DoubleSide }), vine: t(0x2a5a2a, 0.12),
  };
}

/**
 * The Green Sea (Act XV): the dark Rio Negro running beside the sandy Amazon
 * at the Meeting of the Waters, the plank bridge on stilts across the river,
 * giant water lilies in the lagoon, the kapok tree with its canopy platform,
 * the tepui's sheer walls and waterfall, the Marajoara mound with its painted
 * urns, Boiúna's sandbar beach, and forest ridges on the horizon.
 */
export function buildAmazon(k: ZoneKit): void {
  const m = mats(k);
  buildMeeting(k, m);
  buildBridge(k, m);
  buildLagoon(k, m);
  buildKapok(k, m);
  buildTepui(k, m);
  buildMound(k, m);
  buildBeach(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The Meeting of the Waters: a long band of black Rio Negro water along the north half of the river -------
function buildMeeting(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [mx] = A.meeting;
  // Segments following the river's line, the dark water on the north side for some 300 m downstream.
  for (let x = mx - 160; x < mx + 160; x += 8) {
    const z = amazonRiverZ(x) + A.riverW * 0.32;
    const yaw = Math.atan2(amazonRiverZ(x + 1) - amazonRiverZ(x - 1), 2);
    const fade = 1 - Math.max(0, (x - mx) / 160);
    B.add(BOX, m.darkWater, x, A.waterLevel + 0.03, z, 0, -yaw, 0, 8.4, 0.02, A.riverW * 0.62 * Math.max(0.15, fade));
  }
}

// --- The plank bridge on stilts, from the south bank to the north ------------------------------------------
function buildBridge(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const x = A.bridgeX;
  const z0 = amazonRiverZ(x) - A.riverW - 8, z1 = amazonRiverZ(x) + A.riverW + 12;
  const deck = A.waterLevel + 3;
  for (let z = z0; z <= z1; z += 2) {
    const y = Math.max(deck, ground(x, z) + 0.2);
    B.add(BOX, m.plank, x, y, z, 0, 0, 0, 3, 0.2, 1.9);
    if (Math.round(z - z0) % 6 === 0) for (const s of [-1, 1]) {
      const g = ground(x + s * 1.4, z);
      B.add(CYL, m.barkDark, x + s * 1.4, (y + g) / 2 - 0.5, z, 0, 0, 0, 0.22, y - g + 1, 0.22);
      B.add(CYL, m.barkDark, x + s * 1.4, y + 0.6, z, 0, 0, 0, 0.1, 1.2, 0.1);
    }
    for (const s of [-1, 1]) B.add(BOX, m.rope, x + s * 1.4, y + 1.1, z, 0, 0, 0, 0.06, 0.06, 2.0);
  }
  k.colliders.add({ kind: 'box', x, z: (z0 + z1) / 2, hx: 1.6, hz: (z1 - z0) / 2 + 1, yaw: 0, y0: deck - 0.4, y1: deck + 0.1 });
}

// --- The lagoon: giant water lilies with upturned red rims and white flowers ----------------------------
function buildLagoon(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const r = rng(1701);
  const y = A.waterLevel + 0.05;
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (A.lagoonR - 6);
    const x = A.lagoon[0] + Math.cos(a) * d, z = A.lagoon[1] + Math.sin(a) * d;
    const s = 1.2 + r() * 1.3;
    B.add(new THREE.CylinderGeometry(s, s, 0.06, 18), m.lily, x, y, z);
    B.add(new THREE.CylinderGeometry(s + 0.05, s + 0.05, 0.25, 18, 1, true), m.lilyRim, x, y + 0.1, z);
    if (i % 5 === 0) B.add(new THREE.SphereGeometry(0.35, 8, 6), m.flower, x + s * 0.4, y + 0.3, z, 0, 0, 0, 1, 0.7, 1);
  }
  // A wooden landing and a canoe on the south shore of the lagoon.
  const lx = A.lagoon[0], lz = A.lagoon[1] - A.lagoonR - 2;
  for (let d = 0; d < 10; d += 2) B.add(BOX, m.plank, lx, A.waterLevel + 0.6, lz + d, 0, 0, 0, 2.4, 0.2, 1.9);
  B.add(new THREE.SphereGeometry(1, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2), m.plank, lx + 3, A.waterLevel + 0.4, lz + 6, 0, 0, 0, 0.8, 0.5, 3.6);
}

// --- The kapok: a vast buttressed trunk, a spiral stair and a platform in the canopy ---------------------
function buildKapok(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [tx, tz] = A.kapok;
  const y = ground(tx, tz);
  const top = A.kapokTop;
  B.add(new THREE.CylinderGeometry(1.8, 2.6, top + 6, 12), m.bark, tx, y + (top + 6) / 2, tz);
  // Plank buttresses fanning out from the foot.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    B.add(BOX, m.bark, tx + Math.sin(a) * 3.4, y + 2.2, tz + Math.cos(a) * 3.4, 0, a, 0.0, 0.5, 4.4, 4.2);
  }
  // The crown: wide, flat-topped, layered.
  for (const [dy, s] of [[top + 6, 16], [top + 9, 12], [top + 3, 13]]) B.add(new THREE.SphereGeometry(1, 12, 8), k.mats.foliageDark, tx, y + dy, tz, 0, 0, 0, s, s * 0.3, s);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    B.add(new THREE.CylinderGeometry(0.3, 0.6, 12, 6), m.bark, tx + Math.sin(a) * 6, y + top + 3, tz + Math.cos(a) * 6, Math.cos(a) * 1.2, 0, -Math.sin(a) * 1.2);
  }
  // The spiral stair round the trunk, step by step, with a rope rail.
  for (let i = 0; i < 70; i++) {
    const t = i / 70, a = t * TAU * 3.2;
    const sy = y + 0.4 + t * (top - 0.4);
    const sx = tx + Math.sin(a) * 3.6, sz = tz + Math.cos(a) * 3.6;
    B.add(BOX, m.plank, sx, sy, sz, 0, a, 0, 1.2, 0.18, 1.8);
    k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 0.9, hz: 0.9, yaw: a, y0: sy - 0.3, y1: sy + 0.09 });
    if (i % 3 === 0) B.add(CYL, m.rope, tx + Math.sin(a) * 4.5, sy + 0.6, tz + Math.cos(a) * 4.5, 0, 0, 0, 0.05, 1.2, 0.05);
  }
  // The canopy platform, a ring of planks with a rail and hammocks.
  B.add(new THREE.CylinderGeometry(7, 7, 0.3, 16), m.plank, tx, y + top, tz);
  k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 7, y0: y + top - 0.3, y1: y + top + 0.15 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    B.add(CYL, m.rope, tx + Math.sin(a) * 6.8, y + top + 0.6, tz + Math.cos(a) * 6.8, 0, 0, 0, 0.06, 1.2, 0.06);
  }
  k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2.4, y0: y - 1, y1: y + top + 6 });
  // Lianas hanging from the crown.
  const r = rng(1702);
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, d = 8 + r() * 6, len = 10 + r() * 14;
    B.add(CYL, m.vine, tx + Math.sin(a) * d, y + top + 4 - len / 2, tz + Math.cos(a) * d, 0, 0, 0, 0.08, len, 0.08);
  }
  k.avoid.push([tx, tz, 14]);
}

// --- The tepui: sheer sandstone walls, a waterfall off the south face into a plunge pool ------------------
function buildTepui(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [tx, tz] = A.tepui;
  const top = A.tepuiTop;
  const r = rng(1703);
  // Fluted rock columns round the walls, so the cliff reads as stacked sandstone.
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + r() * 0.1;
    const d = A.tepuiR - 1 + r() * 3;
    const x = tx + Math.sin(a) * d, z = tz + Math.cos(a) * d, base = ground(x + Math.sin(a) * 8, z + Math.cos(a) * 8);
    const h = top - base - 2 - r() * 6;
    B.add(roughen(new THREE.CylinderGeometry(3.2, 4.6, h, 7), 0.1, 1710 + i, 0.03), m.sandstone, x, base + h / 2, z, 0, r() * TAU, 0);
  }
  // The waterfall: a long ribbon down the south face, spray at the foot, a plunge pool.
  const fx = tx, fz = tz - A.tepuiR - 1.5, foot = ground(fx, fz - 10);
  B.add(new THREE.PlaneGeometry(4, top - foot), m.foam, fx, (top + foot) / 2, fz, 0, 0, 0);
  for (let i = 0; i < 6; i++) B.add(new THREE.SphereGeometry(2.4, 8, 6), m.foam, fx + (r() - 0.5) * 6, foot + 0.6, fz - 4 - r() * 4, 0, 0, 0, 1.4, 0.5, 1.4);
  B.add(new THREE.CylinderGeometry(9, 9, 0.1, 20), k.mats.water, fx, foot + 0.15, fz - 8);
  // On the top: the crystal-strewn rock gardens and a cairn.
  for (let i = 0; i < 18; i++) {
    const a = r() * TAU, d = r() * (A.tepuiR - 14);
    const x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
    B.add(new THREE.DodecahedronGeometry(1 + r() * 2.4, 0), m.sandstone, x, top + 0.6, z, r(), r(), r(), 1, 0.7 + r(), 1);
  }
  block(k, m.sandstone, tx, top, tz, 2.4, 2.2, 2.4, 0.3);
  k.avoid.push([tx, tz, A.tepuiR + 6]);
}

// --- The Marajoara mound: painted burial urns on a low hill ---------------------------------------------
function buildMound(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [mx, mz] = A.mound;
  const r = rng(1704);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r() * 0.3, d = 3 + r() * 8;
    const x = mx + Math.cos(a) * d, z = mz + Math.sin(a) * d, y = ground(x, z);
    const s = 0.7 + r() * 0.5;
    B.add(new THREE.SphereGeometry(1, 12, 10), m.clay, x, y + s * 0.9, z, 0, 0, 0, s, s * 1.2, s);
    B.add(new THREE.CylinderGeometry(s * 0.5, s * 0.6, s * 0.5, 12), m.clay, x, y + s * 2.1, z);
    B.add(new THREE.TorusGeometry(s * 1.0, 0.06, 4, 18), m.paint, x, y + s * 0.9, z, Math.PI / 2, 0, 0);
    B.add(new THREE.TorusGeometry(s * 0.75, 0.05, 4, 16), m.paint, x, y + s * 1.6, z, Math.PI / 2, 0, 0);
    k.colliders.add({ kind: 'cyl', x, z, r: s, y0: y - 1, y1: y + s * 2.4 });
  }
}

// --- Boiúna's beach: a pale sandbar with driftwood and the serpent's great track ------------------------
function buildBeach(k: ZoneKit, m: AMats): void {
  const B = k.batch;
  const [fx, fz] = A.field;
  const y = ground(fx, fz);
  B.add(new THREE.CylinderGeometry(30, 32, 0.2, 40), m.sand, fx, y + 0.02, fz);
  const r = rng(1705);
  for (let i = 0; i < 10; i++) {
    const a = r() * TAU, d = 20 + r() * 8;
    const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
    B.add(CYL, m.bark, x, y + 0.4, z, 0, r() * TAU, Math.PI / 2, 0.4 + r() * 0.3, 5 + r() * 5, 0.4 + r() * 0.3);
  }
  // The serpent's track: a sinuous trench of darker sand across the beach.
  for (let i = 0; i < 30; i++) {
    const t = i / 30;
    B.add(new THREE.CylinderGeometry(1.4, 1.4, 0.05, 10), m.barkDark, fx - 26 + t * 52, y + 0.12, fz + Math.sin(t * TAU * 1.5) * 9);
  }
}

function buildHorizon(k: ZoneKit): void {
  // Endless forest on every side, with more tepuis rising out of it to the north.
  const ranges: [number, number, number, number, number][] = [[0, -640, 30, 700, 171], [-620, 120, 28, 640, 172], [620, 60, 32, 640, 173]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(seed % 2 ? 0x2a4a2a : 0x3a5a32, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
  const r = rng(1706);
  for (let i = 0; i < 7; i++) {
    const a = -0.9 + r() * 1.8, d = 600 + r() * 120;
    const x = Math.sin(a) * d * HORIZON_SCALE, z = Math.cos(a) * d * HORIZON_SCALE;
    const w = 50 + r() * 50, h = 60 + r() * 50;
    k.farBatch.add(new THREE.CylinderGeometry(w, w * 1.08, h, 10), k.mats.far(0x6a5a52, 0.55), x, terrainHeight(x, z) + h / 2 - 6, z);
  }
}
