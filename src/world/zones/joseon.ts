import * as THREE from 'three';
import { terrainHeight, JOSEON, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { lathe, massif, roughen, roundArchWall } from './shapes';
import { eaveRoof, pavilion, ridge, stoneLantern } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface JMats {
  red: THREE.MeshToonMaterial; green: THREE.MeshToonMaterial; plaster: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial;
  tileDark: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial; granite: THREE.MeshToonMaterial; granitePale: THREE.MeshToonMaterial; dolmen: THREE.MeshToonMaterial;
  brick: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial; bronze: THREE.MeshToonMaterial; water: THREE.MeshToonMaterial;
}

function mats(k: ZoneKit): JMats {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    red: t(0xb8321e, 0.06), green: t(0x2f7a5a, 0.06), plaster: t(0xefe8dc, 0.12), tile: t(0x3c4046, 0.15), tileDark: t(0x2a2e34, 0.12),
    wood: t(0x6a3a1e, 0.08), granite: t(0xb4aea2, 0.3), granitePale: t(0xd2ccc0, 0.3), dolmen: t(0x8c8a82, 0.35), brick: t(0x3a3a3c, 0.2), gold: k.mats.gold,
    bronze: k.mats.bronze, water: k.mats.water,
  };
}

const hall = (m: JMats): { plinth: THREE.Material; post: THREE.Material; roof: THREE.Material; trim: THREE.Material } => ({ plinth: m.granite, post: m.red, roof: m.tile, trim: m.green });

/**
 * Joseon Valley (README §12.7): Gyeongbok Palace behind the Gate of Light,
 * a Buddha-land temple on stone terraces with its twin pagodas, the
 * fortress wall of Hwaseong, the Cheomseongdae star tower, a dolmen field,
 * stone bridges over the Han and the Seorak peaks on the horizon.
 */
export function buildJoseon(k: ZoneKit): void {
  const m = mats(k);
  buildPalace(k, m);
  buildTemple(k, m);
  buildFortress(k, m);
  buildObservatory(k, m);
  buildDolmens(k, m);
  buildBridges(k, m);
  buildRoadside(k, m);
  buildHorizon(k);
}

/** A walled enclosure side made of granite blocks with a tile coping. */
function wallRun(k: ZoneKit, m: JMats, x0: number, z0: number, x1: number, z1: number, y: number, h = 3.2): void {
  const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  k.batch.add(BOX, m.granite, x, y + 0.6, z, 0, yaw, 0, len, 1.2, 1);
  k.batch.add(BOX, m.plaster, x, y + 1.2 + (h - 1.2) / 2, z, 0, yaw, 0, len, h - 1.2, 0.8);
  k.batch.add(eaveRoof(len, 0.8, 0.5, 0.45, 0.08, 2), m.tile, x, y + h, z, 0, yaw, 0);
  k.colliders.add({ kind: 'box', x, z, hx: len / 2, hz: 0.5, yaw, y0: y - 2, y1: y + h });
}

// --- Gyeongbok Palace ------------------------------------------------------------------------------
function buildPalace(k: ZoneKit, m: JMats): void {
  const [px, pz] = JOSEON.palace;
  const g = 4;
  const B = k.batch;
  const HX = 44, HZ = 56;
  // The outer wall with gaps for the gates (south: the Gate of Light; north and side gates).
  const gap = 5;
  wallRun(k, m, px - HX, pz - HZ, px - 7, pz - HZ, g);
  wallRun(k, m, px + 7, pz - HZ, px + HX, pz - HZ, g);
  wallRun(k, m, px - HX, pz + HZ, px - gap, pz + HZ, g);
  wallRun(k, m, px + gap, pz + HZ, px + HX, pz + HZ, g);
  for (const s of [-1, 1]) {
    wallRun(k, m, px + s * HX, pz - HZ, px + s * HX, pz - gap, g);
    wallRun(k, m, px + s * HX, pz + gap, px + s * HX, pz + HZ, g);
  }
  // Gwanghwamun, the Gate of Light: three arched tunnels under a two-tier pavilion.
  const gz = pz - HZ;
  B.add(roundArchWall(16, 7, 6, [{ x: -4.5, half: 1.6, spring: 3.6 }, { x: 0, half: 2, spring: 4 }, { x: 4.5, half: 1.6, spring: 3.6 }]), m.granite, px, g - 0.5, gz, 0, 0, 0);
  for (const lx of [-7, -2.25, 2.25, 7]) k.colliders.add({ kind: 'box', x: px + lx, z: gz, hx: lx === -7 || lx === 7 ? 1 : 0.5, hz: 3, yaw: 0, y0: g - 2, y1: g + 6.5 });
  pavilion(B, hall(m), px, g + 6.4, gz, 0, 12, 4.4, 2.8, { tiers: 2, plinth: 0.2, lift: 1.2 });
  // Haechi, the fire-eating guardian beasts, before the gate.
  for (const s of [-1, 1]) {
    const hx = px + s * 9, hz = gz - 6;
    B.add(BOX, m.granite, hx, g + 0.7, hz, 0, 0, 0, 1.6, 1.4, 1.6);
    B.add(new THREE.SphereGeometry(0.9, 10, 8), m.granitePale, hx, g + 2.1, hz, 0, 0, 0, 0.9, 1.1, 1.4);
    B.add(new THREE.SphereGeometry(0.55, 8, 6), m.granitePale, hx, g + 3.1, hz - 0.5);
    k.colliders.add({ kind: 'box', x: hx, z: hz, hx: 0.8, hz: 0.8, yaw: 0, y0: g - 1, y1: g + 3.2 });
  }
  // Heungnyemun: the inner gate.
  const iz = pz - 26;
  wallRun(k, m, px - 26, iz, px - 5, iz, g, 3.6);
  wallRun(k, m, px + 5, iz, px + 26, iz, g, 3.6);
  pavilion(B, hall(m), px, g, iz, 0, 9, 4, 4.2, { tiers: 1, plinth: 0.4, lift: 1.2 });
  for (const s of [-1, 1]) k.colliders.add({ kind: 'cyl', x: px + s * 4.5, z: iz, r: 0.4, y0: g - 1, y1: g + 4.6 });
  // Rank stones (pumgyeseok) in two rows up the courtyard.
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const x = px + s * 4, z = iz + 6 + i * 2.4;
    B.add(BOX, m.granitePale, x, g + 0.4, z, 0, 0, 0, 0.5, 0.8, 0.5);
  }
  // Geunjeongjeon: the throne hall on its two-tier stone terrace with balustrades.
  const tz = pz + 14;
  const T1 = 1.2, T2 = 1.2;
  B.add(BOX, m.granite, px, g + T1 / 2, tz, 0, 0, 0, 36, T1, 28);
  B.add(BOX, m.granite, px, g + T1 + T2 / 2, tz + 1, 0, 0, 0, 30, T2, 22);
  for (const [w, d, y] of [[36, 28, g + T1], [30, 22, g + T1 + T2]] as const) {
    for (let i = -Math.floor(w / 4); i <= Math.floor(w / 4); i++) for (const s of [-1, 1]) B.add(BOX, m.granitePale, px + i * 2, y + 0.45, tz + (y > g + T1 ? 1 : 0) + s * d / 2, 0, 0, 0, 0.25, 0.9, 0.25);
    for (const s of [-1, 1]) B.add(BOX, m.granitePale, px, y + 0.85, tz + (y > g + T1 ? 1 : 0) + s * d / 2, 0, 0, 0, w, 0.12, 0.18);
  }
  k.colliders.add({ kind: 'box', x: px, z: tz, hx: 18, hz: 14, yaw: 0, y0: g - 2, y1: g + T1 });
  k.colliders.add({ kind: 'box', x: px, z: tz + 1, hx: 15, hz: 11, yaw: 0, y0: g - 2, y1: g + T1 + T2 });
  // The central stairs up the terraces.
  for (let i = 0; i < 6; i++) B.add(BOX, m.granitePale, px, g + 0.2 + i * 0.4, tz - 14 - 1.6 + i * 0.55, 0, 0, 0, 5, 0.4, 0.6);
  const hy = g + T1 + T2;
  B.add(BOX, m.plaster, px, hy + 4, tz + 2, 0, 0, 0, 22, 8, 13);
  for (let i = -4; i <= 4; i++) B.add(BOX, m.red, px + i * 2.7, hy + 4, tz - 4.6, 0, 0, 0, 0.6, 8, 0.6);
  for (let i = -3; i <= 3; i++) B.add(BOX, m.green, px + i * 2.7 + 1.35, hy + 4.2, tz - 4.55, 0, 0, 0, 2, 5.6, 0.1);
  B.add(BOX, m.green, px, hy + 8.2, tz + 2, 0, 0, 0, 23, 0.8, 14);
  B.add(eaveRoof(22, 13, 2.6, 2.8, 1.5), m.tile, px, hy + 8.4, tz + 2);
  B.add(BOX, m.plaster, px, hy + 11.4, tz + 2, 0, 0, 0, 17, 2.6, 9);
  B.add(BOX, m.green, px, hy + 12.8, tz + 2, 0, 0, 0, 18, 0.6, 10);
  B.add(eaveRoof(17, 9, 4.4, 2.6, 1.6), m.tile, px, hy + 13, tz + 2);
  ridge(B, m.tileDark, px, hy + 17.4, tz + 2, 0, 9, 0.7);
  k.colliders.add({ kind: 'box', x: px, z: tz + 2, hx: 11, hz: 6.5, yaw: 0, y0: hy - 1, y1: hy + 8 });
  // Gyeonghoeru: a banquet pavilion on forty-eight stone pillars over a square pond to the west.
  const lx = px - 30, lz = pz + 30;
  B.add(BOX, m.water, lx, g - 0.25, lz, 0, 0, 0, 22, 0.1, 22);
  B.add(BOX, m.granite, lx, g - 0.6, lz, 0, 0, 0, 23, 0.8, 23);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const x = lx - 6 + i * 2.4, z = lz - 3.6 + j * 2.4;
    B.add(BOX, m.granitePale, x, g + 1.6, z, 0, 0, 0, 0.6, 3.2, 0.6);
    k.colliders.add({ kind: 'box', x, z, hx: 0.3, hz: 0.3, yaw: 0, y0: g - 1, y1: g + 3.2 });
  }
  B.add(BOX, m.wood, lx, g + 3.4, lz, 0, 0, 0, 14, 0.4, 9);
  k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 7, hz: 4.5, yaw: 0, y0: g + 3.2, y1: g + 3.6 });
  pavilion(B, hall(m), lx, g + 3.6, lz, 0, 12, 7, 3, { tiers: 1, plinth: 0.1, lift: 1.3 });
  // A bridge from the courtyard to the pavilion floor.
  B.add(BOX, m.granitePale, lx + 9.5, g + 1.8, lz, 0.32, Math.PI / 2, 0, 2, 0.3, 6);
  k.avoid.push([px, pz, 72]);
}

// --- Temple of the Buddha Land ----------------------------------------------------------------------------
function buildTemple(k: ZoneKit, m: JMats): void {
  const [tx, tz] = JOSEON.temple;
  const top = JOSEON.templeTop;
  const B = k.batch;
  // The great stone terrace wall facing south, built of natural boulders and dressed stone.
  const front = tz - 28;
  const base = terrainHeight(tx, front - 6);
  const wallH = top - base + 0.4;
  B.add(BOX, m.granite, tx, base + wallH / 2 - 1, front, 0, 0, 0, 52, wallH + 2, 2.4);
  for (let i = -12; i <= 12; i++) B.add(BOX, m.granitePale, tx + i * 2.1, base + wallH * 0.45, front - 1.25, 0, 0, 0, 0.3, wallH * 0.9, 0.1);
  k.colliders.add({ kind: 'box', x: tx, z: front, hx: 26, hz: 1.2, yaw: 0, y0: base - 3, y1: top + 0.4 });
  // Blue Cloud and White Cloud: a double stone stairway climbing to the Mauve Mist Gate.
  const steps = Math.max(8, Math.round(wallH / 0.4));
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const y = base + t * wallH, z = front - 9 + t * 8;
    B.add(BOX, m.granitePale, tx, y + 0.2, z, 0, 0, 0, 4.4, 0.4, 0.9);
    k.colliders.add({ kind: 'box', x: tx, z, hx: 2.2, hz: 0.45, yaw: 0, y0: y - 1.2, y1: y + 0.4 });
  }
  for (const s of [-1, 1]) B.add(BOX, m.granite, tx + s * 2.4, base + wallH / 2, front - 5, -Math.atan2(wallH, 8), 0, 0, 0.4, 0.6, Math.hypot(wallH, 8));
  // An arch under the stairs (the cloud bridge).
  B.add(roundArchWall(6, wallH * 0.6, 2, [{ x: 0, half: 1.4, spring: wallH * 0.3 }]), m.granite, tx, base - 0.3, front - 7, 0, 0, 0);
  // The gate at the top and the corridors (hoerang) round the courtyard.
  pavilion(B, hall(m), tx, top, front + 3, 0, 8, 4, 3.4, { lift: 1.3, plinth: 0.3 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = tx + s * (8 + i * 3), z = front + 3;
    B.add(BOX, m.red, x, top + 1.5, z, 0, 0, 0, 0.3, 3, 0.3);
    B.add(eaveRoof(3, 2.4, 0.9, 0.8, 0.4, 2), m.tile, x, top + 3, z);
    k.colliders.add({ kind: 'box', x, z, hx: 1.5, hz: 1.2, yaw: 0, y0: top + 2.6, y1: top + 3.3 });
  }
  // Daeungjeon: the main Buddha hall.
  const hz = tz + 12;
  B.add(BOX, m.granite, tx, top + 0.6, hz, 0, 0, 0, 18, 1.2, 13);
  B.add(BOX, m.plaster, tx, top + 4.2, hz, 0, 0, 0, 14, 6, 9);
  for (let i = -3; i <= 3; i++) B.add(BOX, m.red, tx + i * 2.3, top + 4.2, hz - 4.6, 0, 0, 0, 0.5, 6, 0.5);
  for (let i = -2; i <= 2; i++) B.add(BOX, m.green, tx + i * 2.3 + 1.15, top + 4, hz - 4.55, 0, 0, 0, 1.6, 4.2, 0.1);
  B.add(BOX, m.green, tx, top + 7.4, hz, 0, 0, 0, 15, 0.8, 10);
  B.add(eaveRoof(14, 9, 4, 2.6, 1.6), m.tile, tx, top + 7.6, hz);
  ridge(B, m.tileDark, tx, top + 11.6, hz, 0, 5, 0.7);
  k.colliders.add({ kind: 'box', x: tx, z: hz, hx: 9, hz: 6.5, yaw: 0, y0: top - 2, y1: top + 7.4 });
  // Seokgatap: the plain three-storey stone pagoda (west).
  const sx = tx - 8, sz = tz - 4;
  B.add(BOX, m.granitePale, sx, top + 0.6, sz, 0, 0, 0, 5, 1.2, 5);
  B.add(BOX, m.granitePale, sx, top + 1.8, sz, 0, 0, 0, 4, 1.2, 4);
  let y = top + 2.4;
  for (let i = 0; i < 3; i++) {
    const s = 2.4 - i * 0.4, h = i === 0 ? 1.8 : 0.9;
    B.add(BOX, m.granitePale, sx, y + h / 2, sz, 0, 0, 0, s, h, s);
    y += h;
    B.add(eaveRoof(s + 0.4, s + 0.4, 0.5, 0.7, 0.2, 4), m.granitePale, sx, y, sz);
    y += 0.5;
  }
  B.add(CYL, m.granite, sx, y + 1, sz, 0, 0, 0, 0.25, 2, 0.25);
  k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 2.5, hz: 2.5, yaw: 0, y0: top - 1, y1: y });
  // Dabotap: the ornate pagoda of many treasures (east): stairs, a pillared hall, an octagonal railing, lotus stones.
  const dx = tx + 8, dz = tz - 4;
  B.add(BOX, m.granitePale, dx, top + 0.7, dz, 0, 0, 0, 5.4, 1.4, 5.4);
  for (const [px, pz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) B.add(BOX, m.granitePale, dx + px * 1.6, top + 2.4, dz + pz * 1.6, 0, 0, 0, 0.5, 2, 0.5);
  B.add(BOX, m.granitePale, dx, top + 3.55, dz, 0, 0, 0, 4.6, 0.3, 4.6);
  B.add(new THREE.CylinderGeometry(1.8, 1.8, 0.9, 8, 1, true), m.granitePale, dx, top + 4.2, dz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    B.add(BOX, m.granitePale, dx + Math.sin(a) * 1.8, top + 4.3, dz + Math.cos(a) * 1.8, 0, a, 0, 0.15, 1.1, 0.15);
  }
  B.add(new THREE.CylinderGeometry(1.1, 1.3, 1.4, 8), m.granitePale, dx, top + 4.4, dz);
  B.add(new THREE.CylinderGeometry(1.5, 0.9, 0.5, 8), m.granitePale, dx, top + 5.4, dz);
  B.add(new THREE.CylinderGeometry(0.9, 1.6, 0.4, 8), m.granitePale, dx, top + 5.85, dz);
  B.add(CYL, m.granite, dx, top + 7, dz, 0, 0, 0, 0.25, 2.2, 0.25);
  k.colliders.add({ kind: 'box', x: dx, z: dz, hx: 2.7, hz: 2.7, yaw: 0, y0: top - 1, y1: top + 5.8 });
  stoneLantern(B, m.granitePale, k.mats.glow, tx, top, tz + 2, 1.4);
  k.avoid.push([tx, tz, 46]);
}

// --- Hwaseong Fortress ----------------------------------------------------------------------------------
function buildFortress(k: ZoneKit, m: JMats): void {
  const [fx, fz] = JOSEON.fortress;
  const g = 6;
  const B = k.batch;
  const R = 50, H = 6;
  const gates = [Math.PI * 1.5, Math.PI / 2];
  const segs = 48;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU, am = (a0 + a1) / 2;
    if (gates.some((ga) => Math.abs(am - ga) < 0.1)) continue;
    const len = R * (a1 - a0) + 0.3;
    const x = fx + Math.sin(am) * R, z = fz + Math.cos(am) * R, yaw = am + Math.PI / 2;
    B.add(BOX, m.granite, x, g + H / 2 - 0.5, z, 0, yaw, 0, 3, H + 1, len);
    // The dark brick parapet (yeojang) with gun loops.
    for (const c of [-0.3, 0.3]) {
      const ox = x + Math.sin(am) * 1.3, oz = z + Math.cos(am) * 1.3;
      B.add(BOX, m.brick, ox + Math.cos(am) * c * len, g + H + 0.6, oz - Math.sin(am) * c * len, 0, yaw, 0, 0.5, 1.2, len * 0.38);
    }
    k.colliders.add({ kind: 'box', x, z, hx: 1.5, hz: len / 2, yaw, y0: g - 2, y1: g + H });
    if (i % 8 === 4) {
      // A watchtower pavilion on the wall walk.
      pavilion(B, hall(m), x, g + H, z, am, 4, 3.6, 2.6, { plinth: 0.2, lift: 1.3 });
    }
  }
  // Gates: an arched stone base, a two-tier pavilion, and a half-moon wall (ongseong) guarding the front.
  for (const ga of gates) {
    const gx = fx + Math.sin(ga) * R, gz = fz + Math.cos(ga) * R;
    B.add(roundArchWall(12, H + 1, 6, [{ x: 0, half: 2.2, spring: 4 }]), m.granite, gx, g - 0.5, gz, 0, ga, 0);
    for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: gx + Math.cos(ga) * s * 4.3, z: gz - Math.sin(ga) * s * 4.3, hx: 1.8, hz: 3, yaw: ga, y0: g - 2, y1: g + H });
    pavilion(B, hall(m), gx, g + H, gz, ga, 9, 4, 2.8, { tiers: 2, plinth: 0.2, lift: 1.3 });
    const R2 = 11;
    for (let j = 0; j < 9; j++) {
      const t = -Math.PI * 0.42 + (j / 8) * Math.PI * 0.84;
      if (Math.abs(t) < 0.18) continue;
      const ox = gx + Math.sin(ga) * (R2 * Math.cos(t) * 0.8) + Math.cos(ga) * R2 * Math.sin(t);
      const oz = gz + Math.cos(ga) * (R2 * Math.cos(t) * 0.8) - Math.sin(ga) * R2 * Math.sin(t);
      B.add(BOX, m.granite, ox, g + 2, oz, 0, ga + t, 0, 4.2, 4, 1.8);
      B.add(BOX, m.brick, ox, g + 4.5, oz, 0, ga + t, 0, 4.2, 1, 0.5);
      k.colliders.add({ kind: 'box', x: ox, z: oz, hx: 2.1, hz: 0.9, yaw: ga + t, y0: g - 2, y1: g + 4 });
    }
  }
  // The beacon tower (bongdon) with its five chimneys, and a tall brick lookout (gongsimdon).
  const bx = fx + 30, bz = fz + 30;
  B.add(new THREE.CylinderGeometry(4, 5, 7, 12), m.brick, bx, g + 3.5, bz);
  for (let i = 0; i < 5; i++) B.add(new THREE.CylinderGeometry(0.5, 0.7, 2.4, 8), m.brick, bx - 2.4 + i * 1.2, g + 8.2, bz);
  k.colliders.add({ kind: 'cyl', x: bx, z: bz, r: 5, y0: g - 2, y1: g + 7 });
  const lx = fx - 28, lz = fz + 32;
  B.add(new THREE.CylinderGeometry(3, 3.8, 12, 10), m.brick, lx, g + 6, lz);
  pavilion(B, hall(m), lx, g + 12, lz, 0, 3, 3, 2.2, { plinth: 0.1, lift: 1.3 });
  k.colliders.add({ kind: 'cyl', x: lx, z: lz, r: 3.8, y0: g - 2, y1: g + 12 });
  k.avoid.push([fx, fz, R + 14]);
}

// --- Cheomseongdae -------------------------------------------------------------------------------------------
function buildObservatory(k: ZoneKit, m: JMats): void {
  const [ox, oz] = JOSEON.observatory;
  const g = 3;
  const B = k.batch;
  B.add(BOX, m.granite, ox, g + 0.4, oz, 0, 0, 0, 6, 0.8, 6);
  // 27 courses of stone curving like a bottle: wide at the base, waisted, flaring at the shoulder.
  const prof: [number, number][] = [[2.8, 0], [2.6, 2], [2.25, 4], [1.9, 6], [1.72, 7.6], [1.7, 9]];
  B.add(roughen(lathe(prof, 24), 0.05, 7, 0.01), m.granitePale, ox, g + 0.8, oz);
  for (let i = 1; i < 27; i++) {
    const y = (i / 27) * 9;
    let r = 2.8;
    for (let j = 1; j < prof.length; j++) if (y <= prof[j][1]) { const t = (y - prof[j - 1][1]) / (prof[j][1] - prof[j - 1][1]); r = prof[j - 1][0] + (prof[j][0] - prof[j - 1][0]) * t; break; }
    B.add(new THREE.TorusGeometry(r + 0.02, 0.03, 4, 24), m.granite, ox, g + 0.8 + y, oz, Math.PI / 2, 0, 0);
  }
  B.add(BOX, m.tileDark, ox, g + 5.2, oz - 1.95, 0, 0, 0, 1, 1, 0.3);
  // The square crown: two frames of long stones laid crosswise.
  for (const [yy, rot] of [[g + 10, 0], [g + 10.5, Math.PI / 2]] as const) for (const s of [-1, 1]) B.add(BOX, m.granitePale, ox + (rot ? 0 : s * 1.6), yy, oz + (rot ? s * 1.6 : 0), 0, rot, 0, 0.4, 0.45, 3.6);
  k.colliders.add({ kind: 'cyl', x: ox, z: oz, r: 2.6, y0: g - 1, y1: g + 10.7 });
  k.avoid.push([ox, oz, 8]);
}

// --- Dolmens -----------------------------------------------------------------------------------------------
function buildDolmens(k: ZoneKit, m: JMats): void {
  const [dx, dz] = JOSEON.dolmens;
  const r = rng(3000);
  for (let i = 0; i < 16; i++) {
    const a = randRange(r, 0, TAU), d = Math.sqrt(r()) * 30;
    const x = dx + Math.sin(a) * d, z = dz + Math.cos(a) * d, y = terrainHeight(x, z);
    const table = i % 3 === 0;
    const cw = randRange(r, 3, 5.5), cd = randRange(r, 2.4, 4), ct = randRange(r, 0.6, 1.1);
    const yaw = randRange(r, 0, Math.PI);
    if (table) {
      // Northern table dolmen: two slab walls and a capstone on top.
      for (const s of [-1, 1]) {
        k.batch.add(roughen(new THREE.BoxGeometry(cw * 0.7, 2, 0.5, 4, 3, 1), 0.12, i * 7 + s, 0.02), m.dolmen, x + Math.cos(yaw) * s * cd * 0.3, y + 1, z - Math.sin(yaw) * s * cd * 0.3, 0, yaw + Math.PI / 2, 0);
      }
      k.batch.add(roughen(new THREE.BoxGeometry(cw, ct, cd, 5, 2, 4), 0.24, i * 7 + 3, 0.04), m.dolmen, x, y + 2 + ct / 2, z, 0, yaw, 0);
      k.colliders.add({ kind: 'box', x, z, hx: cw / 2, hz: cd / 2, yaw, y0: y + 1.8, y1: y + 2 + ct });
      for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: x + Math.cos(yaw) * s * cd * 0.3, z: z - Math.sin(yaw) * s * cd * 0.3, hx: 0.3, hz: cw * 0.35, yaw: yaw + Math.PI / 2, y0: y - 1, y1: y + 2 });
    } else {
      // Southern go-board dolmen: a great capstone on low supporting stones.
      for (let j = 0; j < 4; j++) k.batch.add(new THREE.DodecahedronGeometry(0.45, 0), m.dolmen, x + randRange(r, -cw * 0.3, cw * 0.3), y + 0.3, z + randRange(r, -cd * 0.3, cd * 0.3));
      k.batch.add(roughen(new THREE.BoxGeometry(cw, ct * 1.3, cd, 5, 2, 4), 0.28, i * 7 + 5, 0.05), m.dolmen, x, y + 0.7 + ct * 0.65, z, 0, yaw, 0);
      k.colliders.add({ kind: 'box', x, z, hx: cw / 2, hz: cd / 2, yaw, y0: y - 1, y1: y + 0.7 + ct * 1.3 });
    }
  }
  k.avoid.push([dx, dz, 34]);
}

// --- Bridges over the Han -------------------------------------------------------------------------------------
function buildBridges(k: ZoneKit, m: JMats): void {
  // Where the roads cross the river: a granite arch bridge on stone piers.
  const riverX = (z: number): number => JOSEON.riverX + JOSEON.riverAmp * Math.sin(z * JOSEON.riverFreq);
  for (const [z, deck] of [[-80, 3], [104, 3.2]] as const) {
    const rx = riverX(z);
    const len = 48, n = 6, span = len / n;
    for (let i = 0; i <= n; i++) {
      const x = rx - len / 2 + i * span;
      const ground = terrainHeight(x, z) - 1;
      const h = deck - ground;
      k.batch.add(BOX, m.granite, x, ground + h / 2, z, 0, 0, 0, 1.6, h, 4.2);
      k.colliders.add({ kind: 'box', x, z, hx: 0.8, hz: 2.1, yaw: 0, y0: ground - 1, y1: deck });
    }
    k.batch.add(BOX, m.granitePale, rx, deck - 0.3, z, 0, 0, 0, len + 2, 0.6, 4.4);
    for (const s of [-1, 1]) for (let i = -12; i <= 12; i++) k.batch.add(BOX, m.granitePale, rx + i * 2, deck + 0.45, z + s * 2.05, 0, 0, 0, 0.25, 0.9, 0.25);
    for (const s of [-1, 1]) k.batch.add(BOX, m.granitePale, rx, deck + 0.85, z + s * 2.05, 0, 0, 0, len + 2, 0.12, 0.2);
    k.colliders.add({ kind: 'box', x: rx, z, hx: len / 2 + 1, hz: 2.2, yaw: 0, y0: deck - 1.5, y1: deck });
    for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: rx, z: z + s * 2.05, hx: len / 2 + 1, hz: 0.12, yaw: 0, y0: deck, y1: deck + 0.9 });
    // Ramps down to the banks.
    for (const s of [-1, 1]) {
      const ex = rx + s * (len / 2 + 5);
      const ey = terrainHeight(ex, z);
      const dy = deck - ey;
      k.batch.add(BOX, m.granitePale, rx + s * (len / 2 + 2.5), (deck + ey) / 2 - 0.3, z, 0, 0, -s * Math.atan2(dy, 6), Math.hypot(6, dy), 0.6, 4.4);
    }
  }
}

// --- Roadside: jangseung guardian poles and sotdae bird poles ---------------------------------------------------
function buildRoadside(k: ZoneKit, m: JMats): void {
  for (const [x, z, yaw] of [[-8, -150, 0], [8, -150, 0], [-196, -46, 1.4], [-200, -36, 1.4], [140, -136, -1.4], [146, -146, -1.4]] as const) {
    const y = terrainHeight(x, z);
    // A carved wooden guardian with a grinning face and a tall hat.
    k.batch.add(new THREE.CylinderGeometry(0.32, 0.38, 3.4, 8), m.wood, x, y + 1.7, z);
    k.batch.add(new THREE.SphereGeometry(0.48, 10, 8), m.wood, x, y + 3.5, z);
    k.batch.add(new THREE.CylinderGeometry(0.35, 0.45, 0.8, 8), m.tileDark, x, y + 4.2, z);
    k.batch.add(BOX, m.red, x + Math.sin(yaw) * 0.42, y + 3.5, z + Math.cos(yaw) * 0.42, 0, yaw, 0, 0.5, 0.12, 0.06);
    k.batch.add(BOX, m.plaster, x + Math.sin(yaw) * 0.45, y + 3.25, z + Math.cos(yaw) * 0.45, 0, yaw, 0, 0.4, 0.1, 0.05);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.4, y0: y - 1, y1: y + 4.5 });
  }
  for (const [x, z] of [[20, -120], [-160, -70], [30, 60]] as const) {
    const y = terrainHeight(x, z);
    k.batch.add(CYL, m.wood, x, y + 3, z, 0, 0, 0, 0.12, 6, 0.12);
    k.batch.add(new THREE.ConeGeometry(0.2, 0.7, 6), m.wood, x, y + 6.2, z, 0, 0, Math.PI / 2);
  }
}

// --- Horizon: the Seorak peaks and the northern mountains -------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number, number][] = [[560, 60, 170, 320, 31, 0xc8c2b8], [480, 380, 150, 300, 32, 0xb8b2a8], [460, -330, 130, 280, 33, 0xb8b2a8], [0, 540, 120, 320, 34, 0x5a6a5a], [-460, 360, 110, 280, 35, 0x5a6a5a], [-520, -120, 90, 260, 36, 0x6a7468], [-160, -540, 90, 260, 37, 0x6a7468]];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.45, h, seed, 6), k.mats.far(col, 0.45), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  // Ulsanbawi: a sheer granite wall standing out against the sky.
  const ux = 560 * HORIZON_SCALE, uz = -60 * HORIZON_SCALE;
  k.farBatch.add(roughen(new THREE.BoxGeometry(160, 120, 40, 8, 6, 2), 6, 9, 0.2), k.mats.far(0xe0dad0, 0.4), ux, 40, uz, 0, 0.3, 0);
}
