import * as THREE from 'three';
import { terrainHeight, RHINE, rhineRiverX, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const R = RHINE;

interface RMats {
  white: THREE.MeshToonMaterial; slate: THREE.MeshToonMaterial; slateRoof: THREE.MeshToonMaterial; redRoof: THREE.MeshToonMaterial;
  stone: THREE.MeshToonMaterial; timber: THREE.MeshToonMaterial; vine: THREE.MeshToonMaterial; post: THREE.MeshToonMaterial;
  ginger: THREE.MeshToonMaterial; icing: THREE.MeshToonMaterial; candyR: THREE.MeshToonMaterial; candyG: THREE.MeshToonMaterial;
  candyY: THREE.MeshToonMaterial; iron: THREE.MeshToonMaterial; clock: THREE.MeshToonMaterial; bronze: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): RMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    white: t(0xf0ece2, 0.15), slate: t(0x4a5058, 0.3), slateRoof: t(0x3a4048, 0.15), redRoof: t(0xa8452e, 0.15),
    stone: t(0x8a8478, 0.3), timber: t(0x3a2a1e, 0.06), vine: t(0x4a7a2e, 0.15), post: t(0x6a5a44, 0.1),
    ginger: t(0x9a5a2a, 0.12), icing: t(0xfaf6f0, 0.05), candyR: t(0xd8283a, 0.05), candyG: t(0x3aa84a, 0.05),
    candyY: t(0xf2c22e, 0.05), iron: t(0x2a2a2e, 0.05), clock: t(0xf4ecd8, 0.08), bronze: t(0x6a5a3a, 0.1),
    gold: t(0xe8b830, 0.04),
  };
}

/**
 * The Rhineland (Act XVI): the white toll castle of the Pfalz on its island in
 * mid-river, the Lorelei's slate cliff with a stair to the top and her statue,
 * vineyards in rows up the terraced east bank, the castle on the Black Forest's
 * highest hill, the witch's gingerbread house in its clearing, Triberg's giant
 * cuckoo clock, the Lorelei's meadow by the river bend, and hills on the horizon.
 */
export function buildRhine(k: ZoneKit): void {
  const m = mats(k);
  buildPfalz(k, m);
  buildLorelei(k, m);
  buildVines(k, m);
  buildCastle(k, m);
  buildWitch(k, m);
  buildCuckoo(k, m);
  buildMeadow(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

/** A round tower with a conical roof and a collider. */
function tower(k: ZoneKit, wall: THREE.Material, roof: THREE.Material, x: number, y: number, z: number, r: number, h: number, roofH: number): void {
  k.batch.add(new THREE.CylinderGeometry(r, r * 1.05, h, 14), wall, x, y + h / 2, z);
  k.batch.add(new THREE.ConeGeometry(r * 1.25, roofH, 14), roof, x, y + h + roofH / 2, z);
  k.colliders.add({ kind: 'cyl', x, z, r, y0: y - 2, y1: y + h });
}

// --- The Pfalz: a white toll castle shaped like a ship, moored in mid-river -----------------------------
function buildPfalz(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [px, pz] = R.pfalz;
  const y = R.pfalzH;
  // The curtain wall, long and narrow along the current, pointed upstream like a prow.
  const pts: [number, number][] = [[0, -9], [3.6, -4], [3.6, 6], [0, 8], [-3.6, 6], [-3.6, -4]];
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    block(k, m.white, px + (ax + bx) / 2, y, pz + (az + bz) / 2, 0.8, 6, len + 0.6, yaw);
    B.add(BOX, m.redRoof, px + (ax + bx) / 2, y + 6.3, pz + (az + bz) / 2, 0, yaw, 0, 1.4, 0.6, len + 0.8);
  }
  // The pentagonal keep with its baroque slate cap and lantern.
  B.add(new THREE.CylinderGeometry(2.6, 2.6, 15, 5), m.white, px, y + 7.5, pz - 1);
  B.add(new THREE.CylinderGeometry(1.4, 2.9, 3, 5), m.slateRoof, px, y + 16.5, pz - 1);
  B.add(new THREE.SphereGeometry(1.2, 10, 8), m.slateRoof, px, y + 18.6, pz - 1);
  B.add(new THREE.ConeGeometry(0.5, 2.6, 8), m.slateRoof, px, y + 20.6, pz - 1);
  k.colliders.add({ kind: 'cyl', x: px, z: pz - 1, r: 2.6, y0: y - 2, y1: y + 15 });
  // Little corner turrets with pointed caps.
  for (const [tx, tz] of [[3.6, -4], [-3.6, -4], [3.6, 6], [-3.6, 6]]) tower(k, m.white, m.slateRoof, px + tx, y, pz + tz, 0.9, 7.5, 2.4);
  // A landing stage on the east side, and the toll chain's posts.
  for (let d = 0; d < 8; d += 2) B.add(BOX, m.post, px + 5 + d, R.waterLevel + 0.6, pz + 2, 0, 0, 0, 1.9, 0.2, 2.4);
  k.avoid.push([px, pz, R.pfalzR + 2]);
}

// --- The Lorelei: a slate cliff over the river, a stair up its back, and her statue on top ---------------
function buildLorelei(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [lx, lz] = R.lorelei;
  const top = R.loreleiTop;
  const r = rng(1801);
  // Slate columns round the face, so the rock reads as layered schist.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU + r() * 0.1;
    const d = R.loreleiR - 3 + r() * 3;
    const x = lx + Math.sin(a) * d, z = lz + Math.cos(a) * d, base = Math.min(ground(x + Math.sin(a) * 8, z + Math.cos(a) * 8), top - 6);
    const h = top - base - 1 - r() * 4;
    if (h < 3) continue;
    B.add(roughen(new THREE.CylinderGeometry(3, 4.2, h, 6), 0.12, 1810 + i, 0.03), m.slate, x, base + h / 2, z, 0, r() * TAU, 0);
  }
  // The stair up the landward side: steps on a ramp from the meadow to the clifftop, with a rail.
  const sx0 = lx + 44, sz0 = lz - 22, sx1 = lx + 12, sz1 = lz - 6;
  const y0 = ground(sx0, sz0), steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = sx0 + (sx1 - sx0) * t, z = sz0 + (sz1 - sz0) * t;
    const y = Math.max(ground(x, z), y0 + (top - y0) * t);
    const yaw = Math.atan2(sx1 - sx0, sz1 - sz0);
    B.add(BOX, m.stone, x, y, z, 0, yaw, 0, 2.2, 0.3, 0.9);
    k.colliders.add({ kind: 'box', x, z, hx: 1.1, hz: 0.6, yaw, y0: y - 0.6, y1: y + 0.15 });
    if (i % 4 === 0) B.add(CYL, m.post, x + Math.cos(yaw) * 1.2, y + 0.6, z - Math.sin(yaw) * 1.2, 0, 0, 0, 0.08, 1.2, 0.08);
  }
  // The Lorelei herself on the clifftop, seated, with golden hair, looking out over the river.
  const fx = lx - 12, fz = lz;
  block(k, m.slate, fx, top, fz, 2.6, 1.0, 2.6);
  B.add(new THREE.CylinderGeometry(0.55, 0.9, 1.6, 10), m.bronze, fx, top + 1.8, fz);
  B.add(new THREE.SphereGeometry(0.42, 12, 10), m.bronze, fx, top + 2.95, fz);
  B.add(new THREE.ConeGeometry(0.55, 1.8, 10), m.gold, fx + 0.2, top + 2.3, fz, 0, 0, -0.15);
  // A flagpole and a bench at the lookout.
  B.add(CYL, m.post, lx + 4, top + 4, lz + 6, 0, 0, 0, 0.12, 8, 0.12);
  B.add(BOX, m.candyR, lx + 4.7, top + 7.4, lz + 6, 0, 0, 0, 1.2, 0.8, 0.04);
  block(k, m.post, lx - 4, top, lz + 4, 2.4, 0.5, 0.6);
  k.avoid.push([lx, lz, R.loreleiR + 4]);
}

// --- The vineyards: rows of vines on posts, following the terraces round the hill ------------------------
function buildVines(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [vx, vz] = R.vines;
  // Only on the river-facing (west and south) half of the hill.
  for (let ring = 18; ring < R.vinesR - 4; ring += 3.2) {
    const n = Math.floor((ring * Math.PI) / 2.4);
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 0.6 + (i / n) * Math.PI * 1.1;
      const x = vx + Math.cos(a) * ring, z = vz + Math.sin(a) * ring;
      if (Math.abs(x - rhineRiverX(z)) < R.riverW + 6) continue;
      const y = ground(x, z);
      B.add(BOX, m.vine, x, y + 0.7, z, 0, -a, 0, 0.6, 1.2, 2.0);
      if (i % 2 === 0) B.add(CYL, m.post, x, y + 0.8, z, 0, 0, 0, 0.08, 1.6, 0.08);
    }
  }
  // A little wine press house at the top of the rows.
  const hx = vx + 6, hz = vz + 4, hy = ground(hx, hz);
  block(k, m.white, hx, hy, hz, 5, 3, 4);
  for (const dx of [-2.5, 2.5]) B.add(BOX, m.timber, hx + dx, hy + 1.5, hz + 2.02, 0, 0, 0, 0.2, 3, 0.05);
  B.add(new THREE.ConeGeometry(4.2, 2.6, 4), m.redRoof, hx, hy + 4.3, hz, 0, Math.PI / 4, 0, 1, 1, 0.8);
  k.avoid.push([vx, vz, R.vinesR - 6]);
}

// --- The castle on the Black Forest's highest hill: grey stone, round towers with slate cones ------------
function buildCastle(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [cx, cz] = R.castle;
  const y = R.castleTop;
  // The curtain wall round the hilltop, with a gate on the south.
  const n = 14, rad = 12;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
    if (i === Math.round(n * 0.5)) continue;
    const ax = cx + Math.sin(a0) * rad, az = cz + Math.cos(a0) * rad, bx = cx + Math.sin(a1) * rad, bz = cz + Math.cos(a1) * rad;
    const yaw = Math.atan2(bx - ax, bz - az);
    block(k, m.stone, (ax + bx) / 2, y, (az + bz) / 2, 1.2, 5, Math.hypot(bx - ax, bz - az) + 0.4, yaw);
    for (const s of [-0.3, 0.3]) B.add(BOX, m.stone, (ax + bx) / 2 + (bx - ax) * s, y + 5.5, (az + bz) / 2 + (bz - az) * s, 0, yaw, 0, 1.2, 1, 0.9);
  }
  // Four round towers on the wall, and the tall keep in the middle with a lookout.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    tower(k, m.stone, m.slateRoof, cx + Math.sin(a) * rad, y, cz + Math.cos(a) * rad, 2.0, 10, 5);
  }
  block(k, m.stone, cx, y, cz + 2, 9, 9, 7);
  B.add(new THREE.ConeGeometry(6.4, 4, 4), m.slateRoof, cx, y + 11, cz + 2, 0, Math.PI / 4, 0, 1, 1, 0.8);
  tower(k, m.stone, m.slateRoof, cx - 3, y, cz - 3, 2.6, 18, 7);
  for (let i = 0; i < 6; i++) B.add(BOX, m.iron, cx - 3 + Math.sin((i / 6) * TAU) * 2.62, y + 14, cz - 3 + Math.cos((i / 6) * TAU) * 2.62, 0, (i / 6) * TAU, 0, 0.6, 1.4, 0.1);
  B.add(CYL, m.post, cx - 3, y + 27.5, cz - 3, 0, 0, 0, 0.1, 3, 0.1);
  B.add(BOX, m.candyY, cx - 2.3, y + 28.4, cz - 3, 0, 0, 0, 1.4, 0.9, 0.04);
  k.avoid.push([cx, cz, 16]);
}

// --- The witch's gingerbread house: gingerbread walls, icing trim, sweets on the roof, the oven and the cage ---
function buildWitch(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [wx, wz] = R.witch;
  const y = ground(wx, wz);
  block(k, m.ginger, wx, y, wz, 7, 3.4, 5.6);
  // A steep roof of gingerbread slabs with icing along the eaves and sweets stuck on.
  B.add(new THREE.ConeGeometry(5.6, 3.8, 4), m.ginger, wx, y + 5.3, wz, 0, Math.PI / 4, 0, 1.05, 1, 0.82);
  for (const s of [-1, 1]) B.add(BOX, m.icing, wx, y + 3.45, wz + s * 2.85, 0, 0, 0, 7.4, 0.25, 0.25);
  for (const s of [-1, 1]) B.add(BOX, m.icing, wx + s * 3.55, y + 3.45, wz, 0, 0, 0, 0.25, 0.25, 5.9);
  const r = rng(1802);
  const sweets = [m.candyR, m.candyG, m.candyY, m.icing];
  for (let i = 0; i < 26; i++) {
    const t = r(), side = r() < 0.5 ? -1 : 1;
    B.add(new THREE.SphereGeometry(0.25 + r() * 0.15, 8, 6), sweets[i % 4], wx - 3 + t * 6, y + 3.9 + r() * 2.2, wz + side * (2.2 - r() * 1.4));
  }
  // A door, two windows of sugar glass, and icing round them.
  B.add(BOX, m.candyR, wx, y + 1.1, wz - 2.82, 0, 0, 0, 1.1, 2.2, 0.06);
  for (const dx of [-2.2, 2.2]) {
    B.add(BOX, m.candyY, wx + dx, y + 1.9, wz - 2.82, 0, 0, 0, 1.0, 1.0, 0.06);
    B.add(BOX, m.icing, wx + dx, y + 1.9, wz - 2.86, 0, 0, 0, 1.2, 0.12, 0.04);
  }
  // A fence of candy canes and lollipops round the garden.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const x = wx + Math.sin(a) * 9, z = wz + Math.cos(a) * 9;
    if (Math.abs(a - Math.PI) < 0.3) continue;
    B.add(CYL, i % 2 ? m.icing : m.candyR, x, y + 0.7, z, 0, 0, 0, 0.12, 1.4, 0.12);
    if (i % 3 === 0) B.add(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 14), sweets[i % 3], x, y + 1.6, z, Math.PI / 2, a, 0);
  }
  // The brick oven behind the house, and an iron cage.
  block(k, m.stone, wx + 6, y, wz + 4, 2.6, 2, 2.6);
  B.add(new THREE.SphereGeometry(1.3, 10, 8, 0, TAU, 0, Math.PI / 2), m.stone, wx + 6, y + 2, wz + 4);
  B.add(BOX, m.iron, wx + 6, y + 1, wz + 2.68, 0, 0, 0, 0.9, 0.9, 0.05);
  for (let i = 0; i < 8; i++) B.add(CYL, m.iron, wx - 6 + Math.sin((i / 8) * TAU) * 0.9, y + 1.1, wz + 4 + Math.cos((i / 8) * TAU) * 0.9, 0, 0, 0, 0.05, 2.2, 0.05);
  B.add(new THREE.CylinderGeometry(1.0, 1.0, 0.12, 12), m.iron, wx - 6, y + 2.2, wz + 4);
  k.colliders.add({ kind: 'cyl', x: wx - 6, z: wz + 4, r: 1, y0: y - 1, y1: y + 2.2 });
  k.avoid.push([wx, wz, 12]);
}

// --- Triberg's giant cuckoo clock: a house-sized clock with a carved roof, a face, a pendulum and its bird ---
function buildCuckoo(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const x = 90, z = 230, y = ground(x, z);
  block(k, m.timber, x, y, z, 6, 6.5, 4);
  B.add(new THREE.ConeGeometry(5.2, 3.4, 4), m.timber, x, y + 8.2, z, 0, Math.PI / 4, 0, 1.15, 1, 0.8);
  // Carved leaves along the roof edges.
  for (let i = 0; i < 9; i++) B.add(new THREE.SphereGeometry(0.4, 6, 5), m.vine, x - 3.6 + i * 0.9, y + 6.6, z - 2.1, 0, 0, 0, 1, 0.5, 0.4);
  // The clock face, its hands and the little door with the bird.
  B.add(new THREE.CylinderGeometry(1.8, 1.8, 0.15, 24), m.clock, x, y + 3.6, z - 2.08, Math.PI / 2, 0, 0);
  B.add(BOX, m.iron, x, y + 4.2, z - 2.2, 0, 0, 0, 0.12, 1.3, 0.04);
  B.add(BOX, m.iron, x + 0.4, y + 3.6, z - 2.2, 0, 0, 0.9, 0.12, 0.9, 0.04);
  B.add(BOX, m.timber, x, y + 6.0, z - 2.15, 0, 0, 0, 1.0, 0.9, 0.1);
  B.add(new THREE.SphereGeometry(0.32, 8, 6), m.bronze, x, y + 6.0, z - 2.5);
  B.add(new THREE.ConeGeometry(0.12, 0.4, 6), m.candyY, x, y + 6.0, z - 2.85, Math.PI / 2, 0, 0);
  // The pendulum and two pine-cone weights hanging below.
  B.add(BOX, m.bronze, x, y + 0.9, z - 2.3, 0, 0, 0, 0.1, 1.8, 0.04);
  B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 16), m.gold, x, y + 0.2, z - 2.35, Math.PI / 2, 0, 0);
  for (const dx of [-1.4, 1.4]) B.add(new THREE.ConeGeometry(0.3, 0.9, 8), m.bronze, x + dx, y + 0.7, z - 2.3, Math.PI, 0, 0);
  k.avoid.push([x, z, 6]);
}

// --- The Lorelei's meadow by the river bend: the arena, with willows and the glint of the Rhinegold ----------
function buildMeadow(k: ZoneKit, m: RMats): void {
  const B = k.batch;
  const [fx, fz] = R.field;
  const y = ground(fx, fz);
  const r = rng(1803);
  // Pollard willows round the edge.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + r() * 0.2, d = 30 + r() * 4;
    const x = fx + Math.sin(a) * d, z = fz + Math.cos(a) * d, gy = ground(x, z);
    B.add(new THREE.CylinderGeometry(0.6, 0.8, 3, 8), m.post, x, gy + 1.5, z);
    B.add(new THREE.SphereGeometry(2.4, 10, 8), m.vine, x, gy + 4, z, 0, 0, 0, 1, 0.9, 1);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.7, y0: gy - 1, y1: gy + 3 });
  }
  // The Rhinegold: a heap of gold at the meadow's heart where the Lorelei waits.
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, d = r() * 2.4;
    B.add(new THREE.DodecahedronGeometry(0.3 + r() * 0.3, 0), m.gold, fx + Math.cos(a) * d, y + 0.25 + r() * 0.5, fz + Math.sin(a) * d, r(), r(), r());
  }
}

function buildHorizon(k: ZoneKit): void {
  // Wooded hills on every side, darkest to the east where the Black Forest runs on, and a far line of Alps in the south.
  const ranges: [number, number, number, number, number, number][] = [
    [0, 640, 40, 700, 181, 0x2a3a2a], [640, 80, 46, 640, 182, 0x1e2e22], [-640, 60, 30, 640, 183, 0x4a5a3a], [120, -680, 90, 760, 184, 0x9aa4ae],
  ];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.35, h, seed, 8), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 4, z, 0, yaw, 0);
  }
}
