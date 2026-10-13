import * as THREE from 'three';
import { terrainHeight, WONDERS, HORIZON_SCALE, PLAY_RADIUS } from '../../../shared/terrain';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { roundArchWall, pointedArchWall, lathe, onionDome, roughen, massif, beam } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);

/**
 * Atlas of Wonders: stylised, procedurally built tributes to world
 * landmarks — the Colosseum (boss arena), Taj Mahal, El Castillo at Chichen
 * Itza (walkable), the Great Wall, Petra's Treasury, and on the horizon
 * Machu Picchu and a redeemer statue on its peak.
 */
export function buildWonders(k: ZoneKit): void {
  buildColosseum(k);
  buildTaj(k);
  buildCastillo(k);
  buildGreatWall(k);
  buildPetra(k);
  buildHorizon(k);
}

// --- Colosseum ----------------------------------------------------------------------------------
function buildColosseum(k: ZoneKit): void {
  const [cx, cz] = WONDERS.colosseum;
  const m = k.mats;
  const y0 = 1.4;
  const A = 48, B = 40; // semi-axes of the outer wall
  const bays = 56;
  const tierH = 8;
  const ellipse = (t: number, s: number): [number, number] => [cx + Math.cos(t) * A * s, cz + Math.sin(t) * B * s];
  for (let i = 0; i < bays; i++) {
    const t0 = (i / bays) * TAU, t1 = ((i + 1) / bays) * TAU;
    const [xa, za] = ellipse(t0, 1);
    const [xb, zb] = ellipse(t1, 1);
    const xm = (xa + xb) / 2, zm = (za + zb) / 2;
    const len = Math.hypot(xb - xa, zb - za);
    const yaw = Math.atan2(xb - xa, zb - za) - Math.PI / 2;
    // The south-west flank is ruined: only two tiers remain, stepping down.
    const ang = ((t0 / TAU) * 360 + 360) % 360;
    const ruined = ang > 120 && ang < 200;
    const tiers = ruined ? (ang > 140 && ang < 180 ? 2 : 3) : 4;
    const entrance = i % 14 === 0;
    for (let tier = 0; tier < tiers; tier++) {
      const top = tier === 3;
      const h = top ? 5 : tierH;
      const wall = top
        ? roundArchWall(len + 0.05, h, 2.4, [{ x: 0, half: 0.7, spring: 1.6, y: 1.6 }])
        : roundArchWall(len + 0.05, h, 2.4, [{ x: 0, half: len * 0.3, spring: h * 0.5 }]);
      k.batch.add(wall, m.sandstone, xm, y0 + tier * tierH, zm, 0, yaw, 0);
      // Engaged half-columns and cornices give each tier its order.
      if (!top) {
        k.batch.add(CYL, m.marble, xa, y0 + tier * tierH + h / 2, za, 0, 0, 0, 0.9, h, 0.9);
        k.batch.add(BOX, m.marble, xm, y0 + tier * tierH + h - 0.3, zm, 0, yaw, 0, len + 0.3, 0.6, 2.9);
      }
    }
    // Inner wall and seating ring.
    const [ia, iza] = ellipse(t0, 0.8);
    const [ib, izb] = ellipse(t1, 0.8);
    const ilen = Math.hypot(ib - ia, izb - iza);
    k.batch.add(roundArchWall(ilen + 0.05, 14, 2, [{ x: 0, half: ilen * 0.28, spring: 5 }]), m.sandstone, (ia + ib) / 2, y0, (iza + izb) / 2, 0, yaw, 0);
    if (!entrance) k.colliders.add({ kind: 'box', x: xm, z: zm, hx: len / 2 + 0.2, hz: 1.4, yaw, y0: -5, y1: y0 + 30 });
  }
  // Stepped cavea (seating) between arena and inner wall.
  const cavea = lathe([[0.6, 0], [0.6, 3], [0.64, 3], [0.64, 5.5], [0.68, 5.5], [0.68, 8], [0.72, 8], [0.72, 10.5], [0.76, 10.5], [0.76, 13]], 64);
  const seatMat = k.palette.blend(m.sandstone.clone(), 0xcfa58a, 'stone', 0.3);
  seatMat.side = THREE.DoubleSide;
  k.batch.add(cavea, seatMat, cx, y0, cz, 0, 0, 0, A, 1, B);
  // Sand arena floor and the hypogeum's exposed cells.
  const floor = new THREE.CircleGeometry(1, 64);
  floor.rotateX(-Math.PI / 2);
  k.batch.add(floor, m.sand, cx, y0 + 0.06, cz, 0, 0, 0, A * 0.6, 1, B * 0.6);
  for (let i = -3; i <= 3; i++) k.batch.add(BOX, m.stoneDark, cx + i * 5, y0 + 0.4, cz + 9, 0, 0, 0, 0.6, 0.8, 8);
  // Seating colliders (players stay on the arena floor or outside).
  k.avoid.push([cx, cz, 62]);
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * TAU;
    const [x, z] = ellipse(t, 0.72);
    if (i % 6 === 0) continue; // entrance gaps line up with the outer gates
    k.colliders.add({ kind: 'cyl', x, z, r: 6.5, y0: -5, y1: y0 + 14 });
  }
}

// --- Taj Mahal ----------------------------------------------------------------------------------
function buildTaj(k: ZoneKit): void {
  const m = k.mats;
  const cx = WONDERS.taj[0], cz = WONDERS.taj[1] + 40; // mausoleum at the north end of the garden
  const y0 = 1.0;
  // Plinth.
  k.batch.add(BOX, m.marble, cx, y0 + 3, cz, 0, 0, 0, 52, 6, 52);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 26, hz: 26, yaw: 0, y0: -5, y1: y0 + 6 });
  const top = y0 + 6;
  // Chamfered main hall (octagonal prism).
  k.batch.add(new THREE.CylinderGeometry(17, 17, 22, 8), m.marble, cx, top + 11, cz, 0, Math.PI / 8, 0);
  // Pishtaq frames with pointed iwan arches on each face, recess behind.
  for (let f = 0; f < 4; f++) {
    const yaw = (f * Math.PI) / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const frame = pointedArchWall(15, 24, 1.4, [{ x: 0, half: 4.2, spring: 9 }]);
    k.batch.add(frame, m.marble, cx + fx * 15.9, top, cz + fz * 15.9, 0, yaw, 0);
    k.batch.add(BOX, m.stoneDark, cx + fx * 15.1, top + 8, cz + fz * 15.1, 0, yaw, 0, 8.2, 16, 0.4);
    // Calligraphy band around the arch (dark inlay).
    k.batch.add(BOX, m.ink, cx + fx * 16.65, top + 21.3, cz + fz * 16.65, 0, yaw, 0, 13, 0.5, 0.1);
    // Smaller stacked side niches.
    for (const s of [-1, 1]) {
      const sx = Math.cos(yaw) * s * 11, sz = -Math.sin(yaw) * s * 11;
      for (const ny of [2, 12]) {
        k.batch.add(pointedArchWall(5, 9, 0.8, [{ x: 0, half: 1.6, spring: 3.5 }]), m.marble, cx + fx * 15.2 + sx, top + ny, cz + fz * 15.2 + sz, 0, yaw, 0);
        k.batch.add(BOX, m.stoneDark, cx + fx * 14.8 + sx, top + ny + 3, cz + fz * 14.8 + sz, 0, yaw, 0, 3, 6, 0.2);
      }
    }
  }
  // Drum, onion dome, lotus cap and finial.
  k.batch.add(CYL, m.marble, cx, top + 25, cz, 0, 0, 0, 15, 6, 15);
  k.batch.add(onionDome(9.5), m.marble, cx, top + 28, cz);
  k.batch.add(new THREE.CylinderGeometry(0.25, 0.6, 7, 8), m.gold, cx, top + 50, cz);
  // Four chhatris.
  for (const [dx, dz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
    for (const [px, pz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) k.batch.add(CYL, m.marble, cx + dx + px, top + 25, cz + dz + pz, 0, 0, 0, 0.5, 6, 0.5);
    k.batch.add(CYL, m.marble, cx + dx, top + 28.2, cz + dz, 0, 0, 0, 5, 0.5, 5);
    k.batch.add(onionDome(2.4), m.marble, cx + dx, top + 28.4, cz + dz);
  }
  // Minarets at the plinth corners, leaning slightly outward like the real ones.
  for (const [dx, dz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) {
    const x = cx + dx, z = cz + dz;
    const lean = 0.012;
    k.batch.add(new THREE.CylinderGeometry(1.6, 2.2, 40, 12), m.marble, x, top + 20, z, Math.sign(dz) * lean, 0, -Math.sign(dx) * lean);
    for (const by of [12, 25, 36]) k.batch.add(CYL, m.marble, x, top + by, z, 0, 0, 0, 5.4, 0.7, 5.4);
    for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) k.batch.add(CYL, m.marble, x + px, top + 38.5, z + pz, 0, 0, 0, 0.3, 3.5, 0.3);
    k.batch.add(onionDome(1.9), m.marble, x, top + 40.4, z);
  }
  // Red sandstone mosque and jawab flanking the mausoleum.
  for (const s of [-1, 1]) {
    const x = cx + s * 48;
    k.batch.add(BOX, m.sandstone, x, y0 + 6, cz, 0, 0, 0, 14, 12, 38);
    k.batch.add(pointedArchWall(9, 12, 1, [{ x: 0, half: 2.6, spring: 5 }]), m.sandstone, x - s * 7.2, y0, cz, 0, Math.PI / 2, 0);
    for (const dz of [-12, 0, 12]) {
      k.batch.add(CYL, m.marble, x, y0 + 12.5, cz + dz, 0, 0, 0, 5, 1, 5);
      k.batch.add(onionDome(dz === 0 ? 3.4 : 2.6), m.marble, x, y0 + 13, cz + dz);
    }
    k.colliders.add({ kind: 'box', x, z: cz, hx: 7, hz: 19, yaw: 0, y0: -5, y1: y0 + 14 });
  }
  // Charbagh garden: reflecting pool, cross channels, cypress rows, walkways.
  const poolZ0 = cz - 30, poolZ1 = cz - 110;
  const pl = poolZ0 - poolZ1;
  k.batch.add(BOX, m.water, cx, y0 + 0.12, (poolZ0 + poolZ1) / 2, 0, 0, 0, 4, 0.2, pl);
  k.batch.add(BOX, m.marble, cx, y0 + 0.06, (poolZ0 + poolZ1) / 2, 0, 0, 0, 12, 0.12, pl);
  k.batch.add(BOX, m.water, cx, y0 + 0.12, (poolZ0 + poolZ1) / 2, 0, 0, 0, 70, 0.2, 3);
  k.batch.add(BOX, m.marble, cx, y0 + 0.4, (poolZ0 + poolZ1) / 2, 0, 0, 0, 8, 0.8, 8);
  const cone = new THREE.ConeGeometry(1.2, 7, 10);
  for (let z = poolZ1 + 4; z < poolZ0 - 2; z += 6) {
    for (const s of [-1, 1]) {
      k.batch.add(cone, m.foliageDark, cx + s * 7.5, y0 + 4, z);
      k.batch.add(CYL, m.wood, cx + s * 7.5, y0 + 0.4, z, 0, 0, 0, 0.3, 0.8, 0.3);
    }
  }
  // Darwaza: the great gate at the south end.
  const gz = poolZ1 - 8;
  k.batch.add(pointedArchWall(30, 22, 10, [{ x: 0, half: 4.5, spring: 9 }]), m.sandstone, cx, y0, gz);
  for (let i = -5; i <= 5; i++) {
    k.batch.add(CYL, m.marble, cx + i * 2.5, y0 + 23, gz - 5, 0, 0, 0, 1.6, 1.2, 1.6);
    k.batch.add(onionDome(0.8), m.marble, cx + i * 2.5, y0 + 23.6, gz - 5);
  }
  for (const s of [-1, 1]) {
    k.colliders.add({ kind: 'box', x: cx + s * 10.5, z: gz, hx: 4.5, hz: 5, yaw: 0, y0: -5, y1: y0 + 22 });
    k.batch.add(new THREE.CylinderGeometry(1.4, 1.8, 26, 8), m.sandstone, cx + s * 15, y0 + 13, gz - 5);
    k.batch.add(onionDome(1.6), m.marble, cx + s * 15, y0 + 26, gz - 5);
  }
  k.avoid.push([cx, cz, 70], [cx, (poolZ0 + poolZ1) / 2, 50]);
}

// --- El Castillo ----------------------------------------------------------------------------------
function buildCastillo(k: ZoneKit): void {
  const m = k.mats;
  const [cx, cz] = WONDERS.pyramid;
  const { pyramidHalf: H0, pyramidTopHalf: H1, pyramidHeight: PH, pyramidSteps: N } = WONDERS;
  const lime = k.palette.blend(m.stone.clone(), 0xd9cfb6, 'stone', 0.4);
  // Terrace tiers matching the walkable height field exactly (see terrain.ts).
  for (let n = 1; n <= N; n++) {
    const half = H0 - ((H0 - H1) * n) / N;
    const top = 1 + (n / N) * PH;
    k.batch.add(BOX, lime, cx, top / 2 + 0.04, cz, 0, 0, 0, half * 2, top, half * 2);
    // Recessed panel band on each terrace face.
    k.batch.add(BOX, m.stoneDark, cx, top - 1.2, cz, 0, 0, 0, half * 2 + 0.1, 0.35, half * 2 + 0.1);
  }
  // Four staircases: individual steps following the ramp in the height field.
  const steps = 40;
  for (let f = 0; f < 4; f++) {
    const yaw = (f * Math.PI) / 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const d = H0 - t * (H0 - H1);
      const y = 1 + t * PH;
      k.batch.add(BOX, m.stone, cx + fx * d, y - 0.3, cz + fz * d, 0, yaw, 0, 6.6, 0.6, (H0 - H1) / steps + 0.05);
    }
    // Balustrades with feathered-serpent heads at the foot of each stair.
    for (const s of [-1, 1]) {
      const sx = Math.cos(yaw) * s * 3.6, sz = -Math.sin(yaw) * s * 3.6;
      const a = new THREE.Vector3(cx + fx * H0 + sx, 1.9, cz + fz * H0 + sz);
      const b = new THREE.Vector3(cx + fx * H1 + sx, 1 + PH + 0.9, cz + fz * H1 + sz);
      beam(k.batch, lime, a, b, 0.9, 1.0);
      if (f === 0) {
        const hx = cx + fx * (H0 + 2.2) + sx, hz = cz + fz * (H0 + 2.2) + sz;
        k.batch.add(BOX, lime, hx, 1.9, hz, 0, yaw, 0, 1.8, 1.8, 3);
        k.batch.add(new THREE.ConeGeometry(0.25, 0.9, 6), m.white, hx - 0.4, 0.9, hz + fz * 1.5, Math.PI, 0, 0);
        k.batch.add(new THREE.ConeGeometry(0.25, 0.9, 6), m.white, hx + 0.4, 0.9, hz + fz * 1.5, Math.PI, 0, 0);
      }
    }
  }
  // Temple of Kukulcan on the summit.
  const ty = 1 + PH;
  k.batch.add(BOX, lime, cx, ty + 3.2, cz, 0, 0, 0, 11, 6.4, 11);
  k.batch.add(BOX, m.stoneDark, cx, ty + 6.8, cz, 0, 0, 0, 12, 0.8, 12);
  for (let f = 0; f < 4; f++) {
    const yaw = (f * Math.PI) / 2;
    k.batch.add(BOX, m.ink, cx + Math.sin(yaw) * 5.55, ty + 2, cz + Math.cos(yaw) * 5.55, 0, yaw, 0, 2.4, 4, 0.1);
  }
  k.avoid.push([cx, cz, 32]);
}

// --- Great Wall ----------------------------------------------------------------------------------
function buildGreatWall(k: ZoneKit): void {
  const m = k.mats;
  const wallMat = k.palette.blend(m.stone.clone(), 0xa89f8c, 'stone', 0.35);
  const pts = [
    [520, -480], [420, -400], [300, -330], [240, -240], [205, -130], [232, -10], [172, 118], [214, 236], [300, 330], [420, 390], [560, 430],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts);
  const len = curve.getLength();
  const seg = 4;
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  const gateAt = new THREE.Vector3(172, 0, 118);
  let towerAcc = 0;
  for (let d = 0; d < len; d += seg) {
    curve.getPointAt(d / len, p);
    curve.getTangentAt(d / len, t);
    const yaw = Math.atan2(t.x, t.z);
    const g = terrainHeight(p.x, p.z);
    const far = Math.hypot(p.x, p.z) > PLAY_RADIUS + 40;
    const batch = far ? k.farBatch : k.batch;
    const mat = far ? m.far(0xa89f8c, 0.35) : wallMat;
    const gate = p.distanceTo(gateAt) < 7;
    const h = 7;
    if (gate) {
      if (Math.abs(p.distanceTo(gateAt) - 0) < seg) {
        k.batch.add(roundArchWall(14, h + 4, 7, [{ x: 0, half: 2.6, spring: 3.2 }]), wallMat, p.x, g - 1, p.z, 0, yaw + Math.PI / 2, 0);
      }
      continue;
    }
    batch.add(BOX, mat, p.x, g + h / 2 - 1.5, p.z, 0, yaw, 0, 5.2, h + 3, seg + 0.3);
    // Crenellated parapets on both sides.
    for (const s of [-1, 1]) {
      const ox = Math.cos(yaw) * s * 2.35, oz = -Math.sin(yaw) * s * 2.35;
      batch.add(BOX, mat, p.x + ox, g + h - 0.9, p.z + oz, 0, yaw, 0, 0.5, 1.4, seg + 0.3);
      batch.add(BOX, mat, p.x + ox, g + h + 0.5, p.z + oz, 0, yaw, 0, 0.5, 1.2, 1.4);
    }
    towerAcc += seg;
    if (towerAcc >= 64) {
      towerAcc = 0;
      batch.add(BOX, mat, p.x, g + 5, p.z, 0, yaw, 0, 9, 12, 9);
      batch.add(BOX, mat, p.x, g + 11.6, p.z, 0, yaw, 0, 10, 1.2, 10);
      for (const s of [-1, 1]) {
        const ox = Math.cos(yaw) * s * 4.55, oz = -Math.sin(yaw) * s * 4.55;
        for (const wy of [6, 9]) batch.add(BOX, m.ink, p.x + ox, g + wy, p.z + oz, 0, yaw, 0, 0.1, 1.6, 1);
      }
      if (!far) k.colliders.add({ kind: 'box', x: p.x, z: p.z, hx: 4.5, hz: 4.5, yaw, y0: -5, y1: g + 12 });
    }
    if (!far) k.colliders.add({ kind: 'box', x: p.x, z: p.z, hx: 2.6, hz: seg / 2 + 0.2, yaw, y0: -5, y1: g + h });
  }
}

// --- Petra ----------------------------------------------------------------------------------------
function buildPetra(k: ZoneKit): void {
  const m = k.mats;
  const x0 = -312, z0 = 70;
  const g = terrainHeight(x0 + 18, z0);
  const yaw = Math.PI / 2; // facade looks east, toward the meadow
  const pink = k.palette.blend(m.sandstone.clone(), 0xd98f78, 'stone', 0.2);
  // The cliff the Treasury is carved from.
  const cliff = roughen(new THREE.CylinderGeometry(60, 75, 95, 20, 8), 6, 9, 0.15);
  cliff.scale(0.55, 1, 1.4);
  k.batch.add(cliff, pink, x0 - 44, g + 40, z0);
  for (const dz of [-80, 85]) k.batch.add(roughen(new THREE.CylinderGeometry(40, 55, 80, 16, 6), 5, dz, 0.15), pink, x0 - 40, g + 32, z0 + dz);
  k.colliders.add({ kind: 'box', x: x0 - 40, z: z0, hx: 34, hz: 120, yaw: 0, y0: -10, y1: g + 90 });
  // Facade: lower order (six columns, pediment), upper order (tholos between half-pediments).
  const fx = x0 + 3; // facade plane
  const place = (geo: THREE.BufferGeometry, mat: THREE.Material, lx: number, y: number, lz: number, sx = 1, sy = 1, sz = 1, ry = 0): void => {
    k.batch.add(geo, mat, fx + lz, g + y, z0 + lx, 0, yaw + ry, 0, sx, sy, sz);
  };
  place(BOX, pink, 0, 22, -2, 30, 44, 4);
  place(BOX, pink, 0, 0.8, 1.2, 30, 1.6, 4);
  for (let i = 0; i < 6; i++) {
    const lx = -12.5 + i * 5;
    place(CYL, pink, lx, 9.5, 1.5, 1.8, 16, 1.8);
    place(BOX, pink, lx, 18, 1.5, 2.6, 1, 2.6);
  }
  place(BOX, pink, 0, 19.6, 1.4, 30, 2.4, 3);
  const ped = new THREE.Shape();
  ped.moveTo(-10.5, 0); ped.lineTo(10.5, 0); ped.lineTo(0, 4.5); ped.lineTo(-10.5, 0);
  const pedGeo = new THREE.ExtrudeGeometry(ped, { depth: 2.6, bevelEnabled: false });
  pedGeo.translate(0, 0, -1.3);
  place(pedGeo, pink, 0, 20.8, 1.4, 1, 1, 1, 0);
  place(BOX, m.ink, 0, 5.5, 0.05, 4, 9, 0.2);
  // Upper order.
  place(CYL, pink, 0, 33, 0.5, 8, 14, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI - Math.PI / 2;
    place(CYL, pink, Math.sin(a) * 4.6, 33, 0.5 + Math.cos(a) * 4.6, 0.9, 14, 0.9);
  }
  place(new THREE.ConeGeometry(4.6, 4, 16), pink, 0, 42, 0.5);
  place(lathe([[0.9, 0], [1.4, 0.8], [1.0, 2], [0.4, 2.6]], 12), pink, 0, 44, 0.5);
  for (const s of [-1, 1]) {
    for (const c of [8.5, 12.5]) place(CYL, pink, s * c, 33, 1, 1.4, 14, 1.4);
    place(BOX, pink, s * 10.5, 40.6, 1, 6, 1.2, 3);
  }
  k.avoid.push([x0 + 15, z0, 30]);
}

// --- Horizon --------------------------------------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const m = k.mats;
  // Andes with Machu Picchu on a saddle and Huayna Picchu behind.
  const mx = -280 * 1.35, mz = -470 * 1.35;
  const my = terrainHeight(mx, mz);
  k.farBatch.add(massif(320, 160, 150, 21, 5), m.far(0x7d9179, 0.45), mx, my - 10, mz, 0, 0.3, 0);
  k.farBatch.add(roughen(new THREE.ConeGeometry(38, 200, 20, 8), 4, 3, 0.1), m.far(0x6f8a6b, 0.45), mx - 30, my + 90, mz - 70);
  const saddle = my + 118;
  const r = rng(31);
  for (let tier = 0; tier < 7; tier++) {
    k.farBatch.add(BOX, m.far(0xb5ad98, 0.4), mx, saddle - tier * 3.2, mz - tier * 2, 0, 0.3, 0, 90 - tier * 4, 3.2, 26 + tier * 5);
  }
  for (let i = 0; i < 26; i++) {
    const hx = mx + randRange(r, -36, 36), hz = mz + randRange(r, -10, 10);
    k.farBatch.add(BOX, m.far(0xa59c88, 0.4), hx, saddle + 2, hz, 0, 0.3, 0, 4, 4, 3);
    k.farBatch.add(new THREE.ConeGeometry(3.2, 3, 4), m.far(0xb8963e, 0.4), hx, saddle + 5.4, hz, 0, Math.PI / 4 + 0.3, 0);
  }
  // A redeemer statue on its granite peak (arms outstretched, Art Deco robe).
  const sx = -420 * 1.3, sz = 330 * 1.3;
  const sy = terrainHeight(sx, sz);
  k.farBatch.add(roughen(new THREE.ConeGeometry(70, 210, 24, 8), 5, 7, 0.1), m.far(0x7a8f78, 0.45), sx, sy + 95, sz);
  const peak = sy + 200;
  const white = m.far(0xf1efe8, 0.25);
  const S = 2.2; // statue scale
  k.farBatch.add(BOX, white, sx, peak + 4 * S, sz, 0, 0.7, 0, 7 * S, 8 * S, 7 * S);
  k.farBatch.add(lathe([[4.2 * S, 0], [3.4 * S, 10 * S], [3.0 * S, 22 * S], [3.4 * S, 27 * S]], 16), white, sx, peak + 8 * S, sz);
  k.farBatch.add(BOX, white, sx, peak + 33 * S, sz, 0, 0.7, 0, 30 * S, 3 * S, 3 * S);
  k.farBatch.add(new THREE.SphereGeometry(2.2 * S, 12, 10), white, sx, peak + 37.6 * S, sz);
  // Distant ranges all around.
  const ranges: [number, number, number, number, number][] = [[480, -120, 120, 260, 11], [-470, -60, 110, 240, 12], [60, 520, 100, 300, 13], [380, 470, 90, 220, 14]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    k.farBatch.add(massif(w, w * 0.45, h * 1.2, seed), m.far(0x8a9a86, 0.5), x, terrainHeight(x, z) - 6, z, 0, Math.atan2(x, z) + Math.PI / 2, 0);
  }
}
