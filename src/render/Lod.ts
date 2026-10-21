import * as THREE from 'three';

/**
 * View-based level of detail (G24). The game sets the camera position and
 * counts frames; capes, banners and characters read them to spend less on
 * what is far away. Until the game sets it, everything runs at full detail.
 */
export const LOD = {
  cam: new THREE.Vector3(NaN, NaN, NaN),
  frame: 0,
  /** Characters farther than this (m) stop casting shadows (set from the quality preset). */
  rigShadow: Infinity,
  /** Beyond this (m) characters drop their small details, and townsfolk beyond `rigCull` aren't drawn. */
  rigDetail: Infinity,
  rigCull: Infinity,
};

/** Distances (m) beyond which cloth drops to the next detail level. */
export const CLOTH_LOD = { near: 18, far: 45 } as const;

/** Squared distance from the camera, or 0 before the game has set it. */
export function camDist2(x: number, y: number, z: number): number {
  const c = LOD.cam;
  if (Number.isNaN(c.x)) return 0;
  return (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2;
}

/** 0 full, 1 reduced, 2 coarse — for cloth at this world position. */
export function clothLod(x: number, y: number, z: number): 0 | 1 | 2 {
  const d2 = camDist2(x, y, z);
  return d2 < CLOTH_LOD.near ** 2 ? 0 : d2 < CLOTH_LOD.far ** 2 ? 1 : 2;
}
