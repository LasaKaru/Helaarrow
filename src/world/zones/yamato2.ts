import * as THREE from 'three';
import { terrainHeight, YAMATO } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { eaveRoof, ridge, stoneLantern, torii } from './eastern';
import { plinth, steps } from './plinth';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);

interface JMats {
  wood: THREE.MeshToonMaterial; darkWood: THREE.MeshToonMaterial; plaster: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial;
  stone: THREE.MeshToonMaterial; gravel: THREE.MeshToonMaterial; moss: THREE.MeshToonMaterial; thatch: THREE.MeshToonMaterial;
  clay: THREE.MeshToonMaterial; straw: THREE.MeshToonMaterial; lacquer: THREE.MeshToonMaterial; black: THREE.MeshToonMaterial;
  water: THREE.MeshToonMaterial; bamboo: THREE.MeshToonMaterial; bambooLeaf: THREE.MeshToonMaterial; cloth: THREE.MeshToonMaterial;
  indigo: THREE.MeshToonMaterial; fur: THREE.MeshToonMaterial; face: THREE.MeshToonMaterial; tassel: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): JMats {
  const t = (c: number, b = 0.12): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    wood: t(0x8a6a48, 0.1), darkWood: t(0x3a2a1e, 0.06), plaster: t(0xf0eadc, 0.12), tile: t(0x3a3f48, 0.15), stone: t(0x8e8a82, 0.3),
    gravel: t(0xe6e2d8, 0.1), moss: k.palette.blend(toonUnique(0x5a7a3a), 0x5a7a3a, 'grassTip', 0.2), thatch: t(0x9a8050, 0.15),
    clay: t(0xc8a070, 0.12), straw: t(0xd8c088, 0.1), lacquer: t(0xc8321e, 0.06), black: t(0x1e1a18, 0.04),
    water: t(0x6aa8a8, 0.15), bamboo: t(0x7a9a3a, 0.08), bambooLeaf: k.palette.blend(toonUnique(0x6a9a3a), 0x6a9a3a, 'grassTip', 0.15),
    cloth: t(0xf4f0e6, 0.1), indigo: t(0x1e2a5a, 0.06), fur: t(0xb8a890, 0.1), face: t(0xd87a6a, 0.08),
    tassel: [0x2a8a3a, 0xc8321e, 0xf4f0e6, 0x1e1a18].map((c) => t(c, 0.04)),
  };
}

/**
 * More of old Japan for Yamato Province (F8): a dry stone garden, a hot
 * spring inn with snow monkeys, a bamboo path to a black-wood shrine, the
 * hidden ninja village, a thatched teahouse and a sumo ring.
 */
export function buildYamatoExtras(k: ZoneKit): void {
  const m = mats(k);
  buildZenGarden(k, m);
  buildOnsen(k, m);
  buildBambooPath(k, m);
  buildDojo(k, m);
  buildTeahouse(k, m);
  buildSumo(k, m);
}

/** A wooden hall with white panels and a tile roof, front facing +Z. */
function hall(k: ZoneKit, m: JMats, x: number, y: number, z: number, w: number, d: number, h: number, yaw = 0, roof: THREE.Material = m.tile): void {
  const B = k.batch;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  B.add(BOX, m.plaster, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  const n = Math.max(2, Math.round(w / 2.2));
  for (let i = 0; i <= n; i++) for (const sz of [-1, 1]) {
    const lx = -w / 2 + (i / n) * w, lz = sz * (d / 2 + 0.06);
    B.add(BOX, m.darkWood, x + lx * c + lz * s, y + h / 2, z - lx * s + lz * c, 0, yaw, 0, 0.2, h, 0.12);
  }
  B.add(BOX, m.darkWood, x, y + h - 0.15, z, 0, yaw, 0, w + 0.2, 0.3, d + 0.2);
  B.add(eaveRoof(w, d, Math.min(w, d) * 0.38 + 0.4, 1.3, 0.3), roof, x, y + h, z, 0, yaw, 0);
  ridge(B, m.black, x, y + h + Math.min(w, d) * 0.38 + 0.4, z, yaw, Math.max(0.5, w - d + 1), 0.4);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 1, y1: y + h });
}

// --- Temple of the Stone Garden (karesansui) -----------------------------------------------------------
function buildZenGarden(k: ZoneKit, m: JMats): void {
  const [x, z] = YAMATO.zen;
  const B = k.batch;
  const top = plinth(k, m.stone, x, z, 22, 18, 0, 0.4);
  // The abbot's hall along the north side, its veranda looking south over the garden.
  hall(k, m, x, top, z + 11, 22, 7, 3.6);
  B.add(BOX, m.wood, x, top + 0.45, z + 6.6, 0, 0, 0, 22, 0.15, 1.8);
  k.colliders.add({ kind: 'box', x, z: z + 6.6, hx: 11, hz: 0.9, yaw: 0, y0: top - 1, y1: top + 0.52 });
  // The gravel court: raked lines, and fifteen stones in five groups — from the veranda one is always hidden.
  B.add(BOX, m.gravel, x, top + 0.03, z - 4, 0, 0, 0, 30, 0.06, 18);
  for (let i = 0; i < 34; i++) B.add(BOX, m.stone, x, top + 0.07, z - 12.6 + i * 0.52, 0, 0, 0, 29.6, 0.02, 0.06);
  const groups: [number, number, number][] = [[-10, -2, 5], [-3, -7, 2], [2, -1, 3], [7, -9, 3], [10, -3, 2]];
  const rr = rng(1588);
  groups.forEach(([gx, gz, n]) => {
    B.add(new THREE.CylinderGeometry(1.4 + n * 0.45, 1.6 + n * 0.45, 0.12, 14), m.moss, x + gx, top + 0.08, z + gz);
    // Raked circles round each group.
    for (let r = 0; r < 3; r++) B.add(new THREE.TorusGeometry(2 + n * 0.45 + r * 0.55, 0.035, 3, 28), m.stone, x + gx, top + 0.08, z + gz, Math.PI / 2, 0, 0);
    for (let j = 0; j < n; j++) {
      const a = rr() * TAU, d = j === 0 ? 0 : 0.8 + rr() * 0.8;
      const sx = x + gx + Math.sin(a) * d, sz = z + gz + Math.cos(a) * d, s = j === 0 ? 1.1 : 0.5 + rr() * 0.4;
      B.add(new THREE.DodecahedronGeometry(s, 0), m.stone, sx, top + s * 0.45, sz, rr(), rr() * 3, rr() * 0.3, 1.2, 0.8 + rr() * 0.5, 1);
      k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: s * 0.9, y0: top - 1, y1: top + s * 0.9 });
    }
  });
  // An earthen wall with a tile cap on the other three sides.
  for (const [wx, wz, len, yaw] of [[0, -13.4, 31, 0], [-15.4, -4, 19, Math.PI / 2], [15.4, -4, 19, Math.PI / 2]] as const) {
    B.add(BOX, m.clay, x + wx, top + 1.1, z + wz, 0, yaw, 0, len, 2.2, 0.7);
    B.add(eaveRoof(len, 0.7, 0.35, 0.35, 0.05, 2), m.tile, x + wx, top + 2.2, z + wz, 0, yaw, 0);
    k.colliders.add({ kind: 'box', x: x + wx, z: z + wz, hx: len / 2, hz: 0.35, yaw, y0: top - 1, y1: top + 2.3 });
  }
  // A Chinese-style gate in the west wall's approach, and a water basin by the veranda.
  steps(k, m.stone, x - 22, z + 4, top, 3, -Math.PI / 2);
  stoneLantern(B, m.stone, k.mats.glow, x - 19, top, z + 8, 1);
  B.add(new THREE.CylinderGeometry(0.6, 0.7, 0.6, 12), m.stone, x + 12, top + 0.3, z + 5.4);
  B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 12), m.water, x + 12, top + 0.62, z + 5.4);
  k.avoid.push([x, z, 30]);
}

// --- Kumo-no-yu: the hot spring inn ------------------------------------------------------------------------
function buildOnsen(k: ZoneKit, m: JMats): void {
  const [x, z] = YAMATO.onsen;
  const B = k.batch;
  const top = plinth(k, m.stone, x, z, 20, 16, 0, 0.3);
  // The two-storey inn (ryokan) along the back.
  hall(k, m, x - 4, top, z + 9, 18, 7, 3.2);
  B.add(BOX, m.plaster, x - 4, top + 5.2, z + 9, 0, 0, 0, 14, 2.6, 5.5);
  B.add(eaveRoof(14, 5.5, 2.4, 1.2, 0.3), m.tile, x - 4, top + 6.5, z + 9);
  ridge(B, m.black, x - 4, top + 8.9, z + 9, 0, 9, 0.4);
  // Indigo noren curtain at the door, with the hot-spring mark.
  B.add(BOX, m.indigo, x - 4, top + 2.4, z + 5.4, 0, 0, 0, 2.6, 1.4, 0.05);
  B.add(new THREE.TorusGeometry(0.28, 0.05, 4, 12, Math.PI), m.cloth, x - 4, top + 2.2, z + 5.36, 0, 0, Math.PI);
  // Three rock-ringed outdoor pools, steaming; wade in to warm up (kit.warmPools).
  const pools: [number, number, number][] = [[-8, -5, 4.2], [3, -7, 5], [12, 0, 3.4]];
  const rr = rng(4126);
  for (const [px, pz, r] of pools) {
    const wx = x + px, wz = z + pz, wy = top + 0.32;
    B.add(new THREE.CylinderGeometry(r, r, 0.1, 22), m.water, wx, wy, wz);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + rr() * 0.2, s = 0.5 + rr() * 0.4;
      B.add(new THREE.DodecahedronGeometry(s, 0), m.stone, wx + Math.sin(a) * (r + 0.2), top + s * 0.45, wz + Math.cos(a) * (r + 0.2), rr(), rr() * 3, 0);
    }
    k.warmPools.push({ x: wx, z: wz, r, y: wy });
  }
  // Bamboo screens, wooden buckets and a stone monkey at the top pool.
  for (let i = -8; i <= 8; i++) B.add(CYL, m.bamboo, x - 19.6, top + 1.2, z + i * 0.9, 0, 0, 0, 0.18, 2.4, 0.18);
  B.add(BOX, m.darkWood, x - 19.6, top + 2.2, z, 0, 0, 0, 0.2, 0.2, 16);
  for (const [bx, bz] of [[-3, -2], [8, -3]]) B.add(new THREE.CylinderGeometry(0.35, 0.3, 0.5, 10), m.wood, x + bx, top + 0.25, z + bz);
  // Snow monkeys, warming themselves in the far pool.
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6, mx = x + 12 + Math.sin(a) * 1.8, mz = z + Math.cos(a) * 1.8, my = top + 0.05;
    B.add(new THREE.SphereGeometry(0.42, 10, 8), m.fur, mx, my + 0.35, mz, 0, 0, 0, 1, 1.15, 1);
    B.add(new THREE.SphereGeometry(0.26, 10, 8), m.fur, mx, my + 0.95, mz);
    B.add(new THREE.SphereGeometry(0.17, 8, 6), m.face, mx + Math.sin(a + Math.PI) * 0.14, my + 0.95, mz + Math.cos(a + Math.PI) * 0.14);
  }
  // Steam drifting off the water.
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false });
  const puffGeo = new THREE.SphereGeometry(1, 8, 6);
  const puffs: { mesh: THREE.Mesh; px: number; pz: number; y0: number; ph: number }[] = [];
  for (const [px, pz] of pools) for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(puffGeo, puffMat);
    k.group.add(mesh);
    puffs.push({ mesh, px: x + px + (rr() - 0.5) * 3, pz: z + pz + (rr() - 0.5) * 3, y0: top, ph: rr() });
  }
  k.updaters.push((t) => {
    for (const p of puffs) {
      const f = (t * 0.18 + p.ph) % 1;
      p.mesh.position.set(p.px + Math.sin(t * 0.5 + p.ph * 6) * 0.6 * f, p.y0 + f * 5, p.pz);
      p.mesh.scale.setScalar(0.4 + f * 1.4);
      p.mesh.visible = f < 0.95;
    }
  });
  k.avoid.push([x, z, 28]);
}

// --- The bamboo path to the black-wood shrine ----------------------------------------------------------------
function buildBambooPath(k: ZoneKit, m: JMats): void {
  const pts = YAMATO.bamboo;
  const B = k.batch;
  const rr = rng(3301);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const nx = Math.cos(yaw), nz = -Math.sin(yaw);
    for (let d = 0; d < len; d += 1.4) {
      const px = ax + Math.sin(yaw) * d, pz = az + Math.cos(yaw) * d;
      const g = terrainHeight(px, pz);
      // Packed-earth path and low brushwood fences either side.
      B.add(BOX, m.clay, px, g + 0.04, pz, 0, yaw, 0, 3.2, 0.08, 1.5);
      for (const s of [-1, 1]) {
        B.add(BOX, m.thatch, px + nx * s * 2.1, g + 0.5, pz + nz * s * 2.1, 0, yaw, 0, 0.18, 1, 1.45);
        // Bamboo, densely, three or four stalks deep beyond the fence.
        for (let r = 0; r < 4; r++) {
          const off = 2.8 + r * 1.3 + rr() * 0.8;
          const sx = px + nx * s * off + (rr() - 0.5), sz = pz + nz * s * off + (rr() - 0.5);
          const h = 9 + rr() * 6, gs = terrainHeight(sx, sz);
          B.add(CYL, m.bamboo, sx, gs + h / 2, sz, (rr() - 0.5) * 0.08, 0, s * 0.03 + (rr() - 0.5) * 0.05, 0.16, h, 0.16);
          if (r % 2 === 0) B.add(new THREE.ConeGeometry(0.9, 2.6, 5), m.bambooLeaf, sx + nx * s * 0.4, gs + h - 0.8, sz + nz * s * 0.4, 0, rr() * 3, 0);
        }
      }
      k.avoid.push([px, pz, 9]);
    }
  }
  // The shrine at the end: a torii of unbarked black wood and a little hall in a ring of brushwood.
  const [ex, ez] = pts[pts.length - 1];
  const g = terrainHeight(ex, ez);
  torii(B, m.darkWood, m.darkWood, ex, g, ez + 2, 0, 3.6, 4.4);
  hall(k, m, ex, g, ez - 6, 4, 3, 2.4, 0, m.thatch);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    if (Math.abs(Math.sin(a / 2)) < 0.12) continue;
    B.add(BOX, m.thatch, ex + Math.sin(a) * 7, g + 0.6, ez - 3 + Math.cos(a) * 7, 0, a, 0, 2.4, 1.2, 0.2);
  }
}

// --- The hidden village of Iga ------------------------------------------------------------------------------
function buildDojo(k: ZoneKit, m: JMats): void {
  const [x, z] = YAMATO.dojo;
  const B = k.batch;
  const top = plinth(k, m.darkWood, x, z, 9, 6, 0, 0.6);
  // The dojo: dark timber, its shutters drawn.
  B.add(BOX, m.darkWood, x, top + 2, z, 0, 0, 0, 16, 4, 10);
  for (let i = -3; i <= 3; i++) B.add(BOX, m.black, x + i * 2.3, top + 2, z + 5.05, 0, 0, 0, 0.15, 4, 0.08);
  B.add(eaveRoof(16, 10, 4.2, 1.4, 0.25), m.thatch, x, top + 4, z);
  k.colliders.add({ kind: 'box', x, z, hx: 8, hz: 5, yaw: 0, y0: top - 1, y1: top + 4 });
  steps(k, m.darkWood, x, z + 6, top, 3);
  // A watchtower, posts for a rope course and a palisade of sharpened stakes.
  const tx = x + 16, tz = z - 10;
  const tg = terrainHeight(tx, tz);
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) B.add(CYL, m.darkWood, tx + dx, tg + 5, tz + dz, 0, 0, 0, 0.3, 10, 0.3);
  B.add(BOX, m.wood, tx, tg + 10, tz, 0, 0, 0, 4, 0.3, 4);
  k.colliders.add({ kind: 'box', x: tx, z: tz, hx: 2, hz: 2, yaw: 0, y0: tg + 9.6, y1: tg + 10.15 });
  B.add(eaveRoof(3.4, 3.4, 1.6, 0.6, 0.1), m.thatch, tx, tg + 12.2, tz);
  for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) B.add(CYL, m.darkWood, tx + dx, tg + 11.1, tz + dz, 0, 0, 0, 0.18, 2.2, 0.18);
  k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2, y0: tg - 1, y1: tg + 9.6 });
  // Rope course: tall posts with small platforms, the hero leaps from one to the next.
  const course: [number, number, number][] = [[-14, 8, 2], [-18, 2, 3.2], [-15, -5, 4.4], [-8, -11, 5.6], [0, -13, 6.8], [8, -12, 8], [13, -10, 9.4]];
  for (const [dx, dz, h] of course) {
    const px = x + dx, pz = z + dz, pg = terrainHeight(px, pz);
    B.add(CYL, m.darkWood, px, pg + h / 2, pz, 0, 0, 0, 0.3, h, 0.3);
    B.add(BOX, m.wood, px, pg + h, pz, 0, 0, 0, 1.6, 0.2, 1.6);
    k.colliders.add({ kind: 'box', x: px, z: pz, hx: 0.8, hz: 0.8, yaw: 0, y0: pg + h - 0.3, y1: pg + h + 0.1 });
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.2, y0: pg - 1, y1: pg + h - 0.3 });
  }
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * TAU;
    if (Math.abs(a - Math.PI * 0.05) < 0.12) continue;
    const px = x + Math.sin(a) * 24, pz = z + Math.cos(a) * 22, pg = terrainHeight(px, pz);
    B.add(new THREE.CylinderGeometry(0.01, 0.2, 3.4, 5), m.darkWood, px, pg + 1.7, pz);
  }
  // Straw targets studded with shuriken.
  for (let i = 0; i < 4; i++) {
    const px = x - 6 + i * 4, pz = z + 12, pg = terrainHeight(px, pz);
    B.add(CYL, m.straw, px, pg + 1, pz, 0, 0, 0, 0.5, 2, 0.5);
    B.add(new THREE.CylinderGeometry(0.75, 0.75, 0.15, 14), m.straw, px, pg + 1.6, pz + 0.3, Math.PI / 2, 0, 0);
    for (let j = 0; j < 3; j++) B.add(new THREE.OctahedronGeometry(0.12, 0), m.black, px - 0.3 + j * 0.3, pg + 1.5 + (j % 2) * 0.25, pz + 0.4, 0, 0, Math.PI / 4, 1, 1, 0.3);
  }
  k.avoid.push([x, z, 28]);
}

// --- Teahouse of the Moon ----------------------------------------------------------------------------------
function buildTeahouse(k: ZoneKit, m: JMats): void {
  const [x, z] = YAMATO.tea;
  const B = k.batch;
  const top = plinth(k, m.stone, x, z + 4, 3.4, 3.4, 0, 0.5);
  // A tiny thatched room with a crawl-in door (nijiriguchi) and a round window.
  B.add(BOX, m.clay, x, top + 1.4, z + 4, 0, 0, 0, 5, 2.8, 5);
  B.add(eaveRoof(5, 5, 2.4, 1, 0.1), m.thatch, x, top + 2.8, z + 4);
  B.add(BOX, m.darkWood, x + 1.2, top + 0.45, z + 1.47, 0, 0, 0, 0.75, 0.75, 0.08);
  B.add(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), m.cloth, x - 1.2, top + 1.6, z + 1.48, Math.PI / 2, 0, 0);
  for (const [dx, dz] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) B.add(CYL, m.darkWood, x + dx, top + 1.4, z + 4 + dz, 0, 0, 0, 0.18, 2.8, 0.18);
  k.colliders.add({ kind: 'box', x, z: z + 4, hx: 2.5, hz: 2.5, yaw: 0, y0: top - 1, y1: top + 2.8 });
  // The dewy path (roji): stepping stones, a crouching basin, a lantern, moss, a maple.
  const rr = rng(2207);
  for (let i = 0; i < 9; i++) {
    const sx = x + Math.sin(i * 0.6) * 2.2, sz = z - 1.5 - i * 1.4, g = terrainHeight(sx, sz);
    B.add(new THREE.CylinderGeometry(0.45 + rr() * 0.15, 0.5, 0.18, 9), m.stone, sx, g + 0.09, sz, 0, rr() * 3, 0);
  }
  const bx = x + 3.2, bz = z - 2, bg = terrainHeight(bx, bz);
  B.add(new THREE.CylinderGeometry(0.5, 0.6, 0.5, 10), m.stone, bx, bg + 0.25, bz);
  B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 10), m.water, bx, bg + 0.52, bz);
  B.add(CYL, m.bamboo, bx - 0.5, bg + 0.75, bz, 0, 0, Math.PI / 2.4, 0.08, 1.2, 0.08);
  stoneLantern(B, m.stone, k.mats.glow, x - 3, terrainHeight(x - 3, z - 3), z - 3, 0.9);
  B.add(new THREE.CylinderGeometry(4.5, 5, 0.1, 18), m.moss, x, terrainHeight(x, z - 6) + 0.05, z - 6);
  B.add(new THREE.CylinderGeometry(0.2, 0.3, 3.2, 7), m.darkWood, x + 4, terrainHeight(x + 4, z - 7) + 1.6, z - 7, 0, 0, 0.2);
  B.add(new THREE.IcosahedronGeometry(1.8, 1), k.palette.blend(toonUnique(0xc8401e), 0xc8401e, 'grassTip', 0.08), x + 4.5, terrainHeight(x + 4, z - 7) + 3.4, z - 7, 0, 0, 0, 0.9, 0.6, 0.85);
  // A waiting bench under its own little roof, and a bamboo fence round it all.
  const wx = x - 5, wz = z - 10, wg = terrainHeight(wx, wz);
  B.add(BOX, m.wood, wx, wg + 0.45, wz, 0, 0, 0, 2.6, 0.12, 0.8);
  for (const s of [-1, 1]) B.add(CYL, m.darkWood, wx + s * 1.3, wg + 1.1, wz - 0.3, 0, 0, 0, 0.12, 2.2, 0.12);
  B.add(eaveRoof(2.8, 1.2, 0.5, 0.4, 0.05, 2), m.thatch, wx, wg + 2.2, wz - 0.3);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU;
    if (Math.abs(a - Math.PI) < 0.2) continue;
    const fx = x + Math.sin(a) * 9, fz = z - 3 + Math.cos(a) * 11, fg = terrainHeight(fx, fz);
    B.add(BOX, m.thatch, fx, fg + 0.6, fz, 0, a, 0, 2.2, 1.2, 0.1);
  }
  k.avoid.push([x, z, 14]);
}

// --- The sumo ring ------------------------------------------------------------------------------------------
function buildSumo(k: ZoneKit, m: JMats): void {
  const [x, z] = YAMATO.sumo;
  const B = k.batch;
  const floor = plinth(k, m.gravel, x, z, 16, 16, 0, 0.2);
  // The dohyō: a raised square of clay with a ring of straw bales.
  B.add(BOX, m.clay, x, floor + 0.35, z, 0, 0, 0, 7.4, 0.7, 7.4);
  k.colliders.add({ kind: 'box', x, z, hx: 3.7, hz: 3.7, yaw: 0, y0: floor - 0.5, y1: floor + 0.55 });
  B.add(new THREE.TorusGeometry(2.3, 0.14, 6, 32), m.straw, x, floor + 0.72, z, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) B.add(BOX, m.cloth, x + s * 0.6, floor + 0.71, z, 0, 0, 0, 0.08, 0.02, 0.9);
  // The roof hangs above it like a shrine's, with four coloured tassels for the four directions.
  const ry = floor + 7.2;
  B.add(BOX, m.darkWood, x, ry, z, 0, 0, 0, 9, 0.4, 9);
  B.add(BOX, m.indigo, x, ry - 0.55, z, 0, 0, 0, 9.1, 0.7, 9.1);
  B.add(eaveRoof(8, 8, 2.6, 0.8, 0.2), m.tile, x, ry + 0.2, z);
  B.add(BOX, m.black, x, ry + 2.9, z, 0, 0, 0, 4.2, 0.35, 0.5);
  for (const s of [-1, 1]) {
    B.add(BOX, m.black, x + s * 1.4, ry + 3.3, z, 0, 0, s * 0.5, 0.2, 1.2, 0.3);
  }
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
    B.add(new THREE.ConeGeometry(0.4, 1.6, 8), m.tassel[i], x + sx * 4.2, ry - 1.7, z + sz * 4.2);
    B.add(BOX, m.tassel[i], x + sx * 4.2, ry - 0.7, z + sz * 4.2, 0, 0, 0, 0.12, 0.6, 0.12);
  });
  // Stands of tatami boxes on three sides, banners (nobori) in front.
  for (const [dx, dz, yaw] of [[0, 11, 0], [11, 0, Math.PI / 2], [-11, 0, Math.PI / 2]] as const) {
    for (let r = 0; r < 3; r++) {
      const off = r * 1.6;
      const sx = x + dx + Math.sign(dx) * off, sz = z + dz + Math.sign(dz) * off;
      B.add(BOX, m.wood, sx, floor + 0.3 + r * 0.6, sz, 0, yaw, 0, 18, 0.6 + r * 1.2, 1.6);
      k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 9, hz: 0.8, yaw, y0: floor - 0.5, y1: floor + 0.6 + r * 0.6 });
    }
  }
  const colours = [m.lacquer, m.indigo, m.tassel[0], m.cloth, m.lacquer, m.indigo];
  for (let i = 0; i < 6; i++) {
    const bx = x - 12.5 + i * 5, bz = z - 14;
    B.add(CYL, m.darkWood, bx, floor + 3, bz, 0, 0, 0, 0.1, 6, 0.1);
    B.add(BOX, colours[i], bx + 0.5, floor + 3.6, bz, 0, 0, 0, 0.9, 4.2, 0.04);
  }
  k.avoid.push([x, z, 24]);
}
