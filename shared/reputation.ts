/**
 * Regional reputation (F40). Every land keeps its own opinion of you, from
 * 0 to 100: missions finished there, banners reclaimed, townsfolk rescued,
 * world events seen through and its Warden felled all raise it. Each tier
 * makes that land's merchants kinder, and Hero standing earns a gift.
 */
export interface RepTier {
  name: string;
  at: number;
  /** Merchant discount on purchases and premium on sales in this land. */
  buy: number;
  sell: number;
}

export const REP_TIERS: readonly RepTier[] = [
  { name: 'Stranger', at: 0, buy: 1, sell: 1 },
  { name: 'Friend', at: 15, buy: 0.95, sell: 1.05 },
  { name: 'Ally', at: 40, buy: 0.9, sell: 1.1 },
  { name: 'Hero', at: 70, buy: 0.85, sell: 1.15 },
  { name: 'Legend', at: 100, buy: 0.8, sell: 1.2 },
];

export const REP_MAX = 100;

/** Reputation earned for each deed. */
export const REP_GAIN = {
  mission: 8,
  banner: 4,
  saved: 1,
  event: 5,
  warden: 20,
  chapter: 6,
  /** A cup of tea for a city's regular (X7). */
  gift: 3,
  /** A field won against the land's warlord (W5). */
  battle: 10,
} as const;

export type RepDeed = keyof typeof REP_GAIN;

export function repTier(points: number): RepTier {
  let t = REP_TIERS[0];
  for (const x of REP_TIERS) if (points >= x.at) t = x;
  return t;
}

/** 0..1 toward the next tier (1 at Legend). */
export function repFraction(points: number): number {
  const i = REP_TIERS.indexOf(repTier(points));
  const next = REP_TIERS[i + 1];
  if (!next) return 1;
  return (points - REP_TIERS[i].at) / (next.at - REP_TIERS[i].at);
}

/** Lands with a standing of their own (every land; the first eleven were all there was when this was written). */
export const REP_LANDS = 25;

export function parseRep(raw: unknown): number[] {
  const out = new Array<number>(REP_LANDS).fill(0);
  if (!Array.isArray(raw)) return out;
  raw.forEach((v, i) => {
    if (i < REP_LANDS && typeof v === 'number' && Number.isFinite(v)) out[i] = Math.max(0, Math.min(REP_MAX, Math.floor(v)));
  });
  return out;
}
