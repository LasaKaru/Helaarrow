import * as THREE from 'three';

export interface ChunkOptions {
  /** Cell size in metres. */
  cell?: number;
  /** Beyond this distance a cell switches to the low-detail geometry (if given). */
  lodDistance?: number;
  /** Beyond this distance a cell is hidden entirely. */
  cullDistance?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

interface Cell {
  center: THREE.Vector3;
  radius: number;
  hi: THREE.InstancedMesh;
  lo: THREE.InstancedMesh | null;
}

/**
 * Spatially chunked instancing (README §26). One InstancedMesh per grid
 * cell, so the renderer's frustum culling works per cell, plus distance
 * LOD (a cheaper geometry far away) and distance culling. Replaces a
 * single zone-wide InstancedMesh, which is always drawn in full.
 */
export class InstancedChunks {
  readonly group = new THREE.Group();
  private readonly cells: Cell[] = [];
  private readonly lod2: number;
  private readonly cull2: number;
  /** Global detail multiplier (dynamic resolution / quality presets). */
  static detail = 1;

  constructor(hiGeo: THREE.BufferGeometry, loGeo: THREE.BufferGeometry | null, mat: THREE.Material, matrices: THREE.Matrix4[], opts: ChunkOptions = {}) {
    const cell = opts.cell ?? 64;
    this.lod2 = (opts.lodDistance ?? 90) ** 2;
    this.cull2 = (opts.cullDistance ?? 1e9) ** 2;
    const buckets = new Map<string, THREE.Matrix4[]>();
    const p = new THREE.Vector3();
    for (const m of matrices) {
      p.setFromMatrixPosition(m);
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = []));
      b.push(m);
    }
    for (const list of buckets.values()) {
      const make = (geo: THREE.BufferGeometry): THREE.InstancedMesh => {
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.castShadow = opts.castShadow ?? false;
        inst.receiveShadow = opts.receiveShadow ?? true;
        inst.computeBoundingSphere();
        this.group.add(inst);
        return inst;
      };
      const hi = make(hiGeo);
      const lo = loGeo ? make(loGeo) : null;
      if (lo) {
        lo.visible = false;
        lo.castShadow = false;
      }
      const s = hi.boundingSphere!;
      this.cells.push({ center: s.center.clone(), radius: s.radius, hi, lo });
    }
  }

  get instanceCount(): number {
    return this.cells.reduce((n, c) => n + c.hi.count, 0);
  }

  /** Draw every cell with another shape (a modelled tree that has loaded in place of the one built in code). */
  setGeometry(geo: THREE.BufferGeometry): void {
    for (const c of this.cells) {
      c.hi.geometry = geo;
      c.hi.computeBoundingSphere();
      c.center.copy(c.hi.boundingSphere!.center);
      c.radius = c.hi.boundingSphere!.radius;
    }
  }

  /** Pick detail per cell from the viewer position. Cheap: a few dozen cells. */
  update(viewer: THREE.Vector3): void {
    const k = InstancedChunks.detail;
    for (const c of this.cells) {
      const d = Math.max(0, c.center.distanceTo(viewer) - c.radius);
      const d2 = d * d;
      if (d2 > this.cull2 * k * k) {
        c.hi.visible = false;
        if (c.lo) c.lo.visible = false;
      } else if (c.lo && d2 > this.lod2 * k * k) {
        c.hi.visible = false;
        c.lo.visible = true;
      } else {
        c.hi.visible = true;
        if (c.lo) c.lo.visible = false;
      }
    }
  }

  dispose(): void {
    for (const c of this.cells) {
      c.hi.dispose();
      c.lo?.dispose();
    }
  }
}
