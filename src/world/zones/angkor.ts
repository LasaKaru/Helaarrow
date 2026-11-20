import * as THREE from 'three';
import { terrainHeight, ANGKOR, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique, toonUniqueClean } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen, roundArchWall } from './shapes';
import { prang, towerFaces, nagaRail } from './khmer';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

interface KMats {
  sandstone: THREE.MeshToonMaterial; sandDark: THREE.MeshToonMaterial; laterite: THREE.MeshToonMaterial; moss: THREE.MeshToonMaterial;
  wood: THREE.MeshToonMaterial; thatch: THREE.MeshToonMaterial; tile: THREE.MeshToonMaterial; root: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial; ink: THREE.MeshToonMaterial; water: THREE.MeshToonMaterial; saffron: THREE.MeshToonMaterial;
  plaster: THREE.MeshToonMaterial; slab: THREE.MeshToonMaterial; joint: THREE.MeshToonMaterial; flags: THREE.MeshToonMaterial[];
}

function mats(k: ZoneKit): KMats {
  const t = (c: number, b = 0.25): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    sandstone: t(0xb8ae98, 0.3), sandDark: t(0x8a8270, 0.3), laterite: t(0x9c8e78, 0.25), moss: t(0x5a6a3a, 0.2),
    wood: t(0x5a3a22, 0.08), thatch: k.mats.thatch, tile: t(0xa8452a, 0.15), root: t(0xa8a090, 0.2),
    gold: k.mats.gold, ink: k.mats.ink, water: k.mats.water, saffron: t(0xe8902a, 0.06),
    // Kept clean of the jungle's moss: the whitewash, and the swept floor of the lookout.
    plaster: k.palette.blend(toonUniqueClean(0xf4f1e8), 0xf4f1e8, 'stone', 0.12),
    slab: k.palette.blend(toonUniqueClean(0xcfc6b2), 0xcfc6b2, 'stone', 0.3),
    joint: k.palette.blend(toonUniqueClean(0x9a9282), 0x9a9282, 'stone', 0.3),
    // Prayer flags in their five colours: sky, cloud, fire, water, earth.
    flags: [0x2a5ab8, 0xf4f1e8, 0xc8321e, 0x2a8a4a, 0xe8b02a].map((c) => k.palette.blend(toonUnique(c, { side: THREE.DoubleSide }), c, 'stone', 0.06)),
  };
}

/**
 * Angkor Jungle (README §12.7): a temple-mountain of five lotus-bud towers
 * inside its moat, reached by a naga-railed causeway; the face towers of
 * Bayon; Ta Prohm held in the roots of silk-cotton trees; the Terrace of
 * the Elephants; Phnom Bakheng's stepped pyramid on its hill; the Gate of
 * Faces; the Churning Field (Kala Rahu's arena); the Tonlé Sap with its
 * floating village, whose water rises in the monsoon; the Kulen hills.
 */
export function buildAngkor(k: ZoneKit): void {
  const m = mats(k);
  buildTempleMountain(k, m);
  buildBayon(k, m);
  buildTaProhm(k, m);
  buildElephantTerrace(k, m);
  buildBakheng(k, m);
  buildGateOfFaces(k, m);
  buildChurningField(k, m);
  buildFloatingVillage(k, m);
  buildLookout(k, m);
  buildHorizon(k);
  // The monsoon: rain raises the lake and the moat, slowly, and they fall back as it clears.
  let flood = 0;
  k.updaters.push((_t, dt) => {
    const target = Math.min(1, k.palette.weather.rain * 1.2) * 1.6;
    flood += (target - flood) * Math.min(1, dt * 0.05);
    k.waterOffset = flood;
  });
}

/** A stair of `steps` treads climbing `h` towards `yaw` (local +Z points down the stair). */
function stair(k: ZoneKit, mat: THREE.Material, x: number, y: number, z: number, yaw: number, width: number, h: number, steps: number): void {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rise = h / steps, run = 0.8;
  for (let i = 0; i < steps; i++) {
    const top = rise * (i + 1), d = (steps - i - 0.5) * run;
    k.batch.add(BOX, mat, x + fx * d, y + top / 2, z + fz * d, 0, yaw, 0, width, top, run);
    k.colliders.add({ kind: 'box', x: x + fx * d, z: z + fz * d, hx: width / 2, hz: run / 2, yaw, y0: y - 1, y1: y + top });
  }
}

/** A gallery: a rectangular ring of colonnaded roofed corridor round (cx, cz) with half-sizes hx × hz. */
function gallery(k: ZoneKit, m: KMats, cx: number, cz: number, y: number, hx: number, hz: number, h: number): void {
  const B = k.batch;
  for (const [x0, z0, x1, z1] of [[-hx, -hz, hx, -hz], [-hx, hz, hx, hz], [-hx, -hz, -hx, hz], [hx, -hz, hx, hz]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    const mx = cx + (x0 + x1) / 2, mz = cz + (z0 + z1) / 2;
    // Outer wall, an inner row of square pillars and a corbelled roof.
    B.add(BOX, m.sandstone, mx, y + h / 2, mz, 0, yaw, 0, len, h, 0.6);
    const n = Math.floor(len / 2.6);
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    const ix = -Math.sign(x0 + x1) * (x0 === x1 ? 1 : 0) * 2.4, iz = -Math.sign(z0 + z1) * (z0 === z1 ? 1 : 0) * 2.4;
    for (let i = 0; i <= n; i++) {
      const px = cx + x0 + ux * (i * len / n) + ix, pz = cz + z0 + uz * (i * len / n) + iz;
      B.add(BOX, m.sandstone, px, y + h / 2, pz, 0, yaw, 0, 0.5, h, 0.5);
      k.colliders.add({ kind: 'box', x: px, z: pz, hx: 0.25, hz: 0.25, yaw, y0: y - 1, y1: y + h });
    }
    B.add(BOX, m.sandDark, mx + ix / 2, y + h + 0.5, mz + iz / 2, 0, yaw, 0, len + 0.4, 1, 3.2);
    k.colliders.add({ kind: 'box', x: mx, z: mz, hx: len / 2, hz: 0.3, yaw, y0: y - 1, y1: y + h });
    k.colliders.add({ kind: 'box', x: mx + ix / 2, z: mz + iz / 2, hx: len / 2, hz: 1.6, yaw, y0: y + h, y1: y + h + 1 });
  }
}

// --- The temple-mountain ------------------------------------------------------------------------------
function buildTempleMountain(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.wat;
  const g = 3;
  const B = k.batch;
  const [ox, oz] = ANGKOR.moatOuter, [ix, iz] = ANGKOR.moatInner;
  // The causeway across the south side of the moat, with naga balustrades.
  const c0 = cz - oz - 8, c1 = cz - iz + 1;
  B.add(BOX, m.laterite, cx, g - 0.1, (c0 + c1) / 2, 0, 0, 0, 9, 0.6, c1 - c0);
  for (const s of [-1, 1]) nagaRail(B, m.sandstone, cx + s * 4.6, c0, cx + s * 4.6, c1, g);
  // The outer enclosure wall on the island's edge, with a gopura (gate tower) over the causeway.
  const ex = ix - 3, ez = iz - 3;
  for (const [x0, z0, x1, z1] of [[-ex, ez, ex, ez], [-ex, -ez, -6, -ez], [6, -ez, ex, -ez], [-ex, -ez, -ex, ez], [ex, -ez, ex, ez]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    B.add(BOX, m.laterite, cx + (x0 + x1) / 2, g + 2, cz + (z0 + z1) / 2, 0, yaw, 0, 1.2, 4, len);
    k.colliders.add({ kind: 'box', x: cx + (x0 + x1) / 2, z: cz + (z0 + z1) / 2, hx: 0.6, hz: len / 2, yaw, y0: g - 2, y1: g + 4 });
  }
  B.add(roundArchWall(12, 6, 3, [{ x: 0, half: 2.4, spring: 3.4 }]), m.sandstone, cx, g - 0.3, cz - ez, 0, 0, 0);
  B.add(prang(2.6, 8), m.sandstone, cx, g + 5.7, cz - ez);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: cx + s * 4.3, z: cz - ez, hx: 1.7, hz: 1.5, yaw: 0, y0: g - 2, y1: g + 6 });
  // A causeway across the court to the libraries and reflecting ponds.
  B.add(BOX, m.laterite, cx, g + 0.3, cz - ez / 2 - 6, 0, 0, 0, 5, 0.6, ez - 14);
  for (const s of [-1, 1]) {
    const lx = cx + s * 16, lz = cz - 22;
    B.add(BOX, m.sandstone, lx, g + 0.8, lz, 0, 0, 0, 7, 1.6, 9);
    B.add(BOX, m.sandstone, lx, g + 3.4, lz, 0, 0, 0, 5.6, 3.6, 7.6);
    B.add(prang(2, 4.5), m.sandDark, lx, g + 5.2, lz);
    k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 3.5, hz: 4.5, yaw: 0, y0: g - 1, y1: g + 5.2 });
    B.add(BOX, m.water, cx + s * 8, g + 0.1, cz - 32, 0, 0, 0, 8, 0.1, 5);
  }
  // Three rising galleries, each a terrace above the last, with stairs up the south face.
  const tiers: [number, number, number][] = [[30, 24, 3], [22, 17, 3.4], [13, 11, 4]];
  let y = g;
  tiers.forEach(([hx2, hz2, h], i) => {
    B.add(BOX, m.laterite, cx, y + h / 2, cz + 6, 0, 0, 0, hx2 * 2, h, hz2 * 2);
    k.colliders.add({ kind: 'box', x: cx, z: cz + 6, hx: hx2, hz: hz2, yaw: 0, y0: y - 2, y1: y + h });
    stair(k, m.sandDark, cx, y, cz + 6 - hz2, Math.PI, 5, h, Math.ceil(h / 0.5));
    if (i < 2) gallery(k, m, cx, cz + 6, y + h, hx2 - 1, hz2 - 1, 2.8);
    // Corner towers on the second tier; the five-tower quincunx crowns the top.
    if (i === 1) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const tx = cx + sx * (hx2 - 3), tz = cz + 6 + sz * (hz2 - 3);
      B.add(BOX, m.sandstone, tx, y + h + 2.5, tz, 0, 0, 0, 5, 5, 5);
      B.add(prang(2.5, 14), m.sandstone, tx, y + h + 5, tz);
      k.colliders.add({ kind: 'box', x: tx, z: tz, hx: 2.5, hz: 2.5, yaw: 0, y0: y + h - 0.2, y1: y + h + 5 });
    }
    y += h;
  });
  B.add(BOX, m.sandstone, cx, y + 3, cz + 6, 0, 0, 0, 8, 6, 8);
  k.colliders.add({ kind: 'box', x: cx, z: cz + 6, hx: 4, hz: 4, yaw: 0, y0: y - 0.2, y1: y + 6 });
  B.add(prang(3.6, 22, 7), m.sandstone, cx, y + 6, cz + 6);
  B.add(new THREE.ConeGeometry(0.25, 1.6, 6), m.gold, cx, y + 28.6, cz + 6);
  // Lotus blooms and pads in the moat.
  const rr = rng(5150);
  for (let i = 0; i < 80; i++) {
    const side = Math.floor(rr() * 4), f = rr() * 2 - 1;
    const d = (ix + ox) / 2 + (rr() - 0.5) * 6, dz2 = (iz + oz) / 2 + (rr() - 0.5) * 6;
    const [x, z] = side === 0 ? [cx + f * ox, cz + dz2] : side === 1 ? [cx + f * ox, cz - dz2] : side === 2 ? [cx + d, cz + f * oz] : [cx - d, cz + f * oz];
    if (Math.abs(x - cx) < 8 && z < cz) continue;
    B.add(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 10), k.mats.tea, x, ANGKOR.waterLevel + 0.06, z);
    if (i % 4 === 0) B.add(new THREE.SphereGeometry(0.25, 8, 6), k.mats.lotus, x + 0.2, ANGKOR.waterLevel + 0.35, z);
  }
  k.avoid.push([cx, cz, 72]);
}

// --- The stupa lookout ------------------------------------------------------------------------------------
/**
 * A raised stone terrace south-west of the moat, looking across the water to
 * the temple-mountain, with a whitewashed stupa beside it and prayer flags
 * strung from its gilded spire: the view on the scroll's frontispiece.
 */
function buildLookout(k: ZoneKit, m: KMats): void {
  const B = k.batch;
  const [lx, lz] = ANGKOR.lookout;
  // The terrace: a stepped stone platform with its stair facing south, away from the view.
  const base = Math.min(terrainHeight(lx - 8, lz - 8), terrainHeight(lx + 8, lz - 8), terrainHeight(lx - 8, lz + 8), terrainHeight(lx + 8, lz + 8), terrainHeight(lx, lz));
  const top = base + 11;
  B.add(BOX, m.sandDark, lx, base + 2.5, lz, 0, 0, 0, 18, 5, 18);
  B.add(BOX, m.sandstone, lx, base + 8, lz, 0, 0, 0, 15, 6, 15);
  // The paving sits a hand above the core's top (no flicker between the two).
  B.add(BOX, m.slab, lx, top - 0.1, lz, 0, 0, 0, 15.6, 0.3, 15.6);
  // The paving, drawn in: a grid of joints across the slabs.
  for (let i = -2; i <= 2; i++) {
    B.add(BOX, m.joint, lx + i * 2.6, top + 0.052, lz, 0, 0, 0, 0.04, 0.004, 15.4);
    B.add(BOX, m.joint, lx, top + 0.052, lz + i * 2.6 + 1.3, 0, 0, 0, 15.4, 0.004, 0.04);
  }
  // Mouldings: a cornice on each stage, a band of carved frieze, and pilasters at the corners.
  B.add(BOX, m.sandstone, lx, base + 5.1, lz, 0, 0, 0, 18.6, 0.35, 18.6);
  B.add(BOX, m.sandDark, lx, top - 0.5, lz, 0, 0, 0, 15.5, 0.5, 15.5);
  B.add(BOX, m.sandDark, lx, base + 8, lz, 0, 0, 0, 15.2, 0.9, 15.2);
  B.add(BOX, m.joint, lx, base + 8, lz, 0, 0, 0, 15.25, 0.08, 15.25);
  for (const [px, pz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    B.add(BOX, m.sandstone, lx + px * 7.4, base + 8, lz + pz * 7.4, 0, 0, 0, 1, 6, 1);
    B.add(BOX, m.sandstone, lx + px * 8.9, base + 2.5, lz + pz * 8.9, 0, 0, 0, 1, 5, 1);
  }
  k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 9, hz: 9, yaw: 0, y0: base - 2, y1: base + 5 });
  k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 7.5, hz: 7.5, yaw: 0, y0: base - 2, y1: top + 0.05 });
  stair(k, m.sandDark, lx, base + 5, lz - 7.5, Math.PI, 5, 6, 12);
  stair(k, m.sandDark, lx, base, lz - 9, Math.PI, 6, 5, 10);
  // A low parapet with corner lions, open on the stair side.
  for (const [x0, z0, x1, z1] of [[-7.5, 7.5, 7.5, 7.5], [-7.5, -7.5, -7.5, 7.5], [7.5, -7.5, 7.5, 7.5], [-7.5, -7.5, -2.6, -7.5], [2.6, -7.5, 7.5, -7.5]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    B.add(BOX, m.sandDark, lx + (x0 + x1) / 2, top + 0.35, lz + (z0 + z1) / 2, 0, yaw, 0, 0.5, 0.7, len);
  }
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    B.add(BOX, m.sandstone, lx + sx * 7.5, top + 0.5, lz + sz * 7.5, 0, 0, 0, 1.1, 1, 1.1);
    B.add(new THREE.SphereGeometry(0.5, 8, 6), m.sandstone, lx + sx * 7.5, top + 1.3, lz + sz * 7.5);
  }
  k.avoid.push([lx, lz, 16]);
  // Below the terrace, between it and the moat: a paved way down to the water, a ruined gateway
  // across it, and a broken colonnade along the moat's edge (the view on the scroll's frontispiece).
  const [wx0, wz0] = ANGKOR.wat;
  const edgeZ = wz0 - ANGKOR.moatOuter[1] - 3;
  const path0 = lz + 9, pathX = lx + 6;
  for (let z = path0; z < edgeZ; z += 2.2) {
    const y = terrainHeight(pathX, z);
    B.add(BOX, m.slab, pathX, y + 0.08, z, 0, 0, 0, 3.6, 0.22, 2.1);
  }
  const gz = (path0 + edgeZ) / 2, gy = terrainHeight(pathX, gz);
  for (const sx of [-1, 1]) {
    B.add(BOX, m.sandstone, pathX + sx * 2.6, gy + 2.2, gz, 0, 0, 0, 1.1, 4.4, 1.1);
    k.colliders.add({ kind: 'box', x: pathX + sx * 2.6, z: gz, hx: 0.55, hz: 0.55, yaw: 0, y0: gy - 1, y1: gy + 4.4 });
  }
  B.add(BOX, m.sandDark, pathX - 0.8, gy + 4.7, gz, 0, 0, 0.12, 5.4, 0.7, 1.3);
  B.add(BOX, m.sandstone, pathX + 3.6, gy + 0.35, gz + 1.4, 0.3, 0.4, 0.2, 2.2, 0.7, 1.1);
  const rr = rng(4242);
  for (let i = 0; i < 9; i++) {
    const x = wx0 - ANGKOR.moatOuter[0] + 4 + i * 4.2;
    if (Math.abs(x - pathX) < 3.5) continue;
    const y = terrainHeight(x, edgeZ), h = 1.2 + rr() * 3.2;
    B.add(BOX, m.sandstone, x, y + h / 2, edgeZ, 0, 0, 0, 0.8, h, 0.8);
    B.add(BOX, m.sandDark, x, y + 0.2, edgeZ, 0, 0, 0, 1.2, 0.4, 1.2);
    if (h > 3) B.add(BOX, m.sandDark, x + 1.6, y + h + 0.25, edgeZ, 0, 0, 0, 3.6, 0.5, 1);
    k.colliders.add({ kind: 'box', x, z: edgeZ, hx: 0.6, hz: 0.6, yaw: 0, y0: y - 1, y1: y + h });
  }
  // Keep the view open: no trees between the lookout and the moat.
  const [wx, wz] = ANGKOR.wat;
  for (let t = 0.15; t < 0.75; t += 0.1) k.avoid.push([lx + (wx - lx) * t, lz + (wz - lz) * t, 12 + t * 16]);

  // The stupa: three square terraces, a bell dome, the square harmika and a gilded spire of rings.
  const [sx0, sz0] = ANGKOR.stupa;
  const sb = Math.min(terrainHeight(sx0 - 9, sz0 - 9), terrainHeight(sx0 + 9, sz0 + 9), terrainHeight(sx0 - 9, sz0 + 9), terrainHeight(sx0 + 9, sz0 - 9), terrainHeight(sx0, sz0));
  let y = sb;
  for (const [half, h] of [[9, 3], [7.4, 2.2], [6, 1.6]] as const) {
    B.add(BOX, m.plaster, sx0, y + h / 2, sz0, 0, 0, 0, half * 2, h, half * 2);
    B.add(BOX, m.sandDark, sx0, y + h + 0.08, sz0, 0, 0, 0, half * 2 + 0.3, 0.16, half * 2 + 0.3);
    k.colliders.add({ kind: 'box', x: sx0, z: sz0, hx: half, hz: half, yaw: 0, y0: sb - 2, y1: y + h });
    y += h;
  }
  stair(k, m.plaster, sx0, sb, sz0 - 9, Math.PI, 3, y - sb, Math.ceil((y - sb) / 0.4));
  // The bell: a drum, then a dome squashed a little, with a band of lotus moulding.
  B.add(new THREE.CylinderGeometry(4.9, 5.2, 1.2, 28), m.plaster, sx0, y + 0.6, sz0);
  B.add(new THREE.SphereGeometry(4.8, 28, 16, 0, TAU, 0, Math.PI / 2), m.plaster, sx0, y + 1.2, sz0, 0, 0, 0, 1, 1.15, 1);
  B.add(new THREE.TorusGeometry(4.95, 0.18, 6, 32), m.sandDark, sx0, y + 1.25, sz0, Math.PI / 2, 0, 0);
  k.colliders.add({ kind: 'cyl', x: sx0, z: sz0, r: 5, y0: y - 1, y1: y + 6.6 });
  const hy = y + 1.2 + 4.8 * 1.15;
  B.add(BOX, m.plaster, sx0, hy + 0.7, sz0, 0, 0, 0, 2.4, 1.4, 2.4);
  B.add(BOX, m.sandDark, sx0, hy + 1.5, sz0, 0, 0, 0, 2.8, 0.2, 2.8);
  // The spire: thirteen gilded rings tapering to a parasol and a finial.
  for (let i = 0; i < 13; i++) {
    const r = 1.05 - i * 0.065;
    B.add(new THREE.CylinderGeometry(r * 0.92, r, 0.36, 14), m.gold, sx0, hy + 1.8 + i * 0.38, sz0);
  }
  const tipY = hy + 1.8 + 13 * 0.38;
  B.add(new THREE.ConeGeometry(0.9, 0.5, 14), m.gold, sx0, tipY + 0.25, sz0);
  B.add(new THREE.ConeGeometry(0.2, 1.6, 8), m.gold, sx0, tipY + 1.3, sz0);
  k.avoid.push([sx0, sz0, 14]);

  // Prayer flags: strings from the spire down to the corners of the terraces and to the lookout.
  const anchors: [number, number, number][] = [
    [sx0 + 9, sb + 3, sz0 + 9], [sx0 - 9, sb + 3, sz0 + 9], [sx0 - 9, sb + 3, sz0 - 9], [sx0 + 9, sb + 3, sz0 - 9],
    [lx - 7.5, top + 1.8, lz + 7.5],
  ];
  const from = new THREE.Vector3(sx0, tipY - 0.6, sz0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  const FLAG = new THREE.PlaneGeometry(0.62, 0.48).translate(0, -0.26, 0);
  anchors.forEach(([ax, ay, az], li) => {
    const to = new THREE.Vector3(ax, ay, az);
    const len = from.distanceTo(to);
    const sag = len * 0.07;
    const n = Math.max(6, Math.floor(len / 0.85));
    const at = (t: number, out: THREE.Vector3): THREE.Vector3 => out.lerpVectors(from, to, t).setY(from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * sag);
    // The cord, in short straight pieces along the sag.
    for (let i = 0; i < 12; i++) {
      at(i / 12, a);
      at((i + 1) / 12, b);
      d.subVectors(b, a);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const e = new THREE.Euler().setFromQuaternion(q);
      B.add(new THREE.CylinderGeometry(0.025, 0.025, d.length(), 4), m.ink, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, e.x, e.y, e.z);
    }
    const yaw = Math.atan2(to.x - from.x, to.z - from.z) + Math.PI / 2;
    for (let i = 1; i < n; i++) {
      at(i / n, a);
      B.add(FLAG, m.flags[(i + li) % 5], a.x, a.y, a.z, 0, yaw, (i % 2 ? 1 : -1) * 0.06);
    }
  });
}

// --- Bayon: the temple of faces --------------------------------------------------------------------------
function buildBayon(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.bayon;
  const g = 4;
  const B = k.batch;
  B.add(BOX, m.laterite, cx, g + 1.5, cz, 0, 0, 0, 40, 3, 40);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 20, hz: 20, yaw: 0, y0: g - 2, y1: g + 3 });
  for (let side = 0; side < 4; side++) stair(k, m.sandDark, cx + Math.sin((side * Math.PI) / 2) * 20, g, cz + Math.cos((side * Math.PI) / 2) * 20, (side * Math.PI) / 2, 5, 3, 6);
  B.add(BOX, m.sandstone, cx, g + 4.5, cz, 0, 0, 0, 26, 3, 26);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 13, hz: 13, yaw: 0, y0: g + 2.8, y1: g + 6 });
  stair(k, m.sandDark, cx, g + 3, cz - 13, Math.PI, 4, 3, 6);
  // A forest of face towers round the central one: each smiles in all four directions.
  const top = g + 6;
  const tower = (x: number, z: number, h: number, s: number, yaw: number): void => {
    // A plinth course, the face storey, then receding tiers of lotus mouldings up to the bud.
    B.add(BOX, m.sandDark, x, top + 0.4, z, 0, yaw, 0, s + 0.5, 0.8, s + 0.5);
    B.add(BOX, m.sandstone, x, top + h / 2, z, 0, yaw, 0, s, h, s);
    towerFaces(B, m.sandstone, m.ink, x, top + h * 0.5, z, s / 2, s * 0.82, yaw);
    let y = top + h;
    for (let t = 0; t < 3; t++) {
      const w = s * (1.06 - t * 0.17);
      B.add(BOX, m.sandDark, x, y + 0.12, z, 0, yaw, 0, w + 0.25, 0.24, w + 0.25);
      B.add(BOX, m.sandstone, x, y + 0.24 + s * 0.11, z, 0, yaw, 0, w, s * 0.22, w);
      y += 0.24 + s * 0.22;
    }
    B.add(prang(s * 0.34, s * 1.1), m.sandDark, x, y, z, 0, yaw, 0);
    k.colliders.add({ kind: 'box', x, z, hx: s / 2, hz: s / 2, yaw, y0: top - 1, y1: top + h });
  };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.26;
    tower(cx + Math.sin(a) * 10, cz + Math.cos(a) * 10, 5.5 + (i % 3) * 0.8, 3.2, a);
  }
  tower(cx, cz, 9.5, 5.2, 0);
  k.avoid.push([cx, cz, 24]);
}

// --- Ta Prohm: gripped by the jungle -----------------------------------------------------------------------
function buildTaProhm(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.taprohm;
  const g = 4.5;
  const B = k.batch;
  const rr = rng(7171);
  // Galleries and gate towers half-fallen, blocks tumbled across the courts.
  gallery(k, m, cx, cz, g, 22, 18, 3);
  for (const [dx, dz] of [[0, -18], [0, 18], [-22, 0], [22, 0]] as const) {
    B.add(BOX, m.sandstone, cx + dx, g + 3, cz + dz, 0, 0, 0, 5, 6, 5);
    B.add(prang(2.2, 6), m.moss, cx + dx, g + 6, cz + dz);
    k.colliders.add({ kind: 'box', x: cx + dx, z: cz + dz, hx: 2.5, hz: 2.5, yaw: 0, y0: g - 1, y1: g + 6 });
  }
  B.add(BOX, m.sandstone, cx, g + 3.5, cz, 0, 0, 0, 7, 7, 7);
  B.add(prang(3, 8), m.moss, cx, g + 7, cz);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: 3.5, hz: 3.5, yaw: 0, y0: g - 1, y1: g + 7 });
  for (let i = 0; i < 24; i++) {
    const x = cx + (rr() - 0.5) * 44, z = cz + (rr() - 0.5) * 36;
    B.add(BOX, rr() < 0.4 ? m.moss : m.sandstone, x, g + 0.4, z, rr() * 0.4, rr() * 3, rr() * 0.4, 1.2 + rr(), 0.8, 0.9 + rr());
  }
  // The silk-cotton and strangler fig trees: pale trunks rising from the roofs, roots poured down the walls like wax.
  const trees: [number, number, number][] = [[-22, -6, 22], [22, 8, 26], [6, -18, 20], [-8, 18, 24], [14, -12, 18]];
  for (const [dx, dz, h] of trees) {
    const x = cx + dx, z = cz + dz;
    B.add(new THREE.CylinderGeometry(0.9, 1.6, h, 10), m.root, x, g + h / 2 + 2, z);
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * TAU + rr();
      const len = 5 + rr() * 4;
      B.add(new THREE.CylinderGeometry(0.22, 0.45, len, 6), m.root, x + Math.sin(a) * len * 0.4, g + 2.2, z + Math.cos(a) * len * 0.4, Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
    }
    for (let j = 0; j < 4; j++) B.add(new THREE.IcosahedronGeometry(3 + rr() * 2, 1), k.mats.foliageDark, x + (rr() - 0.5) * 6, g + h + 2 + rr() * 3, z + (rr() - 0.5) * 6, 0, 0, 0, 1, 0.6, 1);
    k.colliders.add({ kind: 'cyl', x, z, r: 1.5, y0: g - 1, y1: g + h });
  }
  k.avoid.push([cx, cz, 30]);
}

// --- The Terrace of the Elephants --------------------------------------------------------------------------
function buildElephantTerrace(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.elephants;
  const g = 4;
  const B = k.batch;
  const L = 44, D = 8, H = 3.6;
  B.add(BOX, m.laterite, cx, g + H / 2, cz, 0, 0, 0, L, H, D);
  k.colliders.add({ kind: 'box', x: cx, z: cz, hx: L / 2, hz: D / 2, yaw: 0, y0: g - 2, y1: g + H });
  // Life-size elephants marching along the face, trunks down as pillars.
  for (let i = 0; i < 12; i++) {
    const x = cx - L / 2 + 2 + i * 3.6, z = cz - D / 2 - 0.4;
    B.add(new THREE.SphereGeometry(1, 10, 8), m.sandstone, x, g + 2.4, z, 0, 0, 0, 1.4, 1.1, 0.5);
    B.add(new THREE.SphereGeometry(0.65, 10, 8), m.sandstone, x - 1.1, g + 2.7, z - 0.2);
    B.add(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 8), m.sandstone, x - 1.5, g + 1.2, z - 0.35);
  }
  for (const s of [-1, 1]) stair(k, m.sandDark, cx + s * 12, g, cz - D / 2, Math.PI, 4, H, 7);
  // The king's pavilion of wood once stood on top; its stone stumps remain.
  for (let i = 0; i < 8; i++) B.add(BOX, m.sandstone, cx - 10 + (i % 4) * 6.6, g + H + 0.7, cz - 2 + Math.floor(i / 4) * 4, 0, 0, 0, 0.6, 1.4, 0.6);
  k.avoid.push([cx, cz, 26]);
}

// --- Phnom Bakheng --------------------------------------------------------------------------------------
function buildBakheng(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.bakheng;
  const g = ANGKOR.bakhengTop;
  const B = k.batch;
  let y = g;
  for (let i = 0; i < 5; i++) {
    const half = 14 - i * 2.4, h = 2;
    B.add(BOX, m.laterite, cx, y + h / 2, cz, 0, 0, 0, half * 2, h, half * 2);
    k.colliders.add({ kind: 'box', x: cx, z: cz, hx: half, hz: half, yaw: 0, y0: y - (i === 0 ? 3 : 0.2), y1: y + h });
    for (let side = 0; side < 4; side++) stair(k, m.sandDark, cx + Math.sin((side * Math.PI) / 2) * half, y, cz + Math.cos((side * Math.PI) / 2) * half, (side * Math.PI) / 2, 2.6, h, 4);
    // Little towers on every terrace.
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(prang(0.8, 2.6), m.sandstone, cx + sx * (half - 1.3), y + h, cz + sz * (half - 1.3));
    y += h;
  }
  for (const [sx, sz] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const big = sx === 0;
    B.add(prang(big ? 2.4 : 1.4, big ? 10 : 6), m.sandstone, cx + sx * 2.6, y, cz + sz * 2.6);
  }
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 2.6, y0: y, y1: y + 9 });
  k.avoid.push([cx, cz, 18]);
}

// --- The Gate of Faces on the road from the south ---------------------------------------------------------
function buildGateOfFaces(k: ZoneKit, m: KMats): void {
  const [gx, gz] = ANGKOR.gate;
  const y = terrainHeight(gx, gz);
  const B = k.batch;
  B.add(roundArchWall(14, 9, 5, [{ x: 0, half: 2.8, spring: 5 }]), m.laterite, gx, y - 0.5, gz, 0, 0, 0);
  for (const s of [-1, 1]) k.colliders.add({ kind: 'box', x: gx + s * 5, z: gz, hx: 2, hz: 2.5, yaw: 0, y0: y - 2, y1: y + 8.5 });
  B.add(BOX, m.sandstone, gx, y + 11, gz, 0, 0, 0, 6, 4, 6);
  towerFaces(B, m.sandstone, m.ink, gx, y + 11, gz, 3, 2.6);
  B.add(prang(2.8, 8), m.sandstone, gx, y + 13, gz);
  // Walls running off into the jungle, and the churning gods along the approach.
  for (const s of [-1, 1]) {
    B.add(BOX, m.laterite, gx + s * 22, y + 2.5, gz, 0, 0, 0, 30, 5, 1.6);
    k.colliders.add({ kind: 'box', x: gx + s * 22, z: gz, hx: 15, hz: 0.8, yaw: 0, y0: y - 2, y1: y + 5 });
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = gx + s * 4.6, z = gz - 6 - i * 2.4, ty = terrainHeight(x, z);
      B.add(new THREE.CylinderGeometry(0.45, 0.55, 2, 8), m.sandstone, x, ty + 1, z);
      B.add(new THREE.SphereGeometry(0.45, 8, 6), m.sandstone, x, ty + 2.3, z);
    }
    nagaRail(B, m.sandstone, gx + s * 3.8, gz - 22, gx + s * 3.8, gz - 3, y);
  }
}

// --- The Churning Field: Kala Rahu's arena ----------------------------------------------------------------
function buildChurningField(k: ZoneKit, m: KMats): void {
  const [cx, cz] = ANGKOR.field;
  const g = 5;
  const B = k.batch;
  // Two great naga bodies coil round the field, held by rows of stone gods and demons in the tug-of-war.
  for (const side of [-1, 1]) {
    const z = cz + side * 34;
    B.add(new THREE.CylinderGeometry(0.9, 0.9, 64, 10), m.sandstone, cx, g + 2.2, z, Math.PI / 2, Math.PI / 2, 0);
    for (let i = 0; i < 9; i++) {
      const x = cx - 28 + i * 7;
      B.add(new THREE.CylinderGeometry(0.8, 1, 3.4, 8), m.sandstone, x, g + 1.7, z + side * 1.2);
      B.add(new THREE.SphereGeometry(0.8, 10, 8), side > 0 ? m.sandstone : m.sandDark, x, g + 4, z + side * 1.2);
      k.colliders.add({ kind: 'cyl', x, z: z + side * 1.2, r: 1, y0: g - 1, y1: g + 4.6 });
    }
    k.colliders.add({ kind: 'box', x: cx, z, hx: 32, hz: 0.9, yaw: 0, y0: g - 1, y1: g + 3.1 });
    // The serpent's seven-headed hood at one end.
    nagaRail(B, m.sandstone, cx - 34, z, cx - 32, z, g + 1.4);
  }
  // A churning pivot at the centre: the mountain Mandara on the back of a turtle.
  B.add(new THREE.SphereGeometry(3, 12, 8, 0, TAU, 0, Math.PI / 2), m.moss, cx, g, cz, 0, 0, 0, 1.4, 0.6, 1.8);
  k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 3.8, y0: g - 1, y1: g + 1.6 });
}

// --- The floating village on the Tonlé Sap -----------------------------------------------------------------
function buildFloatingVillage(k: ZoneKit, m: KMats): void {
  const A = ANGKOR;
  const B = k.batch;
  const rr = rng(6262);
  const up = 3.2;
  // Houses on tall stilts so the monsoon flood passes beneath, joined by plank walkways.
  const houses: [number, number, number][] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rr() * 0.2, e = 0.55 + rr() * 0.25;
    houses.push([A.lake[0] + Math.cos(a) * A.lakeA * e, A.lake[1] + Math.sin(a) * A.lakeB * e, a + Math.PI / 2]);
  }
  houses.forEach(([x, z, yaw], i) => {
    const floor = A.waterLevel + up;
    for (const [lx, lz] of [[-2.4, -1.8], [2.4, -1.8], [-2.4, 1.8], [2.4, 1.8], [0, -1.8], [0, 1.8]]) {
      const px = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), pz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      B.add(CYL, m.wood, px, floor - 3, pz, 0, 0, 0, 0.22, 6.4, 0.22);
    }
    B.add(BOX, m.wood, x, floor, z, 0, yaw, 0, 6, 0.2, 4.4);
    B.add(BOX, i % 3 ? m.wood : m.saffron, x, floor + 1.4, z, 0, yaw, 0, 5, 2.6, 3.4);
    const roof = new THREE.ConeGeometry(4, 2.2, 4, 1);
    B.add(roof, i % 2 ? m.thatch : m.tile, x, floor + 3.8, z, 0, yaw + Math.PI / 4, 0, 1, 1, 0.75);
    k.colliders.add({ kind: 'box', x, z, hx: 3, hz: 2.2, yaw, y0: floor - 0.2, y1: floor + 0.1 });
    k.colliders.add({ kind: 'box', x, z, hx: 2.5, hz: 1.7, yaw, y0: floor, y1: floor + 2.8 });
    // A walkway to the next house.
    const [nx, nz] = houses[(i + 1) % houses.length];
    const len = Math.hypot(nx - x, nz - z), wy = Math.atan2(nx - x, nz - z);
    if (len < 40) {
      B.add(BOX, m.wood, (x + nx) / 2, floor - 0.05, (z + nz) / 2, 0, wy, 0, 1.2, 0.12, len);
      k.colliders.add({ kind: 'box', x: (x + nx) / 2, z: (z + nz) / 2, hx: 0.6, hz: len / 2, yaw: wy, y0: floor - 0.3, y1: floor + 0.05 });
    }
  });
  // A long jetty out from the west shore so you can walk into the village.
  const jx0 = A.lake[0] - A.lakeA - 4, jz = A.lake[1] + 4, floor = A.waterLevel + up;
  const [hx, hz] = houses.reduce((best, h) => (h[0] < best[0] ? h : best), houses[0]);
  const jl = Math.hypot(hx - jx0, hz - jz), jy = Math.atan2(hx - jx0, hz - jz);
  B.add(BOX, m.wood, (jx0 + hx) / 2, floor - 0.05, (jz + hz) / 2, 0, jy, 0, 1.6, 0.14, jl);
  k.colliders.add({ kind: 'box', x: (jx0 + hx) / 2, z: (jz + hz) / 2, hx: 0.8, hz: jl / 2, yaw: jy, y0: floor - 0.3, y1: floor + 0.05 });
  const sy = terrainHeight(jx0, jz);
  for (let i = 0; i < 6; i++) {
    const top = sy + ((floor - sy) * (i + 1)) / 6;
    k.batch.add(BOX, m.wood, jx0 - (5 - i) * 0.8, (sy + top) / 2, jz, 0, 0, 0, 0.8, top - sy + 0.1, 1.6);
    k.colliders.add({ kind: 'box', x: jx0 - (5 - i) * 0.8, z: jz, hx: 0.4, hz: 0.8, yaw: 0, y0: sy - 1, y1: top });
  }
  // Floating gardens and fish traps.
  for (let i = 0; i < 20; i++) {
    const a = rr() * TAU, e = 0.3 + rr() * 0.6;
    const x = A.lake[0] + Math.cos(a) * A.lakeA * e, z = A.lake[1] + Math.sin(a) * A.lakeB * e;
    B.add(new THREE.CylinderGeometry(1.4, 1.4, 0.15, 10), k.mats.tea, x, A.waterLevel + 0.08, z);
  }
  k.avoid.push([A.lake[0], A.lake[1], A.lakeA + 6]);
}

// --- Horizon: the Kulen hills and the jungle canopy ----------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  const ranges: [number, number, number, number, number, number][] = [[0, 640, 90, 380, 41, 0x4a6a3a], [-460, 480, 70, 300, 42, 0x4a6a3a], [480, 460, 80, 300, 43, 0x4a6a3a], [-640, -60, 40, 300, 44, 0x3a5a2e], [640, -160, 35, 300, 45, 0x3a5a2e], [80, -640, 30, 360, 46, 0x3a5a2e]];
  for (const [x0, z0, h, w, seed, col] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.5, h * 1.2, seed), k.mats.far(col, 0.5), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  // A lone prang of a far temple poking above the canopy.
  const px = -360 * HORIZON_SCALE, pz = 520 * HORIZON_SCALE;
  k.farBatch.add(prang(12, 60), k.mats.far(0x9a9a8a, 0.45), px, terrainHeight(px, pz) + 30, pz);
  k.farBatch.add(roughen(new THREE.DodecahedronGeometry(30, 1), 0.2, 9, 0.1), k.mats.far(0x3a5a2e, 0.5), px, terrainHeight(px, pz), pz, 0, 0, 0, 1.6, 1.4, 1.6);
}
