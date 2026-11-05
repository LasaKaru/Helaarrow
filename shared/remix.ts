/**
 * New Game+ remix (L2). A second (or later) playthrough is not the same
 * story with fatter health bars:
 *
 *  - Remixed placements: every Yaksha the land sends (siege waves, camps,
 *    warbands, ambushes) can come as a different kind, from a nearby spot,
 *    and from NG+2 on with an escort. The remix is seeded by the cycle, so a
 *    cycle plays the same way each time you retry it, and the next cycle is
 *    different again.
 *  - A fourth Warden phase, "Ink Unbound": at a quarter of its health the
 *    Warden spills its ink — both of its arena turns at once, two ink echoes
 *    of itself, and a weak point that moves every few seconds.
 *  - The Scribe's Test: an optional NG+ difficulty chosen when the cycle
 *    starts (shown on the save slot). Harder hits, more health, a tighter
 *    perfect-draw window, no health regained out of combat, and falling with
 *    no ally to revive you sends you back to the level's last checkpoint
 *    with a tenth of your shards spilled. Beating a Warden under it earns
 *    its own seal.
 * Pure rules shared by the game and tests.
 */
import { EnemyKind } from './rules';
import type { WeakPoint } from './setpiece';

/** A small, fast, seeded random (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seed for one spawn: the cycle, the place (to a 4 m grid) and how many spawned there before. */
export function spawnSeed(ngPlus: number, x: number, z: number, n: number): number {
  let h = 2166136261 ^ (ngPlus * 0x9e3779b1);
  for (const v of [Math.round(x / 4), Math.round(z / 4), n]) h = Math.imul(h ^ (v | 0), 16777619);
  return h >>> 0;
}

export interface RemixedSpawn {
  kind: EnemyKind;
  /** Offset from the planned spot (m). */
  dx: number;
  dz: number;
  /** Escorts beside it (offsets from its new spot). */
  escorts: { kind: EnemyKind; dx: number; dz: number }[];
}

/**
 * How a planned spawn comes out in a remixed cycle. Wardens are never
 * changed. Grunts may come as throwers or brutes, throwers as grunts, brutes
 * stay brutes but bring company; the share that changes grows with the
 * cycle (a third at NG+1, about half at NG+3).
 */
export function remixSpawn(kind: EnemyKind, ngPlus: number, seed: number): RemixedSpawn {
  if (ngPlus <= 0 || kind === EnemyKind.Warden) return { kind, dx: 0, dz: 0, escorts: [] };
  const r = rng(seed);
  const change = Math.min(0.55, 0.25 + 0.1 * ngPlus);
  let out = kind;
  if (r() < change) {
    if (kind === EnemyKind.Grunt) out = r() < 0.6 ? EnemyKind.Thrower : EnemyKind.Brute;
    else if (kind === EnemyKind.Thrower) out = EnemyKind.Grunt;
  }
  // From a nearby spot: up to 5 m away (the game checks the ground is fit to stand on).
  const a = r() * Math.PI * 2, d = 1.5 + r() * 3.5;
  const escorts: RemixedSpawn['escorts'] = [];
  const escortChance = ngPlus >= 2 ? Math.min(0.5, 0.15 * ngPlus) : 0;
  if (r() < escortChance || (out === EnemyKind.Brute && ngPlus >= 2)) {
    const ea = r() * Math.PI * 2;
    escorts.push({ kind: out === EnemyKind.Brute ? EnemyKind.Thrower : EnemyKind.Grunt, dx: Math.cos(ea) * 2.5, dz: Math.sin(ea) * 2.5 });
  }
  return { kind: out, dx: Math.cos(a) * d, dz: Math.sin(a) * d, escorts };
}

/** How many phases a Warden fight has: four in New Game+. */
export function bossPhaseCount(ngPlus: number): 3 | 4 {
  return ngPlus > 0 ? 4 : 3;
}

/** The phase for a share of health left: thirds normally; quarters with the fourth phase. */
export function phaseFor(hp01: number, ngPlus: number): 1 | 2 | 3 | 4 {
  if (bossPhaseCount(ngPlus) === 3) return hp01 < 0.33 ? 3 : hp01 < 0.66 ? 2 : 1;
  return hp01 < 0.25 ? 4 : hp01 < 0.5 ? 3 : hp01 < 0.75 ? 2 : 1;
}

/** Phase four's weak point moves every this many seconds. */
export const UNBOUND_SHIFT = 5;
/** Phase four's weak point at a time into the phase. */
export function unboundWeakPoint(t: number): WeakPoint {
  const order: WeakPoint[] = ['head', 'back', 'core'];
  return order[Math.floor(Math.max(0, t) / UNBOUND_SHIFT) % 3];
}
/** Ink echoes the Warden spills at phase four (each a brute, a little smaller). */
export const UNBOUND_ECHOES = 2;

/** The Scribe's Test (an NG+ difficulty). */
export const SCRIBES_TEST = {
  enemyHp: 1.35,
  enemyDamage: 1.4,
  /** The perfect-draw window is this much of its usual width. */
  perfectWindow: 0.6,
  /** No health comes back out of combat. */
  regen: false,
  /** Falling with no ally to revive: back to the last checkpoint, losing this share of shards. */
  downedLoss: 0.1,
  /** Shard and XP rewards. */
  reward: 1.5,
} as const;

/** The seal for beating a Warden under the Scribe's Test. */
export const SCRIBE_SEAL = 'Seal of the Scribe’s Test';
