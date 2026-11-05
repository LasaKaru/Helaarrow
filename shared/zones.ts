import { CHINA, ZoneId, BAGAN, LANKAPURA, KANDY, YALA, LANKA, WONDERS, HIGHLANDS, YAMATO, JOSEON, ANURADHA, SILK, ANGKOR, HIMAL, MARGIN } from './terrain';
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
  vehicles: ['tuktuk' | 'jeep' | 'bike' | 'oruwa' | 'balloon' | 'horse' | 'carriage' | 'elephant' | 'sloop' | 'sampan' | 'monara', number, number, number, number][];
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
    pois: [['Mesa Castle', -40, 470], ['Black Cathedral', -260, 400], ['North Colonnade', 210, 420], ['East Colonnade', 360, 180], ['West Gate', -400, -170], ['The Monolith', 330, -330], ['South Cathedral', 60, -470], ['Hollow Gate', -150, 430], ['The Catacombs of the Bone Saints', -200, -250], ['Warden’s Ring', -10, 218]],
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
  [ZoneId.Yamato]: {
    id: ZoneId.Yamato,
    key: 'yamato',
    name: 'Yamato Province',
    subtitle: 'Cherry petals on the old capital road',
    blurb: 'A golden pavilion on a still lake, a white castle on its hill, a mountain of a thousand torii, a keyhole tomb and the castle town of Kyōhana.',
    spawn: [0, -192],
    spawnYaw: 0.15,
    sites: [[110, -20], [-200, -160], [300, 60]],
    siteNames: ['Plum Orchard', 'Terraced Paddies', 'Cedar Pass'],
    boss: [YAMATO.field[0], YAMATO.field[1]],
    bossName: 'Ō-Tengu, the Storm Warden',
    pois: [['Golden Pavilion', YAMATO.pavilion[0], YAMATO.pavilion[1]], ['Floating Torii', YAMATO.torii[0], YAMATO.torii[1]], ['White Heron Castle', YAMATO.castle[0], YAMATO.castle[1]], ['Mountain of a Thousand Torii', YAMATO.inari[0], YAMATO.inari[1]], ['Five-Storey Pagoda', YAMATO.pagoda[0], YAMATO.pagoda[1]], ['Great Buddha Hall', YAMATO.todaiji[0], YAMATO.todaiji[1]], ['Keyhole Tomb', YAMATO.kofun[0], YAMATO.kofun[1]], ['Field of Swords', YAMATO.field[0], YAMATO.field[1]], ['The Sacred Mountain', 0, 640], ['Shirakawa-gō', -330, 40], ['Ōmi Lakeside', -50, 128], ['Tanada Hamlet', -250, -232], ['Temple of the Stone Garden', YAMATO.zen[0], YAMATO.zen[1]], ['Kumo-no-yu Hot Springs', YAMATO.onsen[0], YAMATO.onsen[1]], ['The Bamboo Path', YAMATO.bamboo[1][0], YAMATO.bamboo[1][1]], ['Hidden Village of Iga', YAMATO.dojo[0], YAMATO.dojo[1]], ['Teahouse of the Moon', YAMATO.tea[0], YAMATO.tea[1]], ['The Sumo Ring', YAMATO.sumo[0], YAMATO.sumo[1]], ['Shrine of the Four Winds', -160, 200]],
    vehicles: [['horse', 10, -186, 0.15, 0x3a2414], ['horse', 262, -200, 0, 0xe8e0d0], ['oruwa', -80, 30, 1.6, 0x8a2a1a], ['sampan', -72, 44, -1.6, 0x6a4a2a], ['horse', 52, 239, 1.57, 0xf0e8dc], ['horse', 52, 242.5, 1.57, 0x2a1a12], ['balloon', -30, -170, 0, 0xe0102f], ['jeep', 18, -182, 0.15, 0x3a3a3a]],
    water: { level: YAMATO.lakeLevel, x0: -310, x1: -40, z0: -20, z1: 190 },
    tint: {
      0: { grassBase: 0x2e3a22, grassTip: 0x151b0e, petalA: 0xf2a0b8, petalB: 0xffd6e2, stone: 0xbcb6aa },
    },
  },
  [ZoneId.Joseon]: {
    id: ZoneId.Joseon,
    key: 'joseon',
    name: 'Joseon Valley',
    subtitle: 'Painted eaves above the river of the kingdom',
    blurb: 'A palace behind its great gate, a temple of stone terraces and twin pagodas, a fortress wall, a star-watching tower, dolmens older than kings and the hanok city of Hanyang.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[100, -60], [-150, 100], [280, 140]],
    siteNames: ['Persimmon Grove', 'Reed Bank', 'Maple Ridge'],
    boss: [JOSEON.fortress[0], JOSEON.fortress[1]],
    bossName: 'Bulgasari, the Iron Warden',
    pois: [['Gyeongbok Palace', JOSEON.palace[0], JOSEON.palace[1]], ['Gate of Light', JOSEON.palace[0], JOSEON.palace[1] - 58], ['Temple of the Buddha Land', JOSEON.temple[0], JOSEON.temple[1]], ['Fortress of Hwaseong', JOSEON.fortress[0], JOSEON.fortress[1]], ['Star-Gazing Tower', JOSEON.observatory[0], JOSEON.observatory[1]], ['Dolmen Field', JOSEON.dolmens[0], JOSEON.dolmens[1]], ['The Han River', JOSEON.riverX, -300], ['Seorak Peaks', 640, 60], ['Hahoe Folk Village', -150, 330], ['Andong Yangban Village', 180, 120], ['Baekdam Hermitage', 320, -60], ['Hanok Guesthouse', JOSEON.guesthouse[0], JOSEON.guesthouse[1]], ['Kimjang Yard', JOSEON.kimchi[0], JOSEON.kimchi[1]], ['Royal Tomb of Geonwon', JOSEON.tomb[0], JOSEON.tomb[1]], ['Hahoe Mask-Dance Yard', JOSEON.maskStage[0], JOSEON.maskStage[1]], ['Ssireum Ring', JOSEON.ssireum[0], JOSEON.ssireum[1]], ['Shrine of the Five Directions', -280, 80]],
    vehicles: [['horse', 10, -186, 0, 0x5a3a1e], ['horse', -240, -205, 0, 0x2a1a10], ['oruwa', JOSEON.riverX + 2, -40, 0, 0x6a4a2a], ['sampan', -70, 72, 3.1, 0x5a3a22], ['balloon', 40, -170, 0, 0x2a6a4a], ['jeep', 18, -182, 0, 0x3a4a3a]],
    water: { level: JOSEON.riverLevel, x0: -200, x1: 20, z0: -480, z1: 480 },
    tint: {
      0: { grassBase: 0x3a3a1e, grassTip: 0x1c1a0a, petalA: 0xd8482a, petalB: 0xf2a01e, stone: 0xc4beb0 },
    },
  },
  [ZoneId.Anuradhapura]: {
    id: ZoneId.Anuradhapura,
    key: 'anuradhapura',
    name: 'Kingdom of Anuradhapura',
    subtitle: 'White dagobas above the ancient tanks',
    blurb: 'The Great Stupa on its elephant wall, red-brick Jetavana, the Sacred Bo Tree, the twin ponds, the rock temple of Isurumuniya, a tank as wide as a sea and the royal city of Vijithapura.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-150, -160], [90, 30], [-150, 170]],
    siteNames: ['Lotus Pond', 'Monks’ Refectory', 'Moonstone Steps'],
    boss: [ANURADHA.field[0], ANURADHA.field[1]],
    bossName: 'Riri Yaka, the Blood Warden',
    pois: [['Ruwanweli Seya', ANURADHA.ruwanweli[0], ANURADHA.ruwanweli[1]], ['Jetavana Dagoba', ANURADHA.jetavana[0], ANURADHA.jetavana[1]], ['Thuparama', ANURADHA.thuparama[0], ANURADHA.thuparama[1]], ['Sri Maha Bodhi', ANURADHA.bodhi[0], ANURADHA.bodhi[1]], ['The Twin Ponds', ANURADHA.ponds[0], ANURADHA.ponds[1]], ['Isurumuniya', ANURADHA.isurumuniya[0], ANURADHA.isurumuniya[1]], ['Samadhi Buddha', ANURADHA.samadhi[0], ANURADHA.samadhi[1]], ['The Brazen Palace', ANURADHA.brazen[0], ANURADHA.brazen[1]], ['Field of the Elephant Kings', ANURADHA.field[0], ANURADHA.field[1]], ['Tissa Wewa', ANURADHA.tank[0], ANURADHA.tank[1]], ['Mihintale', 660, 200], ['Abhayagiri', -60, 640], ['Wewa Gama', -70, 10], ['Mihintale Road Village', 330, 40], ['Ritigala Forest Hamlet', -300, -220], ['Dambulla Cave Temple', ANURADHA.dambulla[0], ANURADHA.dambulla[1]], ['Shrine of the Sacred Fire', -320, 160]],
    vehicles: [['elephant', 14, -184, 0, 0x8a1f2a], ['tuktuk', 8, -180, 0, 0xe2a72e], ['bike', 4, -178, 0, 0x1e3bd6], ['horse', 262, 186, 0, 0xd8d0c0], ['oruwa', -150, 40, 1.6, 0x8a5a2a], ['jeep', 20, -182, 0, 0x5a6a3a]],
    water: { level: ANURADHA.tankLevel, x0: -315, x1: -105, z0: -32, z1: 112 },
    tint: {
      0: { grassBase: 0x3a4a1e, grassTip: 0x1a2a0c, petalA: 0xf2f0e8, petalB: 0xe8a0b8, stone: 0xdcd6c8 },
    },
  },
  [ZoneId.SilkRoad]: {
    id: ZoneId.SilkRoad,
    key: 'silkroad',
    name: 'The Silk Road',
    subtitle: 'Caravans across the dune sea',
    blurb: 'A dune sea and a palm oasis, a caravanserai where the roads meet, a mud-brick citadel on its hill, wind-carved rocks, a city the sand buried and the blue domes of Marakanda.',
    spawn: [0, -192],
    spawnYaw: 0.1,
    sites: [[-40, -120], [150, 60], [-120, 160]],
    siteNames: ['Salt Well', 'Mulberry Grove', 'Old Watchtower'],
    boss: [SILK.field[0], SILK.field[1]],
    bossName: 'Azhdaha, the Dune Warden',
    pois: [['The Oasis', SILK.oasis[0], SILK.oasis[1]], ['The Caravanserai', SILK.caravanserai[0], SILK.caravanserai[1]], ['The Mud-Brick Citadel', SILK.citadel[0], SILK.citadel[1]], ['Wind-Carved Rocks', SILK.yardangs[0], SILK.yardangs[1]], ['The Buried City', SILK.buried[0], SILK.buried[1]], ['The Singing Sands', SILK.field[0], SILK.field[1]], ['The Dune Sea', -300, 120], ['The Heavenly Mountains', 0, 640], ['Tash Rabat Yurts', -330, -10], ['Oasis Hamlet', -140, -20], ['Caravan Well', 320, 60]],
    vehicles: [['horse', 10, -186, 0.1, 0x8a5a2a], ['horse', 262, -186, 0, 0x2a1a10], ['jeep', 18, -182, 0.1, 0xc8a46a], ['bike', 4, -180, 0.1, 0xa8323a], ['balloon', -20, -170, 0, 0x2a6aa8], ['oruwa', -60, 30, 0.4, 0x8a5a2a]],
    water: { level: SILK.oasisLevel, x0: -105, x1: -15, z0: 8, z1: 72 },
    tint: {
      0: { paper: 0xf2e4c4, grassBase: 0x8a7a3a, grassTip: 0x5a4a1e, petalA: 0xe8a02a, petalB: 0xa8323a, stone: 0xdcc49a, fog: 0xf0dcb8 },
    },
  },
  [ZoneId.Angkor]: {
    id: ZoneId.Angkor,
    key: 'angkor',
    name: 'Angkor Jungle',
    subtitle: 'Stone faces smiling through the jungle',
    blurb: 'A temple-mountain inside its moat, the smiling face towers of Bayon, ruins gripped by giant roots, a great lake with a floating village that rises with the monsoon, and the royal city of Yasodharapura.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-60, -100], [130, 60], [-130, 160]],
    siteNames: ['Banyan Shrine', 'Sugar Palm Grove', 'Laterite Quarry'],
    boss: [ANGKOR.field[0], ANGKOR.field[1]],
    bossName: 'Kala Rahu, the Eclipse Warden',
    pois: [['Angkor Temple-Mountain', ANGKOR.wat[0], ANGKOR.wat[1]], ['Bayon', ANGKOR.bayon[0], ANGKOR.bayon[1]], ['Ta Prohm', ANGKOR.taprohm[0], ANGKOR.taprohm[1]], ['Tonlé Sap', ANGKOR.lake[0], ANGKOR.lake[1]], ['Terrace of the Elephants', ANGKOR.elephants[0], ANGKOR.elephants[1]], ['Phnom Bakheng', ANGKOR.bakheng[0], ANGKOR.bakheng[1]], ['The Churning Field', ANGKOR.field[0], ANGKOR.field[1]], ['The Gate of Faces', ANGKOR.gate[0], ANGKOR.gate[1]], ['Kulen Hills', 0, 640], ['Srah Srang Village', 130, -230], ['Banteay Hamlet', -330, 100], ['Kulen Foothill Village', 330, 30]],
    vehicles: [['elephant', 14, -184, 0, 0x8a6a1e], ['tuktuk', 8, -180, 0, 0x2a6a4a], ['bike', 4, -178, 0, 0xc8321e], ['oruwa', 200, -60, 1.2, 0x6a4a2a], ['sampan', 252, -95, 0.4, 0x7a3a1e], ['oruwa', 22, 90, 1.57, 0x6a4a2a], ['jeep', 20, -182, 0, 0x3a4a2a]],
    water: { level: ANGKOR.waterLevel, x0: -30, x1: 312, z0: -118, z1: 200 },
    tint: {
      0: { grassBase: 0x24401e, grassTip: 0x10200c, petalA: 0xe8a02a, petalB: 0xf2f0e8, stone: 0xb8b0a0, fog: 0xd8e0d0 },
    },
  },
  [ZoneId.Himalaya]: {
    id: ZoneId.Himalaya,
    key: 'himalaya',
    name: 'The High Himalaya',
    subtitle: 'Prayer flags on the roof of the world',
    blurb: 'A monastery clinging to a cliff, a white dzong above the gorge, rope bridges, a great chorten watching with painted eyes, a turquoise lake, glaciers and the walled city of Dzongkhar.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-80, -150], [210, -60], [-120, 120]],
    siteNames: ['Mani Stone Cairn', 'Yak Pasture', 'Juniper Shrine'],
    boss: [HIMAL.field[0], HIMAL.field[1]],
    bossName: 'The Migoi, the Snow Warden',
    pois: [['Tiger’s Nest', HIMAL.ledge[0], HIMAL.ledge[1]], ['The White Dzong', HIMAL.dzong[0], HIMAL.dzong[1]], ['The Great Chorten', HIMAL.chorten[0], HIMAL.chorten[1]], ['Turquoise Lake', HIMAL.lake[0], HIMAL.lake[1]], ['The Rope Bridges', HIMAL.bridges[0], -53], ['The Windhorse Plateau', HIMAL.field[0], HIMAL.field[1]], ['The Glacier', HIMAL.glacier[0], HIMAL.glacier[1]], ['Mani Wall', -150, -175], ['The Snow Peaks', 0, 640], ['Shingkhar', 120, -240], ['Lingshi', -330, 20], ['Drokpa Camp', 300, 60], ['The Crystal Caves', HIMAL.crystal[0], HIMAL.crystal[1]], ['Shrine of the Singing Bowls', -360, -120]],
    vehicles: [['horse', 10, -186, 0, 0x6a4024], ['horse', -250, -195, 0, 0xe8e0d0], ['bike', 4, -180, 0, 0xc8321e], ['jeep', 18, -182, 0, 0x6a2a1e], ['balloon', -20, -170, 0, 0xe8a02a]],
    water: { level: HIMAL.waterLevel, x0: -480, x1: 480, z0: -210, z1: 40 },
    tint: {
      0: { grassBase: 0x5a6a3a, grassTip: 0x2a3a1e, petalA: 0xc8321e, petalB: 0x2a4aa8, stone: 0xc8c4bc, fog: 0xe4ecf2 },
    },
  },
  [ZoneId.Margin]: {
    id: ZoneId.Margin,
    key: 'margin',
    name: 'The Margin',
    subtitle: 'Where the scroll runs out of ink',
    blurb: 'A blank sheet of paper stretching to the edge of the world, and above it the last drawn islands drifting in the sky — a floating library, an open book, a quill-spire, a tower no one finished — and the half-drawn town of Marginalia.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-80, -40], [120, 60], [-120, 160]],
    siteNames: ['Ink Blot', 'Smudged Line', 'Erased Corner'],
    boss: [MARGIN.field[0], MARGIN.field[1]],
    bossName: 'The Blot, the Margin Warden',
    pois: [...MARGIN.islands.map(([name, x, z]) => [name, x, z] as [string, number, number]), ['The Scribe’s Desk', MARGIN.desk[0], MARGIN.desk[1]], ['The Blank Page', MARGIN.field[0], MARGIN.field[1]]],
    vehicles: [['horse', 10, -186, 0, 0xf4f2ec], ['balloon', -20, -170, 0, 0x1a1a1a], ['bike', 4, -180, 0, 0x2a2a2a], ['jeep', 18, -182, 0, 0x8a8a8a]],
    tint: {
      0: { paper: 0xf6f3ea, grassBase: 0x6a6a64, grassTip: 0x2a2a28, petalA: 0x1a1a1a, petalB: 0xb5121b, stone: 0xdedad2, fog: 0xf2efe6 },
    },
  },
  [ZoneId.Bagan]: {
    id: ZoneId.Bagan,
    key: 'bagan',
    name: 'Bagan',
    subtitle: 'A thousand temples on the Irrawaddy',
    blurb: 'A dry plain scattered with thousands of brick temples and gilded stupas: white Ananda and its golden spire, golden Shwezigon, the great brick pyramid of Dhammayangyi, Bupaya on the river bank, Mount Popa rising on the horizon — and the old royal city of Arimaddana.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-120, -110], [130, 120], [-60, 70]],
    siteNames: ['Lacquer Kiln', 'Toddy Palm Grove', 'Ruined Stupa'],
    boss: [BAGAN.field[0], BAGAN.field[1]],
    bossName: 'Bilu Ma, the Ogress Warden',
    pois: [['Ananda Temple', BAGAN.ananda[0], BAGAN.ananda[1]], ['Shwezigon Pagoda', BAGAN.shwezigon[0], BAGAN.shwezigon[1]], ['Dhammayangyi', BAGAN.dhamma[0], BAGAN.dhamma[1]], ['Thatbyinnyu', BAGAN.thatbyinnyu[0], BAGAN.thatbyinnyu[1]], ['Bupaya', BAGAN.bupaya[0], BAGAN.bupaya[1]], ['Mount Popa', BAGAN.popa[0], BAGAN.popa[1]], ['The Irrawaddy', BAGAN.riverX, 0], ['The Ogress’s Court', BAGAN.field[0], BAGAN.field[1]], ['Minnanthu', 330, 40], ['Myinkaba', -140, -210], ['Nyaung-U', -120, 320]],
    vehicles: [['horse', 10, -186, 0, 0x8a6a4a], ['balloon', -20, -170, 0, 0xc8321e], ['balloon', 60, -150, 0, 0xe8c02a], ['bike', 4, -180, 0, 0x2a5aa8], ['sampan', -252, -72, 0, 0x6a4a2a]],
    water: { level: BAGAN.waterLevel, x0: -310, x1: -170, z0: -480, z1: 480 },
    tint: {
      0: { grassBase: 0x8a8a4a, grassTip: 0x4a4a22, petalA: 0xe8a02a, petalB: 0xc8321e, stone: 0xc87a52, fog: 0xf0e2c8 },
    },
  },
  [ZoneId.Lankapura]: {
    id: ZoneId.Lankapura,
    key: 'lankapura',
    name: 'Ravana’s Kingdom',
    subtitle: 'Lankapura, the realm of the Hela king',
    blurb: 'Green hill country of the old legends: Ravana Falls pouring off the escarpment, Ravana Cave in the cliff, the golden palace on Mount Trikuta, the ashoka grove of Ashok Vatika, the hot wells of Kanniya, the red earth of Ussangoda — and Weragantota, where the peacock chariot Dandu Monara lands.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-120, -110], [80, 40], [130, 220]],
    siteNames: ['Veena Players’ Rest', 'Herb Garden of the Physicians', 'Moonstone Steps'],
    boss: [LANKAPURA.field[0], LANKAPURA.field[1]],
    bossName: 'The Ten-Faced Shadow',
    pois: [['Ravana Falls', LANKAPURA.falls[0], LANKAPURA.falls[1]], ['Ravana Cave', LANKAPURA.cave[0], LANKAPURA.cave[1]], ['Trikuta Palace', LANKAPURA.palace[0], LANKAPURA.palace[1]], ['Ashok Vatika', LANKAPURA.vatika[0], LANKAPURA.vatika[1]], ['Weragantota', LANKAPURA.weragantota[0], LANKAPURA.weragantota[1]], ['Kanniya Hot Wells', LANKAPURA.kanniya[0], LANKAPURA.kanniya[1]], ['Ussangoda', LANKAPURA.ussangoda[0], LANKAPURA.ussangoda[1]], ['The Court of Ten Faces', LANKAPURA.field[0], LANKAPURA.field[1]], ['Ravana Ella Village', -120, 90], ['Sita Kotuwa', 320, 50], ['Dowa', -80, 290]],
    vehicles: [['monara', LANKAPURA.weragantota[0], LANKAPURA.weragantota[1], 0.3, 0x1e5aa8], ['monara', LANKAPURA.palace[0] + 8, LANKAPURA.palace[1] - 14, 3.14, 0x2a8a6a], ['elephant', 14, -184, 0, 0x6a625e], ['horse', 8, -186, 0, 0x5a3a1e], ['tuktuk', 4, -180, 0, 0xc8321e], ['jeep', 20, -182, 0, 0x4a5a3a], ['oruwa', -148, -14, 3.14, 0x8a5a3a]],
    water: { level: LANKAPURA.waterLevel, x0: -200, x1: -100, z0: -480, z1: 50 },
    tint: {
      0: { grassBase: 0x4a7a3a, grassTip: 0x1e4a22, petalA: 0xe8302a, petalB: 0xf2c22e, stone: 0x9a8a72, fog: 0xe4ead8 },
    },
  },
  [ZoneId.Kandy]: {
    id: ZoneId.Kandy,
    key: 'kandy',
    name: 'The Hill Country',
    subtitle: 'Kandy, the Temple of the Tooth and Sri Pada',
    blurb: 'The last royal city of the island in its valley of tea hills: the Temple of the Tooth with its golden roof and octagon on the shore of Kandy Lake, the royal audience hall, the palms of Peradeniya — and Sri Pada rising alone in the north-west, its pilgrim path lit by lanterns all night until the sun comes up behind the summit.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-100, -90], [150, 120], [-70, 70]],
    siteNames: ['Lime Kiln Clearing', 'Spice Garden', 'Old Bo Tree'],
    boss: [KANDY.field[0], KANDY.field[1]],
    bossName: 'Andhakara, the Lamp-Eater',
    pois: [['Temple of the Tooth', KANDY.temple[0], KANDY.temple[1]], ['Kandy Lake', KANDY.lake[0], KANDY.lake[1]], ['Royal Audience Hall', KANDY.palace[0], KANDY.palace[1]], ['Sri Pada', KANDY.peak[0], KANDY.peak[1]], ['Peradeniya Gardens', KANDY.garden[0], KANDY.garden[1]], ['The Lampless Glade', KANDY.field[0], KANDY.field[1]], ['Nallathanniya', -10, 140], ['Degaldoruwa', 80, -130], ['Ambewela Tea Lines', 320, 60]],
    vehicles: [['elephant', 14, -184, 0, 0x5e5854], ['horse', 8, -186, 0, 0x6a4024], ['tuktuk', 4, -180, 0, 0x2a6a4a], ['bike', 0, -178, 0, 0xc8321e], ['jeep', 20, -182, 0, 0x3a4a3a], ['oruwa', 40, 12, 1.57, 0x8a5a3a], ['oruwa', 70, 26, 1.57, 0x6a4a2a]],
    water: { level: KANDY.waterLevel, x0: -35, x1: 115, z0: -8, z1: 48 },
    tint: {
      0: { grassBase: 0x3f7a3a, grassTip: 0x1a4a22, petalA: 0xe8457a, petalB: 0xf2c22e, stone: 0xb8b0a0, fog: 0xe6ece2 },
    },
  },
  [ZoneId.Yala]: {
    id: ZoneId.Yala,
    key: 'yala',
    name: 'The Southern Shore',
    subtitle: 'Yala, the reefs of Hikkaduwa and Trincomalee',
    blurb: 'The dry south of the island: leopards on the granite rocks of Yala, elephant herds at the waterholes, the rock temple of Sithulpawwa — and along the east the Indian Ocean, with coral gardens shallow enough to dive, a sunken ship off Trincomalee, and Swami Rock standing out of the surf.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-100, -60], [0, 200], [-270, 150]],
    siteNames: ['Thorn Scrub Clearing', 'Old Tank Bund', 'Rock Pool'],
    boss: [YALA.field[0], YALA.field[1]],
    bossName: 'Lunu Yakinni, the Salt Witch',
    pois: [['Hikkaduwa Coral Garden', YALA.reef[0], YALA.reef[1]], ['The Trincomalee Wreck', YALA.wreck[0], YALA.wreck[1]], ['Swami Rock', YALA.swami[0], YALA.swami[1]], ['Sithulpawwa', YALA.sithulpawwa[0], YALA.sithulpawwa[1]], ['Elephant Rock', YALA.elephantRock[0], YALA.elephantRock[1]], ['Leopard Rocks', YALA.leopardRocks[0], YALA.leopardRocks[1]], ['Yala Safari Lodge', YALA.lodge[0], YALA.lodge[1]], ['The Salt Pans', YALA.field[0], YALA.field[1]], ['Kirinda', 150, 20], ['Tissa', -120, 250], ['Katagamuwa', 110, -230]],
    vehicles: [['jeep', 16, -182, 0, 0x5a6a3a], ['jeep', 62, -126, 0.6, 0x3a4a3a], ['elephant', 10, -186, 0, 0x5e5854], ['horse', 6, -184, 0, 0x6a4024], ['tuktuk', 2, -180, 0, 0x2a6a4a], ['bike', -2, -178, 0, 0xc8321e], ['oruwa', 205, -40, 1.57, 0x8a5a3a], ['oruwa', 210, -150, 1.57, 0x6a4a2a]],
    water: { level: YALA.waterLevel, x0: 160, x1: 650, z0: -650, z1: 650 },
    tint: {
      0: { grassBase: 0x8a8a4a, grassTip: 0x5a6a2a, petalA: 0xe8a02a, petalB: 0xe8457a, stone: 0xc8b8a0, fog: 0xf0e8d8 },
    },
  },
  [ZoneId.China]: {
    id: ZoneId.China,
    key: 'china',
    name: 'The Middle Kingdom',
    subtitle: 'The Li River, the Terracotta Army and the Yellow Mountain',
    blurb: 'Green karst towers standing in the Li River, the Giant Buddha carved into a red cliff above the water, the clay army of the First Emperor in its pit below the Lishan mound, rice terraces climbing the Dragon’s Backbone, the granite Yellow Mountain above its sea of cloud — and Chang’an, the city at the end of the Silk Road.',
    spawn: [0, -192],
    spawnYaw: 0,
    sites: [[-80, -40], [120, 175], [-60, 230]],
    siteNames: ['Tea Pavilion', 'Mulberry Farm', 'Old Beacon Tower'],
    boss: [CHINA.field[0], CHINA.field[1]],
    bossName: 'Nian, the New Year Beast',
    pois: [['The Giant Buddha', CHINA.buddha[0], CHINA.buddha[1]], ['The Terracotta Army', CHINA.pits[0], CHINA.pits[1]], ['The Lishan Mound', CHINA.mound[0], CHINA.mound[1]], ['The Yellow Mountain', CHINA.huangshan[0], CHINA.huangshan[1]], ['The Dragon’s Backbone', CHINA.terraces[0], CHINA.terraces[1]], ['The Li River', CHINA.riverX, 0], ['The Firecracker Court', CHINA.field[0], CHINA.field[1]], ['Yangshuo', -140, 40], ['Hongcun', 130, -80], ['Longji', 215, 115]],
    vehicles: [['horse', 10, -186, 0, 0x6a4024], ['carriage', 16, -182, 0, 0x8a2a1a], ['horse', 4, -184, 0, 0xd8d0c0], ['sampan', -232, -60, 0, 0x6a4a2a], ['sampan', -208, 120, 0, 0x5a3a22]],
    water: { level: CHINA.waterLevel, x0: -300, x1: -160, z0: -480, z1: 480 },
    tint: {
      0: { grassBase: 0x5a8a3a, grassTip: 0x2a5a2a, petalA: 0xf2a0b4, petalB: 0xc8321e, stone: 0xb8b4ac, fog: 0xe8ece4 },
    },
  },
};

export function zoneById(id: number): ZoneDef {
  return ZONES[(id in ZONES ? id : 0) as ZoneId];
}
