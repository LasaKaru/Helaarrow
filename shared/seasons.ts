/**
 * Seasons (README §8.5). Like the weather, the season is a pure function of
 * the wall clock, so co-op players share it with no network traffic. Each zone
 * has a climate that decides what a season does there: temperate valleys get
 * cherry blossom, autumn maples and snow with frozen lakes; the tropics swap
 * between a dry season and the monsoon; the Margin has no seasons at all.
 */
import type { WeatherKind } from './weather';

export type Season = 0 | 1 | 2 | 3;
export const SPRING: Season = 0, SUMMER: Season = 1, AUTUMN: Season = 2, WINTER: Season = 3;
export const SEASONS: readonly Season[] = [0, 1, 2, 3];

/** Real seconds per season (four game days); a full year takes 80 minutes of play. */
export const SEASON_PERIOD = 1200;
/** Seconds the world takes to turn from one season's colours to the next. */
export const SEASON_FADE = 90;

export type Climate = 'temperate' | 'alpine' | 'mild' | 'tropical' | 'desert' | 'none';

/** Per zone: Meadows, Lanka, Wonders, Highlands, Yamato, Joseon, Anuradhapura, Silk Road, Angkor, Himalaya, Margin. */
export const ZONE_CLIMATE: readonly Climate[] = ['temperate', 'tropical', 'mild', 'temperate', 'temperate', 'temperate', 'tropical', 'desert', 'tropical', 'alpine', 'none'];

export function climateOf(zone: number): Climate {
  return ZONE_CLIMATE[zone] ?? 'none';
}

/** The season at wall-clock time `t` (seconds). */
export function seasonAt(t: number): Season {
  return (((Math.floor(t / SEASON_PERIOD) % 4) + 4) % 4) as Season;
}

/** The season, the one before it, and how far the turn between them has got (0..1). */
export function seasonState(t: number): { season: Season; prev: Season; blend: number; remaining: number } {
  const slot = Math.floor(t / SEASON_PERIOD);
  const into = t - slot * SEASON_PERIOD;
  const x = Math.min(1, into / SEASON_FADE);
  const season = seasonAt(t);
  return { season, prev: (((season + 3) % 4) as Season), blend: x * x * (3 - 2 * x), remaining: SEASON_PERIOD - into };
}

export interface SeasonDef {
  name: string;
  icon: string;
  /** What changes, shown on the HUD when the season turns. */
  effects: string;
}

const TEMPERATE: SeasonDef[] = [
  { name: 'Spring', icon: '🌸', effects: 'Blossom on the cherry trees · spring rain' },
  { name: 'Summer', icon: '☀', effects: 'Long green days · summer storms' },
  { name: 'Autumn', icon: '🍁', effects: 'Red maples and golden leaves · morning mist' },
  { name: 'Winter', icon: '❄', effects: 'Snow on the ground · lakes freeze hard enough to walk on' },
];
const TROPICAL: SeasonDef[] = [
  { name: 'Dry season', icon: '☀', effects: 'Clear skies and red dust · the tanks run low' },
  { name: 'Hot season', icon: '🔥', effects: 'Blazing days · the first thunderstorms build' },
  { name: 'Monsoon', icon: '☂', effects: 'The south-west monsoon · heavy rain most days' },
  { name: 'Late monsoon', icon: '🌧', effects: 'The north-east monsoon · rain and steaming mist' },
];
const DESERT: SeasonDef[] = [
  { name: 'Spring', icon: '🌼', effects: 'The desert flowers · sandstorms blow' },
  { name: 'Summer', icon: '🔥', effects: 'Blazing heat · fierce sandstorms' },
  { name: 'Autumn', icon: '🍇', effects: 'Harvest in the oasis · calmer winds' },
  { name: 'Winter', icon: '❄', effects: 'Cold clear nights · snow on the far mountains' },
];
const NONE: SeasonDef = { name: 'Timeless', icon: '✎', effects: 'The margin never changes' };

export function seasonDef(zone: number, s: Season): SeasonDef {
  const c = climateOf(zone);
  if (c === 'none') return NONE;
  if (c === 'tropical') return TROPICAL[s];
  if (c === 'desert') return DESERT[s];
  return TEMPERATE[s];
}

/** How much snow lies on the ground (0..1) in a climate and season. */
export function snowCover(c: Climate, s: Season): number {
  if (s !== WINTER) return c === 'alpine' && s !== SUMMER ? 0.25 : 0;
  return c === 'temperate' || c === 'alpine' ? 1 : c === 'mild' ? 0.3 : 0;
}

/** Whether still water freezes over. */
export function freezes(c: Climate, s: Season): boolean {
  return s === WINTER && (c === 'temperate' || c === 'alpine');
}

/** Multipliers on the zone's weather table weights. Snow only appears where it is cold. */
export function weatherShift(c: Climate, s: Season): Partial<Record<WeatherKind, number>> {
  switch (c) {
    case 'temperate':
      return [{ rain: 1.6, mist: 1.1 }, { storm: 1.8, mist: 0.6, clear: 1.2 }, { mist: 1.7, rain: 0.8 }, { rain: 0, storm: 0, snow: 1, mist: 0.8 }][s];
    case 'alpine':
      return [{ snow: 0.3, mist: 1.2 }, { rain: 1, storm: 1.4 }, { mist: 1.3, snow: 0.2 }, { storm: 0.3, snow: 1.4 }][s];
    case 'mild':
      return [{ rain: 1.4 }, { clear: 1.3, dust: 1.3 }, { mist: 1.3 }, { storm: 1.3, rain: 1.4, dust: 0.6 }][s];
    case 'tropical':
      return [{ rain: 0.3, storm: 0.3, dust: 1.8, clear: 1.4 }, { rain: 0.6, storm: 1.6, clear: 1.2 }, { rain: 2.2, storm: 1.6, clear: 0.6, dust: 0.1 }, { rain: 1.6, mist: 1.8, dust: 0.3 }][s];
    case 'desert':
      return [{ dust: 1.3 }, { dust: 1.6, clear: 0.9 }, { dust: 0.6, clear: 1.3 }, { dust: 0.7, clear: 1.4 }][s];
    default:
      return {};
  }
}

/** Snowfall's share when a table has none of its own (the multiplier is applied to this). */
export const SNOW_BASE_WEIGHT = 0.3;

// --- Trees through the year ------------------------------------------------------------------------------------

const DECIDUOUS = new Set(['maple', 'broadleaf', 'silverOak', 'sakura', 'olive']);
const EVERGREEN = new Set(['pine', 'cypress', 'bamboo']);

function lerpHex(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t), g = Math.round(ag + (bg - ag) * t), bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

/**
 * The canopy colour of a tree in a season. `base` is the colour the zone was
 * painted with, which stays its look in the season it was painted for
 * (Yamato's cherry blossom in spring, Joseon's maples in autumn).
 */
export function seasonalCanopy(species: string, base: number, c: Climate, s: Season): number {
  if (c === 'none' || c === 'tropical' || c === 'desert') {
    // The tropics just green up in the rains and dull in the dry.
    if (c === 'tropical') return s === SPRING ? lerpHex(base, 0x8a8a4a, 0.18) : s >= AUTUMN ? lerpHex(base, 0x2a8a3a, 0.15) : base;
    return base;
  }
  const r = (base >> 16) & 255, g = (base >> 8) & 255;
  const warm = r > g + 20;
  if (species === 'sakura') return [0xf2b8c8, 0x4a7a34, 0xc8582a, c === 'mild' ? 0x6a7a4a : 0xd8dcdc][s];
  if (species === 'maple') {
    if (s === AUTUMN) return warm ? base : 0xc8401e;
    if (s === WINTER) return c === 'mild' ? 0x8a5a3a : 0xd8dcdc;
    return s === SPRING ? 0x8ab84a : 0x4a7a30;
  }
  if (DECIDUOUS.has(species)) {
    if (s === SPRING) return lerpHex(base, 0x9ad060, 0.3);
    if (s === AUTUMN) return lerpHex(base, 0xd8902a, species === 'olive' ? 0.25 : 0.75);
    if (s === WINTER) return c === 'mild' || species === 'olive' ? lerpHex(base, 0x8a7a5a, 0.4) : 0xd8dcdc;
    return base;
  }
  if (EVERGREEN.has(species)) return s === WINTER && c !== 'mild' ? lerpHex(base, 0xf0f4f6, 0.35) : base;
  if (species === 'bush') {
    if (s === SPRING) return lerpHex(base, 0xe8a8c0, 0.15);
    if (s === AUTUMN) return lerpHex(base, 0xa05a2a, 0.5);
    if (s === WINTER && c !== 'mild') return lerpHex(base, 0xe8eef0, 0.55);
  }
  return base;
}

/** Falling leaves or petals drifting across the screen: colour and amount (0..1). */
export function driftFor(c: Climate, s: Season): { color: number; amount: number } {
  if (c === 'temperate' || c === 'mild') {
    if (s === SPRING) return { color: 0xf4b0c4, amount: c === 'temperate' ? 0.8 : 0.4 };
    if (s === AUTUMN) return { color: 0xd8602a, amount: c === 'temperate' ? 0.9 : 0.5 };
  }
  if (c === 'alpine' && s === AUTUMN) return { color: 0xd8a02a, amount: 0.4 };
  return { color: 0xffffff, amount: 0 };
}
