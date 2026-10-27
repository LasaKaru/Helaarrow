import * as THREE from 'three';

/**
 * Free the GPU buffers of everything under `root` (G25): geometries and
 * materials of its meshes, lines and points. Call it on things a system
 * removes for good (a zone's camps, a mission's props). Three.js uploads a
 * disposed geometry or material again if something still draws it, so a
 * shared one is safe to pass; textures are left alone (they're cached).
 */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.geometry && !m.material) return;
    m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) mat.dispose();
  });
}

/**
 * Free only the geometries under `root` (I4), for systems that clear their
 * props during play and keep sharing their materials (disposing a material
 * would recompile its shader the next time it is drawn).
 */
export function disposeGeometries(root: THREE.Object3D): void {
  root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}
