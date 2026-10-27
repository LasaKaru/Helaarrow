/**
 * Stuck guard (H4): remember where the hero last stood safely, notice when
 * they have fallen out of the world, are falling forever or are wedged in
 * the scenery, and find somewhere safe to put them back. Pure, so the
 * decisions can be tested without a scene.
 */

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
  /** Seconds (game clock) when it was recorded. */
  t: number;
}

/** The last places the hero stood safely, newest last. */
export class SafeTrail {
  readonly points: TrailPoint[] = [];
  constructor(readonly spacing = 4, readonly keep = 12) {}

  /** Offer the current spot (call only when it is safe ground); kept when far enough from the last one. */
  offer(x: number, y: number, z: number, t: number): void {
    const last = this.points[this.points.length - 1];
    if (last && Math.hypot(x - last.x, z - last.z) < this.spacing && Math.abs(y - last.y) < 2) {
      // Same spot: keep it fresh.
      last.t = t;
      return;
    }
    this.points.push({ x, y, z, t });
    if (this.points.length > this.keep) this.points.shift();
  }

  /** Newest point at least `away` metres from (x, z) that is still free; null if none. */
  pick(x: number, z: number, free: (p: TrailPoint) => boolean, away = 2.5): TrailPoint | null {
    for (let i = this.points.length - 1; i >= 0; i--) {
      const p = this.points[i];
      if (Math.hypot(p.x - x, p.z - z) >= away && free(p)) return p;
    }
    return null;
  }

  clear(): void {
    this.points.length = 0;
  }
}

/** What the hero is doing this frame, as the stuck guard needs it. */
export interface HeroSample {
  x: number;
  y: number;
  z: number;
  /** Ground height under the hero (terrain or prop tops). */
  ground: number;
  grounded: boolean;
  /** Pushing the move stick or keys (0..1). */
  input: number;
  /** In a state where standing still or flying is normal: crow, vehicle, mount, zipline, climbing, swimming, cutscene, downed. */
  special: boolean;
  /** Inside a cave volume, where being under the terrain surface is fine. */
  cave: boolean;
}

export type StuckVerdict =
  | 'ok'
  /** Position is NaN or infinite: put back now. */
  | 'broken'
  /** Well under the ground, or far outside the land: put back now. */
  | 'fell-out'
  /** In the air for far too long (fell into a gap in the world): put back now. */
  | 'falling'
  /** Pushing to move but going nowhere for a while: suggest Get unstuck. */
  | 'wedged';

export const STUCK = {
  /** Metres under the ground that count as having fallen through it. */
  underground: 3,
  /** Seconds airborne (not gliding as crow) before it is a fall into the void. */
  airborne: 9,
  /** Seconds pushing without moving before the hint. */
  wedged: 5,
  /** Moving less than this many metres per second while pushing counts as not moving. */
  crawl: 0.35,
};

export class StuckWatch {
  private air = 0;
  private push = 0;
  private lastX = NaN;
  private lastZ = NaN;
  private hinted = false;

  constructor(readonly radius: number) {}

  tick(dt: number, s: HeroSample): StuckVerdict {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) return this.reset('broken');
    if (Math.hypot(s.x, s.z) > this.radius + 60 || (!s.cave && s.y < s.ground - STUCK.underground)) return this.reset('fell-out');
    const moved = Number.isFinite(this.lastX) ? Math.hypot(s.x - this.lastX, s.z - this.lastZ) : 0;
    this.lastX = s.x;
    this.lastZ = s.z;
    if (s.special) {
      this.air = 0;
      this.push = 0;
      return 'ok';
    }
    this.air = s.grounded ? 0 : this.air + dt;
    if (this.air > STUCK.airborne) return this.reset('falling');
    if (s.input > 0.5 && dt > 0 && moved / dt < STUCK.crawl) this.push += dt;
    else {
      this.push = Math.max(0, this.push - dt * 2);
      if (this.push === 0) this.hinted = false;
    }
    if (this.push > STUCK.wedged && !this.hinted) {
      this.hinted = true;
      return 'wedged';
    }
    return 'ok';
  }

  private reset(v: StuckVerdict): StuckVerdict {
    this.air = 0;
    this.push = 0;
    this.hinted = false;
    this.lastX = NaN;
    return v;
  }
}

/** Points in rings around (x, z), nearest first, for finding free ground. */
export function* spiral(x: number, z: number, maxR = 24, step = 2): Generator<[number, number]> {
  yield [x, z];
  for (let r = step; r <= maxR; r += step) {
    const n = Math.max(6, Math.round((Math.PI * 2 * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      yield [x + Math.cos(a) * r, z + Math.sin(a) * r];
    }
  }
}
