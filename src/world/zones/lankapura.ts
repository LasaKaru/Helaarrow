import * as THREE from 'three';
import { terrainHeight, LANKAPURA, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { dagoba, hipRoof, massif, roughen } from './shapes';
import { helaPillar, peacock } from './hela';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const L = LANKAPURA;

interface LMats {
  stone: THREE.MeshToonMaterial; dark: THREE.MeshToonMaterial; white: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  red: THREE.MeshToonMaterial; blue: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial; rock: THREE.MeshToonMaterial;
  earth: THREE.MeshToonMaterial; brick: THREE.MeshToonMaterial; ink: THREE.MeshToonMaterial; blossom: THREE.MeshToonMaterial;
  leaf: THREE.MeshToonMaterial; timber: THREE.MeshToonMaterial; paint: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): LMats {
  const t = (c: number, b = 0.15, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);
  return {
    stone: t(0xb8ad98, 0.3), dark: t(0x5a5248, 0.25), white: k.mats.white, gold: k.mats.gold, red: t(0xa8222a, 0.08), blue: t(0x1e5aa8, 0.08),
    tile: t(0xa8452a, 0.15), rock: t(0x6a645a, 0.3), earth: t(0xa8452a, 0.2), brick: t(0x9a4a32, 0.2), ink: k.palette.blend(toonUnique(0xb5121b, { emissive: 0x4a0408 }), 0xb5121b, 'stone', 0.04),
    blossom: t(0xe8582a, 0.08), leaf: t(0x2a5a2a, 0.15), timber: t(0x6a2a1a, 0.06), paint: [0xa8222a, 0xe8b42a, 0x1e5aa8, 0x2a2a2a].map((c) => t(c, 0.06)),
  };
}

/**
 * Ravana's Kingdom (Act X): Ravana Falls pouring off the escarpment into its
 * pool; Ravana Cave in the cliff; the golden palace on the flat top of Mount
 * Trikuta, with its ten-tiered tower and peacock guardians; the ashoka grove
 * of Ashok Vatika; Weragantota, the landing field of the Dandu Monara; the
 * seven hot wells of Kanniya; the red earth of Ussangoda up on the highlands;
 * and the Court of Ten Faces, where the Shadow waits.
 */
export function buildLankapura(k: ZoneKit): void {
  const m = mats(k);
  buildEscarpment(k, m);
  buildFalls(k, m);
  buildCave(k, m);
  buildPalace(k, m);
  buildVatika(k, m);
  buildWeragantota(k, m);
  buildKanniya(k, m);
  buildUssangoda(k, m);
  buildCourt(k, m);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

// --- The escarpment: grey rock faces along the cliff ---------------------------------------------------
function buildEscarpment(k: ZoneKit, m: LMats): void {
  // Weathered boulders and broken ledges half-sunk all over the cliff face, never poking above its rim.
  const r = rng(1201);
  for (let z = -470; z <= 470; z += 5 + r() * 9) {
    if (Math.abs(z - L.cave[1]) < 30 || Math.abs(z - L.falls[1]) < 10) continue;
    const x = L.cliffX - 2 - r() * 18;
    const y = ground(x, z);
    const s = 2.5 + r() * 4.5;
    const ledge = r() < 0.35;
    k.batch.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.22, 300 + (z * 7 | 0), 0.18), m.rock, x, y - s * 0.4, z, ledge ? 0 : r(), r() * TAU, 0, s * (ledge ? 1.6 : 0.8), s * (ledge ? 0.45 : 1), s * (ledge ? 1.1 : 1.3));
  }
}

// --- Ravana Falls: a streak-scrolling curtain down the cliff into the pool -----------------------------
/** One shared, scrolling water texture (made once, so leaving and coming back leaks nothing). */
let fallsTex: THREE.CanvasTexture | null = null;
function fallsTexture(): THREE.CanvasTexture {
  if (fallsTex) return fallsTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#cfe6f0';
  g.fillRect(0, 0, 64, 256);
  const r = rng(77);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = r() < 0.6 ? 'rgba(255,255,255,0.85)' : 'rgba(120,170,200,0.5)';
    g.fillRect(Math.floor(r() * 64), Math.floor(r() * 256), 1 + Math.floor(r() * 3), 20 + Math.floor(r() * 60));
  }
  fallsTex = new THREE.CanvasTexture(c);
  fallsTex.wrapS = fallsTex.wrapT = THREE.RepeatWrapping;
  return fallsTex;
}

function buildFalls(k: ZoneKit, m: LMats): void {
  const [lx, lz] = L.falls;
  const W = 9;
  // The curtain follows the cliff profile a little proud of the rock, from the lip to the pool.
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const x = lx - 3 + (i / N) * (L.pool[0] - 6 - lx + 3);
    const y = Math.max(L.waterLevel, ground(x, lz)) + 0.9 - (i === N ? 0.8 : 0);
    for (const s of [-1, 1]) {
      pos.push(x + 1.2, y, lz + s * W * 0.5 * (1 + i / N * 0.4));
      uv.push(s < 0 ? 0 : 1, (i / N) * 3);
    }
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const tex = fallsTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false, fog: true });
  const curtain = new THREE.Mesh(geo, mat);
  curtain.renderOrder = 2;
  k.group.add(curtain);
  // The stream across the plateau to the lip, and the white water and spray where it lands.
  for (let sx = lx - 70; sx < lx; sx += 5) k.batch.add(BOX, k.mats.water, sx + 2.5, ground(sx + 2.5, lz) + 0.12, lz + Math.sin(sx * 0.08) * 1.5, 0, 0.1 * Math.cos(sx * 0.08), 0, 5.4, 0.1, 4);
  const foam = new THREE.MeshBasicMaterial({ color: 0xf4f8fa, transparent: true, opacity: 0.5, depthWrite: false, fog: true });
  const mist: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), foam);
    p.position.set(L.pool[0] - 8 + (i % 3) * 2, L.waterLevel + 0.6, lz - 5 + i * 1.6);
    k.group.add(p);
    mist.push(p);
  }
  k.updaters.push((time) => {
    tex.offset.y = -time * 1.4;
    mist.forEach((p, i) => {
      const s = 2.2 + Math.sin(time * 1.7 + i * 1.3) * 0.6;
      p.scale.set(s, s * 0.6, s);
    });
  });
  // Wet black boulders round the pool, and a viewing terrace on the east bank.
  const r = rng(1777);
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = L.poolR + 2 + r() * 6;
    const x = L.pool[0] + Math.cos(a) * d, z = L.pool[1] + Math.sin(a) * d;
    if (x < L.cliffX - 2) continue;
    k.batch.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 900 + i, 0.15), m.dark, x, ground(x, z) + 0.4, z, 0, r() * TAU, 0, 1.6 + r() * 1.6, 1 + r(), 1.6 + r() * 1.6);
  }
  const tx = -112, tz = 40, ty = ground(tx, tz);
  block(k, m.stone, tx, ty - 1, tz, 10, 1.4, 8, 0.1);
  for (let i = 0; i < 6; i++) block(k, m.stone, tx - 5, ty, tz - 3.5 + i * 1.4, 0.5, 1.1, 0.5);
  k.avoid.push([L.pool[0], L.pool[1], 26], [tx, tz, 8]);
}

// --- Ravana Cave: a cavern in the foot of the escarpment ---------------------------------------------
function buildCave(k: ZoneKit, m: LMats): void {
  const [cx, cz] = L.cave;
  const g = L.caveFloor, R = 16, gap = 0.9;
  const B = k.batch;
  const rockIn = k.palette.blend(toonUnique(0x4a443c, { side: THREE.DoubleSide }), 0x4a443c, 'stone', 0.25);
  // The dome, open to the east (+x) where the cave mouth looks out over the valley.
  const mouth = Math.PI / 2;
  // (SphereGeometry's phi = π points along +x, so the gap is centred there.)
  const dome = new THREE.SphereGeometry(R, 28, 12, Math.PI + gap / 2, TAU - gap, 0, Math.PI / 2);
  B.add(roughen(dome, 0.06, 1212, 0.06), rockIn, cx, g - 0.5, cz, 0, 0, 0, 1, 0.55, 1);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    if (Math.abs(a - mouth) < gap / 2 + 0.12) continue;
    k.colliders.add({ kind: 'box', x: cx + Math.sin(a) * R, z: cz + Math.cos(a) * R, hx: (TAU * R) / 48 + 0.2, hz: 0.8, yaw: a, y0: g - 2, y1: g + 10 });
  }
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: R, y0: g + R * 0.55 - 1.5, y1: g + R * 0.55 + 1 });
  // Cliff rock heaped over the outside, leaving the mouth clear.
  const r = rng(4343);
  // (Each boulder stays outside the dome: its centre lies at least its own size beyond the wall.)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + 0.2;
    if (Math.abs(a - mouth) < 0.6) continue;
    const s = 6 + r() * 2.5, d = R + s + 1 + r() * 3;
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 600 + i, 0.15), m.rock, cx + Math.sin(a) * d, g + 3 + r() * 6, cz + Math.cos(a) * d, 0, r() * 3, 0, s, s * 1.4, s);
  }
  B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 699, 0.15), m.rock, cx - 2, g + R * 0.55 + 6.5, cz, 0, 0, 0, R * 0.95, 6, R * 0.95);
  // Inside: the king's stone seat against the back wall, lamps in niches, and wall paintings of
  // the king with his ravanahatha, his physicians' herbs and the peacock chariot.
  const back = cx - R + 3;
  block(k, m.stone, back, g, cz, 3, 1, 5);
  block(k, m.stone, back - 0.9, g + 1, cz, 0.8, 2.4, 5);
  B.add(BOX, m.gold, back + 0.4, g + 1.05, cz, 0, 0, 0, 2.2, 0.1, 4.2);
  const paints = m.paint;
  for (let i = 0; i < 9; i++) {
    const a = mouth + Math.PI + (i - 4) * 0.28;
    const px = cx + Math.sin(a) * (R - 1.2), pz = cz + Math.cos(a) * (R - 1.2);
    for (let j = 0; j < 3; j++) B.add(BOX, paints[(i + j) % paints.length], px, g + 2.2 + j * 0.9, pz, 0, a, 0, 1.4, 0.7, 0.06);
    B.add(new THREE.ConeGeometry(0.1, 0.32, 6), k.mats.glow, cx + Math.sin(a) * (R - 2.4), g + 1.2, cz + Math.cos(a) * (R - 2.4));
  }
  peacock(B, m.blue, m.gold, cx - 4, g, cz + 6, Math.PI / 2, 1.2);
  peacock(B, m.blue, m.gold, cx - 4, g, cz - 6, Math.PI / 2, 1.2);
  k.caves.push({ name: 'Ravana Cave', x: cx, z: cz, r: R - 1, floor: g, ceiling: g + R * 0.55, dark: 0.85 });
  k.avoid.push([cx, cz, R + 12]);
}

// --- Trikuta Palace: the golden palace on the levelled mountain top ------------------------------------
function buildPalace(k: ZoneKit, m: LMats): void {
  const [x, z] = L.palace;
  const y = L.palaceTop;
  const B = k.batch;
  // The terrace: a paved court with a stone balustrade round its rim.
  B.add(new THREE.CylinderGeometry(25.5, 25.5, 0.2, 40), m.stone, x, y + 0.05, z);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    if (Math.abs(Math.sin(a)) < 0.12 && Math.cos(a) < 0) continue; // the gap at the head of the south stair
    block(k, m.stone, x + Math.sin(a) * 25, y, z + Math.cos(a) * 25, 3.9, 1.1, 0.6, a);
  }
  // The hall: a plinth, a forest of lion-footed pillars, and a two-tier tiled roof with golden finials.
  const HX = 11, HZ = 7, hz = z + 6;
  block(k, m.white, x, y, hz, HX * 2 + 2, 1.2, HZ * 2 + 2);
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
    const px = x + i * 3.4, pz = hz + s * HZ;
    helaPillar(B, m.white, m.gold, px, y + 1.2, pz, 6);
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.45, y0: y, y1: y + 7.2 });
  }
  B.add(hipRoof(HX * 2 + 1, HZ * 2 + 1, 2.6, 1.2), m.tile, x, y + 7.2, hz);
  B.add(BOX, m.gold, x, y + 7.15, hz, 0, 0, 0, HX * 2 + 3.4, 0.25, HZ * 2 + 3.4);
  B.add(hipRoof(HX + 2, HZ, 2.2, 0.8), m.tile, x, y + 9.6, hz);
  for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.3, 1.6, 6), m.gold, x + s * (HX * 0.5), y + 12.4, hz);
  k.colliders.add({ kind: 'box', x, z: hz, hx: HX + 1.6, hz: HZ + 1.6, yaw: 0, y0: y + 7, y1: y + 12 });
  // The throne at the back of the hall, empty, under a golden parasol.
  block(k, m.gold, x, y + 1.2, hz + HZ - 2.5, 3, 0.6, 2);
  block(k, m.red, x, y + 1.8, hz + HZ - 2.5, 2.2, 0.5, 1.6);
  block(k, m.gold, x, y + 1.8, hz + HZ - 1.4, 2.6, 2.6, 0.3);
  B.add(new THREE.ConeGeometry(1.6, 0.6, 12), m.gold, x, y + 5.2, hz + HZ - 2.5);
  // The ten-tiered tower behind the hall: white and gold storeys narrowing upward — a climbable viewpoint.
  const tz = z - 12;
  let ty = y;
  for (let i = 0; i < 10; i++) {
    const s = 8 - i * 0.62, h = i === 0 ? 3.2 : 1.9;
    block(k, i % 2 ? m.gold : m.white, x, ty, tz, s, h, s, i * 0.08);
    ty += h;
  }
  B.add(new THREE.ConeGeometry(1.1, 3.4, 8), m.gold, x, ty + 1.7, tz);
  peacock(B, m.blue, m.gold, x, ty + 3.2, tz, Math.PI, 1.4);
  // Peacock guardians at the corners of the terrace, and a dagoba-like reliquary of the king's books.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const px = x + sx * 17, pz = z + sz * 15;
    peacock(B, m.blue, m.gold, px, y, pz, Math.atan2(-sx, -sz) + Math.PI, 2);
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 1.1, y0: y - 1, y1: y + 3 });
  }
  dagoba(2.2).forEach((geo, i) => B.add(geo, i === 3 ? m.gold : m.white, x + 16, y, z - 2));
  k.colliders.add({ kind: 'cyl', x: x + 16, z: z - 2, r: 2.7, y0: y - 1, y1: y + 6 });
  // The south stair down the mountain: steps draped over the slope, with lions at the foot.
  for (let i = 0; i < 46; i++) {
    const sz2 = z - 26 - i * 1.4, sy = ground(x, sz2);
    B.add(BOX, m.stone, x, sy + 0.12, sz2, 0, 0, 0, 4.4, 0.3, 1.5);
    if (i % 4 === 0) for (const s of [-1, 1]) B.add(BOX, m.dark, x + s * 2.5, sy + 0.5, sz2, 0, 0, 0, 0.5, 1, 1.5);
  }
  const fz = z - 26 - 46 * 1.4, fy = ground(x, fz);
  for (const s of [-1, 1]) peacock(B, m.blue, m.gold, x + s * 4, fy, fz, Math.PI, 1.6);
  k.avoid.push([x, z, 34]);
}

// --- Ashok Vatika: the grove of ashoka trees ---------------------------------------------------------
function buildVatika(k: ZoneKit, m: LMats): void {
  const [x, z] = L.vatika;
  const y = ground(x, z);
  const B = k.batch;
  const r = rng(2468);
  // Ashoka trees in a ring: short dark trunks under dense, drooping domes of leaves, studded with clusters of orange-red blossom.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + r() * 0.2, d = 16 + r() * 8;
    const tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d, th = 3.2 + r() * 1.4, cw = 2.4 + r() * 0.6;
    const gy = ground(tx, tz);
    B.add(new THREE.CylinderGeometry(0.22, 0.34, th, 7), m.timber, tx, gy + th / 2, tz);
    B.add(roughen(new THREE.IcosahedronGeometry(1, 2), 0.12, 2400 + i, 0.1), m.leaf, tx, gy + th + cw * 0.55, tz, 0, r() * TAU, 0, cw, cw * 0.8, cw);
    B.add(new THREE.ConeGeometry(cw * 1.05, cw * 0.9, 12, 1, true), m.leaf, tx, gy + th + cw * 0.05, tz);
    for (let j = 0; j < 9; j++) {
      const ba = r() * TAU, bh = 0.2 + r() * 0.6;
      B.add(new THREE.IcosahedronGeometry(0.32, 0), m.blossom, tx + Math.sin(ba) * cw * 0.95 * Math.cos(bh), gy + th + cw * 0.55 + Math.sin(bh) * cw * 0.7, tz + Math.cos(ba) * cw * 0.95 * Math.cos(bh));
    }
    k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 0.35, y0: gy - 1, y1: gy + th + cw });
  }
  // A small shrine with a stepped tower, a lotus pond and stone benches.
  block(k, m.white, x, y, z + 4, 5, 3.2, 5);
  for (let i = 0; i < 4; i++) block(k, i % 2 ? m.gold : m.white, x, y + 3.2 + i * 1.1, z + 4, 4.2 - i * 0.9, 1.1, 4.2 - i * 0.9);
  B.add(BOX, m.ink, x, y + 1.3, z + 1.48, 0, 0, 0, 1.2, 2.2, 0.06);
  B.add(new THREE.CylinderGeometry(4.5, 4.5, 0.3, 24), m.stone, x, y + 0.1, z - 8);
  B.add(new THREE.CylinderGeometry(4, 4, 0.08, 24), k.mats.water, x, y + 0.27, z - 8);
  for (let i = 0; i < 6; i++) B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 8), k.mats.lotus, x + Math.sin(i * 1.3) * 2.4, y + 0.33, z - 8 + Math.cos(i * 1.7) * 2.2);
  for (const s of [-1, 1]) block(k, m.stone, x + s * 7, y, z - 8, 0.8, 0.5, 3);
  k.avoid.push([x, z, 28]);
}

// --- Weragantota: the landing field of the Dandu Monara ------------------------------------------------
function buildWeragantota(k: ZoneKit, m: LMats): void {
  const [x, z] = L.weragantota;
  const y = ground(x, z);
  const B = k.batch;
  // A great paved circle inlaid with a golden ring and the eight points of the winds.
  B.add(new THREE.CylinderGeometry(16, 16, 0.12, 48), m.stone, x, y + 0.05, z);
  B.add(new THREE.TorusGeometry(12, 0.25, 4, 48), m.gold, x, y + 0.12, z, Math.PI / 2, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(BOX, m.gold, x + Math.sin(a) * 6, y + 0.12, z + Math.cos(a) * 6, 0, a, 0, 0.4, 0.04, 9);
  }
  // Peacock pillars at the four quarters, guiding the chariot down.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const px = x + Math.sin(a) * 18, pz = z + Math.cos(a) * 18;
    block(k, m.white, px, y, pz, 1.6, 4, 1.6);
    peacock(B, m.blue, m.gold, px, y + 4, pz, a + Math.PI, 1.3);
  }
  // The wright's open workshop: timber posts, a tiled roof, spare wing-panels and a great golden feather on the bench.
  const wx = x - 26, wz = z - 4;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    B.add(new THREE.CylinderGeometry(0.2, 0.2, 3.6, 8), m.timber, wx + sx * 4, y + 1.8, wz + sz * 3);
    k.colliders.add({ kind: 'cyl', x: wx + sx * 4, z: wz + sz * 3, r: 0.25, y0: y - 1, y1: y + 3.6 });
  }
  B.add(hipRoof(9, 7, 2, 0.6), m.tile, wx, y + 3.6, wz);
  block(k, m.timber, wx, y, wz + 1, 5, 1, 1.4);
  B.add(BOX, m.gold, wx, y + 1.08, wz + 1, 0, 0.3, 0, 3, 0.06, 0.5);
  for (let i = 0; i < 3; i++) B.add(BOX, m.blue, wx - 2 + i * 1.6, y + 1.4, wz - 2.2, 0.15, 0.2, 0.6, 1.2, 2.6, 0.08);
  // A tall mast with a pennant to show the wind.
  B.add(new THREE.CylinderGeometry(0.12, 0.18, 12, 8), m.timber, x + 20, y + 6, z - 10);
  B.add(BOX, m.red, x + 21.4, y + 11.2, z - 10, 0, 0, 0, 2.6, 0.9, 0.05);
  k.colliders.add({ kind: 'cyl', x: x + 20, z: z - 10, r: 0.2, y0: y - 1, y1: y + 12 });
  k.avoid.push([x, z, 30]);
}

// --- The hot wells of Kanniya ------------------------------------------------------------------------
function buildKanniya(k: ZoneKit, m: LMats): void {
  const [x, z] = L.kanniya;
  const y = ground(x, z);
  const B = k.batch;
  // Seven square brick wells in a row inside a low wall, each breathing steam.
  const steam = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, fog: true });
  const puffs: { mesh: THREE.Mesh; x: number; z: number; t: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const wx = x - 9 + i * 3, wz = z;
    for (const [dx, dz, sx, sz] of [[0, 0.9, 2.2, 0.4], [0, -0.9, 2.2, 0.4], [0.9, 0, 0.4, 1.4], [-0.9, 0, 0.4, 1.4]] as const) block(k, m.brick, wx + dx, y, wz + dz, sx, 0.8, sz);
    B.add(BOX, k.mats.water, wx, y + 0.45, wz, 0, 0, 0, 1.4, 0.06, 1.4);
    for (let j = 0; j < 2; j++) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), steam);
      k.group.add(mesh);
      puffs.push({ mesh, x: wx, z: wz, t: i * 0.37 + j * 0.5 });
    }
  }
  for (const s of [-1, 1]) block(k, m.stone, x, y, z + s * 4, 24, 0.7, 0.5);
  for (const s of [-1, 1]) block(k, m.stone, x + s * 12, y, z, 0.5, 0.7, 8);
  k.updaters.push((time) => {
    for (const p of puffs) {
      const f = (time * 0.4 + p.t) % 1;
      p.mesh.position.set(p.x + Math.sin(time + p.t * 7) * 0.3, y + 0.8 + f * 3.5, p.z);
      p.mesh.scale.setScalar(0.6 + f * 1.6);
      p.mesh.visible = f < 0.95;
    }
  });
  dagoba(1.2).forEach((geo, i) => B.add(geo, i === 3 ? m.gold : m.white, x + 14, y, z + 9));
  k.colliders.add({ kind: 'cyl', x: x + 14, z: z + 9, r: 1.5, y0: y - 1, y1: y + 3 });
  k.avoid.push([x, z, 18]);
}

// --- Ussangoda: the red plain up on the highlands ------------------------------------------------------
function buildUssangoda(k: ZoneKit, m: LMats): void {
  const [x, z] = L.ussangoda;
  const y = ground(x, z);
  const B = k.batch;
  B.add(new THREE.CylinderGeometry(43, 43, 0.1, 48), m.earth, x, y + 0.06, z);
  // Scorched black stones, and a ring of old boulders said to mark where the great fire fell.
  const r = rng(5151);
  for (let i = 0; i < 24; i++) {
    const a = r() * TAU, d = 6 + r() * 34;
    const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
    B.add(roughen(new THREE.DodecahedronGeometry(1, 0), 0.2, 1500 + i, 0.15), m.dark, sx, y + 0.3, sz, r(), r() * TAU, 0, 0.6 + r() * 1.2, 0.4 + r() * 0.6, 0.6 + r() * 1.2);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const sx = x + Math.sin(a) * 12, sz = z + Math.cos(a) * 12;
    B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.15, 1600 + i, 0.1), m.rock, sx, y + 1, sz, 0, a, 0, 1.4, 2, 1.4);
    k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 1.3, y0: y - 1, y1: y + 2.6 });
  }
  k.avoid.push([x, z, 46]);
}

// --- The Court of Ten Faces: the Warden's arena ------------------------------------------------------
function buildCourt(k: ZoneKit, m: LMats): void {
  const [x, z] = L.field;
  const y = ground(x, z);
  const B = k.batch;
  B.add(new THREE.CylinderGeometry(31, 31, 0.12, 48), m.stone, x, y + 0.05, z);
  // Ten pillars in a ring, each crowned with one of the stolen faces — masks dripping red ink.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const px = x + Math.sin(a) * 34, pz = z + Math.cos(a) * 34;
    const py = ground(px, pz);
    block(k, m.dark, px, py, pz, 1.8, 5, 1.8, a);
    const face = a + Math.PI;
    B.add(BOX, m.red, px + Math.sin(face) * 0.95, py + 5.6, pz + Math.cos(face) * 0.95, 0, face, 0, 1.6, 2, 0.3);
    for (const s of [-1, 1]) B.add(BOX, m.ink, px + Math.sin(face) * 1.12 + Math.cos(face) * s * 0.4, py + 5.9, pz + Math.cos(face) * 1.12 - Math.sin(face) * s * 0.4, 0, face, 0, 0.35, 0.2, 0.05);
    B.add(new THREE.ConeGeometry(0.9, 1.2, 4), m.gold, px, py + 7.2, pz, 0, face, 0);
    B.add(BOX, m.ink, px + Math.sin(face) * 1.0, py + 3, pz + Math.cos(face) * 1.0, 0, face, 0, 0.2, 4, 0.05);
  }
  // Pools of red ink on the paving.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1, d = 8 + (i % 3) * 6;
    B.add(new THREE.CylinderGeometry(1.4 + (i % 2), 1.4 + (i % 2), 0.04, 14), m.ink, x + Math.sin(a) * d, y + 0.13, z + Math.cos(a) * d);
  }
  k.avoid.push([x, z, 40]);
}

function buildHorizon(k: ZoneKit): void {
  // The blue central hills behind the escarpment to the west, and lower green ranges round the rest.
  const ranges: [number, number, number, number, number][] = [[-640, 80, 110, 460, 121], [-560, -380, 90, 400, 122], [-420, 560, 100, 420, 123], [180, 640, 70, 420, 124], [640, 140, 60, 420, 125], [420, -560, 55, 380, 126]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.4, h, seed, 4), k.mats.far(seed % 2 ? 0x4a6a5a : 0x5a6a7a, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
