import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge a group's static child meshes into one mesh per material (G25):
 * a cart's planks, sides and sacks, or a wheel's rim and spokes, become a
 * couple of meshes instead of a dozen — fewer objects in memory and fewer
 * draw calls. Only plain leaf meshes directly under `parent` are merged
 * (their transforms are baked in); groups that animate stay separate, so
 * call this on each moving part's own group. New geometries go into `made`
 * for the caller to dispose later.
 */
export function mergeStatic(parent: THREE.Object3D, made: THREE.BufferGeometry[]): void {
  const byMat = new Map<THREE.Material, THREE.Mesh[]>();
  for (const c of parent.children) {
    const m = c as THREE.Mesh;
    if (!m.isMesh || m.children.length || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) continue;
    let list = byMat.get(m.material);
    if (!list) byMat.set(m.material, (list = []));
    list.push(m);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.clone().applyMatrix4(m.matrix);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      return g;
    });
    const merged = geos.every((g) => g.index) ? mergeGeometries(geos, false) : mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((m) => m.castShadow);
    mesh.receiveShadow = list.some((m) => m.receiveShadow);
    for (const m of list) parent.remove(m);
    parent.add(mesh);
    made.push(merged);
  }
}
