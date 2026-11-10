/**
 * Countryside (H7): fills the open land between the landmarks, cities and
 * villages so no stretch is just grass. A jittered grid is laid over the
 * land; every free cell gets one feature chosen by the land's theme —
 * forest groves, orchards, farm fields and farmsteads, ruins, rock
 * outcrops, traveller camps, standing stones, wayside shrines, wells,
 * fallen logs and flower meadows. Pure and seeded, so every player sees the
 * same land and tests can measure how full it is.
 */
import { ZoneId } from './terrain';

export type FeatureKind =
  | 'grove' | 'orchard' | 'meadow' | 'field' | 'farmstead' | 'ruin' | 'outcrop'
  | 'camp' | 'stones' | 'wayshrine' | 'well' | 'logs';

/** Features built from trees and bushes (the foliage system plants them). */
export const PLANTED: ReadonlySet<FeatureKind> = new Set(['grove', 'orchard', 'meadow']);

export interface Feature {
  kind: FeatureKind;
  x: number;
  z: number;
  /** Footprint radius (m). */
  r: number;
  yaw: number;
  /** Per-feature seed for its details. */
  seed: number;
}

/** Footprint radius range for each kind. */
export const FEATURE_RADIUS: Record<FeatureKind, [number, number]> = {
  grove: [16, 26], orchard: [13, 17], meadow: [9, 14], field: [11, 15], farmstead: [13, 16], ruin: [7, 10], outcrop: [6, 9],
  camp: [6, 7], stones: [6, 8], wayshrine: [3, 4], well: [3, 4], logs: [4, 6],
};

/** How likely each kind is in a land (relative weights). */
export type Theme = Partial<Record<FeatureKind, number>>;

const GREEN: Theme = { grove: 6, orchard: 2, meadow: 3, field: 3, farmstead: 3, ruin: 1.5, outcrop: 1.5, camp: 1, stones: 1, wayshrine: 1.5, well: 1, logs: 1.5 };

export const THEMES: Record<ZoneId, Theme> = {
  [ZoneId.Meadows]: { ...GREEN, stones: 2, ruin: 2 },
  [ZoneId.Lanka]: { ...GREEN, grove: 7, field: 4, wayshrine: 2 },
  [ZoneId.Wonders]: { ...GREEN, ruin: 4, outcrop: 2, orchard: 3 },
  [ZoneId.Highlands]: { grove: 6, meadow: 2, field: 2, farmstead: 3, ruin: 2, outcrop: 3, camp: 1, stones: 3, wayshrine: 1, well: 1, logs: 2 },
  [ZoneId.Yamato]: { ...GREEN, field: 5, wayshrine: 3 },
  [ZoneId.Joseon]: { ...GREEN, field: 5, wayshrine: 2 },
  [ZoneId.Anuradhapura]: { ...GREEN, ruin: 3, wayshrine: 3, field: 4 },
  [ZoneId.SilkRoad]: { grove: 1, orchard: 1, field: 1, farmstead: 1, ruin: 4, outcrop: 5, camp: 4, stones: 2, wayshrine: 1, well: 3, logs: 0.5 },
  [ZoneId.Angkor]: { grove: 10, orchard: 1, meadow: 2, field: 3, farmstead: 2, ruin: 4, outcrop: 1, camp: 1, wayshrine: 2, well: 1, logs: 2 },
  [ZoneId.Himalaya]: { grove: 4, meadow: 2, field: 2, farmstead: 2, ruin: 1, outcrop: 5, camp: 2, stones: 4, wayshrine: 3, well: 0.5, logs: 1 },
  [ZoneId.Margin]: { grove: 3, meadow: 2, ruin: 3, outcrop: 3, stones: 4, wayshrine: 2, logs: 2, camp: 1 },
  [ZoneId.Bagan]: { ...GREEN, ruin: 3, wayshrine: 4, field: 4, grove: 4 },
  [ZoneId.Lankapura]: { ...GREEN, grove: 7, field: 4, wayshrine: 3, ruin: 2 },
  [ZoneId.Kandy]: { ...GREEN, grove: 6, field: 5, farmstead: 4, wayshrine: 3 },
  [ZoneId.China]: { ...GREEN, grove: 5, field: 6, farmstead: 4, wayshrine: 3, orchard: 3, ruin: 1 },
  [ZoneId.Rus]: { ...GREEN, grove: 7, field: 4, farmstead: 4, wayshrine: 3, orchard: 1, ruin: 2 },
  [ZoneId.Amazon]: { ...GREEN, grove: 8, field: 2, farmstead: 3, wayshrine: 2, orchard: 3, ruin: 2 },
  [ZoneId.Rhine]: { ...GREEN, grove: 6, field: 4, farmstead: 4, wayshrine: 3, orchard: 3, ruin: 2 },
  [ZoneId.Anatolia]: { ...GREEN, grove: 3, field: 5, farmstead: 4, wayshrine: 2, orchard: 4, ruin: 3 },
  [ZoneId.Poland]: { ...GREEN, grove: 4, field: 6, farmstead: 4, wayshrine: 3, orchard: 3, logs: 3 },
  [ZoneId.France]: { ...GREEN, grove: 3, field: 6, farmstead: 4, wayshrine: 3, orchard: 4, ruin: 2 },
  [ZoneId.Mexico]: { ...GREEN, grove: 3, field: 6, farmstead: 4, wayshrine: 3, orchard: 2, ruin: 4 },
  [ZoneId.Ayutthaya]: { ...GREEN, grove: 4, field: 8, farmstead: 4, wayshrine: 4, orchard: 3, ruin: 5 },
  [ZoneId.Nile]: { ...GREEN, grove: 3, field: 7, farmstead: 4, wayshrine: 3, orchard: 2, ruin: 6 },
  [ZoneId.Yala]: { grove: 3, meadow: 2, field: 2, farmstead: 2, ruin: 3, outcrop: 6, camp: 2, stones: 3, wayshrine: 2, well: 2, logs: 1 },
};

export interface PlanInput {
  /** Circles (x, z, r) already taken: landmarks, cities, villages, sites, camps, mission spots. */
  avoid: readonly [number, number, number][];
  /** Dry, buildable ground at (x, z). */
  dry: (x: number, z: number) => boolean;
  /** Distance to the nearest road. */
  roadDist: (x: number, z: number) => number;
  /** Ground height, to reject steep spots. */
  height: (x: number, z: number) => number;
  /** Radius of the land to fill. */
  radius?: number;
  /** Grid cell (m): one feature per cell at most. */
  cell?: number;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(theme: Theme, roll: number): FeatureKind {
  const entries = Object.entries(theme).filter(([, w]) => (w ?? 0) > 0) as [FeatureKind, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let t = roll * total;
  for (const [k, w] of entries) {
    t -= w;
    if (t <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

/** Steepest rise across a footprint (m), sampled at the centre and four points on its edge. */
function rise(height: (x: number, z: number) => number, x: number, z: number, r: number): number {
  let lo = Infinity, hi = -Infinity;
  for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const h = height(x + ox, z + oz);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return hi - lo;
}

/** Built features tolerate less slope than planted ones. */
const MAX_RISE: Record<FeatureKind, number> = {
  grove: 9, orchard: 3, meadow: 6, field: 2.2, farmstead: 2.4, ruin: 4, outcrop: 12, camp: 2.4, stones: 3, wayshrine: 2, well: 1.5, logs: 4,
};

/** Plan the countryside of a land. */
export function planCountryside(zone: ZoneId, input: PlanInput): Feature[] {
  const theme = THEMES[zone];
  const R = input.radius ?? 440;
  const cell = input.cell ?? 46;
  const r = rng(77_000 + zone * 1013);
  const taken: [number, number, number][] = [...input.avoid];
  const out: Feature[] = [];
  const clear = (x: number, z: number, rad: number): boolean =>
    Math.hypot(x, z) + rad < R && input.dry(x, z) && input.roadDist(x, z) > rad * 0.6 + 3.5 &&
    taken.every(([ax, az, ar]) => Math.hypot(x - ax, z - az) > ar + rad + 2);
  for (let gx = -R; gx < R; gx += cell) {
    for (let gz = -R; gz < R; gz += cell) {
      const kind = pick(theme, r());
      const [r0, r1] = FEATURE_RADIUS[kind];
      const rad = r0 + r() * (r1 - r0);
      const yaw = r() * Math.PI * 2;
      const seed = Math.floor(r() * 1e9);
      // A few tries at jittered spots in the cell; planted features may shrink to fit.
      for (let t = 0; t < 5; t++) {
        const x = gx + cell * (0.15 + r() * 0.7), z = gz + cell * (0.15 + r() * 0.7);
        const fit = PLANTED.has(kind) && t >= 3 ? rad * 0.7 : rad;
        if (!clear(x, z, fit)) continue;
        if (rise(input.height, x, z, fit) > MAX_RISE[kind]) continue;
        out.push({ kind, x, z, r: fit, yaw, seed });
        taken.push([x, z, fit]);
        break;
      }
    }
  }
  return out;
}

/**
 * How empty a land is (H7 test): the share of sample points on open dry
 * land with nothing (no feature, landmark, city or village) within `near`
 * metres.
 */
export function emptiness(points: readonly [number, number, number][], input: Pick<PlanInput, 'dry' | 'radius'>, near = 30, step = 20): number {
  const R = input.radius ?? 440;
  let open = 0, empty = 0;
  for (let x = -R; x <= R; x += step) {
    for (let z = -R; z <= R; z += step) {
      if (Math.hypot(x, z) > R - 10 || !input.dry(x, z)) continue;
      open++;
      if (!points.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + near)) empty++;
    }
  }
  return open ? empty / open : 0;
}
