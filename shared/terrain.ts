/**
 * Analytic terrain height field shared by gameplay (CPU), the server and the
 * GPU grass shader. Keeping it analytic means every system (character feet,
 * grass blades, arrows, AI) agrees on the ground without shipping heightmaps.
 *
 * IMPORTANT: `TERRAIN_GLSL` must stay a 1:1 port of `terrainHeight`.
 */

/** Radius of the playable meadow. Beyond it the terrain rises into a rim. */
export const PLAY_RADIUS = 300;
/** Where the outer rim of hills begins to rise. */
export const RIM_START = 250;
export const RIM_END = 420;
export const RIM_HEIGHT = 28;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x: number, z: number): number {
  const h1 = Math.sin(x * 0.011) * Math.cos(z * 0.013) * 7.0;
  const h2 = Math.sin(x * 0.027 + 1.3) * Math.sin(z * 0.023 + 0.7) * 3.2;
  const h3 = Math.sin((x + z) * 0.061) * 0.9 + Math.cos((x - z) * 0.047) * 0.8;
  const r = Math.sqrt(x * x + z * z);
  const rim = smoothstep(RIM_START, RIM_END, r) * RIM_HEIGHT;
  return h1 + h2 + h3 + rim;
}

/** Surface normal via central differences. Returns [nx, ny, nz]. */
export function terrainNormal(x: number, z: number, out: [number, number, number] = [0, 1, 0]): [number, number, number] {
  const e = 0.5;
  const hl = terrainHeight(x - e, z);
  const hr = terrainHeight(x + e, z);
  const hd = terrainHeight(x, z - e);
  const hu = terrainHeight(x, z + e);
  const nx = hl - hr;
  const ny = 2 * e;
  const nz = hd - hu;
  const len = Math.hypot(nx, ny, nz);
  out[0] = nx / len;
  out[1] = ny / len;
  out[2] = nz / len;
  return out;
}

/** Grass density 0..1 — clearings and bare rim. Mirrors `grassMask` in GLSL. */
export function grassDensity(x: number, z: number): number {
  const n = Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2.0) * Math.cos(z * 0.039 - x * 0.012);
  const clearing = smoothstep(-0.75, -0.45, n);
  const r = Math.sqrt(x * x + z * z);
  const rim = 1 - smoothstep(RIM_END - 40, RIM_END + 40, r);
  return clearing * rim;
}

export const TERRAIN_GLSL = /* glsl */ `
float terrainHeight(vec2 p) {
  float h1 = sin(p.x * 0.011) * cos(p.y * 0.013) * 7.0;
  float h2 = sin(p.x * 0.027 + 1.3) * sin(p.y * 0.023 + 0.7) * 3.2;
  float h3 = sin((p.x + p.y) * 0.061) * 0.9 + cos((p.x - p.y) * 0.047) * 0.8;
  float r = length(p);
  float rim = smoothstep(${RIM_START.toFixed(1)}, ${RIM_END.toFixed(1)}, r) * ${RIM_HEIGHT.toFixed(1)};
  return h1 + h2 + h3 + rim;
}
float grassMask(vec2 p) {
  float n = sin(p.x * 0.043 + sin(p.y * 0.031) * 2.0) * cos(p.y * 0.039 - p.x * 0.012);
  float clearing = smoothstep(-0.75, -0.45, n);
  float r = length(p);
  float rim = 1.0 - smoothstep(${(RIM_END - 40).toFixed(1)}, ${(RIM_END + 40).toFixed(1)}, r);
  return clearing * rim;
}
`;
