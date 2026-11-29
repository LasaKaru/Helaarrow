import * as THREE from 'three';
import { climateOf, seasonalCanopy, type Season } from '../../shared/seasons';
import { InstancedChunks } from './Chunks';
import { fitGeometry, loadNature, natureLoaded, type NatureLib } from './NatureModels';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainHeight, roadDistance, PLAY_RADIUS, ZoneId, ROAD_HALF_WIDTH, HIGHLANDS, YAMATO, JOSEON, ANURADHA, SILK, ANGKOR, HIMAL, BAGAN, LANKAPURA, KANDY, YALA, yalaCoastX, CHINA, chinaRiverX, RUS, AMAZON, amazonRiverZ, RHINE, rhineRiverX, ANATOLIA, POLAND, FRANCE, MEXICO, AYUTTHAYA, ayutthayaShore, NILE, nileRiverX, CITIES } from '../../shared/terrain';

/** The world grew from 300 m to 480 m: plant more so it stays lush (LOD chunks keep the cost down). */
const WORLD_DENSITY = 2;
import type { Palette } from '../render/Palette';
import { lookUniforms, toonRamp } from '../render/Materials';
import type { ColliderGrid } from './Colliders';
import { rng, randRange, TAU } from '../core/math';

export type Species = 'palm' | 'banyan' | 'broadleaf' | 'cypress' | 'silverOak' | 'bush' | 'inkTree' | 'olive' | 'bamboo' | 'sakura' | 'pine' | 'maple';

interface SpeciesDef {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  height: number;
  trunkRadius: number;
  sway: number;
}

function clean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  return n;
}

/** Merge parts, keeping their own normals: crowns of leaf balls stay round under the toon light instead of faceted. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(list.map(clean), false)!;
}

function blob(r: number, x: number, y: number, z: number, sy = 0.8, detail = 1, seed = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const nr = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const n = 1 + 0.12 * Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.7 + seed) + 0.08 * Math.sin(vy * 4 + seed);
    p.setXYZ(i, vx * n, vy * n * sy, vz * n);
    // A rounded crown (smooth normals of the squashed ball) when the ball is fine enough to be round.
    if (detail > 0) {
      v.set(vx, vy / sy, vz).normalize();
      nr.setXYZ(i, v.x, v.y, v.z);
    }
  }
  if (detail === 0) g.computeVertexNormals();
  g.translate(x, y, z);
  return g;
}

/** A curved tube trunk following a quadratic bend. */
function trunk(h: number, r0: number, r1: number, bend: number, segments = 8): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(bend * 0.2, h * 0.5, 0), new THREE.Vector3(bend, h, 0));
  const g = new THREE.TubeGeometry(curve, segments, 1, 7, false);
  // Taper radius along the tube.
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / 8);
    const t = Math.min(1, ring / segments);
    curve.getPoint(t, c);
    const r = r0 + (r1 - r0) * t;
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
  }
  g.computeVertexNormals();
  return g;
}

/** Drooping palm frond: a tapered strip bent along a parabola. */
function frond(len: number, width: number, droop: number, yaw: number, pitch: number): THREE.BufferGeometry {
  const seg = 8;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const w = width * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.3);
    const x = t * len;
    const y = Math.sin(pitch) * x - droop * t * t * len;
    pos.push(x, y, -w / 2, x, y - w * 0.15, w / 2);
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.rotateY(yaw);
  return g;
}

let speciesCache: Record<Species, SpeciesDef> | null = null;

/** Procedural species library (built once, shared by every zone). */
function species(): Record<Species, SpeciesDef> {
  if (speciesCache) return speciesCache;
  const palmFronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const f = frond(4.6, 1.1, 0.55, (i / 9) * TAU + 0.2, 0.35 - (i % 3) * 0.12);
    f.translate(1.6, 9.2, 0);
    palmFronds.push(f);
  }
  palmFronds.push(blob(0.55, 1.6, 9.0, 0, 1, 0)); // coconut cluster
  const banyanCanopy: THREE.BufferGeometry[] = [];
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    banyanCanopy.push(blob(randRange(r, 2.6, 3.6), Math.cos(a) * 3.8, randRange(r, 6.5, 8.5), Math.sin(a) * 3.8, 0.7, 1, i));
  }
  banyanCanopy.push(blob(3.6, 0, 9.4, 0, 0.75, 1, 9));
  // Aerial roots hang from banyan branches.
  const banyanTrunk: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.7, 1.3, 7, 9).translate(0, 3.5, 0)];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.4;
    banyanTrunk.push(new THREE.CylinderGeometry(0.09, 0.12, 6, 4).translate(Math.cos(a) * 3.2, 3, Math.sin(a) * 3.2));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    banyanTrunk.push(new THREE.CylinderGeometry(0.25, 0.45, 4.2, 6).rotateZ(0.9).rotateY(a).translate(Math.cos(a) * 1.6, 6.5, Math.sin(a) * 1.6));
  }
  const broad: THREE.BufferGeometry[] = [blob(2.6, 0, 6.2, 0, 0.85, 1, 1), blob(1.9, 1.5, 5.4, 0.6, 0.8, 1, 2), blob(1.8, -1.3, 5.6, -0.5, 0.8, 1, 3), blob(1.6, 0.2, 7.6, -0.8, 0.8, 1, 4)];
  const ink: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ink.push(new THREE.CylinderGeometry(0.03, 0.09, 2.2, 4).rotateZ(0.8).rotateY(a).translate(Math.cos(a) * 0.8, 4.2 + (i % 2) * 0.6, Math.sin(a) * 0.8));
  }
  const silver: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) silver.push(blob(1.5 - i * 0.2, (i % 2) * 0.6 - 0.3, 8 + i * 2.6, (i % 2) * -0.4, 0.45, 1, i + 20));
  const olive: THREE.BufferGeometry[] = [blob(1.8, 0.4, 3.6, 0, 0.6, 1, 30), blob(1.5, -1, 3.2, 0.4, 0.6, 1, 31), blob(1.3, 0.2, 4.4, -0.8, 0.6, 1, 32)];
  const bambooStalks: THREE.BufferGeometry[] = [];
  const bambooLeaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU, d = 0.25 + (i % 3) * 0.2;
    const lean = (i % 2 ? 1 : -1) * 0.6;
    bambooStalks.push(trunk(6 + (i % 3), 0.07, 0.05, lean, 6).rotateY(a).translate(Math.cos(a) * d, 0, Math.sin(a) * d));
    for (let j = 0; j < 3; j++) bambooLeaves.push(frond(1.4, 0.3, 0.4, a + j * 2, 0.2).translate(Math.cos(a) * d + lean * Math.cos(a), 4.5 + j * 0.8, Math.sin(a) * d));
  }
  // Cherry: a low, wide umbrella of blossom on a dark, forked trunk.
  const sakuraCanopy: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    sakuraCanopy.push(blob(randRange(r, 1.6, 2.2), Math.cos(a) * 2.4, randRange(r, 4.2, 5.2), Math.sin(a) * 2.4, 0.55, 1, 60 + i));
  }
  sakuraCanopy.push(blob(2.2, 0, 5.6, 0, 0.55, 1, 70));
  const sakuraTrunk = merge([trunk(3.6, 0.28, 0.14, 0.7, 6), trunk(3.2, 0.18, 0.08, -1.4, 6).translate(0.2, 1.6, 0)]);
  // Japanese black pine: a leaning trunk with flat, cloud-pruned pads of needles.
  const pineCanopy: THREE.BufferGeometry[] = [];
  const pads: [number, number, number, number][] = [[1.6, 5.2, 0.2, 1.7], [-1.2, 4.2, 0.5, 1.4], [0.6, 6.6, -0.4, 1.3], [2.4, 4.0, -0.6, 1.1], [1.0, 7.6, 0.2, 0.9]];
  for (const [x, y, z, rr] of pads) pineCanopy.push(blob(rr, x, y, z, 0.32, 1, Math.round(x * 10)));
  // Maple: a rounded crown that blazes red in Joseon's autumn.
  const mapleCanopy = [blob(2.2, 0, 5.4, 0, 0.8, 1, 80), blob(1.6, 1.3, 4.8, 0.5, 0.8, 1, 81), blob(1.5, -1.2, 5, -0.4, 0.8, 1, 82), blob(1.3, 0.3, 6.6, -0.5, 0.8, 1, 83)];
  speciesCache = {
    sakura: { trunk: sakuraTrunk, canopy: merge(sakuraCanopy), height: 6.5, trunkRadius: 0.3, sway: 0.1 },
    pine: { trunk: trunk(7.2, 0.3, 0.12, 2.0, 8), canopy: merge(pineCanopy), height: 8, trunkRadius: 0.32, sway: 0.08 },
    maple: { trunk: trunk(4.4, 0.26, 0.12, 0.4, 6), canopy: merge(mapleCanopy), height: 7.5, trunkRadius: 0.28, sway: 0.12 },
    palm: { trunk: trunk(9.2, 0.32, 0.2, 1.6), canopy: merge(palmFronds), height: 10, trunkRadius: 0.35, sway: 0.35 },
    banyan: { trunk: merge(banyanTrunk), canopy: merge(banyanCanopy), height: 12, trunkRadius: 1.3, sway: 0.08 },
    broadleaf: { trunk: trunk(5.2, 0.32, 0.18, 0.3), canopy: merge(broad), height: 9, trunkRadius: 0.35, sway: 0.12 },
    cypress: { trunk: new THREE.CylinderGeometry(0.12, 0.2, 1.4, 6).translate(0, 0.7, 0), canopy: merge([blob(1, 0, 4.6, 0, 1, 1, 7).scale(1, 4, 1).translate(0, -13.2, 0)]), height: 9, trunkRadius: 0.3, sway: 0.1 },
    silverOak: { trunk: trunk(15, 0.25, 0.1, 0.4, 10), canopy: merge(silver), height: 16, trunkRadius: 0.3, sway: 0.2 },
    bush: { trunk: new THREE.CylinderGeometry(0.05, 0.08, 0.4, 4).translate(0, 0.2, 0), canopy: merge([blob(1.0, 0, 0.8, 0, 0.7, 1, 40), blob(0.8, 0.7, 0.6, 0.3, 0.7, 1, 41), blob(0.7, -0.6, 0.6, -0.2, 0.7, 1, 42)]), height: 1.6, trunkRadius: 0, sway: 0.05 },
    inkTree: { trunk: merge([trunk(4.6, 0.2, 0.07, 0.6, 6), ...ink]), canopy: merge([blob(0.9, 0.6, 4.9, 0, 0.6, 0, 50), blob(0.7, -0.4, 4.4, 0.5, 0.6, 0, 51)]), height: 5.5, trunkRadius: 0.22, sway: 0.15 },
    olive: { trunk: trunk(3.2, 0.3, 0.15, -0.5, 6), canopy: merge(olive), height: 5.5, trunkRadius: 0.3, sway: 0.1 },
    bamboo: { trunk: merge(bambooStalks), canopy: merge(bambooLeaves), height: 8, trunkRadius: 0.6, sway: 0.3 },
  };
  return speciesCache;
}

/**
 * The species drawn with a modelled tree once public/models/nature.glb has loaded (src/world/NatureModels.ts):
 * the piece, and how much wider or narrower than the model it grows. Each keeps its height, trunk, sway and
 * colours from the species, so colliders, the wind and the seasons are as before. The banyan (its aerial
 * roots), the silver oak, bamboo and the bushes stay as they are built in code.
 */
const MODEL_TREES: Partial<Record<Species, { piece: string; widen?: number }>> = {
  broadleaf: { piece: 'tree-round-tall', widen: 1.15 },
  maple: { piece: 'tree-round' },
  sakura: { piece: 'tree-round-low', widen: 1.2 },
  olive: { piece: 'tree-fruit' },
  pine: { piece: 'tree-fir' },
  cypress: { piece: 'tree-fir-b', widen: 0.45 },
  palm: { piece: 'tree-palm' },
  inkTree: { piece: 'tree-bare' },
};

/** Fitted model shapes, per species (shared by every land). */
const modelShapes = new Map<Species, { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry }>();
/** Nothing to draw (a bare tree's canopy): one point-sized face, so bounds still work. */
const EMPTY = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));

function modelShape(lib: NatureLib, sp: Species): { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry } | null {
  const hit = modelShapes.get(sp);
  if (hit) return hit;
  const m = MODEL_TREES[sp];
  const piece = m && lib.get(m.piece);
  if (!m || !piece) return null;
  const h = species()[sp].height;
  const shape = {
    trunk: piece.trunk ? fitGeometry(piece.trunk, piece.size, h, m.widen) : EMPTY,
    canopy: piece.canopy ? fitGeometry(piece.canopy, piece.size, h, m.widen) : EMPTY,
  };
  modelShapes.set(sp, shape);
  return shape;
}

/** Toon material with GPU wind sway (amount grows with height²). */
function swayMaterial(color: number, uniforms: { uTime: { value: number }; uWind: { value: number } }, amount: number, height: number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), side });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.11;
        #else
          float ph = 0.0;
        #endif
        float hk = clamp(position.y / ${height.toFixed(1)}, 0.0, 1.2);
        float sw = (sin(uTime * 1.3 + ph) * 0.7 + sin(uTime * 2.9 + ph * 1.7) * 0.3) * ${amount.toFixed(3)} * uWind * hk * hk;
        transformed.x += sw;
        transformed.z += sw * 0.4;
        vLeafH = hk;
        vLeafP = position;
        vLeafVar = fract(sin(ph * 12.9898) * 43758.5453);`)
      .replace('#include <common>', '#include <common>\nvarying float vLeafH;\nvarying float vLeafVar;\nvarying vec3 vLeafP;');
    // Living foliage (V4): a crown lighter than its shaded base, each tree a little different from its
    // neighbour, and leaf dapple across the flat faces. Nothing in the ink look (detail 0).
    shader.uniforms.uLeafDetail = lookUniforms.detail;
    shader.uniforms.uCrowns = lookUniforms.crowns;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLeafDetail, uCrowns;\nvarying float vLeafH;\nvarying float vLeafVar;\nvarying vec3 vLeafP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uLeafDetail > 0.001) {
          vec3 lc = diffuseColor.rgb;
          lc *= mix(0.7, 1.2, smoothstep(0.2, 1.0, vLeafH));
          lc = mix(lc, lc * vec3(1.12, 1.05, 0.82), vLeafVar * 0.55);
          lc *= 0.88 + fract(vLeafVar * 7.31) * 0.26;
          lc *= 1.0 + sin(vLeafP.x * 5.0 + vLeafP.y * 3.0) * sin(vLeafP.z * 5.0 - vLeafP.y * 4.0) * 0.07;
          diffuseColor.rgb = mix(diffuseColor.rgb, lc, uLeafDetail);
        }
        // The scroll coloured in (Ink look): a crown lit on top and shaded underneath, a wash of light
        // across each clump, and every tree a slightly different green.
        if (uCrowns > 0.001 && uLeafDetail < 0.001) {
          vec3 cc = diffuseColor.rgb * mix(0.72, 1.22, smoothstep(0.35, 1.0, vLeafH));
          cc *= 0.92 + vLeafVar * 0.16;
          cc = mix(cc, cc * vec3(1.06, 1.04, 0.9), fract(vLeafVar * 3.7) * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, cc, uCrowns);
        }`);
  };
  m.customProgramCacheKey = () => `sway-${amount}-${height}`;
  // The WebGPU renderer reads this instead of the GLSL hook (G22).
  m.userData.sway = { amount, height };
  return m;
}

export interface FoliageRule {
  species: Species;
  count: number;
  /** Optional region filter. */
  where?: (x: number, z: number) => boolean;
  scale?: [number, number];
  canopy: number;
  trunk?: number;
  /** Extra radius (beyond the play area) for backdrop trees. */
  maxRadius?: number;
  /** Fixed spots (x, z, scale) instead of a random scatter: countryside groves, orchards and meadows (H7). */
  at?: [number, number, number][];
}

const ZONE_RULES: Record<ZoneId, FoliageRule[]> = {
  [ZoneId.Meadows]: [
    { species: 'inkTree', count: 90, canopy: 0x2a2a2a, trunk: 0x1a1a1a, scale: [0.8, 1.5] },
    { species: 'broadleaf', count: 70, canopy: 0x9a9a96, trunk: 0x3a3a3a, scale: [0.8, 1.4], maxRadius: PLAY_RADIUS + 60 },
    { species: 'bush', count: 160, canopy: 0x6a6a66, scale: [0.6, 1.3] },
  ],
  [ZoneId.Lanka]: [
    { species: 'palm', count: 260, canopy: 0x3f7a3a, trunk: 0x7a6248, scale: [0.85, 1.35], maxRadius: PLAY_RADIUS + 20 },
    { species: 'banyan', count: 26, canopy: 0x2f6a34, trunk: 0x6a5a48, scale: [0.9, 1.4] },
    { species: 'silverOak', count: 70, canopy: 0x5f8a58, trunk: 0x8a7a68, where: (x) => x > 90, scale: [0.8, 1.2] },
    { species: 'bamboo', count: 60, canopy: 0x6a9a3a, trunk: 0x8aa04a, where: (_x, z) => z < -40, scale: [0.9, 1.3] },
    { species: 'bush', count: 380, canopy: 0x3a6a32, scale: [0.6, 1.5] },
  ],
  [ZoneId.Wonders]: [
    { species: 'olive', count: 140, canopy: 0x7a8a5a, trunk: 0x5a4a3a, scale: [0.8, 1.4] },
    { species: 'cypress', count: 70, canopy: 0x24482a, trunk: 0x4a3a2a, scale: [0.9, 1.5], maxRadius: PLAY_RADIUS + 20 },
    { species: 'palm', count: 50, canopy: 0x5a7a3a, trunk: 0x8a7258, where: (x, z) => Math.hypot(x + 150, z + 20) < 140, scale: [0.9, 1.2] },
    { species: 'bush', count: 220, canopy: 0x6a7a4a, scale: [0.6, 1.3] },
  ],
  [ZoneId.Highlands]: [
    // Caledonian pines on the slopes, birches in the glens, heather and gorse on the moor.
    { species: 'cypress', count: 220, canopy: 0x1e3a24, trunk: 0x5a3a2a, where: dryLand, scale: [1.0, 1.7], maxRadius: PLAY_RADIUS + 40 },
    { species: 'silverOak', count: 70, canopy: 0x7a9a5a, trunk: 0xd8d4c8, where: (x, z) => dryLand(x, z) && z < 150, scale: [0.7, 1.1] },
    { species: 'bush', count: 420, canopy: 0x6a3a6a, where: dryLand, scale: [0.5, 1.1] },
    { species: 'bush', count: 140, canopy: 0x8a8a2a, where: dryLand, scale: [0.5, 1.0] },
  ],
  [ZoneId.Yamato]: [
    // Cherry blossom along the roads, cloud-pruned pines, cedar on the hills, bamboo groves by the paddies.
    { species: 'sakura', count: 120, canopy: 0xf2b8c8, trunk: 0x3a2a24, where: yamatoDry, scale: [0.8, 1.3] },
    { species: 'pine', count: 90, canopy: 0x24402a, trunk: 0x4a3a2e, where: yamatoDry, scale: [0.8, 1.3] },
    { species: 'cypress', count: 120, canopy: 0x1e3424, trunk: 0x5a3a2a, where: (x, z) => yamatoDry(x, z) && z > 120, scale: [1.0, 1.6], maxRadius: PLAY_RADIUS + 40 },
    { species: 'bamboo', count: 110, canopy: 0x6a9a3a, trunk: 0x8aa04a, where: (x, z) => yamatoDry(x, z) && (x < -120 || z < -150), scale: [1.0, 1.5] },
    { species: 'bush', count: 300, canopy: 0x3a5a2e, where: yamatoDry, scale: [0.5, 1.2] },
  ],
  [ZoneId.Joseon]: [
    // Autumn maples, red pines (sonamu), persimmon-coloured shrubs and silver birch by the river.
    { species: 'maple', count: 130, canopy: 0xc8401e, trunk: 0x3a2a1e, where: joseonDry, scale: [0.8, 1.3] },
    { species: 'maple', count: 70, canopy: 0xe8a02a, trunk: 0x3a2a1e, where: joseonDry, scale: [0.7, 1.1] },
    { species: 'pine', count: 140, canopy: 0x2a4a2e, trunk: 0x8a4a2a, where: joseonDry, scale: [0.9, 1.5], maxRadius: PLAY_RADIUS + 40 },
    { species: 'silverOak', count: 50, canopy: 0x9aa05a, trunk: 0xd8d4c8, where: (x, z) => joseonDry(x, z) && Math.abs(x - JOSEON.riverX) < 120, scale: [0.7, 1.0] },
    { species: 'bush', count: 300, canopy: 0x8a5a2a, where: joseonDry, scale: [0.5, 1.1] },
  ],
  [ZoneId.Bagan]: [
    // Toddy palms everywhere, tamarind and neem shade trees, and thorny scrub on the dry plain; nothing in the river.
    { species: 'palm', count: 260, canopy: 0x3a5a2a, trunk: 0x6a5a44, where: baganDry, scale: [0.9, 1.4], maxRadius: PLAY_RADIUS + 40 },
    { species: 'banyan', count: 50, canopy: 0x4a6a2a, trunk: 0x5a4a3a, where: baganDry, scale: [0.8, 1.2] },
    { species: 'broadleaf', count: 90, canopy: 0x6a7a3a, trunk: 0x5a4a3a, where: baganDry, scale: [0.7, 1.1] },
    { species: 'bush', count: 340, canopy: 0x8a7a3a, where: baganDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.Lankapura]: [
    // Wet-zone forest: tall broadleaf jungle on the highlands and round the falls, ashoka-like groves, kitul and coconut palms, ferns and scrub.
    { species: 'broadleaf', count: 220, canopy: 0x2a5a2a, trunk: 0x4a3a2a, where: lankapuraDry, scale: [0.9, 1.5], maxRadius: PLAY_RADIUS + 40 },
    { species: 'banyan', count: 40, canopy: 0x2f6a34, trunk: 0x7a6a58, where: lankapuraDry, scale: [0.9, 1.4] },
    { species: 'palm', count: 160, canopy: 0x3a6a2a, trunk: 0x7a6248, where: (x, z) => lankapuraDry(x, z) && x > -170, scale: [0.9, 1.4] },
    { species: 'bush', count: 340, canopy: 0x4a6a2a, where: lankapuraDry, scale: [0.5, 1.2] },
  ],
  [ZoneId.China]: [
    // Bamboo along the Li River, pines clinging to the Yellow Mountain, broadleaf woods and peach blossom in the farmland.
    { species: 'bamboo', count: 260, canopy: 0x4a8a3a, trunk: 0x6a8a4a, where: (x, z) => chinaDry(x, z) && Math.abs(x - chinaRiverX(z)) < 70, scale: [0.8, 1.3], maxRadius: PLAY_RADIUS + 40 },
    { species: 'pine', count: 150, canopy: 0x2a4a2a, trunk: 0x4a3a2a, where: (x, z) => chinaDry(x, z) && Math.hypot(x - CHINA.huangshan[0], z - CHINA.huangshan[1]) < 150, scale: [0.8, 1.4] },
    { species: 'broadleaf', count: 160, canopy: 0x3a6a2a, trunk: 0x5a4a3a, where: chinaDry, scale: [0.8, 1.4] },
    { species: 'sakura', count: 50, canopy: 0xf2a0b4, trunk: 0x5a3a2a, where: (x, z) => chinaDry(x, z) && Math.abs(x - chinaRiverX(z)) > 70, scale: [0.8, 1.2] },
    { species: 'bush', count: 320, canopy: 0x4a6a2a, where: chinaDry, scale: [0.5, 1.1] },
  ],
  [ZoneId.Rus]: [
    // Dark pine forest, birch groves along the lake and the roads, a few lime trees round the villages.
    { species: 'pine', count: 520, canopy: 0x24442a, trunk: 0x4a3a2a, where: rusDry, scale: [0.9, 1.6], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 220, canopy: 0x5a7a2a, trunk: 0xe8e4dc, where: (x, z) => rusDry(x, z) && Math.hypot(x - RUS.lake[0], z - RUS.lake[1]) < RUS.lakeR + 140, scale: [0.7, 1.1] },
    { species: 'broadleaf', count: 80, canopy: 0x3a6a2a, trunk: 0x5a4a3a, where: rusDry, scale: [0.9, 1.3] },
    { species: 'bush', count: 360, canopy: 0x3a5a2a, where: rusDry, scale: [0.5, 1.1] },
  ],
  [ZoneId.Amazon]: [
    // Dense rainforest: broadleaf giants, palms along the river, bushes everywhere.
    { species: 'broadleaf', count: 560, canopy: 0x2a6a2a, trunk: 0x5a4a3a, where: amazonDry, scale: [1.0, 1.8], maxRadius: PLAY_RADIUS + 40 },
    { species: 'palm', count: 260, canopy: 0x3a7a2a, trunk: 0x6a5a40, where: (x, z) => amazonDry(x, z) && Math.abs(z - amazonRiverZ(x)) < AMAZON.riverW + 70, scale: [0.9, 1.4] },
    { species: 'bush', count: 460, canopy: 0x2a5a1a, where: amazonDry, scale: [0.6, 1.3] },
  ],
  [ZoneId.Rhine]: [
    // The Black Forest's dark firs in the north-east, beech and oak elsewhere, willows along the river.
    { species: 'pine', count: 520, canopy: 0x1e3a24, trunk: 0x4a3a2a, where: (x, z) => rhineDry(x, z) && blackForest(x, z), scale: [1.0, 1.8], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 220, canopy: 0x4a7a2a, trunk: 0x5a4a3a, where: (x, z) => rhineDry(x, z) && !blackForest(x, z), scale: [0.9, 1.4] },
    { species: 'broadleaf', count: 90, canopy: 0x7a9a4a, trunk: 0x6a5a44, where: (x, z) => rhineDry(x, z) && Math.abs(x - rhineRiverX(z)) < RHINE.riverW + 50, scale: [0.7, 1.1] },
    { species: 'bush', count: 340, canopy: 0x3a5a2a, where: rhineDry, scale: [0.5, 1.1] },
  ],
  [ZoneId.Anatolia]: [
    // A dry plateau: poplars and apricot orchards in the valley and by the villages, scattered pines on the hills, scrub.
    { species: 'broadleaf', count: 160, canopy: 0x7a8a3a, trunk: 0x6a5a44, where: (x, z) => anatoliaDry(x, z) && Math.hypot(x - ANATOLIA.valley[0], z - ANATOLIA.valley[1]) < ANATOLIA.valleyR + 60, scale: [0.7, 1.1] },
    { species: 'pine', count: 140, canopy: 0x3a5a2a, trunk: 0x5a4a3a, where: anatoliaDry, scale: [0.8, 1.3], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 90, canopy: 0x8a9a4a, trunk: 0x7a6a50, where: anatoliaDry, scale: [0.6, 1.0] },
    { species: 'bush', count: 380, canopy: 0x7a7a3a, where: anatoliaDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.Poland]: [
    // Oaks, limes and hornbeams in Białowieża and round the villages, spruce and pine climbing the Tatras, birches by the fields.
    { species: 'broadleaf', count: 260, canopy: 0x3a6a2a, trunk: 0x4a3a2a, where: (x, z) => polandDry(x, z) && Math.hypot(x - POLAND.forest[0], z - POLAND.forest[1]) < POLAND.forestR + 30, scale: [0.9, 1.4] },
    { species: 'pine', count: 220, canopy: 0x2a4a2a, trunk: 0x4a3a2a, where: (x, z) => polandDry(x, z) && z > POLAND.ridge0 - 40 && z < POLAND.ridge1 - 20, scale: [0.9, 1.4], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 120, canopy: 0x6a8a3a, trunk: 0xd8d8d0, where: polandDry, scale: [0.6, 1.0] },
    { species: 'bush', count: 300, canopy: 0x4a6a2a, where: polandDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.France]: [
    // Pines and oaks on the Gévaudan hills, cypresses and olives round the Provençal villages, poplars by the farms.
    { species: 'pine', count: 230, canopy: 0x2a4a2a, trunk: 0x4a3a2a, where: (x, z) => franceDry(x, z) && z > FRANCE.hills0 - 30, scale: [0.9, 1.4], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 140, canopy: 0x4a7a2a, trunk: 0x4a3a2a, where: (x, z) => franceDry(x, z) && z > FRANCE.hills0 - 60, scale: [0.9, 1.3] },
    { species: 'cypress', count: 110, canopy: 0x2a4a2a, trunk: 0x4a3a2a, where: franceDry, scale: [0.8, 1.3] },
    { species: 'olive', count: 110, canopy: 0x7a8a5a, trunk: 0x5a4a3a, where: (x, z) => franceDry(x, z) && z < 120, scale: [0.7, 1.1] },
    { species: 'bush', count: 260, canopy: 0x5a7a3a, where: franceDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.Nile]: [
    // Date and doum palms along the river, sycamore figs and tamarisks on the floodplain, and acacias out in the desert.
    { species: 'palm', count: 300, canopy: 0x5a8a2a, trunk: 0x7a6a4a, where: (x, z) => nileDry(x, z) && nileBand(x, z) < NILE.desert0 + 10, scale: [0.8, 1.3] },
    { species: 'broadleaf', count: 90, canopy: 0x4a7a2a, trunk: 0x6a5a44, where: (x, z) => nileDry(x, z) && nileBand(x, z) < NILE.desert0, scale: [0.8, 1.2] },
    { species: 'broadleaf', count: 70, canopy: 0x7a8a3a, trunk: 0x6a5a44, where: (x, z) => nileDry(x, z) && nileBand(x, z) > NILE.desert1, scale: [0.5, 0.8] },
    { species: 'bush', count: 260, canopy: 0x7a8a3a, where: nileDry, scale: [0.4, 0.8] },
  ],
  [ZoneId.Ayutthaya]: [
    // Sugar and coconut palms over the paddies, banyans and bodhi trees by the wats, bamboo along the rivers, and on the tops of
    // the stone islands the scrub and little trees that cling there.
    { species: 'palm', count: 260, canopy: 0x4a8a2a, trunk: 0x7a6a4a, where: ayutLand, scale: [0.8, 1.3] },
    { species: 'banyan', count: 60, canopy: 0x3a6a2a, trunk: 0x6a5a44, where: ayutLand, scale: [0.9, 1.4] },
    { species: 'bamboo', count: 140, canopy: 0x6a9a3a, trunk: 0x8a9a4a, where: (x, z) => ayutLand(x, z) && x < 60, scale: [0.8, 1.2] },
    { species: 'broadleaf', count: 120, canopy: 0x4a7a2a, trunk: 0x5a4a3a, where: (x, z) => ayutLand(x, z) || ayutKarstTop(x, z), scale: [0.6, 1.1] },
    { species: 'bush', count: 320, canopy: 0x5a8a2a, where: (x, z) => ayutLand(x, z) || ayutKarstTop(x, z), scale: [0.4, 0.9] },
  ],
  [ZoneId.Mexico]: [
    // Ahuehuete cypresses by the water, oaks and pines on the hills round the valley, palms and scrub on the valley floor.
    { species: 'cypress', count: 160, canopy: 0x3a5a2a, trunk: 0x5a4a3a, where: mexicoDry, scale: [1.0, 1.6] },
    { species: 'pine', count: 200, canopy: 0x2a4a2a, trunk: 0x4a3a2a, where: (x, z) => mexicoDry(x, z) && Math.hypot(x, z) > MEXICO.hills0 - 30, scale: [0.9, 1.4], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 110, canopy: 0x5a7a2a, trunk: 0x5a4a3a, where: mexicoDry, scale: [0.8, 1.2] },
    { species: 'palm', count: 70, canopy: 0x5a8a3a, trunk: 0x7a6a4a, where: (x, z) => mexicoDry(x, z) && Math.hypot(x, z) < 260, scale: [0.7, 1.1] },
    { species: 'bush', count: 300, canopy: 0x6a7a3a, where: mexicoDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.Yala]: [
    // Thorny dry-zone scrub with a few spreading trees and banyans inland, coconut palms leaning over the beach.
    { species: 'bush', count: 520, canopy: 0x6a7a3a, where: yalaDry, scale: [0.5, 1.2], maxRadius: PLAY_RADIUS + 40 },
    { species: 'broadleaf', count: 120, canopy: 0x5a6a2a, trunk: 0x5a4a3a, where: yalaDry, scale: [0.8, 1.3] },
    { species: 'banyan', count: 24, canopy: 0x4a6a2a, trunk: 0x6a5a48, where: yalaDry, scale: [0.9, 1.3] },
    { species: 'palm', count: 140, canopy: 0x4a7a32, trunk: 0x7a6248, where: (x, z) => { const d = x - yalaCoastX(z); return d > -40 && d < -6 && yalaDry(x, z); }, scale: [0.9, 1.4] },
  ],
  [ZoneId.Kandy]: [
    // Wet hill forest and silver oaks shading the tea, tall palms round the lake, scrub up Sri Pada's flanks.
    { species: 'broadleaf', count: 200, canopy: 0x2f5a2a, trunk: 0x4a3a2a, where: kandyDry, scale: [0.9, 1.5], maxRadius: PLAY_RADIUS + 40 },
    { species: 'silverOak', count: 110, canopy: 0x5f8a58, trunk: 0x8a7a68, where: (x, z) => kandyDry(x, z) && x > 150, scale: [0.8, 1.2] },
    { species: 'palm', count: 120, canopy: 0x3f7a3a, trunk: 0x7a6248, where: (x, z) => kandyDry(x, z) && Math.hypot(x - KANDY.lake[0], z - KANDY.lake[1]) < 170, scale: [0.9, 1.4] },
    { species: 'bush', count: 380, canopy: 0x4a6a2a, where: kandyDry, scale: [0.5, 1.1] },
  ],
  [ZoneId.Margin]: [
    // Ink trees near the middle, thinning to pencil scribbles toward the edge of the page.
    { species: 'inkTree', count: 70, canopy: 0x2a2a2a, trunk: 0x1a1a1a, where: (x, z) => Math.hypot(x, z) < 260, scale: [0.8, 1.4] },
    { species: 'broadleaf', count: 60, canopy: 0xb8b6b0, trunk: 0x5a5a58, scale: [0.7, 1.3], maxRadius: PLAY_RADIUS + 40 },
    { species: 'bush', count: 120, canopy: 0x8a8884, scale: [0.5, 1.1] },
  ],
  [ZoneId.Himalaya]: [
    // Blue pine and fir on the slopes, rhododendron in the valleys, juniper scrub, and nothing above the snow line.
    { species: 'cypress', count: 220, canopy: 0x1e3a2a, trunk: 0x4a3a2a, where: himalDry, scale: [1.0, 1.8], maxRadius: PLAY_RADIUS + 30 },
    { species: 'pine', count: 90, canopy: 0x2a4a34, trunk: 0x5a4030, where: himalDry, scale: [0.9, 1.4] },
    { species: 'bush', count: 140, canopy: 0xc8325a, where: (x, z) => himalDry(x, z) && z < 150, scale: [0.5, 1.1] },
    { species: 'bush', count: 220, canopy: 0x4a5a3a, where: himalDry, scale: [0.4, 0.9] },
  ],
  [ZoneId.Angkor]: [
    // Dense jungle: strangler figs and silk-cotton trees, sugar palms by the paddies, bamboo and thick undergrowth.
    { species: 'banyan', count: 90, canopy: 0x7f9364, trunk: 0x8a7a66, where: angkorDry, scale: [1.0, 1.7] },
    { species: 'broadleaf', count: 260, canopy: 0x8a9f6a, trunk: 0x5a4a3a, where: angkorDry, scale: [1.0, 1.8], maxRadius: PLAY_RADIUS + 50 },
    { species: 'palm', count: 120, canopy: 0x8fa266, trunk: 0x6a5a40, where: angkorDry, scale: [0.9, 1.4] },
    { species: 'bamboo', count: 90, canopy: 0x9cae72, trunk: 0x8a9a5a, where: angkorDry, scale: [1.0, 1.4] },
    { species: 'bush', count: 520, canopy: 0x71885c, where: angkorDry, scale: [0.6, 1.5] },
  ],
  [ZoneId.SilkRoad]: [
    // Date palms round the oasis, poplars along the northern streams, tamarisk and saxaul scrub on the gravel.
    { species: 'palm', count: 110, canopy: 0x4a7a3a, trunk: 0x8a6a48, where: (x, z) => { const e = oasisDist(x, z); return e > 1.02 && e < 2.4; }, scale: [0.9, 1.4] },
    { species: 'cypress', count: 90, canopy: 0x4a6a2a, trunk: 0x8a7a5a, where: (x, z) => z > 220 || (oasisDist(x, z) > 1.1 && oasisDist(x, z) < 3), scale: [1.0, 1.6], maxRadius: PLAY_RADIUS + 40 },
    { species: 'bush', count: 180, canopy: 0x8a8a4a, where: (x, z) => oasisDist(x, z) > 1.05, scale: [0.4, 1.0] },
  ],
  [ZoneId.Anuradhapura]: [
    // Dry-zone forest: banyan and bo-like figs by the monasteries, palmyrah and coconut palms by the tank, ironwood (na) and thorny scrub.
    { species: 'banyan', count: 40, canopy: 0x2f6a34, trunk: 0x7a6a58, where: anuDry, scale: [0.9, 1.5] },
    { species: 'palm', count: 150, canopy: 0x4a7a3a, trunk: 0x7a6248, where: (x, z) => anuDry(x, z) && Math.hypot((x - ANURADHA.tank[0]) / 1.6, z - ANURADHA.tank[1]) < 180, scale: [0.9, 1.4], maxRadius: PLAY_RADIUS + 20 },
    { species: 'broadleaf', count: 160, canopy: 0x3a5a2a, trunk: 0x4a3a2a, where: anuDry, scale: [0.8, 1.4], maxRadius: PLAY_RADIUS + 40 },
    { species: 'bush', count: 360, canopy: 0x6a6a2e, where: anuDry, scale: [0.5, 1.2] },
  ],
};

/** Himalaya: above the gorge and the lake, below the snow line. */
function himalDry(x: number, z: number): boolean {
  const y = terrainHeight(x, z);
  return y > HIMAL.waterLevel + 3 && z < 300 && y < 60;
}

/** Bagan: dry plain off the river, clear of the great temples' courts and Mount Popa's cliffs. */
function baganDry(x: number, z: number): boolean {
  if (terrainHeight(x, z) < BAGAN.waterLevel + 2.5) return false;
  for (const [cx, cz, r] of [[...BAGAN.ananda, 34], [...BAGAN.shwezigon, 30], [...BAGAN.dhamma, 38], [...BAGAN.thatbyinnyu, 28], [...BAGAN.field, 40], [...BAGAN.popa, 32]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Lankapura: off the river and the pool, clear of the cliff face, the palace court and the open landmarks. */
function lankapuraDry(x: number, z: number): boolean {
  const L = LANKAPURA;
  if (terrainHeight(x, z) < L.waterLevel + 1.5) return false;
  if (x < L.cliffX + 4 && x > L.cliffX - 24) return false;
  for (const [cx, cz, r] of [[...L.palace, 34], [...L.weragantota, 40], [...L.kanniya, 22], [...L.ussangoda, 50], [...L.field, 40], [...L.cave, 26], [...L.pool, 22]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Yala: off the beach and the sea, the waterholes, the rocks, the lodge and the salt pans. */
/** The Nile: how far from the river. */
function nileBand(x: number, z: number): number {
  return Math.abs(x - nileRiverX(z));
}

/** The Nile: off the river, the pyramids, the Sphinx, the Colossi and the valley floor. */
function nileDry(x: number, z: number): boolean {
  if (nileBand(x, z) < NILE.riverHalf + 8) return false;
  for (const [px, pz, ph] of NILE.pyramids) if (Math.max(Math.abs(x - px), Math.abs(z - pz)) < ph + 8) return false;
  for (const [cx, cz, r] of [[...NILE.sphinx, 16], [...NILE.colossi, 14], [...NILE.field, 52]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Ayutthaya and Hạ Long Bay: dry land, off the rivers and canal, the platform of Wat Phra Si Sanphet, the beach and the cove. */
function ayutLand(x: number, z: number): boolean {
  const A = AYUTTHAYA;
  if (x > ayutthayaShore(z) - 8) return false;
  if (terrainHeight(x, z) < 0.6) return false;
  if (Math.hypot(x - A.sanphet[0], z - A.sanphet[1]) < 34) return false;
  if (Math.hypot(x - A.buddha[0], z - A.buddha[1]) < 8) return false;
  return true;
}

/** The flat tops of the stone islands of the bay. */
function ayutKarstTop(x: number, z: number): boolean {
  if (x < ayutthayaShore(z) || Math.hypot(x - AYUTTHAYA.field[0], z - AYUTTHAYA.field[1]) < 56) return false;
  return AYUTTHAYA.karsts.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr * 0.42);
}

/** The Valley of Mexico: off the lake and its causeways, the avenue and the pyramids, and the ball court. */
function mexicoDry(x: number, z: number): boolean {
  const M = MEXICO;
  const C = CITIES[ZoneId.Mexico];
  const dc = Math.hypot(x - C.x, z - C.z);
  if (dc > C.r + M.lakeIn - 4 && dc < C.r + M.lakeOut + 4) return false;
  if (Math.abs(x - M.avenueX) < 16 && z > M.avenueZ0 - 10 && z < M.avenueZ1 + 10) return false;
  for (const [cx, cz, r] of [[...M.sun, M.sunHalf * 1.42 + 4], [...M.moon, M.moonHalf * 1.42 + 4], [...M.field, 44]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** France: off the bay and the Mount, the lavender rows, Chambord's terrace, Carnac's stones and the arena. */
function franceDry(x: number, z: number): boolean {
  const F = FRANCE;
  for (const [cx, cz, r] of [[...F.bay, F.bayR + 4], [...F.lavender, F.lavenderR + 6], [...F.chambord, 46], [...F.carnac, 36], [...F.field, 44]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Poland: off the lake, the high bare rock, Wawel's crag, Malbork's yard, the mine yard and the arena. */
function polandDry(x: number, z: number): boolean {
  const P = POLAND;
  if (z > P.ridge1 - 10) return false;
  for (const [cx, cz, r] of [[...P.lake, P.lakeR + 4], [...P.wawel, 24], [...P.malbork, 34], [...P.mine, 24], [...P.field, 44]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Anatolia: off the lake and the island, the travertine, Nemrut's summit, the stone circles and the arena. */
function anatoliaDry(x: number, z: number): boolean {
  const A = ANATOLIA;
  for (const [cx, cz, r] of [[...A.lake, A.lakeR + 2], [...A.pamukkale, A.pamukkaleR], [...A.nemrut, 40], [...A.gobekli, 26], [...A.field, 44]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** The Rhineland: off the river, the Lorelei's top, the vineyards, the castle top, the clearing and the meadow. */
function rhineDry(x: number, z: number): boolean {
  const R = RHINE;
  if (Math.abs(x - rhineRiverX(z)) < R.riverW + 2) return false;
  for (const [cx, cz, r] of [[...R.lorelei, R.loreleiR], [...R.vines, R.vinesR], [...R.castle, 18], [...R.witch, 14], [...R.field, 44], [90, 230, 8]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}
/** In the Black Forest. */
const blackForest = (x: number, z: number): boolean => Math.hypot(x - RHINE.forest[0], z - RHINE.forest[1]) < RHINE.forestR - 30;

/** The Green Sea: off the river and the lagoon, the tepui's walls and top, the kapok's clearing and the beach. */
function amazonDry(x: number, z: number): boolean {
  const A = AMAZON;
  if (Math.abs(z - amazonRiverZ(x)) < A.riverW + 2) return false;
  for (const [cx, cz, r] of [[...A.lagoon, A.lagoonR + 3], [...A.tepui, A.tepuiR + 8], [...A.kapok, 24], [...A.field, 44], [...A.mound, 14]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  if (Math.abs(x - A.bridgeX) < 6 && Math.abs(z - amazonRiverZ(A.bridgeX)) < A.riverW + 16) return false;
  return true;
}

/** The Birch Kingdom: off the lake, the crag, Baba Yaga's yard, the oak's crown and the court. */
function rusDry(x: number, z: number): boolean {
  const R = RUS;
  if (Math.hypot(x - R.lake[0], z - R.lake[1]) < R.lakeR + 4) return false;
  for (const [cx, cz, r] of [[...R.tower, 30], [...R.hut, R.hutR], [...R.oak, 14], [...R.field, 44], [...R.stone, 8]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** The Middle Kingdom: off the river, the karst towers, the Buddha's cliff, the pit and mound, the terraces and the court. */
function chinaDry(x: number, z: number): boolean {
  const C = CHINA;
  if (Math.abs(x - chinaRiverX(z)) < 20) return false;
  for (const [kx, kz, kr] of C.karsts) if (Math.hypot(x - kx, z - kz) < kr * 0.7) return false;
  if (Math.abs(x - C.pits[0]) < C.pitW + 12 && Math.abs(z - C.pits[1]) < C.pitD + 12) return false;
  if (Math.max(Math.abs(x - C.mound[0]), Math.abs(z - C.mound[1])) < 34) return false;
  for (const [cx, cz, r] of [[...C.buddha, 28], [...C.terraces, C.terraceR * 0.8], [...C.field, 44], [...C.huangshan, 16]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

function yalaDry(x: number, z: number): boolean {
  const Y = YALA;
  if (x > yalaCoastX(z) - 6) return false;
  for (const [wx, wz, wr] of Y.waterholes) if (Math.hypot(x - wx, z - wz) < wr * 1.5) return false;
  for (const [cx, cz, r] of [[...Y.sithulpawwa, 40], [...Y.elephantRock, 16], [...Y.leopardRocks, 18], [...Y.lodge, 22], [...Y.field, 44], [...Y.swami, 48]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Kandy: off the lake, the temple and palace courts, the garden lawns, the arena and the summit. */
function kandyDry(x: number, z: number): boolean {
  const K = KANDY;
  if (Math.hypot((x - K.lake[0]) / K.lakeA, (z - K.lake[1]) / K.lakeB) < 1.2) return false;
  if (Math.abs(x - K.temple[0]) < 40 && Math.abs(z - K.temple[1]) < 36) return false;
  for (const [cx, cz, r] of [[...K.palace, 22], [...K.garden, 46], [...K.field, 40], [...K.peak, 16]] as const) if (Math.hypot(x - cx, z - cz) < r) return false;
  return true;
}

/** Angkor: dry land, off the lake and the moat. */
function angkorDry(x: number, z: number): boolean {
  return terrainHeight(x, z) > ANGKOR.waterLevel + 1.2 && !(Math.abs(x - ANGKOR.wat[0]) < 68 && Math.abs(z - ANGKOR.wat[1]) < 60);
}

/** Silk Road: how far out from the oasis (1 = its shore). */
function oasisDist(x: number, z: number): number {
  return Math.hypot((x - SILK.oasis[0]) / SILK.oasisA, (z - SILK.oasis[1]) / SILK.oasisB);
}

/** Anuradhapura: above the tank. */
function anuDry(x: number, z: number): boolean {
  return terrainHeight(x, z) > ANURADHA.tankLevel + 1.2;
}

/** Yamato: dry ground, off the lake and the tomb moat. */
function yamatoDry(x: number, z: number): boolean {
  return terrainHeight(x, z) > YAMATO.lakeLevel + 1.2;
}

/** Joseon: above the river. */
function joseonDry(x: number, z: number): boolean {
  return terrainHeight(x, z) > JOSEON.riverLevel + 1.5;
}

/** Above the loch shore. */
function dryLand(x: number, z: number): boolean {
  return terrainHeight(x, z) > HIGHLANDS.lochLevel + 1.5;
}

/**
 * Instanced trees and shrubs for a zone (README §12.3 scatter painter):
 * one draw call per species part, GPU wind sway, palette-aware colours,
 * trunk colliders, and avoidance of roads, sites and landmarks.
 */
export class Foliage {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  readonly chunks: InstancedChunks[] = [];
  /** Canopy materials with the colour they were painted, recoloured through the year. */
  private readonly canopies: { mat: THREE.Material; species: Species; base: number }[] = [];
  private seasonKey = -1;
  private blendFrom = new THREE.Color();
  /** Each rule's trunk and canopy, for the modelled shapes when they load. */
  private readonly parts: { species: Species; trunk: InstancedChunks; canopy: InstancedChunks }[] = [];
  private gone = false;
  /** The species drawn with their model now (tests). */
  readonly modelled = new Set<Species>();

  constructor(zone: ZoneId, palette: Palette, colliders: ColliderGrid, avoid: [number, number, number][], extra: FoliageRule[] = []) {
    const lib = species();
    const r = rng(9000 + zone * 31);
    const blocked = (x: number, z: number, pad: number): boolean =>
      avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar + pad) || roadDistance(x, z) < ROAD_HALF_WIDTH + pad + 1.5;
    for (const rule of [...ZONE_RULES[zone], ...extra]) {
      const def = lib[rule.species];
      const mats: THREE.Matrix4[] = [];
      const maxR = rule.maxRadius ?? PLAY_RADIUS + 20;
      let tries = 0;
      const want = rule.at ? 0 : Math.round(rule.count * WORLD_DENSITY);
      for (const [x, z, s] of rule.at ?? []) {
        if (roadDistance(x, z) < ROAD_HALF_WIDTH + 1) continue;
        this.place(mats, x, z, s, r);
        if (def.trunkRadius > 0.1) colliders.add({ kind: 'cyl', x, z, r: def.trunkRadius * s, y0: -5, y1: terrainHeight(x, z) + def.height * s });
      }
      while (mats.length < want && tries++ < want * 30) {
        const a = r() * TAU, d = Math.sqrt(r()) * maxR;
        const x = Math.sin(a) * d, z = Math.cos(a) * d;
        if (rule.where && !rule.where(x, z)) continue;
        const s = randRange(r, ...(rule.scale ?? [0.9, 1.2]));
        if (blocked(x, z, def.trunkRadius * s + 1)) continue;
        // Light clustering: prefer spots near earlier trees of the species.
        if (mats.length > 4 && r() < 0.5) {
          const near = mats[Math.floor(r() * mats.length)];
          const p = new THREE.Vector3().setFromMatrixPosition(near);
          const nx = p.x + randRange(r, -9, 9), nz = p.z + randRange(r, -9, 9);
          if (!blocked(nx, nz, def.trunkRadius * s + 1)) {
            this.place(mats, nx, nz, s, r);
            if (def.trunkRadius > 0.1) colliders.add({ kind: 'cyl', x: nx, z: nz, r: def.trunkRadius * s, y0: -5, y1: terrainHeight(nx, nz) + def.height * s });
            continue;
          }
        }
        this.place(mats, x, z, s, r);
        if (def.trunkRadius > 0.1) colliders.add({ kind: 'cyl', x, z, r: def.trunkRadius * s, y0: -5, y1: terrainHeight(x, z) + def.height * s });
      }
      const canopyMat = palette.blend(swayMaterial(rule.canopy, palette.uniforms, def.sway, def.height, THREE.DoubleSide), rule.canopy, 'grassTip', zone === ZoneId.Meadows ? 0 : 0.1);
      const trunkMat = palette.blend(swayMaterial(rule.trunk ?? 0x4a3a2a, palette.uniforms, def.sway * 0.6, def.height), rule.trunk ?? 0x4a3a2a, 'stone', 0.1);
      this.materials.push(canopyMat, trunkMat);
      this.canopies.push({ mat: canopyMat, species: rule.species, base: rule.canopy });
      const made: InstancedChunks[] = [];
      for (const [geo, mat] of [[def.trunk, trunkMat], [def.canopy, canopyMat]] as const) {
        // Chunked so each grid cell frustum-culls on its own; far cells drop out entirely.
        const chunks = new InstancedChunks(geo, null, mat, mats, { cell: 80, cullDistance: 460, castShadow: rule.species !== 'bush' });
        this.group.add(chunks.group);
        this.chunks.push(chunks);
        made.push(chunks);
      }
      this.parts.push({ species: rule.species, trunk: made[0], canopy: made[1] });
    }
    // The modelled trees: at once if they have loaded, else when they do.
    const nature = natureLoaded();
    if (nature) this.useModels(nature);
    else loadNature().then((l) => { if (!this.gone) this.useModels(l); }, () => undefined);
  }

  /** Draw the species that have a model with it. */
  private useModels(lib: NatureLib): void {
    for (const p of this.parts) {
      const shape = modelShape(lib, p.species);
      if (!shape) continue;
      p.trunk.setGeometry(shape.trunk);
      p.canopy.setGeometry(shape.canopy);
      this.modelled.add(p.species);
    }
  }

  /**
   * Recolour the canopies for a season (README §8.5): `blend` runs 0..1 across
   * the turn from the previous season, so the leaves change over a minute or so.
   */
  setSeason(zone: ZoneId, prev: Season, season: Season, blend: number, palette: Palette): void {
    const key = season * 1000 + Math.round(blend * 40);
    if (key === this.seasonKey) return;
    this.seasonKey = key;
    const c = climateOf(zone);
    const to = new THREE.Color();
    for (const e of this.canopies) {
      this.blendFrom.setHex(seasonalCanopy(e.species, e.base, c, prev));
      to.setHex(seasonalCanopy(e.species, e.base, c, season));
      palette.rebase(e.mat, this.blendFrom.lerp(to, blend));
    }
  }

  private place(list: THREE.Matrix4[], x: number, z: number, s: number, r: () => number): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.08, r() * TAU, (r() - 0.5) * 0.08));
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, terrainHeight(x, z) - 0.1, z), q, new THREE.Vector3(s, s, s)));
  }

  dispose(palette: Palette): void {
    this.gone = true;
    for (const m of this.materials) {
      palette.unbind(m);
      m.dispose();
    }
  }
}
