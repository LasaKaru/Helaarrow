/**
 * The Ink Tower (F24): a weekly roguelike climb below the Unwritten Tower in
 * the Margin. Every floor is a wave the Scribe draws; every other floor adds
 * a curse, every cleared floor offers a boon, and every fifth floor ends in
 * a Warden. The curses, the boons offered and the Wardens are all seeded by
 * the week, so everyone climbs the same tower until Sunday.
 */
import { CURSES, rollBoons, scoreMultiplier, type BoonDef } from './modifiers';
import { GAUNTLET_ORDER } from './gauntlet';
import type { ZoneId } from './terrain';

export const TOWER = {
  /** Centre of the arena on the paper plain below the Unwritten Tower, and its radius. */
  at: [300, 260] as const,
  radius: 34,
  /** Seconds of rest between floors, and the share of health a floor restores. */
  rest: 6,
  heal: 0.25,
  /** A floor that drags on longer than this stops paying a speed bonus. */
  par: 90,
} as const;

/** Curses the tower can lay (the player-side and weather ones work here too). */
const TOWER_CURSES = CURSES.map((c) => c.id);

export interface TowerFloor {
  floor: number;
  grunts: number;
  brutes: number;
  throwers: number;
  /** A Warden with this zone's moves closes the floor (every fifth). */
  warden: ZoneId | null;
  /** The curse this floor adds before it starts, if any. */
  curse: string | null;
}

function rng(seed: number): () => number {
  let h = (seed * 2654435761 + 0x9e3779b9) >>> 0 || 1;
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
}

/** This week's curse order: every curse once, shuffled by the week. */
export function towerCurses(week: number): string[] {
  const r = rng(week * 31 + 7);
  const pool = [...TOWER_CURSES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

/** Floor `n` (1-based) of week `week`'s tower. Endless: floors keep growing. */
export function towerFloor(week: number, n: number): TowerFloor {
  const order = towerCurses(week);
  // Floors 2, 4, 6… each add the next curse in this week's order until all have fallen.
  const curse = n % 2 === 0 ? order[n / 2 - 1] ?? null : null;
  const warden = n % 5 === 0 ? GAUNTLET_ORDER[Math.floor(rng(week * 97 + n)() * GAUNTLET_ORDER.length)] : null;
  return {
    floor: n,
    grunts: 3 + Math.floor(n * 1.4),
    brutes: Math.floor(n / 3),
    throwers: n >= 2 ? 1 + Math.floor(n / 4) : 0,
    warden,
    curse,
  };
}

/** Curses in play on floor `n` of week `week`. */
export function towerCursesAt(week: number, n: number): string[] {
  return towerCurses(week).slice(0, Math.min(TOWER_CURSES.length, Math.floor(n / 2)));
}

/** The three boons offered after clearing floor `n`: the same for every climber this week. */
export function towerBoons(week: number, n: number, taken: readonly string[]): BoonDef[] {
  return rollBoons(taken, week * 1000 + n);
}

/** Points for clearing a floor: grows with height and curses, plus a bonus for speed. */
export function floorScore(n: number, curses: readonly string[], seconds: number): number {
  return Math.round(100 * n * scoreMultiplier(curses) + Math.max(0, TOWER.par - seconds) * 2);
}
