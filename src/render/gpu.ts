import type * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { PostPass } from './InkPost';
import type { GpuExtras } from './GpuExtras';
import type { Palette } from './Palette';

/** A ready WebGPU renderer and a factory for its ink pass (F48). */
export interface GpuSetup {
  renderer: WebGPURenderer;
  /** The backend WebGPURenderer settled on: real WebGPU, or its WebGL2 fallback. */
  backend: 'webgpu' | 'webgl2';
  post(scene: THREE.Scene, camera: THREE.Camera): PostPass;
  /** The node sky, grass, foliage sway and snow caps (G22). */
  extras(palette: Palette, grassCount: number): GpuExtras;
}

/**
 * Create the optional WebGPU renderer. Loaded on demand so the default
 * WebGL2 build never downloads it; resolves to null if it cannot start,
 * and the game carries on with WebGL2. `forceWebGL` runs the same node
 * materials and TSL pass on WebGPURenderer's WebGL2 backend (testing).
 */
export async function createGpu(forceWebGL = false): Promise<GpuSetup | null> {
  try {
    const [{ WebGPURenderer }, { GpuInkPost }, { GpuExtras }] = await Promise.all([import('three/webgpu'), import('./GpuInkPost'), import('./GpuExtras')]);
    const renderer = new WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL });
    await renderer.init();
    const backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2';
    return { renderer, backend, post: (scene, camera) => new GpuInkPost(renderer, scene, camera), extras: (palette, n) => new GpuExtras(palette, n) };
  } catch (e) {
    console.warn('WebGPU renderer unavailable, using WebGL2', e);
    return null;
  }
}
