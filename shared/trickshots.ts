/**
 * Trick shots and the archer's skill ceiling (D3). Arrows already drop
 * and drift with the wind; on top of that a good archer can glance a
 * full-draw shot off stone into a Yaksha (ricochet), nail one to the wall
 * behind it (pin), split a perfect release in mid-air into three (split),
 * drop one from far away (long shot), put a headshot through a gale (wind
 * shot), skewer two with one piercing arrow, and chain headshots for a
 * growing Focus bonus. Each trick has three mastery tiers with rewards.
 * Pure rules; src/combat/Arrows.ts and the game apply them.
 */
import type { LifeStat } from './achievements';

export type Trick = 'ricochet' | 'pin' | 'split' | 'longshot' | 'windshot' | 'skewer' | 'streak';

export interface TrickDef {
  id: Trick & LifeStat;
  name: string;
  icon: string;
  /** How to pull it off. */
  how: string;
  /** Counts for bronze, silver and gold. */
  tiers: [number, number, number];
  /** Shards paid at each tier. */
  reward: [number, number, number];
  /** The title for gold. */
  title: string;
  /** Damage multiplier on the shot that does it (1: no bonus). */
  bonus: number;
}

export const TRICKS: readonly TrickDef[] = [
  { id: 'ricochet', name: 'Ricochet', icon: '↯', how: 'Glance a full-draw arrow off stone or wood into a Yaksha', tiers: [5, 25, 100], reward: [150, 500, 1500], title: 'Banker of Angles', bonus: 1.5 },
  { id: 'pin', name: 'Pinned', icon: '📌', how: 'Banish a Yakka or thrower with a strong shot while a wall stands right behind it', tiers: [5, 25, 100], reward: [150, 500, 1500], title: 'Nailer of Shadows', bonus: 1 },
  { id: 'split', name: 'Split Shot', icon: '⋔', how: 'Loose a perfect, full-draw arrow in mid-air — it splits in three — and hit with the split', tiers: [10, 50, 200], reward: [150, 500, 1500], title: 'Three-Feather', bonus: 1 },
  { id: 'longshot', name: 'Long Shot', icon: '⌖', how: 'Hit a Yaksha 45 metres away or more', tiers: [10, 50, 200], reward: [150, 500, 1500], title: 'Far-Sight', bonus: 1.2 },
  { id: 'windshot', name: 'Wind Reader', icon: '🌬', how: 'Land a headshot 25 metres or more through a strong wind', tiers: [5, 25, 100], reward: [200, 600, 1800], title: 'Reader of Winds', bonus: 1.25 },
  { id: 'skewer', name: 'Skewer', icon: '⇶', how: 'Banish two Yakshas with one piercing arrow', tiers: [3, 15, 50], reward: [200, 600, 1800], title: 'One Arrow, Two Ogres', bonus: 1 },
  { id: 'streak', name: 'Focus', icon: '◉', how: 'Land headshots in a row without missing — each one adds to your Focus', tiers: [5, 10, 20], reward: [150, 500, 1500], title: 'Unblinking', bonus: 1 },
];

export function trickById(id: Trick): TrickDef {
  return TRICKS.find((t) => t.id === id)!;
}

/** Tier reached (0–3) at a count. */
export function trickTier(def: TrickDef, n: number): number {
  return def.tiers.filter((t) => n >= t).length;
}

/** The tier newly reached going from `before` to `after` (null if none). */
export function tierCrossed(def: TrickDef, before: number, after: number): number | null {
  const a = trickTier(def, before), b = trickTier(def, after);
  return b > a ? b : null;
}

export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold'] as const;

/** Metres for a long shot, and a strong wind (m/s²) and distance for a wind shot. */
export const LONG_SHOT = 45;
export const WIND_SHOT = { wind: 3.5, dist: 25 };

/** Focus: each headshot in a row adds 5% damage, up to 30%. A miss resets it. */
export function focusMul(streak: number): number {
  return 1 + Math.min(6, Math.max(0, streak)) * 0.05;
}

/** Ricochet: how shallow (|cos| of the angle to the surface normal), how strong a draw, and the speed kept. */
export const RICOCHET = { maxCos: 0.5, minDraw: 0.75, keep: 0.72, maxBounces: 1 };

/** Whether an arrow glances off a surface instead of sticking. */
export function ricochets(cosToNormal: number, draw: number, bounces: number): boolean {
  return bounces < RICOCHET.maxBounces && draw >= RICOCHET.minDraw && Math.abs(cosToNormal) < RICOCHET.maxCos;
}

type V3 = { x: number; y: number; z: number };

/** Mirror a direction off a surface with unit normal n. */
export function reflect(d: V3, n: V3): V3 {
  const k = 2 * (d.x * n.x + d.y * n.y + d.z * n.z);
  return { x: d.x - k * n.x, y: d.y - k * n.y, z: d.z - k * n.z };
}

/** A wall this close behind a banished Yaksha pins it. */
export const PIN_REACH = 3.5;
/** The minimum draw for a pinning or splitting shot. */
export const STRONG_DRAW = 0.95;
/** Half-angle (radians) between the three arrows of a split shot. */
export const SPLIT_FAN = 0.06;
