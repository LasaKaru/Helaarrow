import * as THREE from 'three';
import { terrainHeight, YAMATO, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif } from './shapes';
import { eaveRoof, pagoda, ridge, stoneLantern, torii } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface YMats {
  lacquer: THREE.MeshToonMaterial; black: THREE.MeshToonMaterial; plaster: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial;
  tileDark: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial; stone: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  bronze: THREE.MeshToonMaterial; clay: THREE.MeshToonMaterial; cloth: THREE.MeshToonMaterial; indigo: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): YMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    lacquer: t(0xc8321e, 0.06), black: t(0x1e1a18, 0.05), plaster: t(0xf2ede0, 0.12), tile: t(0x3a3f48, 0.15), tileDark: t(0x2a2e34, 0.12),
    wood: t(0x4a3020, 0.08), stone: t(0x9a968e, 0.3), gold: k.mats.gold, bronze: k.mats.bronze, clay: t(0xb86a3a, 0.15),
    cloth: t(0xf4f0e6, 0.1), indigo: t(0x1e2a5a, 0.08),
  };
}

/**
 * Yamato Province (README §12.7): the Golden Pavilion on its island, the
 * Floating Torii in the lake, White Heron Castle on its hill, the Mountain
 * of a Thousand Torii, a five-storey pagoda in its cloister, the Great
 * Buddha Hall, a keyhole kofun ringed with haniwa, the Field of Swords and
 * the sacred mountain on the horizon.
 */
export function buildYamato(k: ZoneKit): void {
  const m = mats(k);
  buildPavilion(k, m);
  buildFloatingTorii(k, m);
  buildCastle(k, m);
  buildInari(k, m);
  buildPagodaTemple(k, m);
  buildBuddhaHall(k, m);
  buildKofun(k, m);
  buildField(k, m);
  buildRoadside(k, m);
  buildHorizon(k);
}

// --- Golden Pavilion ---------------------------------------------------------------------------
function buildPavilion(k: ZoneKit, m: YMats): void {
  const [x, z] = YAMATO.pavilion;
  const g = -1;
  const B = k.batch;
  // First floor: a palace hall of natural wood and white panels on a stone edge.
  B.add(BOX, m.stone, x, g + 0.3, z, 0, 0, 0, 12, 0.6, 10);
  B.add(BOX, m.cloth, x, g + 2.1, z, 0, 0, 0, 10, 3, 8);
  for (let i = -2; i <= 2; i++) for (const sz of [-1, 1]) B.add(BOX, m.wood, x + i * 2.4, g + 2.1, z + sz * 4.05, 0, 0, 0, 0.25, 3, 0.15);
  B.add(eaveRoof(10, 8, 1.2, 1.2, 0.25), m.tile, x, g + 3.6, z);
  // Second and third floors: covered in gold leaf.
  B.add(BOX, m.gold, x, g + 5.6, z, 0, 0, 0, 9.4, 2.8, 7.4);
  B.add(BOX, m.black, x, g + 4.3, z, 0, 0, 0, 10.4, 0.25, 8.4);
  B.add(eaveRoof(9.4, 7.4, 1.1, 1.2, 0.25), m.tile, x, g + 7, z);
  B.add(BOX, m.gold, x, g + 8.6, z, 0, 0, 0, 5.6, 2.4, 5.6);
  B.add(eaveRoof(5.6, 5.6, 2.6, 1.4, 0.35), m.tile, x, g + 9.8, z);
  // The golden phoenix on the peak.
  B.add(BOX, m.gold, x, g + 12.8, z, 0, 0, 0, 0.3, 0.9, 0.3);
  B.add(new THREE.ConeGeometry(0.5, 1.2, 4), m.gold, x, g + 13.6, z, 0, 0, Math.PI / 2, 1, 1, 0.3);
  k.colliders.add({ kind: 'box', x, z, hx: 5, hz: 4, yaw: 0, y0: g - 2, y1: g + 9.8 });
  // A pine leaning over the water and stones on the island.
  B.add(CYL, m.wood, x + 6.5, g + 1.6, z - 4, 0, 0, 0.5, 0.35, 3.6, 0.35);
  B.add(new THREE.SphereGeometry(1.6, 8, 6), k.mats.foliageDark, x + 7.8, g + 3.6, z - 4, 0, 0, 0, 1.4, 0.45, 1.1);
  for (const [dx, dz, r] of [[-6, 3, 0.9], [-5, -4, 0.7], [5, 4, 1.1]] as const) B.add(new THREE.DodecahedronGeometry(r, 0), k.mats.rock, x + dx, g + r * 0.4, z + dz);
  k.avoid.push([x, z, 12]);
}

// --- Floating Torii -----------------------------------------------------------------------------
function buildFloatingTorii(k: ZoneKit, m: YMats): void {
  const [x, z] = YAMATO.torii;
  const g = terrainHeight(x, z) - 0.5;
  const h = YAMATO.lakeLevel - g + 11;
  // The great gate: thick posts with braced feet (ryōbu style) standing in the lake.
  torii(k.batch, m.lacquer, m.black, x, g, z, 0, 10, h);
  for (const side of [-1, 1]) for (const sz of [-1, 1]) {
    k.batch.add(new THREE.CylinderGeometry(0.22, 0.26, h * 0.62, 8), m.lacquer, x + side * 5, g + h * 0.31, z + sz * 1.8);
    k.batch.add(BOX, m.lacquer, x + side * 5, g + h * 0.55, z + sz * 0.9, 0, 0, 0, 0.18, 0.18, 1.8);
  }
  for (const side of [-1, 1]) k.colliders.add({ kind: 'cyl', x: x + side * 5, z, r: 0.5, y0: g - 2, y1: g + h });
  k.avoid.push([x, z, 8]);
}

// --- White Heron Castle -------------------------------------------------------------------------
function buildCastle(k: ZoneKit, m: YMats): void {
  const [cx, cz] = YAMATO.castle;
  const g = YAMATO.castleTop;
  const B = k.batch;
  // Ishigaki: the sloping stone base, a square frustum.
  const base = new THREE.CylinderGeometry(11 * Math.SQRT2, 14 * Math.SQRT2, 7, 4, 1);
  base.rotateY(Math.PI / 4);
  B.add(base, m.stone, cx, g + 3.5, cz);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 12.5, hz: 12.5, yaw: 0, y0: g - 2, y1: g + 7 });
  // The keep: five storeys of white plaster, each with an upswept tile roof and dormer gables.
  let y = g + 7;
  const tiers: [number, number][] = [[20, 4.4], [17, 3.8], [14, 3.6], [11, 3.4], [8, 3.4]];
  tiers.forEach(([s, h], i) => {
    B.add(BOX, m.plaster, cx, y + h / 2, cz, 0, 0, 0, s, h, s * 0.85);
    for (let w = -2; w <= 2; w++) for (const sz of [-1, 1]) B.add(BOX, m.black, cx + w * s * 0.18, y + h * 0.55, cz + sz * (s * 0.425 + 0.03), 0, 0, 0, 0.9, 0.9, 0.06);
    k.colliders.add({ kind: 'box', x: cx, z: cz, hx: s / 2, hz: s * 0.425, yaw: 0, y0: y, y1: y + h });
    y += h;
    B.add(eaveRoof(s, s * 0.85, 1.6, 1.6, 0.4), m.tile, cx, y - 0.2, cz);
    // Chidori gables: little triangular dormers breaking each roof.
    if (i < 4) for (const sz of [-1, 1]) {
      const gab = new THREE.CylinderGeometry(0, 2.2, 1.8, 3, 1);
      gab.rotateZ(Math.PI / 2);
      gab.rotateY(Math.PI / 2);
      B.add(gab, m.plaster, cx, y + 0.5, cz + sz * s * 0.36, 0, sz > 0 ? 0 : Math.PI, 0, 1, 1, 1.4);
    }
    y += 0.6;
  });
  ridge(B, m.tileDark, cx, y + 1.5, cz, 0, 4, 0.5);
  // Golden shachihoko on the ridge ends: tiger-headed carp that guard against fire.
  for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.45, 1.6, 6), m.gold, cx + s * 2.2, y + 2.6, cz, 0, 0, s * 0.4);
  // The castle walls round the hilltop: white plaster with tile coping, a gate to the south-west.
  const R = 26;
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * TAU, a1 = ((i + 1) / 24) * TAU, am = (a0 + a1) / 2;
    if (Math.abs(am - Math.PI * 1.25) < 0.2) continue;
    const len = R * (a1 - a0) + 0.3;
    const wx = cx + Math.sin(am) * R, wz = cz + Math.cos(am) * R;
    const wy = terrainHeight(wx, wz);
    B.add(BOX, m.stone, wx, wy + 0.6, wz, 0, am, 0, len, 1.6, 1.2);
    B.add(BOX, m.plaster, wx, wy + 2.2, wz, 0, am, 0, len, 1.8, 0.6);
    B.add(eaveRoof(len, 0.6, 0.5, 0.4, 0.05, 2), m.tile, wx, wy + 3.1, wz, 0, am, 0);
    k.colliders.add({ kind: 'box', x: wx, z: wz, hx: len / 2, hz: 0.6, yaw: am, y0: wy - 2, y1: wy + 3.1 });
  }
  const ga = Math.PI * 1.25, gx = cx + Math.sin(ga) * R, gz = cz + Math.cos(ga) * R, gy = terrainHeight(gx, gz);
  for (const s of [-1, 1]) {
    const px = gx + Math.cos(ga) * s * 3, pz = gz - Math.sin(ga) * s * 3;
    B.add(BOX, m.stone, px, gy + 2, pz, 0, ga, 0, 1.6, 4, 2);
    k.colliders.add({ kind: 'box', x: px, z: pz, hx: 0.8, hz: 1, yaw: ga, y0: gy - 2, y1: gy + 4 });
  }
  B.add(BOX, m.wood, gx, gy + 4.4, gz, 0, ga, 0, 7.6, 0.8, 2.4);
  B.add(eaveRoof(7.6, 2.4, 1.4, 1, 0.35), m.tile, gx, gy + 4.8, gz, 0, ga, 0);
  k.avoid.push([cx, cz, 34]);
}

// --- Mountain of a Thousand Torii ------------------------------------------------------------------
function buildInari(k: ZoneKit, m: YMats): void {
  const [ix, iz] = YAMATO.inari;
  // A path spiralling up the hill under a tunnel of gates.
  const turns = 1.15, r0 = 66, r1 = 8;
  const at = (t: number): [number, number] => {
    const a = -Math.PI * 0.2 + t * turns * TAU;
    const r = r0 + (r1 - r0) * t;
    return [ix + Math.sin(a) * r, iz + Math.cos(a) * r];
  };
  let last: [number, number] = at(0);
  let dist = 0;
  for (let t = 0.004; t <= 1; t += 0.004) {
    const p = at(t);
    dist += Math.hypot(p[0] - last[0], p[1] - last[1]);
    if (dist >= 1.8) {
      dist = 0;
      // Posts either side of the path: the gate's span runs across the direction of travel.
      const yaw = Math.atan2(p[0] - last[0], p[1] - last[1]);
      const y = terrainHeight(p[0], p[1]) - 0.1;
      torii(k.batch, m.lacquer, m.black, p[0], y, p[1], yaw, 2.6, 3.4);
      for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: p[0] + Math.cos(yaw) * s * 1.3, z: p[1] - Math.sin(yaw) * s * 1.3, r: 0.25, y0: y - 1, y1: y + 3.4 });
    }
    last = p;
  }
  // The fox shrine at the summit: a little hall, two stone foxes and a stack of tiny torii offerings.
  const sx = ix, sz = iz, sy = terrainHeight(sx, sz);
  k.batch.add(BOX, m.wood, sx, sy + 1.6, sz + 2, 0, 0, 0, 4.4, 3.2, 3.6);
  k.batch.add(eaveRoof(4.4, 3.6, 1.6, 1.1, 0.4), m.tile, sx, sy + 3.2, sz + 2);
  k.batch.add(BOX, m.lacquer, sx, sy + 1.6, sz + 3.85, 0, 0, 0, 4.6, 0.3, 0.1);
  k.colliders.add({ kind: 'box', x: sx, z: sz + 2, hx: 2.2, hz: 1.8, yaw: 0, y0: sy - 2, y1: sy + 3.2 });
  for (const s of [-1, 1]) {
    const fx = sx + s * 2.6, fz = sz - 1.2;
    k.batch.add(BOX, m.stone, fx, sy + 0.5, fz, 0, 0, 0, 0.8, 1, 0.8);
    k.batch.add(new THREE.ConeGeometry(0.35, 1.2, 6), m.stone, fx, sy + 1.6, fz);
    k.batch.add(new THREE.ConeGeometry(0.12, 0.4, 4), m.stone, fx + 0.15, sy + 2.3, fz);
    k.batch.add(new THREE.ConeGeometry(0.12, 0.4, 4), m.stone, fx - 0.15, sy + 2.3, fz);
    k.batch.add(BOX, m.lacquer, fx, sy + 1.4, fz + 0.3, 0, 0, 0, 0.5, 0.15, 0.1);
  }
  const r = rng(77);
  for (let i = 0; i < 14; i++) torii(k.batch, m.lacquer, m.black, sx + randRange(r, -3, 3), sy, sz + randRange(r, -4.5, -2.5), randRange(r, -0.3, 0.3), 0.4, 0.6);
  k.avoid.push([ix, iz, 72]);
}

// --- Pagoda in its cloister -------------------------------------------------------------------------
function buildPagodaTemple(k: ZoneKit, m: YMats): void {
  const [px, pz] = YAMATO.pagoda;
  const g = 3;
  const B = k.batch;
  const p = pagoda(B, { body: m.plaster, roof: m.tile, trim: m.lacquer, finial: m.bronze }, px - 9, g, pz, 5, 7, 0, 0.45, 3.8);
  for (const st of p.storeys) k.colliders.add({ kind: 'box', x: px - 9, z: pz, hx: st.half, hz: st.half, yaw: 0, y0: st.y0 - 0.2, y1: st.y1 });
  // The golden hall beside it.
  B.add(BOX, m.stone, px + 9, g + 0.5, pz + 2, 0, 0, 0, 13, 1, 10);
  B.add(BOX, m.plaster, px + 9, g + 3.2, pz + 2, 0, 0, 0, 10, 4.4, 7);
  for (let i = -2; i <= 2; i++) B.add(BOX, m.lacquer, px + 9 + i * 2.4, g + 3.2, pz + 5.6, 0, 0, 0, 0.35, 4.4, 0.35);
  B.add(eaveRoof(10, 7, 2.6, 2, 0.45), m.tile, px + 9, g + 5.4, pz + 2);
  B.add(BOX, m.tile, px + 9, g + 6.2, pz + 2, 0, 0, 0, 11, 1.2, 8);
  B.add(eaveRoof(8, 5.5, 2.2, 1.6, 0.45), m.tile, px + 9, g + 6.8, pz + 2);
  ridge(B, m.tileDark, px + 9, g + 9, pz + 2, 0, 3, 0.6);
  k.colliders.add({ kind: 'box', x: px + 9, z: pz + 2, hx: 5, hz: 3.5, yaw: 0, y0: g - 2, y1: g + 6 });
  // The cloister (kairō): roofed corridors round a gravel court, a gate in the south side.
  const H = 22;
  for (const [sx, sz, yaw] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]] as const) {
    for (let i = -5; i <= 5; i++) {
      const lx = sx * H + (sz !== 0 ? i * 4 : 0), lz = sz * H + (sx !== 0 ? i * 4 : 0);
      if (sz === -1 && Math.abs(i) <= 1) continue;
      const x = px + lx, z = pz + lz;
      B.add(BOX, m.lacquer, x, g + 1.4, z, 0, yaw, 0, 0.3, 2.8, 0.3);
      B.add(BOX, m.plaster, x, g + 1.4, z, 0, yaw, 0, 4, 2.8, 0.2);
      B.add(eaveRoof(4, 1.6, 0.8, 0.7, 0.1, 2), m.tile, x, g + 2.8, z, 0, yaw, 0);
      k.colliders.add({ kind: 'box', x, z, hx: 2, hz: 0.3, yaw, y0: g - 2, y1: g + 2.8 });
    }
  }
  // The middle gate.
  for (const s of [-1, 1]) B.add(BOX, m.lacquer, px + s * 3, g + 2.5, pz - H, 0, 0, 0, 0.6, 5, 0.6);
  B.add(BOX, m.plaster, px, g + 5.6, pz - H, 0, 0, 0, 8, 1.2, 3);
  B.add(eaveRoof(8, 3, 1.6, 1.4, 0.4), m.tile, px, g + 6.2, pz - H);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: px + s * 3, z: pz - H, r: 0.4, y0: g - 2, y1: g + 5 });
  for (const s of [-1, 1]) stoneLantern(B, m.stone, k.mats.glow, px + s * 3, g, pz - 12, 1.3);
  k.avoid.push([px, pz, 30]);
}

// --- Great Buddha Hall -----------------------------------------------------------------------------
function buildBuddhaHall(k: ZoneKit, m: YMats): void {
  const [hx, hz] = YAMATO.todaiji;
  const g = 3;
  const B = k.batch;
  const W = 34, D = 26, Hh = 12;
  B.add(BOX, m.stone, hx, g + 0.6, hz, 0, 0, 0, W + 6, 1.2, D + 6);
  const y = g + 1.2;
  // Walls with a wide doorway in the front (south), so you can walk in to the Buddha.
  const t = 0.8, door = 8;
  B.add(BOX, m.plaster, hx, y + Hh / 2, hz + D / 2, 0, 0, 0, W, Hh, t);
  for (const s of [-1, 1]) B.add(BOX, m.plaster, hx + s * W / 2, y + Hh / 2, hz, 0, 0, 0, t, Hh, D);
  const side = (W - door) / 2;
  for (const s of [-1, 1]) B.add(BOX, m.plaster, hx + s * (door / 2 + side / 2), y + Hh / 2, hz - D / 2, 0, 0, 0, side, Hh, t);
  B.add(BOX, m.plaster, hx, y + Hh - 2, hz - D / 2, 0, 0, 0, door, 4, t);
  for (let i = -4; i <= 4; i++) B.add(BOX, m.wood, hx + i * (W / 8.6), y + Hh / 2, hz - D / 2 - 0.5, 0, 0, 0, 0.7, Hh, 0.7);
  k.colliders.add({ kind: 'box', x: hx, z: hz + D / 2, hx: W / 2, hz: t / 2, yaw: 0, y0: g - 2, y1: y + Hh });
  for (const s of [-1, 1]) {
    k.colliders.add({ kind: 'box', x: hx + s * W / 2, z: hz, hx: t / 2, hz: D / 2, yaw: 0, y0: g - 2, y1: y + Hh });
    k.colliders.add({ kind: 'box', x: hx + s * (door / 2 + side / 2), z: hz - D / 2, hx: side / 2, hz: t / 2, yaw: 0, y0: g - 2, y1: y + Hh });
  }
  B.add(BOX, m.wood, hx, y + 0.1, hz, 0, 0, 0, W - 1, 0.2, D - 1);
  // Two great roofs: a skirt roof (mokoshi) and the main hipped roof with golden shibi on the ridge.
  B.add(eaveRoof(W, D, 2.2, 3, 0.5), m.tile, hx, y + Hh * 0.55, hz);
  B.add(BOX, m.plaster, hx, y + Hh * 0.55 + 2.4, hz, 0, 0, 0, W - 4, 1, D - 4);
  B.add(eaveRoof(W, D, 8, 3.4, 0.7), m.tile, hx, y + Hh, hz);
  ridge(B, m.tileDark, hx, y + Hh + 8, hz, 0, W - D + 1, 0.4);
  for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.8, 2.4, 6), m.gold, hx + s * ((W - D) / 2 + 0.8), y + Hh + 9.4, hz, 0, 0, s * 0.35);
  k.colliders.add({ kind: 'box', x: hx, z: hz, hx: W / 2 + 3, hz: D / 2 + 3, yaw: 0, y0: y + Hh - 0.5, y1: y + Hh + 4 });
  // The Great Buddha inside: a bronze figure seated on a lotus, hand raised.
  const bx = hx, bz = hz + 4;
  B.add(new THREE.CylinderGeometry(4.6, 5.2, 1.6, 16), m.gold, bx, y + 0.8, bz);
  B.add(new THREE.SphereGeometry(3.6, 14, 10), m.bronze, bx, y + 3.4, bz, 0, 0, 0, 1.3, 0.7, 1.1);
  B.add(new THREE.CylinderGeometry(1.9, 2.8, 4.6, 12), m.bronze, bx, y + 6.2, bz);
  B.add(new THREE.SphereGeometry(1.4, 12, 10), m.bronze, bx, y + 9.4, bz);
  B.add(new THREE.SphereGeometry(0.8, 10, 8), m.bronze, bx, y + 10.6, bz);
  B.add(CYL, m.bronze, bx + 2.1, y + 7.2, bz - 1.2, 0.3, 0, 0, 0.6, 2.6, 0.6);
  B.add(new THREE.CylinderGeometry(5, 5, 0.15, 24), m.gold, bx, y + 9, bz + 1.2, Math.PI / 2, 0, 0);
  k.colliders.add({ kind: 'cyl', x: bx, z: bz, r: 4.8, y0: y - 1, y1: y + 9 });
  // An octagonal bronze lantern before the doors.
  B.add(new THREE.CylinderGeometry(1, 1.2, 3.4, 8), m.bronze, hx, g + 1.7, hz - D / 2 - 7);
  B.add(new THREE.CylinderGeometry(0.85, 0.85, 1, 8), k.mats.glow, hx, g + 3.9, hz - D / 2 - 7);
  B.add(new THREE.ConeGeometry(1.5, 1.2, 8), m.bronze, hx, g + 5, hz - D / 2 - 7);
  k.colliders.add({ kind: 'cyl', x: hx, z: hz - D / 2 - 7, r: 1.2, y0: g - 1, y1: g + 5 });
  k.avoid.push([hx, hz, 30]);
}

// --- Keyhole tomb (kofun) ----------------------------------------------------------------------------
function buildKofun(k: ZoneKit, m: YMats): void {
  const [kx, kz] = YAMATO.kofun;
  // Haniwa: clay cylinders and figures lining the mound's tiers.
  const r = rng(404);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    const x = kx + Math.sin(a) * 20.5, z = kz + Math.cos(a) * 20.5;
    if (z < kz - 2) continue;
    const y = terrainHeight(x, z);
    if (i % 4 === 0) {
      // A warrior or a horse figure.
      k.batch.add(new THREE.CylinderGeometry(0.28, 0.36, 1.2, 8), m.clay, x, y + 0.6, z);
      k.batch.add(new THREE.SphereGeometry(0.26, 8, 6), m.clay, x, y + 1.4, z);
      k.batch.add(BOX, m.black, x + Math.sin(a) * 0.24, y + 1.42, z + Math.cos(a) * 0.24, 0, a, 0, 0.18, 0.06, 0.02);
    } else k.batch.add(new THREE.CylinderGeometry(0.3, 0.32, randRange(r, 0.8, 1.1), 8, 1, true), m.clay, x, y + 0.45, z);
  }
  // The worship place before the squared front: a torii and a stone fence.
  const fx = kx, fz = kz - 52, fy = terrainHeight(fx, fz);
  torii(k.batch, m.stone, m.stone, fx, fy, fz, 0, 4, 4.2);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: fx + s * 2, z: fz, r: 0.3, y0: fy - 1, y1: fy + 4.2 });
  for (let i = -6; i <= 6; i++) {
    if (Math.abs(i) <= 1) continue;
    const x = fx + i * 1.2, y = terrainHeight(x, fz + 2);
    k.batch.add(BOX, m.stone, x, y + 0.5, fz + 2, 0, 0, 0, 0.25, 1, 0.25);
  }
  k.batch.add(BOX, m.stone, fx - 4.8, terrainHeight(fx, fz + 2) + 0.85, fz + 2, 0, 0, 0, 6, 0.15, 0.2);
  k.batch.add(BOX, m.stone, fx + 4.8, terrainHeight(fx, fz + 2) + 0.85, fz + 2, 0, 0, 0, 6, 0.15, 0.2);
  stoneLantern(k.batch, m.stone, k.mats.glow, fx - 3.2, fy, fz - 3, 1.1);
  stoneLantern(k.batch, m.stone, k.mats.glow, fx + 3.2, fy, fz - 3, 1.1);
}

// --- The Field of Swords (the Warden's arena) ------------------------------------------------------------
function buildField(k: ZoneKit, m: YMats): void {
  const [fx, fz] = YAMATO.field;
  const r = rng(1600);
  // Nobori war banners in ragged rows round the edge of the field.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + randRange(r, -0.06, 0.06);
    const d = randRange(r, 30, 38);
    const x = fx + Math.sin(a) * d, z = fz + Math.cos(a) * d, y = terrainHeight(x, z);
    const tilt = randRange(r, -0.12, 0.12);
    k.batch.add(CYL, m.black, x, y + 2.5, z, tilt, 0, 0, 0.08, 5, 0.08);
    k.batch.add(BOX, i % 3 === 0 ? m.lacquer : i % 3 === 1 ? m.cloth : m.indigo, x + Math.cos(a) * 0.4, y + 3.4, z - Math.sin(a) * 0.4, tilt, a + Math.PI / 2, 0, 0.7, 2.6, 0.04);
  }
  // Broken spears and a camp curtain (maku) of the army that never came back.
  for (let i = 0; i < 18; i++) {
    const x = fx + randRange(r, -26, 26), z = fz + randRange(r, -26, 26), y = terrainHeight(x, z);
    k.batch.add(CYL, m.wood, x, y + 0.9, z, randRange(r, -0.5, 0.5), 0, randRange(r, -0.5, 0.5), 0.05, 1.8, 0.05);
  }
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * 0.8 + i * 0.09;
    const x = fx + Math.sin(a) * 42, z = fz + Math.cos(a) * 42, y = terrainHeight(x, z);
    k.batch.add(BOX, m.cloth, x, y + 1.3, z, 0, a + Math.PI / 2, 0, 3.8, 1.8, 0.04);
    k.batch.add(BOX, m.black, x, y + 1.6, z, 0, a + Math.PI / 2, 0, 3.8, 0.4, 0.05);
  }
}

// --- Roadside: stone lanterns, a wayside shrine, a red arched bridge-viewing deck ---------------------------
function buildRoadside(k: ZoneKit, m: YMats): void {
  for (const [x, z] of [[8, -150], [-8, -150], [44, -76], [36, -64], [64, 4], [56, 16], [104, 64], [118, 74]] as const) {
    stoneLantern(k.batch, m.stone, k.mats.glow, x, terrainHeight(x, z), z, 1.2);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.5, y0: terrainHeight(x, z) - 1, y1: terrainHeight(x, z) + 2.6 });
  }
  // A Jizō wayside shrine: a little stone figure in a red bib under a tiny roof.
  for (const [x, z, yaw] of [[-30, -196, 0.4], [150, -112, -1.2], [-150, -36, 1.4]] as const) {
    const y = terrainHeight(x, z);
    k.batch.add(BOX, m.wood, x, y + 0.9, z, 0, yaw, 0, 1.4, 1.8, 1);
    k.batch.add(eaveRoof(1.4, 1, 0.6, 0.4, 0.15, 3), m.tile, x, y + 1.8, z, 0, yaw, 0);
    k.batch.add(new THREE.CylinderGeometry(0.22, 0.28, 0.8, 8), m.stone, x, y + 0.5, z);
    k.batch.add(new THREE.SphereGeometry(0.2, 8, 6), m.stone, x, y + 1, z);
    k.batch.add(new THREE.ConeGeometry(0.3, 0.3, 8), m.lacquer, x, y + 0.75, z, Math.PI, 0, 0);
  }
  // The viewing deck at the end of the lake road, facing the Floating Torii.
  const [tx, tz] = [-118, -22];
  const dy = YAMATO.lakeLevel + 1.6;
  k.batch.add(BOX, m.wood, tx, dy, tz, 0, 0, 0, 8, 0.3, 6);
  for (const s of [-1, 1]) k.batch.add(BOX, m.lacquer, tx + s * 4, dy + 0.6, tz, 0, 0, 0, 0.15, 0.9, 6);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.batch.add(CYL, m.lacquer, tx + sx * 3.8, dy - 1.5, tz + sz * 2.8, 0, 0, 0, 0.3, 3, 0.3);
  k.colliders.add({ kind: 'box', x: tx, z: tz, hx: 4, hz: 3, yaw: 0, y0: dy - 3, y1: dy + 0.15 });
}

// --- Horizon: the sacred mountain and the cedar ranges ---------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  // The perfect cone, its snow cap riding the top third.
  const cone = lathe([[330, 0], [250, 40], [160, 110], [90, 180], [40, 236], [24, 250], [0.01, 252]], 40);
  const fz = 980;
  k.farBatch.add(cone, k.mats.far(0x4a5a72, 0.5), 0, -20, fz);
  const cap = lathe([[118, 0], [80, 40], [40, 76], [22, 90], [0.01, 92]], 40);
  k.farBatch.add(cap, k.mats.far(0xf6f6fa, 0.35), 0, 140, fz);
  const ranges: [number, number, number, number, number][] = [[-420, 380, 120, 300, 21], [430, 360, 110, 280, 22], [520, -120, 90, 260, 23], [-520, -80, 100, 260, 24], [-220, -520, 80, 240, 25], [280, -520, 90, 240, 26]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.45, h, seed), k.mats.far(0x3e5248, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
