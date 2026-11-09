import type { FactionId } from './factions';

/**
 * Human behaviour (Phase 10, X3): people are not Yakshas. Each fighter has
 * morale that falls when friends drop around it, when its captain dies and
 * when it is badly hurt, and climbs back while a captain stands near. When it
 * breaks the fighter either throws down its weapon and kneels, or runs. A
 * kneeling fighter can be questioned: it hands over its purse, gives up the
 * next camp and — if it was an outlaw — its cloak, which lets you walk among
 * its kind for a while. Sentries carry torches after dark, which makes them
 * see further and be seen from further. Pure numbers so they can be tested.
 */

export const MORALE = {
  /** A friend of the same faction falling this close… */
  allyRadius: 18, allyDown: 0.12,
  /** …its captain falling this close… */
  captainRadius: 30, captainDown: 0.35,
  /** …and dropping below this share of health, once. */
  hurtAt: 0.35, hurt: 0.25,
  /** Climbs back this much a second while a captain is near. */
  rally: 0.04,
  /** Below this it breaks. */
  breakAt: 0.25,
  /** A broken fighter runs this far, then is gone. */
  fleeDist: 70,
  /** Seconds before a kneeling fighter gets up and runs if nobody questions it. */
  yieldTime: 40,
} as const;

/** How steady each faction starts: outlaws are brittle, the cult and the guild are not. */
export const MORALE_BASE: Record<FactionId, number> = {
  bandits: 0.55, poachers: 0.65, redquill: 0.85, mercs: 0.8, guild: 0.9,
};

/** When it breaks, the chance it kneels rather than runs. Fanatics rarely give in. */
export const YIELD_CHANCE: Record<FactionId, number> = {
  bandits: 0.6, poachers: 0.5, redquill: 0.15, mercs: 0.35, guild: 0.3,
};

export type MoraleEvent = 'ally-down' | 'captain-down' | 'hurt';

/** Morale after something happens (never below 0, never above 1). */
export function moraleAfter(m: number, ev: MoraleEvent): number {
  const loss = ev === 'ally-down' ? MORALE.allyDown : ev === 'captain-down' ? MORALE.captainDown : MORALE.hurt;
  return Math.max(0, Math.min(1, m - loss));
}

/** Morale climbing back while a captain is near. */
export function moraleRally(m: number, dt: number, base: number): number {
  return Math.min(base, m + MORALE.rally * dt);
}

/** Broken: captains and hounds never break. */
export function broken(m: number, role: string): boolean {
  return role !== 'captain' && role !== 'hound' && m < MORALE.breakAt;
}

/** Kneel (true) or run (false), from a roll in [0, 1). */
export function yields(f: FactionId, roll: number): boolean {
  return roll < YIELD_CHANCE[f];
}

/** Questioning a kneeling fighter (X3). */
export const QUESTION = {
  /** How close you must be, and the purse it hands over. */
  reach: 2.6, purse: [15, 45] as const,
  /** Outlaws give up their cloak: you pass among their kind for this long… */
  cloak: 120,
  /** …unless you come within this many metres of one, or attack. */
  near: 4,
  /** How much slower a disguised player is noticed by its own kind further off. */
  blend: 0.1,
} as const;

/** Whose cloaks pass among whom: highwaymen and poachers wear rough cloaks anyone can borrow. */
export function givesCloak(f: FactionId): boolean {
  return f === 'bandits' || f === 'poachers';
}

/** What a questioned fighter hands over: its purse (seeded), the next camp, and maybe its cloak. */
export function questionOutcome(f: FactionId, seed: number): { shards: number; reveal: boolean; cloak: boolean } {
  const r = Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;
  const [lo, hi] = QUESTION.purse;
  return { shards: Math.round(lo + (hi - lo) * r), reveal: true, cloak: givesCloak(f) };
}

/** Torches after dark (X3): sentries light them at this much night; they see further and stand out. */
export const TORCH = { night: 0.45, sight: 1.35 } as const;

/** Whether a sentry carries a lit torch. */
export function torchLit(night: number, role: string): boolean {
  return night >= TORCH.night && role !== 'hound' && role !== 'rider';
}
