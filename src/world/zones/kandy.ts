import * as THREE from 'three';
import { terrainHeight, KANDY, sriPadaPath, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { dagoba, hipRoof, massif, roughen } from './shapes';
import { bell } from './eastern';
import { PeraheraParade, Route, peraheraState } from '../Perahera';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const K = KANDY;

interface KMats {
  white: THREE.MeshToonMaterial; stone: THREE.MeshToonMaterial; dark: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial;
  tile: THREE.MeshToonMaterial; timber: THREE.MeshToonMaterial; red: THREE.MeshToonMaterial; leaf: THREE.MeshToonMaterial;
  palm: THREE.MeshToonMaterial; trunk: THREE.MeshToonMaterial; glass: THREE.MeshToonMaterial; earth: THREE.MeshToonMaterial;
  ink: THREE.MeshToonMaterial; flowers: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): KMats {
  const t = (c: number, b = 0.15, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c, { side }), c, 'stone', b);
  return {
    white: k.mats.white, stone: t(0xc4bcaa, 0.3), dark: t(0x4a443e, 0.25), gold: k.mats.gold, tile: t(0xb4502e, 0.12), timber: t(0x5a321e, 0.08),
    red: t(0xa8222a, 0.08), leaf: t(0x2f5e2a, 0.15), palm: t(0x4a7a32, 0.12), trunk: t(0x8a8478, 0.2), glass: t(0xbfd8dc, 0.1), earth: t(0x6a5a3a, 0.2),
    ink: k.palette.blend(toonUnique(0x1a1418), 0x1a1418, 'stone', 0.04), flowers: [0xe8457a, 0xf2c22e, 0xe85a2a, 0xf4f2ec].map((c) => t(c, 0.06)),
  };
}

/**
 * The Hill Country (Act XI): Kandy Lake with its cloud wall and island;
 * the Temple of the Tooth on the north shore — moat, octagon, drummers'
 * hall and the golden roof over the relic chamber; the royal audience hall;
 * Sri Pada with its lantern-lit stairway, rest halts and the summit shrine and
 * bell; the royal palms and great fig of Peradeniya; the Lampless Glade; and,
 * after dark, the Perahera walking its loop round the lake.
 */
export function buildKandy(k: ZoneKit): void {
  const m = mats(k);
  buildLake(k, m);
  buildTemple(k, m);
  buildAudienceHall(k, m);
  buildSriPada(k, m);
  buildPeradeniya(k, m);
  buildGlade(k, m);
  buildNightPerahera(k);
  buildHorizon(k);
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** A block with a collider, its base at y. */
function block(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): void {
  k.batch.add(BOX, mat, x, y + h / 2, z, 0, yaw, 0, w, h, d);
  k.colliders.add({ kind: 'box', x, z, hx: w / 2, hz: d / 2, yaw, y0: y - 2, y1: y + h });
}

/**
 * Lamps that light up after dark: one shared material per kind, its colour
 * following the palette's night (oil lamps along the moat, the lanterns up Sri
 * Pada). Unfogged, so the lantern road reads as a string of lights from the valley.
 */
function nightLamps(k: ZoneKit, colour: number): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color: 0x5a4a32, fog: false });
  const off = new THREE.Color(0x5a4a32), on = new THREE.Color(colour);
  k.updaters.push(() => mat.color.copy(off).lerp(on, Math.min(1, k.palette.night * 1.6)));
  return mat;
}

/**
 * Halos round lamps after dark: soft additive glow balls about a metre across, so up close they
 * read as a lamp's glow and from across the valley a line of them up the mountain reads as a
 * necklace of lights. One InstancedMesh per kind of lamp.
 */
function lampHalos(k: ZoneKit, pts: number[], colour: number, size: number): void {
  const n = pts.length / 3;
  const mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const halos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), mat, n);
  const mx = new THREE.Matrix4();
  for (let i = 0; i < n; i++) halos.setMatrixAt(i, mx.makeScale(size, size, size).setPosition(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]));
  halos.renderOrder = 3;
  halos.visible = false;
  k.group.add(halos);
  k.updaters.push(() => {
    mat.opacity = Math.min(0.3, Math.max(0, k.palette.night - 0.25) * 0.6);
    halos.visible = mat.opacity > 0.01;
  });
}

// --- Kandy Lake: the cloud wall round the shore, and the island ------------------------------------------
function buildLake(k: ZoneKit, m: KMats): void {
  const B = k.batch;
  // The walakulu bemma: a white parapet with a frieze of cloud-shaped openings, all round the lake.
  const N = 96;
  const gaps = [Math.PI / 2 + 0.3, -Math.PI / 2, 0, Math.PI];
  const at = (a: number): [number, number] => [K.lake[0] + Math.cos(a) * K.lakeA * 1.12, K.lake[1] + Math.sin(a) * K.lakeB * 1.12];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU, am = (a0 + a1) / 2;
    if (gaps.some((g) => Math.abs(Math.atan2(Math.sin(am - g), Math.cos(am - g))) < 0.05)) continue;
    const [x0, z0] = at(a0), [x1, z1] = at(a1);
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(-(z1 - z0), x1 - x0);
    const y = Math.min(ground(x0, z0), ground(x1, z1), ground(x, z));
    B.add(BOX, m.white, x, y + 0.3, z, 0, yaw, 0, len + 0.05, 0.9, 0.55);
    B.add(BOX, m.white, x, y + 1.18, z, 0, yaw, 0, len + 0.05, 0.16, 0.6);
    // The "clouds": diamonds of wall between the openings.
    for (let j = 0; j < 3; j++) {
      const f = (j + 0.5) / 3 - 0.5;
      B.add(BOX, m.white, x + Math.cos(yaw) * f * len, y + 0.92, z - Math.sin(yaw) * f * len, 0, yaw, Math.PI / 4, 0.32, 0.32, 0.45);
    }
    k.colliders.add({ kind: 'box', x, z, hx: len / 2, hz: 0.3, yaw, y0: y - 1, y1: y + 1.25 });
  }
  // Stone landing steps down to the water at each gap.
  for (const g of gaps) {
    const [x, z] = at(g);
    for (let s = 0; s < 4; s++) {
      const d = 1 + s * 1.1;
      const sx = x - Math.cos(g) * d * 1.2, sz = z - Math.sin(g) * d * 0.6;
      B.add(BOX, m.stone, sx, Math.max(K.waterLevel, ground(sx, sz)) - 0.1, sz, 0, -g, 0, 1.2, 0.4, 3);
    }
  }
  // The island: a mound with palms and the queen's little bathing pavilion.
  const [ix, iz] = [18, 22];
  B.add(new THREE.CylinderGeometry(5.5, 6.5, 6, 20), m.earth, ix, K.waterLevel - 2.4, iz);
  B.add(new THREE.CylinderGeometry(5.5, 5.5, 0.15, 20), k.mats.foliage, ix, K.waterLevel + 0.62, iz);
  k.colliders.add({ kind: 'cyl', x: ix, z: iz, r: 5.8, y0: K.lakeBed - 1, y1: K.waterLevel + 0.6 });
  const iy = K.waterLevel + 0.6;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(new THREE.CylinderGeometry(0.15, 0.15, 2.6, 8), m.white, ix + sx * 1.6, iy + 1.3, iz + sz * 1.6);
  B.add(hipRoof(4.2, 4.2, 1.6, 0.4), m.tile, ix, iy + 2.6, iz);
  palm(k, m, ix - 3.4, iy, iz + 2.2, 7, 11);
  palm(k, m, ix + 3.2, iy, iz - 2.4, 6, 12);
  k.avoid.push([K.lake[0], K.lake[1], K.lakeA + 6]);
}

// One frond: a long tapering leaf reaching out along +z from the crown.
const FROND = new THREE.ConeGeometry(0.55, 3.4, 4, 1).rotateX(Math.PI / 2).scale(1, 0.12, 1).translate(0, 0, 1.7);
const _frond = new THREE.Matrix4(), _fp = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(), _fs = new THREE.Vector3();

/** A palm: a tall slightly leaning grey trunk under a crown of drooping fronds. */
function palm(k: ZoneKit, m: KMats, x: number, y: number, z: number, h: number, seed: number, royal = false): void {
  const r = rng(seed);
  const lean = royal ? 0 : (r() - 0.5) * 0.12;
  const B = k.batch;
  B.add(new THREE.CylinderGeometry(royal ? 0.32 : 0.2, royal ? 0.42 : 0.28, h, 8), m.trunk, x + Math.sin(lean) * h * 0.5, y + h / 2, z, 0, 0, lean);
  const tx = x + Math.sin(lean) * h, ty = y + h;
  if (royal) B.add(new THREE.CylinderGeometry(0.34, 0.34, 1.6, 8), m.palm, tx, ty + 0.8, z);
  const top = ty + (royal ? 1.6 : 0);
  // Fronds arch out and droop: each tilted down about its own axis, then turned round the crown.
  const n = royal ? 12 : 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r() * 0.3;
    const droop = 0.25 + r() * 0.5 + (i % 2) * 0.25;
    _frond.compose(_fp.set(tx, top, z), _fq.setFromEuler(_fe.set(droop, a, 0, 'YXZ')), _fs.set(1, 1, royal ? 1.25 : 1));
    B.addMatrix(FROND, m.palm, _frond);
  }
  k.colliders.add({ kind: 'cyl', x, z, r: royal ? 0.45 : 0.3, y0: y - 1, y1: y + h });
}

// --- The Temple of the Tooth ----------------------------------------------------------------------------
function buildTemple(k: ZoneKit, m: KMats): void {
  const [x, z] = K.temple;
  const y = 9;
  const B = k.batch;
  const lamps = nightLamps(k, 0xffcf6a);
  // The moat (diya agala) along the front, with a bridge to the gate, and a row of oil lamps on its rim.
  const mz = z - 23;
  B.add(BOX, k.mats.water, x, y - 0.8, mz, 0, 0, 0, 52, 0.1, 4.6);
  for (const s of [-1, 1]) B.add(BOX, m.stone, x, y - 0.4, mz + s * 2.5, 0, 0, 0, 52.6, 0.9, 0.5);
  for (const s of [-1, 1]) B.add(BOX, m.stone, x + s * 26.2, y - 0.4, mz, 0, 0, 0, 0.5, 0.9, 5.4);
  k.colliders.add({ kind: 'box', x: x - 14.5, z: mz, hx: 11.5, hz: 2.3, yaw: 0, y0: y - 3, y1: y - 0.6 });
  k.colliders.add({ kind: 'box', x: x + 14.5, z: mz, hx: 11.5, hz: 2.3, yaw: 0, y0: y - 3, y1: y - 0.6 });
  B.add(BOX, m.stone, x, y - 0.05, mz, 0, 0, 0, 6, 0.3, 5.6);
  const halos: number[] = [];
  for (let i = 0; i < 26; i++) {
    const lx = x - 25 + i * 2;
    if (Math.abs(lx - x) < 4) continue;
    B.add(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 6), m.stone, lx, y + 0.3, mz - 2.5);
    B.add(new THREE.SphereGeometry(0.11, 6, 5), lamps, lx, y + 0.62, mz - 2.5);
    halos.push(lx, y + 0.62, mz - 2.5);
  }
  lampHalos(k, halos, 0xffcf6a, 0.6);
  // The outer wall, its front a cloud wall like the lake's, and the gatehouse.
  const W = 28, D = 19, fz = z - D;
  for (const s of [-1, 1]) {
    block(k, m.white, x + s * (W / 2 + 3.5), y, fz, W - 7, 1.6, 0.7);
    for (let j = 0; j < 9; j++) B.add(BOX, m.white, x + s * (6 + j * 2.4), y + 1.85, fz, 0, 0, Math.PI / 4, 0.42, 0.42, 0.72);
    B.add(BOX, m.white, x + s * (W / 2 + 3.5), y + 2.2, fz, 0, 0, 0, W - 7, 0.2, 0.8);
    block(k, m.white, x + s * W, y, z, 0.7, 2.4, D * 2);
  }
  block(k, m.white, x, y, z + D, W * 2, 2.4, 0.7);
  // Gatehouse (Maha Vahalkada): two white piers, a carved makara arch and a tiled roof.
  for (const s of [-1, 1]) block(k, m.white, x + s * 3.6, y, fz, 2.2, 4.8, 2.4);
  B.add(new THREE.TorusGeometry(2.4, 0.3, 6, 16, Math.PI), m.gold, x, y + 4.2, fz - 1.25);
  B.add(BOX, m.white, x, y + 5.3, fz, 0, 0, 0, 9.4, 1, 2.6);
  B.add(hipRoof(9.6, 3.6, 1.6, 0.6), m.tile, x, y + 5.8, fz);
  k.colliders.add({ kind: 'box', x, z: fz, hx: 4.8, hz: 1.3, yaw: 0, y0: y + 4.6, y1: y + 7.4 });
  // The Pattirippuwa: the octagon at the west corner of the front, two storeys under a red roof.
  const ox = x - W + 6, oz = fz + 5;
  B.add(new THREE.CylinderGeometry(5, 5.2, 5, 8), m.white, ox, y + 2.5, oz, 0, Math.PI / 8, 0);
  B.add(new THREE.CylinderGeometry(5.6, 5.6, 0.4, 8), m.white, ox, y + 5.2, oz, 0, Math.PI / 8, 0);
  B.add(new THREE.CylinderGeometry(5.2, 5.2, 4, 8), m.white, ox, y + 7.4, oz, 0, Math.PI / 8, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(BOX, m.ink, ox + Math.sin(a) * 4.95, y + 7.6, oz + Math.cos(a) * 4.95, 0, a, 0, 1.6, 2, 0.08);
    B.add(BOX, m.timber, ox + Math.sin(a) * 5.0, y + 7.6, oz + Math.cos(a) * 5.0, 0, a, 0, 1.8, 0.15, 0.1);
  }
  B.add(new THREE.ConeGeometry(7, 3.6, 8, 1), m.tile, ox, y + 11.2, oz, 0, Math.PI / 8, 0);
  B.add(new THREE.ConeGeometry(0.35, 1.6, 8), m.gold, ox, y + 13.6, oz);
  k.colliders.add({ kind: 'cyl', x: ox, z: oz, r: 5.4, y0: y - 1, y1: y + 9.4 });
  // The drummers' courtyard (Hevisi Mandapaya): an open pavilion inside the gate.
  const hz = fz + 8;
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
    B.add(new THREE.CylinderGeometry(0.22, 0.25, 3.6, 8), m.timber, x + i * 2.2, y + 1.8, hz + s * 2.6);
    k.colliders.add({ kind: 'cyl', x: x + i * 2.2, z: hz + s * 2.6, r: 0.28, y0: y - 1, y1: y + 3.6 });
  }
  B.add(BOX, m.stone, x, y + 0.15, hz, 0, 0, 0, 11, 0.3, 6.6);
  B.add(hipRoof(11, 6.6, 2.4, 0.8), m.tile, x, y + 3.6, hz);
  // The shrine (Vahahitina Maligawa): two white storeys and tiled roofs, and above the relic chamber
  // the golden canopy (the Ran Viyana) on gilded posts.
  const sz = z + 6;
  block(k, m.white, x, y, sz, 22, 5.4, 15);
  B.add(hipRoof(23.5, 16.5, 1.8, 0.9), m.tile, x, y + 5.4, sz);
  block(k, m.white, x, y + 5.4, sz, 15, 4.4, 10);
  B.add(hipRoof(16.5, 11.5, 2.6, 1), m.tile, x, y + 9.8, sz);
  for (let i = 0; i < 6; i++) B.add(BOX, m.ink, x - 6.25 + i * 2.5, y + 2.4, sz - 7.53, 0, 0, 0, 1, 2.2, 0.06);
  for (let i = 0; i < 4; i++) B.add(BOX, m.ink, x - 4.5 + i * 3, y + 7.6, sz - 5.03, 0, 0, 0, 1.1, 1.6, 0.06);
  B.add(BOX, m.gold, x, y + 3.2, sz - 7.56, 0, 0, 0, 3.2, 4, 0.08);
  const gy = y + 12.4;
  for (const [sx, s2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 8), m.gold, x + sx * 2.2, gy + 1.2, sz + s2 * 2.2);
  B.add(BOX, m.gold, x, gy + 0.1, sz, 0, 0, 0, 5.4, 0.2, 5.4);
  B.add(hipRoof(6, 6, 2.4, 0.5), m.gold, x, gy + 2.4, sz);
  B.add(new THREE.ConeGeometry(0.3, 1.4, 8), m.gold, x, gy + 5.4, sz);
  // Flagstaffs with the lion flag either side of the shrine steps, and a dagoba in the back court.
  for (const s of [-1, 1]) {
    const px = x + s * 8, pz = sz - 10;
    B.add(new THREE.CylinderGeometry(0.1, 0.14, 9, 6), m.timber, px, y + 4.5, pz);
    B.add(BOX, m.red, px + 1.1, y + 8, pz, 0, 0, 0, 2, 1.2, 0.05);
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.18, y0: y - 1, y1: y + 9 });
  }
  dagoba(2).forEach((geo, i) => B.add(geo, i === 3 ? m.gold : m.white, x + 18, y, z + 12));
  k.colliders.add({ kind: 'cyl', x: x + 18, z: z + 12, r: 2.5, y0: y - 1, y1: y + 6 });
  k.avoid.push([x, z, 36]);
}

// --- The Royal Audience Hall (Magul Maduwa) and the palace behind it ------------------------------------
function buildAudienceHall(k: ZoneKit, m: KMats): void {
  const [x, z] = K.palace;
  const y = 9;
  const B = k.batch;
  B.add(BOX, m.stone, x, y + 0.5, z, 0, 0, 0, 22, 1, 11);
  k.colliders.add({ kind: 'box', x, z, hx: 11, hz: 5.5, yaw: 0, y0: y - 1, y1: y + 1 });
  for (let i = 0; i < 4; i++) B.add(BOX, m.stone, x, y + 0.12 + i * 0.25, z - 6.4 + i * 0.35, 0, 0, 0, 6, 0.25, 0.4);
  // Carved wooden pillars in four rows, each with a lotus capital and bracket.
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
    const px = x - 9.1 + i * 2.6, pz = z - 3.9 + j * 2.6;
    B.add(new THREE.BoxGeometry(0.42, 4.2, 0.42), m.timber, px, y + 1 + 2.1, pz);
    B.add(new THREE.CylinderGeometry(0.4, 0.22, 0.4, 8), m.timber, px, y + 5.1, pz);
    if (j === 0 || j === 3) k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.3, y0: y, y1: y + 5.3 });
  }
  // The steep Kandyan roof in two pitches, with a decorated ridge.
  B.add(hipRoof(23.5, 12.5, 2, 1.2), m.tile, x, y + 5.3, z);
  B.add(hipRoof(18, 7.5, 3.4, 0.4), m.tile, x, y + 7.2, z);
  B.add(BOX, m.white, x, y + 5.32, z, 0, 0, 0, 23.8, 0.3, 12.8);
  for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.25, 1.2, 6), m.gold, x + s * 5.5, y + 11, z);
  k.colliders.add({ kind: 'box', x, z, hx: 11.8, hz: 6.3, yaw: 0, y0: y + 5.2, y1: y + 9 });
  // The palace (Raja Wasala) behind: a long white range with a verandah.
  const pz = z + 11;
  block(k, m.white, x, y, pz, 18, 4.2, 6);
  B.add(hipRoof(19.5, 7.5, 2, 0.8), m.tile, x, y + 4.2, pz);
  for (let i = 0; i < 7; i++) B.add(BOX, m.ink, x - 7.2 + i * 2.4, y + 1.6, pz - 3.03, 0, 0, 0, 1, 2, 0.06);
  k.avoid.push([x, z + 4, 20]);
}

// --- Sri Pada: the lantern road, the rest halts and the summit ------------------------------------------
/** The pilgrim path sampled every metre or so, from the foot (s = 0) up to the summit. */
function sriPadaRoute(): Route {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 400; i++) pts.push(sriPadaPath(i / 400));
  return new Route(pts, false);
}

function buildSriPada(k: ZoneKit, m: KMats): void {
  const B = k.batch;
  const route = sriPadaRoute();
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  const lanterns = nightLamps(k, 0xffd27a);
  const halos: number[] = [];
  // Steps all the way up: each a slab level at its front edge, tall enough to meet the slope behind.
  for (let s = 2; s < route.length - 1; s += 1.7) {
    const yaw = route.at(s, p);
    route.at(s + 0.9, q);
    const front = ground(q.x, q.z);
    route.at(s - 0.9, q);
    const back = ground(q.x, q.z);
    const top = Math.max(front, back) + 0.12, h = Math.abs(front - back) + 0.5;
    B.add(BOX, m.stone, p.x, top - h / 2, p.z, 0, yaw, 0, 2.6, h, 1.8);
  }
  // Lantern posts every nine metres, alternating sides, and iron handrail posts between.
  let side = 1;
  for (let s = 6; s < route.length - 4; s += 4.5) {
    const yaw = route.at(s, p);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const lamp = Math.round(s / 4.5) % 2 === 0;
    const px = p.x + rx * side * 1.7, pz = p.z + rz * side * 1.7, py = ground(px, pz);
    if (lamp) {
      B.add(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 5), m.dark, px, py + 1.1, pz);
      B.add(BOX, m.dark, px, py + 2.25, pz, 0, yaw, 0, 0.32, 0.06, 0.32);
      B.add(new THREE.SphereGeometry(0.17, 8, 6), lanterns, px, py + 2.05, pz);
      halos.push(px, py + 2.05, pz);
      side = -side;
    } else {
      const hx = p.x - rx * side * 1.5, hz = p.z - rz * side * 1.5;
      B.add(new THREE.CylinderGeometry(0.04, 0.04, 1, 4), m.dark, hx, ground(hx, hz) + 0.5, hz);
    }
  }
  // The arch at the foot of the path (a makara thorana), and the rest halts (ambalama) on the way up.
  {
    const yaw = route.at(1, p);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const y = ground(p.x, p.z);
    for (const s of [-1, 1]) block(k, m.white, p.x + rx * s * 2.4, y, p.z + rz * s * 2.4, 0.9, 5, 0.9, yaw);
    B.add(new THREE.TorusGeometry(2.4, 0.35, 6, 18, Math.PI), m.gold, p.x, y + 5, p.z, 0, yaw, 0);
    B.add(BOX, m.red, p.x, y + 7.6, p.z, 0, yaw, 0, 5.8, 0.6, 0.4);
  }
  for (const t of [0.22, 0.47, 0.68, 0.86]) {
    const yaw = route.at(t * route.length, p);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // On the side away from the summit, where the cone falls off.
    const out = (p.x - K.peak[0]) * rx + (p.z - K.peak[1]) * rz > 0 ? 1 : -1;
    const ax = p.x + rx * out * 4.6, az = p.z + rz * out * 4.6;
    const ay = ground(ax, az);
    B.add(BOX, m.stone, ax, ay - 0.6, az, 0, yaw, 0, 5.4, 1.6, 4.2);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cx = ax + Math.cos(yaw) * sx * 2.2 - Math.sin(yaw) * sz * 1.6, cz = az - Math.sin(yaw) * sx * 2.2 - Math.cos(yaw) * sz * 1.6;
      B.add(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 6), m.timber, cx, ay + 1.5, cz);
      k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 0.2, y0: ay - 1, y1: ay + 2.8 });
    }
    B.add(hipRoof(5.6, 4.4, 1.5, 0.4), m.tile, ax, ay + 2.8, az, 0, yaw, 0);
    B.add(new THREE.SphereGeometry(0.2, 8, 6), lanterns, ax, ay + 2.5, az);
    halos.push(ax, ay + 2.5, az);
  }
  lampHalos(k, halos, 0xffd27a, 0.8);
  // The summit: a low wall round the levelled top, the shrine over the sacred footprint, and the bell
  // that every pilgrim rings once for each climb.
  const [px, pz] = K.peak;
  const y = K.peakTop;
  const [ex, ez] = sriPadaPath(1);
  const entry = Math.atan2(ex - px, ez - pz);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a - entry), Math.cos(a - entry))) < 0.35) continue;
    block(k, m.white, px + Math.sin(a) * 7.6, y - 0.4, pz + Math.cos(a) * 7.6, 2.1, 1.3, 0.45, a);
  }
  B.add(new THREE.CylinderGeometry(7.8, 7.8, 0.2, 32), m.stone, px, y + 0.02, pz);
  const sx = px - Math.sin(entry) * 2.6, sz = pz - Math.cos(entry) * 2.6;
  block(k, m.white, sx, y, sz, 4.6, 3, 3.6, entry);
  B.add(hipRoof(5.4, 4.4, 1.6, 0.4), m.tile, sx, y + 3, sz, 0, entry, 0);
  B.add(new THREE.ConeGeometry(0.25, 1.1, 8), m.gold, sx, y + 5.1, sz);
  B.add(BOX, m.gold, sx + Math.sin(entry) * 1.83, y + 1.3, sz + Math.cos(entry) * 1.83, 0, entry, 0, 1.4, 2.2, 0.06);
  const bx = px + Math.cos(entry) * 4.2, bz = pz - Math.sin(entry) * 4.2;
  for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.14, 0.14, 3.2, 6), m.timber, bx + Math.sin(entry) * s * 1.2, y + 1.6, bz + Math.cos(entry) * s * 1.2);
  B.add(BOX, m.timber, bx, y + 3.2, bz, 0, entry + Math.PI / 2, 0, 2.8, 0.2, 0.2);
  bell(B, k.mats.bronze, m.timber, bx, y + 1.6, bz, 0.7);
  // Strings of white prayer flags from the shrine roof to the wall.
  for (let i = 0; i < 6; i++) {
    const a = entry + 1 + i * 0.75;
    for (let j = 1; j < 6; j++) {
      const f = j / 6;
      const fx = sx + (px + Math.sin(a) * 7.4 - sx) * f, fz = sz + (pz + Math.cos(a) * 7.4 - sz) * f;
      B.add(BOX, j % 2 ? m.white : m.flowers[1], fx, y + 4.4 - f * 3 - Math.sin(f * Math.PI) * 0.4, fz, 0, a, 0, 0.3, 0.4, 0.02);
    }
  }
  k.avoid.push([px, pz, 14]);
  for (let t = 0; t <= 1; t += 0.04) {
    const [ax, az] = sriPadaPath(t);
    k.avoid.push([ax, az, 4]);
  }
  buildPilgrims(k, route);
}

/**
 * Pilgrims on the stairway, each carrying a lantern: some climbing, some
 * coming down, one InstancedMesh per part. They walk the path always; their
 * lanterns glow with the night like the posts.
 */
function buildPilgrims(k: ZoneKit, route: Route): void {
  const N = 40;
  const r = rng(4242);
  const robes = [0xf4f2ec, 0xf4f2ec, 0xe8e0c8, 0xd8c8a0, 0xc8321e];
  const body = new THREE.InstancedMesh(new THREE.ConeGeometry(0.36, 1.45, 8), toonUnique(0xffffff), N);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), toonUnique(0x8d5a3b), N);
  const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 5), nightLamps(k, 0xffe08a), N);
  const walkers: { s: number; dir: number; side: number; speed: number; phase: number }[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    walkers.push({ s: r() * route.length, dir: r() < 0.6 ? 1 : -1, side: (r() - 0.5) * 1.6, speed: 0.55 + r() * 0.35, phase: r() * TAU });
    body.setColorAt(i, c.set(robes[i % robes.length]));
  }
  for (const im of [body, head, lamp]) {
    im.frustumCulled = false;
    k.group.add(im);
  }
  body.castShadow = true;
  const p = new THREE.Vector3(), mx = new THREE.Matrix4();
  k.updaters.push((time, dt) => {
    walkers.forEach((w, i) => {
      w.s += w.dir * w.speed * dt;
      if (w.s > route.length - 6) { w.s = route.length - 6; w.dir = -1; }
      if (w.s < 1) { w.s = 1; w.dir = 1; }
      const yaw = route.at(w.s, p) + (w.dir < 0 ? Math.PI : 0);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const x = p.x + rx * w.side * w.dir, z = p.z + rz * w.side * w.dir;
      const y = ground(x, z) + Math.abs(Math.sin(time * 3.2 + w.phase)) * 0.05;
      body.setMatrixAt(i, mx.makeRotationY(yaw).setPosition(x, y + 0.72, z));
      head.setMatrixAt(i, mx.makeTranslation(x, y + 1.56, z));
      lamp.setMatrixAt(i, mx.makeTranslation(x + Math.sin(yaw) * 0.35 + rx * 0.3, y + 1.0 + Math.sin(time * 3.2 + w.phase) * 0.04, z + Math.cos(yaw) * 0.35 + rz * 0.3));
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
  });
}

// --- Peradeniya: the royal botanical garden -------------------------------------------------------------
function buildPeradeniya(k: ZoneKit, m: KMats): void {
  const [x, z] = K.garden;
  const y = ground(x, z);
  const B = k.batch;
  // The avenue of royal palms: two straight rows of tall grey columns crowned in green.
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) palm(k, m, x - 34 + i * 7.5, y, z + s * 5, 15, 300 + i * 2 + (s > 0 ? 1 : 0), true);
  // The great Javan fig: a vast low dome of a crown on a knot of trunks.
  const fx = x - 8, fz = z + 26;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    B.add(new THREE.CylinderGeometry(0.35, 0.55, 4.5, 8), m.timber, fx + Math.sin(a) * 1.2, y + 2.25, fz + Math.cos(a) * 1.2, Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15);
  }
  B.add(roughen(new THREE.SphereGeometry(1, 20, 12, 0, TAU, 0, Math.PI / 2), 0.08, 777, 0.06), m.leaf, fx, y + 3.6, fz, 0, 0, 0, 15, 5.5, 15);
  B.add(new THREE.CircleGeometry(15, 32), m.leaf, fx, y + 3.62, fz, Math.PI / 2, 0, 0);
  k.colliders.add({ kind: 'cyl', x: fx, z: fz, r: 2, y0: y - 1, y1: y + 4 });
  // The orchid house: an octagonal glasshouse with a white frame.
  const ox = x + 18, oz = z - 20;
  B.add(new THREE.CylinderGeometry(4.6, 4.6, 3.2, 8), m.glass, ox, y + 1.6, oz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    B.add(BOX, m.white, ox + Math.sin(a) * 4.3, y + 1.6, oz + Math.cos(a) * 4.3, 0, 0, 0, 0.18, 3.3, 0.18);
  }
  B.add(new THREE.ConeGeometry(5, 2.2, 8), m.glass, ox, y + 4.3, oz);
  B.add(new THREE.ConeGeometry(0.2, 0.9, 6), m.white, ox, y + 5.8, oz);
  k.colliders.add({ kind: 'cyl', x: ox, z: oz, r: 4.6, y0: y - 1, y1: y + 3.2 });
  // Flower beds round the lawn, and a bandstand.
  const r = rng(888);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU, d = 30;
    const bx = x + Math.sin(a) * d, bz = z + Math.cos(a) * d * 0.8;
    if (Math.abs(bz - z) < 8) continue;
    B.add(new THREE.CylinderGeometry(1.6, 1.6, 0.25, 12), m.earth, bx, ground(bx, bz) + 0.1, bz);
    for (let j = 0; j < 6; j++) B.add(new THREE.IcosahedronGeometry(0.28, 0), m.flowers[(i + j) % 4], bx + (r() - 0.5) * 2.2, ground(bx, bz) + 0.4, bz + (r() - 0.5) * 2.2);
  }
  const bx = x + 22, bz = z + 18;
  B.add(new THREE.CylinderGeometry(4, 4, 0.8, 8), m.stone, bx, y + 0.4, bz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(new THREE.CylinderGeometry(0.1, 0.1, 3, 6), m.white, bx + Math.sin(a) * 3.6, y + 2.3, bz + Math.cos(a) * 3.6);
  }
  B.add(new THREE.ConeGeometry(4.6, 1.8, 8), m.red, bx, y + 4.7, bz);
  k.colliders.add({ kind: 'cyl', x: bx, z: bz, r: 4, y0: y - 1, y1: y + 0.8 });
  k.avoid.push([x, z, 44]);
}

// --- The Lampless Glade: the Warden's arena -------------------------------------------------------------
function buildGlade(k: ZoneKit, m: KMats): void {
  const [x, z] = K.field;
  const y = ground(x, z);
  const B = k.batch;
  B.add(new THREE.CylinderGeometry(30, 30, 0.1, 48), m.dark, x, y + 0.05, z);
  // A ring of tall lamp stands, every one snuffed out and dribbling ink.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const px = x + Math.sin(a) * 33, pz = z + Math.cos(a) * 33, py = ground(px, pz);
    B.add(new THREE.CylinderGeometry(0.18, 0.3, 5, 6), m.dark, px, py + 2.5, pz);
    B.add(new THREE.CylinderGeometry(0.9, 0.5, 0.5, 8), m.dark, px, py + 5.2, pz);
    B.add(BOX, m.ink, px, py + 3, pz, 0, a, 0, 0.12, 4, 0.12);
    k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.35, y0: py - 1, y1: py + 5.4 });
  }
  // The great standing lamp at the centre, cold.
  B.add(new THREE.CylinderGeometry(0.5, 1.2, 1, 12), m.dark, x, y + 0.5, z);
  B.add(new THREE.CylinderGeometry(0.2, 0.3, 3, 8), m.dark, x, y + 2.5, z);
  B.add(new THREE.CylinderGeometry(1.6, 0.6, 0.6, 12), m.dark, x, y + 4.2, z);
  k.colliders.add({ kind: 'cyl', x, z, r: 1.2, y0: y - 1, y1: y + 4.5 });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, d = 8 + (i % 3) * 6;
    B.add(new THREE.CylinderGeometry(1.2 + (i % 2), 1.2 + (i % 2), 0.04, 14), m.ink, x + Math.sin(a) * d, y + 0.12, z + Math.cos(a) * d);
  }
  k.avoid.push([x, z, 40]);
}

// --- The Perahera after dark: the procession walking its loop round the lake ----------------------------
function buildNightPerahera(k: ZoneKit): void {
  const parade = new PeraheraParade();
  const route = new Route(K.perahera, true);
  parade.group.visible = false;
  k.group.add(parade.group);
  let s = 0;
  k.updaters.push((_time, dt) => {
    // Out after dusk, unless the festival's own procession is on the streets.
    const show = k.palette.night > 0.45 && !peraheraState.festival;
    parade.group.visible = show;
    if (!show) return;
    s += dt * 1.2;
    parade.update(dt, route, s);
  });
}

function buildHorizon(k: ZoneKit): void {
  // The Knuckles range to the east, the Hatton hills to the west and blue ridges all round.
  const ranges: [number, number, number, number, number][] = [[620, 120, 120, 480, 131], [520, -420, 90, 420, 132], [-620, -160, 110, 460, 133], [-480, 520, 95, 420, 134], [140, 640, 80, 440, 135], [-120, -640, 70, 420, 136]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.4, h, seed, 5), k.mats.far(seed % 2 ? 0x3a5a4a : 0x4a5a6a, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
}
