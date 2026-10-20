/**
 * Militia (G8). Once a land counts you as a Friend, its townsfolk turn out
 * when you raise a banner at a corrupted site: spear-carriers who hold a
 * ring round the banner and charge Yakshas that come close, and archers
 * who shoot from behind them. The better your standing, the more come. They
 * are not soldiers — a wounded volunteer falls back and limps home — and
 * when the site is won they cheer and go home.
 */
import { REP_TIERS } from './reputation';

export const MILITIA = {
  /** Volunteers by reputation tier name (Stranger brings none). */
  byTier: { Stranger: 0, Friend: 3, Ally: 5, Hero: 7, Legend: 9 } as Record<string, number>,
  /** Every third volunteer carries a bow. */
  archerEvery: 3,
  /** They hold a ring this far from the banner (m). */
  hold: [6, 9.5] as [number, number],
  /** Spear-carriers charge Yakshas within `engage` of the banner; archers shoot within `range` of themselves. */
  engage: 18,
  range: 30,
  /** Spear thrust: reach (m), damage at level 1 (+`perLevel` a level), seconds between thrusts. */
  spear: { reach: 2.1, dmg: 20, every: 1.3 },
  bow: { dmg: 16, every: 2.3 },
  perLevel: 2,
  /** Health, damage a Yaksha in reach deals each second, and how long the wounded rest before limping home. */
  hp: 80,
  hurt: 16,
  reach: 1.9,
  /** They come in from the town this far away at a run. */
  run: 4.6,
  walk: 1.5,
} as const;

/** Volunteers a land sends for this many reputation points. */
export function militiaCount(points: number): number {
  let name = REP_TIERS[0].name;
  for (const t of REP_TIERS) if (points >= t.at) name = t.name;
  return MILITIA.byTier[name] ?? 0;
}

/** Places round the banner, evenly spaced and staggered in depth, facing out. */
export function holdSpots(cx: number, cz: number, n: number, facing = 0): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = facing + (i / Math.max(1, n)) * Math.PI * 2;
    const r = i % 2 ? MILITIA.hold[1] : MILITIA.hold[0];
    out.push({ x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, yaw: a });
  }
  return out;
}

/** A volunteer's damage at a hero level. */
export function militiaDamage(kind: 'spear' | 'bow', level: number): number {
  return (kind === 'spear' ? MILITIA.spear.dmg : MILITIA.bow.dmg) + Math.max(0, level - 1) * MILITIA.perLevel;
}
