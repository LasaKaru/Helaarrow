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
      if (pos.y > c.y1 || pos.y + height < c.y0) continue;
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
