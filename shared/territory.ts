/**
 * Yaksha territory control (G14). Each land is split into four territories,
 * one around each Yaksha camp (everything closer to that camp than to any
 * other, outside the city). A territory is Yaksha land while its camp holds
 * and free land once you clear it. Yaksha land has roving warbands and dear
 * markets; free land is safe and its traders kinder. The Yakshas do not sit
 * still: every few days they march on one freed camp, and if no one stands
 * against them before the next march the camp is theirs again. Pure rules shared
 * by the game and tests.
 */
import { CITIES, type ZoneId } from './terrain';
import { campsFor, type CampDef } from './outposts';

export const TERRITORY = {
  /** No territory this close to the city (its walls keep the peace). */
  citySafe: 110,
  /** Seconds between warbands while you stay in Yaksha land. */
  patrolEvery: 90,
  /** A warband: [grunts, throwers], scaled by how much land they hold. */
  patrol: [2, 1] as [number, number],
  /** Warbands rise this far from you, out of sight. */
  patrolRing: [45, 65] as [number, number],
  /** Counterattack war party: two waves of [grunts, throwers, brutes, masked]. */
  warParty: [[6, 2, 1, 1], [5, 2, 2, 2]] as [number, number, number, number][],
  /** You defend a camp by arriving within this many metres. */
  defendRadius: 70,
  /** A march takes this many in-game days: one counterattack per window, and the whole window to answer it. */
  marchDays: 4,
  /** Shards for holding a camp. */
  holdReward: 160,
  /** Prices in Yaksha land and in free land. */
  priceHeld: 1.12,
  priceFree: 0.95,
} as const;

/** The camp whose territory (x, z) lies in, or null inside the city's peace. */
export function territoryOf(zone: ZoneId, x: number, z: number): CampDef | null {
  const c = CITIES[zone];
  if (Math.hypot(x - c.x, z - c.z) < TERRITORY.citySafe) return null;
  let best: CampDef | null = null;
  let bd = Infinity;
  for (const camp of campsFor(zone)) {
    const d = Math.hypot(x - camp.x, z - camp.z);
    if (d < bd) {
      bd = d;
      best = camp;
    }
  }
  return best;
}

function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 15;
  }
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Which march window an in-game day falls in. */
export function marchOf(day: number): number {
  return Math.floor(day / TERRITORY.marchDays);
}

/**
 * Which freed camp the Yakshas march on in march window `day` (see marchOf), if any. They strike more
 * often while they still hold land nearby, and prefer camps that border
 * their own. The same for every player in the same window. `always`
 * (Ascension 9) makes every window strike.
 */
export function threatFor(zone: ZoneId, day: number, cleared: readonly string[], always = false): CampDef | null {
  const camps = campsFor(zone);
  const free = camps.filter((c) => cleared.includes(c.id));
  if (free.length === 0) return null;
  const held = camps.filter((c) => !cleared.includes(c.id));
  const chance = held.length ? Math.min(0.8, 0.35 + 0.15 * held.length) : 0.25;
  if (!always && hash(zone, day, 1) >= chance) return null;
  // Weight free camps by how close the nearest held camp is.
  const weights = free.map((c) => {
    if (!held.length) return 1;
    const d = Math.min(...held.map((h) => Math.hypot(h.x - c.x, h.z - c.z)));
    return 1 + 600 / Math.max(100, d);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = hash(zone, day, 2) * total;
  for (let i = 0; i < free.length; i++) {
    if (r < weights[i]) return free[i];
    r -= weights[i];
  }
  return free[free.length - 1];
}

/** How big a warband is, given how many camps the Yakshas still hold here. */
export function patrolSize(heldCamps: number): [number, number] {
  const extra = Math.max(0, heldCamps - 1);
  return [TERRITORY.patrol[0] + extra, TERRITORY.patrol[1] + Math.floor(extra / 2)];
}

/** Market price multiplier where you stand: Yaksha land, free land, or the city (null). */
export function priceMul(t: { held: boolean } | null): number {
  if (!t) return 1;
  return t.held ? TERRITORY.priceHeld : TERRITORY.priceFree;
}

/** Share of a land's territory the Yakshas hold (0..1). */
export function heldShare(zone: ZoneId, cleared: readonly string[]): number {
  const camps = campsFor(zone);
  if (!camps.length) return 0;
  return camps.filter((c) => !cleared.includes(c.id)).length / camps.length;
}
