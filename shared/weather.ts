/**
 * Weather that changes the ink (README §8.4). Pure data and a deterministic
 * schedule: the weather is a function of the zone and the wall clock, so
 * every co-op client agrees on it without any network traffic.
 */
import { climateOf, seasonAt, weatherShift, SNOW_BASE_WEIGHT, type Season } from './seasons';

export type WeatherKind = 'clear' | 'rain' | 'mist' | 'storm' | 'dust' | 'snow';

/** Blend weights that drive the palette, the post shader and gameplay. */
export interface WeatherMix {
  /** Rain streaks, wet running lines, fizzled fire. */
  rain: number;
  /** Fog closing in on a white wash. */
  mist: number;
  /** Warm sand haze and drifting grit. */
  dust: number;
  /** Storm darkness (and lightning). */
  dark: number;
  /** Extra wind on grass and arrows. */
  wind: number;
  /** Snowflakes falling (winter): fire dies fast, sight shortens. */
  snow: number;
}

export interface WeatherDef {
  kind: WeatherKind;
  name: string;
  icon: string;
  /** What changes in play, shown on the HUD when the weather turns. */
  effects: string;
  mix: WeatherMix;
}

export const WEATHER: Record<WeatherKind, WeatherDef> = {
  clear: { kind: 'clear', name: 'Clear skies', icon: '☀', effects: 'Dry ink, clean lines', mix: { rain: 0, mist: 0, dust: 0, dark: 0, wind: 0, snow: 0 } },
  rain: { kind: 'rain', name: 'Monsoon rain', icon: '☂', effects: 'Lines run · Crimson fire fizzles · Dream blooms spread wider', mix: { rain: 1, mist: 0.2, dust: 0, dark: 0.25, wind: 0.3, snow: 0 } },
  mist: { kind: 'mist', name: 'Hill mist', icon: '≋', effects: 'Yakshas lose sight of you beyond 26 m · sneak and snipe', mix: { rain: 0, mist: 1, dust: 0, dark: 0, wind: 0, snow: 0 } },
  storm: { kind: 'storm', name: 'Thunderstorm', icon: 'ϟ', effects: 'Lightning strikes the field · Thunder charges your ultimate', mix: { rain: 1, mist: 0.3, dust: 0, dark: 1, wind: 1, snow: 0 } },
  dust: { kind: 'dust', name: 'Sandstorm', icon: '෴', effects: 'Wind pushes your arrows · aim upwind', mix: { rain: 0, mist: 0.5, dust: 1, dark: 0.1, wind: 1, snow: 0 } },
  snow: { kind: 'snow', name: 'Snowfall', icon: '❄', effects: 'Crimson fire dies quickly · Yakshas lose sight of you beyond 40 m', mix: { rain: 0, mist: 0.35, dust: 0, dark: 0.1, wind: 0.3, snow: 1 } },
};

export const WEATHER_KINDS = Object.keys(WEATHER) as WeatherKind[];

/** Seconds each weather lasts, and how long the cross-fade takes. */
export const WEATHER_PERIOD = 150;
export const WEATHER_FADE = 14;

/** Mist sight radius for Yakshas picking up a new target. */
export const MIST_SIGHT = 26;
/** Snowfall sight radius. */
export const SNOW_SIGHT = 40;

/** Per-zone weights: Meadows, Lanka Highlands, World Wonders, Northern Highlands, Yamato Province, Joseon Valley, Kingdom of Anuradhapura, The Silk Road, Angkor Jungle, The High Himalaya, The Margin, Bagan, Ravana’s Kingdom, The Hill Country, The Southern Shore. */
const TABLES: [WeatherKind, number][][] = [
  [['clear', 0.45], ['rain', 0.25], ['mist', 0.2], ['storm', 0.1]],
  [['clear', 0.3], ['rain', 0.3], ['mist', 0.25], ['storm', 0.15]],
  [['clear', 0.55], ['dust', 0.3], ['storm', 0.15]],
  [['clear', 0.25], ['rain', 0.3], ['mist', 0.35], ['storm', 0.1]],
  // Yamato: spring rain and morning mist on the lake, summer storms off the mountain.
  [['clear', 0.4], ['rain', 0.25], ['mist', 0.25], ['storm', 0.1]],
  // Joseon: clear autumn skies, yellow dust blowing in from the west, the odd storm.
  [['clear', 0.55], ['dust', 0.15], ['rain', 0.15], ['mist', 0.1], ['storm', 0.05]],
  // Anuradhapura: the dry zone — long clear days, red dust, and the monsoon when it breaks.
  [['clear', 0.55], ['dust', 0.2], ['rain', 0.15], ['storm', 0.1]],
  // The Silk Road: clear and blazing, with sandstorms that bury and uncover the old city.
  [['clear', 0.45], ['dust', 0.42], ['storm', 0.13]],
  // Angkor: the monsoon — heavy rain that floods the lake, steamy mist, thunderstorms.
  [['clear', 0.3], ['rain', 0.35], ['mist', 0.2], ['storm', 0.15]],
  // The Himalaya: dazzling clear days, cloud boiling up the valleys, and the odd mountain storm.
  [['clear', 0.5], ['mist', 0.35], ['storm', 0.15]],
  // The Margin: blank skies and drifting paper fog.
  [['clear', 0.55], ['mist', 0.45]],
  // Bagan: hot clear days, dusty haze off the plain, dawn mist on the river, and the odd monsoon storm.
  [['clear', 0.5], ['dust', 0.2], ['mist', 0.2], ['storm', 0.1]],
  // Ravana's Kingdom: wet-zone hills — mist off the escarpment, monsoon rain and the odd thunderstorm.
  [['clear', 0.35], ['rain', 0.3], ['mist', 0.25], ['storm', 0.1]],
  // The Hill Country: cool mornings of mist in the tea, afternoon showers, the odd monsoon storm.
  [['clear', 0.35], ['mist', 0.35], ['rain', 0.22], ['storm', 0.08]],
  // The Southern Shore: the dry zone — blazing clear days, red dust on the park tracks, and the monsoon squalls off the sea.
  [['clear', 0.55], ['dust', 0.2], ['rain', 0.15], ['storm', 0.1]],
];

function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A zone's weather table, reweighted for a season (no season = the zone's year-round table). */
export function seasonTable(zone: number, season?: Season): [WeatherKind, number][] {
  const base = TABLES[zone] ?? TABLES[0];
  if (season === undefined) return base;
  const shift = weatherShift(climateOf(zone), season);
  const out: [WeatherKind, number][] = base.map(([k, w]) => [k, w * (shift[k] ?? 1)]);
  if (shift.snow && !out.some(([k]) => k === 'snow')) out.push(['snow', SNOW_BASE_WEIGHT * shift.snow]);
  const total = out.reduce((a, [, w]) => a + w, 0) || 1;
  return out.filter(([, w]) => w > 0).map(([k, w]) => [k, w / total]);
}

/** The weather for one schedule slot of a zone. */
export function weatherSlot(zone: number, slot: number, season?: Season): WeatherKind {
  const table = seasonTable(zone, season);
  let r = hash01(slot, zone + 17);
  for (const [k, w] of table) {
    if (r < w) return k;
    r -= w;
  }
  return table[0][0];
}

export interface WeatherState {
  kind: WeatherKind;
  prev: WeatherKind;
  /** 0 = still fully `prev`, 1 = fully `kind`. */
  blend: number;
  /** Seconds until the next change. */
  remaining: number;
}

/** Weather at wall-clock time `t` (seconds) in a zone. */
export function weatherAt(zone: number, t: number, season?: Season): WeatherState {
  const slot = Math.floor(t / WEATHER_PERIOD);
  const into = t - slot * WEATHER_PERIOD;
  const x = Math.min(1, into / WEATHER_FADE);
  const sOf = (sl: number): Season => season ?? seasonAt(sl * WEATHER_PERIOD);
  return { kind: weatherSlot(zone, slot, sOf(slot)), prev: weatherSlot(zone, slot - 1, sOf(slot - 1)), blend: x * x * (3 - 2 * x), remaining: WEATHER_PERIOD - into };
}

/** Blend two weathers' mixes. */
export function mixWeather(s: Pick<WeatherState, 'kind' | 'prev' | 'blend'>, out: WeatherMix = { rain: 0, mist: 0, dust: 0, dark: 0, wind: 0, snow: 0 }): WeatherMix {
  const a = WEATHER[s.prev].mix, b = WEATHER[s.kind].mix;
  for (const k of ['rain', 'mist', 'dust', 'dark', 'wind', 'snow'] as const) out[k] = a[k] + (b[k] - a[k]) * s.blend;
  return out;
}

/** Wind heading (radians) for a slot: changes with each weather. */
export function windHeading(zone: number, t: number): number {
  return hash01(Math.floor(t / WEATHER_PERIOD), zone + 91) * Math.PI * 2;
}
