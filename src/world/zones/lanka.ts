import * as THREE from 'three';
import { InstancedChunks } from '../Chunks';
import { terrainHeight, LANKA, HORIZON_SCALE } from '../../../shared/terrain';
import { rng, randRange, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { roundArchWall, lathe, dagoba, hipRoof, roughen, massif } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

/**
 * Lanka Highlands: Sigiriya's Lion Rock, Ella's tea terraces, the Nine
 * Arch Bridge with a working train, dagobas, villages and the Lotus Tower
 * on the Colombo horizon. Stylised, built entirely from code.
 */
export function buildLanka(k: ZoneKit): void {
  buildSigiriya(k);
  buildWaterGardens(k, -95, 150);
  buildNineArch(k);
  buildTeaTerraces(k);
  buildVillage(k);
  buildDagobas(k);
  buildHorizon(k);
}

// --- Sigiriya -------------------------------------------------------------------------------
function buildSigiriya(k: ZoneKit): void {
  const [cx, cz] = LANKA.sigiriya;
  const m = k.mats;
  const base = 2.5;
  const H = 122;
  // The monolith: a tall loaf of gneiss, steep sides, rounded summit,
  // roughened into vertical cliffs.
  const profile: [number, number][] = [[54, 0], [56, 10], [55, 30], [52, 55], [48, 80], [43, 98], [36, 110], [26, 117], [13, 121], [0.01, H]];
  const radiusAt = (y: number): number => {
    for (let i = 1; i < profile.length; i++) {
      const [r1, y1] = profile[i];
      const [r0, y0] = profile[i - 1];
      if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
    }
    return 0;
  };
  const rockGeo = roughen(lathe(profile, 72), 3.6, 3, 0.02);
  rockGeo.scale(1.3, 1, 0.82);
  k.batch.add(rockGeo, m.rock, cx, base - 2, cz);
  // Cliff colliders along its long axis.
  for (const ox of [-36, -12, 12, 36]) k.colliders.add({ kind: 'cyl', x: cx + ox, z: cz, r: 43, y0: -10, y1: H + base });
  k.avoid.push([cx, cz, 95]);

  // Palace ruins on the summit: brick room foundations and a cistern.
  const r = rng(77);
  const top = base + H - 2;
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      if (r() < 0.25) continue;
      const x = cx + gx * 10 + randRange(r, -1, 1), z = cz + gz * 9;
      const h = randRange(r, 0.8, 2.6);
      k.batch.add(BOX, m.brick, x, top + h / 2, z - 4, 0, 0, 0, 9, h, 0.7);
      k.batch.add(BOX, m.brick, x - 4.5, top + h / 2, z, 0, 0, 0, 0.7, h, 8);
    }
  }
  k.batch.add(BOX, m.water, cx + 22, top + 0.25, cz - 10, 0, 0, 0, 14, 0.3, 10);

  // Mirror-wall gallery wrapping the west face.
  const gallery = new THREE.TorusGeometry(1, 0.03, 6, 48, Math.PI * 0.9);
  gallery.rotateX(Math.PI / 2);
  k.batch.add(gallery, m.brick, cx, base + 34, cz, 0, Math.PI * 0.55, 0, 71, 40, 46);

  // Lion terrace on the south face with the giant lion paws.
  const tz = cz - 52;
  k.batch.add(BOX, m.brick, cx, base + 3, tz, 0, 0, 0, 44, 6, 18);
  for (const s of [-1, 1]) buildLionPaw(k, cx + s * 7.5, base + 6, tz - 9);
  // Steps between the paws up to the terrace.
  for (let i = 0; i < 12; i++) {
    k.batch.add(BOX, m.stone, cx, base + i * 0.5 + 0.25, tz - 18 + i * 0.75, 0, 0, 0, 7, 0.5, 0.9);
  }
  k.colliders.add({ kind: 'box', x: cx, z: tz, hx: 22, hz: 9, yaw: 0, y0: -5, y1: base + 6 });
  // Zig-zag iron stairway climbing the cliff.
  for (let i = 0; i < 20; i++) {
    const y = base + 8 + i * 4.6;
    const side = i % 2 === 0 ? 1 : -1;
    // Follow the cliff profile inward as it climbs.
    const face = (radiusAt(y - base + 2) + 4) * 0.82 + 1.2;
    k.batch.add(BOX, m.ink, cx + side * 3, y, cz - face, 0, 0, side * 0.55, 12, 0.25, 1.4);
    k.batch.add(BOX, m.ink, cx + side * 3, y + 0.9, cz - face - 0.6, 0, 0, side * 0.55, 12, 0.08, 0.08);
  }
  // Fallen boulders around the base.
  for (let i = 0; i < 18; i++) {
    const a = r() * TAU, d = randRange(r, 74, 100);
    const x = cx + Math.cos(a) * d * 1.2, z = cz + Math.sin(a) * d * 0.85;
    const s = randRange(r, 3, 8);
    const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.15, i, 0.4);
    k.batch.add(g, m.rock, x, terrainHeight(x, z) + s * 0.3, z, r(), r() * TAU, r(), s * 1.3, s * 0.8, s);
    k.colliders.add({ kind: 'cyl', x, z, r: s * 1.05, y0: -5, y1: terrainHeight(x, z) + s });
  }
}

function buildLionPaw(k: ZoneKit, x: number, y: number, z: number): void {
  const m = k.mats;
  // Foreleg rising into the rock, a broad rounded pad and three thick toes
  // tipped with pale claws — the surviving paws of the Lion Gate.
  k.batch.add(new THREE.CylinderGeometry(2.4, 3.0, 7, 18), m.brick, x, y + 3.2, z + 3.8, -0.12, 0, 0, 1, 1, 1.15);
  const pad = new THREE.SphereGeometry(1, 20, 12);
  k.batch.add(pad, m.brick, x, y + 1.3, z - 0.4, 0, 0, 0, 3.6, 2.0, 4.4);
  for (let t = -1; t <= 1; t++) {
    const tx = x + t * 2.05;
    const len = t === 0 ? 2.6 : 2.2;
    k.batch.add(new THREE.CapsuleGeometry(0.95, len, 6, 14), m.brick, tx, y + 0.95, z - 3.2 - (t === 0 ? 0.3 : 0), Math.PI / 2 - 0.12, t * 0.12, 0);
    k.batch.add(new THREE.ConeGeometry(0.42, 1.6, 10), m.white, tx + t * 0.2, y + 0.55, z - 5.3 - (t === 0 ? 0.4 : 0), -Math.PI / 2 - 0.5, 0, 0);
  }
  // Dew claw on the inner side.
  k.batch.add(new THREE.ConeGeometry(0.3, 1.1, 8), m.white, x, y + 2.2, z - 1.4, -Math.PI / 2 - 0.2, 0, 0);
  k.colliders.add({ kind: 'box', x, z: z + 1, hx: 3.4, hz: 5, yaw: 0, y0: -5, y1: y + 6 });
}

function buildWaterGardens(k: ZoneKit, x0: number, z0: number): void {
  const m = k.mats;
  // Symmetrical pools with brick rims and fountains, axis toward the rock.
  const pools: [number, number, number, number][] = [[0, 0, 22, 8], [-16, 16, 8, 14], [16, 16, 8, 14], [0, 32, 14, 6], [-16, -16, 10, 10], [16, -16, 10, 10]];
  for (const [ox, oz, w, d] of pools) {
    const x = x0 + ox, z = z0 + oz;
    const y = terrainHeight(x, z);
    k.batch.add(BOX, m.water, x, y + 0.15, z, 0, 0, 0, w, 0.25, d);
    for (const [bx, bz, bw, bd] of [[0, -d / 2, w + 1, 0.6], [0, d / 2, w + 1, 0.6], [-w / 2, 0, 0.6, d], [w / 2, 0, 0.6, d]] as const) {
      k.batch.add(BOX, m.brick, x + bx, y + 0.35, z + bz, 0, 0, 0, bw, 0.9, bd);
    }
    // Round fountain basins.
    k.batch.add(CYL, m.stone, x, y + 0.5, z, 0, 0, 0, 1.6, 0.6, 1.6);
    k.batch.add(CYL, m.white, x, y + 1.4, z, 0, 0, 0, 0.25, 1.6, 0.25);
  }
  k.avoid.push([x0, z0, 34]);
}

// --- Nine Arch Bridge --------------------------------------------------------------------------
function buildNineArch(k: ZoneKit): void {
  const m = k.mats;
  const x0 = LANKA.bridgeX;
  const zA = -192, zB = -94;
  const deckY = Math.max(terrainHeight(x0, zA), terrainHeight(x0 + 10, zB)) + 0.6;
  const span = (zB - zA) / 9;
  const width = 6.5;
  const bridgeMat = k.palette.blend(m.stone.clone(), 0x8c7462, 'stone', 0.3);
  // A gentle curve, like the real bridge.
  const pathX = (t: number): number => x0 + Math.sin(t * Math.PI) * 10;
  for (let i = 0; i < 9; i++) {
    const t0 = i / 9, t1 = (i + 1) / 9;
    const xa = pathX(t0), xb = pathX(t1);
    const za = zA + span * i, zb = za + span;
    const xm = (xa + xb) / 2, zm = (za + zb) / 2;
    const len = Math.hypot(xb - xa, zb - za);
    const yaw = Math.atan2(xb - xa, zb - za) - Math.PI / 2;
    let ground = Infinity;
    for (let s = 0; s <= 4; s++) ground = Math.min(ground, terrainHeight(xa + (xb - xa) * s / 4, za + (zb - za) * s / 4));
    const bottom = ground - 2;
    const h = deckY - bottom;
    const half = len / 2 - 1.4;
    const spring = Math.max(1, h - half - 2.2);
    const wall = roundArchWall(len + 0.05, h, width, [{ x: 0, half, spring }]);
    k.batch.add(wall, bridgeMat, xm, bottom, zm, 0, yaw, 0);
    // Pier buttresses and string course.
    k.batch.add(BOX, bridgeMat, xa, bottom + (h - 2.5) / 2, za, 0, yaw, 0, 2.4, h - 2.5, width + 1.4);
    k.batch.add(BOX, m.stoneDark, xm, deckY + 0.15, zm, 0, yaw, 0, len + 0.1, 0.3, width + 0.8);
    // Parapets on both edges (offset along the deck normal).
    const nx = (zb - za) / len, nz = -(xb - xa) / len;
    for (const sd of [-1, 1]) {
      k.batch.add(BOX, bridgeMat, xm + nx * (width / 2) * sd, deckY + 0.8, zm + nz * (width / 2) * sd, 0, yaw, 0, len + 0.1, 1.1, 0.45);
    }
    if (i > 0) k.colliders.add({ kind: 'cyl', x: xa, z: za, r: 2, y0: bottom - 5, y1: deckY });
    // Walkable deck and parapets.
    const dyaw = Math.atan2(xb - xa, zb - za);
    k.colliders.add({ kind: 'box', x: xm, z: zm, hx: width / 2, hz: len / 2 + 0.2, yaw: dyaw, y0: deckY - 1.2, y1: deckY + 0.3 });
    for (const sd of [-1, 1]) {
      k.colliders.add({ kind: 'box', x: xm + nx * (width / 2) * sd, z: zm + nz * (width / 2) * sd, hx: 0.25, hz: len / 2 + 0.2, yaw: dyaw, y0: deckY + 0.3, y1: deckY + 1.35 });
    }
  }
  k.batch.add(BOX, bridgeMat, pathX(1), deckY - 5, zB, 0, 0, 0, 3, 10, width + 1.4);
  k.avoid.push([x0, (zA + zB) / 2, 55]);

  // Track: rails and sleepers from tunnel to tunnel.
  const pts: THREE.Vector3[] = [];
  for (let i = -6; i <= 15; i++) {
    const t = i / 9;
    const x = t >= 0 && t <= 1 ? pathX(t) : x0;
    pts.push(new THREE.Vector3(x, deckY + 0.45, zA + span * i));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const len = curve.getLength();
  const p = new THREE.Vector3(), tan = new THREE.Vector3();
  for (let d = 0; d < len; d += 0.75) {
    curve.getPointAt(d / len, p);
    curve.getTangentAt(d / len, tan);
    const yaw = Math.atan2(tan.x, tan.z);
    k.batch.add(BOX, m.wood, p.x, p.y, p.z, 0, yaw, 0, 2.4, 0.14, 0.28);
  }
  for (let d = 0; d < len; d += 4) {
    curve.getPointAt(d / len, p);
    curve.getTangentAt(Math.min(1, (d + 2) / len), tan);
    const yaw = Math.atan2(tan.x, tan.z);
    for (const s of [-0.72, 0.72]) {
      k.batch.add(BOX, m.ink, p.x + Math.cos(yaw) * s, p.y + 0.15, p.z - Math.sin(yaw) * s, 0, yaw, 0, 0.1, 0.12, 4.05);
    }
  }
  // Embankments and tunnel portals at both ends.
  for (const [tz, dir] of [[zA + span * -6, -1], [zA + span * 15, 1]] as const) {
    const portal = roundArchWall(14, 11, 2, [{ x: 0, half: 2.6, spring: 3.6 }]);
    k.batch.add(portal, m.stoneDark, x0, deckY - 0.2, tz, 0, 0, 0);
    k.batch.add(BOX, m.ink, x0, deckY + 2.6, tz + dir * 3, 0, 0, 0, 5, 6, 5);
    const mound = new THREE.SphereGeometry(1, 20, 12, 0, TAU, 0, Math.PI / 2);
    k.batch.add(mound, m.ground, x0, deckY - 1, tz + dir * 14, 0, 0, 0, 22, 16, 15);
    k.colliders.add({ kind: 'box', x: x0, z: tz + dir * 12, hx: 20, hz: 12, yaw: 0, y0: -10, y1: deckY + 15 });
  }
  for (let i = -6; i < 0; i++) embank(k, x0, zA + span * i, deckY);
  for (let i = 10; i < 15; i++) embank(k, x0, zA + span * i, deckY);

  buildTrain(k, curve, len);
}

function embank(k: ZoneKit, x: number, z: number, deckY: number): void {
  const g = terrainHeight(x, z);
  if (deckY - g < 0.3) return;
  k.batch.add(BOX, k.mats.stoneDark, x, (deckY + g) / 2 - 0.3, z, 0, 0, 0, 8, deckY - g + 0.6, 11);
  k.colliders.add({ kind: 'box', x, z, hx: 4, hz: 5.6, yaw: 0, y0: g - 2, y1: deckY + 0.3 });
}

/** Blue locomotive and red carriages running between the tunnels. */
function buildTrain(k: ZoneKit, curve: THREE.CatmullRomCurve3, len: number): void {
  const m = k.mats;
  const cars: THREE.Group[] = [];
  const makeCar = (loco: boolean): THREE.Group => {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): void => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      g.add(mesh);
    };
    const body = loco ? m.trainBlue : m.trainRed;
    add(BOX, body, 0, 1.9, 0, 2.7, 2.6, 12.5);
    add(BOX, m.white, 0, 2.6, 0, 2.75, 0.55, 12.3);
    add(BOX, m.stoneDark, 0, 3.35, 0, 2.5, 0.35, 12.2);
    add(BOX, m.gold, 0, 1.15, 0, 2.75, 0.18, 12.5);
    for (const z of [-4.5, -3.2, 3.2, 4.5]) {
      for (const x of [-1.1, 1.1]) {
        const w = new THREE.Mesh(CYL, m.ink);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.55, z);
        w.scale.set(0.9, 0.25, 0.9);
        g.add(w);
      }
    }
    if (loco) {
      add(BOX, m.trainBlue, 0, 2.0, 6.6, 2.5, 2.2, 1.2);
      add(CYL, m.gold, 0, 2.4, 7.25, 0.5, 0.15, 0.5);
      add(BOX, m.ink, 0, 2.9, 6.7, 2.2, 0.6, 0.6);
    }
    g.visible = false;
    k.group.add(g);
    return g;
  };
  cars.push(makeCar(true));
  for (let i = 0; i < 4; i++) cars.push(makeCar(false));
  const speed = 11;
  const spacing = 13.5;
  const cycle = (len + spacing * cars.length) / speed + 22;
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  const vel = cars.map(() => new THREE.Vector3());
  const dist = cars.map(() => 0);
  k.updaters.push((time) => {
    const head = ((time % cycle) * speed) - 10;
    cars.forEach((car, i) => {
      const d = head - i * spacing;
      dist[i] = d;
      const inside = d > 6 && d < len - 6;
      car.visible = inside;
      if (!inside) return;
      curve.getPointAt(d / len, p);
      curve.getTangentAt(d / len, t);
      car.position.copy(p);
      car.rotation.y = Math.atan2(t.x, t.z);
      vel[i].copy(t).setY(0).normalize().multiplyScalar(speed);
    });
  });
  // Car roofs are moving platforms you can ride.
  const ROOF = 3.52;
  k.platforms.push((x, z, y) => {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.visible) continue;
      const top = c.position.y + ROOF;
      if (top > y + 0.8 || top < y - 1.5) continue;
      const cs = Math.cos(c.rotation.y), sn = Math.sin(c.rotation.y);
      const dx = x - c.position.x, dz = z - c.position.z;
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lx) <= 1.45 && Math.abs(lz) <= 6.3) return { top, vel: vel[i], id: i };
    }
    return null;
  });
  k.boardables.push(() => cars.flatMap((c, i) => (c.visible ? [{ pos: c.position, top: c.position.y + ROOF, id: i, endsIn: (len - 6 - dist[i]) / speed }] : [])));
}

// --- Ella tea terraces ------------------------------------------------------------------------
function buildTeaTerraces(k: ZoneKit): void {
  const r = rng(404);
  const bush = roughen(new THREE.IcosahedronGeometry(1, 1), 0.08, 5, 0.6);
  bush.scale(1.1, 0.7, 1.1);
  const bushFar = new THREE.IcosahedronGeometry(1, 0).scale(1.1, 0.7, 1.1);
  const pts: THREE.Matrix4[] = [];
  const step = 2.2;
  const q = new THREE.Quaternion();
  for (let x = 96; x < 250; x += 1.9) {
    for (let z = -180; z < 180; z += 1.4) {
      const jx = x + randRange(r, -0.4, 0.4), jz = z + randRange(r, -0.3, 0.3);
      if (Math.hypot(jx - 118, jz - 30) < 20) continue; // banner site clearing
      const h = terrainHeight(jx, jz);
      const frac = h / step - Math.floor(h / step);
      if (frac > 0.55 || frac < 0.06) continue; // keep bushes on the flat treads
      const s = randRange(r, 0.8, 1.05);
      q.setFromEuler(new THREE.Euler(0, r() * TAU, 0));
      pts.push(new THREE.Matrix4().compose(new THREE.Vector3(jx, h + s * 0.45, jz), q, new THREE.Vector3(s, s, s)));
    }
  }
  // Thousands of bushes: chunked so off-screen rows cull, with a 20-triangle far LOD.
  const tea = new InstancedChunks(bush, bushFar, k.mats.tea, pts, { cell: 48, lodDistance: 60, cullDistance: 320 });
  k.group.add(tea.group);
  k.chunks.push(tea);
  // Planter's bungalow with a red roof overlooking the estate.
  const bx = 205, bz = -60, by = terrainHeight(bx, bz);
  k.batch.add(BOX, k.mats.white, bx, by + 2, bz, 0, 0.4, 0, 14, 4, 9);
  k.batch.add(hipRoof(14, 9, 3.2, 1.2), k.mats.roof, bx, by + 4, bz, 0, 0.4, 0);
  for (let i = -3; i <= 3; i++) k.batch.add(CYL, k.mats.white, bx + Math.cos(0.4) * i * 2, by + 2, bz - Math.sin(0.4) * i * 2 - 5.6, 0, 0, 0, 0.35, 4, 0.35);
  k.colliders.add({ kind: 'box', x: bx, z: bz, hx: 7.5, hz: 6, yaw: 0.4, y0: -5, y1: by + 7 });
}

// --- Village ----------------------------------------------------------------------------------
function buildVillage(k: ZoneKit): void {
  const houses: [number, number, number][] = [[-75, 45, 0.3], [-58, 74, -0.2], [-95, 5, 1.2], [18, 62, 2.6], [42, -24, 0.8], [-12, -40, 1.9]];
  const m = k.mats;
  for (const [x, z, yaw] of houses) {
    const y = terrainHeight(x, z);
    const w = 7, d = 5.5;
    k.batch.add(BOX, m.white, x, y + 1.5, z, 0, yaw, 0, w, 3.4, d);
    k.batch.add(hipRoof(w, d + 2, 2.4, 0.6), m.roof, x, y + 3.2, z, 0, yaw, 0);
    // Veranda posts and a dark doorway.
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const s of [-1, 0, 1]) {
      k.batch.add(CYL, m.wood, x + fx * (d / 2 + 0.9) + rx * s * 3, y + 1.6, z + fz * (d / 2 + 0.9) + rz * s * 3, 0, 0, 0, 0.25, 3.2, 0.25);
    }
    k.batch.add(BOX, m.ink, x + fx * (d / 2 + 0.02), y + 1.1, z + fz * (d / 2 + 0.02), 0, yaw, 0, 1.2, 2.1, 0.06);
    k.colliders.add({ kind: 'box', x, z, hx: w / 2 + 0.3, hz: d / 2 + 1, yaw, y0: -5, y1: y + 5 });
    k.avoid.push([x, z, 9]);
  }
}

function buildDagobas(k: ZoneKit): void {
  const place = (x: number, z: number, r: number, far: boolean): void => {
    const y = terrainHeight(x, z) - 0.3;
    const parts = dagoba(r);
    const batch = far ? k.farBatch : k.batch;
    const mat = far ? k.mats.far(0xfbfaf6, 0.3) : k.mats.white;
    parts.forEach((g, i) => batch.add(g, i === 3 ? (far ? k.mats.far(0xe2a72e, 0.3) : k.mats.gold) : mat, x, y, z));
    if (!far) {
      k.colliders.add({ kind: 'cyl', x, z, r: r * 1.25, y0: -5, y1: y + r * 2.4 });
      k.avoid.push([x, z, r * 1.6]);
    }
  };
  place(-180, 40, 7, false);
  place(-205, 180, 5, false);
  // The great stupas now stand inside the explorable ring.
  place(-330, 330, 34, false);
  place(380, -260, 22, false);
}

// --- Horizon: Ella Rock, Little Adam's Peak, Lotus Tower ---------------------------------------
function buildHorizon(k: ZoneKit): void {
  // Ella Rock, Little Adam's Peak and the central highlands as ridged massifs.
  const ranges: [number, number, number, number, number][] = [[480, 80, 150, 260, 1], [430, -200, 120, 220, 2], [330, 400, 130, 240, 3], [-430, -250, 110, 260, 4], [-60, -520, 100, 300, 5], [120, 520, 90, 260, 6]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.45, h * 1.2, seed), k.mats.far(0x7f9a7c, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  // Lotus Tower: shaft, lotus-bud crown with petal ridges, antenna spire.
  const x = -470 * 1.2, z = 380 * 1.2, y = terrainHeight(x, z) - 2;
  const shaft = lathe([[16, 0], [11, 6], [7, 30], [5.5, 120], [6.5, 150], [9, 158]], 24);
  k.farBatch.add(shaft, k.mats.far(0xb08ac4, 0.35), x, y, z);
  const bud = lathe([[9, 0], [16, 8], [19, 18], [17, 28], [11, 36], [5, 40], [3, 42]], 40);
  const p = bud.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const s = 1 + 0.12 * Math.abs(Math.cos(a * 4));
    p.setX(i, p.getX(i) * s);
    p.setZ(i, p.getZ(i) * s);
  }
  bud.computeVertexNormals();
  k.farBatch.add(bud, k.mats.far(0x5a3f7a, 0.35), x, y + 156, z);
  k.farBatch.add(new THREE.CylinderGeometry(0.4, 2.8, 70, 8), k.mats.far(0xd0d0d0, 0.35), x, y + 233, z);
  k.farBatch.add(BOX, k.mats.far(0xb08ac4, 0.35), x, y + 6, z, 0, 0.3, 0, 60, 12, 40);
}
