import * as THREE from 'three';
import { terrainHeight, ANURADHA, MEADOWS, HIMAL } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { dagoba, pointedArchWall, roughen, roundArchWall } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

const tone = (k: ZoneKit, c: number, b = 0.25, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);

/** A rough slab of rock (walls and ceilings). */
function rock(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, seed: number, yaw = 0): void {
  k.batch.add(roughen(new THREE.BoxGeometry(1, 1, 1, 3, 2, 3), 0.08, seed, 0.06), mat, x, y, z, 0, yaw, 0, sx, sy, sz);
}

// --- Dambulla: the golden cave temples (Kingdom of Anuradhapura) ---------------------------------------------
/**
 * The cave temples under the great rock of Dambulla (README §12.9): a white
 * colonnade along the drip-ledge, and inside, a long chamber under a ceiling
 * painted with a thousand Buddhas, a reclining Buddha fourteen metres long
 * and a row of seated Buddhas in the lamplight.
 */
export function buildDambulla(k: ZoneKit): void {
  const [cx, cz] = ANURADHA.dambulla;
  const g = 3, H = 6, W = 36, D0 = cz - 2, D1 = cz + 13;
  const B = k.batch;
  const m = {
    rock: tone(k, 0x8a7a6a, 0.35), white: k.mats.white, gold: k.mats.gold, ochre: tone(k, 0xd89a2a, 0.08), robe: tone(k, 0xe8902a, 0.06),
    paintA: tone(k, 0xb83a1e, 0.06), paintB: tone(k, 0xe8b84a, 0.06), paintC: tone(k, 0x2a2a2a, 0.04), paintD: tone(k, 0xf0e2c0, 0.08), tile: tone(k, 0xb0502e, 0.15),
  };
  // The chamber: a rock back wall, rock ends and a painted ceiling under the boulder.
  rock(k, m.rock, cx, g + H / 2, D1 + 1, W + 4, H + 1, 2.4, 11);
  for (const s of [-1, 1]) rock(k, m.rock, cx + s * (W / 2 + 1), g + H / 2, (D0 + D1) / 2, 2.4, H + 1, D1 - D0 + 3, 12 + s);
  B.add(BOX, m.rock, cx, g + H + 1.2, (D0 + D1) / 2, 0, 0, 0, W + 6, 2.4, D1 - D0 + 4);
  k.colliders.add({ kind: 'box', x: cx, z: D1 + 1, hx: W / 2 + 2, hz: 1.2, yaw: 0, y0: g - 2, y1: g + H + 2 });
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: cx + s * (W / 2 + 1), z: (D0 + D1) / 2, hx: 1.2, hz: (D1 - D0) / 2 + 1.5, yaw: 0, y0: g - 2, y1: g + H + 2 });
  k.colliders.add({ kind: 'box', x: cx, z: (D0 + D1) / 2, hx: W / 2 + 3, hz: (D1 - D0) / 2 + 2, yaw: 0, y0: g + H, y1: g + H + 2.4 });
  // The ceiling paintings: rows of tiny seated Buddhas in red, ochre, black and cream.
  const paints = [m.paintA, m.paintB, m.paintC, m.paintD];
  for (let i = 0; i < 18; i++) for (let j = 0; j < 7; j++) {
    B.add(BOX, paints[(i + j * 3) % 4], cx - W / 2 + 1 + i * (W - 2) / 17, g + H - 0.02, D0 + 1 + j * (D1 - D0 - 2) / 6, 0, 0, 0, 1.6, 0.04, 1.6);
  }
  // The great boulder looming over everything.
  B.add(roughen(new THREE.DodecahedronGeometry(1, 2), 0.16, 77, 0.12), m.rock, cx, g + H + 14, cz + 12, 0, 0.4, 0, 34, 16, 26);
  k.colliders.add({ kind: 'box', x: cx, z: cz + 14, hx: 26, hz: 12, yaw: 0, y0: g + H + 2, y1: g + H + 24 });
  // The white colonnade along the front, with a tiled eave: five arched doorways into the dark.
  const arches = Array.from({ length: 5 }, (_, i) => ({ x: -W / 2 + W / 10 + (i * W) / 5, half: 1.5, spring: 3 }));
  B.add(roundArchWall(W + 2, H, 1, arches), m.white, cx, g, D0, 0, 0, 0);
  B.add(BOX, m.tile, cx, g + H + 0.2, D0 - 1, -0.3, 0, 0, W + 3, 0.2, 2.6);
  for (let i = 0; i <= 5; i++) {
    const px = cx - W / 2 - 1 + (i * (W + 2)) / 5 + (i === 0 ? 0.6 : i === 5 ? -0.6 : 0);
    if (i > 0 && i < 5) {
      const pier = cx - W / 2 + (i * W) / 5;
      k.colliders.add({ kind: 'box', x: pier, z: D0, hx: 2, hz: 0.5, yaw: 0, y0: g - 2, y1: g + H });
    } else k.colliders.add({ kind: 'box', x: px, z: D0, hx: 1, hz: 0.5, yaw: 0, y0: g - 2, y1: g + H });
  }
  // The reclining Buddha along the back wall: head on a pillow, robe of saffron and gold.
  const by = g + 0.6, bz = D1 - 2.6;
  B.add(BOX, m.white, cx, g + 0.3, bz, 0, 0, 0, 16, 0.6, 3.2);
  B.add(new THREE.CapsuleGeometry(1, 12, 6, 12), m.robe, cx + 0.6, by + 1, bz, 0, 0, Math.PI / 2);
  B.add(new THREE.SphereGeometry(1.1, 14, 10), m.ochre, cx - 7, by + 1.4, bz);
  B.add(new THREE.SphereGeometry(0.5, 10, 8), m.ochre, cx - 7.6, by + 2.2, bz);
  B.add(BOX, m.paintA, cx - 7.4, by + 0.4, bz, 0, 0, 0, 2.4, 0.8, 2.2);
  for (const s of [-0.5, 0.5]) B.add(new THREE.SphereGeometry(0.45, 10, 8), m.ochre, cx + 7.4, by + 0.8 + s * 1.1, bz, 0, 0, 0, 0.8, 1, 1.4);
  k.colliders.add({ kind: 'box', x: cx, z: bz, hx: 8, hz: 1.6, yaw: 0, y0: g - 1, y1: by + 2 });
  // Seated Buddhas in a row facing the doors.
  for (let i = 0; i < 7; i++) {
    const sx = cx - 13 + i * 4.3, sz = D0 + 3.4;
    if (Math.abs(sx - cx) < 2) continue;
    B.add(new THREE.CylinderGeometry(0.9, 1, 0.6, 12), m.white, sx, g + 0.3, sz + 1.6);
    B.add(new THREE.SphereGeometry(0.8, 12, 8), m.gold, sx, g + 0.95, sz + 1.6, 0, 0, 0, 1.2, 0.5, 0.9);
    B.add(new THREE.CylinderGeometry(0.45, 0.65, 1.2, 10), m.gold, sx, g + 1.7, sz + 1.6);
    B.add(new THREE.SphereGeometry(0.35, 10, 8), m.gold, sx, g + 2.6, sz + 1.6);
    k.colliders.add({ kind: 'cyl', x: sx, z: sz + 1.6, r: 0.9, y0: g - 1, y1: g + 2.8 });
  }
  // Oil lamps and offerings, and a white dagoba in the court outside.
  for (let i = 0; i < 9; i++) B.add(new THREE.ConeGeometry(0.1, 0.3, 6), k.mats.glow, cx - 14 + i * 3.5, g + 0.3, bz - 2.2);
  dagoba(2.6).forEach((geo, i) => B.add(geo, i === 3 ? m.gold : m.white, cx - 10, g, D0 - 12));
  k.colliders.add({ kind: 'cyl', x: cx - 10, z: D0 - 12, r: 3.2, y0: g - 1, y1: g + 6 });
  for (const s of [-1, 1]) k.caves.push({ name: 'Dambulla Cave Temple', x: cx + s * 9, z: (D0 + D1) / 2, r: 9.5, floor: g, ceiling: g + H, dark: 0.75 });
  k.avoid.push([cx, cz + 6, 34]);
}

// --- The Catacombs of the Bone Saints (Bone Meadows) ----------------------------------------------------------
/**
 * A vault dug below the meadow (README §12.9): stairs down from a little
 * gothic chapel, rows of pillars under a stone roof, ossuary niches stacked
 * with skulls, sarcophagi, and a flood of red ink that pools on the floor
 * and glows in the dark.
 */
export function buildCatacomb(k: ZoneKit): void {
  const [cx, cz] = MEADOWS.catacomb;
  const [HX, HZ] = MEADOWS.catacombHalf;
  const f = MEADOWS.catacombFloor, top = 2.0;
  const B = k.batch;
  const m = {
    stone: tone(k, 0x8a8680, 0.3), dark: tone(k, 0x4a4844, 0.25), bone: tone(k, 0xe8e0cc, 0.2),
    ink: k.palette.blend(toonUnique(0xb5121b, { emissive: 0x5a0408 }), 0xb5121b, 'stone', 0.04), roofUnder: tone(k, 0x3a3834, 0.2, THREE.DoubleSide),
  };
  // Walls lining the pit, hiding its sloped edge.
  for (const [x, z, sx, sz] of [[cx, cz + HZ, HX * 2 + 1, 1], [cx, cz - HZ, HX * 2 + 1, 1], [cx - HX, cz, 1, HZ * 2], [cx + HX, cz, 1, HZ * 2]] as const) {
    B.add(BOX, m.stone, x, (f + top) / 2, z, 0, 0, 0, sx, top - f + 0.6, sz);
    k.colliders.add({ kind: 'box', x, z, hx: sx / 2, hz: sz / 2, yaw: 0, y0: f - 1, y1: top + 0.6 });
  }
  // The stone roof at ground level, open over the stair at the south end.
  const SW = 3.2, SL = 12;
  B.add(BOX, m.roofUnder, cx, top + 0.3, cz + SL / 2 - 0.5, 0, 0, 0, HX * 2 + 1, 0.6, HZ * 2 - SL + 1);
  for (const s of [-1, 1]) B.add(BOX, m.roofUnder, cx + s * (HX + SW) / 2, top + 0.3, cz - HZ + SL / 2, 0, 0, 0, HX - SW + 0.5, 0.6, SL);
  k.colliders.add({ kind: 'box', x: cx, z: cz + SL / 2 - 0.5, hx: HX + 0.5, hz: (HZ * 2 - SL + 1) / 2, yaw: 0, y0: top, y1: top + 0.6 });
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: cx + s * (HX + SW) / 2, z: cz - HZ + SL / 2, hx: (HX - SW + 0.5) / 2, hz: SL / 2, yaw: 0, y0: top, y1: top + 0.6 });
  // The stair down from the chapel door, between low walls.
  const steps = 14, rise = (top - f) / steps, run = (SL - 1) / steps;
  for (let i = 0; i < steps; i++) {
    const y = top - rise * (i + 1), z = cz - HZ + 0.5 + run * (i + 0.5);
    B.add(BOX, m.stone, cx, (f + y) / 2, z, 0, 0, 0, SW * 2, y - f, run);
    k.colliders.add({ kind: 'box', x: cx, z, hx: SW, hz: run / 2, yaw: 0, y0: f - 1, y1: y });
  }
  // Pillars and vaults across the hall.
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 2; j++) {
    const x = cx + i * 7, z = cz + j * 6.5;
    if (Math.abs(i) <= 0 && j < 0) continue;
    B.add(CYL, m.stone, x, (f + top) / 2, z, 0, 0, 0, 1, top - f, 1);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.5, y0: f - 1, y1: top });
  }
  for (let j = -1; j <= 2; j++) B.add(pointedArchWall(HX * 2 - 2, top - f, 0.4, Array.from({ length: 5 }, (_, i) => ({ x: -14 + i * 7, half: 3, spring: 3.4 }))), m.dark, cx, f, cz + j * 6.5 + 0.01, 0, 0, 0);
  // Ossuary niches along the walls, stacked with skulls; sarcophagi down the middle.
  const rr = rng(6660);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = cz - HZ + 4 + i * 3.2;
    for (let row = 0; row < 3; row++) {
      B.add(BOX, m.dark, cx + s * (HX - 0.7), f + 0.8 + row * 1.6, z, 0, 0, 0, 0.6, 0.12, 2.6);
      for (let n = 0; n < 4; n++) B.add(new THREE.SphereGeometry(0.22, 8, 6), m.bone, cx + s * (HX - 0.75), f + 1.05 + row * 1.6, z - 0.9 + n * 0.6 + rr() * 0.1);
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = cx + (i < 2 ? -3.5 : 3.5), z = cz + (i % 2 ? 9 : 2.5);
    B.add(BOX, m.stone, x, f + 0.6, z, 0, 0, 0, 1.6, 1.2, 3);
    B.add(BOX, m.dark, x, f + 1.3, z, 0, 0, 0, 1.8, 0.2, 3.2);
    k.colliders.add({ kind: 'box', x, z, hx: 0.9, hz: 1.6, yaw: 0, y0: f - 1, y1: f + 1.4 });
  }
  // The red ink flood, ankle deep across the north half of the hall, glowing in the dark.
  B.add(BOX, m.ink, cx, f + 0.12, cz + 7, 0, 0, 0, HX * 2 - 2, 0.06, HZ - 2);
  for (let i = 0; i < 16; i++) B.add(new THREE.ConeGeometry(0.06, 0.24, 6), k.mats.glow, cx - HX + 2 + rr() * (HX * 2 - 4), f + 0.15, cz - HZ + 3 + rr() * 6);
  // A gothic chapel over the stair head, and gravestones round the court.
  const chz = cz - HZ - 3;
  B.add(pointedArchWall(9, 7, 1, [{ x: 0, half: 1.8, spring: 3.4 }]), m.stone, cx, top, chz, 0, 0, 0);
  for (const s of [-1, 1]) {
    B.add(BOX, m.stone, cx + s * 4, top + 3.5, chz + 2, 0, 0, 0, 1, 7, 5);
    k.colliders.add({ kind: 'box', x: cx + s * 4, z: chz + 2, hx: 0.5, hz: 2.5, yaw: 0, y0: top - 2, y1: top + 7 });
    k.colliders.add({ kind: 'box', x: cx + s * 3.2, z: chz, hx: 1.3, hz: 0.5, yaw: 0, y0: top - 2, y1: top + 7 });
  }
  B.add(new THREE.ConeGeometry(4.6, 4, 4), m.dark, cx, top + 9, chz + 2, 0, Math.PI / 4, 0);
  for (let i = 0; i < 26; i++) {
    const a = rr() * TAU, d = 24 + rr() * 12;
    const x = cx + Math.cos(a) * d * 1.1, z = cz + Math.sin(a) * d * 0.9, y = terrainHeight(x, z);
    B.add(BOX, m.stone, x, y + 0.6, z, rr() * 0.2, rr(), rr() * 0.2, 0.7, 1.2 + rr() * 0.6, 0.2);
  }
  k.caves.push({ name: 'The Catacombs of the Bone Saints', x: cx, z: cz, r: Math.min(HX, HZ) + 2, floor: f, ceiling: top, dark: 0.85 });
  k.avoid.push([cx, cz, 30]);
}

// --- The Crystal Caves (The High Himalaya) --------------------------------------------------------------------
/**
 * A cavern inside a hollow mountain (README §12.9), its floor grown with
 * crystals of ice and quartz. They sleep in the dark — loose Azure ink
 * and they wake, glowing blue through the whole cave.
 */
export function buildCrystalCaves(k: ZoneKit): void {
  const [cx, cz] = HIMAL.crystal;
  const g = HIMAL.crystalFloor, R = 19, gap = 0.8;
  const B = k.batch;
  const m = { rock: tone(k, 0x6a6a72, 0.3), rockIn: tone(k, 0x4a4a56, 0.25, THREE.DoubleSide), ice: tone(k, 0xc8e4f0, 0.15) };
  // The dome, open to the south where the tunnel comes in.
  const dome = new THREE.SphereGeometry(R, 28, 12, -Math.PI / 2 + gap / 2, TAU - gap, 0, Math.PI / 2);
  B.add(roughen(dome, 0.06, 404, 0.06), m.rockIn, cx, g - 0.5, cz, 0, 0, 0, 1, 0.62, 1);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    // Leave the entrance (south, a = π) open.
    if (Math.abs(a - Math.PI) < gap / 2 + 0.12) continue;
    k.colliders.add({ kind: 'box', x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R, hx: (TAU * R) / 48 + 0.2, hz: 0.8, yaw: a, y0: g - 2, y1: g + 12 });
  }
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: R, y0: g + R * 0.62 - 1.5, y1: g + R * 0.62 + 1 });
  // Mountain rock heaped over the outside, leaving the tunnel mouth clear.
  const rr = rng(4545);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    if (Math.abs(a - Math.PI) < 0.5) continue;
    const d = R + 4 + rr() * 6;
    const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 500 + i, 0.15), m.rock, x, g + 4 + rr() * 4, z, 0, rr() * 3, 0, 9 + rr() * 5, 9 + rr() * 6, 9 + rr() * 5);
  }
  B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 599, 0.15), m.rock, cx, g + R * 0.62 + 3, cz + 2, 0, 0, 0, R * 0.9, 6, R * 0.9);
  // The tunnel mouth with icicles.
  for (let i = -3; i <= 3; i++) B.add(new THREE.ConeGeometry(0.25, 1.4 + (i % 2) * 0.8, 6), m.ice, cx + i * 1.2, g + 6, cz - R + 0.6, Math.PI, 0, 0);
  // The crystals: hexagonal prisms with pointed tips, in clusters, sleeping until Azure ink wakes them.
  const crystal = k.palette.blend(toonUnique(0x8fd8ff, { emissive: 0x000000 }), 0x8fd8ff, 'stone', 0.05);
  const violet = k.palette.blend(toonUnique(0xb8a0ff, { emissive: 0x000000 }), 0xb8a0ff, 'stone', 0.05);
  for (let c = 0; c < 16; c++) {
    const a = rr() * TAU, d = 4 + rr() * (R - 7);
    const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
    if (Math.abs(x - cx) < 3 && z < cz) continue;
    const n = 3 + Math.floor(rr() * 4);
    for (let j = 0; j < n; j++) {
      const h = 1 + rr() * 3.4, r = 0.25 + rr() * 0.35;
      const mat = rr() < 0.7 ? crystal : violet;
      const tx = x + (rr() - 0.5) * 1.6, tz = z + (rr() - 0.5) * 1.6;
      const tilt = (rr() - 0.5) * 0.7, yaw = rr() * TAU;
      B.add(new THREE.CylinderGeometry(r, r, h, 6), mat, tx, g + h / 2, tz, tilt, yaw, 0);
      B.add(new THREE.ConeGeometry(r, r * 2, 6), mat, tx + Math.sin(tilt) * 0, g + h + r, tz, tilt, yaw, 0);
    }
    k.colliders.add({ kind: 'cyl', x, z, r: 1.1, y0: g - 1, y1: g + 2.6 });
  }
  // Hanging crystals from the roof, and a still pool in the middle.
  for (let i = 0; i < 18; i++) {
    const a = rr() * TAU, d = rr() * (R - 6);
    const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
    const roof = g - 0.5 + Math.sqrt(Math.max(0, R * R - d * d)) * 0.62;
    B.add(new THREE.ConeGeometry(0.3 + rr() * 0.3, 1.6 + rr() * 2, 6), rr() < 0.5 ? crystal : violet, x, roof - 1.2, z, Math.PI, rr(), 0);
  }
  B.add(new THREE.CylinderGeometry(4, 4, 0.08, 20), k.mats.water, cx + 3, g + 0.06, cz + 4);
  // Wake the crystals with Azure ink (palette ink 2), and let them fall asleep again.
  let glow = 0;
  k.updaters.push((_t, dt) => {
    const target = k.palette.ink === 2 ? 1 : 0.08;
    glow += (target - glow) * Math.min(1, dt * 1.8);
    crystal.emissive.setRGB(0.25, 0.65, 1).multiplyScalar(glow * 1.3);
    violet.emissive.setRGB(0.5, 0.35, 1).multiplyScalar(glow * 1.1);
  });
  k.caves.push({ name: 'The Crystal Caves', x: cx, z: cz, r: R - 1, floor: g, ceiling: g + R * 0.62, dark: 0.9 });
  k.avoid.push([cx, cz, R + 14]);
}
