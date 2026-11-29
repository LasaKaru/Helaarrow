import type * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { takePrefetched, trackLoad, warmModel } from './modelLoads';

let loader: GLTFLoader | null = null;

/**
 * The one glTF loader every model goes through. The models in public/models are Meshopt-compressed
 * (EXT_meshopt_compression, docs/CHARACTER-MODELS.md), so it carries the decoder: a small WebAssembly
 * module that unpacks the geometry in a few milliseconds. Textures are decoded off the main thread by the
 * loader itself (ImageBitmap) where the browser has it.
 */
export function gltfLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

/** The address of a file under public/ (`models/x.glb`). */
export function modelUrl(path: string): string {
  return `${import.meta.env?.BASE_URL ?? '/'}${path}`;
}

/** Every model file asked for so far (the idle prefetch leaves these alone). */
const requested = new Set<string>();

export function modelRequested(url: string): boolean {
  return requested.has(url);
}

/**
 * Load a model and build what the game keeps from it. The load (build included) is tracked, so a land's
 * loading screen can wait for it (src/core/modelLoads.ts); bytes fetched ahead in idle time are used
 * instead of downloading again. `warm` names what it draws with: its shaders are compiled in the background
 * as soon as it is built, so the first frame that shows it does not stall.
 */
export function loadModel<T>(path: string, build: (gltf: GLTF) => T, warm?: (built: T) => THREE.Object3D | null): Promise<T> {
  const url = modelUrl(path);
  requested.add(url);
  const bytes = takePrefetched(url);
  const raw = bytes ? gltfLoader().parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1)) : gltfLoader().loadAsync(url);
  return trackLoad(raw.then((gltf) => {
    const built = build(gltf);
    const o = warm?.(built);
    if (o) warmModel(o);
    return built;
  }));
}
