import * as THREE from 'three';
import { toonUniqueClean } from '../render/Materials';
import { LOD, clothLod } from '../render/Lod';

export interface CapeCollider {
  center: THREE.Vector3;
  radius: number;
}

/**
 * Verlet cloth cape (README §18.3 "Cloth / cape"). The top row is pinned to
 * the shoulders every frame; the rest swings with inertia, gravity and wind,
 * collides with a few body spheres and the ground, and streams behind the
 * runner just like the red cape in the reference.
 */
export class Cape {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshToonMaterial;
  private readonly cols: number;
  private readonly rows: number;
  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly restX: number;
  private readonly restY: number;
  private initialised = false;
  /** Seconds of simulation owed while skipping frames far from the camera. */
  private owed = 0;
  /** The ground under the cape as a plane (y = h + gx·x + gz·z), sampled once per update. */
  private gh = 0;
  private gx = 0;
  private gz = 0;
  readonly colliders: CapeCollider[] = [];
  readonly wind = new THREE.Vector3(1.2, 0, 0.4);

  constructor(width: number, length: number, color: THREE.ColorRepresentation, cols = 8, rows = 12) {
    this.cols = cols;
    this.rows = rows;
    this.restX = width / (cols - 1);
    this.restY = length / (rows - 1);
    const n = cols * rows;
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    const geo = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.material = toonUniqueClean(color, { side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /**
   * Advance the simulation.
   * @param anchors world positions of the top row (length = cols)
   * @param back world-space "behind the body" direction (for the first row)
   */
  update(dt: number, anchors: THREE.Vector3[], back: THREE.Vector3, groundAt: (x: number, z: number) => number): void {
    const { cols, rows, pos, prev } = this;
    if (!this.initialised) this.reset(anchors, back);
    // Detail by distance (G24): far capes step every third frame with fewer iterations.
    const a0 = anchors[cols >> 1];
    const lod = clothLod(a0.x, a0.y, a0.z);
    this.owed += dt;
    if (lod === 2 && LOD.frame % 3 !== 0) return;
    dt = this.owed;
    this.owed = 0;
    const steps = lod === 0 ? 2 : 1;
    const iters = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    const h = Math.min(dt, 1 / 30) / steps;
    // The cape spans about a metre: three ground samples make a plane good enough to land on.
    const g0 = groundAt(a0.x, a0.z);
    this.gx = groundAt(a0.x + 0.5, a0.z) - g0;
    this.gz = groundAt(a0.x, a0.z + 0.5) - g0;
    this.gx *= 2;
    this.gz *= 2;
    this.gh = g0 - this.gx * a0.x - this.gz * a0.z;
    const g = -9.8;
    const t = performance.now() * 0.001;
    for (let s = 0; s < steps; s++) {
      // Integrate.
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = (r * cols + c) * 3;
          const gust = 0.6 + 0.4 * Math.sin(t * 3 + r * 0.5 + c * 0.3);
          const ax = this.wind.x * gust;
          const ay = g;
          const az = this.wind.z * gust;
          const x = pos[i], y = pos[i + 1], z = pos[i + 2];
          const damping = 0.985;
          pos[i] = x + (x - prev[i]) * damping + ax * h * h;
          pos[i + 1] = y + (y - prev[i + 1]) * damping + ay * h * h;
          pos[i + 2] = z + (z - prev[i + 2]) * damping + az * h * h;
          prev[i] = x;
          prev[i + 1] = y;
          prev[i + 2] = z;
        }
      }
      // Pin the top row.
      for (let c = 0; c < cols; c++) {
        const i = c * 3;
        pos[i] = prev[i] = anchors[c].x;
        pos[i + 1] = prev[i + 1] = anchors[c].y;
        pos[i + 2] = prev[i + 2] = anchors[c].z;
      }
      // Constraints.
      for (let it = 0; it < iters; it++) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (c + 1 < cols) this.satisfy(r * cols + c, r * cols + c + 1, this.restX, r === 0);
            if (r + 1 < rows) this.satisfy(r * cols + c, (r + 1) * cols + c, this.restY, r === 0);
            if (r + 1 < rows && c + 1 < cols) this.satisfy(r * cols + c, (r + 1) * cols + c + 1, Math.hypot(this.restX, this.restY), r === 0);
          }
        }
        this.collide();
      }
    }
    // Upload to the mesh.
    const attr = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    (attr.array as Float32Array).set(pos);
    attr.needsUpdate = true;
    if (lod !== 1 || LOD.frame % 2 === 0) this.mesh.geometry.computeVertexNormals();
  }

  private satisfy(a: number, b: number, rest: number, aPinned: boolean): void {
    const p = this.pos;
    const ia = a * 3, ib = b * 3;
    const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    const diff = (d - rest) / d;
    const pinnedA = aPinned && a < this.cols;
    const pinnedB = b < this.cols;
    if (pinnedA && pinnedB) return;
    const wa = pinnedA ? 0 : pinnedB ? 1 : 0.5;
    const wb = pinnedB ? 0 : pinnedA ? 1 : 0.5;
    p[ia] += dx * diff * wa; p[ia + 1] += dy * diff * wa; p[ia + 2] += dz * diff * wa;
    p[ib] -= dx * diff * wb; p[ib + 1] -= dy * diff * wb; p[ib + 2] -= dz * diff * wb;
  }

  private collide(): void {
    const p = this.pos;
    const { gh, gx, gz } = this;
    for (let i = this.cols * 3; i < p.length; i += 3) {
      for (const c of this.colliders) {
        const dx = p[i] - c.center.x, dy = p[i + 1] - c.center.y, dz = p[i + 2] - c.center.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < c.radius * c.radius) {
          const d = Math.sqrt(d2) || 1e-6;
          const k = c.radius / d;
          p[i] = c.center.x + dx * k;
          p[i + 1] = c.center.y + dy * k;
          p[i + 2] = c.center.z + dz * k;
        }
      }
      const gy = gh + gx * p[i] + gz * p[i + 2] + 0.03;
      if (p[i + 1] < gy) p[i + 1] = gy;
    }
  }

  /** Lay the cape straight down behind the anchors (spawn / teleport). */
  reset(anchors: THREE.Vector3[], back: THREE.Vector3): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = (r * this.cols + c) * 3;
        const a = anchors[c];
        this.pos[i] = this.prev[i] = a.x + back.x * 0.05 * r;
        this.pos[i + 1] = this.prev[i + 1] = a.y - r * this.restY;
        this.pos[i + 2] = this.prev[i + 2] = a.z + back.z * 0.05 * r;
      }
    }
    this.initialised = true;
  }

  invalidate(): void {
    this.initialised = false;
  }

  get columnCount(): number {
    return this.cols;
  }
}
