import type * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { PostPass } from './InkPost';

/** A ready WebGPU renderer and a factory for its ink pass (F48). */
export interface GpuSetup {
  renderer: WebGPURenderer;
  /** The backend WebGPURenderer settled on: real WebGPU, or its WebGL2 fallback. */
  backend: 'webgpu' | 'webgl2';
  post(scene: THREE.Scene, camera: THREE.Camera): PostPass;
}

/**
 * Create the optional WebGPU renderer. Loaded on demand so the default
 * WebGL2 build never downloads it; resolves to null if it cannot start,
 * and the game carries on with WebGL2. `forceWebGL` runs the same node
 * materials and TSL pass on WebGPURenderer's WebGL2 backend (testing).
 */
export async function createGpu(forceWebGL = false): Promise<GpuSetup | null> {
  try {
    const [{ WebGPURenderer }, { GpuInkPost }] = await Promise.all([import('three/webgpu'), import('./GpuInkPost')]);
    const renderer = new WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL });
    await renderer.init();
    const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2';
    return { renderer, backend, post: (scene, camera) => new GpuInkPost(renderer, scene, camera) };
  } catch (e) {
    console.warn('WebGPU renderer unavailable, using WebGL2', e);
    return null;
  }
}
