import { ZoneId, LANKA, WONDERS } from './terrain';
import type { InkPalette } from './inks';

export { ZoneId };

/**
 * Zone definitions (README §12). Each zone has its own height field
 * (see terrain.ts), landmarks, objective layout, boss and palette accents.
 */
export interface ZoneDef {
  id: ZoneId;
  key: string;
  name: string;
  subtitle: string;
  blurb: string;
  spawn: [number, number];
  spawnYaw: number;
  sites: [number, number][];
  siteNames: string[];
  boss: [number, number];
  bossName: string;
  /** Per-ink palette accents layered over the shared ink palettes. */
  tint: Partial<Record<number, Partial<InkPalette>>>;
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  [ZoneId.Meadows]: {
    id: ZoneId.Meadows,
    key: 'meadows',
    name: 'Bone Meadows',
    subtitle: 'Reclaim the three banner sites from the Yakshas',
    blurb: 'Rolling ink grass beneath the red sun, ringed by a ruined mesa castle and gothic gates.',
    spawn: [6, -70],
    spawnYaw: 0.12,
    sites: [[38, 42], [-118, 112], [132, 150]],
    siteNames: ['Pennant Ridge', 'Fallen Tablets', 'Obelisk Hollow'],
    boss: [-10, 218],
    bossName: 'Maha Kola, Zone Warden',
    tint: {},
  },
  [ZoneId.Lanka]: {
    id: ZoneId.Lanka,
    key: 'lanka',
    name: 'Lanka Highlands',
    subtitle: 'Free the tea hills, the Nine Arch valley and the Lion Rock',
    blurb: 'Sigiriya’s Lion Rock, Ella’s tea terraces, the Nine Arch Bridge and the Lotus Tower on the horizon.',
    spawn: [-30, 20],
    spawnYaw: 0.2,
    sites: [[118, 30], [-62, -78], [-150, 120]],
    siteNames: ['Ella Tea Terraces', 'Nine Arch Crossing', 'Water Gardens'],
    boss: [LANKA.sigiriya[0], LANKA.sigiriya[1] - 94],
    bossName: 'Mahasona, Lord of the Lion Gate',
    tint: {
      0: { grassBase: 0x183a1e, grassTip: 0x0a1a0d, petalA: 0xe8457a, petalB: 0xf2b12e, stone: 0xe8dccb },
      3: { petalA: 0xe8457a, petalB: 0xffffff },
    },
  },
  [ZoneId.Wonders]: {
    id: ZoneId.Wonders,
    key: 'wonders',
    name: 'Atlas of Wonders',
    subtitle: 'The First Scribe’s sketchbook of the world’s marvels',
    blurb: 'The Great Wall, the Colosseum, the Taj Mahal, Machu Picchu, Chichen Itza, Petra and the Redeemer on the peak.',
    spawn: [-20, -150],
    spawnYaw: 0.05,
    sites: [[WONDERS.taj[0] + 40, WONDERS.taj[1] + 60], [WONDERS.pyramid[0] - 45, WONDERS.pyramid[1] + 10], [150, 120]],
    siteNames: ['Garden of the Taj', 'Steps of Kukulcan', 'Wall Gate'],
    boss: [WONDERS.colosseum[0], WONDERS.colosseum[1]],
    bossName: 'The Ash Gladiator',
    tint: {
      0: { stone: 0xe6d6b8, petalA: 0xe0102f, petalB: 0x2a9d8f },
    },
  },
};

export function zoneById(id: number): ZoneDef {
  return ZONES[(id in ZONES ? id : 0) as ZoneId];
}
