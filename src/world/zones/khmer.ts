import * as THREE from 'three';
import type { GeoBatch } from '../GeoBatch';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lathe } from './shapes';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const prangCache = new Map<string, THREE.BufferGeometry>();
/** An upright half disc (the naga's hood fan), facing local +Z. */
const HOOD = (() => {
  const g = new THREE.CylinderGeometry(1.05, 1.05, 0.14, 14, 1, false, Math.PI / 2, Math.PI);
  g.rotateX(Math.PI / 2);
  return g;
})();

/**
 * A prang: the lotus-bud tower of a Khmer temple, built up in stepped tiers
 * that narrow to a point. Base radius r at y = 0, height h. Square in plan
 * (4 segments, turned 45° so the faces line up with the axes).
 */
export function prang(r: number, h: number, tiers = 6): THREE.BufferGeometry {
  const key = `${r}|${h}|${tiers}`;
  let g = prangCache.get(key);
  if (g) return g;
  const p: [number, number][] = [[r, 0], [r, h * 0.28]];
  // Each tier: a ledge out, a bulge up, a waist in — like a corncob of lotus petals.
  for (let i = 0; i < tiers; i++) {
    const t0 = 0.28 + (i / tiers) * 0.62, t1 = 0.28 + ((i + 1) / tiers) * 0.62;
    const rr = r * (1 - (i / tiers) * 0.85);
    p.push([rr * 1.06, h * t0], [rr * 0.98, h * (t0 + t1) / 2], [rr * 0.82, h * t1]);
  }
  p.push([r * 0.12, h * 0.94], [0.001, h]);
  g = lathe(p, 4);
  g.rotateY(Math.PI / 4);
  // Lathe radius is to the corners; scale so the flat faces sit at ±r.
  g.scale(Math.SQRT2, 1, Math.SQRT2);
  prangCache.set(key, g);
  return g;
}

/** Position and normal only, unindexed: the shape every merged part must share. */
function bare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  return n;
}

/** An arc of a tube in the face's plane, centred on `at` (radians; -PI/2 = a smile, +PI/2 = a brow). */
function arc(radius: number, tube: number, span: number, at: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(radius, tube, 6, 18, span);
  g.rotateZ(at - span / 2);
  return g;
}

function part(g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  g.scale(sx, sy, sz);
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return bare(g);
}

let faceGeos: { stone: THREE.BufferGeometry; ink: THREE.BufferGeometry } | null = null;

/**
 * One sculpted Bayon face, a unit tall, looking down +Z from a wall at z = 0: a full oval face under a
 * jewelled diadem, arched brows, heavy lids lowered over the eyes, a broad nose, cheeks lifted by the
 * famous smile, full lips, a rounded chin and long ear lobes. The stone and its ink lines (lid lines,
 * the mouth's line, nostrils) are separate so the lines can be drawn dark.
 */
function bayonFace(): { stone: THREE.BufferGeometry; ink: THREE.BufferGeometry } {
  if (faceGeos) return faceGeos;
  const half = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 22, 16, 0, Math.PI);
  const ball = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 14, 10);
  const stone: THREE.BufferGeometry[] = [
    // The face: a front half-oval standing out of the wall.
    part(half(0.5), 0, -0.02, 0, 0.88, 1.12, 0.42),
    // The diadem: a band across the brow and a row of lotus petals above it.
    part(new THREE.BoxGeometry(1, 0.13, 0.26), 0, 0.5, 0.06),
    part(new THREE.BoxGeometry(1.06, 0.04, 0.28), 0, 0.43, 0.07),
    ...[-2, -1, 0, 1, 2].map((i) => part(new THREE.ConeGeometry(0.075, 0.2 - Math.abs(i) * 0.02, 4), i * 0.19, 0.66, 0.06, 1, 1, 0.45, 0, Math.PI / 4)),
    // Arched brows, and the lowered lids under them.
    ...[-1, 1].map((sd) => part(arc(0.15, 0.03, Math.PI * 0.7, Math.PI / 2), sd * 0.18, 0.2, 0.17, 1, 0.85, 1)),
    ...[-1, 1].map((sd) => part(ball(0.11), sd * 0.18, 0.1, 0.15, 1.25, 0.55, 0.55)),
    // The nose, broad at the nostrils.
    part(ball(0.1), 0, 0.0, 0.2, 0.8, 1.9, 0.9),
    ...[-1, 1].map((sd) => part(ball(0.055), sd * 0.065, -0.12, 0.2, 1, 0.8, 0.9)),
    // Cheeks lifted by the smile.
    ...[-1, 1].map((sd) => part(ball(0.13), sd * 0.24, -0.12, 0.14, 1, 0.8, 0.7)),
    // Full lips curving up at the corners, and a rounded chin.
    part(arc(0.17, 0.042, Math.PI * 0.6, -Math.PI / 2), 0, -0.13, 0.19, 1, 0.8, 1),
    part(arc(0.15, 0.05, Math.PI * 0.5, -Math.PI / 2), 0, -0.19, 0.18, 1, 0.75, 1),
    part(ball(0.12), 0, -0.47, 0.12, 1.1, 0.8, 0.8),
    // Long ear lobes, as on the Buddha.
    ...[-1, 1].map((sd) => part(new THREE.CapsuleGeometry(0.05, 0.36, 4, 8), sd * 0.47, -0.04, 0.03, 1, 1, 0.7)),
  ];
  const ink: THREE.BufferGeometry[] = [
    // The lid lines, curving down: eyes lowered in calm.
    ...[-1, 1].map((sd) => part(arc(0.12, 0.014, Math.PI * 0.55, -Math.PI / 2), sd * 0.18, 0.13, 0.205, 1, 0.5, 1)),
    // The line between the lips, the smile drawn in.
    part(arc(0.19, 0.012, Math.PI * 0.62, -Math.PI / 2), 0, -0.12, 0.215, 1, 0.75, 1),
    // Nostrils.
    ...[-1, 1].map((sd) => part(ball(0.022), sd * 0.05, -0.15, 0.245)),
    // The carver's lightest lines: the creases the smile lifts at the corners of the mouth.
    ...[-1, 1].map((sd) => part(arc(0.08, 0.007, Math.PI * 0.4, sd > 0 ? 0.15 : Math.PI - 0.15), sd * 0.14, -0.15, 0.22)),
  ];
  faceGeos = { stone: mergeGeometries(stone, false)!, ink: mergeGeometries(ink, false)! };
  return faceGeos;
}

/**
 * The calm smiling faces of the Bayon, one on each side of a square tower, sculpted in deep relief.
 * `half` is the tower's half-width at height y (face centre), `s` the face size.
 */
export function towerFaces(B: GeoBatch, mat: THREE.Material, dark: THREE.Material, x: number, y: number, z: number, half: number, s: number, yaw = 0): void {
  const f = bayonFace();
  const h = s * 1.15;
  for (let i = 0; i < 4; i++) {
    const a = yaw + (i * Math.PI) / 2;
    const fx = Math.sin(a), fz = Math.cos(a);
    const px = x + fx * half, pz = z + fz * half;
    B.add(f.stone, mat, px, y, pz, 0, a, 0, h, h, h);
    B.add(f.ink, dark, px, y, pz, 0, a, 0, h, h, h);
  }
}

/** A naga balustrade: a serpent body on short posts along a line, rearing into a seven-headed hood at the far end. */
export function nagaRail(B: GeoBatch, mat: THREE.Material, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
  B.add(new THREE.CylinderGeometry(0.28, 0.28, len, 8), mat, (x0 + x1) / 2, y + 0.9, (z0 + z1) / 2, Math.PI / 2, yaw, 0);
  const n = Math.max(2, Math.floor(len / 3));
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    B.add(BOX, mat, x0 + (x1 - x0) * f, y + 0.45, z0 + (z1 - z0) * f, 0, yaw, 0, 0.35, 0.9, 0.35);
  }
  // The hood: seven heads fanned out at the end of the rail.
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  B.add(new THREE.CylinderGeometry(0.4, 0.5, 1.6, 8), mat, x0, y + 1.1, z0);
  for (let j = -3; j <= 3; j++) {
    const lift = 2.3 - Math.abs(j) * 0.18;
    B.add(new THREE.SphereGeometry(0.26, 8, 6), mat, x0 + rx * j * 0.3 - fx * 0.2, y + lift, z0 + rz * j * 0.3 - fz * 0.2, 0, yaw, 0, 1, 1.3, 0.9);
  }
  B.add(HOOD, mat, x0 - fx * 0.45, y + 1.5, z0 - fz * 0.45, 0, yaw, 0);
}
