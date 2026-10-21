/**
 * Ascension (G16). Once a slot's story is finished (or it is in New Game+),
 * the Ascension stele in each city lets you raise the stakes one level at a
 * time, up to ten. Each level adds one rule on top of the ones before and
 * raises every shard and XP reward by 10%. Beat a Warden at your highest
 * level to unlock the next. Pure rules shared by the game and tests.
 */

export const ASCENSION_MAX = 10;

export interface AscensionRule {
  level: number;
  name: string;
  text: string;
}

export const RULES: AscensionRule[] = [
  { level: 1, name: 'Thicker Hides', text: 'Yakshas have 20% more health' },
  { level: 2, name: 'Sharper Claws', text: 'Yakshas hit 15% harder' },
  { level: 3, name: 'Lean Harvest', text: 'Herbs, vials and meals restore 25% less' },
  { level: 4, name: 'Masked Hordes', text: 'Far more Yakshas wear Sanni masks' },
  { level: 5, name: 'Wardens Unbound', text: 'Wardens have 30% more health' },
  { level: 6, name: 'Thin Ink', text: 'Ink flows back 20% slower' },
  { level: 7, name: 'Restless Warbands', text: 'Warbands in Yaksha land come twice as often' },
  { level: 8, name: 'Swift Yakshas', text: 'Yakshas move 12% faster' },
  { level: 9, name: 'No Quarter', text: 'Every march window brings a counterattack' },
  { level: 10, name: 'The Scribe’s Test', text: 'Falling with no ally to revive you costs a tenth of your shards' },
];

export interface AscensionMods {
  enemyHp: number;
  enemyDamage: number;
  healMul: number;
  /** Added to the chance a Yaksha wears a mask. */
  maskChance: number;
  wardenHp: number;
  inkRegen: number;
  /** Multiplier on the seconds between warbands. */
  warbandEvery: number;
  enemySpeed: number;
  marchAlways: boolean;
  /** Fraction of shards lost when downed alone. */
  downedLoss: number;
  /** Multiplier on shard and XP rewards. */
  reward: number;
}

/** What a level does, all rules up to it combined. */
export function mods(level: number): AscensionMods {
  const l = Math.max(0, Math.min(ASCENSION_MAX, Math.floor(level)));
  return {
    enemyHp: l >= 1 ? 1.2 : 1,
    enemyDamage: l >= 2 ? 1.15 : 1,
    healMul: l >= 3 ? 0.75 : 1,
    maskChance: l >= 4 ? 0.3 : 0,
    wardenHp: l >= 5 ? 1.3 : 1,
    inkRegen: l >= 6 ? 0.8 : 1,
    warbandEvery: l >= 7 ? 0.5 : 1,
    enemySpeed: l >= 8 ? 1.12 : 1,
    marchAlways: l >= 9,
    downedLoss: l >= 10 ? 0.1 : 0,
    reward: 1 + 0.1 * l,
  };
}

export interface AscensionState {
  /** Level chosen for play. */
  level: number;
  /** Highest level unlocked. */
  max: number;
}

export const NO_ASCENSION: AscensionState = { level: 0, max: 0 };

/** Can this slot ascend at all? */
export function canAscend(storyDone: boolean, ngPlus: number): boolean {
  return storyDone || ngPlus > 0;
}

/** After beating a Warden at `level`: the new highest level unlocked. */
export function afterWarden(s: AscensionState): AscensionState {
  if (s.level < s.max || s.max >= ASCENSION_MAX) return s;
  return { level: s.level, max: s.max + 1 };
}

/** Choose a level, kept within what is unlocked. */
export function choose(s: AscensionState, level: number): AscensionState {
  return { level: Math.max(0, Math.min(s.max, Math.floor(level))), max: s.max };
}

/** Saved ascension per slot, cleaned of anything malformed. */
export function parseAscension(raw: unknown): Record<string, AscensionState> {
  const out: Record<string, AscensionState> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,2}$/.test(k) || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(ASCENSION_MAX, Math.floor(x))) : 0);
    const max = n(o.max);
    out[k] = { max, level: Math.min(max, n(o.level)) };
  }
  return out;
}
