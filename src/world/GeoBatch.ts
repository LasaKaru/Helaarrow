import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Collects many small transformed primitives and merges them into one mesh
 * per material. Procedural ruins are built from hundreds of boxes and
 * cylinders; batching keeps them to a handful of draw calls.
 */
export class GeoBatch {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  /** Modelled props placed alongside (src/world/ModelProps.ts): they join the built group as they are. */
  private readonly props: THREE.Object3D[] = [];

  addProp(obj: THREE.Object3D): void {
    this.props.push(obj);
  }
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();

  add(
    geo: THREE.BufferGeometry, mat: THREE.Material,
    x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1,
  ): void {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.p.set(x, y, z);
    this.s.set(sx, sy, sz);
    this.m.compose(this.p, this.q, this.s);
    this.addMatrix(geo, mat, this.m);
  }

  addMatrix(geo: THREE.BufferGeometry, mat: THREE.Material, matrix: THREE.Matrix4): void {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    // Keep attribute sets uniform for merging.
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g = g.applyMatrix4(matrix);
    let list = this.parts.get(mat);
    if (!list) this.parts.set(mat, (list = []));
    list.push(g);
  }

  build(castShadow = true, receiveShadow = true): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    for (const p of this.props) group.add(p);
    this.props.length = 0;
    return group;
  }
}
