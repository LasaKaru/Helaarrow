/**
 * Notoriety (README §8.6): each secret city remembers how much trouble you
 * caused. Sentries there notice a notorious archer faster. Tear down wanted
 * posters or pay the herald to lower it; a disguise or a hired crowd helps
 * you slip past while it lasts.
 */

export const NOTORIETY = {
  /** Gains. */
  spotted: 14,
  bell: 20,
  kill: 6,
  /** Reductions. */
  poster: 18,
  herald: 60,
  heraldCost: 40,
  /** A period cloak and hood from the tailor. */
  disguiseCost: 25,
  disguiseTime: 120,
  /** Townsfolk who walk with you so you can blend in anywhere. */
  hireCost: 20,
  hireTime: 90,
  hireCount: 3,
} as const;

export type WantedLevel = 0 | 1 | 2;

export function clampNotoriety(n: number): number {
  return Math.max(0, Math.min(100, n));
}

/** 0 anonymous, 1 noticed (posters up), 2 wanted. */
export function wantedLevel(n: number): WantedLevel {
  return n >= 67 ? 2 : n >= 34 ? 1 : 0;
}

/** Visibility multiplier fed to sentries: notorious archers are spotted faster; a disguise hides you well. */
export function notorietyVis(level: WantedLevel, disguised: boolean): number {
  if (disguised) return 0.55;
  return 1 + 0.35 * level;
}

/** Saved per-city notoriety, dropping junk. */
export function parseNotoriety(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && /^[a-z]{1,20}$/.test(k)) out[k] = clampNotoriety(v);
    }
  }
  return out;
}
