/**
 * The soundscape (A1): what each land sounds like, what the ground under
 * your feet sounds like, and how loud each ambient layer should be right
 * now. Pure rules, so they are testable; src/audio/Soundscape.ts plays them.
 */
import { WINTER, type Season } from './seasons';

/** Birds and beasts the ambience calls with (each has its own synthesised call). */
export type Caller =
  | 'songbird' | 'koel' | 'crow' | 'dove' | 'warbler' | 'magpie' | 'gull' | 'parakeet'
  | 'chough' | 'curlew' | 'peacock' | 'lark' | 'hornbill' | 'owl' | 'nightjar';

export type Insects = 'none' | 'crickets' | 'cicadas' | 'bellcrickets' | 'jungle';

export interface LandSound {
  /** Base wind strength 0..1 (open moor and high passes blow hardest). */
  wind: number;
  /** How bright the wind is: 0 = low rumble, 1 = high whistle. */
  windTone: number;
  /** Day callers, picked at random. */
  day: Caller[];
  /** Night callers. */
  night: Caller[];
  /** Insect bed by day and by night. */
  dayInsects: Insects;
  nightInsects: Insects;
  /** Frogs by the water at night (and in the rain). */
  frogs: boolean;
  /** The water here: lapping lake and river, or surf on a sea shore. */
  water: 'lake' | 'surf';
  /** Paper rustle instead of leaves (the Margin). */
  paper?: boolean;
  /** Ground underfoot away from roads, cities and water. */
  ground: Surface;
}

export type Surface = 'grass' | 'dirt' | 'stone' | 'sand' | 'snow' | 'wood' | 'water' | 'leaves' | 'gravel' | 'paper';

/** Zone index matches ZoneId. */
export const LANDS: LandSound[] = [
  // Bone Meadows: an empty, ghostly meadow — crows and a thin wind.
  { wind: 0.6, windTone: 0.45, day: ['crow', 'crow', 'lark', 'songbird'], night: ['owl'], dayInsects: 'none', nightInsects: 'crickets', frogs: false, water: 'lake', ground: 'grass' },
  // Lanka Highlands: koels and bulbuls over the tea, cicadas by day, frogs in the paddies.
  { wind: 0.35, windTone: 0.35, day: ['koel', 'songbird', 'parakeet', 'koel', 'dove'], night: ['nightjar', 'owl'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // Atlas of Wonders: swallows and doves across the world's wonders.
  { wind: 0.45, windTone: 0.5, day: ['songbird', 'dove', 'lark'], night: ['owl'], dayInsects: 'none', nightInsects: 'crickets', frogs: false, water: 'lake', ground: 'dirt' },
  // Northern Highlands: a hard moor wind, curlews and crows.
  { wind: 0.9, windTone: 0.4, day: ['curlew', 'crow', 'lark', 'curlew'], night: ['owl'], dayInsects: 'none', nightInsects: 'none', frogs: false, water: 'lake', ground: 'grass' },
  // Yamato: the uguisu warbler, summer cicadas and bell crickets at night.
  { wind: 0.35, windTone: 0.5, day: ['warbler', 'songbird', 'crow', 'warbler'], night: ['owl'], dayInsects: 'cicadas', nightInsects: 'bellcrickets', frogs: true, water: 'lake', ground: 'grass' },
  // Joseon: magpies, cicadas and frogs in the rice.
  { wind: 0.4, windTone: 0.45, day: ['magpie', 'songbird', 'magpie', 'dove'], night: ['owl'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // Anuradhapura: koels, parakeets and doves over the tanks.
  { wind: 0.3, windTone: 0.35, day: ['koel', 'parakeet', 'dove', 'koel'], night: ['nightjar', 'owl'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'dirt' },
  // The Silk Road: dry wind over the sand, larks, and a quiet desert night.
  { wind: 0.8, windTone: 0.7, day: ['lark', 'dove'], night: [], dayInsects: 'none', nightInsects: 'crickets', frogs: false, water: 'lake', ground: 'sand' },
  // Angkor: jungle — hornbills, parakeets, a wall of insects.
  { wind: 0.2, windTone: 0.3, day: ['hornbill', 'parakeet', 'songbird', 'koel'], night: ['nightjar', 'owl'], dayInsects: 'jungle', nightInsects: 'jungle', frogs: true, water: 'lake', ground: 'leaves' },
  // The High Himalaya: a howling high wind and choughs wheeling on the passes.
  { wind: 1, windTone: 0.8, day: ['chough', 'chough', 'crow'], night: [], dayInsects: 'none', nightInsects: 'none', frogs: false, water: 'lake', ground: 'gravel' },
  // The Margin: paper rustling in a soft wind, and nothing alive.
  { wind: 0.5, windTone: 0.6, day: [], night: [], dayInsects: 'none', nightInsects: 'none', frogs: false, water: 'lake', paper: true, ground: 'paper' },
  // Bagan: doves and parakeets over the temple plain.
  { wind: 0.5, windTone: 0.55, day: ['dove', 'parakeet', 'songbird', 'dove'], night: ['nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: false, water: 'lake', ground: 'dirt' },
  // Ravana's Kingdom: peacocks and jungle birds by the falls.
  { wind: 0.3, windTone: 0.35, day: ['peacock', 'koel', 'hornbill', 'parakeet'], night: ['nightjar', 'owl'], dayInsects: 'jungle', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'leaves' },
  // The Hill Country: koels and bulbuls around the lake.
  { wind: 0.35, windTone: 0.4, day: ['koel', 'songbird', 'dove', 'parakeet'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // The Southern Shore: surf, gulls and peacocks in the scrub.
  { wind: 0.55, windTone: 0.5, day: ['gull', 'peacock', 'gull', 'koel'], night: ['nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'surf', ground: 'sand' },
  // The Middle Kingdom: songbirds and doves over the river, frogs in the paddies at night.
  { wind: 0.4, windTone: 0.45, day: ['songbird', 'dove', 'songbird', 'crow'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // The Birch Kingdom: cuckoos and crows in the birches, owls and wolves at night, the lake lapping.
  { wind: 0.5, windTone: 0.4, day: ['songbird', 'crow', 'songbird', 'dove'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // The Green Sea: parrots and songbirds all day, frogs and nightjars at night, the river always there.
  { wind: 0.3, windTone: 0.5, day: ['songbird', 'songbird', 'dove', 'crow'], night: ['nightjar', 'owl'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'leaves' },
  // The Rhineland: blackbirds and cuckoos in the woods, owls at night, the river always running.
  { wind: 0.45, windTone: 0.45, day: ['songbird', 'dove', 'songbird', 'crow'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // Anatolia: larks and doves on the plateau, owls in the rock at night, the wind always there.
  { wind: 0.65, windTone: 0.55, day: ['songbird', 'dove', 'crow', 'songbird'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: false, water: 'lake', ground: 'grass' },
  // Poland: larks over the rye, crows in the old forest, owls and frogs at night, the wind off the Tatras.
  { wind: 0.5, windTone: 0.45, day: ['lark', 'songbird', 'crow', 'lark'], night: ['owl', 'nightjar'], dayInsects: 'none', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // France: larks over the lavender, doves in the villages, gulls on the bay, crickets and owls at night.
  { wind: 0.4, windTone: 0.4, day: ['lark', 'dove', 'gull', 'songbird'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // The Valley of Mexico: doves and grackles in the city, egrets on the lake, crickets and owls at night.
  { wind: 0.45, windTone: 0.45, day: ['dove', 'crow', 'songbird', 'dove'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'grass' },
  // Ayutthaya and Hạ Long Bay: koels and doves in the temple trees, hornbills in the palms, gulls over the bay, frogs and geckos at night.
  { wind: 0.35, windTone: 0.4, day: ['koel', 'dove', 'hornbill', 'gull'], night: ['nightjar', 'owl'], dayInsects: 'cicadas', nightInsects: 'jungle', frogs: true, water: 'surf', ground: 'grass' },
  // The Nile: doves and crows in the palms, larks over the desert, frogs in the reeds, crickets and owls at night.
  { wind: 0.5, windTone: 0.5, day: ['dove', 'crow', 'lark', 'dove'], night: ['owl', 'nightjar'], dayInsects: 'cicadas', nightInsects: 'crickets', frogs: true, water: 'lake', ground: 'sand' },
];

export function landSound(zone: number): LandSound {
  return LANDS[zone] ?? LANDS[0];
}

export interface GroundInfo {
  zone: number;
  /** Standing on something above the terrain (a prop, a roof, a painted bridge). */
  onProp: boolean;
  /** The prop is a bridge or boardwalk (wood). */
  bridge: boolean;
  inCity: boolean;
  /** Wading in shallow water. */
  wading: boolean;
  /** 0..1 snow on the ground. */
  snow: number;
  /** On a road. */
  road: boolean;
}

/** What the ground underfoot sounds like. */
export function surfaceAt(g: GroundInfo): Surface {
  if (g.wading) return 'water';
  if (g.bridge) return 'wood';
  if (g.onProp) return 'stone';
  if (g.snow > 0.5) return 'snow';
  if (g.inCity) return 'stone';
  if (g.road) return landSound(g.zone).ground === 'sand' ? 'sand' : 'dirt';
  return landSound(g.zone).ground;
}

/** A footstep's recipe: noise band (Hz), length (s), loudness and a thump under it. */
export interface StepSound {
  freq: number;
  q: number;
  dur: number;
  gain: number;
  /** Low body thump (Hz, 0 = none). */
  thump: number;
  /** Extra crunch grains (snow, gravel, leaves). */
  grains: number;
  filter: 'bandpass' | 'highpass' | 'lowpass';
}

export const STEPS: Record<Surface, StepSound> = {
  grass: { freq: 2600, q: 0.8, dur: 0.09, gain: 0.05, thump: 0, grains: 0, filter: 'highpass' },
  dirt: { freq: 1300, q: 0.9, dur: 0.07, gain: 0.06, thump: 90, grains: 0, filter: 'bandpass' },
  stone: { freq: 3800, q: 2.5, dur: 0.05, gain: 0.07, thump: 170, grains: 0, filter: 'bandpass' },
  sand: { freq: 3200, q: 0.6, dur: 0.13, gain: 0.05, thump: 0, grains: 2, filter: 'highpass' },
  snow: { freq: 1800, q: 1.2, dur: 0.16, gain: 0.06, thump: 0, grains: 4, filter: 'bandpass' },
  wood: { freq: 900, q: 3, dur: 0.06, gain: 0.07, thump: 130, grains: 0, filter: 'bandpass' },
  water: { freq: 1100, q: 0.7, dur: 0.22, gain: 0.09, thump: 0, grains: 3, filter: 'bandpass' },
  leaves: { freq: 3000, q: 0.7, dur: 0.12, gain: 0.06, thump: 0, grains: 3, filter: 'highpass' },
  gravel: { freq: 2400, q: 1.5, dur: 0.1, gain: 0.07, thump: 80, grains: 5, filter: 'bandpass' },
  paper: { freq: 4200, q: 1.1, dur: 0.08, gain: 0.05, thump: 0, grains: 2, filter: 'highpass' },
};

export interface AmbienceState {
  zone: number;
  /** 0..1 darkness. */
  night: number;
  /** 0..1 rain. */
  rain: number;
  /** 0..1 inside a city. */
  city: number;
  /** 0..1 how close open water is (1 = at its edge). */
  water: number;
  season: Season | null;
  /** Under a roof of rock. */
  cave: boolean;
  /** Under the water. */
  underwater: boolean;
}

/** Target levels (0..1) of each ambient layer. */
export interface AmbienceMix {
  wind: number;
  birds: number;
  insects: number;
  insectKind: Insects;
  frogs: number;
  water: number;
  surf: number;
  paper: number;
  drips: number;
}


export function ambienceMix(s: AmbienceState): AmbienceMix {
  const land = landSound(s.zone);
  const night = Math.min(1, Math.max(0, s.night));
  const rain = Math.min(1, Math.max(0, s.rain));
  const open = 1 - Math.min(1, s.city) * 0.7;
  const winter = s.season === WINTER;
  const insectKind: Insects = night > 0.5 ? land.nightInsects : land.dayInsects;
  const out: AmbienceMix = {
    wind: land.wind * (0.6 + 0.4 * open) * (1 - rain * 0.3),
    birds: (night > 0.5 ? (land.night.length ? 0.6 : 0) : 1) * open * (1 - rain * 0.85),
    insects: insectKind === 'none' || winter ? 0 : (insectKind === 'jungle' ? 0.9 : 0.6) * open * (1 - rain * 0.9),
    insectKind,
    frogs: land.frogs && !winter ? Math.min(1, s.water * 1.4 + rain * 0.5) * Math.max(night, rain) : 0,
    water: land.water === 'lake' ? s.water : 0,
    surf: land.water === 'surf' ? Math.max(s.water, 0.15) : 0,
    paper: land.paper ? 0.7 : 0,
    drips: 0,
  };
  if (s.cave) {
    // Under rock: the outside fades to a hush, and water drips in the dark.
    out.wind *= 0.15;
    out.birds = 0;
    out.insects *= 0.1;
    out.frogs = 0;
    out.surf *= 0.3;
    out.drips = 1;
  }
  if (s.underwater) {
    out.birds = 0;
    out.insects = 0;
    out.frogs = 0;
    out.wind = 0;
  }
  return out;
}

/** The moments that get their own sound. */
export type Moment = 'pause' | 'unpause' | 'downed' | 'reborn' | 'checkpoint' | 'splash' | 'surface' | 'land';

/** Lowpass cutoff (Hz) over everything: paused, under the water, or down. 0 = no muffle. */
export function muffleFor(s: { paused: boolean; underwater: boolean; downed: boolean }): number {
  if (s.underwater) return 650;
  if (s.downed) return 900;
  if (s.paused) return 1400;
  return 0;
}
