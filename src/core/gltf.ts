import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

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
