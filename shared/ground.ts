/**
 * Ground detail (I10): how much extra ground cover each quality draws, and
 * the wear map that turns footsteps into trampled grass and, where people
 * walk again and again, into worn paths.
 *
 * The wear map is a square grid over the land (2 m cells). Every step stamps
 * two values into it:
 *  - trample: grass pressed flat right now; springs back in about 20 s,
 *  - wear: a slow memory of traffic; builds up over many passes and fades
 *    over several minutes, so a route used often becomes a bare path.
 * The grass shader reads both (fewer, shorter, flattened blades). Pure data
 * and maths, so tests can drive it without a renderer.
 */

/** Graphics quality presets (src/game/Settings). */
export type Quality = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';

export interface GroundDetail {
  /** Pebble instances around the camera. */
  pebbles: number;
  /** Wildflower clumps around the camera. */
  flowers: number;
  /** Footsteps flatten the grass and wear paths. */
  wear: boolean;
  /** Ground decals around the camera: moss, cracks, ink stains (P4). */
  decals: number;
  /** Extra-dense short grass right around the player, thinning out by ~13 m (P4). */
  close: number;
}

export const GROUND_DETAIL: Record<Quality, GroundDetail> = {
  verylow: { pebbles: 0, flowers: 0, wear: false, decals: 0, close: 0 },
  low: { pebbles: 500, flowers: 0, wear: true, decals: 0, close: 0 },
  medium: { pebbles: 1200, flowers: 1400, wear: true, decals: 220, close: 5000 },
  high: { pebbles: 2000, flowers: 2600, wear: true, decals: 380, close: 9000 },
  ultra: { pebbles: 3200, flowers: 4000, wear: true, decals: 560, close: 14000 },
};

/** Metres per wear cell, and cells per side (covers a 1024 m square: every land). */
export const WEAR_CELL = 2;
export const WEAR_SIZE = 512;
/** Trample springs back over this many seconds; wear fades over this many. */
export const TRAMPLE_SECONDS = 20;
export const WEAR_SECONDS = 360;
/** Wear one step adds (about 25 passes make a clear path). */
export const WEAR_PER_STEP = 0.04;

/**
 * The wear map: two byte channels per cell (R trample, G wear), ready to
 * upload as an RG texture. `dirty` says when it changed since the last upload.
 */
export class WearMap {
  readonly data = new Uint8Array(WEAR_SIZE * WEAR_SIZE * 2);
  dirty = false;
  private readonly trample = new Float32Array(WEAR_SIZE * WEAR_SIZE);
  private readonly wear = new Float32Array(WEAR_SIZE * WEAR_SIZE);
  /** Cells touched recently: only those need decaying and re-encoding. */
  private readonly active = new Set<number>();

  /** Cell index for a world position, or -1 outside the map. */
  cell(x: number, z: number): number {
    const i = Math.floor(x / WEAR_CELL + WEAR_SIZE / 2), j = Math.floor(z / WEAR_CELL + WEAR_SIZE / 2);
    return i < 0 || j < 0 || i >= WEAR_SIZE || j >= WEAR_SIZE ? -1 : j * WEAR_SIZE + i;
  }

  /** A footstep (or a hoof, or a wheel) of `radius` metres at (x, z). */
  step(x: number, z: number, radius = 0.6, strength = 1): void {
    const r = Math.max(1, Math.ceil(radius / WEAR_CELL));
    for (let dj = -r + 1; dj < r; dj++) {
      for (let di = -r + 1; di < r; di++) {
        const c = this.cell(x + di * WEAR_CELL, z + dj * WEAR_CELL);
        if (c < 0) continue;
        this.trample[c] = Math.min(1, this.trample[c] + 0.6 * strength);
        this.wear[c] = Math.min(1, this.wear[c] + WEAR_PER_STEP * strength);
        this.active.add(c);
        this.encode(c);
      }
    }
  }

  /** Let trampled grass spring back and old paths grow over. */
  decay(dt: number): void {
    const dt1 = dt / TRAMPLE_SECONDS, dt2 = dt / WEAR_SECONDS;
    for (const c of this.active) {
      this.trample[c] = Math.max(0, this.trample[c] - dt1);
      this.wear[c] = Math.max(0, this.wear[c] - dt2);
      this.encode(c);
      if (this.trample[c] === 0 && this.wear[c] === 0) this.active.delete(c);
    }
  }

  /** Trample and wear at a world position (0–1 each). */
  at(x: number, z: number): { trample: number; wear: number } {
    const c = this.cell(x, z);
    return c < 0 ? { trample: 0, wear: 0 } : { trample: this.trample[c], wear: this.wear[c] };
  }

  /** Cells still recovering. */
  get busy(): number {
    return this.active.size;
  }

  clear(): void {
    this.trample.fill(0);
    this.wear.fill(0);
    this.data.fill(0);
    this.active.clear();
    this.dirty = true;
  }

  private encode(c: number): void {
    const t = Math.round(this.trample[c] * 255), w = Math.round(this.wear[c] * 255);
    if (this.data[c * 2] !== t || this.data[c * 2 + 1] !== w) {
      this.data[c * 2] = t;
      this.data[c * 2 + 1] = w;
      this.dirty = true;
    }
  }
}

/**
 * Close-up detail per land (P4). Ground decals: how the decals split between
 * moss, cracks and ink stains (damp lands grow moss, dry lands crack, the
 * Margin is spattered with ink). Weathering on buildings and props: moss on
 * what faces the sky (snow in the Himalaya), grime streaking down walls.
 * Indexed by zone id.
 */
export const DECAL_MIX: [number, number, number][] = [
  [0.3, 0.3, 0.4], // Bone Meadows
  [0.65, 0.15, 0.2], // Lanka Highlands
  [0.15, 0.6, 0.25], // Atlas of Wonders
  [0.6, 0.2, 0.2], // Northern Highlands
  [0.55, 0.2, 0.25], // Yamato
  [0.5, 0.25, 0.25], // Joseon
  [0.2, 0.6, 0.2], // Anuradhapura
  [0.0, 0.85, 0.15], // Silk Road
  [0.75, 0.1, 0.15], // Angkor
  [0.1, 0.7, 0.2], // Himalaya
  [0.1, 0.2, 0.7], // The Margin
  [0.15, 0.65, 0.2], // Bagan
  [0.2, 0.45, 0.35], // Ravana's Kingdom
  [0.7, 0.1, 0.2], // Kandy
  [0.35, 0.35, 0.3], // Southern Shore
];

export interface Weathering {
  moss: number;
  grime: number;
  /** Snow settles on top instead of moss. */
  snow: boolean;
}

export const WEATHERING: Weathering[] = [
  { moss: 0.35, grime: 0.6, snow: false },
  { moss: 0.8, grime: 0.6, snow: false },
  { moss: 0.25, grime: 0.5, snow: false },
  { moss: 0.7, grime: 0.7, snow: false },
  { moss: 0.6, grime: 0.5, snow: false },
  { moss: 0.55, grime: 0.55, snow: false },
  { moss: 0.35, grime: 0.7, snow: false },
  { moss: 0.0, grime: 0.8, snow: false },
  { moss: 1.0, grime: 0.7, snow: false },
  { moss: 0.7, grime: 0.4, snow: true },
  { moss: 0.15, grime: 0.3, snow: false },
  { moss: 0.3, grime: 0.75, snow: false },
  { moss: 0.4, grime: 0.9, snow: false },
  { moss: 0.85, grime: 0.6, snow: false },
  { moss: 0.5, grime: 0.6, snow: false },
];

/** The decal mix for a land, normalised to sum to 1. */
export function decalMix(zone: number): [number, number, number] {
  const m = DECAL_MIX[zone] ?? DECAL_MIX[0];
  const t = m[0] + m[1] + m[2] || 1;
  return [m[0] / t, m[1] / t, m[2] / t];
}

/** Which decal a random number picks from a mix: 0 moss, 1 crack, 2 ink (matches the shader). */
export function decalKind(mix: [number, number, number], r: number): 0 | 1 | 2 {
  return r < mix[0] ? 0 : r < mix[0] + mix[1] ? 1 : 2;
}
