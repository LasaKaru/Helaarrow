import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * The modelled nature of the lands (public/models/nature.glb, built from the CC BY "Low Poly Stylized
 * Nature Pack", docs/CHARACTER-MODELS.md): tree shapes for Foliage and the dressing of Ambient. A tree comes as a
 * trunk and a canopy (each land paints them in its own colours and seasons); a dressing prop comes with
 * the pack's colours baked into its vertices. Everything is flat-shaded, base at y = 0, centred, metres.
 * Until the file has loaded the shapes built in code stand in, so nothing waits on it.
 */
export interface NaturePiece {
  trunk: THREE.BufferGeometry | null;
  canopy: THREE.BufferGeometry | null;
  /** A painted prop (vertex colours). */
  painted: THREE.BufferGeometry | null;
  /** The box it fills. */
  size: THREE.Vector3;
}

export type NatureLib = Map<string, NaturePiece>;

const FILE = 'models/nature.glb';
let lib: Promise<NatureLib> | null = null;
let ready: NatureLib | null = null;

/** The pieces, loading them on the first call. */
export function loadNature(): Promise<NatureLib> {
  if (lib) return lib;
  lib = new GLTFLoader().loadAsync(`${import.meta.env?.BASE_URL ?? '/'}${FILE}`).then((gltf) => {
    const out: NatureLib = new Map();
    gltf.scene.updateMatrixWorld(true);
    for (const node of gltf.scene.children) {
      const piece: NaturePiece = { trunk: null, canopy: null, painted: null, size: new THREE.Vector3() };
      const box = new THREE.Box3();
      node.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        g.computeBoundingBox();
        box.union(g.boundingBox!);
        const name = (m.material as THREE.Material).name;
        if (name === 'trunk') piece.trunk = g;
        else if (name === 'canopy') piece.canopy = g;
        else piece.painted = g;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      box.getSize(piece.size);
      out.set(node.name, piece);
    }
    ready = out;
    return out;
  });
  lib.catch((err: unknown) => {
    console.warn(`[nature] ${FILE} did not load`, err);
    lib = null;
  });
  return lib;
}

/** The pieces if they have loaded already. */
export function natureLoaded(): NatureLib | null {
  return ready;
}

/**
 * A copy of `g` fitted to a box: scaled so its height is `height` (and its width `widen` times what that
 * gives), base at y = 0.
 */
export function fitGeometry(g: THREE.BufferGeometry, size: THREE.Vector3, height: number, widen = 1): THREE.BufferGeometry {
  const k = height / size.y;
  return g.clone().scale(k * widen, k, k * widen);
}
