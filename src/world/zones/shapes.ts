import * as THREE from 'three';

/**
 * Reusable architectural geometry for zone builders. All shapes are built
 * in local space (origin at ground centre unless noted) and merged later.
 */

/** Rectangular wall with round-arched openings, extruded along Z (centred). */
export function roundArchWall(width: number, height: number, depth: number, arches: { x: number; half: number; spring: number; y?: number }[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.lineTo(-width / 2, 0);
  for (const a of arches) {
    const y0 = a.y ?? 0;
    const hole = new THREE.Path();
    hole.moveTo(a.x - a.half, y0);
    hole.lineTo(a.x - a.half, y0 + a.spring);
    for (let i = 1; i <= 16; i++) {
      const t = Math.PI - (i / 16) * Math.PI;
      hole.lineTo(a.x + Math.cos(t) * a.half, y0 + a.spring + Math.sin(t) * a.half);
    }
    hole.lineTo(a.x + a.half, y0);
    hole.lineTo(a.x - a.half, y0);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Equilateral pointed arch opening path helper for iwans and gates. */
export function pointedArchWall(width: number, height: number, depth: number, arches: { x: number; half: number; spring: number; y?: number }[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.lineTo(-width / 2, 0);
  for (const a of arches) {
    const y0 = a.y ?? 0;
    const hole = new THREE.Path();
    hole.moveTo(a.x - a.half, y0);
    hole.lineTo(a.x - a.half, y0 + a.spring);
    for (let i = 1; i <= 10; i++) {
      const t = Math.PI - (i / 10) * (Math.PI / 3);
      hole.lineTo(a.x + a.half + Math.cos(t) * 2 * a.half, y0 + a.spring + Math.sin(t) * 2 * a.half);
    }
    for (let i = 1; i <= 10; i++) {
      const t = Math.PI / 3 - (i / 10) * (Math.PI / 3);
      hole.lineTo(a.x - a.half + Math.cos(t) * 2 * a.half, y0 + a.spring + Math.sin(t) * 2 * a.half);
    }
    hole.lineTo(a.x + a.half, y0);
    hole.lineTo(a.x - a.half, y0);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Lathe from [radius, y] pairs, bottom to top. */
export function lathe(profile: [number, number][], segments = 24): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), segments);
}

/** Onion dome (Taj Mahal style) of radius r, base at y=0. */
export function onionDome(r: number, segments = 28): THREE.BufferGeometry {
  const p: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    // Bulb that swells past the drum then pinches to a point.
    const rad = r * (Math.sin(t * Math.PI * 0.92) * 1.12 + (1 - t) * 0.1) * (1 - t * t * 0.95);
    p.push([rad, t * r * 2.1]);
  }
  p.push([0.001, r * 2.15]);
  return lathe(p, segments);
}

/** Bell-shaped Sri Lankan stupa (dagoba), base at y=0, total height ~2.4*r. */
export function dagoba(r: number): THREE.BufferGeometry[] {
  return [
    lathe([[r * 1.25, 0], [r * 1.25, r * 0.12], [r * 1.15, r * 0.12], [r * 1.15, r * 0.24], [r * 1.05, r * 0.24], [r * 1.05, r * 0.36]], 32),
    (() => {
      const g = new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1, 0.92, 1);
      g.translate(0, r * 0.36, 0);
      return g;
    })(),
    (() => {
      const g = new THREE.BoxGeometry(r * 0.42, r * 0.28, r * 0.42);
      g.translate(0, r * 1.36, 0);
      return g;
    })(),
    lathe([[r * 0.16, r * 1.5], [r * 0.12, r * 1.9], [r * 0.08, r * 2.2], [r * 0.02, r * 2.45]], 16),
  ];
}

/** Hip roof (four-sided pyramid) of footprint w × d, height h, base at y=0. */
export function hipRoof(w: number, d: number, h: number, overhang = 0.4): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, 0.5, 0);
  g.scale(w + overhang * 2, h, d + overhang * 2);
  return g;
}

/** Displace vertices radially with layered sine noise (rocks, cliffs). */
export function roughen(g: THREE.BufferGeometry, amount: number, seed: number, vertical = 0.05): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const n = Math.sin(a * 7 + seed) * 0.5 + Math.sin(a * 17 + y * 0.08 + seed * 2) * 0.3 + Math.sin(y * 0.15 + a * 3 + seed) * 0.4;
    const r = Math.hypot(x, z);
    if (r > 1e-3) {
      const k = (r + n * amount) / r;
      p.setXYZ(i, x * k, y + Math.sin(a * 11 + seed) * amount * vertical, z * k);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Merge geometries without attributes beyond position/normal. */
export function mergeSimple(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  let o = 0;
  for (const g of flat) {
    pos.set(g.attributes.position.array as Float32Array, o);
    o += g.attributes.position.count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

/**
 * Mountain massif: a displaced grid with several ridged peaks that falls
 * off to zero at the edges. Reads far better on the horizon than cones.
 */
export function massif(width: number, depth: number, height: number, seed: number, peaks = 4): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, depth, 48, 24);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const rnd = (i: number): number => {
    const x = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const centres = Array.from({ length: peaks }, (_, i) => ({
    x: (rnd(i) - 0.5) * width * 0.7,
    z: (rnd(i + 10) - 0.5) * depth * 0.4,
    h: height * (0.55 + rnd(i + 20) * 0.45),
    r: width * (0.12 + rnd(i + 30) * 0.12),
  }));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = 0;
    for (const c of centres) {
      const d = Math.hypot((x - c.x) / c.r, (z - c.z) / (c.r * 0.8));
      h = Math.max(h, c.h * Math.exp(-d * d * 1.2));
    }
    // Ridged detail: sharp creases that catch ink lines.
    const ridge = 1 - Math.abs(Math.sin(x * 0.045 + seed) * Math.cos(z * 0.06 + seed * 0.7));
    h *= 0.82 + ridge * 0.25;
    const edge = Math.min(1, (width / 2 - Math.abs(x)) / (width * 0.12), (depth / 2 - Math.abs(z)) / (depth * 0.2));
    p.setY(i, Math.max(-2, h * Math.max(0, edge)));
  }
  g.computeVertexNormals();
  return g;
}

const _beamQ = new THREE.Quaternion();
const _beamM = new THREE.Matrix4();
const _beamZ = new THREE.Vector3(0, 0, 1);
const _box = new THREE.BoxGeometry(1, 1, 1);

/** Add a w×h box beam running from a to b (balustrades, rails, struts). */
export function beam(batch: { addMatrix(g: THREE.BufferGeometry, m: THREE.Material, mx: THREE.Matrix4): void }, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  _beamQ.setFromUnitVectors(_beamZ, dir.normalize());
  _beamM.compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), _beamQ, new THREE.Vector3(w, h, len));
  batch.addMatrix(_box, mat, _beamM);
}
