import * as THREE from 'three';
import { loadModel } from '../core/gltf';
import { modelMaps, toonUnique } from '../render/Materials';

/**
 * Modelled props (static .glb, no skeleton) placed in the world: one copy of the geometry and material
 * shared by every placement. A placement is an empty group at once and fills in when the model has
 * loaded (it starts loading when the game opens), so nothing waits on it.
 */
const PROPS = {
  // The red lacquered torii of Yamato's shrines, villages and the path of gates.
  torii: 'models/torii.glb',
  // Set about every mission giver (src/game/MissionProps.ts): a haunted door, a smithy and an armoured van.
  door: 'models/door.glb',
  house: 'models/house.glb',
  van: 'models/van.glb',
  // Market stalls (every city's market) and the elephant statues of the southern and eastern squares.
  'stall-cloth': 'models/stall-cloth.glb',
  'stall-a': 'models/stall-a.glb',
  'stall-b': 'models/stall-b.glb',
  'stall-c': 'models/stall-c.glb',
  'stall-meat-a': 'models/stall-meat-a.glb',
  'stall-meat-b': 'models/stall-meat-b.glb',
  'elephant-statue': 'models/elephant-statue.glb',
  // Kyōhana's pagoda, the clock tower of Galle and Kingsbridge, and the old stone houses of the European towns.
  pagoda: 'models/pagoda.glb',
  'clock-tower': 'models/clock-tower.glb',
  'stone-house': 'models/stone-house.glb',
} as const;
export type PropId = keyof typeof PROPS;

/** Every prop's file (the idle prefetch). */
export const PROP_FILES: string[] = Object.values(PROPS);

/** A loaded prop: its meshes, and its size (the box it fills, base at y = 0, centred in x and z). */
interface Prop {
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  size: THREE.Vector3;
}

const cache = new Map<PropId, Promise<Prop>>();

function load(id: PropId): Promise<Prop> {
  let p = cache.get(id);
  if (p) return p;
  p = loadModel(PROPS[id], (gltf) => {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const centre = box.getCenter(new THREE.Vector3());
    // Base on the ground, centred: baked into the geometry so a placement is just a transform.
    const shift = new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z);
    const meshes: Prop['meshes'] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      // The game's ink shading, on the model's own colours.
      const mat = toonUnique(0xffffff, { clean: true, side: src.side });
      modelMaps(mat, src);
      src.dispose();
      const geometry = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(shift, m.matrixWorld));
      m.geometry.dispose();
      meshes.push({ geometry, material: mat });
    });
    return { meshes, size: box.getSize(new THREE.Vector3()) };
  }, (prop) => new THREE.Group().add(...prop.meshes.map((m) => new THREE.Mesh(m.geometry, m.material))));
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}

/**
 * A prop at (x, y, z), turned by `yaw`, scaled evenly to `height`. `onPlaced` gets its footprint (half
 * width and half depth, metres) once it has loaded, for a collider.
 */
export function placePropAt(id: PropId, x: number, y: number, z: number, yaw: number, height: number, onPlaced?: (hx: number, hz: number) => void): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  g.name = `prop:${id}`;
  load(id).then((prop) => {
    if (!g.parent) return;
    const k = height / prop.size.y;
    g.scale.setScalar(k);
    for (const m of prop.meshes) {
      const mesh = new THREE.Mesh(m.geometry, m.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    onPlaced?.((prop.size.x * k) / 2, (prop.size.z * k) / 2);
  }, (err: unknown) => console.warn(`[prop] ${PROPS[id]} did not load`, err));
  return g;
}

/** Start loading a prop ahead of need. */
export function preloadProp(id: PropId): void {
  void load(id).catch(() => undefined);
}

/**
 * A prop at (x, y, z), turned by `yaw`, stretched to `width` × `height` (its depth keeps the model's
 * proportion to the width). Returns the group it will appear in.
 */
export function placeProp(id: PropId, x: number, y: number, z: number, yaw: number, width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  g.name = `prop:${id}`;
  load(id).then((prop) => {
    const sx = width / prop.size.x;
    g.scale.set(sx, height / prop.size.y, sx);
    for (const m of prop.meshes) {
      const mesh = new THREE.Mesh(m.geometry, m.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
  }, (err: unknown) => console.warn(`[prop] ${PROPS[id]} did not load`, err));
  return g;
}
