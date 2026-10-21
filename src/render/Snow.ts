import * as THREE from 'three';

/** How much snow lies on the world right now (0..1), shared by every snow-capped material. */
export const SNOW_COVER = { value: 0 };

const done = new WeakSet<THREE.Material>();

/**
 * Snow caps (README §8.5): upward-facing surfaces of world props whiten as
 * snow settles. Opt-in per subtree, so heroes, Yakshas and pets stay clean;
 * materials shared through the toon() cache are left alone for the same reason.
 */
export function addSnowCaps(root: THREE.Object3D, skip: (m: THREE.Material) => boolean): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(m instanceof THREE.MeshToonMaterial) || done.has(m) || m.transparent || skip(m)) continue;
      if (m.emissive.getHex() !== 0) continue;
      done.add(m);
      // The WebGPU renderer reads this flag instead of the GLSL hook (G22).
      m.userData.snow = true;
      const prev = m.onBeforeCompile;
      const prevKey = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = (shader, renderer) => {
        prev.call(m, shader, renderer);
        shader.uniforms.uSnowCover = SNOW_COVER;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uSnowCover;')
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            if (uSnowCover > 0.001) {
              vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
              float cap = smoothstep(0.35, 0.72, dot(normal, upV));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), cap * uSnowCover * 0.92);
            }`);
      };
      m.customProgramCacheKey = () => `snow|${prevKey()}`;
      m.needsUpdate = true;
    }
  });
}
