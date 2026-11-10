/**
 * Companion upgrades (F30). Recruited allies grow a bond with you as you
 * fight together: each level makes their arrows hit harder and come faster,
 * level 2 unlocks their own ability, and level 4 lets them pull you back up
 * when you fall. Pick one to take along and they follow you into every zone.
 */

export const BOND_THRESHOLDS = [0, 15, 45, 100, 200] as const;
export const BOND_MAX = BOND_THRESHOLDS.length;

/** Bond level 1–5 for a count of Yakshas banished together. */
export function bondLevel(xp: number): number {
  let l = 0;
  while (l < BOND_MAX && xp >= BOND_THRESHOLDS[l]) l++;
  return l;
}

/** 0..1 toward the next bond level (1 at the top). */
export function bondFraction(xp: number): number {
  const l = bondLevel(xp);
  if (l >= BOND_MAX) return 1;
  const a = BOND_THRESHOLDS[l - 1], b = BOND_THRESHOLDS[l];
  return (xp - a) / (b - a);
}

/** Arrow damage and shot-interval multipliers at a bond level. */
export function bondStats(level: number): { damage: number; interval: number } {
  const k = Math.max(0, level - 1);
  return { damage: 1 + 0.12 * k, interval: 1 - 0.08 * k };
}

export const BOND = {
  /** Level that unlocks the ally's ability, and its cooldown in seconds. */
  abilityAt: 2,
  abilityCooldown: 20,
  /** Level that lets the ally revive you, the cooldown, and how long it takes. */
  reviveAt: 4,
  reviveCooldown: 180,
  reviveTime: 2.5,
} as const;

export type AbilityKind = 'volley' | 'heal' | 'mark' | 'snare' | 'crit' | 'burst';

export interface CompanionAbility {
  name: string;
  kind: AbilityKind;
  text: string;
}

/** Each ally's ability (by ally id). */
export const ABILITIES: Record<string, CompanionAbility> = {
  edmund: { name: 'Clothyard Volley', kind: 'volley', text: 'Looses at three Yakshas at once' },
  leela: { name: 'Sea Remedy', kind: 'heal', text: 'Restores a fifth of your health' },
  ada: { name: 'Elementary', kind: 'mark', text: 'Soaks her target in Azure ink for a reaction' },
  isla: { name: 'Snare Line', kind: 'snare', text: 'Roots every Yaksha near her target' },
  tomoe: { name: 'Petal Shot', kind: 'crit', text: 'A single arrow for triple damage' },
  seoyeon: { name: 'Five Darts', kind: 'volley', text: 'Five quick darts at her target' },
  chenda: { name: 'Temple Dance', kind: 'burst', text: 'A whirl of arrows that strikes all round her target' },
  aigerim: { name: 'Golden Eagle', kind: 'burst', text: 'Her eagle stoops on the target and everything beside it' },
  karma: { name: 'Mantra of Healing', kind: 'heal', text: 'Restores a third of your health' },
  lanying: { name: 'Repeating Bolts', kind: 'volley', text: 'Five bolts in a single breath' },
  vasilisa: { name: 'Wolf Snare', kind: 'snare', text: 'Roots every Yaksha near her target' },
  jaci: { name: 'Curare Dart', kind: 'crit', text: 'One poisoned dart for triple damage' },
  ulrich: { name: 'Woodsman’s Flask', kind: 'heal', text: 'Restores a quarter of your health' },
  kaya: { name: 'Parthian Volley', kind: 'burst', text: 'Arrows rain round her target as she wheels away' },
  janosik: { name: 'Ciupaga Throw', kind: 'crit', text: 'His shepherd’s axe spins out for triple damage' },
  aurore: { name: 'Lavender Blue', kind: 'mark', text: 'Soaks her target in Azure ink for a reaction' },
  citlali: { name: 'Maguey Net', kind: 'snare', text: 'Roots every Yaksha near her target' },
  mai: { name: 'Squall of Arrows', kind: 'volley', text: 'Looses at three Yakshas at once, as off a rolling deck' },
  kiya: { name: 'Eye of the Falcon', kind: 'mark', text: 'Soaks her target in Azure ink for a reaction' },
};

/** Clean a stored bond record. */
export function parseBonds(raw: unknown, known: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (known.includes(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
  }
  return out;
}
