/**
 * The Four Inks — HELARROW's signature system. Each ink is at the same time an
 * arrow type, a world palette and an outfit tint (see README §7.2 and §8).
 * Pure data: no rendering imports, so the server and tests can use it.
 */

export type InkId = 0 | 1 | 2 | 3;

export interface InkPalette {
  /** Ground/paper colour. */
  paper: number;
  skyTop: number;
  skyBottom: number;
  /** Ink line colour used for outlines and clouds. */
  line: number;
  grassBase: number;
  grassTip: number;
  /** Stone / ruins tint. */
  stone: number;
  /** Signature accent (cape when ink-reactive). */
  accent: number;
  sun: number;
  sunOpacity: number;
  petalA: number;
  petalB: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  /** Post-processing parameters. */
  lineStrength: number;
  grain: number;
  vignette: number;
  hatch: number;
  saturation: number;
  /** Strength of the sun light in the toon ramp. */
  light: number;
}

export interface InkDef {
  id: InkId;
  key: string;
  name: string;
  /** HUD / arrow trail colour. */
  hud: string;
  trail: number;
  cost: number;
  baseDamage: number;
  description: string;
  palette: InkPalette;
}

export const INKS: readonly InkDef[] = [
  {
    id: 0,
    key: 'bone',
    name: 'BONE',
    hud: '#f2d22e',
    trail: 0xf2d22e,
    cost: 0,
    baseDamage: 70,
    description: 'Precise standard arrow. Full-draw shots pierce.',
    palette: {
      paper: 0xefede6,
      skyTop: 0xb9b9b6,
      skyBottom: 0xf4f2ec,
      line: 0x111111,
      grassBase: 0x2a2a2a,
      grassTip: 0x0b0b0b,
      stone: 0xd8d6d0,
      accent: 0xe0102f,
      sun: 0xe8203a,
      sunOpacity: 1,
      petalA: 0xe0102f,
      petalB: 0xf2d22e,
      fog: 0xefede6,
      fogNear: 120,
      fogFar: 620,
      lineStrength: 1,
      grain: 0.07,
      vignette: 0.28,
      hatch: 0,
      saturation: 1,
      light: 1,
    },
  },
  {
    id: 1,
    key: 'crimson',
    name: 'CRIMSON',
    hud: '#e8452a',
    trail: 0xff3a1a,
    cost: 15,
    baseDamage: 55,
    description: 'Explodes on impact and sets Yakshas ablaze.',
    palette: {
      paper: 0x8a1c14,
      skyTop: 0xd9d4d0,
      skyBottom: 0xf6efe9,
      line: 0x2a0606,
      grassBase: 0x6e0d0a,
      grassTip: 0xf06a1c,
      stone: 0xe9e2df,
      accent: 0x1e3bd6,
      sun: 0xffffff,
      sunOpacity: 0,
      petalA: 0x1e3bd6,
      petalB: 0xf2d22e,
      fog: 0xf3d9d2,
      fogNear: 140,
      fogFar: 650,
      lineStrength: 0.85,
      grain: 0.06,
      vignette: 0.3,
      hatch: 0,
      saturation: 1.1,
      light: 1,
    },
  },
  {
    id: 2,
    key: 'azure',
    name: 'AZURE',
    hud: '#2348e8',
    trail: 0x2a52ff,
    cost: 20,
    baseDamage: 45,
    description: 'Tether arrow: pulls Yakshas, or grapples you to stone and earth.',
    palette: {
      paper: 0xf4f4f4,
      skyTop: 0xdedede,
      skyBottom: 0xfafafa,
      line: 0x3a3a3a,
      grassBase: 0x8c8c8c,
      grassTip: 0x5a5a5a,
      stone: 0xbdbdbd,
      accent: 0x111111,
      sun: 0x9a9a9a,
      sunOpacity: 0,
      petalA: 0x2348e8,
      petalB: 0x9a9a9a,
      fog: 0xf7f7f7,
      fogNear: 160,
      fogFar: 700,
      lineStrength: 0.75,
      grain: 0.05,
      vignette: 0.22,
      hatch: 0,
      saturation: 0.15,
      light: 0.9,
    },
  },
  {
    id: 3,
    key: 'dream',
    name: 'DREAM',
    hud: '#e0179a',
    trail: 0xe0179a,
    cost: 25,
    baseDamage: 40,
    description: 'Seeds star-flowers that heal allies and root Yakshas.',
    palette: {
      paper: 0xf1ead8,
      skyTop: 0xe9e1cc,
      skyBottom: 0xf6f1e3,
      line: 0x2b2a33,
      grassBase: 0x55525e,
      grassTip: 0x2b2a33,
      stone: 0xe6dfcc,
      accent: 0xe0102f,
      sun: 0xe0179a,
      sunOpacity: 0,
      petalA: 0x5a3fd6,
      petalB: 0x8f6bff,
      fog: 0xf1ead8,
      fogNear: 100,
      fogFar: 560,
      lineStrength: 0.9,
      grain: 0.1,
      vignette: 0.32,
      hatch: 1,
      saturation: 0.9,
      light: 1,
    },
  },
] as const;

/** Night variant applied on top of any ink by the time-of-day system. */
export const NIGHT_TINT = {
  skyTop: 0x06141a,
  skyBottom: 0x1d4650,
  paper: 0x1b3a1c,
  grassBase: 0x0f2a12,
  grassTip: 0x3f7a2a,
  fog: 0x173238,
};

export function inkById(id: number): InkDef {
  return INKS[Math.max(0, Math.min(3, id | 0))];
}
