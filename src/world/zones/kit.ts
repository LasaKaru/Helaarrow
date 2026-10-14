import * as THREE from 'three';
import type { InstancedChunks } from '../Chunks';
import type { Palette } from '../../render/Palette';
import { toonUnique } from '../../render/Materials';
import { GeoBatch } from '../GeoBatch';
import type { ColliderGrid } from '../Colliders';

/** Palette-aware materials available to every zone builder. */
export interface ZoneMaterials {
  stone: THREE.MeshToonMaterial;
  stoneDark: THREE.MeshToonMaterial;
  ink: THREE.MeshToonMaterial;
  glow: THREE.MeshBasicMaterial;
  brick: THREE.MeshToonMaterial;
  marble: THREE.MeshToonMaterial;
  sandstone: THREE.MeshToonMaterial;
  roof: THREE.MeshToonMaterial;
  wood: THREE.MeshToonMaterial;
  water: THREE.MeshToonMaterial;
  bronze: THREE.MeshToonMaterial;
  trainBlue: THREE.MeshToonMaterial;
  trainRed: THREE.MeshToonMaterial;
  lotus: THREE.MeshToonMaterial;
  lotusBud: THREE.MeshToonMaterial;
  tea: THREE.MeshToonMaterial;
  white: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial;
  ground: THREE.MeshToonMaterial;
  foliage: THREE.MeshToonMaterial;
  foliageDark: THREE.MeshToonMaterial;
  thatch: THREE.MeshToonMaterial;
  sand: THREE.MeshToonMaterial;
  rock: THREE.MeshToonMaterial;
  /** Horizon variants: lightly hazed, never fully fogged out. */
  far: (color: THREE.ColorRepresentation, haze?: number) => THREE.MeshToonMaterial;
}

/** Everything a zone builder can add to the world. */
export interface ZoneKit {
  /** Static geometry merged per material (casts + receives shadows). */
  batch: GeoBatch;
  /** Far horizon geometry merged per material (no shadows). */
  farBatch: GeoBatch;
  mats: ZoneMaterials;
  colliders: ColliderGrid;
  /** Dynamic objects (trains, flags, colossi). */
  group: THREE.Group;
  palette: Palette;
  /** Circles (x, z, r) that random props must avoid. */
  avoid: [number, number, number][];
  /** Per-frame animation hooks. */
  updaters: ((time: number, dt: number) => void)[];
  /** Chunked instanced props that pick LOD from the viewer each frame. */
  chunks: InstancedChunks[];
  /** Moving walkable surfaces (train roofs): top height and velocity under a point, or null. */
  platforms: ((x: number, z: number, y: number) => { top: number; vel: THREE.Vector3; id: number } | null)[];
  /** Things the player can board with Interact (train cars). */
  boardables: (() => { pos: THREE.Vector3; top: number; id: number; endsIn: number }[])[];
  /** Metres the zone's water stands above its base level right now (monsoon floods). */
  waterOffset: number;
  /** Caves (README §12.9): inside one, the light drops and the hero's lantern comes on. */
  caves: CaveVolume[];
  /** The Margin: how far a point has faded toward a bare pencil sketch (0..1). */
  sketchAt?: (x: number, y: number, z: number) => number;
  /** Rising wind columns that lift the hero (the Margin's paper updrafts): centre, radius and the height they carry you to. */
  updrafts: { x: number; z: number; r: number; top: number }[];
  /** Hot springs (onsen): wading in heals and warms (Game). Centre, radius and water surface height. */
  warmPools: { x: number; z: number; r: number; y: number }[];
}

/** A cave interior: a circle on the ground between a floor and a ceiling height. */
export interface CaveVolume {
  name: string;
  x: number;
  z: number;
  r: number;
  floor: number;
  ceiling: number;
  /** How dark it gets inside (0..1). */
  dark: number;
}

export function createZoneMaterials(palette: Palette): ZoneMaterials {
  const fixed = (c: number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial => toonUnique(c, { side });
  const farCache = new Map<string, THREE.MeshToonMaterial>();
  return {
    stone: palette.bind(toonUnique(0xd8d6d0), 'stone'),
    stoneDark: palette.bind(toonUnique(0xb0aea8), 'stone', 0.78),
    ink: palette.bind(toonUnique(0x111111), 'line'),
    glow: new THREE.MeshBasicMaterial({ color: 0xfffbe8, side: THREE.DoubleSide }),
    brick: palette.blend(fixed(0xb4553a), 0xb4553a, 'stone', 0.25),
    marble: palette.blend(fixed(0xf6f3ec), 0xf6f3ec, 'stone', 0.15),
    sandstone: palette.blend(fixed(0xd99a7c), 0xd99a7c, 'stone', 0.2),
    roof: palette.blend(fixed(0xc0562e), 0xc0562e, 'stone', 0.15),
    wood: palette.blend(fixed(0x6a4a32), 0x6a4a32, 'stone', 0.1),
    water: palette.blend(fixed(0x8fb3c4), 0x8fb3c4, 'paper', 0.35),
    bronze: palette.blend(fixed(0x8a8f86), 0x8a8f86, 'stone', 0.2),
    trainBlue: fixed(0x1f4fa0),
    trainRed: fixed(0x8a1f2a),
    lotus: palette.blend(fixed(0xb08ac4), 0xb08ac4, 'fog', 0.3),
    lotusBud: palette.blend(fixed(0x5a3f7a), 0x5a3f7a, 'fog', 0.3),
    tea: palette.blend(fixed(0x4a8a3a), 0x4a8a3a, 'grassTip', 0.12),
    white: palette.blend(fixed(0xfbfaf6), 0xfbfaf6, 'paper', 0.1),
    gold: fixed(0xe2a72e),
    ground: palette.bind(toonUnique(0xefede6), 'paper'),
    foliage: palette.blend(fixed(0x3f7a3a), 0x3f7a3a, 'grassTip', 0.15),
    foliageDark: palette.blend(fixed(0x24482a), 0x24482a, 'grassTip', 0.15),
    thatch: palette.blend(fixed(0xb8963e), 0xb8963e, 'stone', 0.2),
    sand: palette.blend(fixed(0xe6d2a8), 0xe6d2a8, 'paper', 0.3),
    rock: palette.blend(fixed(0xb88a64), 0xb88a64, 'stone', 0.35),
    far: (color, haze = 0.45) => {
      const key = `${new THREE.Color(color).getHexString()}|${haze}`;
      let m = farCache.get(key);
      if (!m) {
        m = toonUnique(color);
        m.fog = false;
        palette.blend(m, color, 'fog', haze);
        farCache.set(key, m);
      }
      return m;
    },
  };
}

export function createKit(palette: Palette, colliders: ColliderGrid, group: THREE.Group, mats: ZoneMaterials): ZoneKit {
  return { batch: new GeoBatch(), farBatch: new GeoBatch(), mats, colliders, group, palette, avoid: [], updaters: [], chunks: [], platforms: [], boardables: [], waterOffset: 0, caves: [], updrafts: [], warmPools: [] };
}
