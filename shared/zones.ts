import { ZoneId, LANKA, WONDERS, HIGHLANDS } from './terrain';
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
  /** Named landmarks for the map: [name, x, z]. */
  pois: [string, number, number][];
  /** Parked vehicles: [kind, x, z, yaw, colour]. */
  vehicles: ['tuktuk' | 'jeep' | 'bike' | 'oruwa' | 'balloon' | 'horse' | 'carriage' | 'elephant' | 'sloop', number, number, number, number][];
  /** A flat water surface flooding terrain below `level` inside a rectangle (rivers, lakes). */
  water?: { level: number; x0: number; x1: number; z0: number; z1: number };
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
    pois: [['Mesa Castle', -40, 470], ['Black Cathedral', -260, 400], ['North Colonnade', 210, 420], ['East Colonnade', 360, 180], ['West Gate', -400, -170], ['The Monolith', 330, -330], ['South Cathedral', 60, -470], ['Hollow Gate', -150, 430], ['Warden’s Ring', -10, 218]],
    vehicles: [['jeep', 10.5, -58, 0.1, 0x5a6a3a], ['tuktuk', 5.5, -54, 0.1, 0xb5121b], ['bike', 1.5, -50, 0.1, 0x1e3bd6], ['horse', 16, -54, 0.1, 0x6a4024], ['horse', 222, -132, 0, 0xd8d0c0], ['carriage', 256, -205, 0, 0x1a2a4a]],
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
    pois: [['Sigiriya', 0, 205], ['Lion Gate', 0, 111], ['Water Gardens', -95, 150], ['Nine Arch Bridge', -100, -120], ['Tea Estate', 200, -66], ['Village', -60, 50], ['Lotus Tower', -470, 380]],
    vehicles: [['tuktuk', -14, 2.5, 1.92, 0xb5121b], ['tuktuk', -62, 51, -1.05, 0x1f4fa0], ['jeep', 92, 19, 1.18, 0x5a6a3a], ['tuktuk', 44, 0, 1.19, 0x1f7a3a], ['bike', -18, 9, 1.92, 0x1e3bd6], ['oruwa', -70, -140, 1.57, 0x8a5a3a], ['balloon', -40, 150, 0, 0xe0102f], ['elephant', -45, 64, 1.0, 0x6a625e], ['horse', -24, 16, 1.92, 0x3a2418], ['horse', -255, -323, 3.14, 0x8a6a4a], ['sloop', -247, -140, 1.2, 0x1e3bd6]],
    water: { level: -8.5, x0: -320, x1: 80, z0: -215, z1: -40 },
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
    blurb: 'The Great Wall, the Colosseum, the Taj Mahal, Machu Picchu, Chichen Itza, Petra and an open-armed statue on the peak.',
    spawn: [-20, -150],
    spawnYaw: 0.05,
    sites: [[WONDERS.taj[0] + 40, WONDERS.taj[1] + 60], [WONDERS.pyramid[0] - 45, WONDERS.pyramid[1] + 10], [150, 120]],
    siteNames: ['Garden of the Taj', 'Steps of Kukulcan', 'Wall Gate'],
    boss: [WONDERS.colosseum[0], WONDERS.colosseum[1]],
    bossName: 'The Ash Gladiator',
    pois: [['Colosseum', 0, 150], ['Taj Mahal', -150, -60], ['El Castillo', 140, -40], ['Great Wall', 205, -130], ['Petra', -312, 70], ['Machu Picchu', -280, -470], ['Statue Peak', -420, 330]],
    vehicles: [['jeep', -13, -130, 0.165, 0x8a6a3a], ['tuktuk', -17.5, -142, 0.165, 0xf2a01e], ['bike', -24, -136, 0.165, 0xb5121b], ['balloon', 95, -70, 0, 0x1e3bd6], ['horse', -6, -136, 0.165, 0x2a1a12], ['elephant', -118, -100, 0.6, 0x5a5450], ['horse', -198, 257, 3.14, 0x6a4024], ['carriage', -163, 330, 0, 0x4a1a22]],
    tint: {
      0: { stone: 0xe6d6b8, petalA: 0xe0102f, petalB: 0x2a9d8f },
    },
  },
  [ZoneId.Highlands]: {
    id: ZoneId.Highlands,
    key: 'highlands',
    name: 'Northern Highlands',
    subtitle: 'The unwritten margin at the top of the atlas',
    blurb: 'A long loch with a castle on its island, the Stones of Callan, a viaduct glen and the granite burgh of Dunmarrow.',
    spawn: [0, -192],
    spawnYaw: 0.1,
    sites: [[60, 110], [-200, -200], [330, 40]],
    siteNames: ['Heather Moor', 'Pass of the Ravens', 'Eastern Corrie'],
    boss: [HIGHLANDS.stones[0], HIGHLANDS.stones[1]],
    bossName: 'The Cailleach, Winter Warden',
    pois: [['Eilean Mhor Castle', HIGHLANDS.castle[0], HIGHLANDS.castle[1]], ['Stones of Callan', HIGHLANDS.stones[0], HIGHLANDS.stones[1]], ['Glen Viaduct', HIGHLANDS.viaduct[0], HIGHLANDS.viaduct[1]], ['Loch Dubh', -200, -60], ['Ben Ardach', 0, 400], ['Old Man of Storr', 380, -200]],
    vehicles: [['horse', 8, -186, 0.1, 0x6a4024], ['horse', 255, 178, 0, 0x1a1210], ['carriage', 291, 250, 0, 0x1e4a2a], ['sloop', -20, -95, 1.4, 0x8a1a1a], ['oruwa', -120, -40, 1.2, 0x8a5a3a], ['jeep', 16, -182, 0.1, 0x3a4a3a]],
    water: { level: HIGHLANDS.lochLevel, x0: -480, x1: 250, z0: -170, z1: 140 },
    tint: {
      0: { grassBase: 0x2a3a24, grassTip: 0x141c10, petalA: 0x9a4ab0, petalB: 0xd8a0e0, stone: 0xb8b4ac },
    },
  },
};

export function zoneById(id: number): ZoneDef {
  return ZONES[(id in ZONES ? id : 0) as ZoneId];
}
