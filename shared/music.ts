import type { FestivalKind } from './festivals';
/**
 * Adaptive soundtrack rules (README §21.2). Everything here is pure so the
 * director's choices can be unit tested: zone themes (scale + root), the cue
 * each game state asks for, per-cue layer mixes and drum talas, a seeded
 * phrase generator for the flute line, and short stingers for big moments.
 *
 * The audio side (src/audio/Music.ts) only schedules what these functions say.
 */
import type { CityStyle } from './terrain';

export type MusicCue = 'silence' | 'title' | 'explore' | 'night' | 'combat' | 'siege' | 'boss' | 'story' | 'festival' | 'war' | 'city' | 'stealth';
export type Stinger = 'victory' | 'defeat' | 'banner' | 'wave' | 'levelup' | 'achievement' | 'discovery' | 'phase';

export interface ZoneTheme {
  name: string;
  /** Tonic in Hz. */
  root: number;
  /** Scale as semitone offsets from the tonic (one octave). */
  scale: number[];
}

/** Zone index matches ZoneId (Meadows, Lanka, Wonders, Highlands). */
export const ZONE_THEMES: ZoneTheme[] = [
  // Bone Meadows: bare minor pentatonic, open and ghostly.
  { name: 'Meadow pentatonic', root: 146.83, scale: [0, 3, 5, 7, 10] },
  // Lanka Highlands: a Mayamalavagowla / Bhairav colour (flat 2nd and 6th).
  { name: 'Highland raga', root: 155.56, scale: [0, 1, 4, 5, 7, 8, 11] },
  // Atlas of Wonders: Dorian, brighter and travelling.
  { name: 'Wanderer dorian', root: 130.81, scale: [0, 2, 3, 5, 7, 9, 10] },
  // Northern Highlands: mixolydian over a drone, like a pipe tune.
  { name: 'Glen mixolydian', root: 116.54, scale: [0, 2, 4, 5, 7, 9, 10] },
  // Yamato Province: the yo scale of folk song and court gagaku.
  { name: 'Yo pentatonic', root: 138.59, scale: [0, 2, 5, 7, 9] },
  // Joseon Valley: pyeongjo, the calm court mode.
  { name: 'Pyeongjo', root: 123.47, scale: [0, 2, 5, 7, 9] },
  // Kingdom of Anuradhapura: a temple-chant colour, Kharaharapriya over a drone.
  { name: 'Pirith chant', root: 146.83, scale: [0, 2, 3, 5, 7, 9, 10] },
  // The Silk Road: maqam hijaz over a camel-bell drone.
  { name: 'Maqam hijaz', root: 138.59, scale: [0, 1, 4, 5, 7, 8, 10] },
  // Angkor Jungle: the bright pentatonic of a pinpeat temple ensemble (roneat, gongs and sralai).
  { name: 'Pinpeat', root: 155.56, scale: [0, 2, 4, 7, 9] },
  // The High Himalaya: long horns and singing bowls over a deep drone, a minor pentatonic.
  { name: 'Dungchen drone', root: 110.0, scale: [0, 3, 5, 7, 10] },
  // The Margin: a whole-tone scale, unresolved, like a sentence left unfinished.
  { name: 'Whole-tone margin', root: 130.81, scale: [0, 2, 4, 6, 8, 10] },
  // Bagan: the pat waing drum circle and the saung harp, a bright pentatonic over a temple-bell drone.
  { name: 'Saung gauk', root: 138.59, scale: [0, 2, 4, 7, 9] },
  // Ravana's Kingdom: the ravanahatha, the king's own bowed fiddle, over a drone — a raga-like mode with flat second and sixth.
  { name: 'Ravanahatha', root: 146.83, scale: [0, 1, 4, 5, 7, 8, 11] },
  // The Hill Country: the Kandyan geta bera and the temple's hevisi drums under a bright, rising pentatonic.
  { name: 'Hevisi', root: 155.56, scale: [0, 2, 4, 7, 9] },
  // The Southern Shore: the fishermen's baila on a rabana frame drum, bright major with a flat seventh, over the surf.
  { name: 'Rabana and surf', root: 130.81, scale: [0, 2, 4, 5, 7, 9, 10] },
  // The Middle Kingdom: a guqin over the river and a dizi flute, the five-note gong mode.
  { name: 'Guqin and dizi', root: 146.83, scale: [0, 2, 4, 7, 9] },
  // The Birch Kingdom: a gusli and a wooden flute on a minor mode, slow as a river.
  { name: 'Gusli and svirel', root: 146.83, scale: [0, 2, 3, 5, 7, 8, 10] },
  // The Green Sea: a forest of rain-sticks, shakers and a wooden flute over a bright major mode.
  { name: 'Flute and rain-stick', root: 174.61, scale: [0, 2, 4, 5, 7, 9, 11] },
  // The Rhineland: a zither and a horn over a gentle major mode, a waltz in three.
  { name: 'Zither and horn', root: 196.0, scale: [0, 2, 4, 5, 7, 9, 11] },
  // Anatolia: a ney and a bağlama over a modal scale with its raised second.
  { name: 'Ney and bağlama', root: 146.83, scale: [0, 1, 4, 5, 7, 8, 10] },
  // Poland: a highland fiddle band, a bass and a shepherd's pipe in the Lydian mode of the Tatras.
  { name: 'Highland fiddles and pipe', root: 164.81, scale: [0, 2, 4, 6, 7, 9, 10] },
  // France: a hurdy-gurdy and a shawm over a drone, as at a village dance in the Auvergne.
  { name: 'Hurdy-gurdy and shawm', root: 196.0, scale: [0, 2, 4, 5, 7, 9, 10] },
  // The Valley of Mexico: a conch, a clay whistle and the huehuetl drum.
  { name: 'Conch and huehuetl', root: 196.0, scale: [0, 3, 5, 7, 10] },
  // Ayutthaya and Hạ Long Bay: the ranat xylophone and khong wong gongs, and a đàn bầu bending over the water.
  { name: 'Ranat and đàn bầu', root: 174.61, scale: [0, 2, 4, 7, 9] },
  // The Nile: a harp, a double pipe and the sistrum, over a drum.
  { name: 'Harp and sistrum', root: 164.81, scale: [0, 1, 4, 5, 7, 8, 11] },
];

export function themeFor(zone: number): ZoneTheme {
  return ZONE_THEMES[zone] ?? ZONE_THEMES[0];
}

/** Each secret city has its own tune inside the walls (README §21.2). */
export const CITY_THEMES: Record<CityStyle, ZoneTheme> = {
  // Ravensmoor: a Tudor lute dance in dorian.
  tudor: { name: 'Tudor lute', root: 146.83, scale: [0, 2, 3, 5, 7, 9, 10] },
  // Galle Fort: a bright harbour baila in major.
  colonial: { name: 'Harbour baila', root: 174.61, scale: [0, 2, 4, 5, 7, 9, 11] },
  // Kingsbridge: a clockwork music-box waltz in harmonic minor.
  victorian: { name: 'Clockwork waltz', root: 130.81, scale: [0, 2, 3, 5, 7, 8, 11] },
  // Dunmarrow: a pipe reel in mixolydian over a drone.
  baronial: { name: 'Pipe reel', root: 116.54, scale: [0, 2, 4, 5, 7, 9, 10] },
  // Kyōhana: the in scale of koto and shakuhachi (half steps that sigh).
  edo: { name: 'Koto in-sen', root: 146.83, scale: [0, 1, 5, 7, 8] },
  // Hanyang: a pentatonic gayageum sanjo mode.
  hanok: { name: 'Gayageum sanjo', root: 130.81, scale: [0, 2, 5, 7, 9] },
  // Vijithapura: a royal hewisi drum-and-horanewa procession tune.
  // Marginalia: a music box missing half its pins.
  // Arimaddana: a hsaing waing ensemble — drum circle, gong circle and the sweet hne oboe.
  burmese: { name: 'Hsaing waing', root: 146.83, scale: [0, 2, 4, 7, 9] },
  // Alakamandawa: geta bera drums and a horanewa leading a royal procession.
  hela: { name: 'Geta bera procession', root: 130.81, scale: [0, 2, 4, 5, 7, 9] },
  // Senkadagala: a Kandyan ves dance, drums and the thammattama.
  // Mahagama: the low-country dance of the south and its yak bera drums.
  // Chang'an: a Tang court ensemble, pipa and guzheng on the pentatonic gong mode.
  tang: { name: 'Pipa and guzheng', root: 146.83, scale: [0, 2, 4, 7, 9] },
  // Novgorod: church bells and a balalaika over the market.
  terem: { name: 'Bells and balalaika', root: 164.81, scale: [0, 2, 3, 5, 7, 8, 10] },
  // Manaus: a café string band and a cavaquinho, choro on the opera house steps.
  belle: { name: 'Choro and cavaquinho', root: 196.0, scale: [0, 2, 4, 5, 7, 9, 11] },
  // Cologne: a barrel organ and a brass band in the cathedral square.
  rhenish: { name: 'Barrel organ and brass', root: 174.61, scale: [0, 2, 4, 5, 7, 9, 11] },
  // Istanbul: an oud and a kanun in a coffeehouse by the Bosphorus.
  ottoman: { name: 'Oud and kanun', root: 164.81, scale: [0, 1, 4, 5, 7, 8, 10] },
  // Kraków: a fiddle and a cimbalom playing a mazurka in the cellars under the market square.
  polish: { name: 'Fiddle and cimbalom', root: 146.83, scale: [0, 2, 3, 6, 7, 9, 10] },
  // Paris: an accordion and a guitar in a café on the Left Bank.
  parisian: { name: 'Accordion and guitar', root: 174.61, scale: [0, 2, 3, 5, 7, 8, 11] },
  // Tenochtitlan: clay flutes, rattles and the slit drum in the market at Tlatelolco.
  aztec: { name: 'Clay flutes and slit drum', root: 220.0, scale: [0, 2, 4, 7, 9] },
  // Ayutthaya: a piphat band in the temple yards — the pi oboe, the gong circle and the drums.
  siamese: { name: 'Piphat band', root: 196.0, scale: [0, 2, 3, 5, 7, 9, 10] },
  // Thebes: temple harps, flutes and clappers in the courts of Karnak.
  egyptian: { name: 'Temple harps and flutes', root: 220.0, scale: [0, 2, 3, 5, 7, 8, 10] },
  ruhuna: { name: 'Low-country yak bera', root: 138.59, scale: [0, 1, 4, 5, 7, 8, 10] },
  kandyan: { name: 'Kandyan ves dance', root: 146.83, scale: [0, 2, 3, 7, 9] },
  sketch: { name: 'Broken music box', root: 196, scale: [0, 2, 4, 6, 8, 10] },
  // Dzongkhar: a dranyen lute dance.
  dzong: { name: 'Dranyen dance', root: 130.81, scale: [0, 2, 4, 7, 9] },
  // Yasodharapura: a mahori court tune for the apsara dancers.
  khmer: { name: 'Mahori', root: 146.83, scale: [0, 2, 4, 7, 9] },
  // Marakanda: a shashmaqam court suite on dutar and doira.
  oasis: { name: 'Shashmaqam', root: 146.83, scale: [0, 2, 3, 5, 7, 8, 10] },
  sinhala: { name: 'Hewisi horanewa', root: 155.56, scale: [0, 1, 4, 5, 7, 8, 11] },
};

/** Layer levels 0..1 for a cue. `perc` layers are scaled by intensity inside the cue. */
export interface CueMix {
  bpm: number;
  drone: number;
  pad: number;
  flute: number;
  pluck: number;
  bass: number;
  slap: number;
  bell: number;
  /** Chance a melody step sounds (before the phrase rests). */
  density: number;
  /** Melody octave shift (0 = around the tonic octave above the drone). */
  register: number;
}

const Z: CueMix = { bpm: 90, drone: 0, pad: 0, flute: 0, pluck: 0, bass: 0, slap: 0, bell: 0, density: 0, register: 0 };

export const CUES: Record<MusicCue, CueMix> = {
  silence: { ...Z },
  title: { ...Z, bpm: 76, drone: 0.8, pad: 0.5, flute: 0.7, bell: 0.3, density: 0.35, register: 1 },
  // Calm (A1): slower and sparser, a warm pad under the flute, with room to breathe.
  explore: { ...Z, bpm: 74, drone: 0.6, pad: 0.4, flute: 0.5, pluck: 0.3, bell: 0.18, density: 0.22 },
  night: { ...Z, bpm: 62, drone: 0.55, pad: 0.7, flute: 0.35, bell: 0.3, density: 0.14, register: 1 },
  combat: { ...Z, bpm: 112, drone: 0.6, pluck: 0.6, flute: 0.35, bass: 0.8, slap: 0.6, bell: 0.3, density: 0.45 },
  siege: { ...Z, bpm: 120, drone: 0.7, pluck: 0.5, flute: 0.5, bass: 0.9, slap: 0.8, bell: 0.5, density: 0.5 },
  boss: { ...Z, bpm: 132, drone: 0.9, pad: 0.4, flute: 0.6, bass: 1, slap: 1, bell: 0.7, density: 0.6, register: 1 },
  story: { ...Z, bpm: 70, drone: 0.7, pad: 0.8, flute: 0.5, density: 0.22 },
  festival: { ...Z, bpm: 104, drone: 0.5, flute: 0.8, pluck: 0.3, bass: 0.9, slap: 0.9, bell: 0.9, density: 0.55, register: 1 },
  war: { ...Z, bpm: 124, drone: 0.6, pluck: 0.7, bass: 0.9, slap: 0.7, bell: 0.4, density: 0.4 },
  city: { ...Z, bpm: 96, drone: 0.35, pad: 0.2, flute: 0.55, pluck: 0.65, bell: 0.3, slap: 0.25, density: 0.38 },
  stealth: { ...Z, bpm: 70, drone: 0.55, pad: 0.4, flute: 0.1, pluck: 0.12, bass: 0.55, bell: 0.12, density: 0.07, register: -1 },
};

/** 16-step drum talas: bass (dhoom), slap (ta), bell (thalam cymbals). Geta Bera / Yak Bera inspired. */
export interface Tala { bass: number[]; slap: number[]; bell: number[] }

export const TALAS: Record<'calm' | 'march' | 'war' | 'perahera' | 'heartbeat' | 'reel' | 'waltz', Tala> = {
  // Stealth: a held-breath heartbeat, lub-dub on every half bar.
  heartbeat: { bass: [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0], slap: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bell: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // City dances: a skipping reel and a lilting three-against-four waltz.
  reel: { bass: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], slap: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1], bell: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] },
  waltz: { bass: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], slap: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], bell: [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0] },
  calm: { bass: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], slap: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], bell: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  march: { bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], slap: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1], bell: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] },
  war: { bass: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1], slap: [0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1], bell: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
  perahera: { bass: [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1], slap: [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0], bell: [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0] },
};

export function talaFor(cue: MusicCue, city: CityStyle | null = null): Tala {
  if (cue === 'stealth') return TALAS.heartbeat;
  if (cue === 'city') return city === 'victorian' ? TALAS.waltz : TALAS.reel;
  if (cue === 'boss' || cue === 'war') return TALAS.war;
  if (cue === 'festival') return TALAS.perahera;
  if (cue === 'combat' || cue === 'siege') return TALAS.march;
  return TALAS.calm;
}

/** What the game is doing, as far as the soundtrack cares. */
export interface MusicState {
  title: boolean;
  /** Intro cinematic music level (0..1), or null when no intro plays. */
  intro: number | null;
  cutscene: boolean;
  boss: boolean;
  siege: boolean;
  war: boolean;
  /** Yakshas within earshot of the player. */
  nearEnemies: number;
  aliveEnemies: number;
  festival: FestivalKind | null;
  /** 0..1 darkness. */
  night: number;
  paused: boolean;
  /** 0..1: how close an unaware sentry near you is to spotting you (the stealth layer). */
  stealth?: number;
  /** Inside a secret city's walls: its style picks the city tune. */
  city?: CityStyle | null;
}

/** Pick the cue and the in-cue intensity (0..1) for a game state. */
export function pickCue(s: MusicState): { cue: MusicCue; intensity: number } {
  if (s.intro !== null) return { cue: s.intro > 0.5 ? 'boss' : 'title', intensity: s.intro };
  if (s.title) return { cue: 'title', intensity: 0.2 };
  if (s.cutscene) return { cue: 'story', intensity: 0.3 };
  if (s.boss) return { cue: 'boss', intensity: 1 };
  if (s.war) return { cue: 'war', intensity: 0.6 + Math.min(0.4, s.nearEnemies * 0.1) };
  if (s.festival === 'perahera' || s.festival === 'yeondeung' || s.festival === 'obon') return { cue: 'festival', intensity: 0.85 };
  if (s.siege) return { cue: 'siege', intensity: 0.55 + Math.min(0.45, s.aliveEnemies * 0.05) };
  if (s.nearEnemies > 0) return { cue: 'combat', intensity: Math.min(1, 0.4 + s.nearEnemies * 0.12) };
  // Sneaking past sentries: the heartbeat comes in as they grow suspicious.
  if ((s.stealth ?? 0) > 0.12) return { cue: 'stealth', intensity: Math.min(1, s.stealth ?? 0) };
  if (s.city && s.night < 0.7) return { cue: 'city', intensity: 0.3 };
  if (s.festival === 'vesak' || s.festival === 'tanabata' || s.festival === 'chuseok' || s.night > 0.45) return { cue: 'night', intensity: 0.2 };
  return { cue: 'explore', intensity: 0.15 };
}

/** Cues that may cut in mid-bar (danger should not wait for the downbeat). */
export function urgent(from: MusicCue, to: MusicCue): boolean {
  const calm = (c: MusicCue): boolean => c === 'explore' || c === 'night' || c === 'title' || c === 'story' || c === 'silence' || c === 'city' || c === 'stealth';
  return to === 'boss' || (calm(from) && !calm(to) && to !== 'festival');
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frequency of a scale degree (degrees past the scale length climb octaves; negatives fall). */
export function noteHz(theme: ZoneTheme, degree: number, octave = 0): number {
  const n = theme.scale.length;
  const oct = Math.floor(degree / n);
  const step = theme.scale[((degree % n) + n) % n];
  return theme.root * Math.pow(2, octave + oct + step / 12);
}

/**
 * A melodic phrase over `steps` sixteenths: scale degrees (or null = rest).
 * Mostly stepwise motion with the odd leap, notes favour strong beats, and the
 * phrase resolves to the tonic (or the fifth on an "open" phrase).
 */
export function phrase(seed: number, scaleLen: number, steps = 16, density = 0.35, open = false): (number | null)[] {
  const r = rng(seed);
  const out: (number | null)[] = [];
  let deg = Math.floor(r() * 3);
  for (let i = 0; i < steps; i++) {
    const strong = i % 4 === 0 ? 1.8 : i % 2 === 0 ? 1 : 0.5;
    if (i === steps - 2) {
      out.push(open ? Math.round(scaleLen * 0.6) : scaleLen);
      continue;
    }
    if (i === steps - 1 || r() > density * strong) {
      out.push(null);
      continue;
    }
    const leap = r() < 0.15;
    const dir = r() < 0.5 ? -1 : 1;
    deg += dir * (leap ? 2 + Math.floor(r() * 2) : 1);
    // Keep the line inside about an octave and a half.
    if (deg < -2) deg = -2 + Math.floor(r() * 2);
    if (deg > scaleLen + 3) deg = scaleLen + 1;
    out.push(deg);
  }
  return out;
}

/** Four-bar song form: phrase seeds A A' B A'' so lines feel composed, not random. */
export function formSeeds(section: number, zone: number, cue: MusicCue): { seed: number; open: boolean }[] {
  const base = (zone * 7919 + cue.length * 104729 + section * 31) >>> 0;
  return [
    { seed: base, open: true },
    { seed: base, open: false },
    { seed: base + 1, open: true },
    { seed: base + 2, open: false },
  ];
}

/** Stinger notes: [scale degree, start beat, length in beats]; plus drum hits and length. */
export interface StingerDef {
  notes: [number, number, number][];
  drums: number[];
  beats: number;
  bpm: number;
  /** Bell shimmer at the end. */
  bell: boolean;
}

export const STINGERS: Record<Stinger, StingerDef> = {
  victory: { notes: [[0, 0, 0.5], [2, 0.5, 0.5], [4, 1, 0.5], [7, 1.5, 2.5], [4, 1.5, 2.5]], drums: [0, 0.5, 1, 1.5], beats: 4, bpm: 110, bell: true },
  defeat: { notes: [[4, 0, 1], [3, 1, 1], [1, 2, 1], [0, 3, 3]], drums: [0, 3], beats: 6, bpm: 70, bell: false },
  banner: { notes: [[0, 0, 0.5], [4, 0.5, 0.5], [7, 1, 2]], drums: [0, 1], beats: 3, bpm: 120, bell: true },
  wave: { notes: [[0, 0, 0.25], [0, 0.5, 0.25], [1, 1, 1.5]], drums: [0, 0.5, 1, 1.25, 1.5], beats: 2.5, bpm: 120, bell: false },
  levelup: { notes: [[0, 0, 0.25], [2, 0.25, 0.25], [4, 0.5, 0.25], [7, 0.75, 1.5]], drums: [], beats: 2.5, bpm: 130, bell: true },
  achievement: { notes: [[4, 0, 0.5], [7, 0.5, 1.5]], drums: [], beats: 2, bpm: 120, bell: true },
  discovery: { notes: [[2, 0, 1], [4, 1, 1], [6, 2, 2]], drums: [], beats: 4, bpm: 80, bell: true },
  phase: { notes: [[0, 0, 1], [1, 0, 1], [0, 1, 2]], drums: [0, 0.25, 0.5, 0.75, 1], beats: 3, bpm: 100, bell: false },
};

/** Seconds a stinger lasts (for ducking the score underneath). */
export function stingerSeconds(s: Stinger): number {
  const d = STINGERS[s];
  return (d.beats * 60) / d.bpm;
}
