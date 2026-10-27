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
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface GroundDetail {
  /** Pebble instances around the camera. */
  pebbles: number;
  /** Wildflower clumps around the camera. */
  flowers: number;
  /** Footsteps flatten the grass and wear paths. */
  wear: boolean;
}

export const GROUND_DETAIL: Record<Quality, GroundDetail> = {
  low: { pebbles: 500, flowers: 0, wear: true },
  medium: { pebbles: 1200, flowers: 1400, wear: true },
  high: { pebbles: 2000, flowers: 2600, wear: true },
  ultra: { pebbles: 3200, flowers: 4000, wear: true },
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
