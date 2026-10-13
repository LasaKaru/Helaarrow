/**
 * Adaptive soundtrack rules (README §21.2). Everything here is pure so the
 * director's choices can be unit tested: zone themes (scale + root), the cue
 * each game state asks for, per-cue layer mixes and drum talas, a seeded
 * phrase generator for the flute line, and short stingers for big moments.
 *
 * The audio side (src/audio/Music.ts) only schedules what these functions say.
 */

export type MusicCue = 'silence' | 'title' | 'explore' | 'night' | 'combat' | 'siege' | 'boss' | 'story' | 'festival' | 'war';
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
];

export function themeFor(zone: number): ZoneTheme {
  return ZONE_THEMES[zone] ?? ZONE_THEMES[0];
}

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
  explore: { ...Z, bpm: 84, drone: 0.7, pad: 0.15, flute: 0.55, pluck: 0.45, bell: 0.15, density: 0.3 },
  night: { ...Z, bpm: 66, drone: 0.6, pad: 0.7, flute: 0.4, bell: 0.35, density: 0.18, register: 1 },
  combat: { ...Z, bpm: 112, drone: 0.6, pluck: 0.6, flute: 0.35, bass: 0.8, slap: 0.6, bell: 0.3, density: 0.45 },
  siege: { ...Z, bpm: 120, drone: 0.7, pluck: 0.5, flute: 0.5, bass: 0.9, slap: 0.8, bell: 0.5, density: 0.5 },
  boss: { ...Z, bpm: 132, drone: 0.9, pad: 0.4, flute: 0.6, bass: 1, slap: 1, bell: 0.7, density: 0.6, register: 1 },
  story: { ...Z, bpm: 70, drone: 0.7, pad: 0.8, flute: 0.5, density: 0.22 },
  festival: { ...Z, bpm: 104, drone: 0.5, flute: 0.8, pluck: 0.3, bass: 0.9, slap: 0.9, bell: 0.9, density: 0.55, register: 1 },
  war: { ...Z, bpm: 124, drone: 0.6, pluck: 0.7, bass: 0.9, slap: 0.7, bell: 0.4, density: 0.4 },
};

/** 16-step drum talas: bass (dhoom), slap (ta), bell (thalam cymbals). Geta Bera / Yak Bera inspired. */
export interface Tala { bass: number[]; slap: number[]; bell: number[] }

export const TALAS: Record<'calm' | 'march' | 'war' | 'perahera', Tala> = {
  calm: { bass: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], slap: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], bell: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  march: { bass: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], slap: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1], bell: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] },
  war: { bass: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1], slap: [0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1], bell: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
  perahera: { bass: [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1], slap: [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0], bell: [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0] },
};

export function talaFor(cue: MusicCue): Tala {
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
  festival: 'vesak' | 'perahera' | null;
  /** 0..1 darkness. */
  night: number;
  paused: boolean;
}

/** Pick the cue and the in-cue intensity (0..1) for a game state. */
export function pickCue(s: MusicState): { cue: MusicCue; intensity: number } {
  if (s.intro !== null) return { cue: s.intro > 0.5 ? 'boss' : 'title', intensity: s.intro };
  if (s.title) return { cue: 'title', intensity: 0.2 };
  if (s.cutscene) return { cue: 'story', intensity: 0.3 };
  if (s.boss) return { cue: 'boss', intensity: 1 };
  if (s.war) return { cue: 'war', intensity: 0.6 + Math.min(0.4, s.nearEnemies * 0.1) };
  if (s.festival === 'perahera') return { cue: 'festival', intensity: 0.85 };
  if (s.siege) return { cue: 'siege', intensity: 0.55 + Math.min(0.45, s.aliveEnemies * 0.05) };
  if (s.nearEnemies > 0) return { cue: 'combat', intensity: Math.min(1, 0.4 + s.nearEnemies * 0.12) };
  if (s.festival === 'vesak' || s.night > 0.45) return { cue: 'night', intensity: 0.2 };
  return { cue: 'explore', intensity: 0.15 };
}

/** Cues that may cut in mid-bar (danger should not wait for the downbeat). */
export function urgent(from: MusicCue, to: MusicCue): boolean {
  const calm = (c: MusicCue): boolean => c === 'explore' || c === 'night' || c === 'title' || c === 'story' || c === 'silence';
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
