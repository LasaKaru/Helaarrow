import { hypot, hypot3 } from './fastmath';
/**
 * Analytic, zone-dependent height field shared by gameplay (CPU), the server
 * and the GPU grass shader. Keeping it analytic means every system
 * (character feet, grass blades, arrows, AI) agrees on the ground without
 * shipping heightmaps.
 *
 * IMPORTANT: `TERRAIN_GLSL` must stay a 1:1 port of the TypeScript below.
 * A browser test (tests/terrain-gpu) samples both and compares them.
 */

/** Radius of the playable area. Beyond it the terrain rises into a rim. */
export const PLAY_RADIUS = 480;
/** Where the outer rim of hills begins to rise. */
export const RIM_START = 440;
export const RIM_END = 650;
export const RIM_HEIGHT = 34;
/** Horizon scenery (mountain ranges, giant towers) sits this much further out than it was drawn for the old 300 m world. */
export const HORIZON_SCALE = 1.45;

export enum ZoneId {
  Meadows = 0,
  Lanka = 1,
  Wonders = 2,
  Highlands = 3,
  Yamato = 4,
  Joseon = 5,
  Anuradhapura = 6,
  SilkRoad = 7,
  Angkor = 8,
  Himalaya = 9,
  Margin = 10,
  Bagan = 11,
  Lankapura = 12,
  Kandy = 13,
  Yala = 14,
  China = 15,
  Rus = 16,
  Amazon = 17,
  Rhine = 18,
  Anatolia = 19,
  Poland = 20,
  France = 21,
  Mexico = 22,
  Ayutthaya = 23,
  Nile = 24,
}

let zone: ZoneId = ZoneId.Meadows;

/** Select which zone's height field `terrainHeight` evaluates. */
export function setTerrainZone(z: ZoneId): void {
  zone = z;
}

export function terrainZone(): ZoneId {
  return zone;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

/** Blend `h` toward `target` inside r0, back to `h` beyond r1. */
function flatten(h: number, x: number, z: number, cx: number, cz: number, r0: number, r1: number, target: number): number {
  const d = hypot(x - cx, z - cz);
  return mix(target, h, smoothstep(r0, r1, d));
}

function rim(x: number, z: number): number {
  return smoothstep(RIM_START, RIM_END, hypot(x, z)) * RIM_HEIGHT;
}

// --- Zone features (shared constants, also used by world builders) -----------------------
/** Bone Meadows: the sunken catacombs of the bone saints (a pit roofed over by the builders). */
export const MEADOWS = {
  catacomb: [-200, -250] as const,
  /** The player's cottage (F36): no grass on its floor. */
  home: [36, -158] as const,
  /** Half-sizes of the sunken vault and the floor level it is dug down to. */
  catacombHalf: [20, 15] as const,
  catacombFloor: -5,
};

export const LANKA = {
  sigiriya: [0, 205] as const,
  /** Nine Arch valley centre line: z = valleyZ + valleyAmp * sin(x * valleyFreq) */
  valleyZ: -120,
  valleyAmp: 25,
  valleyFreq: 0.012,
  bridgeX: -100,
};

export const WONDERS = {
  colosseum: [0, 150] as const,
  taj: [-150, -60] as const,
  pyramid: [140, -40] as const,
  pyramidHalf: 22,
  pyramidTopHalf: 7,
  pyramidHeight: 22,
  pyramidSteps: 9,
};

/** The Northern Highlands (Act VI): a long loch with a castle island, a stone circle, a viaduct glen. */
export const HIGHLANDS = {
  /** Loch centre line: z = lochZ + lochAmp * sin(x * lochFreq); deepest along the line. */
  lochZ: -40,
  lochAmp: 60,
  lochFreq: 0.006,
  lochWidth: 42,
  lochLevel: -9,
  castle: [-60, -61] as const,
  stones: [150, 165] as const,
  viaduct: [-250, 140] as const,
};

/** Yamato Province (ancient Japan): a lake with a golden pavilion, a castle hill, Inari's torii hill, a keyhole tomb, rice terraces. */
export const YAMATO = {
  lake: [-120, 40] as const,
  /** Lake ellipse half-axes (x, z) and water level. */
  lakeA: 70,
  lakeB: 45,
  lakeLevel: -4,
  pavilion: [-128, 52] as const,
  torii: [-118, 2] as const,
  castle: [150, 120] as const,
  castleTop: 15,
  inari: [-40, -250] as const,
  pagoda: [40, -40] as const,
  todaiji: [200, -110] as const,
  kofun: [-250, 120] as const,
  field: [-20, 210] as const,
  /** Built on stone plinths over the natural ground (README §12.7, F8). */
  zen: [-120, -120] as const,
  onsen: [-160, 280] as const,
  bamboo: [[-150, -262], [-138, -300], [-116, -334], [-104, -372]] as const,
  dojo: [-360, 160] as const,
  tea: [-280, 200] as const,
  sumo: [240, 20] as const,
};

/** Joseon Valley (ancient Korea): the Han river, a palace, a mountain temple, a fortress, an observatory, dolmens. */
export const JOSEON = {
  /** River centre line: x = riverX + riverAmp * sin(z * riverFreq). */
  riverX: -90,
  riverAmp: 40,
  riverFreq: 0.007,
  riverLevel: -5,
  palace: [10, 170] as const,
  temple: [-240, -40] as const,
  templeTop: 9,
  fortress: [210, -150] as const,
  observatory: [110, 30] as const,
  dolmens: [-180, 240] as const,
  /** Built on plinths over the natural ground (F9). */
  guesthouse: [-250, 120] as const,
  kimchi: [-205, 86] as const,
  tomb: [80, -215] as const,
  maskStage: [-240, 318] as const,
  ssireum: [60, 340] as const,
};

/** Kingdom of Anuradhapura (ancient Sri Lanka): a great tank, white dagobas, the Bo tree, twin ponds, a rock temple. */
export const ANURADHA = {
  /** The tank (wewa): ellipse centre, half-axes and water level. */
  tank: [-210, 40] as const,
  tankA: 100,
  tankB: 68,
  tankLevel: -4,
  ruwanweli: [40, 110] as const,
  jetavana: [210, -20] as const,
  thuparama: [-30, 220] as const,
  bodhi: [-80, 120] as const,
  ponds: [130, -120] as const,
  /** Water level in the twin ponds (they are carved below the precinct). */
  pondLevel: 1.6,
  isurumuniya: [-120, -70] as const,
  samadhi: [-20, -60] as const,
  brazen: [140, 200] as const,
  field: [-240, 250] as const,
  /** The Dambulla cave temples under their great rock. */
  dambulla: [300, -150] as const,
};

/** The Silk Road: a dune sea, an oasis, a caravanserai, a mud-brick citadel, wind-carved rocks and a buried city. */
export const SILK = {
  oasis: [-60, 40] as const,
  oasisA: 42,
  oasisB: 30,
  oasisLevel: -2,
  caravanserai: [90, -40] as const,
  citadel: [200, 160] as const,
  citadelTop: 14,
  yardangs: [-230, -130] as const,
  buried: [-210, 210] as const,
  field: [40, 270] as const,
};

/** The Khmer jungle: a moated temple-mountain, the face towers of Bayon, root-bound ruins, a great lake with a floating village. */
export const ANGKOR = {
  wat: [40, 140] as const,
  /** Moat: outer and inner half-sizes (x, z) of the rectangular ring; the causeway crosses the south side. */
  moatOuter: [64, 56] as const,
  moatInner: [52, 44] as const,
  bayon: [-170, -30] as const,
  /** The stupa lookout: a stone terrace looking across the moat to the temple-mountain, and its stupa. */
  lookout: [-30, 50] as const,
  stupa: [-46, 70] as const,
  taprohm: [-210, 210] as const,
  lake: [230, -60] as const,
  lakeA: 78,
  lakeB: 56,
  /** One water level for the lake and the moat; monsoon rain floods above it. */
  waterLevel: 0,
  elephants: [-110, 70] as const,
  bakheng: [-40, 300] as const,
  bakhengTop: 16,
  field: [260, 190] as const,
  gate: [0, -110] as const,
};

/** The High Himalaya: a river gorge with rope bridges, a cliff monastery, a dzong, a great chorten, a turquoise lake, glaciers. */
export const HIMAL = {
  /** River centre line: z = riverZ + riverAmp * sin(x * riverFreq); its bed is carved to riverBed. */
  riverZ: -40,
  riverAmp: 25,
  riverFreq: 0.009,
  riverBed: -6,
  waterLevel: -2,
  /** The crag of the Tiger's Nest, and the ledge the monastery clings to on its south face. */
  crag: [-220, 160] as const,
  ledge: [-220, 115] as const,
  ledgeTop: 36,
  dzong: [160, 90] as const,
  chorten: [40, -120] as const,
  lake: [260, -160] as const,
  lakeA: 60,
  lakeB: 40,
  field: [-40, 220] as const,
  glacier: [20, 340] as const,
  /** Rope bridges cross the gorge at these x positions. */
  bridges: [-60, 120] as const,
  /** The crystal caves inside the hollow mountain, and their floor. */
  crystal: [300, 260] as const,
  crystalFloor: 18,
};

/** Centre line of the Himalayan river at x. */
export function himalRiverZ(x: number): number {
  return HIMAL.riverZ + HIMAL.riverAmp * Math.sin(x * HIMAL.riverFreq);
}

/** Bagan (old Myanmar, Act IX): a dry plain of thousands of temples on the Irrawaddy, with Mount Popa on the horizon. */
export const BAGAN = {
  /** The Irrawaddy runs north–south along the west: x = riverX + riverAmp * sin(z * riverFreq). */
  riverX: -240,
  riverAmp: 28,
  riverFreq: 0.008,
  riverBed: -5,
  waterLevel: -1.5,
  /** Ananda: the white temple with the golden spire. */
  ananda: [40, 70] as const,
  /** Shwezigon: the golden bell-shaped pagoda. */
  shwezigon: [-80, 190] as const,
  /** Dhammayangyi: the great brick pyramid temple. */
  dhamma: [190, -50] as const,
  /** Thatbyinnyu: the tallest temple on the plain. */
  thatbyinnyu: [-40, -70] as const,
  /** Bupaya: the gourd-shaped stupa on the river bank. */
  bupaya: [-196, 40] as const,
  /** Mount Popa: a volcanic plug with the Taung Kalat monastery on top. */
  popa: [300, 250] as const,
  popaTop: 52,
  /** The Warden's arena: a sandy temple court in the north. */
  field: [100, 300] as const,
};

/** Centre line of the Irrawaddy at z. */
export function baganRiverX(z: number): number {
  return BAGAN.riverX + BAGAN.riverAmp * Math.sin(z * BAGAN.riverFreq);
}

/** Lankapura, Ravana's kingdom (Act X): green hill country under a western escarpment, where Ravana Falls pours into a pool and a river runs south; the king's palace stands on the levelled top of Mount Trikuta. */
export const LANKAPURA = {
  /** The western highlands: the escarpment's foot runs along x = cliffX and rises `plateau` metres over 20 m. */
  cliffX: -178,
  plateau: 30,
  /** Ravana Falls: the lip on the escarpment, and the plunge pool at its foot. */
  falls: [-196, 30] as const,
  pool: [-163, 30] as const,
  poolR: 14,
  /** The river out of the pool, south to the edge of the land: x = riverX + riverAmp * sin(z * riverFreq). */
  riverX: -150,
  riverAmp: 16,
  riverFreq: 0.011,
  riverBed: -3,
  waterLevel: -0.6,
  /** Ravana Cave: a cavern dug into the foot of the escarpment. */
  cave: [-214, 160] as const,
  caveFloor: 6,
  /** Mount Trikuta and the palace on its flat top. */
  palace: [10, 150] as const,
  palaceTop: 38,
  /** Ashok Vatika: the grove of ashoka trees. */
  vatika: [200, 120] as const,
  /** Weragantota: the landing field of the Dandu Monara. */
  weragantota: [150, -110] as const,
  /** The hot wells of Kanniya. */
  kanniya: [-60, -90] as const,
  /** Ussangoda: a bare plain of red earth up on the highlands. */
  ussangoda: [-300, -230] as const,
  /** The Warden's arena: the court of the Ten-Faced Shadow in the north. */
  field: [60, 330] as const,
};

/** Centre line of Lankapura's river at z (it rises in the pool under the falls). */
export function lankapuraRiverX(z: number): number {
  return LANKAPURA.riverX + LANKAPURA.riverAmp * Math.sin(z * LANKAPURA.riverFreq);
}

/** The Hill Country (Acts XI): Kandy's lake and the Temple of the Tooth in a valley ringed by tea hills, and Sri Pada rising alone in the north-west, its pilgrim path lit by lanterns at night. */
export const KANDY = {
  /** Kandy Lake (the Kiri Muhuda): an ellipse with semi-axes lakeA × lakeB. */
  lake: [40, 20] as const,
  lakeA: 70,
  lakeB: 24,
  lakeBed: -2,
  waterLevel: 3,
  /** The Temple of the Tooth on the lake's north shore, and the royal audience hall beside it. */
  temple: [40, 88] as const,
  palace: [104, 92] as const,
  /** The Esala Perahera's route: a loop round the lake, starting and ending before the temple. */
  perahera: [[40, 54], [0, 54], [-40, 42], [-56, 16], [-42, -12], [10, -20], [70, -18], [116, 0], [124, 30], [100, 54], [60, 54], [40, 54]] as [number, number][],
  /** Sri Pada: a lone cone of a peak; the summit is levelled for the shrine at peakTop. */
  peak: [-130, 250] as const,
  peakTop: 146,
  /** Peradeniya: the royal botanical garden. */
  garden: [-210, -70] as const,
  /** The Warden's arena: a dark glade in the eastern hills. */
  field: [200, 230] as const,
};

/**
 * The Southern Shore (Act XII): the dry scrub of Yala with its granite outcrops and waterholes inland,
 * and the Indian Ocean along the east — a beach, a reef shelf (the coral garden of Hikkaduwa, shallow
 * enough to snorkel), a sunken ship off Trincomalee, and Swami Rock standing out of the sea.
 */
export const YALA = {
  /** Sea level; the shoreline runs north–south along yalaCoastX(z). */
  waterLevel: 2,
  /** The coral garden: a raised patch of the reef shelf (bed ~3.5 m under the surface). */
  reef: [255, -150] as const,
  reefTop: -1.5,
  /** The wreck lies in a deeper basin. */
  wreck: [300, 170] as const,
  wreckBed: -11,
  /** Swami Rock: a headland out of the sea with a temple on its levelled top. */
  swami: [228, 255] as const,
  swamiTop: 39,
  /** Sithulpawwa: a granite dome inland with a dagoba on top. */
  sithulpawwa: [-200, 60] as const,
  sithulTop: 36,
  elephantRock: [-60, 130] as const,
  /** Waterholes: [x, z, radius], dug a little below the plain. */
  waterholes: [[-30, -20, 16], [-150, 175, 12], [90, 70, 14]] as [number, number, number][],
  leopardRocks: [-140, -110] as const,
  lodge: [60, -110] as const,
  /** The Warden's arena: the salt pans of the south. */
  field: [40, 300] as const,
};

/** x of the shoreline at z (the sea is to the east). */
export function yalaCoastX(z: number): number {
  return 190 + 14 * Math.sin(z * 0.01) + 6 * Math.sin(z * 0.031);
}

/**
 * The Middle Kingdom (Phase 8, Act XIII): the Li River winding down the west between karst peaks, the Giant
 * Buddha carved into a sandstone cliff on its east bank, the Terracotta Army in its pits below the Lishan mound,
 * the rice terraces of the Dragon's Backbone, the granite Yellow Mountain in the north-east, and Chang'an.
 */
export const CHINA = {
  /** The Li River runs north–south along the west: x = riverX + riverAmp * sin(z * riverFreq). */
  riverX: -230,
  riverAmp: 30,
  riverFreq: 0.007,
  riverBed: -4,
  waterLevel: -1,
  /** Karst peaks on both banks: [x, z, radius, height]. */
  karsts: [[-300, -300, 22, 48], [-165, -250, 18, 40], [-310, -170, 24, 56], [-155, -145, 16, 36], [-300, -40, 20, 44], [-315, 90, 26, 60], [-165, 145, 18, 42], [-300, 230, 22, 50], [-160, 290, 20, 46], [-320, 335, 24, 54]] as [number, number, number, number][],
  /** The Giant Buddha: a sandstone cliff on the east bank, the Buddha carved into its west face, looking at the river. */
  buddha: [-170, -40] as const,
  buddhaTop: 26,
  /** The Terracotta Army: a pit of warriors (half-sizes in x and z) sunk into a levelled court. */
  pits: [40, 40] as const,
  pitW: 34,
  pitD: 16,
  pitFloor: 1.5,
  /** The Lishan mound: the First Emperor's tomb, a stepped square hill behind the pits. */
  mound: [40, 130] as const,
  moundH: 18,
  /** The Yellow Mountain: a granite massif, flat on top for the pavilion above the cloud sea. */
  huangshan: [250, 230] as const,
  huangTop: 64,
  /** The Dragon's Backbone: a hill stepped all over with rice terraces (3 m a step). */
  terraces: [300, 40] as const,
  terraceR: 90,
  terraceH: 30,
  /** The Warden's arena: the Firecracker Court in the north. */
  field: [40, 300] as const,
};

/**
 * The Birch Kingdom (Phase 8, Act XIV): Lake Svetloyar in the west with the island church of Kizhi and the drowned
 * city of Kitezh under the water, birch and pine woods, Baba Yaga's clearing in the east, the stone at the crossroads,
 * the hill of Buyan with its great oak in the north-west, Koschei's tower on its crag in the north-east, and Novgorod.
 */
export const RUS = {
  /** Lake Svetloyar: round and deep, flat-bedded out to 70% of its radius. */
  lake: [-240, 150] as const,
  lakeR: 110,
  lakeBed: -7,
  waterLevel: -1,
  /** Kizhi: a low island in the lake carrying the many-domed wooden church. */
  kizhi: [-262, 176] as const,
  kizhiR: 24,
  kizhiH: 3,
  /** Kitezh: the drowned city, its domes just under the water. */
  kitezh: [-215, 118] as const,
  /** The jetty on the east shore where the ferry and the boats tie up. */
  jetty: [-131, 176] as const,
  /** Baba Yaga's clearing, levelled in the wood. */
  hut: [210, 70] as const,
  hutR: 24,
  /** The stone at the crossroads. */
  stone: [0, 40] as const,
  /** The hill of Buyan and its great oak. */
  oak: [-90, 300] as const,
  oakH: 16,
  /** Koschei's tower on a crag, flat on top. */
  tower: [180, 320] as const,
  towerH: 34,
  towerTop: 40,
  /** The Warden's arena: Koschei's court in the north. */
  field: [40, 300] as const,
};

/**
 * The Green Sea (Phase 8, Act XV): the Amazon flowing east–west across the middle of the land, wide and slow, with
 * a lily lagoon opening off its north bank; the giant kapok tree in the south-west forest; Manaus in the south-east;
 * and north of the river a tepui with a waterfall, the Marajoara mound, and Boiúna's sandbar beach.
 */
export const AMAZON = {
  /** The river's centre line: z = riverZ + riverAmp * sin(x * riverFreq); half-width riverW. */
  riverZ: 120,
  riverAmp: 18,
  riverFreq: 0.006,
  riverW: 34,
  riverBed: -6,
  waterLevel: -1,
  /** The lily lagoon: a round backwater on the north bank. */
  lagoon: [210, 172] as const,
  lagoonR: 34,
  /** The Meeting of the Waters: where the dark Rio Negro water runs beside the sandy Solimões. */
  meeting: [-120, 120] as const,
  /** The plank bridge on stilts across the river. */
  bridgeX: 0,
  /** The giant kapok tree in its clearing. */
  kapok: [-220, -130] as const,
  kapokTop: 30,
  /** The tepui: a sheer-sided table mountain, flat on top, with its waterfall on the south face. */
  tepui: [180, 340] as const,
  tepuiR: 56,
  tepuiTop: 74,
  /** The Marajoara mound: a low painted-pottery burial mound. */
  mound: [-250, 300] as const,
  moundH: 9,
  /** The Warden's arena: Boiúna's sandbar beach north of the river. */
  field: [40, 300] as const,
};

/** Centre line of the Amazon at x. */
export function amazonRiverZ(x: number): number {
  return AMAZON.riverZ + AMAZON.riverAmp * Math.sin(x * AMAZON.riverFreq);
}

/**
 * The Rhineland (Phase 8, Act XVI): the Rhine flowing north–south down the west of the land past the Lorelei rock,
 * with the toll castle of the Pfalz on its island; vineyards terraced up the east bank; the dark hills of the Black
 * Forest in the north-east with a castle on its highest hill and the witch's gingerbread house in a clearing;
 * Cologne in the south-east.
 */
export const RHINE = {
  /** The river's centre line: x = riverX + riverAmp * sin(z * riverFreq); half-width riverW. */
  riverX: -170,
  riverAmp: 20,
  riverFreq: 0.006,
  riverW: 30,
  riverBed: -6,
  waterLevel: -1,
  /** The Pfalz: a little island in mid-river, just above the water, for the toll castle. */
  pfalz: [-177, -60] as const,
  pfalzR: 10,
  pfalzH: 1.6,
  /** The Lorelei: a slate cliff rising sheer from the east bank. */
  lorelei: [-105, 150] as const,
  loreleiR: 22,
  loreleiTop: 32,
  /** Vineyards terraced up the hill on the east bank (2 m a step). */
  vines: [-60, -40] as const,
  vinesR: 70,
  vinesH: 18,
  /** The Black Forest: dark wooded hills filling the north-east. */
  forest: [180, 200] as const,
  forestR: 240,
  /** The castle on the highest hill of the Black Forest, flat on top. */
  castle: [230, 330] as const,
  castleTop: 54,
  /** The witch's gingerbread house in its clearing. */
  witch: [110, 90] as const,
  /** The Warden's arena: the meadow below the Lorelei where the river bends. */
  field: [-60, 280] as const,
};

/** Centre line of the Rhine at z. */
export function rhineRiverX(z: number): number {
  return RHINE.riverX + RHINE.riverAmp * Math.sin(z * RHINE.riverFreq);
}

/**
 * Anatolia (Phase 8, Act XVII): Lake Van in the west with the island church of Akdamar; the fairy chimneys of
 * Cappadocia in their valley; the white travertine terraces of Pamukkale; Mount Nemrut in the north-east with the
 * great stone heads on its summit terrace; the stone circles of Göbekli Tepe on their hill; Istanbul in the south-east.
 */
export const ANATOLIA = {
  /** Lake Van: round and deep, with the island of Akdamar near its eastern shore. */
  lake: [-260, 120] as const,
  lakeR: 100,
  lakeBed: -7,
  waterLevel: -1,
  akdamar: [-205, 140] as const,
  akdamarR: 18,
  akdamarH: 3.5,
  /** The fairy-chimney valley of Cappadocia: a soft tuff basin, a little below the plateau. */
  valley: [100, 120] as const,
  valleyR: 90,
  /** Pamukkale: a white hill of travertine terraces (2.5 m a step). */
  pamukkale: [150, -60] as const,
  pamukkaleR: 60,
  pamukkaleH: 20,
  /** Mount Nemrut: a lone peak, flat on top for the terrace of the great heads. */
  nemrut: [210, 330] as const,
  nemrutTop: 70,
  /** Göbekli Tepe: a low round hill with its stone circles. */
  gobekli: [-170, 320] as const,
  gobekliH: 8,
  /** The Warden's arena: Tepegöz's stony plain. */
  field: [-60, 230] as const,
};

/**
 * Poland (Phase 10, X9, Act XVIII): the Tatra mountains along the north with Giewont and Rysy, and Morskie Oko
 * in its cirque beneath them; the old salt mine of Wieliczka in the west; Malbork's red-brick castle on its mound
 * in the east; the primeval forest of Białowieża; the limestone crag of Wawel with the Dragon's Den beneath it;
 * Kraków in the south-east.
 */
export const POLAND = {
  /** The Tatras: a ridge rising from this z to its crest, with two named peaks. */
  ridge0: 250,
  ridge1: 380,
  ridgeH: 46,
  giewont: [-110, 350] as const,
  rysy: [130, 385] as const,
  /** Morskie Oko: the Eye of the Sea, a round lake in its cirque. */
  lake: [30, 300] as const,
  lakeR: 45,
  lakeBed: -6,
  waterLevel: -1,
  /** Wieliczka: the salt mine's yard, levelled. */
  mine: [-150, -110] as const,
  /** Malbork: a mound with a flat top for the castle. */
  malbork: [190, 110] as const,
  malborkTop: 13,
  /** Białowieża: the primeval forest, a little higher than the plain. */
  forest: [-240, 70] as const,
  forestR: 90,
  /** Wawel: the limestone crag with the Dragon's Den in its foot. */
  wawel: [-60, 215] as const,
  wawelH: 14,
  /** The Warden's arena: the meadow before the Dragon's Den. */
  field: [-60, 150] as const,
};

/**
 * France (Phase 10, X9, Act XIX): the bay of Mont-Saint-Michel in the west with the abbey on its granite island;
 * Chambord's château on its terrace by the Loire; the lavender plateau of Provence; the standing stones of Carnac
 * on their rise; the wooded hills of the Gévaudan in the north with the Beast's clearing among them; Paris in the
 * south-east.
 */
export const FRANCE = {
  /** The bay: a wide shallow round of sea, and the Mount rising out of it. */
  bay: [-250, 60] as const,
  bayR: 100,
  bayBed: -3.5,
  waterLevel: -1,
  mont: [-205, 80] as const,
  montR: 22,
  montH: 22,
  /** Chambord: a level terrace for the château. */
  chambord: [160, 150] as const,
  chambordTop: 8,
  /** Provence: the lavender plateau, levelled into rows. */
  lavender: [60, -60] as const,
  lavenderR: 55,
  lavenderH: 9,
  /** Carnac: the alignments on a low rise. */
  carnac: [-150, -120] as const,
  carnacH: 4,
  /** The Gévaudan: wooded hills along the north. */
  hills0: 230,
  hills1: 380,
  hillsH: 26,
  /** The Warden's arena: the Beast's clearing among the hills. */
  field: [60, 290] as const,
};

/**
 * The Valley of Mexico (Phase 10, X9, Act XX): Tenochtitlan on its island in the south-east, ringed by the waters
 * of Lake Texcoco and joined to the shore by two causeways; the stepped Pyramids of the Sun and the Moon at
 * Teotihuacan on the Avenue of the Dead in the north-west; the floating gardens of Xochimilco on the lake shore;
 * the Great Ball Court among the hills of the north; mountains all round the valley.
 */
export const MEXICO = {
  /** Lake Texcoco: a ring of water round the city, from just past its blend out to this far. */
  lakeIn: 30,
  lakeOut: 82,
  lakeBed: -4,
  waterLevel: -1,
  /** The causeways across the lake, as segments (and the half width kept dry). */
  causeways: [[[182, -233], [89, -213]], [[260, -170], [260, -70]]] as const,
  causewayHalf: 5,
  /** Teotihuacan: the Pyramid of the Sun (square, stepped) and the smaller Pyramid of the Moon, on their avenue. */
  sun: [-110, 200] as const,
  sunHalf: 32,
  sunH: 24,
  moon: [-150, 290] as const,
  moonHalf: 22,
  moonH: 16,
  avenueX: -150,
  avenueZ0: 110,
  avenueZ1: 270,
  teoBase: 6,
  /** The valley's rim of hills, rising toward the edge. */
  hills0: 280,
  hills1: 420,
  hillsH: 16,
  /** The Warden's arena: the Great Ball Court. */
  field: [40, 260] as const,
};

/**
 * Ayutthaya and Hạ Long Bay (Phase 10, X9, Act XXI): Ayutthaya on its island in the west, ringed by its rivers,
 * with the Chao Phraya coming down from the north and leaving to the south-west; the canal of the floating market;
 * the three chedis of Wat Phra Si Sanphet and the Buddha's head in the banyan roots on the rice plain; and in the
 * east the sea of Hạ Long Bay with its limestone towers, and the hidden cove where the dragon's pearl lies.
 */
export const AYUTTHAYA = {
  /** The rivers round the island city, from just past its blend out to this far. */
  riverIn: 30,
  riverOut: 50,
  riverBed: -3.5,
  waterLevel: -1,
  /** The Chao Phraya coming in from the north and going out to the south-west, and the market canal. */
  channels: [[[-205, 60], [-240, 440]], [[-265, -150], [-320, -440]]] as const,
  channelHalf: 9,
  canal: [[-118, -142], [40, -262]] as const,
  canalHalf: 4,
  /** The bridges kept dry across the rivers (east, into the city). */
  bridges: [[[-96, -60], [-56, -60]]] as const,
  bridgeHalf: 4,
  /** Wat Phra Si Sanphet's three chedis on their platform, and the Buddha's head in the banyan. */
  sanphet: [-70, 140] as const,
  sanphetH: 3.2,
  buddha: [10, 205] as const,
  /** Hạ Long Bay: the shore runs north–south near this x, and the sea falls to the bed beyond it. */
  shoreX: 170,
  seaBed: -6,
  /** The limestone towers of the bay: [x, z, radius, height above the sea bed]. */
  karsts: [
    [230, -300, 14, 34], [290, -240, 18, 46], [360, -300, 12, 30], [250, -150, 10, 26], [330, -130, 16, 40],
    [400, -60, 14, 36], [240, -20, 12, 30], [310, 30, 20, 52], [380, 110, 14, 34], [260, 110, 10, 24],
    [330, 250, 16, 40], [300, 330, 14, 36], [220, 370, 12, 30], [390, 340, 18, 44], [300, 180, 10, 28],
  ] as [number, number, number, number][],
  /** The Warden's arena: the hidden cove, a beach reached along a sand spit from the shore. */
  field: [250, 250] as const,
  fieldH: 1.6,
  spit: [[160, 250], [222, 250]] as const,
  spitHalf: 6,
};

/**
 * The Nile (Phase 10, X9, Act XXII): the river winding north through the zone with its green floodplain and the desert
 * beyond; Thebes on the east bank; the Theban cliffs along the west, with the Valley of the Kings cut into them; the
 * Colossi of Memnon on the west bank; the pyramids of Giza on the northern desert; and two sandbar fords across.
 */
export const NILE = {
  riverX: -30,
  riverAmp: 30,
  riverFreq: 0.006,
  riverHalf: 20,
  riverBed: -4,
  waterLevel: -1,
  /** The floodplain's level and the desert's, and how far from the river the desert begins. */
  plainH: 2.5,
  desertH: 7.5,
  desert0: 70,
  desert1: 150,
  /** The Theban cliffs: a plateau west of this x, fading out north of cliffEnd. */
  cliffX: -190,
  cliffH: 22,
  cliffEnd: 180,
  /** The Valley of the Kings: a wadi cut west into the cliffs. */
  valleyZ: 30,
  valleyHalf: 50,
  /** The sandbar fords across the river: [z, half width kept dry]. */
  fords: [-150, 245] as const,
  fordHalf: 5,
  fordH: 0.6,
  /** The pyramids of Giza: [x, z, half width, height]. */
  pyramids: [[-150, 270, 34, 40], [-100, 340, 26, 30], [-185, 360, 18, 20]] as [number, number, number, number][],
  sphinx: [-100, 225] as const,
  colossi: [-100, -60] as const,
  /** The Warden's arena: the floor of the Valley of the Kings. */
  field: [-255, 30] as const,
};

/** Centre line of the Nile at z. */
export function nileRiverX(z: number): number {
  return NILE.riverX + NILE.riverAmp * Math.sin(z * NILE.riverFreq);
}

/** Centre line of the Li River at z. */
export function chinaRiverX(z: number): number {
  return CHINA.riverX + CHINA.riverAmp * Math.sin(z * CHINA.riverFreq);
}

/** A point on Sri Pada's pilgrim path, t = 0 at the foot and 1 at the summit: a spiral up the cone. */
export function sriPadaPath(t: number): [number, number] {
  const r = 132 * (1 - t) + 10 * t;
  const a = -0.95 + t * Math.PI * 2.3;
  return [KANDY.peak[0] + Math.sin(a) * r, KANDY.peak[1] - Math.cos(a) * r];
}

/** The Margin of the scroll: a blank paper plain below, paper islands floating above it. */
export const MARGIN = {
  /** Floating islands: [name, x, z, radius, height of the walkable top]. */
  islands: [
    ['The Last Inked Page', 0, 40, 30, 36],
    ['The Floating Library', -140, 120, 24, 60],
    ['The Open Book', 150, 150, 28, 52],
    ['Isle of Lost Letters', -200, -60, 18, 44],
    ['The Quill Spire', 200, -60, 16, 80],
    ['Candle Lighthouse', 60, -160, 14, 48],
    ['The Torn Corner', -80, 280, 22, 70],
    ['The Unwritten Tower', 300, 260, 20, 110],
    ['Inkstone Reef', -320, 180, 16, 56],
    ['The Paper Crane Roost', 380, 40, 18, 64],
  ] as [string, number, number, number, number][],
  desk: [-150, -110] as const,
  field: [0, 230] as const,
};

// --- Secret cities (README §12.5): a flat plateau per zone ------------------------------------
export type CityStyle = 'tudor' | 'colonial' | 'victorian' | 'baronial' | 'edo' | 'hanok' | 'sinhala' | 'oasis' | 'khmer' | 'dzong' | 'sketch' | 'burmese' | 'hela' | 'kandyan' | 'ruhuna' | 'tang' | 'terem' | 'belle' | 'rhenish' | 'ottoman' | 'polish' | 'parisian' | 'aztec' | 'siamese' | 'egyptian';
export interface CityDef {
  key: string;
  name: string;
  style: CityStyle;
  x: number;
  z: number;
  /** Fully flat radius; the ground blends back over the next CITY_BLEND metres. */
  r: number;
}
export const CITY_BLEND = 28;
export const CITIES: Record<ZoneId, CityDef> = {
  [ZoneId.Meadows]: { key: 'ravensmoor', name: 'Ravensmoor', style: 'tudor', x: 220, z: -205, r: 100 },
  [ZoneId.Lanka]: { key: 'galle', name: 'Galle Fort', style: 'colonial', x: -255, z: -250, r: 66 },
  [ZoneId.Wonders]: { key: 'kingsbridge', name: 'Kingsbridge', style: 'victorian', x: -200, z: 330, r: 66 },
  [ZoneId.Highlands]: { key: 'dunmarrow', name: 'Dunmarrow', style: 'baronial', x: 255, z: 250, r: 84 },
  [ZoneId.Yamato]: { key: 'kyohana', name: 'Kyōhana', style: 'edo', x: 270, z: -270, r: 70 },
  [ZoneId.Joseon]: { key: 'hanyang', name: 'Hanyang', style: 'hanok', x: -250, z: -280, r: 76 },
  [ZoneId.Anuradhapura]: { key: 'vijithapura', name: 'Vijithapura', style: 'sinhala', x: 270, z: 260, r: 76 },
  [ZoneId.SilkRoad]: { key: 'marakanda', name: 'Marakanda', style: 'oasis', x: 280, z: -250, r: 76 },
  [ZoneId.Angkor]: { key: 'yasodharapura', name: 'Yasodharapura', style: 'khmer', x: -270, z: -250, r: 84 },
  [ZoneId.Himalaya]: { key: 'dzongkhar', name: 'Dzongkhar', style: 'dzong', x: -270, z: -260, r: 76 },
  [ZoneId.Margin]: { key: 'marginalia', name: 'Marginalia', style: 'sketch', x: 270, z: -270, r: 70 },
  [ZoneId.Bagan]: { key: 'arimaddana', name: 'Arimaddana', style: 'burmese', x: 270, z: -250, r: 84 },
  [ZoneId.Lankapura]: { key: 'alakamandawa', name: 'Alakamandawa', style: 'hela', x: 255, z: -250, r: 80 },
  [ZoneId.Kandy]: { key: 'senkadagala', name: 'Senkadagala', style: 'kandyan', x: 255, z: -245, r: 80 },
  [ZoneId.Yala]: { key: 'mahagama', name: 'Mahagama', style: 'ruhuna', x: -250, z: -230, r: 80 },
  [ZoneId.China]: { key: 'changan', name: 'Chang’an', style: 'tang', x: 260, z: -250, r: 84 },
  [ZoneId.Rus]: { key: 'novgorod', name: 'Novgorod', style: 'terem', x: 260, z: -250, r: 84 },
  [ZoneId.Amazon]: { key: 'manaus', name: 'Manaus', style: 'belle', x: 260, z: -250, r: 84 },
  [ZoneId.Rhine]: { key: 'cologne', name: 'Cologne', style: 'rhenish', x: 260, z: -250, r: 84 },
  [ZoneId.Anatolia]: { key: 'istanbul', name: 'Istanbul', style: 'ottoman', x: 260, z: -250, r: 84 },
  [ZoneId.Poland]: { key: 'krakow', name: 'Kraków', style: 'polish', x: 260, z: -250, r: 84 },
  [ZoneId.France]: { key: 'paris', name: 'Paris', style: 'parisian', x: 260, z: -250, r: 84 },
  [ZoneId.Mexico]: { key: 'tenochtitlan', name: 'Tenochtitlan', style: 'aztec', x: 260, z: -250, r: 84 },
  [ZoneId.Nile]: { key: 'thebes', name: 'Thebes', style: 'egyptian', x: 130, z: -40, r: 84 },
  [ZoneId.Ayutthaya]: { key: 'ayutthaya', name: 'Ayutthaya', style: 'siamese', x: -200, z: -60, r: 84 },
};

// --- Villages (README §12.8): small flat sites outside the walls -----------------------------------
/** gassho: steep A-frame thatch; minka: hipped thatch farmhouses; choga: Korean rounded thatch; giwa: Korean tile-roofed houses; gama: Sri Lankan wattle-and-daub huts; yurt: nomad felt tents; adobe: flat-roofed mud-brick houses; stilt: Khmer houses raised on posts; stone: Himalayan stone houses; tent: black yak-hair nomad tents. */
export type VillageStyle = 'gassho' | 'minka' | 'choga' | 'giwa' | 'gama' | 'yurt' | 'adobe' | 'stilt' | 'stone' | 'tent' | 'bagan' | 'izba' | 'fachwerk' | 'konak' | 'chata' | 'mas';
export interface VillageDef {
  key: string;
  name: string;
  style: VillageStyle;
  x: number;
  z: number;
  /** Flat radius; the ground blends back over VILLAGE_BLEND metres. */
  r: number;
  houses: number;
}
export const VILLAGE_BLEND = 18;
export const VILLAGES: Record<ZoneId, VillageDef[]> = {
  [ZoneId.Meadows]: [], [ZoneId.Lanka]: [], [ZoneId.Wonders]: [], [ZoneId.Highlands]: [],
  [ZoneId.Yamato]: [
    { key: 'shirakawa', name: 'Shirakawa-gō', style: 'gassho', x: -330, z: 40, r: 24, houses: 6 },
    { key: 'omi', name: 'Ōmi Lakeside', style: 'minka', x: -50, z: 128, r: 20, houses: 6 },
    { key: 'tanada', name: 'Tanada Hamlet', style: 'minka', x: -250, z: -232, r: 20, houses: 5 },
  ],
  [ZoneId.Joseon]: [
    { key: 'hahoe', name: 'Hahoe Folk Village', style: 'choga', x: -150, z: 330, r: 24, houses: 8 },
    { key: 'andong', name: 'Andong Yangban Village', style: 'giwa', x: 180, z: 120, r: 22, houses: 6 },
    { key: 'baekdam', name: 'Baekdam Hermitage', style: 'giwa', x: 320, z: -60, r: 18, houses: 4 },
  ],
  [ZoneId.Anuradhapura]: [
    { key: 'wewagama', name: 'Wewa Gama', style: 'gama', x: -70, z: 10, r: 22, houses: 7 },
    { key: 'mihintale', name: 'Mihintale Road Village', style: 'gama', x: 330, z: 40, r: 20, houses: 6 },
    { key: 'ritigala', name: 'Ritigala Forest Hamlet', style: 'gama', x: -300, z: -220, r: 20, houses: 5 },
  ],
  [ZoneId.SilkRoad]: [
    { key: 'tashrabat', name: 'Tash Rabat Yurts', style: 'yurt', x: -330, z: -10, r: 22, houses: 6 },
    { key: 'oasishamlet', name: 'Oasis Hamlet', style: 'adobe', x: -140, z: -20, r: 20, houses: 6 },
    { key: 'caravanwell', name: 'Caravan Well', style: 'adobe', x: 320, z: 60, r: 18, houses: 5 },
  ],
  [ZoneId.Angkor]: [
    { key: 'srah', name: 'Srah Srang Village', style: 'stilt', x: 130, z: -230, r: 20, houses: 6 },
    { key: 'banteay', name: 'Banteay Hamlet', style: 'stilt', x: -330, z: 100, r: 20, houses: 5 },
    { key: 'kulen', name: 'Kulen Foothill Village', style: 'stilt', x: 330, z: 30, r: 20, houses: 6 },
  ],
  [ZoneId.Himalaya]: [
    { key: 'shingkhar', name: 'Shingkhar', style: 'stone', x: 120, z: -240, r: 20, houses: 6 },
    { key: 'lingshi', name: 'Lingshi', style: 'stone', x: -330, z: 20, r: 20, houses: 5 },
    { key: 'drokpa', name: 'Drokpa Camp', style: 'tent', x: 300, z: 60, r: 18, houses: 5 },
  ],
  [ZoneId.Margin]: [],
  // bagan: Burmese bamboo-and-thatch houses on stilts among toddy palms.
  [ZoneId.Bagan]: [
    { key: 'minnanthu', name: 'Minnanthu', style: 'bagan', x: 330, z: 40, r: 20, houses: 6 },
    { key: 'myinkaba', name: 'Myinkaba', style: 'bagan', x: -140, z: -210, r: 20, houses: 6 },
    { key: 'nyaungu', name: 'Nyaung-U', style: 'bagan', x: -120, z: 320, r: 22, houses: 7 },
  ],
  [ZoneId.Lankapura]: [
    { key: 'ravanaella', name: 'Ravana Ella Village', style: 'gama', x: -120, z: 90, r: 20, houses: 6 },
    { key: 'sitakotuwa', name: 'Sita Kotuwa', style: 'gama', x: 320, z: 50, r: 20, houses: 6 },
    { key: 'dowa', name: 'Dowa', style: 'gama', x: -80, z: 290, r: 22, houses: 7 },
  ],
  [ZoneId.Kandy]: [
    { key: 'nallathanniya', name: 'Nallathanniya', style: 'gama', x: -10, z: 140, r: 20, houses: 7 },
    { key: 'degaldoruwa', name: 'Degaldoruwa', style: 'gama', x: 80, z: -130, r: 20, houses: 6 },
    { key: 'teaestate', name: 'Ambewela Tea Lines', style: 'gama', x: 320, z: 60, r: 20, houses: 6 },
  ],
  [ZoneId.Yala]: [
    { key: 'kirinda', name: 'Kirinda', style: 'gama', x: 150, z: 20, r: 20, houses: 7 },
    { key: 'tissa', name: 'Tissa', style: 'gama', x: -120, z: 250, r: 20, houses: 6 },
    { key: 'katagamuwa', name: 'Katagamuwa', style: 'gama', x: 110, z: -230, r: 20, houses: 6 },
  ],
  [ZoneId.China]: [
    { key: 'yangshuo', name: 'Yangshuo', style: 'giwa', x: -140, z: 40, r: 20, houses: 7 },
    { key: 'hongcun', name: 'Hongcun', style: 'giwa', x: 130, z: -80, r: 20, houses: 7 },
    { key: 'longji', name: 'Longji', style: 'minka', x: 215, z: 115, r: 20, houses: 6 },
  ],
  [ZoneId.Rus]: [
    { key: 'suzdal', name: 'Suzdal', style: 'izba', x: 110, z: -70, r: 20, houses: 7 },
    { key: 'mstyora', name: 'Mstyora', style: 'izba', x: -130, z: -60, r: 20, houses: 7 },
    { key: 'vladimirskoye', name: 'Vladimirskoye', style: 'izba', x: -100, z: 200, r: 20, houses: 6 },
  ],
  [ZoneId.Amazon]: [
    { key: 'parintins', name: 'Parintins', style: 'stilt', x: -120, z: 50, r: 20, houses: 7 },
    { key: 'novoairao', name: 'Novo Airão', style: 'stilt', x: 130, z: 50, r: 20, houses: 7 },
    { key: 'tefe', name: 'Tefé', style: 'stilt', x: -300, z: 210, r: 20, houses: 6 },
  ],
  [ZoneId.Rhine]: [
    { key: 'bacharach', name: 'Bacharach', style: 'fachwerk', x: -90, z: 50, r: 20, houses: 7 },
    { key: 'ruedesheim', name: 'Rüdesheim', style: 'fachwerk', x: -40, z: -140, r: 20, houses: 7 },
    { key: 'triberg', name: 'Triberg', style: 'fachwerk', x: 60, z: 230, r: 20, houses: 6 },
  ],
  [ZoneId.Anatolia]: [
    { key: 'goreme', name: 'Göreme', style: 'konak', x: 40, z: 40, r: 20, houses: 7 },
    { key: 'sirince', name: 'Şirince', style: 'konak', x: -80, z: -60, r: 20, houses: 7 },
    { key: 'tatvan', name: 'Tatvan', style: 'konak', x: -120, z: 60, r: 20, houses: 6 },
  ],
  [ZoneId.Poland]: [
    { key: 'zakopane', name: 'Zakopane', style: 'chata', x: -150, z: 235, r: 20, houses: 7 },
    { key: 'zalipie', name: 'Zalipie', style: 'chata', x: 60, z: 20, r: 20, houses: 7 },
    { key: 'kazimierz', name: 'Kazimierz Dolny', style: 'chata', x: -40, z: -60, r: 20, houses: 6 },
  ],
  [ZoneId.France]: [
    { key: 'gordes', name: 'Gordes', style: 'mas', x: 70, z: 30, r: 20, houses: 7 },
    { key: 'giverny', name: 'Giverny', style: 'mas', x: -40, z: -70, r: 20, houses: 7 },
    { key: 'roussillon', name: 'Roussillon', style: 'mas', x: -110, z: 170, r: 20, houses: 6 },
  ],
  [ZoneId.Mexico]: [
    { key: 'xochimilco', name: 'Xochimilco', style: 'adobe', x: 120, z: -110, r: 20, houses: 7 },
    { key: 'coyoacan', name: 'Coyoacán', style: 'adobe', x: -60, z: -50, r: 20, houses: 7 },
    { key: 'tepoztlan', name: 'Tepoztlán', style: 'adobe', x: -150, z: 60, r: 20, houses: 6 },
  ],
  [ZoneId.Nile]: [
    { key: 'deirmedina', name: 'Deir el-Medina', style: 'adobe', x: -130, z: -120, r: 20, houses: 7 },
    { key: 'edfu', name: 'Edfu', style: 'adobe', x: 120, z: 200, r: 20, houses: 7 },
    { key: 'komombo', name: 'Kom Ombo', style: 'adobe', x: 90, z: -250, r: 20, houses: 6 },
  ],
  [ZoneId.Ayutthaya]: [
    { key: 'bangpain', name: 'Bang Pa-In', style: 'stilt', x: -20, z: 10, r: 20, houses: 7 },
    { key: 'damnoen', name: 'Damnoen Saduak', style: 'stilt', x: -12, z: -166, r: 20, houses: 7 },
    { key: 'cuavan', name: 'Cửa Vạn', style: 'stilt', x: 150, z: -80, r: 20, houses: 6 },
  ],
};
/** Plateau heights, filled in once the base height functions exist. */
const VILLAGE_H: Record<string, number> = {};

function villages(h: number, x: number, z: number, zn: ZoneId): number {
  for (const v of VILLAGES[zn]) h = flatten(h, x, z, v.x, v.z, v.r, v.r + VILLAGE_BLEND, VILLAGE_H[v.key]);
  return h;
}

/** The plateau height of a village (builders and NPC placement). */
export function villageHeight(key: string): number {
  return VILLAGE_H[key] ?? 0;
}

function meadows(x: number, z: number): number {
  return city(meadowsBase(x, z), x, z, ZoneId.Meadows) + rim(x, z);
}

function lanka(x: number, z: number): number {
  return city(lankaBase(x, z), x, z, ZoneId.Lanka) + rim(x, z);
}

function wonders(x: number, z: number): number {
  return city(wondersBase(x, z), x, z, ZoneId.Wonders) + rim(x, z);
}

function highlands(x: number, z: number): number {
  return city(highlandsBase(x, z), x, z, ZoneId.Highlands) + rim(x, z) * 1.6;
}

function yamato(x: number, z: number): number {
  return city(villages(yamatoBase(x, z), x, z, ZoneId.Yamato), x, z, ZoneId.Yamato) + rim(x, z) * 1.3;
}

function joseon(x: number, z: number): number {
  return city(villages(joseonBase(x, z), x, z, ZoneId.Joseon), x, z, ZoneId.Joseon) + rim(x, z) * 1.5;
}

function margin(x: number, z: number): number {
  return city(marginBase(x, z), x, z, ZoneId.Margin) + rim(x, z);
}

function bagan(x: number, z: number): number {
  return city(villages(baganBase(x, z), x, z, ZoneId.Bagan), x, z, ZoneId.Bagan) + rim(x, z) * 1.2;
}

function lankapura(x: number, z: number): number {
  return city(villages(lankapuraBase(x, z), x, z, ZoneId.Lankapura), x, z, ZoneId.Lankapura) + rim(x, z) * 1.3;
}

function kandy(x: number, z: number): number {
  return city(villages(kandyBase(x, z), x, z, ZoneId.Kandy), x, z, ZoneId.Kandy) + rim(x, z) * 1.5;
}

function yala(x: number, z: number): number {
  return city(villages(yalaBase(x, z), x, z, ZoneId.Yala), x, z, ZoneId.Yala) + rim(x, z) * 1.2;
}

function china(x: number, z: number): number {
  return city(villages(chinaBase(x, z), x, z, ZoneId.China), x, z, ZoneId.China) + rim(x, z) * 1.4;
}

function rus(x: number, z: number): number {
  return city(villages(rusBase(x, z), x, z, ZoneId.Rus), x, z, ZoneId.Rus) + rim(x, z) * 1.4;
}

function amazon(x: number, z: number): number {
  return city(villages(amazonBase(x, z), x, z, ZoneId.Amazon), x, z, ZoneId.Amazon) + rim(x, z) * 1.2;
}

function rhine(x: number, z: number): number {
  return city(villages(rhineBase(x, z), x, z, ZoneId.Rhine), x, z, ZoneId.Rhine) + rim(x, z) * 1.2;
}

function anatolia(x: number, z: number): number {
  return city(villages(anatoliaBase(x, z), x, z, ZoneId.Anatolia), x, z, ZoneId.Anatolia) + rim(x, z) * 1.2;
}

function poland(x: number, z: number): number {
  return city(villages(polandBase(x, z), x, z, ZoneId.Poland), x, z, ZoneId.Poland) + rim(x, z) * 1.4;
}

function france(x: number, z: number): number {
  return city(villages(franceBase(x, z), x, z, ZoneId.France), x, z, ZoneId.France) + rim(x, z) * 1.2;
}

function nile(x: number, z: number): number {
  return city(villages(nileBase(x, z), x, z, ZoneId.Nile), x, z, ZoneId.Nile) + rim(x, z) * 1.3;
}

function ayutthaya(x: number, z: number): number {
  return city(villages(ayutthayaBase(x, z), x, z, ZoneId.Ayutthaya), x, z, ZoneId.Ayutthaya) + rim(x, z) * 1.3;
}

function mexico(x: number, z: number): number {
  return city(villages(mexicoBase(x, z), x, z, ZoneId.Mexico), x, z, ZoneId.Mexico) + rim(x, z) * 1.3;
}

function himalaya(x: number, z: number): number {
  return city(villages(himalBase(x, z), x, z, ZoneId.Himalaya), x, z, ZoneId.Himalaya) + rim(x, z) * 2.0;
}

function angkor(x: number, z: number): number {
  return city(villages(angkorBase(x, z), x, z, ZoneId.Angkor), x, z, ZoneId.Angkor) + rim(x, z) * 1.3;
}

function silkRoad(x: number, z: number): number {
  return city(villages(silkBase(x, z), x, z, ZoneId.SilkRoad), x, z, ZoneId.SilkRoad) + rim(x, z) * 1.2;
}

function anuradhapura(x: number, z: number): number {
  return city(villages(anuradhaBase(x, z), x, z, ZoneId.Anuradhapura), x, z, ZoneId.Anuradhapura) + rim(x, z) * 1.2;
}

/** Plateau height for each city: the natural ground at its centre, rounded so the GLSL literal matches. */
const CITY_H: Record<ZoneId, number> = {
  [ZoneId.Meadows]: 0, [ZoneId.Lanka]: 0, [ZoneId.Wonders]: 0, [ZoneId.Highlands]: 0, [ZoneId.Yamato]: 0, [ZoneId.Joseon]: 0, [ZoneId.Anuradhapura]: 0, [ZoneId.SilkRoad]: 0, [ZoneId.Angkor]: 0, [ZoneId.Himalaya]: 0, [ZoneId.Margin]: 0, [ZoneId.Bagan]: 0, [ZoneId.Lankapura]: 0, [ZoneId.Kandy]: 0, [ZoneId.Yala]: 0, [ZoneId.China]: 0, [ZoneId.Rus]: 0, [ZoneId.Amazon]: 0, [ZoneId.Rhine]: 0, [ZoneId.Anatolia]: 0, [ZoneId.Poland]: 0, [ZoneId.France]: 0, [ZoneId.Mexico]: 0, [ZoneId.Ayutthaya]: 0, [ZoneId.Nile]: 0,
};

function city(h: number, x: number, z: number, zn: ZoneId): number {
  const c = CITIES[zn];
  return flatten(h, x, z, c.x, c.z, c.r, c.r + CITY_BLEND, CITY_H[zn]);
}

/** 1 inside the catacomb vault, falling to 0 over its last two metres. */
function catacombMask(x: number, z: number): number {
  const C = MEADOWS;
  return (1.0 - smoothstep(C.catacombHalf[0] - 2, C.catacombHalf[0], Math.abs(x - C.catacomb[0]))) * (1.0 - smoothstep(C.catacombHalf[1] - 2, C.catacombHalf[1], Math.abs(z - C.catacomb[1])));
}

function meadowsBase(x: number, z: number): number {
  const h1 = Math.sin(x * 0.011) * Math.cos(z * 0.013) * 7.0;
  const h2 = Math.sin(x * 0.027 + 1.3) * Math.sin(z * 0.023 + 0.7) * 3.2;
  const h3 = Math.sin((x + z) * 0.061) * 0.9 + Math.cos((x - z) * 0.047) * 0.8;
  // The catacombs: a level court round a vault dug down below it.
  const h = flatten(h1 + h2 + h3, x, z, MEADOWS.catacomb[0], MEADOWS.catacomb[1], 30, 44, 2.0);
  return mix(h, MEADOWS.catacombFloor, catacombMask(x, z));
}

function lankaBase(x: number, z: number): number {
  let h = Math.sin(x * 0.009) * Math.cos(z * 0.011) * 10.0
    + Math.sin(x * 0.021 + 0.4) * Math.sin(z * 0.019 + 1.1) * 4.5
    + Math.sin((x + z) * 0.05) * 0.8 + Math.cos((x - z) * 0.043) * 0.7;
  // Ella hills to the east, cut into tea terraces.
  h += smoothstep(40, 160, x) * (9.0 + 6.0 * Math.sin(z * 0.02));
  const step = 2.2;
  const terr = Math.floor(h / step) * step + smoothstep(0.72, 1.0, fract(h / step)) * step;
  h = mix(h, terr, smoothstep(70, 110, x));
  // The Nine Arch valley.
  const vd = Math.abs(z - (LANKA.valleyZ + LANKA.valleyAmp * Math.sin(x * LANKA.valleyFreq)));
  h -= Math.exp(-(vd / 22) * (vd / 22)) * 16.0 * (1.0 - smoothstep(40, 90, x));
  // Level ground around the base of Sigiriya.
  h = flatten(h, x, z, LANKA.sigiriya[0], LANKA.sigiriya[1], 75, 125, 3.0);
  return h;
}

function wondersBase(x: number, z: number): number {
  let h = Math.sin(x * 0.008 + 1.0) * Math.cos(z * 0.01) * 6.0
    + Math.sin(x * 0.02) * Math.sin(z * 0.025) * 3.0
    + Math.sin((x - z) * 0.055) * 0.6;
  h = flatten(h, x, z, WONDERS.colosseum[0], WONDERS.colosseum[1], 58, 88, 1.5);
  h = flatten(h, x, z, WONDERS.taj[0], WONDERS.taj[1], 70, 100, 1.0);
  h = flatten(h, x, z, WONDERS.pyramid[0], WONDERS.pyramid[1], 30, 52, 1.0);
  // El Castillo: a walkable stepped pyramid with four ramped stairways.
  const dx = Math.abs(x - WONDERS.pyramid[0]);
  const dz = Math.abs(z - WONDERS.pyramid[1]);
  const d = Math.max(dx, dz);
  const run = WONDERS.pyramidHalf - WONDERS.pyramidTopHalf;
  const t = Math.min(1, Math.max(0, (WONDERS.pyramidHalf - d) / run));
  const stepped = Math.floor(t * WONDERS.pyramidSteps) / WONDERS.pyramidSteps;
  const stair = 1.0 - smoothstep(3.0, 4.0, Math.min(dx, dz));
  const py = 1.0 + mix(stepped, t, stair) * WONDERS.pyramidHeight;
  h = Math.max(h, d < WONDERS.pyramidHalf ? py : -1000.0);
  return h;
}

function highlandsBase(x: number, z: number): number {
  let h = Math.sin(x * 0.007 + 0.5) * Math.cos(z * 0.009) * 13.0
    + Math.sin(x * 0.018 + 1.7) * Math.sin(z * 0.016 + 0.3) * 5.5
    + Math.sin((x + z) * 0.045) * 1.0 + Math.cos((x - z) * 0.052) * 0.7;
  // Bens rising to the north.
  h += smoothstep(150, 400, z) * (14.0 + 8.0 * Math.sin(x * 0.013));
  // The loch: a long flooded glen winding east-west.
  const ld = Math.abs(z - (HIGHLANDS.lochZ + HIGHLANDS.lochAmp * Math.sin(x * HIGHLANDS.lochFreq)));
  h -= Math.exp(-(ld / HIGHLANDS.lochWidth) * (ld / HIGHLANDS.lochWidth)) * 24.0 * (1.0 - smoothstep(170, 260, x));
  // The castle island, the stone circle's level hilltop.
  h = flatten(h, x, z, HIGHLANDS.castle[0], HIGHLANDS.castle[1], 14, 24, -5.0);
  h = flatten(h, x, z, HIGHLANDS.stones[0], HIGHLANDS.stones[1], 22, 42, 6.0);
  return h;
}

/** Keyhole tomb (kofun): a round mound with a squared front facing south, stepped in three tiers, inside a moat. */
function kofun(h: number, x: number, z: number): number {
  const kx = YAMATO.kofun[0], kz = YAMATO.kofun[1];
  const dc = hypot(x - kx, z - kz);
  const round = 1.0 - smoothstep(14, 22, dc);
  const v = kz - z;
  const w = 10.0 + Math.max(v, 0.0) * 0.35;
  const front = (1.0 - smoothstep(w - 6.0, w, Math.abs(x - kx))) * (1.0 - smoothstep(26, 34, v)) * smoothstep(-2, 0, v);
  const m = Math.max(round, front);
  const tiers = Math.floor(m * 3.0) / 3.0;
  const ek = hypot((x - kx) / 31, (z - (kz - 13)) / 47);
  const moat = smoothstep(0.86, 0.95, ek) - smoothstep(1.02, 1.1, ek);
  return h - moat * 9.0 + mix(m, tiers, 0.6) * 8.0;
}

function yamatoBase(x: number, z: number): number {
  let h = Math.sin(x * 0.009 + 0.3) * Math.cos(z * 0.012) * 7.0
    + Math.sin(x * 0.022 + 1.1) * Math.sin(z * 0.018 + 0.4) * 3.0
    + Math.sin((x + z) * 0.05) * 0.7 + Math.cos((x - z) * 0.041) * 0.6 + 3.0;
  // Foothills climbing north toward the distant cone of the mountain.
  h += smoothstep(200, 420, z) * (10.0 + 6.0 * Math.sin(x * 0.015));
  // Rice terraces stepping up the south-west hills.
  const tw = smoothstep(150, 220, -x) * smoothstep(80, 140, -z);
  h += smoothstep(150, 360, -x) * smoothstep(80, 320, -z) * 16.0;
  const step = 1.8;
  const terr = Math.floor(h / step) * step + smoothstep(0.8, 1.0, fract(h / step)) * step;
  h = mix(h, terr, tw);
  // The lake, with the golden pavilion's island.
  const e = hypot((x - YAMATO.lake[0]) / YAMATO.lakeA, (z - YAMATO.lake[1]) / YAMATO.lakeB);
  h -= (1.0 - smoothstep(0.55, 1.15, e)) * 12.0;
  h = flatten(h, x, z, YAMATO.pavilion[0], YAMATO.pavilion[1], 7, 13, -1.0);
  h = kofun(h, x, z);
  // The castle hill with its levelled top.
  const dcs = hypot(x - YAMATO.castle[0], z - YAMATO.castle[1]);
  h = flatten(h + (1.0 - smoothstep(22, 70, dcs)) * 12.0, x, z, YAMATO.castle[0], YAMATO.castle[1], 20, 30, YAMATO.castleTop);
  // Inari's hill, wound with torii.
  const di = hypot(x - YAMATO.inari[0], z - YAMATO.inari[1]);
  h += (1.0 - smoothstep(8, 75, di)) * 18.0;
  // Temple precincts and the old battlefield.
  h = flatten(h, x, z, YAMATO.pagoda[0], YAMATO.pagoda[1], 24, 40, 3.0);
  h = flatten(h, x, z, YAMATO.todaiji[0], YAMATO.todaiji[1], 40, 62, 3.0);
  h = flatten(h, x, z, YAMATO.field[0], YAMATO.field[1], 34, 56, 4.0);
  return h;
}

function joseonBase(x: number, z: number): number {
  let h = Math.sin(x * 0.008 + 0.9) * Math.cos(z * 0.01 + 0.2) * 8.0
    + Math.sin(x * 0.019) * Math.sin(z * 0.021 + 0.8) * 3.5
    + Math.sin((x - z) * 0.048) * 0.8 + 3.0;
  // Granite mountains to the east.
  h += smoothstep(180, 420, x) * (16.0 + 9.0 * Math.sin(z * 0.014));
  // The river winding north to south.
  const rd = Math.abs(x - (JOSEON.riverX + JOSEON.riverAmp * Math.sin(z * JOSEON.riverFreq)));
  h -= Math.exp(-(rd / 26) * (rd / 26)) * 13.0;
  // The palace grounds, the temple's hill, the observatory and the dolmen field.
  h = flatten(h, x, z, JOSEON.palace[0], JOSEON.palace[1], 62, 92, 4.0);
  const dt = hypot(x - JOSEON.temple[0], z - JOSEON.temple[1]);
  h = flatten(h + (1.0 - smoothstep(20, 85, dt)) * 10.0, x, z, JOSEON.temple[0], JOSEON.temple[1], 30, 44, JOSEON.templeTop);
  h = flatten(h, x, z, JOSEON.fortress[0], JOSEON.fortress[1], 56, 80, 6.0);
  h = flatten(h, x, z, JOSEON.observatory[0], JOSEON.observatory[1], 12, 24, 3.0);
  h = flatten(h, x, z, JOSEON.dolmens[0], JOSEON.dolmens[1], 30, 52, 3.0);
  return h;
}

/** A stepped stone bathing pond (pokuna) carved `depth` metres into the ground, four steps down. */
function pokuna(h: number, x: number, z: number, cx: number, cz: number, hx: number, hz: number, depth: number): number {
  const d = Math.max(Math.abs(x - cx) / hx, Math.abs(z - cz) / hz);
  const t = Math.min(1, Math.max(0, (1 - d) / 0.3));
  return h - (depth * Math.floor(t * 4)) / 4;
}

function anuradhaBase(x: number, z: number): number {
  const A = ANURADHA;
  let h = Math.sin(x * 0.007 + 0.4) * Math.cos(z * 0.009) * 5.0
    + Math.sin(x * 0.018 + 0.9) * Math.sin(z * 0.02 + 0.3) * 2.2
    + Math.sin((x + z) * 0.045) * 0.6 + 2.0;
  // Rock outcrops rising north-east toward Mihintale.
  h += smoothstep(220, 430, x) * smoothstep(-100, 200, z) * 12.0;
  // The tank, held back by its earth bund on the east side.
  const e = hypot((x - A.tank[0]) / A.tankA, (z - A.tank[1]) / A.tankB);
  h -= (1.0 - smoothstep(0.6, 1.15, e)) * 11.0;
  h += (smoothstep(1.08, 1.18, e) - smoothstep(1.22, 1.34, e)) * smoothstep(-20, 40, x - A.tank[0]) * 3.5;
  // Monastery grounds.
  h = flatten(h, x, z, A.ruwanweli[0], A.ruwanweli[1], 46, 70, 3.0);
  h = flatten(h, x, z, A.jetavana[0], A.jetavana[1], 32, 52, 3.0);
  h = flatten(h, x, z, A.thuparama[0], A.thuparama[1], 18, 32, 4.0);
  h = flatten(h, x, z, A.bodhi[0], A.bodhi[1], 16, 28, 3.5);
  // The twin ponds, carved into their precinct.
  h = flatten(h, x, z, A.ponds[0], A.ponds[1], 30, 46, 3.0);
  h = pokuna(h, x, z, A.ponds[0], A.ponds[1] + 20, 6, 10, 4.0);
  h = pokuna(h, x, z, A.ponds[0], A.ponds[1] - 9, 6, 15, 4.0);
  // Isurumuniya: the rock temple and its pool.
  h = flatten(h, x, z, A.isurumuniya[0], A.isurumuniya[1], 20, 34, 2.0);
  const ip = hypot((x - A.isurumuniya[0]) / 10, (z - (A.isurumuniya[1] - 10)) / 6);
  h -= (1.0 - smoothstep(0.6, 1.0, ip)) * 3.0;
  h = flatten(h, x, z, A.samadhi[0], A.samadhi[1], 10, 20, 2.5);
  h = flatten(h, x, z, A.brazen[0], A.brazen[1], 26, 42, 3.0);
  h = flatten(h, x, z, A.field[0], A.field[1], 34, 56, 3.0);
  h = flatten(h, x, z, A.dambulla[0], A.dambulla[1], 30, 44, 3.0);
  return h;
}

function marginBase(x: number, z: number): number {
  // A nearly blank sheet: the faintest rise and fall, like paper that was once wet.
  let h = Math.sin(x * 0.006 + 0.5) * Math.cos(z * 0.007) * 3.0 + Math.sin((x + z) * 0.02) * 0.6 + 1.5;
  h = flatten(h, x, z, MARGIN.field[0], MARGIN.field[1], 34, 56, 2.0);
  h = flatten(h, x, z, MARGIN.desk[0], MARGIN.desk[1], 30, 46, 1.5);
  return h;
}

function baganBase(x: number, z: number): number {
  const G = BAGAN;
  // A dry, gently rolling plain.
  let h = Math.sin(x * 0.006 + 0.4) * Math.cos(z * 0.007 + 0.9) * 3.0
    + Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.018 + 0.2) * 1.0 + 3.0;
  // The Irrawaddy: a wide, shallow river along the west, with a high bank where Bupaya stands.
  const rd = Math.abs(x - (G.riverX + G.riverAmp * Math.sin(z * G.riverFreq)));
  h = mix(h, G.riverBed, Math.exp(-(rd / 26) * (rd / 26)));
  h = flatten(h, x, z, G.bupaya[0], G.bupaya[1], 10, 18, 6.0);
  // Mount Popa: a steep volcanic plug on a broad cone, flat on top for the monastery.
  const dp = hypot(x - G.popa[0], z - G.popa[1]);
  h += (1.0 - smoothstep(30, 110, dp)) * 16.0 + (1.0 - smoothstep(16, 30, dp)) * 38.0;
  h = flatten(h, x, z, G.popa[0], G.popa[1], 11, 15, G.popaTop);
  // Temple courts.
  h = flatten(h, x, z, G.ananda[0], G.ananda[1], 30, 46, 4.0);
  h = flatten(h, x, z, G.shwezigon[0], G.shwezigon[1], 26, 40, 4.5);
  h = flatten(h, x, z, G.dhamma[0], G.dhamma[1], 34, 50, 3.5);
  h = flatten(h, x, z, G.thatbyinnyu[0], G.thatbyinnyu[1], 24, 38, 3.5);
  h = flatten(h, x, z, G.field[0], G.field[1], 34, 56, 4.0);
  return h;
}

function lankapuraBase(x: number, z: number): number {
  const L = LANKAPURA;
  // Green rolling hill country.
  let h = Math.sin(x * 0.008 + 0.6) * Math.cos(z * 0.009 + 0.2) * 5.0
    + Math.sin(x * 0.02 + 1.1) * Math.sin(z * 0.017 + 0.5) * 2.0
    + Math.sin((x + z) * 0.05) * 0.6 + 6.0;
  // The western highlands behind a sheer escarpment.
  h += (1.0 - smoothstep(L.cliffX - 20, L.cliffX, x)) * L.plateau;
  // Mount Trikuta, levelled on top for the palace.
  const dp = hypot(x - L.palace[0], z - L.palace[1]);
  h += (1.0 - smoothstep(30, 110, dp)) * 18.0 + (1.0 - smoothstep(24, 40, dp)) * 16.0;
  h = flatten(h, x, z, L.palace[0], L.palace[1], 26, 32, L.palaceTop);
  // The river: it rises in the plunge pool under the falls and runs south.
  const rd = Math.abs(x - (L.riverX + L.riverAmp * Math.sin(z * L.riverFreq)));
  h = mix(h, L.riverBed, Math.exp(-(rd / 22) * (rd / 22)) * (1.0 - smoothstep(L.pool[1] - 10, L.pool[1] + 10, z)));
  h = mix(h, L.riverBed, 1.0 - smoothstep(L.poolR - 4, L.poolR + 6, hypot(x - L.pool[0], z - L.pool[1])));
  // Level ground for the landmarks.
  h = flatten(h, x, z, L.weragantota[0], L.weragantota[1], 30, 46, 6.0);
  h = flatten(h, x, z, L.kanniya[0], L.kanniya[1], 16, 26, 5.0);
  h = flatten(h, x, z, L.vatika[0], L.vatika[1], 26, 40, 6.5);
  h = flatten(h, x, z, L.ussangoda[0], L.ussangoda[1], 40, 60, L.plateau + 6.0);
  h = flatten(h, x, z, L.cave[0], L.cave[1], 22, 30, L.caveFloor);
  h = flatten(h, x, z, L.field[0], L.field[1], 34, 56, 6.0);
  return h;
}

function kandyBase(x: number, z: number): number {
  const K = KANDY;
  // Hill country: rolling ground in the valley, rising to a ring of hills round it.
  let h = Math.sin(x * 0.009 + 0.3) * Math.cos(z * 0.011 + 0.8) * 5.0
    + Math.sin(x * 0.023 + 0.9) * Math.sin(z * 0.019 + 0.4) * 2.0 + 9.0;
  h += smoothstep(150, 360, hypot(x - K.lake[0], z - K.lake[1])) * (18.0 + 8.0 * Math.sin(x * 0.012 + z * 0.007));
  // Tea terraces on the eastern hills.
  const stp = 2.0;
  const terr = Math.floor(h / stp) * stp + smoothstep(0.75, 1.0, fract(h / stp)) * stp;
  h = mix(h, terr, smoothstep(170, 230, x) * (1.0 - smoothstep(-160, -120, z)));
  // Sri Pada: a lone cone, steepening to a levelled summit.
  const dp = hypot(x - K.peak[0], z - K.peak[1]);
  h += (1.0 - smoothstep(14, 150, dp)) * 72.0 + (1.0 - smoothstep(10, 64, dp)) * 44.0;
  h = flatten(h, x, z, K.peak[0], K.peak[1], 8, 13, K.peakTop);
  // Level ground for the temple, the palace, the garden and the arena.
  h = flatten(h, x, z, K.temple[0], K.temple[1], 30, 44, 9.0);
  h = flatten(h, x, z, K.palace[0], K.palace[1], 16, 26, 9.0);
  h = flatten(h, x, z, K.garden[0], K.garden[1], 40, 58, 10.0);
  h = flatten(h, x, z, K.field[0], K.field[1], 34, 56, 20.0);
  // Kandy Lake, dug into the valley floor.
  const e = hypot((x - K.lake[0]) / K.lakeA, (z - K.lake[1]) / K.lakeB);
  h = mix(h, K.lakeBed, 1.0 - smoothstep(0.82, 1.08, e));
  return h;
}

function yalaBase(x: number, z: number): number {
  const Y = YALA;
  // Dry scrub plain, gently rolling.
  let h = Math.sin(x * 0.011 + 0.4) * Math.cos(z * 0.009 + 1.1) * 3.0
    + Math.sin(x * 0.027 + 2.0) * Math.sin(z * 0.023 + 0.7) * 1.2 + 6.5;
  // Sithulpawwa's granite dome, levelled on top for the dagoba.
  const dd = hypot(x - Y.sithulpawwa[0], z - Y.sithulpawwa[1]);
  h += (1.0 - smoothstep(6, 42, dd)) * 34.0;
  h = flatten(h, x, z, Y.sithulpawwa[0], Y.sithulpawwa[1], 7, 11, Y.sithulTop);
  // Waterholes, dug a little below the plain.
  for (const [wx, wz, wr] of Y.waterholes) h = mix(h, 4.2, 1.0 - smoothstep(wr * 0.6, wr * 1.3, hypot(x - wx, z - wz)));
  h = flatten(h, x, z, Y.lodge[0], Y.lodge[1], 14, 22, 6.5);
  h = flatten(h, x, z, Y.field[0], Y.field[1], 34, 56, 3.6);
  // The coast: a beach falling to a reef shelf, then the drop-off into deep water.
  const d = x - yalaCoastX(z);
  let sea = 3.2 - 0.12 * Math.min(d, 0.0) - 8.2 * (1.0 - Math.exp(-Math.max(d, 0.0) / 20.0)) - 18.0 * smoothstep(110, 180, d);
  sea += Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.8 * smoothstep(5, 20, d) * (1.0 - smoothstep(90, 120, d));
  h = mix(h, sea, smoothstep(-45, -15, d));
  // The coral garden, raised on the shelf; the wreck's basin, deeper.
  const dr = hypot(x - Y.reef[0], z - Y.reef[1]);
  h = mix(h, Y.reefTop + Math.sin(x * 0.33) * Math.sin(z * 0.29) * 0.9, 1.0 - smoothstep(26, 46, dr));
  h = mix(h, Y.wreckBed, 1.0 - smoothstep(18, 40, hypot(x - Y.wreck[0], z - Y.wreck[1])));
  // Swami Rock rising out of the sea.
  const ds = hypot(x - Y.swami[0], z - Y.swami[1]);
  h += (1.0 - smoothstep(10, 46, ds)) * 40.0;
  h = flatten(h, x, z, Y.swami[0], Y.swami[1], 8, 12, Y.swamiTop);
  return h;
}

/** A smooth staircase: whole steps with a short rounded riser, continuous so the GPU copy matches. */
function terraceSteps(v: number): number {
  return Math.floor(v) + smoothstep(0.75, 1.0, v - Math.floor(v));
}

function chinaBase(x: number, z: number): number {
  const C = CHINA;
  // Green rolling farmland.
  let h = Math.sin(x * 0.007 + 0.3) * Math.cos(z * 0.006 + 0.8) * 3.0
    + Math.sin(x * 0.019 + 1.2) * Math.sin(z * 0.023 + 0.4) * 1.1 + 5.0;
  // Karst peaks: round-topped towers rising straight out of the plain.
  for (const [kx, kz, kr, kh] of C.karsts) h += kh * (1.0 - smoothstep(kr * 0.25, kr, hypot(x - kx, z - kz)));
  // The Li River, wide and slow between them.
  const rd = Math.abs(x - chinaRiverX(z));
  h = mix(h, C.riverBed, Math.exp(-(rd / 22) * (rd / 22)));
  // The Buddha's cliff: a sandstone bluff on the east bank with a steep face.
  h = mix(h, C.buddhaTop, 1.0 - smoothstep(18, 26, hypot(x - C.buddha[0], z - C.buddha[1])));
  // The Terracotta Army: a levelled court, the pit sunk into it.
  h = flatten(h, x, z, C.pits[0], C.pits[1], 44, 64, 5.0);
  const pm = (1.0 - smoothstep(C.pitW - 2, C.pitW + 2, Math.abs(x - C.pits[0]))) * (1.0 - smoothstep(C.pitD - 2, C.pitD + 2, Math.abs(z - C.pits[1])));
  h = mix(h, C.pitFloor, pm);
  // The Lishan mound: a square, stepped hill.
  const dm = Math.max(Math.abs(x - C.mound[0]), Math.abs(z - C.mound[1]));
  h += (1.0 - smoothstep(8, 40, dm)) * C.moundH;
  // The Dragon's Backbone: a hill stepped all over with rice terraces.
  const dt = hypot(x - C.terraces[0], z - C.terraces[1]);
  const th = (1.0 - smoothstep(16, C.terraceR, dt)) * C.terraceH;
  h += terraceSteps(th / 3.0) * 3.0;
  // The Yellow Mountain: a broad granite massif with a jagged crown, flat on top for the pavilion.
  const dp = hypot(x - C.huangshan[0], z - C.huangshan[1]);
  h += (1.0 - smoothstep(40, 160, dp)) * 20.0 + (1.0 - smoothstep(14, 50, dp)) * 44.0
    + Math.sin(x * 0.09) * Math.cos(z * 0.08) * 3.0 * (1.0 - smoothstep(20, 80, dp));
  h = flatten(h, x, z, C.huangshan[0], C.huangshan[1], 9, 13, C.huangTop);
  h = flatten(h, x, z, C.field[0], C.field[1], 34, 56, 4.5);
  return h;
}

function rusBase(x: number, z: number): number {
  const R = RUS;
  // Low rolling wooded hills.
  let h = Math.sin(x * 0.006 + 0.5) * Math.cos(z * 0.007 + 0.2) * 4.0
    + Math.sin(x * 0.017 + 1.0) * Math.sin(z * 0.019 + 0.3) * 1.5 + 6.0;
  // Lake Svetloyar, and the island of Kizhi rising out of it.
  h = mix(h, R.lakeBed, 1.0 - smoothstep(R.lakeR * 0.7, R.lakeR, hypot(x - R.lake[0], z - R.lake[1])));
  h = mix(h, R.kizhiH, 1.0 - smoothstep(R.kizhiR * 0.8, R.kizhiR * 1.3, hypot(x - R.kizhi[0], z - R.kizhi[1])));
  // The hill of Buyan under its oak.
  h += (1.0 - smoothstep(10, 70, hypot(x - R.oak[0], z - R.oak[1]))) * R.oakH;
  // Koschei's crag, flat on top for the tower.
  const dt = hypot(x - R.tower[0], z - R.tower[1]);
  h += (1.0 - smoothstep(12, 60, dt)) * R.towerH;
  h = flatten(h, x, z, R.tower[0], R.tower[1], 7, 11, R.towerTop);
  // Baba Yaga's clearing and Koschei's court, levelled.
  h = flatten(h, x, z, R.hut[0], R.hut[1], R.hutR, R.hutR + 16, 6.0);
  h = flatten(h, x, z, R.field[0], R.field[1], 34, 56, 5.0);
  return h;
}

function amazonBase(x: number, z: number): number {
  const A = AMAZON;
  // Low, almost flat forest floor with gentle swells.
  let h = Math.sin(x * 0.008 + 0.2) * Math.cos(z * 0.007 + 0.9) * 2.5
    + Math.sin(x * 0.021 + 1.4) * Math.sin(z * 0.017 + 0.6) * 1.0 + 4.0;
  // The river, wide and flat-bedded, with its banks easing down to the water.
  const rd = Math.abs(z - amazonRiverZ(x));
  h = mix(h, A.riverBed, 1.0 - smoothstep(A.riverW * 0.6, A.riverW, rd));
  // The lily lagoon off the north bank: shallow, for the giant pads.
  h = mix(h, -2.5, 1.0 - smoothstep(A.lagoonR * 0.7, A.lagoonR, hypot(x - A.lagoon[0], z - A.lagoon[1])));
  // The tepui: sheer walls rising out of the forest to a flat top.
  const dt = hypot(x - A.tepui[0], z - A.tepui[1]);
  h = mix(h, A.tepuiTop, 1.0 - smoothstep(A.tepuiR - 6, A.tepuiR + 4, dt));
  // The Marajoara mound.
  h += (1.0 - smoothstep(8, 34, hypot(x - A.mound[0], z - A.mound[1]))) * A.moundH;
  // The kapok's clearing and Boiúna's beach, levelled.
  h = flatten(h, x, z, A.kapok[0], A.kapok[1], 22, 36, 4.0);
  h = flatten(h, x, z, A.field[0], A.field[1], 34, 56, 2.0);
  return h;
}

function rhineBase(x: number, z: number): number {
  const R = RHINE;
  // Rolling farmland.
  let h = Math.sin(x * 0.007 + 0.8) * Math.cos(z * 0.006 + 0.3) * 3.0
    + Math.sin(x * 0.018 + 0.4) * Math.sin(z * 0.021 + 1.1) * 1.2 + 5.0;
  // The Black Forest: dark wooded hills in the north-east, ridged.
  const df = hypot(x - R.forest[0], z - R.forest[1]);
  h += (1.0 - smoothstep(60, R.forestR, df)) * (12.0 + Math.sin(x * 0.031) * Math.cos(z * 0.027) * 6.0);
  // The castle hill: a steep cone, flat on top for the castle.
  const dc = hypot(x - R.castle[0], z - R.castle[1]);
  h += (1.0 - smoothstep(14, 70, dc)) * 40.0;
  h = flatten(h, x, z, R.castle[0], R.castle[1], 13, 17, R.castleTop);
  // Vineyards terraced up the hill on the east bank.
  const dv = hypot(x - R.vines[0], z - R.vines[1]);
  h += terraceSteps(((1.0 - smoothstep(14, R.vinesR, dv)) * R.vinesH) / 2.0) * 2.0;
  // The Rhine, wide and flat-bedded.
  const rd = Math.abs(x - rhineRiverX(z));
  h = mix(h, R.riverBed, 1.0 - smoothstep(R.riverW * 0.6, R.riverW, rd));
  // The Pfalz island in mid-river.
  h = mix(h, R.pfalzH, 1.0 - smoothstep(R.pfalzR * 0.7, R.pfalzR, hypot(x - R.pfalz[0], z - R.pfalz[1])));
  // The Lorelei: a sheer slate cliff on the east bank.
  h = mix(h, R.loreleiTop, 1.0 - smoothstep(R.loreleiR - 8, R.loreleiR + 4, hypot(x - R.lorelei[0], z - R.lorelei[1])));
  // The gingerbread house's clearing and the Lorelei's meadow, levelled.
  h = flatten(h, x, z, R.witch[0], R.witch[1], 16, 28, 12.0);
  h = flatten(h, x, z, R.field[0], R.field[1], 34, 56, 4.0);
  return h;
}

function anatoliaBase(x: number, z: number): number {
  const A = ANATOLIA;
  // A dry, rolling plateau.
  let h = Math.sin(x * 0.006 + 1.1) * Math.cos(z * 0.007 + 0.4) * 4.0
    + Math.sin(x * 0.019 + 0.3) * Math.sin(z * 0.016 + 0.9) * 1.6 + 7.0;
  // The fairy-chimney valley: a soft basin with gullies wandering across it.
  const dv = hypot(x - A.valley[0], z - A.valley[1]);
  h -= (1.0 - smoothstep(A.valleyR * 0.4, A.valleyR, dv)) * (3.5 + Math.sin(x * 0.07) * Math.cos(z * 0.06) * 1.5);
  // Pamukkale: a white hill stepped all over with travertine terraces.
  const dp = hypot(x - A.pamukkale[0], z - A.pamukkale[1]);
  h += terraceSteps(((1.0 - smoothstep(12, A.pamukkaleR, dp)) * A.pamukkaleH) / 2.5) * 2.5;
  // Mount Nemrut: a lone peak, flat on top for the terrace of the heads.
  const dn = hypot(x - A.nemrut[0], z - A.nemrut[1]);
  h += (1.0 - smoothstep(20, 130, dn)) * 46.0 + (1.0 - smoothstep(10, 40, dn)) * 20.0;
  h = flatten(h, x, z, A.nemrut[0], A.nemrut[1], 12, 16, A.nemrutTop);
  // Göbekli Tepe: a low round hill, flat on top for the circles.
  h += (1.0 - smoothstep(14, 50, hypot(x - A.gobekli[0], z - A.gobekli[1]))) * A.gobekliH;
  // Lake Van, flat-bedded, and the island of Akdamar.
  h = mix(h, A.lakeBed, 1.0 - smoothstep(A.lakeR * 0.7, A.lakeR, hypot(x - A.lake[0], z - A.lake[1])));
  h = mix(h, A.akdamarH, 1.0 - smoothstep(A.akdamarR * 0.6, A.akdamarR, hypot(x - A.akdamar[0], z - A.akdamar[1])));
  // Tepegöz's stony plain, levelled.
  h = flatten(h, x, z, A.field[0], A.field[1], 34, 56, 6.0);
  return h;
}

function polandBase(x: number, z: number): number {
  const P = POLAND;
  // A green, rolling lowland.
  let h = Math.sin(x * 0.005 + 0.7) * Math.cos(z * 0.006 + 0.2) * 3.0
    + Math.sin(x * 0.017 + 1.3) * Math.sin(z * 0.015 + 0.5) * 1.2 + 5.0;
  // The Tatras: a jagged ridge along the north, with Giewont and Rysy standing above it.
  const up = smoothstep(P.ridge0, P.ridge1, z);
  h += up * (P.ridgeH + Math.sin(x * 0.03 + 0.4) * Math.cos(z * 0.025) * 8.0);
  h += (1.0 - smoothstep(10, 70, hypot(x - P.giewont[0], z - P.giewont[1]))) * 30.0;
  h += (1.0 - smoothstep(10, 70, hypot(x - P.rysy[0], z - P.rysy[1]))) * 34.0;
  // Białowieża: the old forest floor, a little raised and uneven.
  const df = hypot(x - P.forest[0], z - P.forest[1]);
  h += (1.0 - smoothstep(40, P.forestR, df)) * (4.0 + Math.sin(x * 0.04) * Math.cos(z * 0.035) * 2.0);
  // Malbork's mound, flat on top for the castle.
  h += (1.0 - smoothstep(20, 60, hypot(x - P.malbork[0], z - P.malbork[1]))) * 8.0;
  h = flatten(h, x, z, P.malbork[0], P.malbork[1], 26, 34, P.malborkTop);
  // The salt mine's yard at Wieliczka.
  h = flatten(h, x, z, P.mine[0], P.mine[1], 16, 26, 7.0);
  // Wawel's limestone crag.
  h += (1.0 - smoothstep(8, 24, hypot(x - P.wawel[0], z - P.wawel[1]))) * P.wawelH;
  // Morskie Oko, flat-bedded in its cirque.
  h = mix(h, P.lakeBed, 1.0 - smoothstep(P.lakeR * 0.7, P.lakeR, hypot(x - P.lake[0], z - P.lake[1])));
  // The meadow before the Dragon's Den, levelled.
  h = flatten(h, x, z, P.field[0], P.field[1], 34, 56, 5.0);
  return h;
}

function franceBase(x: number, z: number): number {
  const F = FRANCE;
  // Soft green farmland, gently rolling.
  let h = Math.sin(x * 0.006 + 0.4) * Math.cos(z * 0.005 + 1.2) * 3.2
    + Math.sin(x * 0.016 + 0.9) * Math.sin(z * 0.018 + 0.2) * 1.3 + 5.5;
  // The Gévaudan: wooded hills rising along the north.
  const up = smoothstep(F.hills0, F.hills1, z);
  h += up * (F.hillsH + Math.sin(x * 0.024 + 0.7) * Math.cos(z * 0.021) * 9.0);
  // Provence's lavender plateau, raised and levelled.
  const dl = hypot(x - F.lavender[0], z - F.lavender[1]);
  h = mix(h, F.lavenderH, 1.0 - smoothstep(F.lavenderR, F.lavenderR + 30, dl));
  // Chambord's terrace.
  h = flatten(h, x, z, F.chambord[0], F.chambord[1], 30, 46, F.chambordTop);
  // Carnac's low rise.
  h += (1.0 - smoothstep(20, 60, hypot(x - F.carnac[0], z - F.carnac[1]))) * F.carnacH;
  // The bay, flat and shallow, and the Mount rising steep out of it.
  h = mix(h, F.bayBed, 1.0 - smoothstep(F.bayR * 0.65, F.bayR, hypot(x - F.bay[0], z - F.bay[1])));
  const dm = hypot(x - F.mont[0], z - F.mont[1]);
  h = mix(h, F.montH * (1.0 - smoothstep(7, F.montR, dm)) + 1.0, 1.0 - smoothstep(F.montR * 0.8, F.montR * 1.2, dm));
  // The Beast's clearing, levelled.
  h = flatten(h, x, z, F.field[0], F.field[1], 34, 56, 14.0);
  return h;
}

/** A square stepped pyramid of `height`, `half` wide at the foot, risen from flat ground at `base` (4 m terraces). */
function stepPyramid(h: number, x: number, z: number, cx: number, cz: number, half: number, height: number, base: number): number {
  const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
  h = mix(h, base, 1.0 - smoothstep(half, half + 14, d));
  return h + terraceSteps(((1.0 - smoothstep(half * 0.25, half, d)) * height) / 4.0) * 4.0;
}

function mexicoBase(x: number, z: number): number {
  const M = MEXICO;
  // The high, level valley floor.
  let h = Math.sin(x * 0.005 + 1.4) * Math.cos(z * 0.006 + 0.3) * 2.4
    + Math.sin(x * 0.019 + 0.6) * Math.sin(z * 0.014 + 1.2) * 1.0 + 5.0;
  // Hills round the valley's rim.
  h += smoothstep(M.hills0, M.hills1, hypot(x, z)) * (M.hillsH + Math.sin(x * 0.03) * Math.cos(z * 0.027) * 6.0);
  // Teotihuacan: the Avenue of the Dead levelled, and its two pyramids.
  const da = Math.abs(x - M.avenueX);
  const onAvenue = (1.0 - smoothstep(10, 22, da)) * (1.0 - smoothstep(M.avenueZ1, M.avenueZ1 + 20, z)) * smoothstep(M.avenueZ0 - 20, M.avenueZ0, z);
  h = mix(h, M.teoBase, onAvenue);
  h = stepPyramid(h, x, z, M.sun[0], M.sun[1], M.sunHalf, M.sunH, M.teoBase);
  h = stepPyramid(h, x, z, M.moon[0], M.moon[1], M.moonHalf, M.moonH, M.teoBase);
  // Lake Texcoco round the island city, dry along the causeways.
  const C = CITIES[ZoneId.Mexico];
  const dc = hypot(x - C.x, z - C.z);
  const ring = smoothstep(C.r + M.lakeIn, C.r + M.lakeIn + 10, dc) * (1.0 - smoothstep(C.r + M.lakeOut - 10, C.r + M.lakeOut, dc));
  let cw = 1e9;
  for (const [[ax, az], [bx, bz]] of M.causeways) cw = Math.min(cw, segDist(x, z, ax, az, bx, bz));
  h = mix(h, M.lakeBed, ring * smoothstep(M.causewayHalf, M.causewayHalf + 3, cw));
  // The Great Ball Court, levelled.
  h = flatten(h, x, z, M.field[0], M.field[1], 34, 56, 7.0);
  return h;
}

function himalBase(x: number, z: number): number {
  const H = HIMAL;
  let h = Math.sin(x * 0.007 + 0.3) * Math.cos(z * 0.009 + 0.6) * 7.0
    + Math.sin(x * 0.019 + 0.8) * Math.sin(z * 0.016) * 3.0
    + Math.sin((x - z) * 0.05) * 0.8 + 11.0;
  // The great range rising to the north, and the crag of the Tiger's Nest.
  h += smoothstep(200, 420, z) * (30.0 + 10.0 * Math.sin(x * 0.011));
  const dc = hypot(x - H.crag[0], z - H.crag[1]);
  h += (1.0 - smoothstep(25, 110, dc)) * 50.0;
  h = flatten(h, x, z, H.ledge[0], H.ledge[1], 20, 30, H.ledgeTop);
  // The gorge: its bed carved down to a fixed level below the water.
  const rd = Math.abs(z - (H.riverZ + H.riverAmp * Math.sin(x * H.riverFreq)));
  h = mix(h, H.riverBed, Math.exp(-(rd / 12) * (rd / 12)));
  // The turquoise lake.
  const e = hypot((x - H.lake[0]) / H.lakeA, (z - H.lake[1]) / H.lakeB);
  h = mix(h, -8.0, 1.0 - smoothstep(0.6, 1.1, e));
  h = flatten(h, x, z, H.dzong[0], H.dzong[1], 36, 56, 12.0);
  h = flatten(h, x, z, H.chorten[0], H.chorten[1], 26, 40, 9.0);
  h = flatten(h, x, z, H.field[0], H.field[1], 34, 56, 16.0);
  h = flatten(h, x, z, H.crystal[0], H.crystal[1], 26, 40, H.crystalFloor);
  return h;
}

/** The moat ring round the temple island (0 outside, 1 in the water), with the causeway left dry. */
function angkorMoat(x: number, z: number): number {
  const A = ANGKOR;
  const dx = x - A.wat[0], dz = z - A.wat[1];
  const outer = Math.max(Math.abs(dx) / A.moatOuter[0], Math.abs(dz) / A.moatOuter[1]);
  const inner = Math.max(Math.abs(dx) / A.moatInner[0], Math.abs(dz) / A.moatInner[1]);
  const ring = smoothstep(0.97, 1.0, inner) * (1.0 - smoothstep(0.97, 1.0, outer));
  const cause = (1.0 - smoothstep(4, 6, Math.abs(dx))) * (1.0 - smoothstep(-2, 2, dz));
  return ring * (1.0 - cause);
}

function angkorBase(x: number, z: number): number {
  const A = ANGKOR;
  let h = Math.sin(x * 0.008 + 0.7) * Math.cos(z * 0.01) * 4.5
    + Math.sin(x * 0.02 + 1.0) * Math.sin(z * 0.017) * 2.0
    + Math.sin((x + z) * 0.05) * 0.5 + 5.0;
  // The Kulen hills to the north.
  h += smoothstep(250, 430, z) * (14.0 + 6.0 * Math.sin(x * 0.013));
  // The great lake.
  const e = hypot((x - A.lake[0]) / A.lakeA, (z - A.lake[1]) / A.lakeB);
  h -= (1.0 - smoothstep(0.55, 1.15, e)) * 10.0;
  // The temple-mountain on its island inside the moat.
  h = flatten(h, x, z, A.wat[0], A.wat[1], 72, 92, 3.0);
  h -= angkorMoat(x, z) * 5.5;
  h = flatten(h, x, z, A.bayon[0], A.bayon[1], 30, 46, 4.0);
  h = flatten(h, x, z, A.taprohm[0], A.taprohm[1], 32, 50, 4.5);
  h = flatten(h, x, z, A.elephants[0], A.elephants[1], 26, 40, 4.0);
  // Bakheng's hill with its levelled crown.
  const db = hypot(x - A.bakheng[0], z - A.bakheng[1]);
  h = flatten(h + (1.0 - smoothstep(20, 75, db)) * 12.0, x, z, A.bakheng[0], A.bakheng[1], 20, 30, A.bakhengTop);
  h = flatten(h, x, z, A.field[0], A.field[1], 34, 56, 5.0);
  return h;
}

function silkBase(x: number, z: number): number {
  const S = SILK;
  let h = Math.sin(x * 0.006 + 0.2) * Math.cos(z * 0.008 + 0.5) * 6.0
    + Math.sin(x * 0.017) * Math.sin(z * 0.015 + 1.2) * 2.5 + 2.0;
  // The dune sea to the west: sharp crescent ridges marching with the wind.
  const dm = (1.0 - smoothstep(-200, -40, x)) * (1.0 - smoothstep(120, 260, z));
  const ph = x * 0.03 + Math.sin(z * 0.011) * 2.4 + Math.sin(z * 0.027 + x * 0.004) * 0.8;
  const ridge = 1.0 - Math.abs(Math.sin(ph));
  h += dm * ridge * ridge * 9.0;
  // The Heavenly Mountains rising to the north.
  h += smoothstep(250, 430, z) * (12.0 + 6.0 * Math.sin(x * 0.012));
  // The oasis basin.
  const e = hypot((x - S.oasis[0]) / S.oasisA, (z - S.oasis[1]) / S.oasisB);
  h -= (1.0 - smoothstep(0.5, 1.2, e)) * 7.0;
  // The citadel's hill, levelled on top.
  const dc = hypot(x - S.citadel[0], z - S.citadel[1]);
  h = flatten(h + (1.0 - smoothstep(24, 80, dc)) * 12.0, x, z, S.citadel[0], S.citadel[1], 26, 36, S.citadelTop);
  h = flatten(h, x, z, S.caravanserai[0], S.caravanserai[1], 30, 46, 2.5);
  h = flatten(h, x, z, S.buried[0], S.buried[1], 26, 42, 1.5);
  h = flatten(h, x, z, S.field[0], S.field[1], 34, 56, 2.0);
  h = flatten(h, x, z, S.yardangs[0], S.yardangs[1], 40, 60, 1.0);
  return h;
}

CITY_H[ZoneId.Meadows] = Math.round(meadowsBase(CITIES[ZoneId.Meadows].x, CITIES[ZoneId.Meadows].z) * 10) / 10;
CITY_H[ZoneId.Lanka] = Math.round(lankaBase(CITIES[ZoneId.Lanka].x, CITIES[ZoneId.Lanka].z) * 10) / 10;
CITY_H[ZoneId.Wonders] = Math.round(wondersBase(CITIES[ZoneId.Wonders].x, CITIES[ZoneId.Wonders].z) * 10) / 10;
CITY_H[ZoneId.Highlands] = Math.round(highlandsBase(CITIES[ZoneId.Highlands].x, CITIES[ZoneId.Highlands].z) * 10) / 10;
CITY_H[ZoneId.Yamato] = Math.round(yamatoBase(CITIES[ZoneId.Yamato].x, CITIES[ZoneId.Yamato].z) * 10) / 10;
CITY_H[ZoneId.Joseon] = Math.round(joseonBase(CITIES[ZoneId.Joseon].x, CITIES[ZoneId.Joseon].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Yamato]) VILLAGE_H[v.key] = Math.round(yamatoBase(v.x, v.z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Joseon]) VILLAGE_H[v.key] = Math.round(joseonBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Margin] = Math.round(marginBase(CITIES[ZoneId.Margin].x, CITIES[ZoneId.Margin].z) * 10) / 10;
CITY_H[ZoneId.Himalaya] = Math.round(himalBase(CITIES[ZoneId.Himalaya].x, CITIES[ZoneId.Himalaya].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Himalaya]) VILLAGE_H[v.key] = Math.round(himalBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Bagan] = Math.round(baganBase(CITIES[ZoneId.Bagan].x, CITIES[ZoneId.Bagan].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Bagan]) VILLAGE_H[v.key] = Math.round(baganBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Lankapura] = Math.round(lankapuraBase(CITIES[ZoneId.Lankapura].x, CITIES[ZoneId.Lankapura].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Lankapura]) VILLAGE_H[v.key] = Math.round(lankapuraBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Kandy] = Math.round(kandyBase(CITIES[ZoneId.Kandy].x, CITIES[ZoneId.Kandy].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Kandy]) VILLAGE_H[v.key] = Math.round(kandyBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Yala] = Math.round(yalaBase(CITIES[ZoneId.Yala].x, CITIES[ZoneId.Yala].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Yala]) VILLAGE_H[v.key] = Math.round(yalaBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.China] = Math.round(chinaBase(CITIES[ZoneId.China].x, CITIES[ZoneId.China].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.China]) VILLAGE_H[v.key] = Math.round(chinaBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Rus] = Math.round(rusBase(CITIES[ZoneId.Rus].x, CITIES[ZoneId.Rus].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Rus]) VILLAGE_H[v.key] = Math.round(rusBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Amazon] = Math.round(amazonBase(CITIES[ZoneId.Amazon].x, CITIES[ZoneId.Amazon].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Amazon]) VILLAGE_H[v.key] = Math.round(amazonBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Rhine] = Math.round(rhineBase(CITIES[ZoneId.Rhine].x, CITIES[ZoneId.Rhine].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Rhine]) VILLAGE_H[v.key] = Math.round(rhineBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Anatolia] = Math.round(anatoliaBase(CITIES[ZoneId.Anatolia].x, CITIES[ZoneId.Anatolia].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Anatolia]) VILLAGE_H[v.key] = Math.round(anatoliaBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Poland] = Math.round(polandBase(CITIES[ZoneId.Poland].x, CITIES[ZoneId.Poland].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Poland]) VILLAGE_H[v.key] = Math.round(polandBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.France] = Math.round(franceBase(CITIES[ZoneId.France].x, CITIES[ZoneId.France].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.France]) VILLAGE_H[v.key] = Math.round(franceBase(v.x, v.z) * 10) / 10;
/** 1 on the rivers, the channels and the canal of Ayutthaya, 0 on dry ground and along the bridges. */
function ayutthayaWater(x: number, z: number): number {
  const A = AYUTTHAYA;
  const C = CITIES[ZoneId.Ayutthaya];
  const dc = hypot(x - C.x, z - C.z);
  let w = smoothstep(C.r + A.riverIn, C.r + A.riverIn + 5, dc) * (1.0 - smoothstep(C.r + A.riverOut - 5, C.r + A.riverOut, dc));
  for (const [[ax, az], [bx, bz]] of A.channels) w = Math.max(w, 1.0 - smoothstep(A.channelHalf, A.channelHalf + 6, segDist(x, z, ax, az, bx, bz)));
  w = Math.max(w, 1.0 - smoothstep(A.canalHalf, A.canalHalf + 4, segDist(x, z, A.canal[0][0], A.canal[0][1], A.canal[1][0], A.canal[1][1])));
  let bw = 1e9;
  for (const [[ax, az], [bx, bz]] of A.bridges) bw = Math.min(bw, segDist(x, z, ax, az, bx, bz));
  return w * smoothstep(A.bridgeHalf, A.bridgeHalf + 3, bw);
}

/** Where the sea of Hạ Long Bay begins, at z. */
export function ayutthayaShore(z: number): number {
  return AYUTTHAYA.shoreX + Math.sin(z * 0.02) * 12;
}

/** A limestone tower of the bay: sheer sides, a lumpy round top. */
function karst(h: number, x: number, z: number, cx: number, cz: number, r: number, height: number, seed: number): number {
  const a = Math.atan2(z - cz, x - cx);
  const d = hypot(x - cx, z - cz) * (1 + 0.12 * Math.sin(a * 3 + seed));
  const top = AYUTTHAYA.seaBed + height + Math.sin(x * 0.31) * Math.cos(z * 0.29) * 1.5;
  return Math.max(h, mix(AYUTTHAYA.seaBed, top, 1.0 - smoothstep(r * 0.5, r, d)));
}

function ayutthayaBase(x: number, z: number): number {
  const A = AYUTTHAYA;
  // The low, flat rice plain.
  let h = 2.6 + Math.sin(x * 0.006 + 0.4) * Math.cos(z * 0.007 + 1.1) * 1.2 + Math.sin(x * 0.021 + 1.0) * Math.sin(z * 0.017 + 0.3) * 0.5;
  // Wat Phra Si Sanphet's platform.
  h = flatten(h, x, z, A.sanphet[0], A.sanphet[1], 30, 44, A.sanphetH);
  // The rivers round the city, the Chao Phraya and the canal.
  h = mix(h, A.riverBed, ayutthayaWater(x, z));
  // Hạ Long Bay to the east, and its limestone towers.
  h = mix(h, A.seaBed, smoothstep(ayutthayaShore(z) - 10, ayutthayaShore(z) + 40, x));
  for (let i = 0; i < A.karsts.length; i++) {
    const [kx, kz, kr, kh] = A.karsts[i];
    h = karst(h, x, z, kx, kz, kr, kh, i * 1.7);
  }
  // The hidden cove and the sand spit out to it.
  h = mix(h, A.fieldH - 0.2, 1.0 - smoothstep(A.spitHalf, A.spitHalf + 4, segDist(x, z, A.spit[0][0], A.spit[0][1], A.spit[1][0], A.spit[1][1])));
  h = flatten(h, x, z, A.field[0], A.field[1], 34, 52, A.fieldH);
  return h;
}

/** 1 on the Nile, 0 on its banks and on the sandbar fords. */
function nileWater(x: number, z: number): number {
  const N = NILE;
  let w = 1.0 - smoothstep(N.riverHalf, N.riverHalf + 8, Math.abs(x - nileRiverX(z)));
  for (const fz of N.fords) w *= smoothstep(N.fordHalf, N.fordHalf + 3, Math.abs(z - fz));
  return w;
}

/** 1 on the fords' sandbars across the river. */
function nileFord(x: number, z: number): number {
  const N = NILE;
  let f = 0;
  for (const fz of N.fords) f = Math.max(f, 1.0 - smoothstep(N.fordHalf, N.fordHalf + 3, Math.abs(z - fz)));
  return f * (1.0 - smoothstep(N.riverHalf + 4, N.riverHalf + 12, Math.abs(x - nileRiverX(z))));
}

/** A smooth-sided pyramid of `height`, `half` wide at the foot, risen from `base` (its faces run on down into lower ground). */
function smoothPyramid(h: number, x: number, z: number, cx: number, cz: number, half: number, height: number, base: number): number {
  const d = Math.max(Math.abs(x - cx), Math.abs(z - cz));
  return Math.max(h, base + height * (1 - d / half));
}

function nileBase(x: number, z: number): number {
  const N = NILE;
  const dr = Math.abs(x - nileRiverX(z));
  // The green floodplain by the river, rising to the desert, with low dunes.
  let h = N.plainH + Math.sin(x * 0.013 + 0.5) * Math.cos(z * 0.011) * 0.4;
  const dune = Math.sin(x * 0.021 + z * 0.012) * Math.cos(z * 0.017 - x * 0.006) * 1.6;
  h = mix(h, N.desertH + dune, smoothstep(N.desert0, N.desert1, dr));
  // The Theban cliffs along the west, fading out to the north, and the Valley of the Kings cut into them.
  const cliff = (1.0 - smoothstep(N.cliffX - 10, N.cliffX + 10, x)) * (1.0 - smoothstep(N.cliffEnd - 20, N.cliffEnd + 20, z));
  const wadi = 1.0 - smoothstep(N.valleyHalf, N.valleyHalf + 14, Math.abs(z - N.valleyZ));
  h += cliff * (N.cliffH + Math.sin(z * 0.05) * 2.0) * (1.0 - wadi);
  // The pyramids of Giza on the northern desert.
  for (const [px, pz, ph, pht] of N.pyramids) h = smoothPyramid(h, x, z, px, pz, ph, pht, N.desertH);
  // The river, and its sandbar fords.
  h = mix(h, N.riverBed, nileWater(x, z));
  h = mix(h, N.fordH, nileFord(x, z));
  // The floor of the Valley of the Kings, levelled for the Warden.
  h = flatten(h, x, z, N.field[0], N.field[1], 34, 52, N.desertH);
  return h;
}

CITY_H[ZoneId.Nile] = Math.round(nileBase(CITIES[ZoneId.Nile].x, CITIES[ZoneId.Nile].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Nile]) VILLAGE_H[v.key] = Math.round(nileBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Ayutthaya] = Math.round(ayutthayaBase(CITIES[ZoneId.Ayutthaya].x, CITIES[ZoneId.Ayutthaya].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Ayutthaya]) VILLAGE_H[v.key] = Math.round(ayutthayaBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Mexico] = Math.round(mexicoBase(CITIES[ZoneId.Mexico].x, CITIES[ZoneId.Mexico].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Mexico]) VILLAGE_H[v.key] = Math.round(mexicoBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Angkor] = Math.round(angkorBase(CITIES[ZoneId.Angkor].x, CITIES[ZoneId.Angkor].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Angkor]) VILLAGE_H[v.key] = Math.round(angkorBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.SilkRoad] = Math.round(silkBase(CITIES[ZoneId.SilkRoad].x, CITIES[ZoneId.SilkRoad].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.SilkRoad]) VILLAGE_H[v.key] = Math.round(silkBase(v.x, v.z) * 10) / 10;
CITY_H[ZoneId.Anuradhapura] = Math.round(anuradhaBase(CITIES[ZoneId.Anuradhapura].x, CITIES[ZoneId.Anuradhapura].z) * 10) / 10;
for (const v of VILLAGES[ZoneId.Anuradhapura]) VILLAGE_H[v.key] = Math.round(anuradhaBase(v.x, v.z) * 10) / 10;

/** The city plateau height in a zone (world builders put streets on it). */
export function cityHeight(zn: ZoneId): number {
  return CITY_H[zn];
}

export function terrainHeight(x: number, z: number): number {
  if (zone === ZoneId.Lanka) return lanka(x, z);
  if (zone === ZoneId.Wonders) return wonders(x, z);
  if (zone === ZoneId.Highlands) return highlands(x, z);
  if (zone === ZoneId.Yamato) return yamato(x, z);
  if (zone === ZoneId.Joseon) return joseon(x, z);
  if (zone === ZoneId.Anuradhapura) return anuradhapura(x, z);
  if (zone === ZoneId.SilkRoad) return silkRoad(x, z);
  if (zone === ZoneId.Angkor) return angkor(x, z);
  if (zone === ZoneId.Himalaya) return himalaya(x, z);
  if (zone === ZoneId.Margin) return margin(x, z);
  if (zone === ZoneId.Bagan) return bagan(x, z);
  if (zone === ZoneId.Lankapura) return lankapura(x, z);
  if (zone === ZoneId.Kandy) return kandy(x, z);
  if (zone === ZoneId.Yala) return yala(x, z);
  if (zone === ZoneId.China) return china(x, z);
  if (zone === ZoneId.Rus) return rus(x, z);
  if (zone === ZoneId.Amazon) return amazon(x, z);
  if (zone === ZoneId.Rhine) return rhine(x, z);
  if (zone === ZoneId.Anatolia) return anatolia(x, z);
  if (zone === ZoneId.Poland) return poland(x, z);
  if (zone === ZoneId.France) return france(x, z);
  if (zone === ZoneId.Mexico) return mexico(x, z);
  if (zone === ZoneId.Ayutthaya) return ayutthaya(x, z);
  if (zone === ZoneId.Nile) return nile(x, z);
  return meadows(x, z);
}

/** Surface normal via central differences. Returns [nx, ny, nz]. */
export function terrainNormal(x: number, z: number, out: [number, number, number] = [0, 1, 0]): [number, number, number] {
  const e = 0.5;
  const hl = terrainHeight(x - e, z);
  const hr = terrainHeight(x + e, z);
  const hd = terrainHeight(x, z - e);
  const hu = terrainHeight(x, z + e);
  const nx = hl - hr;
  const ny = 2 * e;
  const nz = hd - hu;
  const len = hypot3(nx, ny, nz);
  out[0] = nx / len;
  out[1] = ny / len;
  out[2] = nz / len;
  return out;
}


/**
 * Road polylines per zone ([x, z] control points). Grass is cleared along
 * them (CPU + GLSL) and World draws a dirt ribbon on top.
 */
export const ROADS: Record<ZoneId, [number, number][][]> = {
  [ZoneId.Meadows]: [
    [[6, -82], [10, -40], [30, 20], [38, 42], [-20, 90], [-118, 112]],
    [[30, 20], [90, 90], [132, 150], [60, 200], [-10, 218]],
    [[10, -40], [80, -110], [150, -160], [162, -170]],
  ],
  [ZoneId.Lanka]: [
    [[-30, 8], [-40, 40], [-60, 70], [-30, 100], [0, 111]],
    [[-30, 8], [20, -10], [70, 10], [118, 30], [180, 20], [230, -40]],
    [[-40, 40], [-110, 80], [-150, 120]],
    [[-30, 8], [-62, -40], [-62, -78]],
    [[-62, -78], [-130, -150], [-190, -205], [-200, -212]],
  ],
  [ZoneId.Wonders]: [
    [[-20, -160], [-10, -100], [0, -20], [0, 60], [0, 108]],
    [[-10, -100], [-80, -90], [-150, -78]],
    [[0, -20], [60, -30], [95, -30]],
    [[0, 60], [80, 80], [150, 120], [168, 118]],
    [[0, 108], [-60, 200], [-130, 280], [-140, 290]],
  ],
  [ZoneId.Highlands]: [
    [[0, -190], [20, -140], [60, -120], [130, -100], [200, -40], [230, 60], [245, 180]],
    [[60, -120], [10, -105], [-40, -100]],
    [[200, -40], [190, 60], [160, 120], [150, 140]],
    [[0, -190], [-80, -170], [-180, -150], [-260, -120]],
  ],
  [ZoneId.Yamato]: [
    [[0, -190], [20, -120], [40, -70], [60, 10], [110, 70], [130, 95]],
    [[20, -120], [110, -115], [160, -110]],
    [[60, 10], [-20, 0], [-60, -10], [-118, -18]],
    [[40, -70], [-10, -150], [-30, -200]],
    [[110, -115], [200, -170], [250, -215]],
    [[60, 10], [20, 100], [-10, 170]],
    [[-60, -10], [-160, -40], [-215, 10], [-245, 48]],
    [[-160, -40], [-250, 0], [-312, 32]],
    [[20, 100], [-20, 116], [-34, 124]],
    [[-10, -150], [-120, -190], [-232, -226]],
  ],
  [ZoneId.Joseon]: [
    [[0, -190], [10, -100], [10, 0], [10, 70], [10, 100]],
    [[10, -100], [80, -120], [150, -140]],
    [[10, 0], [70, 20], [96, 28]],
    [[10, -100], [-60, -110], [-150, -60], [-205, -45]],
    [[-150, -60], [-200, -140], [-225, -215]],
    [[10, 70], [-80, 120], [-150, 200], [-165, 220]],
    [[-165, 220], [-160, 300], [-152, 310]],
    [[10, 70], [100, 100], [162, 116]],
    [[80, -120], [160, -70], [250, -60], [304, -60]],
  ],
  [ZoneId.Anuradhapura]: [
    [[0, -190], [0, -110], [10, -20], [30, 60], [36, 66]],
    [[0, -110], [-60, -90], [-100, -76]],
    [[10, -20], [90, -60], [122, -92]],
    [[90, -60], [170, -40], [178, -28]],
    [[30, 60], [-30, 80], [-62, 100]],
    [[-30, 80], [-40, 150], [-32, 196]],
    [[30, 60], [100, 120], [130, 176]],
    [[100, 120], [180, 160], [262, 180], [270, 192]],
    [[178, -28], [260, 10], [312, 34]],
    [[-60, -90], [-68, -30], [-70, -10]],
    [[-60, -90], [-180, -150], [-284, -210]],
    [[-40, 150], [-140, 200], [-210, 236]],
  ],
  [ZoneId.SilkRoad]: [
    [[0, -190], [30, -120], [86, -70]],
    [[112, -40], [180, -90], [250, -150], [280, -186]],
    [[68, -40], [0, -20], [-30, -2]],
    [[-30, -2], [-80, -20], [-120, -20]],
    [[-120, -20], [-220, -20], [-308, -12]],
    [[-80, -20], [-170, -90], [-196, -108]],
    [[90, -18], [110, 60], [170, 120], [186, 140]],
    [[-30, -2], [-60, 90], [-140, 160], [-186, 196]],
    [[110, 60], [80, 180], [50, 234]],
    [[180, -90], [260, 0], [306, 52]],
  ],
  [ZoneId.Angkor]: [
    [[0, -190], [0, -110], [20, -40], [40, 40], [40, 76]],
    [[0, -110], [80, -150], [120, -212]],
    [[20, -40], [-80, -40], [-140, -34]],
    [[-80, -40], [-200, -130], [-232, -172]],
    [[20, -40], [110, -60], [148, -60]],
    [[40, 40], [-60, 60], [-84, 66]],
    [[-60, 60], [-120, 120], [-180, 186]],
    [[-120, 120], [-60, 220], [-46, 262]],
    [[-120, 120], [-240, 110], [-312, 102]],
    [[110, 4], [200, 90], [236, 150]],
    [[200, 90], [280, 50], [312, 36]],
    [[40, 40], [110, 4]],
  ],
  [ZoneId.Margin]: [
    [[0, -190], [-40, -150], [-118, -118]],
    [[0, -190], [20, -80], [10, 60], [4, 192]],
    [[20, -80], [140, -160], [232, -232]],
  ],
  [ZoneId.Bagan]: [
    [[0, -190], [-10, -120], [-40, -70], [-20, 10], [40, 70]],
    [[40, 70], [-30, 130], [-80, 190], [-110, 300]],
    [[-40, -70], [-120, -40], [-178, 30]],
    [[40, 70], [120, 20], [190, -50], [250, -150], [264, -186]],
    [[-10, -120], [-90, -170], [-130, -196]],
    [[190, -50], [280, -10], [318, 30]],
    [[40, 70], [80, 180], [100, 270]],
    [[120, 20], [220, 140], [270, 214]],
  ],
  [ZoneId.Lankapura]: [
    [[0, -190], [10, -120], [20, -40], [10, 40], [10, 80]],
    [[20, -40], [-60, -80], [-100, -40], [-110, 40]],
    [[10, -120], [80, -120], [150, -110]],
    [[150, -110], [230, -140], [255, -172]],
    [[10, 40], [100, 80], [190, 110]],
    [[190, 110], [290, 60], [318, 50]],
    [[10, 40], [-60, 70], [-118, 88]],
    [[-118, 88], [-160, 130], [-190, 155]],
    [[100, 80], [90, 200], [60, 300]],
    [[90, 200], [-20, 260], [-75, 285]],
  ],
  [ZoneId.Kandy]: [
    [[0, -190], [10, -120], [10, -50], [10, -24]],
    ...KANDY.perahera.slice(0, -1).map((p, i, a) => [p, a[(i + 1) % a.length]]),
    [[40, 54], [40, 60]],
    [[-56, 16], [-120, -20], [-160, -50], [-186, -64]],
    [[10, -120], [60, -125], [74, -128]],
    [[124, 30], [200, -40], [240, -120], [255, -167]],
    [[-40, 42], [-20, 90], [-12, 124]],
    [[124, 30], [220, 50], [306, 58]],
    [[100, 54], [150, 140], [190, 200]],
  ],
  [ZoneId.Yala]: [
    [[0, -190], [20, -150], [52, -118]],
    [[52, -118], [-10, -40], [-30, 10], [-40, 80], [-60, 112]],
    [[-30, 10], [-120, 40], [-180, 52]],
    [[-40, 80], [-110, 160], [-120, 230]],
    [[52, -118], [100, -60], [140, 2]],
    [[140, 2], [110, 70], [80, 160], [60, 260]],
    [[0, -190], [-90, -210], [-167, -228]],
    [[20, -150], [80, -200], [102, -222]],
    [[80, 160], [170, 220], [196, 242]],
  ],
  [ZoneId.China]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [60, -130], [130, -80]],
    [[130, -80], [90, -20], [60, 8]],
    [[60, 8], [96, 64], [104, 150], [76, 240], [52, 272]],
    [[0, -190], [-60, -120], [-110, -20], [-140, 40]],
    [[-140, 40], [-146, -6]],
    [[130, -80], [190, 20], [215, 115]],
    [[215, 115], [228, 170]],
  ],
  [ZoneId.Rus]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [60, -120], [110, -70]],
    [[110, -70], [60, -10], [0, 40]],
    [[0, 40], [20, 160], [40, 252]],
    [[0, 40], [100, 60], [182, 70]],
    [[0, -190], [-70, -120], [-130, -60]],
    [[-130, -60], [-110, 60], [-100, 200]],
    [[-100, 200], [-120, 182]],
  ],
  [ZoneId.Amazon]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [-80, -160], [-190, -130]],
    [[0, -190], [-40, -60], [-120, 50]],
    [[0, -190], [50, -60], [130, 50]],
    [[130, 50], [40, 60], [0, 78]],
    [[0, 166], [20, 230], [40, 252]],
    [[0, 166], [-120, 200], [-260, 210], [-300, 210]],
    [[40, 252], [120, 268], [150, 290]],
  ],
  [ZoneId.Rhine]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [-20, -170], [-40, -140]],
    [[-40, -140], [-90, -60], [-120, -20], [-125, 40], [-90, 50]],
    [[-90, 50], [-110, 120], [-118, 200], [-60, 280]],
    [[0, -190], [40, -40], [110, 90]],
    [[110, 90], [80, 170], [60, 230]],
    [[60, 230], [150, 270], [200, 300]],
  ],
  [ZoneId.Anatolia]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [-40, -130], [-80, -60]],
    [[-80, -60], [-110, 0], [-120, 60]],
    [[0, -190], [20, -80], [40, 40]],
    [[40, 40], [90, -20], [150, -60]],
    [[40, 40], [-20, 140], [-60, 230]],
    [[-60, 230], [-120, 290], [-170, 320]],
    [[40, 40], [140, 200], [200, 290]],
  ],
  [ZoneId.Poland]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [-30, -130], [-40, -60]],
    [[-40, -60], [-100, -90], [-150, -110]],
    [[0, -190], [30, -80], [60, 20]],
    [[60, 20], [130, 70], [190, 110]],
    [[60, 20], [0, 90], [-60, 150]],
    [[-60, 150], [-110, 200], [-150, 235]],
    [[-150, 235], [-80, 270], [-20, 285]],
    [[-40, -60], [-160, 10], [-200, 50]],
  ],
  [ZoneId.France]: [
    [[0, -190], [100, -215], [176, -240]],
    [[0, -190], [-20, -130], [-40, -70]],
    [[-40, -70], [-100, -100], [-150, -120]],
    [[0, -190], [40, -100], [70, 30]],
    [[70, 30], [120, 100], [160, 150]],
    [[70, 30], [0, 100], [-110, 170]],
    [[-110, 170], [-20, 240], [60, 290]],
    [[-40, -70], [-110, 0], [-150, 60]],
  ],
  [ZoneId.Nile]: [
    [[60, -170], [90, -120], [110, -90]],
    [[60, -170], [80, -220], [90, -250]],
    [[60, -170], [0, -150], [-90, -150], [-130, -120]],
    [[-130, -120], [-150, -40], [-170, 30], [-230, 30]],
    [[150, 40], [140, 120], [120, 200]],
    [[120, 200], [40, 245], [-60, 245], [-100, 240]],
  ],
  [ZoneId.Ayutthaya]: [
    [[60, -140], [20, -150], [-12, -166]],
    [[60, -140], [-10, -100], [-58, -60], [-116, -60]],
    [[-10, -100], [-30, -40], [-20, 10]],
    [[-20, 10], [-60, 80], [-70, 140]],
    [[60, -140], [110, -110], [150, -80]],
    [[150, -80], [130, 60], [160, 250]],
    [[-70, 140], [30, 170], [130, 60]],
  ],
  [ZoneId.Mexico]: [
    [[0, -190], [89, -213], [176, -232]],
    [[260, -166], [260, -70], [180, -10]],
    [[0, -190], [-30, -120], [-60, -50]],
    [[-60, -50], [30, -80], [120, -110]],
    [[180, -10], [100, 60], [40, 260]],
    [[-60, -50], [-120, 0], [-150, 60]],
    [[-150, 60], [-150, 110], [-150, 270]],
    [[40, 260], [-60, 240], [-150, 240]],
  ],
  [ZoneId.Himalaya]: [
    [[0, -190], [20, -150], [34, -136]],
    [[34, -136], [-20, -110], [-60, -80]],
    [[-60, -26], [-120, 40], [-180, 96], [-206, 108]],
    [[-120, 40], [-60, 140], [-44, 194]],
    [[34, -136], [90, -80], [120, -46]],
    [[120, 8], [150, 40], [158, 52]],
    [[90, -80], [180, -130], [198, -146]],
    [[-20, -110], [-150, -180], [-226, -226]],
    [[20, -150], [100, -222]],
    [[-120, 40], [-250, 30], [-310, 22]],
    [[158, 52], [240, 60], [282, 60]],
  ],
};

export const ROAD_HALF_WIDTH = 2.2;

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax, vz = bz - az;
  const t = Math.min(1, Math.max(0, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
  return hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** Distance from (x, z) to the nearest road centre line in the active zone. */
export function roadDistance(x: number, z: number): number {
  let d = 1e9;
  for (const road of ROADS[zone]) {
    for (let i = 1; i < road.length; i++) d = Math.min(d, segDist(x, z, road[i - 1][0], road[i - 1][1], road[i][0], road[i][1]));
  }
  return d;
}

/** Grass density 0..1 — clearings, bare rim, zone exclusions. Mirrors `grassMask` in GLSL. */
export function grassDensity(x: number, z: number): number {
  const n = Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2.0) * Math.cos(z * 0.039 - x * 0.012);
  let m = smoothstep(-0.75, -0.45, n);
  const r = Math.sqrt(x * x + z * z);
  m *= 1 - smoothstep(RIM_END - 40, RIM_END + 40, r);
  m *= smoothstep(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 1.2, roadDistance(x, z));
  const cty = CITIES[zone];
  m *= smoothstep(cty.r - 4, cty.r + 8, hypot(x - cty.x, z - cty.z));
  // Packed earth in the middle of each village.
  for (const v of VILLAGES[zone]) m *= smoothstep(v.r * 0.55, v.r * 0.55 + 6, hypot(x - v.x, z - v.z));
  if (zone === ZoneId.Meadows) {
    // Bare stone floor in the catacombs.
    m *= 1.0 - catacombMask(x, z);
    m *= smoothstep(6, 8.5, hypot(x - MEADOWS.home[0], z - MEADOWS.home[1]));
  }
  if (zone === ZoneId.Lanka) {
    // Tea terraces are planted with bushes, not grass.
    m *= 1.0 - smoothstep(80, 110, x) * 0.85;
    // No grass on the flooded valley floor.
    const vd = Math.abs(z - (LANKA.valleyZ + LANKA.valleyAmp * Math.sin(x * LANKA.valleyFreq)));
    m *= mix(smoothstep(9, 14, vd), 1, smoothstep(40, 90, x));
  } else if (zone === ZoneId.Highlands) {
    // Bare stone inside the circle; no grass on the loch bed.
    m *= smoothstep(16, 20, hypot(x - HIGHLANDS.stones[0], z - HIGHLANDS.stones[1]));
    const ld = Math.abs(z - (HIGHLANDS.lochZ + HIGHLANDS.lochAmp * Math.sin(x * HIGHLANDS.lochFreq)));
    m *= mix(smoothstep(24, 32, ld), 1, smoothstep(170, 260, x));
  } else if (zone === ZoneId.Yamato) {
    // Water in the lake, raked gravel in the temple precincts.
    m *= smoothstep(0.9, 1.05, hypot((x - YAMATO.lake[0]) / YAMATO.lakeA, (z - YAMATO.lake[1]) / YAMATO.lakeB));
    m *= smoothstep(18, 24, hypot(x - YAMATO.pagoda[0], z - YAMATO.pagoda[1]));
    m *= smoothstep(30, 36, hypot(x - YAMATO.todaiji[0], z - YAMATO.todaiji[1]));
  } else if (zone === ZoneId.Joseon) {
    // The river bed and the palace's paved courtyards.
    const rd = Math.abs(x - (JOSEON.riverX + JOSEON.riverAmp * Math.sin(z * JOSEON.riverFreq)));
    m *= smoothstep(14, 20, rd);
    m *= Math.max(smoothstep(44, 48, Math.abs(x - JOSEON.palace[0])), smoothstep(56, 60, Math.abs(z - JOSEON.palace[1])));
  } else if (zone === ZoneId.Anuradhapura) {
    // Water in the tank; sand and stone round the stupa, the Bo tree, the vatadage and the ponds.
    const A = ANURADHA;
    m *= smoothstep(0.95, 1.08, hypot((x - A.tank[0]) / A.tankA, (z - A.tank[1]) / A.tankB));
    m *= Math.max(smoothstep(38, 42, Math.abs(x - A.ruwanweli[0])), smoothstep(38, 42, Math.abs(z - A.ruwanweli[1])));
    m *= smoothstep(22, 28, hypot(x - A.ponds[0], z - A.ponds[1]));
    m *= smoothstep(14, 18, hypot(x - A.bodhi[0], z - A.bodhi[1]));
    m *= smoothstep(14, 18, hypot(x - A.thuparama[0], z - A.thuparama[1]));
    m *= Math.max(smoothstep(19, 21, Math.abs(x - A.dambulla[0])), smoothstep(8, 10, Math.abs(z - A.dambulla[1] - 6)));
  } else if (zone === ZoneId.Margin) {
    // The margin: grass only near the inked middle, fading out to bare paper.
    m *= 1.0 - smoothstep(120, 360, Math.sqrt(x * x + z * z)) * 0.85;
    m *= smoothstep(26, 32, hypot(x - MARGIN.desk[0], z - MARGIN.desk[1]));
    m *= smoothstep(38, 44, hypot(x - MARGIN.field[0], z - MARGIN.field[1]));
  } else if (zone === ZoneId.Bagan) {
    // Dry scrub on the plain: none in the river, swept sand round the great temples.
    const G = BAGAN;
    m *= 0.65 * smoothstep(24, 34, Math.abs(x - (G.riverX + G.riverAmp * Math.sin(z * G.riverFreq))));
    m *= smoothstep(24, 30, hypot(x - G.ananda[0], z - G.ananda[1]));
    m *= smoothstep(20, 26, hypot(x - G.shwezigon[0], z - G.shwezigon[1]));
    m *= smoothstep(28, 34, hypot(x - G.dhamma[0], z - G.dhamma[1]));
    m *= smoothstep(18, 24, hypot(x - G.thatbyinnyu[0], z - G.thatbyinnyu[1]));
    m *= smoothstep(30, 36, hypot(x - G.field[0], z - G.field[1]));
  } else if (zone === ZoneId.Lankapura) {
    // Lush hill country: none in the river or the pool; paving, stone and red earth at the landmarks.
    const L = LANKAPURA;
    const rd = Math.abs(x - (L.riverX + L.riverAmp * Math.sin(z * L.riverFreq)));
    m *= mix(1, smoothstep(12, 20, rd), 1.0 - smoothstep(L.pool[1] - 10, L.pool[1] + 10, z));
    m *= smoothstep(L.poolR + 2, L.poolR + 6, hypot(x - L.pool[0], z - L.pool[1]));
    m *= smoothstep(28, 32, hypot(x - L.palace[0], z - L.palace[1]));
    m *= smoothstep(16, 22, hypot(x - L.weragantota[0], z - L.weragantota[1]));
    m *= smoothstep(14, 18, hypot(x - L.kanniya[0], z - L.kanniya[1]));
    m *= smoothstep(38, 46, hypot(x - L.ussangoda[0], z - L.ussangoda[1]));
    m *= smoothstep(18, 22, hypot(x - L.cave[0], z - L.cave[1]));
    m *= smoothstep(30, 36, hypot(x - L.field[0], z - L.field[1]));
  } else if (zone === ZoneId.China) {
    // Paddy and farmland: none in the river, in the pit or on the court; thinner on the terraces and the bare granite crown.
    const C = CHINA;
    m *= smoothstep(16, 24, Math.abs(x - chinaRiverX(z)));
    m *= 1.0 - (1.0 - smoothstep(C.pitW, C.pitW + 4, Math.abs(x - C.pits[0]))) * (1.0 - smoothstep(C.pitD, C.pitD + 4, Math.abs(z - C.pits[1])));
    m *= 1.0 - (1.0 - smoothstep(C.terraceR * 0.7, C.terraceR, hypot(x - C.terraces[0], z - C.terraces[1]))) * 0.5;
    m *= smoothstep(30, 60, hypot(x - C.huangshan[0], z - C.huangshan[1]));
    m *= smoothstep(30, 36, hypot(x - C.field[0], z - C.field[1]));
  } else if (zone === ZoneId.Anatolia) {
    // Steppe grass: none in the lake, on the white travertine, on Nemrut's bare summit or on the arena; thin in the tuff valley.
    const A = ANATOLIA;
    m *= smoothstep(A.lakeR * 0.9, A.lakeR * 1.1, hypot(x - A.lake[0], z - A.lake[1]));
    m *= smoothstep(A.pamukkaleR * 0.8, A.pamukkaleR + 6, hypot(x - A.pamukkale[0], z - A.pamukkale[1]));
    m *= smoothstep(30, 60, hypot(x - A.nemrut[0], z - A.nemrut[1]));
    m *= 1.0 - (1.0 - smoothstep(A.valleyR * 0.5, A.valleyR, hypot(x - A.valley[0], z - A.valley[1]))) * 0.6;
    m *= smoothstep(30, 36, hypot(x - A.field[0], z - A.field[1]));
  } else if (zone === ZoneId.Poland) {
    // Meadow grass: none in the lake, high on the Tatras' bare rock, on Wawel's limestone or on the arena.
    const P = POLAND;
    m *= smoothstep(P.lakeR * 0.9, P.lakeR * 1.1, hypot(x - P.lake[0], z - P.lake[1]));
    m *= 1.0 - smoothstep(P.ridge0 + 70, P.ridge1, z);
    m *= smoothstep(14, 26, hypot(x - P.wawel[0], z - P.wawel[1]));
    m *= smoothstep(30, 36, hypot(x - P.field[0], z - P.field[1]));
  } else if (zone === ZoneId.France) {
    // Meadow grass: none in the bay or on the Mount, thin on the lavender rows, none on the arena.
    const F = FRANCE;
    m *= smoothstep(F.bayR * 0.9, F.bayR * 1.05, hypot(x - F.bay[0], z - F.bay[1]));
    m *= 1.0 - (1.0 - smoothstep(F.lavenderR * 0.8, F.lavenderR, hypot(x - F.lavender[0], z - F.lavender[1]))) * 0.7;
    m *= smoothstep(30, 36, hypot(x - F.field[0], z - F.field[1]));
  } else if (zone === ZoneId.Nile) {
    // Grass only on the floodplain: none on the river, the desert, the cliffs or the pyramids.
    const N = NILE;
    m *= 1.0 - nileWater(x, z);
    m *= 1.0 - smoothstep(N.desert0 - 20, N.desert0 + 10, Math.abs(x - nileRiverX(z)));
    m = Math.min(1, Math.max(0, m));
  } else if (zone === ZoneId.Ayutthaya) {
    // Rice-plain grass: none on the water, the sea, the karsts' bare rock, Wat Phra Si Sanphet's platform or the cove's sand.
    const A = AYUTTHAYA;
    m *= 1.0 - ayutthayaWater(x, z);
    m *= 1.0 - smoothstep(ayutthayaShore(z) - 16, ayutthayaShore(z) - 4, x);
    m *= smoothstep(26, 32, hypot(x - A.sanphet[0], z - A.sanphet[1]));
    m *= smoothstep(A.spitHalf, A.spitHalf + 3, segDist(x, z, A.spit[0][0], A.spit[0][1], A.spit[1][0], A.spit[1][1]));
    m = Math.min(1, Math.max(0, m));
  } else if (zone === ZoneId.Mexico) {
    // Valley grass: none on the lake, the avenue, the pyramids' stone or the ball court.
    const M = MEXICO;
    const C = CITIES[ZoneId.Mexico];
    m *= 1.0 - smoothstep(C.r + M.lakeIn, C.r + M.lakeIn + 8, hypot(x - C.x, z - C.z)) * (1.0 - smoothstep(C.r + M.lakeOut - 6, C.r + M.lakeOut, hypot(x - C.x, z - C.z)));
    m *= smoothstep(12, 18, Math.abs(x - M.avenueX)) + smoothstep(M.avenueZ1, M.avenueZ1 + 10, z) + 1.0 - smoothstep(M.avenueZ0 - 10, M.avenueZ0, z);
    m *= smoothstep(M.sunHalf, M.sunHalf + 4, Math.max(Math.abs(x - M.sun[0]), Math.abs(z - M.sun[1])));
    m *= smoothstep(M.moonHalf, M.moonHalf + 4, Math.max(Math.abs(x - M.moon[0]), Math.abs(z - M.moon[1])));
    m *= smoothstep(30, 36, hypot(x - M.field[0], z - M.field[1]));
    m = Math.min(1, Math.max(0, m));
  } else if (zone === ZoneId.Rhine) {
    // Meadow grass: none in the river, on the Lorelei's bare slate top or on the arena; thin under the dark firs; the vines are planted rows.
    const R = RHINE;
    m *= smoothstep(R.riverW * 0.9, R.riverW * 1.2, Math.abs(x - rhineRiverX(z)));
    m *= smoothstep(R.loreleiR * 0.5, R.loreleiR + 4, hypot(x - R.lorelei[0], z - R.lorelei[1]));
    m *= 1.0 - (1.0 - smoothstep(60, R.forestR, hypot(x - R.forest[0], z - R.forest[1]))) * 0.5;
    m *= 1.0 - (1.0 - smoothstep(R.vinesR * 0.7, R.vinesR, hypot(x - R.vines[0], z - R.vines[1]))) * 0.6;
    m *= smoothstep(30, 36, hypot(x - R.field[0], z - R.field[1]));
  } else if (zone === ZoneId.Amazon) {
    // Rank grass on the banks and in clearings: none in the river or the lagoon, on the tepui's bare top, or on the beach.
    const A = AMAZON;
    m *= smoothstep(A.riverW * 0.9, A.riverW * 1.2, Math.abs(z - amazonRiverZ(x)));
    m *= smoothstep(A.lagoonR * 0.9, A.lagoonR * 1.1, hypot(x - A.lagoon[0], z - A.lagoon[1]));
    m *= smoothstep(A.tepuiR * 0.6, A.tepuiR + 6, hypot(x - A.tepui[0], z - A.tepui[1])) + (1.0 - smoothstep(A.tepuiR * 0.5, A.tepuiR * 0.6, hypot(x - A.tepui[0], z - A.tepui[1]))) * 0.4;
    m *= smoothstep(30, 36, hypot(x - A.field[0], z - A.field[1]));
  } else if (zone === ZoneId.Rus) {
    // Meadow grass in the clearings: none in the lake, thin in the wood, none on the crag, the court or the hut's yard.
    const R = RUS;
    m *= smoothstep(R.lakeR * 0.85, R.lakeR * 1.0, hypot(x - R.lake[0], z - R.lake[1])) + (1.0 - smoothstep(R.kizhiR * 0.6, R.kizhiR, hypot(x - R.kizhi[0], z - R.kizhi[1])));
    m *= smoothstep(14, 40, hypot(x - R.tower[0], z - R.tower[1]));
    m *= smoothstep(R.hutR - 6, R.hutR, hypot(x - R.hut[0], z - R.hut[1]));
    m *= smoothstep(30, 36, hypot(x - R.field[0], z - R.field[1]));
  } else if (zone === ZoneId.Yala) {
    // Sparse dry grass on the plain; bare sand on the beach, none under the sea, at the waterholes or on the salt pans.
    const Y = YALA;
    m *= 0.75 * smoothstep(-26, -16, yalaCoastX(z) - x);
    for (const [wx, wz, wr] of Y.waterholes) m *= smoothstep(wr * 0.9, wr * 1.5, hypot(x - wx, z - wz));
    m *= smoothstep(30, 38, hypot(x - Y.field[0], z - Y.field[1]));
    m *= smoothstep(9, 13, hypot(x - Y.sithulpawwa[0], z - Y.sithulpawwa[1]));
    m *= smoothstep(10, 14, hypot(x - Y.swami[0], z - Y.swami[1]));
  } else if (zone === ZoneId.Kandy) {
    // Tea bushes, not grass, on the terraces; none in the lake; paved courts at the temple and on the summit.
    const K = KANDY;
    m *= 1.0 - smoothstep(170, 230, x) * (1.0 - smoothstep(-160, -120, z)) * 0.85;
    m *= smoothstep(1.0, 1.15, hypot((x - K.lake[0]) / K.lakeA, (z - K.lake[1]) / K.lakeB));
    m *= Math.max(smoothstep(30, 34, Math.abs(x - K.temple[0])), smoothstep(24, 28, Math.abs(z - K.temple[1])));
    m *= smoothstep(12, 16, hypot(x - K.palace[0], z - K.palace[1]));
    m *= smoothstep(10, 13, hypot(x - K.peak[0], z - K.peak[1]));
    m *= smoothstep(30, 36, hypot(x - K.field[0], z - K.field[1]));
  } else if (zone === ZoneId.Himalaya) {
    // Thin alpine turf: none in the gorge or the lake, none on the snowfields to the north.
    const H = HIMAL;
    const rd = Math.abs(z - (H.riverZ + H.riverAmp * Math.sin(x * H.riverFreq)));
    m *= 0.55 * smoothstep(14, 22, rd) * (1.0 - smoothstep(230, 300, z));
    m *= smoothstep(1.0, 1.15, hypot((x - H.lake[0]) / H.lakeA, (z - H.lake[1]) / H.lakeB));
    m *= smoothstep(18, 21, hypot(x - H.crystal[0], z - H.crystal[1]));
  } else if (zone === ZoneId.Angkor) {
    // The lake and the moat; paved courts on the temple island and round Bayon.
    const A = ANGKOR;
    m *= smoothstep(0.95, 1.08, hypot((x - A.lake[0]) / A.lakeA, (z - A.lake[1]) / A.lakeB));
    m *= 1.0 - angkorMoat(x, z);
    m *= Math.max(smoothstep(30, 34, Math.abs(x - A.wat[0])), smoothstep(26, 30, Math.abs(z - A.wat[1])));
    m *= smoothstep(18, 24, hypot(x - A.bayon[0], z - A.bayon[1]));
  } else if (zone === ZoneId.SilkRoad) {
    // Sand almost everywhere: grass only round the oasis and in the northern foothills; none in the water.
    const e = hypot((x - SILK.oasis[0]) / SILK.oasisA, (z - SILK.oasis[1]) / SILK.oasisB);
    m *= smoothstep(0.85, 1.0, e) * Math.max(1.0 - smoothstep(1.3, 2.8, e), Math.max(0.12, smoothstep(230, 330, z)));
  } else if (zone === ZoneId.Wonders) {
    const dc = hypot((x - WONDERS.colosseum[0]) / 1.2, z - WONDERS.colosseum[1]);
    m *= smoothstep(30, 34, dc);
    const dp = Math.max(Math.abs(x - WONDERS.pyramid[0]), Math.abs(z - WONDERS.pyramid[1]));
    m *= smoothstep(WONDERS.pyramidHalf, WONDERS.pyramidHalf + 3, dp);
  }
  return m;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

function villageGlsl(z: ZoneId): string {
  return VILLAGES[z].map((v) => `h = tFlatten(h, p, vec2(${f(v.x)}, ${f(v.z)}), ${f(v.r)}, ${f(v.r + VILLAGE_BLEND)}, ${f(VILLAGE_H[v.key])});`).join('\n  ');
}

function villageMaskGlsl(z: ZoneId): string {
  return VILLAGES[z].map((v) => `m *= smoothstep(${f(v.r * 0.55)}, ${f(v.r * 0.55 + 6)}, length(p - vec2(${f(v.x)}, ${f(v.z)})));`).join('\n    ');
}

function roadGlsl(z: ZoneId): string {
  const lines: string[] = [];
  for (const road of ROADS[z]) {
    for (let i = 1; i < road.length; i++) {
      lines.push(`d = min(d, tSeg(p, vec2(${f(road[i - 1][0])}, ${f(road[i - 1][1])}), vec2(${f(road[i][0])}, ${f(road[i][1])})));`);
    }
  }
  return lines.join('\n    ');
}

export const TERRAIN_GLSL = /* glsl */ `
uniform float uZone;
float tFlatten(float h, vec2 p, vec2 c, float r0, float r1, float target) {
  return mix(target, h, smoothstep(r0, r1, length(p - c)));
}
float tRim(vec2 p) {
  return smoothstep(${f(RIM_START)}, ${f(RIM_END)}, length(p)) * ${f(RIM_HEIGHT)};
}
float tCity(float h, vec2 p, vec2 c, float r, float target) {
  return tFlatten(h, p, c, r, r + ${f(CITY_BLEND)}, target);
}
float tCatacomb(vec2 p) {
  return (1.0 - smoothstep(${f(MEADOWS.catacombHalf[0] - 2)}, ${f(MEADOWS.catacombHalf[0])}, abs(p.x - ${f(MEADOWS.catacomb[0])}))) * (1.0 - smoothstep(${f(MEADOWS.catacombHalf[1] - 2)}, ${f(MEADOWS.catacombHalf[1])}, abs(p.y - ${f(MEADOWS.catacomb[1])})));
}
float tMeadows(vec2 p) {
  float h1 = sin(p.x * 0.011) * cos(p.y * 0.013) * 7.0;
  float h2 = sin(p.x * 0.027 + 1.3) * sin(p.y * 0.023 + 0.7) * 3.2;
  float h3 = sin((p.x + p.y) * 0.061) * 0.9 + cos((p.x - p.y) * 0.047) * 0.8;
  float h = tFlatten(h1 + h2 + h3, p, vec2(${f(MEADOWS.catacomb[0])}, ${f(MEADOWS.catacomb[1])}), 30.0, 44.0, 2.0);
  h = mix(h, ${f(MEADOWS.catacombFloor)}, tCatacomb(p));
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Meadows].x)}, ${f(CITIES[ZoneId.Meadows].z)}), ${f(CITIES[ZoneId.Meadows].r)}, ${f(CITY_H[ZoneId.Meadows])}) + tRim(p);
}
float tLanka(vec2 p) {
  float h = sin(p.x * 0.009) * cos(p.y * 0.011) * 10.0
    + sin(p.x * 0.021 + 0.4) * sin(p.y * 0.019 + 1.1) * 4.5
    + sin((p.x + p.y) * 0.05) * 0.8 + cos((p.x - p.y) * 0.043) * 0.7;
  h += smoothstep(40.0, 160.0, p.x) * (9.0 + 6.0 * sin(p.y * 0.02));
  float stp = 2.2;
  float terr = floor(h / stp) * stp + smoothstep(0.72, 1.0, fract(h / stp)) * stp;
  h = mix(h, terr, smoothstep(70.0, 110.0, p.x));
  float vd = abs(p.y - (${f(LANKA.valleyZ)} + ${f(LANKA.valleyAmp)} * sin(p.x * ${f(LANKA.valleyFreq)})));
  h -= exp(-(vd / 22.0) * (vd / 22.0)) * 16.0 * (1.0 - smoothstep(40.0, 90.0, p.x));
  h = tFlatten(h, p, vec2(${f(LANKA.sigiriya[0])}, ${f(LANKA.sigiriya[1])}), 75.0, 125.0, 3.0);
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Lanka].x)}, ${f(CITIES[ZoneId.Lanka].z)}), ${f(CITIES[ZoneId.Lanka].r)}, ${f(CITY_H[ZoneId.Lanka])}) + tRim(p);
}
float tWonders(vec2 p) {
  float h = sin(p.x * 0.008 + 1.0) * cos(p.y * 0.01) * 6.0
    + sin(p.x * 0.02) * sin(p.y * 0.025) * 3.0
    + sin((p.x - p.y) * 0.055) * 0.6;
  h = tFlatten(h, p, vec2(${f(WONDERS.colosseum[0])}, ${f(WONDERS.colosseum[1])}), 58.0, 88.0, 1.5);
  h = tFlatten(h, p, vec2(${f(WONDERS.taj[0])}, ${f(WONDERS.taj[1])}), 70.0, 100.0, 1.0);
  h = tFlatten(h, p, vec2(${f(WONDERS.pyramid[0])}, ${f(WONDERS.pyramid[1])}), 30.0, 52.0, 1.0);
  float dx = abs(p.x - ${f(WONDERS.pyramid[0])});
  float dz = abs(p.y - ${f(WONDERS.pyramid[1])});
  float d = max(dx, dz);
  float run = ${f(WONDERS.pyramidHalf - WONDERS.pyramidTopHalf)};
  float t = clamp((${f(WONDERS.pyramidHalf)} - d) / run, 0.0, 1.0);
  float stepped = floor(t * ${f(WONDERS.pyramidSteps)}) / ${f(WONDERS.pyramidSteps)};
  float stair = 1.0 - smoothstep(3.0, 4.0, min(dx, dz));
  float py = 1.0 + mix(stepped, t, stair) * ${f(WONDERS.pyramidHeight)};
  h = max(h, d < ${f(WONDERS.pyramidHalf)} ? py : -1000.0);
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Wonders].x)}, ${f(CITIES[ZoneId.Wonders].z)}), ${f(CITIES[ZoneId.Wonders].r)}, ${f(CITY_H[ZoneId.Wonders])}) + tRim(p);
}
float tHighlands(vec2 p) {
  float h = sin(p.x * 0.007 + 0.5) * cos(p.y * 0.009) * 13.0
    + sin(p.x * 0.018 + 1.7) * sin(p.y * 0.016 + 0.3) * 5.5
    + sin((p.x + p.y) * 0.045) * 1.0 + cos((p.x - p.y) * 0.052) * 0.7;
  h += smoothstep(150.0, 400.0, p.y) * (14.0 + 8.0 * sin(p.x * 0.013));
  float ld = abs(p.y - (${f(HIGHLANDS.lochZ)} + ${f(HIGHLANDS.lochAmp)} * sin(p.x * ${f(HIGHLANDS.lochFreq)})));
  h -= exp(-(ld / ${f(HIGHLANDS.lochWidth)}) * (ld / ${f(HIGHLANDS.lochWidth)})) * 24.0 * (1.0 - smoothstep(170.0, 260.0, p.x));
  h = tFlatten(h, p, vec2(${f(HIGHLANDS.castle[0])}, ${f(HIGHLANDS.castle[1])}), 14.0, 24.0, -5.0);
  h = tFlatten(h, p, vec2(${f(HIGHLANDS.stones[0])}, ${f(HIGHLANDS.stones[1])}), 22.0, 42.0, 6.0);
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Highlands].x)}, ${f(CITIES[ZoneId.Highlands].z)}), ${f(CITIES[ZoneId.Highlands].r)}, ${f(CITY_H[ZoneId.Highlands])}) + tRim(p) * 1.6;
}
float tKofun(float h, vec2 p) {
  vec2 k = vec2(${f(YAMATO.kofun[0])}, ${f(YAMATO.kofun[1])});
  float dc = length(p - k);
  float round = 1.0 - smoothstep(14.0, 22.0, dc);
  float v = k.y - p.y;
  float w = 10.0 + max(v, 0.0) * 0.35;
  float front = (1.0 - smoothstep(w - 6.0, w, abs(p.x - k.x))) * (1.0 - smoothstep(26.0, 34.0, v)) * smoothstep(-2.0, 0.0, v);
  float m = max(round, front);
  float tiers = floor(m * 3.0) / 3.0;
  float ek = length(vec2((p.x - k.x) / 31.0, (p.y - (k.y - 13.0)) / 47.0));
  float moat = smoothstep(0.86, 0.95, ek) - smoothstep(1.02, 1.1, ek);
  return h - moat * 9.0 + mix(m, tiers, 0.6) * 8.0;
}
float tYamato(vec2 p) {
  float h = sin(p.x * 0.009 + 0.3) * cos(p.y * 0.012) * 7.0
    + sin(p.x * 0.022 + 1.1) * sin(p.y * 0.018 + 0.4) * 3.0
    + sin((p.x + p.y) * 0.05) * 0.7 + cos((p.x - p.y) * 0.041) * 0.6 + 3.0;
  h += smoothstep(200.0, 420.0, p.y) * (10.0 + 6.0 * sin(p.x * 0.015));
  float tw = smoothstep(150.0, 220.0, -p.x) * smoothstep(80.0, 140.0, -p.y);
  h += smoothstep(150.0, 360.0, -p.x) * smoothstep(80.0, 320.0, -p.y) * 16.0;
  float stp = 1.8;
  float terr = floor(h / stp) * stp + smoothstep(0.8, 1.0, fract(h / stp)) * stp;
  h = mix(h, terr, tw);
  float e = length(vec2((p.x - ${f(YAMATO.lake[0])}) / ${f(YAMATO.lakeA)}, (p.y - ${f(YAMATO.lake[1])}) / ${f(YAMATO.lakeB)}));
  h -= (1.0 - smoothstep(0.55, 1.15, e)) * 12.0;
  h = tFlatten(h, p, vec2(${f(YAMATO.pavilion[0])}, ${f(YAMATO.pavilion[1])}), 7.0, 13.0, -1.0);
  h = tKofun(h, p);
  float dcs = length(p - vec2(${f(YAMATO.castle[0])}, ${f(YAMATO.castle[1])}));
  h = tFlatten(h + (1.0 - smoothstep(22.0, 70.0, dcs)) * 12.0, p, vec2(${f(YAMATO.castle[0])}, ${f(YAMATO.castle[1])}), 20.0, 30.0, ${f(YAMATO.castleTop)});
  float di = length(p - vec2(${f(YAMATO.inari[0])}, ${f(YAMATO.inari[1])}));
  h += (1.0 - smoothstep(8.0, 75.0, di)) * 18.0;
  h = tFlatten(h, p, vec2(${f(YAMATO.pagoda[0])}, ${f(YAMATO.pagoda[1])}), 24.0, 40.0, 3.0);
  h = tFlatten(h, p, vec2(${f(YAMATO.todaiji[0])}, ${f(YAMATO.todaiji[1])}), 40.0, 62.0, 3.0);
  h = tFlatten(h, p, vec2(${f(YAMATO.field[0])}, ${f(YAMATO.field[1])}), 34.0, 56.0, 4.0);
  ${villageGlsl(ZoneId.Yamato)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Yamato].x)}, ${f(CITIES[ZoneId.Yamato].z)}), ${f(CITIES[ZoneId.Yamato].r)}, ${f(CITY_H[ZoneId.Yamato])}) + tRim(p) * 1.3;
}
float tJoseon(vec2 p) {
  float h = sin(p.x * 0.008 + 0.9) * cos(p.y * 0.01 + 0.2) * 8.0
    + sin(p.x * 0.019) * sin(p.y * 0.021 + 0.8) * 3.5
    + sin((p.x - p.y) * 0.048) * 0.8 + 3.0;
  h += smoothstep(180.0, 420.0, p.x) * (16.0 + 9.0 * sin(p.y * 0.014));
  float rd = abs(p.x - (${f(JOSEON.riverX)} + ${f(JOSEON.riverAmp)} * sin(p.y * ${f(JOSEON.riverFreq)})));
  h -= exp(-(rd / 26.0) * (rd / 26.0)) * 13.0;
  h = tFlatten(h, p, vec2(${f(JOSEON.palace[0])}, ${f(JOSEON.palace[1])}), 62.0, 92.0, 4.0);
  float dt = length(p - vec2(${f(JOSEON.temple[0])}, ${f(JOSEON.temple[1])}));
  h = tFlatten(h + (1.0 - smoothstep(20.0, 85.0, dt)) * 10.0, p, vec2(${f(JOSEON.temple[0])}, ${f(JOSEON.temple[1])}), 30.0, 44.0, ${f(JOSEON.templeTop)});
  h = tFlatten(h, p, vec2(${f(JOSEON.fortress[0])}, ${f(JOSEON.fortress[1])}), 56.0, 80.0, 6.0);
  h = tFlatten(h, p, vec2(${f(JOSEON.observatory[0])}, ${f(JOSEON.observatory[1])}), 12.0, 24.0, 3.0);
  h = tFlatten(h, p, vec2(${f(JOSEON.dolmens[0])}, ${f(JOSEON.dolmens[1])}), 30.0, 52.0, 3.0);
  ${villageGlsl(ZoneId.Joseon)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Joseon].x)}, ${f(CITIES[ZoneId.Joseon].z)}), ${f(CITIES[ZoneId.Joseon].r)}, ${f(CITY_H[ZoneId.Joseon])}) + tRim(p) * 1.5;
}
float tPokuna(float h, vec2 p, vec2 c, float hx, float hz, float depth) {
  float d = max(abs(p.x - c.x) / hx, abs(p.y - c.y) / hz);
  float t = clamp((1.0 - d) / 0.3, 0.0, 1.0);
  return h - (depth * floor(t * 4.0)) / 4.0;
}
float tAnuradha(vec2 p) {
  float h = sin(p.x * 0.007 + 0.4) * cos(p.y * 0.009) * 5.0
    + sin(p.x * 0.018 + 0.9) * sin(p.y * 0.02 + 0.3) * 2.2
    + sin((p.x + p.y) * 0.045) * 0.6 + 2.0;
  h += smoothstep(220.0, 430.0, p.x) * smoothstep(-100.0, 200.0, p.y) * 12.0;
  float e = length(vec2((p.x - ${f(ANURADHA.tank[0])}) / ${f(ANURADHA.tankA)}, (p.y - ${f(ANURADHA.tank[1])}) / ${f(ANURADHA.tankB)}));
  h -= (1.0 - smoothstep(0.6, 1.15, e)) * 11.0;
  h += (smoothstep(1.08, 1.18, e) - smoothstep(1.22, 1.34, e)) * smoothstep(-20.0, 40.0, p.x - ${f(ANURADHA.tank[0])}) * 3.5;
  h = tFlatten(h, p, vec2(${f(ANURADHA.ruwanweli[0])}, ${f(ANURADHA.ruwanweli[1])}), 46.0, 70.0, 3.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.jetavana[0])}, ${f(ANURADHA.jetavana[1])}), 32.0, 52.0, 3.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.thuparama[0])}, ${f(ANURADHA.thuparama[1])}), 18.0, 32.0, 4.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.bodhi[0])}, ${f(ANURADHA.bodhi[1])}), 16.0, 28.0, 3.5);
  h = tFlatten(h, p, vec2(${f(ANURADHA.ponds[0])}, ${f(ANURADHA.ponds[1])}), 30.0, 46.0, 3.0);
  h = tPokuna(h, p, vec2(${f(ANURADHA.ponds[0])}, ${f(ANURADHA.ponds[1] + 20)}), 6.0, 10.0, 4.0);
  h = tPokuna(h, p, vec2(${f(ANURADHA.ponds[0])}, ${f(ANURADHA.ponds[1] - 9)}), 6.0, 15.0, 4.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.isurumuniya[0])}, ${f(ANURADHA.isurumuniya[1])}), 20.0, 34.0, 2.0);
  float ip = length(vec2((p.x - ${f(ANURADHA.isurumuniya[0])}) / 10.0, (p.y - ${f(ANURADHA.isurumuniya[1] - 10)}) / 6.0));
  h -= (1.0 - smoothstep(0.6, 1.0, ip)) * 3.0;
  h = tFlatten(h, p, vec2(${f(ANURADHA.samadhi[0])}, ${f(ANURADHA.samadhi[1])}), 10.0, 20.0, 2.5);
  h = tFlatten(h, p, vec2(${f(ANURADHA.brazen[0])}, ${f(ANURADHA.brazen[1])}), 26.0, 42.0, 3.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.field[0])}, ${f(ANURADHA.field[1])}), 34.0, 56.0, 3.0);
  h = tFlatten(h, p, vec2(${f(ANURADHA.dambulla[0])}, ${f(ANURADHA.dambulla[1])}), 30.0, 44.0, 3.0);
  ${villageGlsl(ZoneId.Anuradhapura)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Anuradhapura].x)}, ${f(CITIES[ZoneId.Anuradhapura].z)}), ${f(CITIES[ZoneId.Anuradhapura].r)}, ${f(CITY_H[ZoneId.Anuradhapura])}) + tRim(p) * 1.2;
}
float tBagan(vec2 p) {
  float h = sin(p.x * 0.006 + 0.4) * cos(p.y * 0.007 + 0.9) * 3.0
    + sin(p.x * 0.021 + 1.3) * sin(p.y * 0.018 + 0.2) * 1.0 + 3.0;
  float rd = abs(p.x - (${f(BAGAN.riverX)} + ${f(BAGAN.riverAmp)} * sin(p.y * ${f(BAGAN.riverFreq)})));
  h = mix(h, ${f(BAGAN.riverBed)}, exp(-(rd / 26.0) * (rd / 26.0)));
  h = tFlatten(h, p, vec2(${f(BAGAN.bupaya[0])}, ${f(BAGAN.bupaya[1])}), 10.0, 18.0, 6.0);
  float dp = length(p - vec2(${f(BAGAN.popa[0])}, ${f(BAGAN.popa[1])}));
  h += (1.0 - smoothstep(30.0, 110.0, dp)) * 16.0 + (1.0 - smoothstep(16.0, 30.0, dp)) * 38.0;
  h = tFlatten(h, p, vec2(${f(BAGAN.popa[0])}, ${f(BAGAN.popa[1])}), 11.0, 15.0, ${f(BAGAN.popaTop)});
  h = tFlatten(h, p, vec2(${f(BAGAN.ananda[0])}, ${f(BAGAN.ananda[1])}), 30.0, 46.0, 4.0);
  h = tFlatten(h, p, vec2(${f(BAGAN.shwezigon[0])}, ${f(BAGAN.shwezigon[1])}), 26.0, 40.0, 4.5);
  h = tFlatten(h, p, vec2(${f(BAGAN.dhamma[0])}, ${f(BAGAN.dhamma[1])}), 34.0, 50.0, 3.5);
  h = tFlatten(h, p, vec2(${f(BAGAN.thatbyinnyu[0])}, ${f(BAGAN.thatbyinnyu[1])}), 24.0, 38.0, 3.5);
  h = tFlatten(h, p, vec2(${f(BAGAN.field[0])}, ${f(BAGAN.field[1])}), 34.0, 56.0, 4.0);
  ${villageGlsl(ZoneId.Bagan)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Bagan].x)}, ${f(CITIES[ZoneId.Bagan].z)}), ${f(CITIES[ZoneId.Bagan].r)}, ${f(CITY_H[ZoneId.Bagan])}) + tRim(p) * 1.2;
}
float tLankapura(vec2 p) {
  float h = sin(p.x * 0.008 + 0.6) * cos(p.y * 0.009 + 0.2) * 5.0
    + sin(p.x * 0.02 + 1.1) * sin(p.y * 0.017 + 0.5) * 2.0
    + sin((p.x + p.y) * 0.05) * 0.6 + 6.0;
  h += (1.0 - smoothstep(${f(LANKAPURA.cliffX - 20)}, ${f(LANKAPURA.cliffX)}, p.x)) * ${f(LANKAPURA.plateau)};
  float dp = length(p - vec2(${f(LANKAPURA.palace[0])}, ${f(LANKAPURA.palace[1])}));
  h += (1.0 - smoothstep(30.0, 110.0, dp)) * 18.0 + (1.0 - smoothstep(24.0, 40.0, dp)) * 16.0;
  h = tFlatten(h, p, vec2(${f(LANKAPURA.palace[0])}, ${f(LANKAPURA.palace[1])}), 26.0, 32.0, ${f(LANKAPURA.palaceTop)});
  float rd = abs(p.x - (${f(LANKAPURA.riverX)} + ${f(LANKAPURA.riverAmp)} * sin(p.y * ${f(LANKAPURA.riverFreq)})));
  h = mix(h, ${f(LANKAPURA.riverBed)}, exp(-(rd / 22.0) * (rd / 22.0)) * (1.0 - smoothstep(${f(LANKAPURA.pool[1] - 10)}, ${f(LANKAPURA.pool[1] + 10)}, p.y)));
  h = mix(h, ${f(LANKAPURA.riverBed)}, 1.0 - smoothstep(${f(LANKAPURA.poolR - 4)}, ${f(LANKAPURA.poolR + 6)}, length(p - vec2(${f(LANKAPURA.pool[0])}, ${f(LANKAPURA.pool[1])}))));
  h = tFlatten(h, p, vec2(${f(LANKAPURA.weragantota[0])}, ${f(LANKAPURA.weragantota[1])}), 30.0, 46.0, 6.0);
  h = tFlatten(h, p, vec2(${f(LANKAPURA.kanniya[0])}, ${f(LANKAPURA.kanniya[1])}), 16.0, 26.0, 5.0);
  h = tFlatten(h, p, vec2(${f(LANKAPURA.vatika[0])}, ${f(LANKAPURA.vatika[1])}), 26.0, 40.0, 6.5);
  h = tFlatten(h, p, vec2(${f(LANKAPURA.ussangoda[0])}, ${f(LANKAPURA.ussangoda[1])}), 40.0, 60.0, ${f(LANKAPURA.plateau + 6)});
  h = tFlatten(h, p, vec2(${f(LANKAPURA.cave[0])}, ${f(LANKAPURA.cave[1])}), 22.0, 30.0, ${f(LANKAPURA.caveFloor)});
  h = tFlatten(h, p, vec2(${f(LANKAPURA.field[0])}, ${f(LANKAPURA.field[1])}), 34.0, 56.0, 6.0);
  ${villageGlsl(ZoneId.Lankapura)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Lankapura].x)}, ${f(CITIES[ZoneId.Lankapura].z)}), ${f(CITIES[ZoneId.Lankapura].r)}, ${f(CITY_H[ZoneId.Lankapura])}) + tRim(p) * 1.3;
}
float tKandy(vec2 p) {
  float h = sin(p.x * 0.009 + 0.3) * cos(p.y * 0.011 + 0.8) * 5.0
    + sin(p.x * 0.023 + 0.9) * sin(p.y * 0.019 + 0.4) * 2.0 + 9.0;
  h += smoothstep(150.0, 360.0, length(p - vec2(${f(KANDY.lake[0])}, ${f(KANDY.lake[1])}))) * (18.0 + 8.0 * sin(p.x * 0.012 + p.y * 0.007));
  float stp = 2.0;
  float terr = floor(h / stp) * stp + smoothstep(0.75, 1.0, fract(h / stp)) * stp;
  h = mix(h, terr, smoothstep(170.0, 230.0, p.x) * (1.0 - smoothstep(-160.0, -120.0, p.y)));
  float dp = length(p - vec2(${f(KANDY.peak[0])}, ${f(KANDY.peak[1])}));
  h += (1.0 - smoothstep(14.0, 150.0, dp)) * 72.0 + (1.0 - smoothstep(10.0, 64.0, dp)) * 44.0;
  h = tFlatten(h, p, vec2(${f(KANDY.peak[0])}, ${f(KANDY.peak[1])}), 8.0, 13.0, ${f(KANDY.peakTop)});
  h = tFlatten(h, p, vec2(${f(KANDY.temple[0])}, ${f(KANDY.temple[1])}), 30.0, 44.0, 9.0);
  h = tFlatten(h, p, vec2(${f(KANDY.palace[0])}, ${f(KANDY.palace[1])}), 16.0, 26.0, 9.0);
  h = tFlatten(h, p, vec2(${f(KANDY.garden[0])}, ${f(KANDY.garden[1])}), 40.0, 58.0, 10.0);
  h = tFlatten(h, p, vec2(${f(KANDY.field[0])}, ${f(KANDY.field[1])}), 34.0, 56.0, 20.0);
  float e = length(vec2((p.x - ${f(KANDY.lake[0])}) / ${f(KANDY.lakeA)}, (p.y - ${f(KANDY.lake[1])}) / ${f(KANDY.lakeB)}));
  h = mix(h, ${f(KANDY.lakeBed)}, 1.0 - smoothstep(0.82, 1.08, e));
  ${villageGlsl(ZoneId.Kandy)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Kandy].x)}, ${f(CITIES[ZoneId.Kandy].z)}), ${f(CITIES[ZoneId.Kandy].r)}, ${f(CITY_H[ZoneId.Kandy])}) + tRim(p) * 1.5;
}
float tSteps(float v) {
  return floor(v) + smoothstep(0.75, 1.0, v - floor(v));
}
float tChina(vec2 p) {
  float h = sin(p.x * 0.007 + 0.3) * cos(p.y * 0.006 + 0.8) * 3.0
    + sin(p.x * 0.019 + 1.2) * sin(p.y * 0.023 + 0.4) * 1.1 + 5.0;
  ${CHINA.karsts.map(([kx, kz, kr, kh]) => `h += ${f(kh)} * (1.0 - smoothstep(${f(kr * 0.25)}, ${f(kr)}, length(p - vec2(${f(kx)}, ${f(kz)}))));`).join('\n  ')}
  float rd = abs(p.x - (${f(CHINA.riverX)} + ${f(CHINA.riverAmp)} * sin(p.y * ${f(CHINA.riverFreq)})));
  h = mix(h, ${f(CHINA.riverBed)}, exp(-(rd / 22.0) * (rd / 22.0)));
  h = mix(h, ${f(CHINA.buddhaTop)}, 1.0 - smoothstep(18.0, 26.0, length(p - vec2(${f(CHINA.buddha[0])}, ${f(CHINA.buddha[1])}))));
  h = tFlatten(h, p, vec2(${f(CHINA.pits[0])}, ${f(CHINA.pits[1])}), 44.0, 64.0, 5.0);
  float pm = (1.0 - smoothstep(${f(CHINA.pitW - 2)}, ${f(CHINA.pitW + 2)}, abs(p.x - ${f(CHINA.pits[0])}))) * (1.0 - smoothstep(${f(CHINA.pitD - 2)}, ${f(CHINA.pitD + 2)}, abs(p.y - ${f(CHINA.pits[1])})));
  h = mix(h, ${f(CHINA.pitFloor)}, pm);
  float dm = max(abs(p.x - ${f(CHINA.mound[0])}), abs(p.y - ${f(CHINA.mound[1])}));
  h += (1.0 - smoothstep(8.0, 40.0, dm)) * ${f(CHINA.moundH)};
  float dt = length(p - vec2(${f(CHINA.terraces[0])}, ${f(CHINA.terraces[1])}));
  float th = (1.0 - smoothstep(16.0, ${f(CHINA.terraceR)}, dt)) * ${f(CHINA.terraceH)};
  h += tSteps(th / 3.0) * 3.0;
  float dp = length(p - vec2(${f(CHINA.huangshan[0])}, ${f(CHINA.huangshan[1])}));
  h += (1.0 - smoothstep(40.0, 160.0, dp)) * 20.0 + (1.0 - smoothstep(14.0, 50.0, dp)) * 44.0
    + sin(p.x * 0.09) * cos(p.y * 0.08) * 3.0 * (1.0 - smoothstep(20.0, 80.0, dp));
  h = tFlatten(h, p, vec2(${f(CHINA.huangshan[0])}, ${f(CHINA.huangshan[1])}), 9.0, 13.0, ${f(CHINA.huangTop)});
  h = tFlatten(h, p, vec2(${f(CHINA.field[0])}, ${f(CHINA.field[1])}), 34.0, 56.0, 4.5);
  ${villageGlsl(ZoneId.China)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.China].x)}, ${f(CITIES[ZoneId.China].z)}), ${f(CITIES[ZoneId.China].r)}, ${f(CITY_H[ZoneId.China])}) + tRim(p) * 1.4;
}
float tAnatolia(vec2 p) {
  float h = sin(p.x * 0.006 + 1.1) * cos(p.y * 0.007 + 0.4) * 4.0
    + sin(p.x * 0.019 + 0.3) * sin(p.y * 0.016 + 0.9) * 1.6 + 7.0;
  float dv = length(p - vec2(${f(ANATOLIA.valley[0])}, ${f(ANATOLIA.valley[1])}));
  h -= (1.0 - smoothstep(${f(ANATOLIA.valleyR * 0.4)}, ${f(ANATOLIA.valleyR)}, dv)) * (3.5 + sin(p.x * 0.07) * cos(p.y * 0.06) * 1.5);
  float dp = length(p - vec2(${f(ANATOLIA.pamukkale[0])}, ${f(ANATOLIA.pamukkale[1])}));
  h += tSteps(((1.0 - smoothstep(12.0, ${f(ANATOLIA.pamukkaleR)}, dp)) * ${f(ANATOLIA.pamukkaleH)}) / 2.5) * 2.5;
  float dn = length(p - vec2(${f(ANATOLIA.nemrut[0])}, ${f(ANATOLIA.nemrut[1])}));
  h += (1.0 - smoothstep(20.0, 130.0, dn)) * 46.0 + (1.0 - smoothstep(10.0, 40.0, dn)) * 20.0;
  h = tFlatten(h, p, vec2(${f(ANATOLIA.nemrut[0])}, ${f(ANATOLIA.nemrut[1])}), 12.0, 16.0, ${f(ANATOLIA.nemrutTop)});
  h += (1.0 - smoothstep(14.0, 50.0, length(p - vec2(${f(ANATOLIA.gobekli[0])}, ${f(ANATOLIA.gobekli[1])})))) * ${f(ANATOLIA.gobekliH)};
  h = mix(h, ${f(ANATOLIA.lakeBed)}, 1.0 - smoothstep(${f(ANATOLIA.lakeR * 0.7)}, ${f(ANATOLIA.lakeR)}, length(p - vec2(${f(ANATOLIA.lake[0])}, ${f(ANATOLIA.lake[1])}))));
  h = mix(h, ${f(ANATOLIA.akdamarH)}, 1.0 - smoothstep(${f(ANATOLIA.akdamarR * 0.6)}, ${f(ANATOLIA.akdamarR)}, length(p - vec2(${f(ANATOLIA.akdamar[0])}, ${f(ANATOLIA.akdamar[1])}))));
  h = tFlatten(h, p, vec2(${f(ANATOLIA.field[0])}, ${f(ANATOLIA.field[1])}), 34.0, 56.0, 6.0);
  ${villageGlsl(ZoneId.Anatolia)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Anatolia].x)}, ${f(CITIES[ZoneId.Anatolia].z)}), ${f(CITIES[ZoneId.Anatolia].r)}, ${f(CITY_H[ZoneId.Anatolia])}) + tRim(p) * 1.2;
}
float tPoland(vec2 p) {
  float h = sin(p.x * 0.005 + 0.7) * cos(p.y * 0.006 + 0.2) * 3.0
    + sin(p.x * 0.017 + 1.3) * sin(p.y * 0.015 + 0.5) * 1.2 + 5.0;
  float up = smoothstep(${f(POLAND.ridge0)}, ${f(POLAND.ridge1)}, p.y);
  h += up * (${f(POLAND.ridgeH)} + sin(p.x * 0.03 + 0.4) * cos(p.y * 0.025) * 8.0);
  h += (1.0 - smoothstep(10.0, 70.0, length(p - vec2(${f(POLAND.giewont[0])}, ${f(POLAND.giewont[1])})))) * 30.0;
  h += (1.0 - smoothstep(10.0, 70.0, length(p - vec2(${f(POLAND.rysy[0])}, ${f(POLAND.rysy[1])})))) * 34.0;
  float df = length(p - vec2(${f(POLAND.forest[0])}, ${f(POLAND.forest[1])}));
  h += (1.0 - smoothstep(40.0, ${f(POLAND.forestR)}, df)) * (4.0 + sin(p.x * 0.04) * cos(p.y * 0.035) * 2.0);
  h += (1.0 - smoothstep(20.0, 60.0, length(p - vec2(${f(POLAND.malbork[0])}, ${f(POLAND.malbork[1])})))) * 8.0;
  h = tFlatten(h, p, vec2(${f(POLAND.malbork[0])}, ${f(POLAND.malbork[1])}), 26.0, 34.0, ${f(POLAND.malborkTop)});
  h = tFlatten(h, p, vec2(${f(POLAND.mine[0])}, ${f(POLAND.mine[1])}), 16.0, 26.0, 7.0);
  h += (1.0 - smoothstep(8.0, 24.0, length(p - vec2(${f(POLAND.wawel[0])}, ${f(POLAND.wawel[1])})))) * ${f(POLAND.wawelH)};
  h = mix(h, ${f(POLAND.lakeBed)}, 1.0 - smoothstep(${f(POLAND.lakeR * 0.7)}, ${f(POLAND.lakeR)}, length(p - vec2(${f(POLAND.lake[0])}, ${f(POLAND.lake[1])}))));
  h = tFlatten(h, p, vec2(${f(POLAND.field[0])}, ${f(POLAND.field[1])}), 34.0, 56.0, 5.0);
  ${villageGlsl(ZoneId.Poland)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Poland].x)}, ${f(CITIES[ZoneId.Poland].z)}), ${f(CITIES[ZoneId.Poland].r)}, ${f(CITY_H[ZoneId.Poland])}) + tRim(p) * 1.4;
}
float tFrance(vec2 p) {
  float h = sin(p.x * 0.006 + 0.4) * cos(p.y * 0.005 + 1.2) * 3.2
    + sin(p.x * 0.016 + 0.9) * sin(p.y * 0.018 + 0.2) * 1.3 + 5.5;
  float up = smoothstep(${f(FRANCE.hills0)}, ${f(FRANCE.hills1)}, p.y);
  h += up * (${f(FRANCE.hillsH)} + sin(p.x * 0.024 + 0.7) * cos(p.y * 0.021) * 9.0);
  float dl = length(p - vec2(${f(FRANCE.lavender[0])}, ${f(FRANCE.lavender[1])}));
  h = mix(h, ${f(FRANCE.lavenderH)}, 1.0 - smoothstep(${f(FRANCE.lavenderR)}, ${f(FRANCE.lavenderR + 30)}, dl));
  h = tFlatten(h, p, vec2(${f(FRANCE.chambord[0])}, ${f(FRANCE.chambord[1])}), 30.0, 46.0, ${f(FRANCE.chambordTop)});
  h += (1.0 - smoothstep(20.0, 60.0, length(p - vec2(${f(FRANCE.carnac[0])}, ${f(FRANCE.carnac[1])})))) * ${f(FRANCE.carnacH)};
  h = mix(h, ${f(FRANCE.bayBed)}, 1.0 - smoothstep(${f(FRANCE.bayR * 0.65)}, ${f(FRANCE.bayR)}, length(p - vec2(${f(FRANCE.bay[0])}, ${f(FRANCE.bay[1])}))));
  float dm = length(p - vec2(${f(FRANCE.mont[0])}, ${f(FRANCE.mont[1])}));
  h = mix(h, ${f(FRANCE.montH)} * (1.0 - smoothstep(7.0, ${f(FRANCE.montR)}, dm)) + 1.0, 1.0 - smoothstep(${f(FRANCE.montR * 0.8)}, ${f(FRANCE.montR * 1.2)}, dm));
  h = tFlatten(h, p, vec2(${f(FRANCE.field[0])}, ${f(FRANCE.field[1])}), 34.0, 56.0, 14.0);
  ${villageGlsl(ZoneId.France)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.France].x)}, ${f(CITIES[ZoneId.France].z)}), ${f(CITIES[ZoneId.France].r)}, ${f(CITY_H[ZoneId.France])}) + tRim(p) * 1.2;
}
float tSegX(vec2 p, vec2 a, vec2 b) {
  vec2 v = b - a;
  float t = clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0);
  return length(p - (a + v * t));
}
float tPyramid(float h, vec2 p, vec2 c, float half_, float height, float base) {
  float d = max(abs(p.x - c.x), abs(p.y - c.y));
  h = mix(h, base, 1.0 - smoothstep(half_, half_ + 14.0, d));
  return h + tSteps(((1.0 - smoothstep(half_ * 0.25, half_, d)) * height) / 4.0) * 4.0;
}
float tMexico(vec2 p) {
  float h = sin(p.x * 0.005 + 1.4) * cos(p.y * 0.006 + 0.3) * 2.4
    + sin(p.x * 0.019 + 0.6) * sin(p.y * 0.014 + 1.2) * 1.0 + 5.0;
  h += smoothstep(${f(MEXICO.hills0)}, ${f(MEXICO.hills1)}, length(p)) * (${f(MEXICO.hillsH)} + sin(p.x * 0.03) * cos(p.y * 0.027) * 6.0);
  float da = abs(p.x - ${f(MEXICO.avenueX)});
  float onAvenue = (1.0 - smoothstep(10.0, 22.0, da)) * (1.0 - smoothstep(${f(MEXICO.avenueZ1)}, ${f(MEXICO.avenueZ1 + 20)}, p.y)) * smoothstep(${f(MEXICO.avenueZ0 - 20)}, ${f(MEXICO.avenueZ0)}, p.y);
  h = mix(h, ${f(MEXICO.teoBase)}, onAvenue);
  h = tPyramid(h, p, vec2(${f(MEXICO.sun[0])}, ${f(MEXICO.sun[1])}), ${f(MEXICO.sunHalf)}, ${f(MEXICO.sunH)}, ${f(MEXICO.teoBase)});
  h = tPyramid(h, p, vec2(${f(MEXICO.moon[0])}, ${f(MEXICO.moon[1])}), ${f(MEXICO.moonHalf)}, ${f(MEXICO.moonH)}, ${f(MEXICO.teoBase)});
  float dc = length(p - vec2(${f(CITIES[ZoneId.Mexico].x)}, ${f(CITIES[ZoneId.Mexico].z)}));
  float ring = smoothstep(${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeIn)}, ${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeIn + 10)}, dc) * (1.0 - smoothstep(${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeOut - 10)}, ${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeOut)}, dc));
  float cw = 1e9;
  cw = min(cw, tSegX(p, vec2(182.0, -233.0), vec2(89.0, -213.0)));
  cw = min(cw, tSegX(p, vec2(260.0, -170.0), vec2(260.0, -70.0)));
  h = mix(h, ${f(MEXICO.lakeBed)}, ring * smoothstep(${f(MEXICO.causewayHalf)}, ${f(MEXICO.causewayHalf + 3)}, cw));
  h = tFlatten(h, p, vec2(${f(MEXICO.field[0])}, ${f(MEXICO.field[1])}), 34.0, 56.0, 7.0);
  ${villageGlsl(ZoneId.Mexico)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Mexico].x)}, ${f(CITIES[ZoneId.Mexico].z)}), ${f(CITIES[ZoneId.Mexico].r)}, ${f(CITY_H[ZoneId.Mexico])}) + tRim(p) * 1.3;
}
float tNileX(float z) {
  return ${f(NILE.riverX)} + ${f(NILE.riverAmp)} * sin(z * ${f(NILE.riverFreq)});
}
float tNileWater(vec2 p) {
  float w = 1.0 - smoothstep(${f(NILE.riverHalf)}, ${f(NILE.riverHalf + 8)}, abs(p.x - tNileX(p.y)));
  ${NILE.fords.map((fz) => `w *= smoothstep(${f(NILE.fordHalf)}, ${f(NILE.fordHalf + 3)}, abs(p.y - ${f(fz)}));`).join('\n  ')}
  return w;
}
float tNileFord(vec2 p) {
  float fd = 0.0;
  ${NILE.fords.map((fz) => `fd = max(fd, 1.0 - smoothstep(${f(NILE.fordHalf)}, ${f(NILE.fordHalf + 3)}, abs(p.y - ${f(fz)})));`).join('\n  ')}
  return fd * (1.0 - smoothstep(${f(NILE.riverHalf + 4)}, ${f(NILE.riverHalf + 12)}, abs(p.x - tNileX(p.y))));
}
float tSmoothPyramid(float h, vec2 p, vec2 c, float half_, float height, float base) {
  float d = max(abs(p.x - c.x), abs(p.y - c.y));
  return max(h, base + height * (1.0 - d / half_));
}
float tNile(vec2 p) {
  float dr = abs(p.x - tNileX(p.y));
  float h = ${f(NILE.plainH)} + sin(p.x * 0.013 + 0.5) * cos(p.y * 0.011) * 0.4;
  float dune = sin(p.x * 0.021 + p.y * 0.012) * cos(p.y * 0.017 - p.x * 0.006) * 1.6;
  h = mix(h, ${f(NILE.desertH)} + dune, smoothstep(${f(NILE.desert0)}, ${f(NILE.desert1)}, dr));
  float cliff = (1.0 - smoothstep(${f(NILE.cliffX - 10)}, ${f(NILE.cliffX + 10)}, p.x)) * (1.0 - smoothstep(${f(NILE.cliffEnd - 20)}, ${f(NILE.cliffEnd + 20)}, p.y));
  float wadi = 1.0 - smoothstep(${f(NILE.valleyHalf)}, ${f(NILE.valleyHalf + 14)}, abs(p.y - ${f(NILE.valleyZ)}));
  h += cliff * (${f(NILE.cliffH)} + sin(p.y * 0.05) * 2.0) * (1.0 - wadi);
  ${NILE.pyramids.map(([px, pz, ph, pht]) => `h = tSmoothPyramid(h, p, vec2(${f(px)}, ${f(pz)}), ${f(ph)}, ${f(pht)}, ${f(NILE.desertH)});`).join('\n  ')}
  h = mix(h, ${f(NILE.riverBed)}, tNileWater(p));
  h = mix(h, ${f(NILE.fordH)}, tNileFord(p));
  h = tFlatten(h, p, vec2(${f(NILE.field[0])}, ${f(NILE.field[1])}), 34.0, 52.0, ${f(NILE.desertH)});
  ${villageGlsl(ZoneId.Nile)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Nile].x)}, ${f(CITIES[ZoneId.Nile].z)}), ${f(CITIES[ZoneId.Nile].r)}, ${f(CITY_H[ZoneId.Nile])}) + tRim(p) * 1.3;
}
float tAyutWater(vec2 p) {
  float dc = length(p - vec2(${f(CITIES[ZoneId.Ayutthaya].x)}, ${f(CITIES[ZoneId.Ayutthaya].z)}));
  float w = smoothstep(${f(CITIES[ZoneId.Ayutthaya].r + AYUTTHAYA.riverIn)}, ${f(CITIES[ZoneId.Ayutthaya].r + AYUTTHAYA.riverIn + 5)}, dc) * (1.0 - smoothstep(${f(CITIES[ZoneId.Ayutthaya].r + AYUTTHAYA.riverOut - 5)}, ${f(CITIES[ZoneId.Ayutthaya].r + AYUTTHAYA.riverOut)}, dc));
  ${AYUTTHAYA.channels.map(([[ax, az], [bx, bz]]) => `w = max(w, 1.0 - smoothstep(${f(AYUTTHAYA.channelHalf)}, ${f(AYUTTHAYA.channelHalf + 6)}, tSegX(p, vec2(${f(ax)}, ${f(az)}), vec2(${f(bx)}, ${f(bz)}))));`).join('\n  ')}
  w = max(w, 1.0 - smoothstep(${f(AYUTTHAYA.canalHalf)}, ${f(AYUTTHAYA.canalHalf + 4)}, tSegX(p, vec2(${f(AYUTTHAYA.canal[0][0])}, ${f(AYUTTHAYA.canal[0][1])}), vec2(${f(AYUTTHAYA.canal[1][0])}, ${f(AYUTTHAYA.canal[1][1])}))));
  float bw = 1e9;
  ${AYUTTHAYA.bridges.map(([[ax, az], [bx, bz]]) => `bw = min(bw, tSegX(p, vec2(${f(ax)}, ${f(az)}), vec2(${f(bx)}, ${f(bz)})));`).join('\n  ')}
  return w * smoothstep(${f(AYUTTHAYA.bridgeHalf)}, ${f(AYUTTHAYA.bridgeHalf + 3)}, bw);
}
float tAyutShore(float z) {
  return ${f(AYUTTHAYA.shoreX)} + sin(z * 0.02) * 12.0;
}
float tKarst(float h, vec2 p, vec2 c, float r, float height, float seed) {
  float a = atan(p.y - c.y, p.x - c.x);
  float d = length(p - c) * (1.0 + 0.12 * sin(a * 3.0 + seed));
  float top = ${f(AYUTTHAYA.seaBed)} + height + sin(p.x * 0.31) * cos(p.y * 0.29) * 1.5;
  return max(h, mix(${f(AYUTTHAYA.seaBed)}, top, 1.0 - smoothstep(r * 0.5, r, d)));
}
float tAyutthaya(vec2 p) {
  float h = 2.6 + sin(p.x * 0.006 + 0.4) * cos(p.y * 0.007 + 1.1) * 1.2 + sin(p.x * 0.021 + 1.0) * sin(p.y * 0.017 + 0.3) * 0.5;
  h = tFlatten(h, p, vec2(${f(AYUTTHAYA.sanphet[0])}, ${f(AYUTTHAYA.sanphet[1])}), 30.0, 44.0, ${f(AYUTTHAYA.sanphetH)});
  h = mix(h, ${f(AYUTTHAYA.riverBed)}, tAyutWater(p));
  h = mix(h, ${f(AYUTTHAYA.seaBed)}, smoothstep(tAyutShore(p.y) - 10.0, tAyutShore(p.y) + 40.0, p.x));
  ${AYUTTHAYA.karsts.map(([kx, kz, kr, kh], i) => `h = tKarst(h, p, vec2(${f(kx)}, ${f(kz)}), ${f(kr)}, ${f(kh)}, ${f(i * 1.7)});`).join('\n  ')}
  h = mix(h, ${f(AYUTTHAYA.fieldH - 0.2)}, 1.0 - smoothstep(${f(AYUTTHAYA.spitHalf)}, ${f(AYUTTHAYA.spitHalf + 4)}, tSegX(p, vec2(${f(AYUTTHAYA.spit[0][0])}, ${f(AYUTTHAYA.spit[0][1])}), vec2(${f(AYUTTHAYA.spit[1][0])}, ${f(AYUTTHAYA.spit[1][1])}))));
  h = tFlatten(h, p, vec2(${f(AYUTTHAYA.field[0])}, ${f(AYUTTHAYA.field[1])}), 34.0, 52.0, ${f(AYUTTHAYA.fieldH)});
  ${villageGlsl(ZoneId.Ayutthaya)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Ayutthaya].x)}, ${f(CITIES[ZoneId.Ayutthaya].z)}), ${f(CITIES[ZoneId.Ayutthaya].r)}, ${f(CITY_H[ZoneId.Ayutthaya])}) + tRim(p) * 1.3;
}
float tRhine(vec2 p) {
  float h = sin(p.x * 0.007 + 0.8) * cos(p.y * 0.006 + 0.3) * 3.0
    + sin(p.x * 0.018 + 0.4) * sin(p.y * 0.021 + 1.1) * 1.2 + 5.0;
  float df = length(p - vec2(${f(RHINE.forest[0])}, ${f(RHINE.forest[1])}));
  h += (1.0 - smoothstep(60.0, ${f(RHINE.forestR)}, df)) * (12.0 + sin(p.x * 0.031) * cos(p.y * 0.027) * 6.0);
  float dc = length(p - vec2(${f(RHINE.castle[0])}, ${f(RHINE.castle[1])}));
  h += (1.0 - smoothstep(14.0, 70.0, dc)) * 40.0;
  h = tFlatten(h, p, vec2(${f(RHINE.castle[0])}, ${f(RHINE.castle[1])}), 13.0, 17.0, ${f(RHINE.castleTop)});
  float dv = length(p - vec2(${f(RHINE.vines[0])}, ${f(RHINE.vines[1])}));
  h += tSteps(((1.0 - smoothstep(14.0, ${f(RHINE.vinesR)}, dv)) * ${f(RHINE.vinesH)}) / 2.0) * 2.0;
  float rd = abs(p.x - (${f(RHINE.riverX)} + ${f(RHINE.riverAmp)} * sin(p.y * ${f(RHINE.riverFreq)})));
  h = mix(h, ${f(RHINE.riverBed)}, 1.0 - smoothstep(${f(RHINE.riverW * 0.6)}, ${f(RHINE.riverW)}, rd));
  h = mix(h, ${f(RHINE.pfalzH)}, 1.0 - smoothstep(${f(RHINE.pfalzR * 0.7)}, ${f(RHINE.pfalzR)}, length(p - vec2(${f(RHINE.pfalz[0])}, ${f(RHINE.pfalz[1])}))));
  h = mix(h, ${f(RHINE.loreleiTop)}, 1.0 - smoothstep(${f(RHINE.loreleiR - 8)}, ${f(RHINE.loreleiR + 4)}, length(p - vec2(${f(RHINE.lorelei[0])}, ${f(RHINE.lorelei[1])}))));
  h = tFlatten(h, p, vec2(${f(RHINE.witch[0])}, ${f(RHINE.witch[1])}), 16.0, 28.0, 12.0);
  h = tFlatten(h, p, vec2(${f(RHINE.field[0])}, ${f(RHINE.field[1])}), 34.0, 56.0, 4.0);
  ${villageGlsl(ZoneId.Rhine)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Rhine].x)}, ${f(CITIES[ZoneId.Rhine].z)}), ${f(CITIES[ZoneId.Rhine].r)}, ${f(CITY_H[ZoneId.Rhine])}) + tRim(p) * 1.2;
}
float tAmazon(vec2 p) {
  float h = sin(p.x * 0.008 + 0.2) * cos(p.y * 0.007 + 0.9) * 2.5
    + sin(p.x * 0.021 + 1.4) * sin(p.y * 0.017 + 0.6) * 1.0 + 4.0;
  float rd = abs(p.y - (${f(AMAZON.riverZ)} + ${f(AMAZON.riverAmp)} * sin(p.x * ${f(AMAZON.riverFreq)})));
  h = mix(h, ${f(AMAZON.riverBed)}, 1.0 - smoothstep(${f(AMAZON.riverW * 0.6)}, ${f(AMAZON.riverW)}, rd));
  h = mix(h, -2.5, 1.0 - smoothstep(${f(AMAZON.lagoonR * 0.7)}, ${f(AMAZON.lagoonR)}, length(p - vec2(${f(AMAZON.lagoon[0])}, ${f(AMAZON.lagoon[1])}))));
  float dt = length(p - vec2(${f(AMAZON.tepui[0])}, ${f(AMAZON.tepui[1])}));
  h = mix(h, ${f(AMAZON.tepuiTop)}, 1.0 - smoothstep(${f(AMAZON.tepuiR - 6)}, ${f(AMAZON.tepuiR + 4)}, dt));
  h += (1.0 - smoothstep(8.0, 34.0, length(p - vec2(${f(AMAZON.mound[0])}, ${f(AMAZON.mound[1])})))) * ${f(AMAZON.moundH)};
  h = tFlatten(h, p, vec2(${f(AMAZON.kapok[0])}, ${f(AMAZON.kapok[1])}), 22.0, 36.0, 4.0);
  h = tFlatten(h, p, vec2(${f(AMAZON.field[0])}, ${f(AMAZON.field[1])}), 34.0, 56.0, 2.0);
  ${villageGlsl(ZoneId.Amazon)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Amazon].x)}, ${f(CITIES[ZoneId.Amazon].z)}), ${f(CITIES[ZoneId.Amazon].r)}, ${f(CITY_H[ZoneId.Amazon])}) + tRim(p) * 1.2;
}
float tRus(vec2 p) {
  float h = sin(p.x * 0.006 + 0.5) * cos(p.y * 0.007 + 0.2) * 4.0
    + sin(p.x * 0.017 + 1.0) * sin(p.y * 0.019 + 0.3) * 1.5 + 6.0;
  h = mix(h, ${f(RUS.lakeBed)}, 1.0 - smoothstep(${f(RUS.lakeR * 0.7)}, ${f(RUS.lakeR)}, length(p - vec2(${f(RUS.lake[0])}, ${f(RUS.lake[1])}))));
  h = mix(h, ${f(RUS.kizhiH)}, 1.0 - smoothstep(${f(RUS.kizhiR * 0.8)}, ${f(RUS.kizhiR * 1.3)}, length(p - vec2(${f(RUS.kizhi[0])}, ${f(RUS.kizhi[1])}))));
  h += (1.0 - smoothstep(10.0, 70.0, length(p - vec2(${f(RUS.oak[0])}, ${f(RUS.oak[1])})))) * ${f(RUS.oakH)};
  float dt = length(p - vec2(${f(RUS.tower[0])}, ${f(RUS.tower[1])}));
  h += (1.0 - smoothstep(12.0, 60.0, dt)) * ${f(RUS.towerH)};
  h = tFlatten(h, p, vec2(${f(RUS.tower[0])}, ${f(RUS.tower[1])}), 7.0, 11.0, ${f(RUS.towerTop)});
  h = tFlatten(h, p, vec2(${f(RUS.hut[0])}, ${f(RUS.hut[1])}), ${f(RUS.hutR)}, ${f(RUS.hutR + 16)}, 6.0);
  h = tFlatten(h, p, vec2(${f(RUS.field[0])}, ${f(RUS.field[1])}), 34.0, 56.0, 5.0);
  ${villageGlsl(ZoneId.Rus)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Rus].x)}, ${f(CITIES[ZoneId.Rus].z)}), ${f(CITIES[ZoneId.Rus].r)}, ${f(CITY_H[ZoneId.Rus])}) + tRim(p) * 1.4;
}
float tYala(vec2 p) {
  float h = sin(p.x * 0.011 + 0.4) * cos(p.y * 0.009 + 1.1) * 3.0
    + sin(p.x * 0.027 + 2.0) * sin(p.y * 0.023 + 0.7) * 1.2 + 6.5;
  float dd = length(p - vec2(${f(YALA.sithulpawwa[0])}, ${f(YALA.sithulpawwa[1])}));
  h += (1.0 - smoothstep(6.0, 42.0, dd)) * 34.0;
  h = tFlatten(h, p, vec2(${f(YALA.sithulpawwa[0])}, ${f(YALA.sithulpawwa[1])}), 7.0, 11.0, ${f(YALA.sithulTop)});
  ${YALA.waterholes.map(([wx, wz, wr]) => `h = mix(h, 4.2, 1.0 - smoothstep(${f(wr * 0.6)}, ${f(wr * 1.3)}, length(p - vec2(${f(wx)}, ${f(wz)}))));`).join('\n  ')}
  h = tFlatten(h, p, vec2(${f(YALA.lodge[0])}, ${f(YALA.lodge[1])}), 14.0, 22.0, 6.5);
  h = tFlatten(h, p, vec2(${f(YALA.field[0])}, ${f(YALA.field[1])}), 34.0, 56.0, 3.6);
  float d = p.x - (190.0 + 14.0 * sin(p.y * 0.01) + 6.0 * sin(p.y * 0.031));
  float sea = 3.2 - 0.12 * min(d, 0.0) - 8.2 * (1.0 - exp(-max(d, 0.0) / 20.0)) - 18.0 * smoothstep(110.0, 180.0, d);
  sea += sin(p.x * 0.21) * cos(p.y * 0.17) * 0.8 * smoothstep(5.0, 20.0, d) * (1.0 - smoothstep(90.0, 120.0, d));
  h = mix(h, sea, smoothstep(-45.0, -15.0, d));
  float dr = length(p - vec2(${f(YALA.reef[0])}, ${f(YALA.reef[1])}));
  h = mix(h, ${f(YALA.reefTop)} + sin(p.x * 0.33) * sin(p.y * 0.29) * 0.9, 1.0 - smoothstep(26.0, 46.0, dr));
  h = mix(h, ${f(YALA.wreckBed)}, 1.0 - smoothstep(18.0, 40.0, length(p - vec2(${f(YALA.wreck[0])}, ${f(YALA.wreck[1])}))));
  float ds = length(p - vec2(${f(YALA.swami[0])}, ${f(YALA.swami[1])}));
  h += (1.0 - smoothstep(10.0, 46.0, ds)) * 40.0;
  h = tFlatten(h, p, vec2(${f(YALA.swami[0])}, ${f(YALA.swami[1])}), 8.0, 12.0, ${f(YALA.swamiTop)});
  ${villageGlsl(ZoneId.Yala)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Yala].x)}, ${f(CITIES[ZoneId.Yala].z)}), ${f(CITIES[ZoneId.Yala].r)}, ${f(CITY_H[ZoneId.Yala])}) + tRim(p) * 1.2;
}
float tMargin(vec2 p) {
  float h = sin(p.x * 0.006 + 0.5) * cos(p.y * 0.007) * 3.0 + sin((p.x + p.y) * 0.02) * 0.6 + 1.5;
  h = tFlatten(h, p, vec2(${f(MARGIN.field[0])}, ${f(MARGIN.field[1])}), 34.0, 56.0, 2.0);
  h = tFlatten(h, p, vec2(${f(MARGIN.desk[0])}, ${f(MARGIN.desk[1])}), 30.0, 46.0, 1.5);
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Margin].x)}, ${f(CITIES[ZoneId.Margin].z)}), ${f(CITIES[ZoneId.Margin].r)}, ${f(CITY_H[ZoneId.Margin])}) + tRim(p);
}
float tHimal(vec2 p) {
  float h = sin(p.x * 0.007 + 0.3) * cos(p.y * 0.009 + 0.6) * 7.0
    + sin(p.x * 0.019 + 0.8) * sin(p.y * 0.016) * 3.0
    + sin((p.x - p.y) * 0.05) * 0.8 + 11.0;
  h += smoothstep(200.0, 420.0, p.y) * (30.0 + 10.0 * sin(p.x * 0.011));
  float dc = length(p - vec2(${f(HIMAL.crag[0])}, ${f(HIMAL.crag[1])}));
  h += (1.0 - smoothstep(25.0, 110.0, dc)) * 50.0;
  h = tFlatten(h, p, vec2(${f(HIMAL.ledge[0])}, ${f(HIMAL.ledge[1])}), 20.0, 30.0, ${f(HIMAL.ledgeTop)});
  float rd = abs(p.y - (${f(HIMAL.riverZ)} + ${f(HIMAL.riverAmp)} * sin(p.x * ${f(HIMAL.riverFreq)})));
  h = mix(h, ${f(HIMAL.riverBed)}, exp(-(rd / 12.0) * (rd / 12.0)));
  float e = length(vec2((p.x - ${f(HIMAL.lake[0])}) / ${f(HIMAL.lakeA)}, (p.y - ${f(HIMAL.lake[1])}) / ${f(HIMAL.lakeB)}));
  h = mix(h, -8.0, 1.0 - smoothstep(0.6, 1.1, e));
  h = tFlatten(h, p, vec2(${f(HIMAL.dzong[0])}, ${f(HIMAL.dzong[1])}), 36.0, 56.0, 12.0);
  h = tFlatten(h, p, vec2(${f(HIMAL.chorten[0])}, ${f(HIMAL.chorten[1])}), 26.0, 40.0, 9.0);
  h = tFlatten(h, p, vec2(${f(HIMAL.field[0])}, ${f(HIMAL.field[1])}), 34.0, 56.0, 16.0);
  h = tFlatten(h, p, vec2(${f(HIMAL.crystal[0])}, ${f(HIMAL.crystal[1])}), 26.0, 40.0, ${f(HIMAL.crystalFloor)});
  ${villageGlsl(ZoneId.Himalaya)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Himalaya].x)}, ${f(CITIES[ZoneId.Himalaya].z)}), ${f(CITIES[ZoneId.Himalaya].r)}, ${f(CITY_H[ZoneId.Himalaya])}) + tRim(p) * 2.0;
}
float tAngkorMoat(vec2 p) {
  float dx = p.x - ${f(ANGKOR.wat[0])}, dz = p.y - ${f(ANGKOR.wat[1])};
  float outer = max(abs(dx) / ${f(ANGKOR.moatOuter[0])}, abs(dz) / ${f(ANGKOR.moatOuter[1])});
  float inner = max(abs(dx) / ${f(ANGKOR.moatInner[0])}, abs(dz) / ${f(ANGKOR.moatInner[1])});
  float ring = smoothstep(0.97, 1.0, inner) * (1.0 - smoothstep(0.97, 1.0, outer));
  float cause = (1.0 - smoothstep(4.0, 6.0, abs(dx))) * (1.0 - smoothstep(-2.0, 2.0, dz));
  return ring * (1.0 - cause);
}
float tAngkor(vec2 p) {
  float h = sin(p.x * 0.008 + 0.7) * cos(p.y * 0.01) * 4.5
    + sin(p.x * 0.02 + 1.0) * sin(p.y * 0.017) * 2.0
    + sin((p.x + p.y) * 0.05) * 0.5 + 5.0;
  h += smoothstep(250.0, 430.0, p.y) * (14.0 + 6.0 * sin(p.x * 0.013));
  float e = length(vec2((p.x - ${f(ANGKOR.lake[0])}) / ${f(ANGKOR.lakeA)}, (p.y - ${f(ANGKOR.lake[1])}) / ${f(ANGKOR.lakeB)}));
  h -= (1.0 - smoothstep(0.55, 1.15, e)) * 10.0;
  h = tFlatten(h, p, vec2(${f(ANGKOR.wat[0])}, ${f(ANGKOR.wat[1])}), 72.0, 92.0, 3.0);
  h -= tAngkorMoat(p) * 5.5;
  h = tFlatten(h, p, vec2(${f(ANGKOR.bayon[0])}, ${f(ANGKOR.bayon[1])}), 30.0, 46.0, 4.0);
  h = tFlatten(h, p, vec2(${f(ANGKOR.taprohm[0])}, ${f(ANGKOR.taprohm[1])}), 32.0, 50.0, 4.5);
  h = tFlatten(h, p, vec2(${f(ANGKOR.elephants[0])}, ${f(ANGKOR.elephants[1])}), 26.0, 40.0, 4.0);
  float db = length(p - vec2(${f(ANGKOR.bakheng[0])}, ${f(ANGKOR.bakheng[1])}));
  h = tFlatten(h + (1.0 - smoothstep(20.0, 75.0, db)) * 12.0, p, vec2(${f(ANGKOR.bakheng[0])}, ${f(ANGKOR.bakheng[1])}), 20.0, 30.0, ${f(ANGKOR.bakhengTop)});
  h = tFlatten(h, p, vec2(${f(ANGKOR.field[0])}, ${f(ANGKOR.field[1])}), 34.0, 56.0, 5.0);
  ${villageGlsl(ZoneId.Angkor)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.Angkor].x)}, ${f(CITIES[ZoneId.Angkor].z)}), ${f(CITIES[ZoneId.Angkor].r)}, ${f(CITY_H[ZoneId.Angkor])}) + tRim(p) * 1.3;
}
float tSilk(vec2 p) {
  float h = sin(p.x * 0.006 + 0.2) * cos(p.y * 0.008 + 0.5) * 6.0
    + sin(p.x * 0.017) * sin(p.y * 0.015 + 1.2) * 2.5 + 2.0;
  float dm = (1.0 - smoothstep(-200.0, -40.0, p.x)) * (1.0 - smoothstep(120.0, 260.0, p.y));
  float ph = p.x * 0.03 + sin(p.y * 0.011) * 2.4 + sin(p.y * 0.027 + p.x * 0.004) * 0.8;
  float ridge = 1.0 - abs(sin(ph));
  h += dm * ridge * ridge * 9.0;
  h += smoothstep(250.0, 430.0, p.y) * (12.0 + 6.0 * sin(p.x * 0.012));
  float e = length(vec2((p.x - ${f(SILK.oasis[0])}) / ${f(SILK.oasisA)}, (p.y - ${f(SILK.oasis[1])}) / ${f(SILK.oasisB)}));
  h -= (1.0 - smoothstep(0.5, 1.2, e)) * 7.0;
  float dc = length(p - vec2(${f(SILK.citadel[0])}, ${f(SILK.citadel[1])}));
  h = tFlatten(h + (1.0 - smoothstep(24.0, 80.0, dc)) * 12.0, p, vec2(${f(SILK.citadel[0])}, ${f(SILK.citadel[1])}), 26.0, 36.0, ${f(SILK.citadelTop)});
  h = tFlatten(h, p, vec2(${f(SILK.caravanserai[0])}, ${f(SILK.caravanserai[1])}), 30.0, 46.0, 2.5);
  h = tFlatten(h, p, vec2(${f(SILK.buried[0])}, ${f(SILK.buried[1])}), 26.0, 42.0, 1.5);
  h = tFlatten(h, p, vec2(${f(SILK.field[0])}, ${f(SILK.field[1])}), 34.0, 56.0, 2.0);
  h = tFlatten(h, p, vec2(${f(SILK.yardangs[0])}, ${f(SILK.yardangs[1])}), 40.0, 60.0, 1.0);
  ${villageGlsl(ZoneId.SilkRoad)}
  return tCity(h, p, vec2(${f(CITIES[ZoneId.SilkRoad].x)}, ${f(CITIES[ZoneId.SilkRoad].z)}), ${f(CITIES[ZoneId.SilkRoad].r)}, ${f(CITY_H[ZoneId.SilkRoad])}) + tRim(p) * 1.2;
}
float tSeg(vec2 p, vec2 a, vec2 b) {
  vec2 v = b - a;
  float t = clamp(dot(p - a, v) / dot(v, v), 0.0, 1.0);
  return length(p - (a + v * t));
}
float roadDistance(vec2 p) {
  float d = 1e9;
  if (uZone > 23.5) {
    ${roadGlsl(ZoneId.Nile)}
  } else if (uZone > 22.5) {
    ${roadGlsl(ZoneId.Ayutthaya)}
  } else if (uZone > 21.5) {
    ${roadGlsl(ZoneId.Mexico)}
  } else if (uZone > 20.5) {
    ${roadGlsl(ZoneId.France)}
  } else if (uZone > 19.5) {
    ${roadGlsl(ZoneId.Poland)}
  } else if (uZone > 18.5) {
    ${roadGlsl(ZoneId.Anatolia)}
  } else if (uZone > 17.5) {
    ${roadGlsl(ZoneId.Rhine)}
  } else if (uZone > 16.5) {
    ${roadGlsl(ZoneId.Amazon)}
  } else if (uZone > 15.5) {
    ${roadGlsl(ZoneId.Rus)}
  } else if (uZone > 14.5) {
    ${roadGlsl(ZoneId.China)}
  } else if (uZone > 13.5) {
    ${roadGlsl(ZoneId.Yala)}
  } else if (uZone > 12.5) {
    ${roadGlsl(ZoneId.Kandy)}
  } else if (uZone > 11.5) {
    ${roadGlsl(ZoneId.Lankapura)}
  } else if (uZone > 10.5) {
    ${roadGlsl(ZoneId.Bagan)}
  } else if (uZone > 9.5) {
    ${roadGlsl(ZoneId.Margin)}
  } else if (uZone > 8.5) {
    ${roadGlsl(ZoneId.Himalaya)}
  } else if (uZone > 7.5) {
    ${roadGlsl(ZoneId.Angkor)}
  } else if (uZone > 6.5) {
    ${roadGlsl(ZoneId.SilkRoad)}
  } else if (uZone > 5.5) {
    ${roadGlsl(ZoneId.Anuradhapura)}
  } else if (uZone > 4.5) {
    ${roadGlsl(ZoneId.Joseon)}
  } else if (uZone > 3.5) {
    ${roadGlsl(ZoneId.Yamato)}
  } else if (uZone > 2.5) {
    ${roadGlsl(ZoneId.Highlands)}
  } else if (uZone > 1.5) {
    ${roadGlsl(ZoneId.Wonders)}
  } else if (uZone > 0.5) {
    ${roadGlsl(ZoneId.Lanka)}
  } else {
    ${roadGlsl(ZoneId.Meadows)}
  }
  return d;
}
float terrainHeight(vec2 p) {
  if (uZone > 23.5) return tNile(p);
  if (uZone > 22.5) return tAyutthaya(p);
  if (uZone > 21.5) return tMexico(p);
  if (uZone > 20.5) return tFrance(p);
  if (uZone > 19.5) return tPoland(p);
  if (uZone > 18.5) return tAnatolia(p);
  if (uZone > 17.5) return tRhine(p);
  if (uZone > 16.5) return tAmazon(p);
  if (uZone > 15.5) return tRus(p);
  if (uZone > 14.5) return tChina(p);
  if (uZone > 13.5) return tYala(p);
  if (uZone > 12.5) return tKandy(p);
  if (uZone > 11.5) return tLankapura(p);
  if (uZone > 10.5) return tBagan(p);
  if (uZone > 9.5) return tMargin(p);
  if (uZone > 8.5) return tHimal(p);
  if (uZone > 7.5) return tAngkor(p);
  if (uZone > 6.5) return tSilk(p);
  if (uZone > 5.5) return tAnuradha(p);
  if (uZone > 4.5) return tJoseon(p);
  if (uZone > 3.5) return tYamato(p);
  if (uZone > 2.5) return tHighlands(p);
  if (uZone > 1.5) return tWonders(p);
  if (uZone > 0.5) return tLanka(p);
  return tMeadows(p);
}
float grassMask(vec2 p) {
  float n = sin(p.x * 0.043 + sin(p.y * 0.031) * 2.0) * cos(p.y * 0.039 - p.x * 0.012);
  float m = smoothstep(-0.75, -0.45, n);
  m *= 1.0 - smoothstep(${f(RIM_END - 40)}, ${f(RIM_END + 40)}, length(p));
  m *= smoothstep(${f(ROAD_HALF_WIDTH)}, ${f(ROAD_HALF_WIDTH + 1.2)}, roadDistance(p));
  vec2 cc = uZone > 23.5 ? vec2(${f(CITIES[ZoneId.Nile].x)}, ${f(CITIES[ZoneId.Nile].z)}) : uZone > 22.5 ? vec2(${f(CITIES[ZoneId.Ayutthaya].x)}, ${f(CITIES[ZoneId.Ayutthaya].z)}) : uZone > 21.5 ? vec2(${f(CITIES[ZoneId.Mexico].x)}, ${f(CITIES[ZoneId.Mexico].z)}) : uZone > 20.5 ? vec2(${f(CITIES[ZoneId.France].x)}, ${f(CITIES[ZoneId.France].z)}) : uZone > 19.5 ? vec2(${f(CITIES[ZoneId.Poland].x)}, ${f(CITIES[ZoneId.Poland].z)}) : uZone > 18.5 ? vec2(${f(CITIES[ZoneId.Anatolia].x)}, ${f(CITIES[ZoneId.Anatolia].z)}) : uZone > 17.5 ? vec2(${f(CITIES[ZoneId.Rhine].x)}, ${f(CITIES[ZoneId.Rhine].z)}) : uZone > 16.5 ? vec2(${f(CITIES[ZoneId.Amazon].x)}, ${f(CITIES[ZoneId.Amazon].z)}) : uZone > 15.5 ? vec2(${f(CITIES[ZoneId.Rus].x)}, ${f(CITIES[ZoneId.Rus].z)}) : uZone > 14.5 ? vec2(${f(CITIES[ZoneId.China].x)}, ${f(CITIES[ZoneId.China].z)}) : uZone > 13.5 ? vec2(${f(CITIES[ZoneId.Yala].x)}, ${f(CITIES[ZoneId.Yala].z)}) : uZone > 12.5 ? vec2(${f(CITIES[ZoneId.Kandy].x)}, ${f(CITIES[ZoneId.Kandy].z)}) : uZone > 11.5 ? vec2(${f(CITIES[ZoneId.Lankapura].x)}, ${f(CITIES[ZoneId.Lankapura].z)}) : uZone > 10.5 ? vec2(${f(CITIES[ZoneId.Bagan].x)}, ${f(CITIES[ZoneId.Bagan].z)}) : uZone > 9.5 ? vec2(${f(CITIES[ZoneId.Margin].x)}, ${f(CITIES[ZoneId.Margin].z)}) : uZone > 8.5 ? vec2(${f(CITIES[ZoneId.Himalaya].x)}, ${f(CITIES[ZoneId.Himalaya].z)}) : uZone > 7.5 ? vec2(${f(CITIES[ZoneId.Angkor].x)}, ${f(CITIES[ZoneId.Angkor].z)}) : uZone > 6.5 ? vec2(${f(CITIES[ZoneId.SilkRoad].x)}, ${f(CITIES[ZoneId.SilkRoad].z)}) : uZone > 5.5 ? vec2(${f(CITIES[ZoneId.Anuradhapura].x)}, ${f(CITIES[ZoneId.Anuradhapura].z)}) : uZone > 4.5 ? vec2(${f(CITIES[ZoneId.Joseon].x)}, ${f(CITIES[ZoneId.Joseon].z)}) : uZone > 3.5 ? vec2(${f(CITIES[ZoneId.Yamato].x)}, ${f(CITIES[ZoneId.Yamato].z)}) : uZone > 2.5 ? vec2(${f(CITIES[ZoneId.Highlands].x)}, ${f(CITIES[ZoneId.Highlands].z)}) : uZone > 1.5 ? vec2(${f(CITIES[ZoneId.Wonders].x)}, ${f(CITIES[ZoneId.Wonders].z)}) : uZone > 0.5 ? vec2(${f(CITIES[ZoneId.Lanka].x)}, ${f(CITIES[ZoneId.Lanka].z)}) : vec2(${f(CITIES[ZoneId.Meadows].x)}, ${f(CITIES[ZoneId.Meadows].z)});
  float cr = uZone > 23.5 ? ${f(CITIES[ZoneId.Nile].r)} : uZone > 22.5 ? ${f(CITIES[ZoneId.Ayutthaya].r)} : uZone > 21.5 ? ${f(CITIES[ZoneId.Mexico].r)} : uZone > 20.5 ? ${f(CITIES[ZoneId.France].r)} : uZone > 19.5 ? ${f(CITIES[ZoneId.Poland].r)} : uZone > 18.5 ? ${f(CITIES[ZoneId.Anatolia].r)} : uZone > 17.5 ? ${f(CITIES[ZoneId.Rhine].r)} : uZone > 16.5 ? ${f(CITIES[ZoneId.Amazon].r)} : uZone > 15.5 ? ${f(CITIES[ZoneId.Rus].r)} : uZone > 14.5 ? ${f(CITIES[ZoneId.China].r)} : uZone > 13.5 ? ${f(CITIES[ZoneId.Yala].r)} : uZone > 12.5 ? ${f(CITIES[ZoneId.Kandy].r)} : uZone > 11.5 ? ${f(CITIES[ZoneId.Lankapura].r)} : uZone > 10.5 ? ${f(CITIES[ZoneId.Bagan].r)} : uZone > 9.5 ? ${f(CITIES[ZoneId.Margin].r)} : uZone > 8.5 ? ${f(CITIES[ZoneId.Himalaya].r)} : uZone > 7.5 ? ${f(CITIES[ZoneId.Angkor].r)} : uZone > 6.5 ? ${f(CITIES[ZoneId.SilkRoad].r)} : uZone > 5.5 ? ${f(CITIES[ZoneId.Anuradhapura].r)} : uZone > 4.5 ? ${f(CITIES[ZoneId.Joseon].r)} : uZone > 3.5 ? ${f(CITIES[ZoneId.Yamato].r)} : uZone > 2.5 ? ${f(CITIES[ZoneId.Highlands].r)} : uZone > 1.5 ? ${f(CITIES[ZoneId.Wonders].r)} : uZone > 0.5 ? ${f(CITIES[ZoneId.Lanka].r)} : ${f(CITIES[ZoneId.Meadows].r)};
  m *= smoothstep(cr - 4.0, cr + 8.0, length(p - cc));
  if (uZone > 23.5) {
    ${villageMaskGlsl(ZoneId.Nile)}
    m *= 1.0 - tNileWater(p);
    m *= 1.0 - smoothstep(${f(NILE.desert0 - 20)}, ${f(NILE.desert0 + 10)}, abs(p.x - tNileX(p.y)));
    m = clamp(m, 0.0, 1.0);
  } else if (uZone > 22.5) {
    ${villageMaskGlsl(ZoneId.Ayutthaya)}
    m *= 1.0 - tAyutWater(p);
    m *= 1.0 - smoothstep(tAyutShore(p.y) - 16.0, tAyutShore(p.y) - 4.0, p.x);
    m *= smoothstep(26.0, 32.0, length(p - vec2(${f(AYUTTHAYA.sanphet[0])}, ${f(AYUTTHAYA.sanphet[1])})));
    m *= smoothstep(${f(AYUTTHAYA.spitHalf)}, ${f(AYUTTHAYA.spitHalf + 3)}, tSegX(p, vec2(${f(AYUTTHAYA.spit[0][0])}, ${f(AYUTTHAYA.spit[0][1])}), vec2(${f(AYUTTHAYA.spit[1][0])}, ${f(AYUTTHAYA.spit[1][1])})));
    m = clamp(m, 0.0, 1.0);
  } else if (uZone > 21.5) {
    ${villageMaskGlsl(ZoneId.Mexico)}
    float dcm = length(p - vec2(${f(CITIES[ZoneId.Mexico].x)}, ${f(CITIES[ZoneId.Mexico].z)}));
    m *= 1.0 - smoothstep(${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeIn)}, ${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeIn + 8)}, dcm) * (1.0 - smoothstep(${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeOut - 6)}, ${f(CITIES[ZoneId.Mexico].r + MEXICO.lakeOut)}, dcm));
    m *= smoothstep(12.0, 18.0, abs(p.x - ${f(MEXICO.avenueX)})) + smoothstep(${f(MEXICO.avenueZ1)}, ${f(MEXICO.avenueZ1 + 10)}, p.y) + 1.0 - smoothstep(${f(MEXICO.avenueZ0 - 10)}, ${f(MEXICO.avenueZ0)}, p.y);
    m *= smoothstep(${f(MEXICO.sunHalf)}, ${f(MEXICO.sunHalf + 4)}, max(abs(p.x - ${f(MEXICO.sun[0])}), abs(p.y - ${f(MEXICO.sun[1])})));
    m *= smoothstep(${f(MEXICO.moonHalf)}, ${f(MEXICO.moonHalf + 4)}, max(abs(p.x - ${f(MEXICO.moon[0])}), abs(p.y - ${f(MEXICO.moon[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(MEXICO.field[0])}, ${f(MEXICO.field[1])})));
    m = clamp(m, 0.0, 1.0);
  } else if (uZone > 20.5) {
    ${villageMaskGlsl(ZoneId.France)}
    m *= smoothstep(${f(FRANCE.bayR * 0.9)}, ${f(FRANCE.bayR * 1.05)}, length(p - vec2(${f(FRANCE.bay[0])}, ${f(FRANCE.bay[1])})));
    m *= 1.0 - (1.0 - smoothstep(${f(FRANCE.lavenderR * 0.8)}, ${f(FRANCE.lavenderR)}, length(p - vec2(${f(FRANCE.lavender[0])}, ${f(FRANCE.lavender[1])})))) * 0.7;
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(FRANCE.field[0])}, ${f(FRANCE.field[1])})));
  } else if (uZone > 19.5) {
    ${villageMaskGlsl(ZoneId.Poland)}
    m *= smoothstep(${f(POLAND.lakeR * 0.9)}, ${f(POLAND.lakeR * 1.1)}, length(p - vec2(${f(POLAND.lake[0])}, ${f(POLAND.lake[1])})));
    m *= 1.0 - smoothstep(${f(POLAND.ridge0 + 70)}, ${f(POLAND.ridge1)}, p.y);
    m *= smoothstep(14.0, 26.0, length(p - vec2(${f(POLAND.wawel[0])}, ${f(POLAND.wawel[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(POLAND.field[0])}, ${f(POLAND.field[1])})));
  } else if (uZone > 18.5) {
    ${villageMaskGlsl(ZoneId.Anatolia)}
    m *= smoothstep(${f(ANATOLIA.lakeR * 0.9)}, ${f(ANATOLIA.lakeR * 1.1)}, length(p - vec2(${f(ANATOLIA.lake[0])}, ${f(ANATOLIA.lake[1])})));
    m *= smoothstep(${f(ANATOLIA.pamukkaleR * 0.8)}, ${f(ANATOLIA.pamukkaleR + 6)}, length(p - vec2(${f(ANATOLIA.pamukkale[0])}, ${f(ANATOLIA.pamukkale[1])})));
    m *= smoothstep(30.0, 60.0, length(p - vec2(${f(ANATOLIA.nemrut[0])}, ${f(ANATOLIA.nemrut[1])})));
    m *= 1.0 - (1.0 - smoothstep(${f(ANATOLIA.valleyR * 0.5)}, ${f(ANATOLIA.valleyR)}, length(p - vec2(${f(ANATOLIA.valley[0])}, ${f(ANATOLIA.valley[1])})))) * 0.6;
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(ANATOLIA.field[0])}, ${f(ANATOLIA.field[1])})));
  } else if (uZone > 17.5) {
    ${villageMaskGlsl(ZoneId.Rhine)}
    m *= smoothstep(${f(RHINE.riverW * 0.9)}, ${f(RHINE.riverW * 1.2)}, abs(p.x - (${f(RHINE.riverX)} + ${f(RHINE.riverAmp)} * sin(p.y * ${f(RHINE.riverFreq)}))));
    m *= smoothstep(${f(RHINE.loreleiR * 0.5)}, ${f(RHINE.loreleiR + 4)}, length(p - vec2(${f(RHINE.lorelei[0])}, ${f(RHINE.lorelei[1])})));
    m *= 1.0 - (1.0 - smoothstep(60.0, ${f(RHINE.forestR)}, length(p - vec2(${f(RHINE.forest[0])}, ${f(RHINE.forest[1])})))) * 0.5;
    m *= 1.0 - (1.0 - smoothstep(${f(RHINE.vinesR * 0.7)}, ${f(RHINE.vinesR)}, length(p - vec2(${f(RHINE.vines[0])}, ${f(RHINE.vines[1])})))) * 0.6;
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(RHINE.field[0])}, ${f(RHINE.field[1])})));
  } else if (uZone > 16.5) {
    ${villageMaskGlsl(ZoneId.Amazon)}
    m *= smoothstep(${f(AMAZON.riverW * 0.9)}, ${f(AMAZON.riverW * 1.2)}, abs(p.y - (${f(AMAZON.riverZ)} + ${f(AMAZON.riverAmp)} * sin(p.x * ${f(AMAZON.riverFreq)}))));
    m *= smoothstep(${f(AMAZON.lagoonR * 0.9)}, ${f(AMAZON.lagoonR * 1.1)}, length(p - vec2(${f(AMAZON.lagoon[0])}, ${f(AMAZON.lagoon[1])})));
    float td = length(p - vec2(${f(AMAZON.tepui[0])}, ${f(AMAZON.tepui[1])}));
    m *= smoothstep(${f(AMAZON.tepuiR * 0.6)}, ${f(AMAZON.tepuiR + 6)}, td) + (1.0 - smoothstep(${f(AMAZON.tepuiR * 0.5)}, ${f(AMAZON.tepuiR * 0.6)}, td)) * 0.4;
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(AMAZON.field[0])}, ${f(AMAZON.field[1])})));
  } else if (uZone > 15.5) {
    ${villageMaskGlsl(ZoneId.Rus)}
    m *= smoothstep(${f(RUS.lakeR * 0.85)}, ${f(RUS.lakeR)}, length(p - vec2(${f(RUS.lake[0])}, ${f(RUS.lake[1])}))) + (1.0 - smoothstep(${f(RUS.kizhiR * 0.6)}, ${f(RUS.kizhiR)}, length(p - vec2(${f(RUS.kizhi[0])}, ${f(RUS.kizhi[1])}))));
    m *= smoothstep(14.0, 40.0, length(p - vec2(${f(RUS.tower[0])}, ${f(RUS.tower[1])})));
    m *= smoothstep(${f(RUS.hutR - 6)}, ${f(RUS.hutR)}, length(p - vec2(${f(RUS.hut[0])}, ${f(RUS.hut[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(RUS.field[0])}, ${f(RUS.field[1])})));
  } else if (uZone > 14.5) {
    ${villageMaskGlsl(ZoneId.China)}
    m *= smoothstep(16.0, 24.0, abs(p.x - (${f(CHINA.riverX)} + ${f(CHINA.riverAmp)} * sin(p.y * ${f(CHINA.riverFreq)}))));
    m *= 1.0 - (1.0 - smoothstep(${f(CHINA.pitW)}, ${f(CHINA.pitW + 4)}, abs(p.x - ${f(CHINA.pits[0])}))) * (1.0 - smoothstep(${f(CHINA.pitD)}, ${f(CHINA.pitD + 4)}, abs(p.y - ${f(CHINA.pits[1])})));
    m *= 1.0 - (1.0 - smoothstep(${f(CHINA.terraceR * 0.7)}, ${f(CHINA.terraceR)}, length(p - vec2(${f(CHINA.terraces[0])}, ${f(CHINA.terraces[1])})))) * 0.5;
    m *= smoothstep(30.0, 60.0, length(p - vec2(${f(CHINA.huangshan[0])}, ${f(CHINA.huangshan[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(CHINA.field[0])}, ${f(CHINA.field[1])})));
  } else if (uZone > 13.5) {
    ${villageMaskGlsl(ZoneId.Yala)}
    m *= 0.75 * smoothstep(-26.0, -16.0, (190.0 + 14.0 * sin(p.y * 0.01) + 6.0 * sin(p.y * 0.031)) - p.x);
    ${YALA.waterholes.map(([wx, wz, wr]) => `m *= smoothstep(${f(wr * 0.9)}, ${f(wr * 1.5)}, length(p - vec2(${f(wx)}, ${f(wz)})));`).join('\n    ')}
    m *= smoothstep(30.0, 38.0, length(p - vec2(${f(YALA.field[0])}, ${f(YALA.field[1])})));
    m *= smoothstep(9.0, 13.0, length(p - vec2(${f(YALA.sithulpawwa[0])}, ${f(YALA.sithulpawwa[1])})));
    m *= smoothstep(10.0, 14.0, length(p - vec2(${f(YALA.swami[0])}, ${f(YALA.swami[1])})));
  } else if (uZone > 12.5) {
    ${villageMaskGlsl(ZoneId.Kandy)}
    m *= 1.0 - smoothstep(170.0, 230.0, p.x) * (1.0 - smoothstep(-160.0, -120.0, p.y)) * 0.85;
    m *= smoothstep(1.0, 1.15, length(vec2((p.x - ${f(KANDY.lake[0])}) / ${f(KANDY.lakeA)}, (p.y - ${f(KANDY.lake[1])}) / ${f(KANDY.lakeB)})));
    m *= max(smoothstep(30.0, 34.0, abs(p.x - ${f(KANDY.temple[0])})), smoothstep(24.0, 28.0, abs(p.y - ${f(KANDY.temple[1])})));
    m *= smoothstep(12.0, 16.0, length(p - vec2(${f(KANDY.palace[0])}, ${f(KANDY.palace[1])})));
    m *= smoothstep(10.0, 13.0, length(p - vec2(${f(KANDY.peak[0])}, ${f(KANDY.peak[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(KANDY.field[0])}, ${f(KANDY.field[1])})));
  } else if (uZone > 11.5) {
    ${villageMaskGlsl(ZoneId.Lankapura)}
    float lr = abs(p.x - (${f(LANKAPURA.riverX)} + ${f(LANKAPURA.riverAmp)} * sin(p.y * ${f(LANKAPURA.riverFreq)})));
    m *= mix(1.0, smoothstep(12.0, 20.0, lr), 1.0 - smoothstep(${f(LANKAPURA.pool[1] - 10)}, ${f(LANKAPURA.pool[1] + 10)}, p.y));
    m *= smoothstep(${f(LANKAPURA.poolR + 2)}, ${f(LANKAPURA.poolR + 6)}, length(p - vec2(${f(LANKAPURA.pool[0])}, ${f(LANKAPURA.pool[1])})));
    m *= smoothstep(28.0, 32.0, length(p - vec2(${f(LANKAPURA.palace[0])}, ${f(LANKAPURA.palace[1])})));
    m *= smoothstep(16.0, 22.0, length(p - vec2(${f(LANKAPURA.weragantota[0])}, ${f(LANKAPURA.weragantota[1])})));
    m *= smoothstep(14.0, 18.0, length(p - vec2(${f(LANKAPURA.kanniya[0])}, ${f(LANKAPURA.kanniya[1])})));
    m *= smoothstep(38.0, 46.0, length(p - vec2(${f(LANKAPURA.ussangoda[0])}, ${f(LANKAPURA.ussangoda[1])})));
    m *= smoothstep(18.0, 22.0, length(p - vec2(${f(LANKAPURA.cave[0])}, ${f(LANKAPURA.cave[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(LANKAPURA.field[0])}, ${f(LANKAPURA.field[1])})));
  } else if (uZone > 10.5) {
    ${villageMaskGlsl(ZoneId.Bagan)}
    float br = abs(p.x - (${f(BAGAN.riverX)} + ${f(BAGAN.riverAmp)} * sin(p.y * ${f(BAGAN.riverFreq)})));
    m *= 0.65 * smoothstep(24.0, 34.0, br);
    m *= smoothstep(24.0, 30.0, length(p - vec2(${f(BAGAN.ananda[0])}, ${f(BAGAN.ananda[1])})));
    m *= smoothstep(20.0, 26.0, length(p - vec2(${f(BAGAN.shwezigon[0])}, ${f(BAGAN.shwezigon[1])})));
    m *= smoothstep(28.0, 34.0, length(p - vec2(${f(BAGAN.dhamma[0])}, ${f(BAGAN.dhamma[1])})));
    m *= smoothstep(18.0, 24.0, length(p - vec2(${f(BAGAN.thatbyinnyu[0])}, ${f(BAGAN.thatbyinnyu[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(BAGAN.field[0])}, ${f(BAGAN.field[1])})));
  } else if (uZone > 9.5) {
    // The margin: grass only near the inked middle, fading out to bare paper.
    m *= 1.0 - smoothstep(120.0, 360.0, length(p)) * 0.85;
    m *= smoothstep(26.0, 32.0, length(p - vec2(${f(MARGIN.desk[0])}, ${f(MARGIN.desk[1])})));
    m *= smoothstep(38.0, 44.0, length(p - vec2(${f(MARGIN.field[0])}, ${f(MARGIN.field[1])})));
  } else if (uZone > 8.5) {
    ${villageMaskGlsl(ZoneId.Himalaya)}
    float hr = abs(p.y - (${f(HIMAL.riverZ)} + ${f(HIMAL.riverAmp)} * sin(p.x * ${f(HIMAL.riverFreq)})));
    m *= 0.55 * smoothstep(14.0, 22.0, hr) * (1.0 - smoothstep(230.0, 300.0, p.y));
    m *= smoothstep(1.0, 1.15, length(vec2((p.x - ${f(HIMAL.lake[0])}) / ${f(HIMAL.lakeA)}, (p.y - ${f(HIMAL.lake[1])}) / ${f(HIMAL.lakeB)})));
    m *= smoothstep(18.0, 21.0, length(p - vec2(${f(HIMAL.crystal[0])}, ${f(HIMAL.crystal[1])})));
  } else if (uZone > 7.5) {
    ${villageMaskGlsl(ZoneId.Angkor)}
    m *= smoothstep(0.95, 1.08, length(vec2((p.x - ${f(ANGKOR.lake[0])}) / ${f(ANGKOR.lakeA)}, (p.y - ${f(ANGKOR.lake[1])}) / ${f(ANGKOR.lakeB)})));
    m *= 1.0 - tAngkorMoat(p);
    m *= max(smoothstep(30.0, 34.0, abs(p.x - ${f(ANGKOR.wat[0])})), smoothstep(26.0, 30.0, abs(p.y - ${f(ANGKOR.wat[1])})));
    m *= smoothstep(18.0, 24.0, length(p - vec2(${f(ANGKOR.bayon[0])}, ${f(ANGKOR.bayon[1])})));
  } else if (uZone > 6.5) {
    ${villageMaskGlsl(ZoneId.SilkRoad)}
    float se = length(vec2((p.x - ${f(SILK.oasis[0])}) / ${f(SILK.oasisA)}, (p.y - ${f(SILK.oasis[1])}) / ${f(SILK.oasisB)}));
    m *= smoothstep(0.85, 1.0, se) * max(1.0 - smoothstep(1.3, 2.8, se), max(0.12, smoothstep(230.0, 330.0, p.y)));
  } else if (uZone > 5.5) {
    ${villageMaskGlsl(ZoneId.Anuradhapura)}
    m *= smoothstep(0.95, 1.08, length(vec2((p.x - ${f(ANURADHA.tank[0])}) / ${f(ANURADHA.tankA)}, (p.y - ${f(ANURADHA.tank[1])}) / ${f(ANURADHA.tankB)})));
    m *= max(smoothstep(38.0, 42.0, abs(p.x - ${f(ANURADHA.ruwanweli[0])})), smoothstep(38.0, 42.0, abs(p.y - ${f(ANURADHA.ruwanweli[1])})));
    m *= smoothstep(22.0, 28.0, length(p - vec2(${f(ANURADHA.ponds[0])}, ${f(ANURADHA.ponds[1])})));
    m *= smoothstep(14.0, 18.0, length(p - vec2(${f(ANURADHA.bodhi[0])}, ${f(ANURADHA.bodhi[1])})));
    m *= smoothstep(14.0, 18.0, length(p - vec2(${f(ANURADHA.thuparama[0])}, ${f(ANURADHA.thuparama[1])})));
    m *= max(smoothstep(19.0, 21.0, abs(p.x - ${f(ANURADHA.dambulla[0])})), smoothstep(8.0, 10.0, abs(p.y - ${f(ANURADHA.dambulla[1] + 6)})));
  } else if (uZone > 4.5) {
    ${villageMaskGlsl(ZoneId.Joseon)}
    float jr = abs(p.x - (${f(JOSEON.riverX)} + ${f(JOSEON.riverAmp)} * sin(p.y * ${f(JOSEON.riverFreq)})));
    m *= smoothstep(14.0, 20.0, jr);
    m *= max(smoothstep(44.0, 48.0, abs(p.x - ${f(JOSEON.palace[0])})), smoothstep(56.0, 60.0, abs(p.y - ${f(JOSEON.palace[1])})));
  } else if (uZone > 3.5) {
    ${villageMaskGlsl(ZoneId.Yamato)}
    m *= smoothstep(0.9, 1.05, length(vec2((p.x - ${f(YAMATO.lake[0])}) / ${f(YAMATO.lakeA)}, (p.y - ${f(YAMATO.lake[1])}) / ${f(YAMATO.lakeB)})));
    m *= smoothstep(18.0, 24.0, length(p - vec2(${f(YAMATO.pagoda[0])}, ${f(YAMATO.pagoda[1])})));
    m *= smoothstep(30.0, 36.0, length(p - vec2(${f(YAMATO.todaiji[0])}, ${f(YAMATO.todaiji[1])})));
  } else if (uZone > 2.5) {
    m *= smoothstep(16.0, 20.0, length(p - vec2(${f(HIGHLANDS.stones[0])}, ${f(HIGHLANDS.stones[1])})));
    float hl = abs(p.y - (${f(HIGHLANDS.lochZ)} + ${f(HIGHLANDS.lochAmp)} * sin(p.x * ${f(HIGHLANDS.lochFreq)})));
    m *= mix(smoothstep(24.0, 32.0, hl), 1.0, smoothstep(170.0, 260.0, p.x));
  } else if (uZone > 1.5) {
    float dc = length(vec2((p.x - ${f(WONDERS.colosseum[0])}) / 1.2, p.y - ${f(WONDERS.colosseum[1])}));
    m *= smoothstep(30.0, 34.0, dc);
    float dp = max(abs(p.x - ${f(WONDERS.pyramid[0])}), abs(p.y - ${f(WONDERS.pyramid[1])}));
    m *= smoothstep(${f(WONDERS.pyramidHalf)}, ${f(WONDERS.pyramidHalf + 3)}, dp);
  } else if (uZone > 0.5) {
    m *= 1.0 - smoothstep(80.0, 110.0, p.x) * 0.85;
    float rv = abs(p.y - (${f(LANKA.valleyZ)} + ${f(LANKA.valleyAmp)} * sin(p.x * ${f(LANKA.valleyFreq)})));
    m *= mix(smoothstep(9.0, 14.0, rv), 1.0, smoothstep(40.0, 90.0, p.x));
  } else {
    m *= 1.0 - tCatacomb(p);
    m *= smoothstep(6.0, 8.5, length(p - vec2(${f(MEADOWS.home[0])}, ${f(MEADOWS.home[1])})));
  }
  return m;
}
`;
