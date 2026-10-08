import * as THREE from 'three';
import { GeoBatch } from './GeoBatch';
import { rng, randRange } from '../core/math';

/** Shared unit primitives (transformed + merged by GeoBatch). */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL12 = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const CONE8 = new THREE.ConeGeometry(0.5, 1, 8);
const PYR = new THREE.ConeGeometry(0.5, 1, 4);

export interface LandmarkMaterials {
  stone: THREE.Material;
  stoneDark: THREE.Material;
  ink: THREE.Material;
  glow: THREE.Material;
}

/** Equilateral pointed (gothic) arch as a closed path, springing at y=s. */
function gothicArchPath(cx: number, halfSpan: number, spring: number, path: THREE.Path): THREE.Path {
  const a = halfSpan;
  path.moveTo(cx - a, 0);
  path.lineTo(cx - a, spring);
  const steps = 10;
  // Left arc: centred on the right springing point.
  for (let i = 1; i <= steps; i++) {
    const t = Math.PI - (i / steps) * (Math.PI / 3);
    path.lineTo(cx + a + Math.cos(t) * 2 * a, spring + Math.sin(t) * 2 * a);
  }
  // Right arc: centred on the left springing point.
  for (let i = 1; i <= steps; i++) {
    const t = Math.PI / 3 - (i / steps) * (Math.PI / 3);
    path.lineTo(cx - a + Math.cos(t) * 2 * a, spring + Math.sin(t) * 2 * a);
  }
  path.lineTo(cx + a, 0);
  path.lineTo(cx - a, 0);
  return path;
}

/** A flat wall with gothic window openings, extruded to `depth`. */
export function windowedWall(width: number, height: number, depth: number, windows: { x: number; y: number; span: number; spring: number }[], roseRadius = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.lineTo(-width / 2, 0);
  for (const w of windows) {
    const hole = new THREE.Path();
    gothicArchPath(w.x, w.span, w.spring, hole);
    // Lift the hole off the ground.
    const pts = hole.getPoints().map((p) => new THREE.Vector2(p.x, p.y + w.y));
    shape.holes.push(new THREE.Path(pts));
  }
  if (roseRadius > 0) {
    const rose = new THREE.Path();
    rose.absarc(0, height * 0.68, roseRadius, 0, Math.PI * 2, true);
    shape.holes.push(rose);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Ruined mesa castle — the dominant landmark on the horizon (ref 02–04 s). */
export function buildMesaCastle(b: GeoBatch, m: LandmarkMaterials, x: number, y: number, z: number, seed: number): void {
  const r = rng(seed);
  const mesaH = 46;
  b.add(new THREE.CylinderGeometry(52, 70, mesaH, 11, 2), m.stone, x, y + mesaH / 2 - 6, z, 0, 0.3, 0);
  const top = y + mesaH - 6;
  // Keep.
  b.add(BOX, m.stone, x, top + 14, z, 0, 0.1, 0, 26, 28, 20);
  // Corner towers with broken or spired tops.
  const corners = [[-16, -13], [16, -13], [-16, 13], [16, 13]];
  for (const [cx, cz] of corners) {
    const h = 30 + r() * 16;
    b.add(CYL12, m.stone, x + cx, top + h / 2, z + cz, 0, 0, 0, 7, h, 7);
    if (r() > 0.4) b.add(CONE8, m.stoneDark, x + cx, top + h + 6, z + cz, 0, 0, 0, 7.5, 12, 7.5);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.add(BOX, m.stone, x + cx + Math.cos(a) * 3.4, top + h + 0.9, z + cz + Math.sin(a) * 3.4, 0, -a, 0, 1.2, 1.8, 1.2);
    }
  }
  // Central cathedral spire.
  b.add(BOX, m.stone, x, top + 34, z, 0, 0.1, 0, 9, 14, 9);
  b.add(PYR, m.stoneDark, x, top + 52, z, 0, Math.PI / 4 + 0.1, 0, 10, 22, 10);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.1;
    b.add(CONE8, m.stoneDark, x + Math.cos(a) * 6, top + 45, z + Math.sin(a) * 6, 0, 0, 0, 1.6, 8, 1.6);
  }
  // Curtain walls with crenellations around the mesa rim.
  for (let k = 0; k < 18; k++) {
    if (r() < 0.25) continue; // ruined gaps
    const a = (k / 18) * Math.PI * 2;
    const wx = x + Math.cos(a) * 44, wz = z + Math.sin(a) * 44;
    const h = 6 + r() * 6;
    b.add(BOX, m.stone, wx, top + h / 2, wz, 0, -a + Math.PI / 2, 0, 15, h, 2.2);
    for (let c = -2; c <= 2; c++) {
      const ox = Math.cos(a + Math.PI / 2) * c * 3, oz = Math.sin(a + Math.PI / 2) * c * 3;
      b.add(BOX, m.stone, wx + ox, top + h + 0.8, wz + oz, 0, -a + Math.PI / 2, 0, 1.4, 1.6, 2.2);
    }
  }
  // A cascade of steps cut into the mesa.
  for (let s = 0; s < 10; s++) {
    b.add(BOX, m.stoneDark, x - 30 + s * 2.2, y + s * 4, z - 58 + s * 2, 0, 0.5, 0, 10, 2, 4);
  }
}

/** Roofless cathedral ruin with gothic windows and a rose window. */
export function buildCathedral(b: GeoBatch, m: LandmarkMaterials, x: number, y: number, z: number, yaw: number, seed: number): void {
  const r = rng(seed);
  const facade = windowedWall(30, 38, 2.4, [{ x: 0, y: 0, span: 4, spring: 9 }], 5);
  const side = windowedWall(52, 22, 2, [
    { x: -18, y: 5, span: 2.4, spring: 6 }, { x: -6, y: 5, span: 2.4, spring: 6 },
    { x: 6, y: 5, span: 2.4, spring: 6 }, { x: 18, y: 5, span: 2.4, spring: 6 },
  ]);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const place = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  let [px, pz] = place(0, 0);
  b.add(facade, m.stone, px, y, pz, 0, yaw, 0);
  // Twin towers flanking the facade.
  for (const s of [-1, 1]) {
    [px, pz] = place(s * 17, 0);
    const h = 44 + r() * 10;
    b.add(BOX, m.stone, px, y + h / 2, pz, 0, yaw, 0, 6, h, 6);
    b.add(PYR, m.stoneDark, px, y + h + 6, pz, 0, yaw + Math.PI / 4, 0, 6.5, 12, 6.5);
  }
  // Side walls (one broken lower).
  for (const s of [-1, 1]) {
    [px, pz] = place(s * 14, -26);
    b.add(side, m.stone, px, y, pz, 0, yaw + Math.PI / 2, 0, 1, s > 0 ? 1 : 0.7, 1);
  }
  // Apse fragments and fallen blocks.
  for (let k = 0; k < 14; k++) {
    [px, pz] = place(randRange(r, -20, 20), randRange(r, -60, -10));
    const s = 1 + r() * 2.5;
    b.add(BOX, m.stoneDark, px, y + s * 0.4, pz, r(), r() * 3, r(), s * 1.6, s, s * 1.2);
  }
}

/** Free-standing gothic gate with pinnacles (ref 42–52 s). */
export function buildGothicGate(b: GeoBatch, m: LandmarkMaterials, x: number, y: number, z: number, yaw: number): void {
  const wall = windowedWall(34, 44, 5, [{ x: 0, y: 0, span: 7.5, spring: 16 }]);
  b.add(wall, m.stone, x, y, z, 0, yaw, 0);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (const s of [-1, 1]) {
    const px = x + s * 19 * cs, pz = z - s * 19 * sn;
    b.add(BOX, m.stone, px, y + 26, pz, 0, yaw, 0, 6, 52, 7);
    b.add(PYR, m.stone, px, y + 58, pz, 0, yaw + Math.PI / 4, 0, 6.5, 12, 6.5);
    for (let k = 0; k < 3; k++) {
      const kx = x + (s * 19 + (k - 1) * 2.2) * cs, kz = z - (s * 19 + (k - 1) * 2.2) * sn;
      b.add(CONE8, m.stone, kx, y + 54 + k * 0.5, kz, 0, 0, 0, 0.9, 6, 0.9);
    }
  }
  for (let k = -3; k <= 3; k++) {
    const px = x + k * 4.2 * cs, pz = z - k * 4.2 * sn;
    b.add(CONE8, m.stone, px, y + 47, pz, 0, 0, 0, 1.2, 6 + (3 - Math.abs(k)) * 1.5, 1.2);
  }
}

/** Broken colonnade. */
export function buildColonnade(b: GeoBatch, m: LandmarkMaterials, x: number, y: number, z: number, yaw: number, count: number, seed: number): void {
  const r = rng(seed);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (let i = 0; i < count; i++) {
    const lx = (i - count / 2) * 5;
    const px = x + lx * cs, pz = z - lx * sn;
    const broken = r() < 0.25;
    const h = broken ? 4 + r() * 6 : 14;
    b.add(CYL12, m.stone, px, y + h / 2, pz, 0, 0, 0, 2.2, h, 2.2);
    b.add(BOX, m.stone, px, y + 0.5, pz, 0, yaw, 0, 3.2, 1, 3.2);
    if (!broken) b.add(BOX, m.stone, px, y + h + 0.5, pz, 0, yaw, 0, 3, 1, 3);
    if (!broken && i < count - 1 && r() > 0.3) {
      const mx = x + (lx + 2.5) * cs, mz = z - (lx + 2.5) * sn;
      b.add(BOX, m.stone, mx, y + h + 1.6, mz, 0, yaw, 0, 5.4, 1.4, 2.6);
    }
  }
}

/** Tapered four-sided obelisk / standing stone with a pyramid cap. */
const _om = new THREE.Matrix4();
const _ol = new THREE.Matrix4();
const _oq = new THREE.Quaternion();
const _oe = new THREE.Euler();
export function addObelisk(b: GeoBatch, mat: THREE.Material, x: number, y: number, z: number, h: number, w: number, tiltX: number, tiltZ: number, yaw: number): void {
  _oe.set(tiltX, yaw + Math.PI / 4, tiltZ, 'YXZ');
  _oq.setFromEuler(_oe);
  _om.compose(new THREE.Vector3(x, y - 0.5, z), _oq, new THREE.Vector3(1, 1, 1));
  const shaft = new THREE.CylinderGeometry(w * 0.36, w * 0.7, h, 4);
  _ol.makeTranslation(0, h / 2, 0);
  b.addMatrix(shaft, mat, _om.clone().multiply(_ol));
  const cap = new THREE.ConeGeometry(w * 0.36, w * 0.7, 4);
  _ol.makeTranslation(0, h + w * 0.35, 0);
  b.addMatrix(cap, mat, _om.clone().multiply(_ol));
}

/** The great monolith with its seam of light (ref 44–52 s). `yaw` turns the seam toward +Z local. */
export function buildMonolith(b: GeoBatch, m: LandmarkMaterials, x: number, y: number, z: number, yaw: number): void {
  const h = 120, rTop = 7, rBot = 15;
  b.add(new THREE.CylinderGeometry(rTop, rBot, h, 4), m.stone, x, y + h / 2 - 2, z, 0, yaw + Math.PI / 4, 0);
  // Tapered emissive seam hugging the front face.
  const fBot = rBot * Math.SQRT1_2 + 0.06, fTop = rTop * Math.SQRT1_2 + 0.06;
  const hw = 0.55;
  const seam = new THREE.BufferGeometry();
  seam.setAttribute('position', new THREE.Float32BufferAttribute([
    -hw, -h / 2, fBot, hw, -h / 2, fBot, hw, h / 2, fTop, -hw, h / 2, fTop,
  ], 3));
  seam.setIndex([0, 1, 2, 0, 2, 3]);
  seam.computeVertexNormals();
  b.add(seam, m.glow, x, y + h / 2 - 2, z, 0, yaw, 0);
  b.add(BOX, m.stone, x, y + 1, z, 0, yaw, 0, 36, 4, 36);
}

/** Rounded white stone tablet (ref 26–32 s). */
export function tabletGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const w = 1.4, h = 4.2, rr = 0.6;
  s.moveTo(-w + rr, 0);
  s.lineTo(w - rr, 0);
  s.lineTo(w, 0);
  s.lineTo(w, h - rr);
  s.quadraticCurveTo(w, h, w - rr, h);
  s.lineTo(-w + rr, h);
  s.quadraticCurveTo(-w, h, -w, h - rr);
  s.lineTo(-w, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
  g.translate(0, 0, -0.35);
  return g;
}
