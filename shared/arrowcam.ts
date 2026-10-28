/**
 * Arrow cam (L3): on a long headshot, or the shot that will end a wave,
 * the camera rides the arrow in slow motion and holds on the impact while
 * the Yaksha bursts into ink. Pure rules and timing, so they are testable;
 * the game supplies the prediction and moves the camera.
 */

export const ARROW_CAMS = ['on', 'off'] as const;
export type ArrowCamSetting = (typeof ARROW_CAMS)[number];

export const ARROW_CAM = {
  /** Slowest world speed while the arrow flies (solo)… */
  slow: 0.14,
  /** …chosen so the flight lasts about this long in real seconds, however far the shot. */
  flightReal: 2,
  /** Real seconds on the impact afterwards. */
  hold: 0.9,
  /** Never longer than this, whatever happens (real seconds). */
  maxReal: 4,
  /** Real seconds before another arrow cam may start. */
  cooldown: 10,
  /** A headshot this far away (m) earns it… */
  headDist: 28,
  /** …and so does the shot that ends a wave, or fells a nearly beaten Warden, from this far. */
  finisherDist: 10,
};

export interface ShotPrediction {
  /** Metres from the bow to where the arrow will strike. */
  distance: number;
  head: boolean;
  /** The target is the last Yaksha standing in a wave. */
  lastOfWave: boolean;
  /** The target is a Warden on its last sliver of health. */
  bossFinisher: boolean;
}

export function arrowCamWorthy(p: ShotPrediction): boolean {
  if (p.head && p.distance >= ARROW_CAM.headDist) return true;
  return (p.lastOfWave || p.bossFinisher) && p.distance >= ARROW_CAM.finisherDist;
}

export type ArrowCamPhase = 'idle' | 'flight' | 'impact';

/** World speed for a flight of `t` world seconds: slow enough to see, quick enough to land in about two real seconds. */
export function flightSlow(t: number): number {
  return Math.min(0.6, Math.max(ARROW_CAM.slow, t / ARROW_CAM.flightReal));
}

/** The arrow cam's timeline: flight (following the arrow), impact (holding on the hit), then back to play. */
export class ArrowCamState {
  phase: ArrowCamPhase = 'idle';
  /** Real seconds in the current shot. */
  t = 0;
  private holdT = 0;
  private cooldown = 0;
  /** Shots shown (stats, tests). */
  shown = 0;

  get active(): boolean {
    return this.phase !== 'idle';
  }

  /** World speed during this flight. */
  private slow = ARROW_CAM.slow;

  /** Start on a worthy shot that will fly `flight` world seconds; false while cooling down or already running. */
  start(flight = 0.3): boolean {
    if (this.active || this.cooldown > 0) return false;
    this.slow = flightSlow(flight);
    this.phase = 'flight';
    this.t = 0;
    this.shown++;
    return true;
  }

  /**
   * Advance by real time. `landed`: the arrow has struck (or is gone).
   * `skip`: the player pressed something to get back to play.
   */
  update(realDt: number, landed: boolean, skip: boolean): void {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - realDt);
    if (!this.active) return;
    this.t += realDt;
    if (skip || this.t >= ARROW_CAM.maxReal) {
      this.stop();
      return;
    }
    if (this.phase === 'flight' && landed) {
      this.phase = 'impact';
      this.holdT = 0;
    } else if (this.phase === 'impact') {
      this.holdT += realDt;
      if (this.holdT >= ARROW_CAM.hold) this.stop();
    }
  }

  stop(): void {
    if (!this.active) return;
    this.phase = 'idle';
    this.cooldown = ARROW_CAM.cooldown;
  }

  /** How fast the world runs (solo): slow while the arrow flies, easing back to full speed over the hold. */
  timeScale(): number {
    if (this.phase === 'flight') return this.slow;
    if (this.phase === 'impact') return 0.25 + 0.75 * Math.min(1, this.holdT / ARROW_CAM.hold) ** 2;
    return 1;
  }

  /** Seconds into the impact hold (camera orbit). */
  get hold(): number {
    return this.holdT;
  }
}

type V3 = { x: number; y: number; z: number };

/**
 * Where the camera sits behind a flying arrow: a little back, above and to
 * one side, looking ahead along its path so the target swims into view.
 */
export function followPose(pos: V3, vel: V3, side: number): { eye: V3; target: V3 } {
  const len = Math.hypot(vel.x, vel.y, vel.z) || 1;
  const d = { x: vel.x / len, y: vel.y / len, z: vel.z / len };
  // Side vector: horizontal, perpendicular to the flight.
  const hl = Math.hypot(d.x, d.z) || 1;
  const s = { x: -d.z / hl, z: d.x / hl };
  return {
    eye: { x: pos.x - d.x * 1.7 + s.x * 0.45 * side, y: pos.y - d.y * 1.7 + 0.32, z: pos.z - d.z * 1.7 + s.z * 0.45 * side },
    target: { x: pos.x + d.x * 5, y: pos.y + d.y * 5, z: pos.z + d.z * 5 },
  };
}

/** The hold on the impact: a slow quarter-orbit around the hit, from where the arrow came in. */
export function impactPose(hit: V3, dir: V3, t: number, side: number): { eye: V3; target: V3 } {
  const hl = Math.hypot(dir.x, dir.z) || 1;
  const base = Math.atan2(-dir.x / hl, -dir.z / hl);
  const a = base + side * (0.5 + t * 0.6);
  const r = 3.4 - t * 0.6;
  return {
    eye: { x: hit.x + Math.sin(a) * r, y: hit.y + 0.9 + t * 0.3, z: hit.z + Math.cos(a) * r },
    target: { x: hit.x, y: hit.y + 0.2, z: hit.z },
  };
}
