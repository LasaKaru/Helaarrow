import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number): number => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential smoothing factor. */
export const dampFactor = (lambda: number, dt: number): number => 1 - Math.exp(-lambda * dt);
export const damp = (a: number, b: number, lambda: number, dt: number): number => lerp(a, b, dampFactor(lambda, dt));

export function wrapAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function dampAngle(a: number, b: number, lambda: number, dt: number): number {
  return a + wrapAngle(b - a) * dampFactor(lambda, dt);
}

/** Move `a` toward `b` by at most `maxDelta`. */
export function approach(a: number, b: number, maxDelta: number): number {
  return a < b ? Math.min(a + maxDelta, b) : Math.max(a - maxDelta, b);
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randRange = (r: () => number, a: number, b: number): number => a + (b - a) * r();

/**
 * Critically damped spring (per-axis) for smooth camera motion that does not
 * depend on frame rate.
 */
export class SpringVec3 {
  readonly value = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  constructor(public stiffness = 60) {}
  update(target: THREE.Vector3, dt: number): THREE.Vector3 {
    const k = this.stiffness;
    const c = 2 * Math.sqrt(k);
    const ax = k * (target.x - this.value.x) - c * this.velocity.x;
    const ay = k * (target.y - this.value.y) - c * this.velocity.y;
    const az = k * (target.z - this.value.z) - c * this.velocity.z;
    this.velocity.x += ax * dt;
    this.velocity.y += ay * dt;
    this.velocity.z += az * dt;
    this.value.addScaledVector(this.velocity, dt);
    return this.value;
  }
  snap(v: THREE.Vector3): void {
    this.value.copy(v);
    this.velocity.set(0, 0, 0);
  }
}

const _ab = new THREE.Vector3();
const _ap = new THREE.Vector3();

/** Closest point parameter on segment ab to point p (0..1). */
export function closestT(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3): number {
  _ab.subVectors(b, a);
  _ap.subVectors(p, a);
  const len2 = _ab.lengthSq();
  return len2 > 1e-9 ? clamp(_ap.dot(_ab) / len2, 0, 1) : 0;
}

/**
 * Segment (p0→p1) vs sphere. Returns the hit parameter t in [0,1] or -1.
 */
export function segmentSphere(p0: THREE.Vector3, p1: THREE.Vector3, c: THREE.Vector3, r: number): number {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const fx = p0.x - c.x, fy = p0.y - c.y, fz = p0.z - c.z;
  const a = dx * dx + dy * dy + dz * dz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const cc = fx * fx + fy * fy + fz * fz - r * r;
  if (cc <= 0) return 0;
  if (a < 1e-12) return -1;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : -1;
}

/**
 * Segment vs vertical capsule (axis from y0 to y1 at x,z) with radius r.
 * Conservative: samples the closest axis point. Returns t or -1.
 */
export function segmentCapsule(
  p0: THREE.Vector3, p1: THREE.Vector3,
  cx: number, cz: number, y0: number, y1: number, r: number,
): number {
  // Coarse test against the bounding sphere first.
  const midY = (y0 + y1) / 2;
  const half = (y1 - y0) / 2 + r;
  _mid.set(cx, midY, cz);
  if (segmentSphere(p0, p1, _mid, half) < 0) return -1;
  // Fine test: march the segment, check distance to the axis.
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p0.x + (p1.x - p0.x) * t;
    const y = p0.y + (p1.y - p0.y) * t;
    const z = p0.z + (p1.z - p0.z) * t;
    const ay = clamp(y, y0, y1);
    const ddx = x - cx, ddy = y - ay, ddz = z - cz;
    if (ddx * ddx + ddy * ddy + ddz * ddz <= r * r) return t;
  }
  return -1;
}
const _mid = new THREE.Vector3();

/**
 * Orient a bone so that its local -Y axis points along `dir` (world space)
 * while its local +Z axis leans toward `forwardHint`. Used by the IK solver
 * for stable limb twist.
 */
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
export function aimBoneWorld(bone: THREE.Object3D, dir: THREE.Vector3, forwardHint: THREE.Vector3): void {
  _y.copy(dir).normalize().negate();
  _z.copy(forwardHint);
  _z.addScaledVector(_y, -_z.dot(_y));
  if (_z.lengthSq() < 1e-6) {
    _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
    if (_z.lengthSq() < 1e-6) _z.set(1, 0, 0);
  }
  _z.normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  _q.setFromRotationMatrix(_m);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_pq);
    bone.quaternion.copy(_pq.invert().multiply(_q));
  } else {
    bone.quaternion.copy(_q);
  }
  bone.updateMatrixWorld(true);
}

/**
 * Analytic two-bone IK. Given root (shoulder/hip) position, target and pole
 * (where the elbow/knee should point), returns the joint position.
 */
export function solveTwoBone(
  root: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3,
  l1: number, l2: number, outJoint: THREE.Vector3,
): THREE.Vector3 {
  const toT = _ab.subVectors(target, root);
  let d = toT.length();
  const maxReach = (l1 + l2) * 0.999;
  d = clamp(d, Math.abs(l1 - l2) + 1e-3, maxReach);
  const dirT = toT.normalize();
  // Law of cosines: angle at root.
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  // Bend direction: component of pole perpendicular to root→target.
  const bend = _ap.subVectors(pole, root);
  bend.addScaledVector(dirT, -bend.dot(dirT));
  if (bend.lengthSq() < 1e-8) bend.set(0, 0, 1).addScaledVector(dirT, -dirT.z);
  bend.normalize();
  outJoint.copy(root).addScaledVector(dirT, cosA * l1).addScaledVector(bend, sinA * l1);
  return outJoint;
}
