/**
 * The cosmetic seasonal pass (F43). Free, and cosmetic only: every real-world
 * season (eight weeks) has a theme and thirty tiers. Playing earns season XP
 * (hero XP and finished challenges); each tier unlocks a named cape dye, a
 * bow tint or a title, yours to keep and wear for good.
 */
const DAY_MS = 86_400_000;

export const PASS_DAYS = 56;
export const PASS_TIERS = 30;
/** Season XP per tier. */
export const PASS_XP = 1200;
/** Season XP for a finished challenge (daily / weekly). */
export const PASS_CHALLENGE = { daily: 300, weekly: 900 } as const;

export type CosmeticKind = 'cape' | 'bow' | 'title';

export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  name: string;
  /** A colour (cape and bow) or the title text. */
  value: string;
}

export interface PassTheme {
  name: string;
  /** Eight colours the season's dyes and tints come from. */
  palette: [string, string][];
  titles: string[];
}

export const PASS_THEMES: readonly PassTheme[] = [
  {
    name: 'Season of the Monsoon',
    palette: [['Monsoon Teal', '#1e7a7a'], ['Storm Slate', '#3a4a5a'], ['Paddy Green', '#4a8a2a'], ['Rain Silver', '#a8b0b8'], ['Lotus Pink', '#e07aa0'], ['Peacock Blue', '#1e4aa8'], ['Clay Red', '#a8402a'], ['Thunder Gold', '#d8a020']],
    titles: ['Rain-Walker', 'Who Dances in Puddles', 'Monsoon Archer', 'Keeper of the Tanks', 'The Wet Arrow', 'Stormcaller'],
  },
  {
    name: 'Season of Lanterns',
    palette: [['Lantern Red', '#c8201e'], ['Paper Gold', '#e8b040'], ['Candle Amber', '#e8802a'], ['Night Indigo', '#2a2a6a'], ['Moon White', '#f0ecdc'], ['Festival Pink', '#e05a8a'], ['Ember Orange', '#d8501e'], ['Smoke Grey', '#6a6a6a']],
    titles: ['Lamplighter', 'Who Walks by Lantern-light', 'Festival Archer', 'Keeper of the Flame', 'The Bright Arrow', 'Night-Bloom'],
  },
  {
    name: 'Season of Snow',
    palette: [['Snow White', '#f4f6f8'], ['Glacier Blue', '#8ab8d8'], ['Pine Green', '#2a5a3a'], ['Frost Lilac', '#a898c8'], ['Yak Brown', '#6a4a2a'], ['Prayer Saffron', '#e8902a'], ['Ice Grey', '#b8c0c8'], ['Midwinter Red', '#a8102a']],
    titles: ['Snow-Treader', 'Who Hears the Avalanche', 'Winter Archer', 'Keeper of the Passes', 'The Cold Arrow', 'Frostbrand'],
  },
  {
    name: 'Season of Blossom',
    palette: [['Blossom Pink', '#f0a8c0'], ['Spring Leaf', '#7ab84a'], ['Plum Purple', '#7a2a6a'], ['Petal White', '#f8f0f0'], ['Wisteria', '#9a8ad8'], ['Peach', '#f0b88a'], ['Bamboo', '#a8b84a'], ['Koi Orange', '#e8702a']],
    titles: ['Petal-Catcher', 'Who Splits Falling Petals', 'Spring Archer', 'Keeper of the Orchards', 'The Soft Arrow', 'Blossomblade'],
  },
];

/** Which pass season a moment falls in (counted from the epoch). */
export function passSeason(t: number): number {
  return Math.floor(t / (DAY_MS * PASS_DAYS));
}

export function passTheme(season: number): PassTheme {
  return PASS_THEMES[((season % PASS_THEMES.length) + PASS_THEMES.length) % PASS_THEMES.length];
}

/** Milliseconds until the season changes. */
export function passEndsIn(t: number): number {
  return (passSeason(t) + 1) * DAY_MS * PASS_DAYS - t;
}

/** The cosmetic a tier (1–30) of a season unlocks. */
export function tierReward(season: number, tier: number): Cosmetic {
  const th = passTheme(season);
  const k = tier - 1;
  // Every fifth tier is a title; between them, dyes and tints alternate.
  if (tier % 5 === 0) {
    const name = th.titles[(tier / 5 - 1) % th.titles.length];
    return { id: `s${season}-t${tier}`, kind: 'title', name, value: name };
  }
  const [name, value] = th.palette[k % th.palette.length];
  const bow = k % 2 === 1;
  return { id: `s${season}-t${tier}`, kind: bow ? 'bow' : 'cape', name: `${name} ${bow ? 'bow tint' : 'cape'}`, value };
}

/** Tier reached for an amount of season XP. */
export function tierFor(xp: number): number {
  return Math.min(PASS_TIERS, Math.floor(Math.max(0, xp) / PASS_XP));
}
