import * as THREE from 'three';

/** Vertical cylinder collider (rocks, columns, obelisks, poles). */
export interface CylCollider {
  kind: 'cyl';
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}

/** Oriented box collider in the XZ plane (walls, tablets). */
export interface BoxCollider {
  kind: 'box';
  x: number;
  z: number;
  hx: number;
  hz: number;
  yaw: number;
  y0: number;
  y1: number;
}

export type Collider = CylCollider | BoxCollider;

/**
 * Uniform-grid broadphase over static colliders. Characters and arrows query
 * only nearby cells, keeping collision cost flat as the world grows.
 */
export class ColliderGrid {
  private readonly cells = new Map<number, Collider[]>();
  readonly all: Collider[] = [];
  constructor(private readonly cell = 16) {}

  private key(ix: number, iz: number): number {
    return ((ix + 512) << 10) | (iz + 512);
  }

  add(c: Collider): void {
    this.all.push(c);
    const ext = c.kind === 'cyl' ? c.r : Math.hypot(c.hx, c.hz);
    const x0 = Math.floor((c.x - ext) / this.cell), x1 = Math.floor((c.x + ext) / this.cell);
    const z0 = Math.floor((c.z - ext) / this.cell), z1 = Math.floor((c.z + ext) / this.cell);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.key(ix, iz);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(c);
      }
    }
  }

  /** Take a collider out again (things the player builds and tears down). */
  remove(c: Collider): void {
    const i = this.all.indexOf(c);
    if (i >= 0) this.all.splice(i, 1);
    for (const list of this.cells.values()) {
      const j = list.indexOf(c);
      if (j >= 0) list.splice(j, 1);
    }
  }

  query(x: number, z: number, radius: number, out: Collider[] = []): Collider[] {
    out.length = 0;
    const x0 = Math.floor((x - radius) / this.cell), x1 = Math.floor((x + radius) / this.cell);
    const z0 = Math.floor((z - radius) / this.cell), z1 = Math.floor((z + radius) / this.cell);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = this.cells.get(this.key(ix, iz));
        if (!list) continue;
        for (const c of list) if (!out.includes(c)) out.push(c);
      }
    }
    return out;
  }

  /**
   * Push a vertical capsule (x,z,radius, feet y, height) out of colliders.
   * Mutates `pos`. Returns true if any contact happened.
   */
  resolve(pos: THREE.Vector3, radius: number, height: number): boolean {
    const near = this.query(pos.x, pos.z, radius + 2, _list);
    let hit = false;
    for (const c of near) {
      // Standing on top of a prop (or above it) is not a collision.
      if (pos.y > c.y1 - 0.05 || pos.y + height < c.y0) continue;
      if (c.kind === 'cyl') {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (d < min) {
          const nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0;
          pos.x = c.x + nx * min;
          pos.z = c.z + nz * min;
          hit = true;
        }
      } else {
        const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const dx = pos.x - c.x, dz = pos.z - c.z;
        // To box-local.
        let lx = dx * cs - dz * sn;
        let lz = dx * sn + dz * cs;
        const ex = c.hx + radius, ez = c.hz + radius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx || 1) * ex; else lz = Math.sign(lz || 1) * ez;
          pos.x = c.x + lx * cs + lz * sn;
          pos.z = c.z - lx * sn + lz * cs;
          hit = true;
        }
      }
    }
    return hit;
  }

  /** Would a capsule standing at (x, feetY, z) overlap a collider? (H4: is this spot free to stand on.) */
  blocks(x: number, z: number, feetY: number, radius = 0.45, height = 1.8): boolean {
    for (const c of this.query(x, z, radius + 2, _list)) {
      if (feetY > c.y1 - 0.05 || feetY + height < c.y0) continue;
      if (c.kind === 'cyl') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
      } else {
        const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const dx = x - c.x, dz = z - c.z;
        if (Math.abs(dx * cs - dz * sn) < c.hx + radius && Math.abs(dx * sn + dz * cs) < c.hz + radius) return true;
      }
    }
    return false;
  }

  /** Highest walkable prop top under (x, z) that is no higher than y + step. */
  topAt(x: number, z: number, y: number, step = 0.6): number {
    let best = -Infinity;
    for (const c of this.query(x, z, 0.5, _list)) {
      if (c.y1 > y + step || c.y1 <= best) continue;
      if (c.kind === 'cyl') {
        if (Math.hypot(x - c.x, z - c.z) <= c.r) best = c.y1;
      } else {
        const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const dx = x - c.x, dz = z - c.z;
        if (Math.abs(dx * cs - dz * sn) <= c.hx && Math.abs(dx * sn + dz * cs) <= c.hz) best = c.y1;
      }
    }
    return best;
  }

  /** Nearest collider side to a point: surface point and outward normal (for painted vines). */
  nearestSurface(x: number, z: number, maxDist: number, accept?: (c: Collider) => boolean): { c: Collider; px: number; pz: number; nx: number; nz: number } | null {
    let best: { c: Collider; px: number; pz: number; nx: number; nz: number; d: number } | null = null;
    for (const c of this.query(x, z, maxDist + 1, [])) {
      if (accept && !accept(c)) continue;
      let px: number, pz: number, nx: number, nz: number;
      if (c.kind === 'cyl') {
        const dx = x - c.x, dz = z - c.z;
        const d = Math.hypot(dx, dz) || 1;
        nx = dx / d;
        nz = dz / d;
        px = c.x + nx * c.r;
        pz = c.z + nz * c.r;
      } else {
        const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const dx = x - c.x, dz = z - c.z;
        let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        // Push to the nearest face.
        const fx = c.hx - Math.abs(lx), fz = c.hz - Math.abs(lz);
        let nlx = 0, nlz = 0;
        if (fx < fz) {
          lx = Math.sign(lx || 1) * c.hx;
          lz = Math.max(-c.hz, Math.min(c.hz, lz));
          nlx = Math.sign(lx);
        } else {
          lz = Math.sign(lz || 1) * c.hz;
          lx = Math.max(-c.hx, Math.min(c.hx, lx));
          nlz = Math.sign(lz);
        }
        px = c.x + lx * cs + lz * sn;
        pz = c.z - lx * sn + lz * cs;
        nx = nlx * cs + nlz * sn;
        nz = -nlx * sn + nlz * cs;
      }
      const d = Math.hypot(x - px, z - pz);
      if (d <= maxDist && (!best || d < best.d)) best = { c, px, pz, nx, nz, d };
    }
    return best;
  }

  /** True if the point is inside any collider (used by arrows). */
  pointInside(p: THREE.Vector3): boolean {
    const near = this.query(p.x, p.z, 1, _list);
    for (const c of near) {
      if (p.y < c.y0 || p.y > c.y1) continue;
      if (c.kind === 'cyl') {
        if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= c.r * c.r) return true;
      } else {
        const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const dx = p.x - c.x, dz = p.z - c.z;
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        if (Math.abs(lx) <= c.hx && Math.abs(lz) <= c.hz) return true;
      }
    }
    return false;
  }
}
const _list: Collider[] = [];
