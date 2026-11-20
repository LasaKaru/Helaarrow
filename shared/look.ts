/**
 * The Living World (R1): how the world is drawn.
 *
 *  - Ink: the ink-on-paper scroll the game was made in (lines, paper grain,
 *    three-band shading, a paper-white ground).
 *  - Painted: full colour with soft light, thin lines and no paper grain.
 *  - Realistic: no ink lines; smooth light with sun highlights, surface
 *    detail on every wall and rock, ground coloured by what it is made of
 *    (grass, soil, rock, sand, snow), filmic tone mapping and aerial
 *    perspective. In the story's terms, the ink has dried and the world is
 *    real.
 *  - Anime: the scroll as an animated film. Bold cel lines and two-tone
 *    shading on a paper-white sky, the world washed in soft colour, grass
 *    in clumps of ink strokes, stone drawn block by block, and hits that
 *    burst in red and black ink.
 *
 * Pure numbers shared by the renderer and tests: the renderer reads them
 * into shader uniforms, so switching is instant and needs no reload.
 */
import { ZoneId } from './terrain';

export const LOOKS = ['ink', 'painted', 'realistic', 'anime'] as const;
export type Look = (typeof LOOKS)[number];

export const LOOK_NAMES: Record<Look, string> = { ink: 'Ink (the scroll)', painted: 'Painted', realistic: 'Realistic (preview)', anime: 'Anime' };

export interface LookParams {
  /** Multipliers on the ink post effect. */
  lines: number;
  grain: number;
  hatch: number;
  saturation: number;
  /** Shading ramp: three hard bands, two cel tones, a soft gradient, or smooth light. */
  ramp: 'bands' | 'cel' | 'soft' | 'smooth';
  /** Procedural surface detail (albedo variation and bump) on walls, rocks and props, 0..1. */
  detail: number;
  /** Sun highlights, 0..1. */
  spec: number;
  /** How much the ground takes its real colours (grass, soil, rock, sand, snow) instead of paper, 0..1. */
  ground: number;
  /** Filmic tone mapping, 0..1. */
  tone: number;
  /** Aerial perspective: distance fades into the sky colour, 0..1. */
  aerial: number;
  /** A real sky (blue gradient and sun glow, the painted clouds kept) instead of the paper sky, 0..1. */
  sky: number;
  /** Characters (R3): skin that glows where light wraps round it, sheen on hair, weave on cloth, shine on metal; the ink rim fades. 0..1. */
  characters: number;
  /** Every land coloured in (the Anime look): watercolour ground, clumped grass, shaded crowns, a loose distance. */
  wash: boolean;
  /** Stone drawn block by block: courses and joints inked on walls, arches and statues, 0..1. */
  masonry: number;
  /** Hits burst in red and black ink. */
  inkBursts: boolean;
}

export const LOOK_PARAMS: Record<Look, LookParams> = {
  ink: { lines: 1, grain: 1, hatch: 1, saturation: 1, ramp: 'bands', detail: 0, spec: 0, ground: 0, tone: 0, aerial: 0, sky: 0, characters: 0, wash: false, masonry: 0, inkBursts: false },
  painted: { lines: 0.35, grain: 0.2, hatch: 0.3, saturation: 1.08, ramp: 'soft', detail: 0.35, spec: 0.15, ground: 0.7, tone: 0.35, aerial: 0.25, sky: 0.45, characters: 0.45, wash: false, masonry: 0, inkBursts: false },
  realistic: { lines: 0, grain: 0, hatch: 0, saturation: 1, ramp: 'smooth', detail: 1, spec: 0.6, ground: 1, tone: 1, aerial: 0.62, sky: 1, characters: 1, wash: false, masonry: 0, inkBursts: false },
  anime: { lines: 1.2, grain: 0.3, hatch: 0, saturation: 0.96, ramp: 'cel', detail: 0, spec: 0, ground: 0, tone: 0.1, aerial: 0.3, sky: 0, characters: 0.15, wash: true, masonry: 1, inkBursts: true },
};

export function isLook(v: unknown): v is Look {
  return typeof v === 'string' && (LOOKS as readonly string[]).includes(v);
}

/**
 * The shading ramp as 64 grey levels (0..255): light falling across a
 * surface from its dark side to the sun. Bands is the scroll's three tones;
 * soft blends them; smooth is plain light with a lifted shadow (sky light).
 */
export function rampLevels(style: LookParams['ramp']): Uint8Array {
  const out = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    let v: number;
    if (style === 'bands') v = t < 1 / 3 ? 110 : t < 2 / 3 ? 196 : 255;
    // Cel: a lit tone and one shadow tone, the line between them where the light turns away.
    else if (style === 'cel') v = t < 0.42 ? 158 : 255;
    else if (style === 'soft') {
      // The three tones, blended over a quarter of the range each.
      const s = (e: number): number => Math.min(1, Math.max(0, (t - e) / 0.18 + 0.5));
      v = 110 + (196 - 110) * s(1 / 3) + (255 - 196) * s(2 / 3);
    } else v = 70 + 185 * Math.pow(t, 0.85);
    out[i] = Math.round(Math.min(255, Math.max(0, v)));
  }
  return out;
}

/** What a land's ground is made of, for the Painted and Realistic looks (sRGB hex). */
export interface Ground {
  grass: number;
  soil: number;
  rock: number;
  sand: number;
  snow: number;
  /** Height (m) above which snow lies; very high = no snow. */
  snowline: number;
}

const TEMPERATE: Ground = { grass: 0x5e7d3a, soil: 0x6e5a3e, rock: 0x7b7770, sand: 0xc8b48a, snow: 0xf1f3f6, snowline: 9999 };

export const GROUND: Partial<Record<ZoneId, Ground>> = {
  [ZoneId.Meadows]: { ...TEMPERATE, grass: 0x6a7f3c },
  [ZoneId.Lanka]: { ...TEMPERATE, grass: 0x4f8a34, soil: 0x8a4f2c, rock: 0x6e6a62 },
  [ZoneId.Wonders]: { ...TEMPERATE, grass: 0x7b8a46, soil: 0x9a7b52, sand: 0xd2bd8c },
  [ZoneId.Highlands]: { ...TEMPERATE, grass: 0x5d7340, soil: 0x5a4a36, rock: 0x6f7073, snowline: 120 },
  [ZoneId.Yamato]: { ...TEMPERATE, grass: 0x58803e, soil: 0x6a5238, snowline: 160 },
  [ZoneId.Joseon]: { ...TEMPERATE, grass: 0x5f7f40, soil: 0x7a5e3e, snowline: 170 },
  [ZoneId.Anuradhapura]: { ...TEMPERATE, grass: 0x6f8a3a, soil: 0x9a5a34, sand: 0xc9a46e },
  [ZoneId.SilkRoad]: { grass: 0x9a9054, soil: 0xb08a58, rock: 0x9a7a5a, sand: 0xd9b87c, snow: 0xf1f3f6, snowline: 220 },
  [ZoneId.Angkor]: { ...TEMPERATE, grass: 0x3f7a2e, soil: 0x7a4a2a, rock: 0x6a665a },
  [ZoneId.Himalaya]: { grass: 0x6f7a48, soil: 0x6a5a48, rock: 0x77767a, sand: 0xa89a80, snow: 0xf4f6fa, snowline: 60 },
  [ZoneId.Margin]: { grass: 0xd8d4c8, soil: 0xcfc8b8, rock: 0xbab4a6, sand: 0xe6e0d0, snow: 0xf4f2ec, snowline: 9999 },
  [ZoneId.Bagan]: { ...TEMPERATE, grass: 0x8a8a4a, soil: 0xa8653a, sand: 0xc89a66 },
  [ZoneId.Lankapura]: { ...TEMPERATE, grass: 0x467f32, soil: 0x8a4a2a },
  [ZoneId.Kandy]: { ...TEMPERATE, grass: 0x3f7e34, soil: 0x7a4a2e, snowline: 9999 },
  [ZoneId.Yala]: { ...TEMPERATE, grass: 0x7a8040, soil: 0xa0522d, sand: 0xe2cfa0 },
  [ZoneId.China]: { ...TEMPERATE, grass: 0x4f8a3a, soil: 0x9a7a52, rock: 0x8a8680, sand: 0xc8b48a },
  [ZoneId.Rus]: { ...TEMPERATE, grass: 0x5a7a3a, soil: 0x6a5a42, rock: 0x7a7a78, sand: 0xc8bc9a },
  [ZoneId.Amazon]: { ...TEMPERATE, grass: 0x3f7a2a, soil: 0x7a4a2a, rock: 0x8a6a5a, sand: 0xe0cc9a },
  [ZoneId.Rhine]: { ...TEMPERATE, grass: 0x5a7a32, soil: 0x6a5a44, rock: 0x5a5e66, sand: 0xc8bc9a },
  [ZoneId.Anatolia]: { ...TEMPERATE, grass: 0x9a8a4a, soil: 0xa8865a, rock: 0xc8b494, sand: 0xe0d0aa },
  [ZoneId.Poland]: { ...TEMPERATE, grass: 0x5a8a3a, soil: 0x6a5a40, rock: 0xa8a8a0, sand: 0xd8cca8 },
  [ZoneId.France]: { ...TEMPERATE, grass: 0x6a8a3a, soil: 0x8a6a4a, rock: 0xb8b0a0, sand: 0xe0d4b0 },
  [ZoneId.Mexico]: { ...TEMPERATE, grass: 0x7a8a3a, soil: 0x8a6a4a, rock: 0x6a625a, sand: 0xd8c8a0 },
  [ZoneId.Ayutthaya]: { ...TEMPERATE, grass: 0x4a8a2a, soil: 0x8a5a3a, rock: 0x7a7a72, sand: 0xe0d4b0 },
  [ZoneId.Nile]: { ...TEMPERATE, grass: 0x5a8a2a, soil: 0x4a3a2a, rock: 0xc8a878, sand: 0xe0c898 },
};

export function groundFor(zone: ZoneId): Ground {
  return GROUND[zone] ?? TEMPERATE;
}

/**
 * The scroll, coloured in (the Ink look only): how much soft watercolour a
 * land's ground takes over the paper, how much its grass gathers into
 * clumps of ink strokes with open ground between them, and the wash
 * colours (paler and dustier than the Painted look's). A land that is not
 * listed stays plain paper with a full carpet of grass.
 */
export interface InkWash {
  /** Watercolour over the paper ground, 0..1. */
  wash: number;
  /** Grass in clumps (1) instead of a carpet (0). */
  clump: number;
  /** Wash colours for the ground, over the land's own (sRGB hex). */
  ground?: Partial<Ground>;
  /** Tree crowns: lighter on top and shaded underneath, 0..1. */
  crowns: number;
}

export const INK_WASH: Partial<Record<ZoneId, InkWash>> = {
  [ZoneId.Angkor]: { wash: 0.55, clump: 1, crowns: 1, ground: { grass: 0x939c6c, soil: 0xb0a582, rock: 0x9a9484, sand: 0xd2c6a2 } },
};

const NO_WASH: InkWash = { wash: 0, clump: 0, crowns: 0 };

export function inkWashFor(zone: ZoneId): InkWash {
  return INK_WASH[zone] ?? NO_WASH;
}

/** The Anime look colours every land in: a land's own wash where it has one, else a soft wash of its ground colours. */
const ANIME_WASH: InkWash = { wash: 0.5, clump: 1, crowns: 1 };

export function animeWashFor(zone: ZoneId): InkWash {
  const own = INK_WASH[zone];
  if (own) return own;
  // The land's ground, paled towards paper so it reads as watercolour, not paint.
  const g = groundFor(zone);
  const pale = (c: number, k = 0.35): number => {
    const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255;
    const m = (x: number): number => Math.round(x + (238 - x) * k);
    return (m(r) << 16) | (m(gg) << 8) | m(b);
  };
  return { ...ANIME_WASH, ground: { grass: pale(g.grass), soil: pale(g.soil, 0.3), rock: pale(g.rock, 0.25), sand: pale(g.sand, 0.2) } };
}
