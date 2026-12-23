/**
 * The recorded score, sound effects and ambience (generated with ElevenLabs;
 * prompts in scripts/elevenlabs/catalogue.json). Files:
 *  - public/sfx/el/<name>.ogg: one-shot effects and ambience loops,
 *  - public/music/<id>.ogg: looping tracks and stingers.
 *
 * Everything here is pure (which file, which mix); src/audio plays it. When a
 * recording is missing or still loading, the synthesised sound or the
 * procedural score plays in its place, so the game is never silent.
 */
import type { MusicCue, Stinger } from './music';
import type { CityStyle } from './terrain';
import { WINTER, type Season } from './seasons';

/** One-shot effects. A name with a count has variants: name_1 … name_n. */
export const EL_SFX: Record<string, number> = {
  bow_draw: 1, bow_release: 3, perfect: 1, arrow_hit: 3, arrow_wood: 1, arrow_ricochet: 1,
  musket_shot: 1, musket_reload: 1, musket_ready: 1, war_drum: 1, cannon: 1, explosion: 1, firework: 1,
  tether: 1, bloom: 1, growl: 3, swing: 3, slam: 1, hurt: 2, enemy_death: 2, body_fall: 1,
  pickup: 1, crow_flap: 1, crow_transform: 1, trick: 1, whoosh: 1,
  market_call: 1, child_laugh: 1, gong: 1, temple_bell: 1, wind_chime: 1, jump: 1, landing: 1,
  pet_dog: 1, pet_cat: 1, pet_mongoose: 1, pet_peacock: 1, pet_calf: 1, pet_lion: 1, pet_horse: 1,
  whistle: 1, stone_land: 1, rope_cut: 1, ink_scatter: 1, eagle: 1, takedown: 1, hay_dive: 1, spotted: 1, war_horn: 1,
  hoof: 2, hen: 1, horse_whinny: 1, elephant: 1,
  title_slam: 1, telegraph: 1, ui_click: 1, ui_confirm: 1, ink_swap: 1, pause_paper: 1,
  downed: 1, reborn: 1, checkpoint: 1, thunder: 1, thunder_sigil: 1, ink_step: 1, winter_brush: 1, ink_vortex: 1, crow_swarm: 1,
  engine_loop: 1,
};

/** The files behind one effect name. */
export function sfxFiles(name: string): string[] {
  const n = EL_SFX[name] ?? 0;
  if (n <= 0) return [];
  if (n === 1) return [`${name}.ogg`];
  return Array.from({ length: n }, (_, i) => `${name}_${i + 1}.ogg`);
}

export const EL_AMB = ['amb_meadow', 'amb_jungle', 'amb_highland', 'amb_desert', 'amb_mountain', 'amb_snow', 'amb_coast', 'amb_river', 'amb_forest', 'amb_city', 'amb_bazaar', 'amb_night', 'amb_rain', 'amb_temple', 'amb_ink'] as const;
export type AmbId = (typeof EL_AMB)[number];

/** Each land's daytime bed, by zone (see LANDS in soundscape.ts). */
export const ZONE_BED: readonly AmbId[] = [
  'amb_meadow', // 0 Bone Meadows
  'amb_highland', // 1 Lanka Highlands
  'amb_meadow', // 2 Atlas of Wonders
  'amb_mountain', // 3 Northern Highlands (the moor wind)
  'amb_forest', // 4 Yamato
  'amb_forest', // 5 Joseon
  'amb_temple', // 6 Anuradhapura
  'amb_desert', // 7 The Silk Road
  'amb_jungle', // 8 Angkor
  'amb_snow', // 9 The High Himalaya
  'amb_ink', // 10 The Margin
  'amb_temple', // 11 Bagan
  'amb_jungle', // 12 Ravana's Kingdom
  'amb_highland', // 13 The Hill Country
  'amb_coast', // 14 The Southern Shore
  'amb_river', // 15 The Middle Kingdom
  'amb_forest', // 16 The Birch Kingdom
  'amb_jungle', // 17 The Green Sea
  'amb_river', // 18 The Rhineland
  'amb_meadow', // 19 Anatolia
  'amb_forest', // 20 Poland
  'amb_meadow', // 21 France
  'amb_river', // 22 The Valley of Mexico
  'amb_coast', // 23 Ayutthaya and Hạ Long Bay
  'amb_desert', // 24 The Nile
];

/** Lands whose bed stays the same after dark (nothing sings there at night). */
const NIGHTLESS = new Set<AmbId>(['amb_ink', 'amb_snow', 'amb_mountain']);

/** City styles that sound like a bazaar rather than a cobbled square. */
const BAZAAR = new Set<CityStyle>(['sinhala', 'hela', 'kandyan', 'ruhuna', 'burmese', 'siamese', 'khmer', 'oasis', 'egyptian', 'ottoman', 'aztec']);

export interface AmbMixState {
  zone: number;
  night: number;
  rain: number;
  city: number;
  water: number;
  season: Season | null;
  cave: boolean;
  underwater: boolean;
}

/** How loud each recorded bed should be (0..1); beds not listed are silent. */
export function ambienceMix(s: AmbMixState, cityStyle: CityStyle | null = null): Partial<Record<AmbId, number>> {
  const out: Partial<Record<AmbId, number>> = {};
  if (s.underwater) return out;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const add = (id: AmbId, w: number) => {
    if (w > 0.001) out[id] = clamp((out[id] ?? 0) + w);
  };
  let bed = ZONE_BED[s.zone] ?? 'amb_meadow';
  if (s.season === WINTER && bed !== 'amb_ink' && bed !== 'amb_desert' && bed !== 'amb_jungle' && bed !== 'amb_coast') bed = 'amb_snow';
  const night = clamp(s.night), city = clamp(s.city), open = 1 - city * 0.75;
  if (NIGHTLESS.has(bed)) add(bed, open);
  else {
    add(bed, (1 - night) * open);
    add('amb_night', night * open * (bed === 'amb_desert' ? 0.55 : 1));
  }
  // Open water nearby: the river or the sea, where the land's own bed has neither.
  const w = clamp(s.water);
  if (bed !== 'amb_river' && bed !== 'amb_coast') add(bed === 'amb_jungle' || ZONE_BED[s.zone] === 'amb_coast' ? 'amb_coast' : 'amb_river', w * 0.55 * open);
  if (city > 0) add(cityStyle && BAZAAR.has(cityStyle) ? 'amb_bazaar' : 'amb_city', city);
  add('amb_rain', clamp(s.rain));
  if (s.cave) for (const k of Object.keys(out) as AmbId[]) out[k] = (out[k] ?? 0) * 0.25;
  return out;
}

/** The recorded track for a cue, or null (silence, or a cue with no recording: the procedural score plays). */
export function trackFor(cue: MusicCue, zone: number, city: CityStyle | null): string | null {
  switch (cue) {
    case 'silence': return null;
    case 'title': return 'cue_title';
    case 'night': return 'cue_night';
    case 'combat': return 'cue_combat';
    case 'siege':
    case 'war': return 'cue_siege';
    case 'boss': return 'cue_boss';
    case 'story': return 'cue_story';
    case 'festival': return 'cue_festival';
    case 'stealth': return 'cue_stealth';
    case 'city': return city ? `city_${city}` : zoneTrack(zone);
    case 'explore': return zoneTrack(zone);
  }
}

/** The ending's theme (END). */
export const ENDING_THEME = 'cue_ending';

export function zoneTrack(zone: number): string {
  const z = Math.max(0, Math.min(24, Math.floor(zone) || 0));
  return `zone_${String(z).padStart(2, '0')}`;
}

export function stingerTrack(kind: Stinger): string {
  return `st_${kind}`;
}

/** Every music file the game can ask for (for tests and the README). */
export function allTracks(cities: readonly CityStyle[]): string[] {
  const cues: MusicCue[] = ['title', 'night', 'combat', 'siege', 'boss', 'story', 'festival', 'stealth'];
  const stingers: Stinger[] = ['victory', 'defeat', 'banner', 'wave', 'levelup', 'achievement', 'discovery', 'phase'];
  const set = new Set<string>();
  for (const c of cues) set.add(trackFor(c, 0, null)!);
  for (let z = 0; z < 25; z++) set.add(zoneTrack(z));
  for (const c of cities) set.add(`city_${c}`);
  for (const s of stingers) set.add(stingerTrack(s));
  // The ending's theme (END), played once over the epilogue and the credits.
  set.add(ENDING_THEME);
  return [...set];
}
