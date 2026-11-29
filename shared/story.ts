/**
 * Story mode (README §5.6): "The Unfinished Scroll". An eight-act campaign —
 * thirty-six chapters across the six zones and their secret cities —
 * from the first trial in the meadow, through the hunt for the Red Quill
 * and the Last Page, to the Grey Lady in the unwritten north and the Red
 * Inkstone on the eastern road. Steps reuse the systems the world already has
 * (banner sieges, wardens, missions, NPCs, the colossus) and add combat
 * trials, weapon trials, mission chains and level gates, framed by short
 * in-engine cutscenes. Pure data plus progress helpers, so saves and tests
 * can use it without the renderer.
 */
import { BAGAN, LANKAPURA, KANDY, sriPadaPath, YALA, CHINA, chinaRiverX, RUS, AMAZON, amazonRiverZ, RHINE, rhineRiverX, ANATOLIA, POLAND, FRANCE, MEXICO, AYUTTHAYA, NILE, nileRiverX, CITIES, HIGHLANDS, JOSEON, MARGIN, YAMATO, ZoneId } from './terrain';
import { parseChoices } from './choices';
import { KEEP } from './stronghold';
import type { CutActor, CutAct, Cue, Cut, Frame } from './cinema';

export type StoryGoal =
  | { kind: 'talk'; npc: string }
  | { kind: 'reach'; x: number; z: number; radius: number }
  | { kind: 'banish'; count: number }
  | { kind: 'banners'; count: number }
  | { kind: 'warden' }
  | { kind: 'mission'; id: string }
  | { kind: 'colossus' }
  | { kind: 'zone'; zone: ZoneId }
  /** Arena trial: survive waves of Yakshas at a spot (waves: [grunts, throwers, brutes, masked]). */
  | { kind: 'trial'; name: string; x: number; z: number; radius: number; waves: TrialWave[]; time?: number }
  /** Counters: headshots, ink reactions, shattered masks, perfect shots, or banishes with a weapon. */
  | { kind: 'count'; stat: CountStat; count: number; weapon?: string }
  /** Reach a hero level (paces the campaign with side content). */
  | { kind: 'level'; level: number }
  /** Finish any `count` missions in a zone. */
  | { kind: 'missions'; zone: ZoneId; count: number }
  /** Synchronise a named viewpoint (README §8.6). */
  | { kind: 'viewpoint'; name: string; x: number; z: number }
  /** Assassinate a named target guarded by sentries; `boss` targets cannot be taken down in one blow. */
  | { kind: 'assassinate'; name: string; x: number; z: number; hp: number; guards: number; boss?: boolean };

export type CountStat = 'headshot' | 'reaction' | 'mask' | 'perfect' | 'weapon' | 'saved' | 'takedown' | 'leap' | 'raid' | 'sunrise' | 'wreck';
/** [grunts, throwers, brutes, masked extras] */
export type TrialWave = [number, number, number, number];

export interface StoryStep {
  text: string;
  goal: StoryGoal;
}

/** A point in the world: x, height above the ground, z. */
export type ScenePoint = [number, number, number];

export interface CutLine {
  speaker: string;
  text: string;
}

export interface CutShot {
  dur: number;
  /** Camera path start/end and look target (start/end). With `orbit`, offsets are relative to the player. Unused when `frame` is set. */
  from?: ScenePoint;
  to?: ScenePoint;
  look?: ScenePoint;
  lookTo?: ScenePoint;
  fov?: number;
  /** Camera offsets are relative to the player's position. */
  player?: boolean;
  lines?: CutLine[];
  /** Camera worked out from the cast (J1) instead of fixed points. */
  frame?: Frame;
  /** How this shot begins: a paper-white cut (default), a hard cut, an ink wipe or a dip to black. */
  cut?: Cut;
  /** Handheld camera: shake amplitude in metres. */
  shake?: number;
  /** A title card over the shot (chapter titles, a Warden's name). */
  card?: { title: string; sub?: string };
  /** Directions for the cast at the start of the shot. */
  act?: CutAct[];
  /** A sound at the start of the shot. */
  cue?: Cue;
  /** World time runs this much slower during the shot (0.3 = slow motion). */
  slowmo?: number;
}

export interface Cutscene {
  /** Zone the shots are framed in (the player is already there). */
  zone: ZoneId;
  shots: CutShot[];
  /** Stand-in actors staged for the scene (J1). */
  cast?: CutActor[];
  /** Actor spots are offsets from the hero (talk scenes that happen wherever the hero is). */
  anchored?: boolean;
  /** Music for the scene: tense, calm or a swell. */
  music?: 'tension' | 'calm' | 'swell';
}

export interface Chapter {
  id: string;
  /** Act number 1..4 (see ACTS). */
  act: number;
  numeral: string;
  title: string;
  zone: ZoneId;
  synopsis: string;
  intro: Cutscene;
  steps: StoryStep[];
  outro?: Cutscene;
  reward: { shards: number; item?: string; weapon?: string };
}

export const ACTS = ['', 'ACT I · The Meadow', 'ACT II · The Island of Lions', 'ACT III · The Silent Wonders', 'ACT IV · Ink Never Dries', 'ACT V · The Red Quill', 'ACT VI · The Unwritten North', 'ACT VII · The Eastern Road', 'ACT VIII · The Scribe’s Past', 'ACT IX · The Thousand Temples', 'ACT X · Ravana’s Kingdom', 'ACT XI · The Lantern Road', 'ACT XII · The Salt Witch', 'ACT XIII · The Middle Kingdom', 'ACT XIV · The Deathless', 'ACT XV · The Great Serpent', 'ACT XVI · The Siren', 'ACT XVII · The One-Eyed Giant', 'ACT XVIII · The Wawel Dragon', 'ACT XIX · The Beast of the Gévaudan', 'ACT XX · The Fifth Sun', 'ACT XXI · The Dragon’s Pearl', 'ACT XXII · The Weighing of the Heart', 'ACT XXIII · The Gathering of Inks'];

/** A point in a zone's secret city: `rad` metres from the centre at angle `ang` (radians, clockwise from +z). */
function cityAt(zone: ZoneId, rad: number, ang: number): [number, number] {
  const c = CITIES[zone];
  return [Math.round(c.x + Math.sin(ang) * rad), Math.round(c.z + Math.cos(ang) * rad)];
}
const RAVEN = CITIES[ZoneId.Meadows], GALLE = CITIES[ZoneId.Lanka], KINGS = CITIES[ZoneId.Wonders], DUN = CITIES[ZoneId.Highlands];
const ringR = (r: number): number => Math.round(r * 0.58);
const [ravenSpireX, ravenSpireZ] = cityAt(ZoneId.Meadows, ringR(RAVEN.r) + 7, Math.PI / 4);
const [malverneX, malverneZ] = cityAt(ZoneId.Meadows, ringR(RAVEN.r), Math.PI / 4 + 0.25);
const [vargaX, vargaZ] = cityAt(ZoneId.Lanka, ringR(GALLE.r), Math.PI * 0.75);
const [clockX, clockZ] = cityAt(ZoneId.Wonders, ringR(KINGS.r) + 14, Math.PI / 4);
const [vaneX, vaneZ] = cityAt(ZoneId.Wonders, ringR(KINGS.r), Math.PI / 4 - 0.25);
const ASH = 'Lord Ashgrave';
const [keepX, keepZ] = cityAt(ZoneId.Highlands, ringR(DUN.r) + 14, Math.PI / 4);
const [castX, castZ] = HIGHLANDS.castle;
const [stoneX, stoneZ] = HIGHLANDS.stones;
const MOR = 'Morwen, the Grey Lady';
const THANE = 'Thane Corrach';
const KYO = CITIES[ZoneId.Yamato], HAN = CITIES[ZoneId.Joseon];
const [kyoPagodaX, kyoPagodaZ] = cityAt(ZoneId.Yamato, ringR(KYO.r) + 14, Math.PI / 4);
const [hanPagodaX, hanPagodaZ] = cityAt(ZoneId.Joseon, ringR(HAN.r) + 14, Math.PI / 4);
const [heronX, heronZ] = YAMATO.castle;
const [palX, palZ] = JOSEON.palace;
const KURO = 'Lord Kurogane';
const GWAK = 'Minister Gwak';

const S = 'The Scribe';
const ANU = CITIES[ZoneId.Anuradhapura], SLK = CITIES[ZoneId.SilkRoad], KHM = CITIES[ZoneId.Angkor], HIM = CITIES[ZoneId.Himalaya];
const [deskX, deskZ] = MARGIN.desk;
const ARI = CITIES[ZoneId.Bagan];
const [anandaX, anandaZ] = BAGAN.ananda;
const [popaX, popaZ] = BAGAN.popa;
const [courtX, courtZ] = BAGAN.field;
const [shweX, shweZ] = BAGAN.shwezigon;
const COPY = 'The Copyist';
const SHADOW = 'The Ten-Faced Shadow';
const [poolX, poolZ] = LANKAPURA.pool;
const [caveX, caveZ] = LANKAPURA.cave;
const [triX, triZ] = LANKAPURA.palace;
const [wgX, wgZ] = LANKAPURA.weragantota;
const [usX, usZ] = LANKAPURA.ussangoda;
const [vatX, vatZ] = LANKAPURA.vatika;
const [tenX, tenZ] = LANKAPURA.field;
const [pageX, pageZ] = MARGIN.field;
const LAMP = 'Andhakara, the Lamp-Eater';
const [toothX, toothZ] = KANDY.temple;
const [lakeX, lakeZ] = KANDY.lake;
const [peakX, peakZ] = KANDY.peak;
const [haltX, haltZ] = sriPadaPath(0.86);
const [gladeX, gladeZ] = KANDY.field;
const SALT = 'Lunu Yakinni, the Salt Witch';
const [lodgeX, lodgeZ] = YALA.lodge;
const [sithX, sithZ] = YALA.sithulpawwa;
const [holeX, holeZ] = YALA.waterholes[0];
const [reefX, reefZ] = YALA.reef;
const [panX, panZ] = YALA.field;
const NIAN = 'Nian, the New Year Beast';
const [buddhaX, buddhaZ] = CHINA.buddha;
const [pitX, pitZ] = CHINA.pits;
const [huangX, huangZ] = CHINA.huangshan;
const [firecrackerX, firecrackerZ] = CHINA.field;
const raftX = chinaRiverX(-20) + 24, raftZ = -20;
const KOSCHEI = 'Koschei the Deathless';
const [kizhiX, kizhiZ] = RUS.kizhi;
const [hutX, hutZ] = RUS.hut;
const [kitezhX, kitezhZ] = RUS.kitezh;
const [oakX, oakZ] = RUS.oak;
const [koscheiX, koscheiZ] = RUS.field;
const [jettyX, jettyZ] = RUS.jetty;
const BOIUNA = 'Boiúna, the Great Serpent';
const [meetX] = AMAZON.meeting;
const meetZ = amazonRiverZ(meetX);
const [kapokX, kapokZ] = AMAZON.kapok;
const [tepuiX, tepuiZ] = AMAZON.tepui;
const [beachX, beachZ] = AMAZON.field;
const northBankZ = amazonRiverZ(AMAZON.bridgeX) + AMAZON.riverW + 10;
const LORELEI = 'Lorelei, the Siren of the Rhine';
const [pfalzX, pfalzZ] = RHINE.pfalz;
const [loreX, loreZ] = RHINE.lorelei;
const [witchX, witchZ] = RHINE.witch;
const [castleX, castleZ] = RHINE.castle;
const [meadowX, meadowZ] = RHINE.field;
const ferryX = rhineRiverX(-20) + RHINE.riverW + 14;
const TEPEGOZ = 'Tepegöz, the One-Eyed Giant';
const [valX, valZ] = ANATOLIA.valley;
const [nemX, nemZ] = ANATOLIA.nemrut;
const [gobX, gobZ] = ANATOLIA.gobekli;
const [plainX, plainZ] = ANATOLIA.field;
const SMOK = 'Smok Wawelski, the Wawel Dragon';
const [denX, denZ] = POLAND.wawel;
const [denFX, denFZ] = POLAND.field;
const [okoX, okoZ] = POLAND.lake;
const [mineX, mineZ] = POLAND.mine;
const [krkX, krkZ] = [CITIES[ZoneId.Poland].x, CITIES[ZoneId.Poland].z];
const BEAST = 'The Beast of the Gévaudan';
const [parX, parZ] = [CITIES[ZoneId.France].x, CITIES[ZoneId.France].z];
const [montX, montZ] = FRANCE.mont;
const [lavX, lavZ] = FRANCE.lavender;
const [gevX, gevZ] = FRANCE.field;
const CIPACTLI = 'Cipactli, the Crocodile of the First Sea';
const THUONG = 'Thuồng Luồng, the Serpent of the Floods';
const [ayX, ayZ] = [CITIES[ZoneId.Ayutthaya].x, CITIES[ZoneId.Ayutthaya].z];
const [spX, spZ] = AYUTTHAYA.sanphet;
const [cvX, cvZ] = AYUTTHAYA.field;
const AMMIT = 'Ammit, the Devourer of the Dead';
const ERASE = 'The Erasure';
const [homeX, homeZ] = [KEEP.x, KEEP.z];
const [thX, thZ] = [CITIES[ZoneId.Nile].x, CITIES[ZoneId.Nile].z];
const [gzX, gzZ] = [NILE.pyramids[0][0], NILE.pyramids[0][1]];
const [vkX, vkZ] = NILE.field;
const [tnoX, tnoZ] = [CITIES[ZoneId.Mexico].x, CITIES[ZoneId.Mexico].z];
const [sunX, sunZ] = MEXICO.sun;
const [bcX, bcZ] = MEXICO.field;
/** A short player-framed shot with dialogue (used by most chapter intros). */
const talk = (lines: CutLine[], dur = 5): CutShot => ({ dur, player: true, from: [6, 3, 6], to: [4, 2.2, 4], look: [0, 1.4, 0], lines });

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'prologue', act: 1, numeral: 'PROLOGUE', title: 'The Blue Banner', zone: ZoneId.Meadows,
    synopsis: 'The meadow has bled red. An old scribe waits by the spawn banner with the last blue ink in Hela.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 5, from: [30, 14, -110], to: [10, 9, -90], look: [6, 2, -70], lines: [{ speaker: S, text: 'Every story in Hela was written in ink. This one was left unfinished.' }] },
      { dur: 5, from: [4, 1.6, -58], to: [-2, 1.8, -57], look: [-6, 1.6, -62], lines: [{ speaker: 'Old Scribe Piyal', text: 'Archer! The Yakshas have drunk the colour from the meadow. Come, quickly.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Scribe Piyal', goal: { kind: 'talk', npc: 'piyal' } },
      { text: 'Banish Yakshas in the meadow', goal: { kind: 'banish', count: 6 } },
      { text: 'Plant the Blue Banner at a red site and hold it', goal: { kind: 'banners', count: 1 } },
    ],
    outro: { zone: ZoneId.Meadows, shots: [
      { dur: 4.5, player: true, from: [6, 3, 6], to: [3, 2, 4], look: [0, 1.4, 0], lines: [{ speaker: S, text: 'Blue ink ran back into the grass. The scroll stirred.' }] },
    ] },
    reward: { shards: 80 },
  },
  {
    id: 'trial-blade', act: 1, numeral: 'CHAPTER', title: 'Trial of the Kastane', zone: ZoneId.Meadows,
    synopsis: 'Piyal keeps his grandfather’s lion-hilted sword. An archer who cannot fight up close will not last a week in Hela.',
    intro: { zone: ZoneId.Meadows, shots: [talk([{ speaker: 'Old Scribe Piyal', text: 'Arrows win battles at a distance. But Yakshas close in. Take the Kastane, and prove you can use it.' }])] },
    steps: [
      { text: 'Talk to Old Scribe Piyal', goal: { kind: 'talk', npc: 'piyal' } },
      { text: 'Banish Yakshas with the Kastane (N switches weapons)', goal: { kind: 'count', stat: 'weapon', weapon: 'kastane', count: 5 } },
      { text: 'Survive the Trial of the Kastane east of the spawn banner', goal: { kind: 'trial', name: 'Trial of the Kastane', x: 40, z: -30, radius: 22, waves: [[4, 0, 0, 0], [5, 1, 0, 0], [6, 1, 0, 1]] } },
    ],
    reward: { shards: 120, weapon: 'chakram' },
  },
  {
    id: 'ch1', act: 1, numeral: 'CHAPTER', title: 'The Meadow Warden', zone: ZoneId.Meadows,
    synopsis: 'Maha Kola, the Warden of the meadow, will not rise until every banner flies blue.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 5.5, from: [-60, 30, 150], to: [30, 26, 160], look: [-10, 4, 218], lines: [{ speaker: S, text: 'In the Warden’s Ring, a mask of fire slept beneath the soil.' }] },
      { dur: 4.5, from: [-20, 6, 190], to: [-10, 3, 200], look: [-10, 3, 218], lines: [{ speaker: 'Maha Kola', text: 'Raise your little banners, archer. I will tear them down myself.' }] },
    ] },
    steps: [
      { text: 'Reclaim every banner site in the meadow', goal: { kind: 'banners', count: 3 } },
      { text: 'Defeat Maha Kola in the Warden’s Ring', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Meadows, shots: [
      { dur: 5, player: true, from: [-7, 4, -7], to: [-5, 2.5, -4], look: [0, 1.4, 0], lines: [{ speaker: S, text: 'The mask cracked. Beneath it, a map of the sea, and an island shaped like a tear.' }] },
    ] },
    reward: { shards: 150, item: 'charm-lotus' },
  },
  {
    id: 'meadow-folk', act: 1, numeral: 'CHAPTER', title: 'Hands of the Meadow', zone: ZoneId.Meadows,
    synopsis: 'With the Warden gone, the meadow folk can work again, if someone clears the way for them.',
    intro: { zone: ZoneId.Meadows, shots: [talk([{ speaker: 'Old Scribe Piyal', text: 'Ama, Mala and Tissa all need a steady bow. Help them before you sail.' }])] },
    steps: [
      { text: 'Complete three missions in Bone Meadows', goal: { kind: 'missions', zone: ZoneId.Meadows, count: 3 } },
      { text: 'Shatter Sanni masks (headshots crack them)', goal: { kind: 'count', stat: 'mask', count: 2 } },
      { text: 'Land headshots on Yakshas', goal: { kind: 'count', stat: 'headshot', count: 8 } },
    ],
    reward: { shards: 160, item: 'charm-feather' },
  },
  {
    id: 'ch2', act: 2, numeral: 'CHAPTER', title: 'Across the Sea', zone: ZoneId.Lanka,
    synopsis: 'The map leads to the Lanka Highlands, where the Lion Rock keeps the oldest verses.',
    intro: { zone: ZoneId.Lanka, shots: [
      { dur: 6, from: [-150, 40, -40], to: [-110, 48, 20], look: [0, 60, 205], lines: [{ speaker: S, text: 'Across the sea rose the Lion Rock, painted by kings who wrote on mirrors.' }] },
      { dur: 4.5, from: [-30, 2, 24], to: [-33, 2, 27], look: [-36, 1.6, 30], lines: [{ speaker: 'Monk Ananda', text: 'You carry blue ink. Then the verses at the foot of the rock are yours to save.' }] },
    ] },
    steps: [
      { text: 'Travel to the Lanka Highlands (World map or the menu)', goal: { kind: 'zone', zone: ZoneId.Lanka } },
      { text: 'Talk to Monk Ananda in the village', goal: { kind: 'talk', npc: 'ananda' } },
      { text: 'Complete “The Mirror Wall Verses”', goal: { kind: 'mission', id: 'l-relics' } },
    ],
    reward: { shards: 160 },
  },
  {
    id: 'ch3', act: 2, numeral: 'CHAPTER', title: 'Fire on the Nine Arches', zone: ZoneId.Lanka,
    synopsis: 'Yakshas swarm the railway valley. The Nine Arch Crossing must be held.',
    intro: { zone: ZoneId.Lanka, shots: [
      { dur: 5.5, from: [-40, 10, -150], to: [-55, 12, -175], look: [-100, -4, -140], lines: [{ speaker: 'Station Master Perera', text: 'They are on the bridge! If the arches fall, the highlands lose their heart.' }] },
    ] },
    steps: [
      { text: 'Reach the Nine Arch Bridge', goal: { kind: 'reach', x: -100, z: -125, radius: 30 } },
      { text: 'Banish Yakshas in the valley', goal: { kind: 'banish', count: 12 } },
      { text: 'Reclaim a highland banner site (the Nine Arch Crossing is nearest)', goal: { kind: 'banners', count: 1 } },
    ],
    reward: { shards: 180, item: 'tea' },
  },
  {
    id: 'tea-trial', act: 2, numeral: 'CHAPTER', title: 'The Estate Trial', zone: ZoneId.Lanka,
    synopsis: 'Sunil’s pluckers have fled the terraces. Nimali will teach you to fight the way the highlands do: with every ink at once.',
    intro: { zone: ZoneId.Lanka, shots: [talk([{ speaker: 'Nimali the Tracker', text: 'Soak them blue, burn them red. Steam does the rest. Show me on the tea hills.' }])] },
    steps: [
      { text: 'Talk to Nimali the Tracker', goal: { kind: 'talk', npc: 'nimali' } },
      { text: 'Set off ink reactions (mix two inks on one Yaksha)', goal: { kind: 'count', stat: 'reaction', count: 5 } },
      { text: 'Hold the tea hills: the Estate Trial', goal: { kind: 'trial', name: 'The Estate Trial', x: 165, z: -30, radius: 26, waves: [[6, 1, 0, 1], [6, 2, 1, 1], [7, 2, 1, 2], [4, 2, 2, 2]] } },
    ],
    reward: { shards: 200, weapon: 'vel' },
  },
  {
    id: 'lanterns', act: 2, numeral: 'CHAPTER', title: 'Lanterns and Tuskers', zone: ZoneId.Lanka,
    synopsis: 'Vesak and the Perahera fall in the same moon this year, and the Yakshas know it.',
    intro: { zone: ZoneId.Lanka, shots: [talk([{ speaker: 'Basnayake Nilame Sirisena', text: 'Light the lanterns, then walk with the tusker. The island must see that the old festivals still burn.' }])] },
    steps: [
      { text: 'Complete “Vesak Night”', goal: { kind: 'mission', id: 'l-vesak' } },
      { text: 'Complete “The Esala Perahera”', goal: { kind: 'mission', id: 'l-perahera' } },
      { text: 'Reach hero level 4', goal: { kind: 'level', level: 4 } },
    ],
    reward: { shards: 220, item: 'tea' },
  },
  {
    id: 'ch4', act: 2, numeral: 'CHAPTER', title: 'The Lion’s Paw', zone: ZoneId.Lanka,
    synopsis: 'Mahasona, Lord of the Lion Gate, waits between the great stone paws.',
    intro: { zone: ZoneId.Lanka, shots: [
      { dur: 6, from: [-40, 14, 70], to: [30, 18, 80], look: [0, 10, 111], lines: [{ speaker: S, text: 'Between two stone paws, the demon of the graveyard took the throne.' }, { speaker: 'Mahasona', text: 'The lion sleeps. And so shall you.' }] },
    ] },
    steps: [
      { text: 'Reclaim all three banner sites in the highlands', goal: { kind: 'banners', count: 3 } },
      { text: 'Defeat Mahasona at the Lion Gate', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Lanka, shots: [
      { dur: 5, from: [-30, 30, 60], to: [-20, 50, 90], look: [0, 60, 205], lines: [{ speaker: 'Monk Ananda', text: 'The verses speak of wonders across the world, all fallen silent. The scroll is bigger than Hela.' }] },
    ] },
    reward: { shards: 220, item: 'charm-elephant' },
  },
  {
    id: 'terraces', act: 2, numeral: 'CHAPTER', title: 'Shadows on the Terraces', zone: ZoneId.Lanka,
    synopsis: 'Mahasona is gone, but his trampler and his riders still haunt the hills.',
    intro: { zone: ZoneId.Lanka, shots: [talk([{ speaker: 'Station Master Perera', text: 'The night mail will not run until the line is safe. Fly it, then hunt what is left of Mahasona’s court.' }])] },
    steps: [
      { text: 'Complete “The Terrace Trampler”', goal: { kind: 'mission', id: 'l-kumbha' } },
      { text: 'Complete “Racing the Night Mail”', goal: { kind: 'mission', id: 'l-race' } },
      { text: 'Land perfect shots', goal: { kind: 'count', stat: 'perfect', count: 10 } },
    ],
    reward: { shards: 240, weapon: 'gada' },
  },
  {
    id: 'ch5', act: 3, numeral: 'CHAPTER', title: 'The Silent Wonders', zone: ZoneId.Wonders,
    synopsis: 'In the Atlas of Wonders, an archivist is losing her pages to the wind.',
    intro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [-80, 26, 60], to: [-40, 22, 100], look: [0, 12, 150], lines: [{ speaker: S, text: 'Wonders built by a thousand hands, and every one of them silent.' }] },
      { dur: 4.5, from: [-26, 2, -138], to: [-28, 2, -140], look: [-30, 1.6, -142], lines: [{ speaker: 'Archivist Rhea', text: 'My atlas remembers how these places sounded. Help me put it back together.' }] },
    ] },
    steps: [
      { text: 'Travel to the Atlas of Wonders', goal: { kind: 'zone', zone: ZoneId.Wonders } },
      { text: 'Talk to Archivist Rhea', goal: { kind: 'talk', npc: 'rhea' } },
      { text: 'Complete “Pages of the Atlas”', goal: { kind: 'mission', id: 'w-relics' } },
      { text: 'Reclaim two banner sites among the wonders', goal: { kind: 'banners', count: 2 } },
    ],
    reward: { shards: 240 },
  },
  {
    id: 'arena', act: 3, numeral: 'CHAPTER', title: 'Blood on the Sand', zone: ZoneId.Wonders,
    synopsis: 'Marcus says the Colosseum still remembers how to roar. He wants to hear it once more.',
    intro: { zone: ZoneId.Wonders, shots: [talk([{ speaker: 'Gladiator Marcus', text: 'They fill the arena every night. Take the mace, archer, the crowd wants to see it swing.' }])] },
    steps: [
      { text: 'Talk to Gladiator Marcus', goal: { kind: 'talk', npc: 'marcus' } },
      { text: 'Banish Yakshas with the Gada', goal: { kind: 'count', stat: 'weapon', weapon: 'gada', count: 8 } },
      { text: 'Win the arena: Blood on the Sand (timed)', goal: { kind: 'trial', name: 'Blood on the Sand', x: 0, z: 150, radius: 30, time: 300, waves: [[8, 2, 0, 1], [8, 3, 1, 2], [9, 3, 2, 2], [6, 4, 3, 3], [4, 2, 4, 4]] } },
    ],
    reward: { shards: 280, item: 'charm-sun' },
  },
  {
    id: 'dragon', act: 3, numeral: 'CHAPTER', title: 'The Dragon’s Spine', zone: ZoneId.Wonders,
    synopsis: 'Beacons along the Great Wall carry news across the Atlas. Somebody is lighting them for the Yakshas.',
    intro: { zone: ZoneId.Wonders, shots: [talk([{ speaker: 'Wind-reader Chen', text: 'Fly the wall, carry the message, and keep the beacons dark.' }])] },
    steps: [
      { text: 'Complete “Dragon’s Spine”', goal: { kind: 'mission', id: 'w-race' } },
      { text: 'Complete “Message to the Wall”', goal: { kind: 'mission', id: 'w-courier' } },
      { text: 'Complete “The Bronze Bull”', goal: { kind: 'mission', id: 'w-bull' } },
      { text: 'Reach hero level 7', goal: { kind: 'level', level: 7 } },
    ],
    reward: { shards: 300, item: 'quiver-well' },
  },
  {
    id: 'ch6', act: 3, numeral: 'CHAPTER', title: 'The Colossus Wakes', zone: ZoneId.Wonders,
    synopsis: 'The giants on the horizon were never scenery. One of them is walking.',
    intro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, player: true, from: [-10, 4, -10], to: [-6, 3, -6], look: [0, 30, 120], lines: [{ speaker: S, text: 'The ground shook. On the horizon, a giant drawn in the oldest ink took its first step.' }] },
    ] },
    steps: [
      { text: 'Reclaim the last banner site', goal: { kind: 'banners', count: 3 } },
      { text: 'Bring down the walking Colossus: break its three ink seals', goal: { kind: 'colossus' } },
      { text: 'Defeat the Ash Gladiator in the Colosseum', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'And so the scroll was finished, or so the scribes believed.' }] },
      { dur: 5, player: true, from: [5, 2, 5], to: [8, 4, 8], look: [0, 1.5, 0], lines: [{ speaker: S, text: 'But ink never truly dries. Back in the meadow, the grass was turning red from the roots.' }] },
    ] },
    reward: { shards: 400, item: 'quiver-lacquer' },
  },
  {
    id: 'return', act: 4, numeral: 'CHAPTER', title: 'Ink Never Dries', zone: ZoneId.Meadows,
    synopsis: 'The scroll was not finished. Back in the meadow, the blue grass is turning red again from the roots.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 6, from: [30, 14, -110], to: [10, 9, -90], look: [6, 2, -70], lines: [{ speaker: S, text: 'The scribes had written an ending. Something underneath was writing a different one.' }] },
      talk([{ speaker: 'Old Scribe Piyal', text: 'You came back. Good. The red is coming up through the soil, from below, not from the masks.' }]),
    ] },
    steps: [
      { text: 'Return to Bone Meadows', goal: { kind: 'zone', zone: ZoneId.Meadows } },
      { text: 'Talk to Old Scribe Piyal', goal: { kind: 'talk', npc: 'piyal' } },
      { text: 'Reach hero level 9', goal: { kind: 'level', level: 9 } },
    ],
    reward: { shards: 260 },
  },
  {
    id: 'red-tide', act: 4, numeral: 'CHAPTER', title: 'The Red Tide', zone: ZoneId.Meadows,
    synopsis: 'Masked Yakshas pour out of the old Warden’s Ring in numbers nobody has seen.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 5.5, from: [-60, 30, 150], to: [30, 26, 160], look: [-10, 4, 218], lines: [{ speaker: S, text: 'From the empty ring, a red tide rose, every face behind a Sanni mask.' }] },
    ] },
    steps: [
      { text: 'Banish Yakshas in the meadow', goal: { kind: 'banish', count: 40 } },
      { text: 'Break the Red Tide at the Fallen Tablets', goal: { kind: 'trial', name: 'The Red Tide', x: -110, z: 100, radius: 28, waves: [[6, 2, 1, 3], [7, 2, 1, 4], [7, 3, 2, 4], [6, 3, 2, 6], [5, 3, 3, 6], [4, 2, 4, 8]] } },
    ],
    reward: { shards: 320, item: 'charm-lotus' },
  },
  {
    id: 'masks', act: 4, numeral: 'CHAPTER', title: 'Masks of the Eighteen', zone: ZoneId.Lanka,
    synopsis: 'The Sanni masks were carved for healing dances. Ananda believes breaking enough of them will show who is wearing the rest.',
    intro: { zone: ZoneId.Lanka, shots: [talk([{ speaker: 'Monk Ananda', text: 'Eighteen masks, eighteen sicknesses. Break them, and we will see the face beneath.' }])] },
    steps: [
      { text: 'Travel to the Lanka Highlands', goal: { kind: 'zone', zone: ZoneId.Lanka } },
      { text: 'Shatter Sanni masks', goal: { kind: 'count', stat: 'mask', count: 12 } },
      { text: 'Set off ink reactions', goal: { kind: 'count', stat: 'reaction', count: 15 } },
      { text: 'Complete four missions in the Lanka Highlands', goal: { kind: 'missions', zone: ZoneId.Lanka, count: 4 } },
    ],
    reward: { shards: 360, item: 'charm-elephant' },
  },
  {
    id: 'all-arms', act: 4, numeral: 'CHAPTER', title: 'Trial of All Arms', zone: ZoneId.Lanka,
    synopsis: 'At the Lion Gate, the island tests every weapon you carry.',
    intro: { zone: ZoneId.Lanka, shots: [
      { dur: 6, from: [-40, 14, 70], to: [30, 18, 80], look: [0, 10, 111], lines: [{ speaker: 'Monk Ananda', text: 'The lion asks for bow, blade, ring, spear and mace. Bring them all.' }] },
    ] },
    steps: [
      { text: 'Banish Yakshas with the Chakram', goal: { kind: 'count', stat: 'weapon', weapon: 'chakram', count: 10 } },
      { text: 'Banish Yakshas with the Vel', goal: { kind: 'count', stat: 'weapon', weapon: 'vel', count: 10 } },
      { text: 'Reach hero level 12', goal: { kind: 'level', level: 12 } },
      { text: 'Survive the Trial of All Arms at the Lion Gate', goal: { kind: 'trial', name: 'Trial of All Arms', x: 0, z: 111, radius: 30, waves: [[8, 3, 1, 3], [8, 3, 2, 4], [9, 4, 2, 5], [8, 4, 3, 6], [6, 4, 4, 7], [5, 3, 5, 8], [4, 4, 6, 10]] } },
    ],
    reward: { shards: 420, item: 'bow-dunu' },
  },
  // --- ACT V · The Red Quill: the secret cities -----------------------------------------------
  {
    id: 'red-quill', act: 5, numeral: 'CHAPTER', title: 'Whispers of the Red Quill', zone: ZoneId.Meadows,
    synopsis: 'Among the ash of the Lion Gate lay a quill of red iron, stamped with a raven crest no map of Hela shows. Piyal knows where it was forged: a walled city that was never meant to be found.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 6, from: [RAVEN.x + 120, 50, RAVEN.z - 110], to: [RAVEN.x + 80, 38, RAVEN.z - 70], look: [RAVEN.x, 12, RAVEN.z], lines: [{ speaker: S, text: 'Behind the eastern hills, where no road was drawn, a city had been waiting with its gates shut for forty years.' }] },
      talk([{ speaker: 'Old Scribe Piyal', text: 'That crest is Ravensmoor’s. The old kings hid it from the maps. If the Yakshas have a master, he learned his letters there.' }, { speaker: 'Old Scribe Piyal', text: 'Go softly, archer. Walls that hide a city hide other things too.' }], 7),
    ] },
    steps: [
      { text: 'Find the secret city of Ravensmoor beyond the eastern hills', goal: { kind: 'reach', x: RAVEN.x, z: RAVEN.z, radius: RAVEN.r - 8 } },
      { text: 'Climb St. Corvin’s Spire and synchronise', goal: { kind: 'viewpoint', name: 'St. Corvin’s Spire', x: ravenSpireX, z: ravenSpireZ } },
      { text: 'Break the cages: save the townsfolk in a rescue raid', goal: { kind: 'count', stat: 'raid', count: 1 } },
    ],
    outro: { zone: ZoneId.Meadows, shots: [
      talk([{ speaker: 'Edmund', text: 'You broke those cages like they were paper. I am Edmund, the last of the Ravensmoor watch.' }, { speaker: 'Edmund', text: 'The man who opened our gates to the Yakshas still rings the spire bell every hour. Every hour, more of them come.' }], 8),
    ] },
    reward: { shards: 450 },
  },
  {
    id: 'bell-ringer', act: 5, numeral: 'CHAPTER', title: 'The Bell-Ringer', zone: ZoneId.Meadows,
    synopsis: 'Brother Malverne rings St. Corvin’s bell for a master he calls the Red Quill. Edmund wants that bell silent, and Malverne with it.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 5.5, from: [ravenSpireX - 30, 8, ravenSpireZ - 30], to: [ravenSpireX - 18, 22, ravenSpireZ - 18], look: [ravenSpireX, 20, ravenSpireZ], lines: [{ speaker: 'Edmund', text: 'Malverne walks the ring street under the spire with a guard of masked Yakshas.' }] },
      talk([{ speaker: 'Edmund', text: 'Hide in the hay, walk with the crowd, and strike where they cannot see you. A blade from behind ends a Yaksha without a sound.' }], 6),
    ] },
    steps: [
      { text: 'Talk to Edmund in the Ravensmoor plaza', goal: { kind: 'talk', npc: 'edmund' } },
      { text: 'Perform silent takedowns (melee from behind or unseen)', goal: { kind: 'count', stat: 'takedown', count: 3 } },
      { text: 'Assassinate Brother Malverne beneath the spire', goal: { kind: 'assassinate', name: 'Brother Malverne', x: malverneX, z: malverneZ, hp: 3, guards: 4 } },
      { text: 'Escape: take a leap of faith from a viewpoint', goal: { kind: 'count', stat: 'leap', count: 1 } },
    ],
    outro: { zone: ZoneId.Meadows, shots: [
      talk([{ speaker: 'Brother Malverne', text: 'The Quill… writes in every city, archer. Galle… Kingsbridge… Lord Ashgrave will finish what we began.' }, { speaker: S, text: 'A name, at last. The ink had a hand behind it.' }], 8),
    ] },
    reward: { shards: 520 },
  },
  {
    id: 'galle-lanterns', act: 5, numeral: 'CHAPTER', title: 'Lanterns over Galle', zone: ZoneId.Lanka,
    synopsis: 'In Galle Fort, red ink comes ashore in tea chests under the lighthouse. Leela, a harbour pilot, has been counting the ships that never unload.',
    intro: { zone: ZoneId.Lanka, shots: [
      { dur: 6, from: [GALLE.x - 110, 40, GALLE.z + 90], to: [GALLE.x - 70, 30, GALLE.z + 60], look: [GALLE.x, 10, GALLE.z], lines: [{ speaker: S, text: 'On the southern coast, behind ramparts older than the tea estates, Galle Fort kept its lamps lit for no one.' }] },
      talk([{ speaker: 'Leela', text: 'Captain Varga runs this harbour for the Quill. Half the fort is in his cages.' }, { speaker: 'Leela', text: 'Free the people first. When the cages break, Varga always comes down from the lighthouse to see who is costing him money.' }], 8),
    ] },
    steps: [
      { text: 'Find Galle Fort on the southern coast', goal: { kind: 'reach', x: GALLE.x, z: GALLE.z, radius: GALLE.r - 8 } },
      { text: 'Talk to Leela in the Galle Fort plaza', goal: { kind: 'talk', npc: 'leela' } },
      { text: 'Save townsfolk from the cages', goal: { kind: 'count', stat: 'saved', count: 5 } },
      { text: 'Assassinate Captain Varga near the lighthouse', goal: { kind: 'assassinate', name: 'Captain Varga', x: vargaX, z: vargaZ, hp: 3.5, guards: 5 } },
    ],
    outro: { zone: ZoneId.Lanka, shots: [
      talk([{ speaker: 'Captain Varga', text: 'You think the Quill is a man? It is a pen, girl. And it is already writing your ending.' }, { speaker: 'Leela', text: 'Every ink ship sails for one port: Kingsbridge. The fog city behind the Wonders.' }], 8),
    ] },
    reward: { shards: 600 },
  },
  {
    id: 'magistrate', act: 5, numeral: 'CHAPTER', title: 'The Magistrate’s Clock', zone: ZoneId.Wonders,
    synopsis: 'The Great Clock of Kingsbridge has not struck midnight in forty years. Inspector Ada Crane believes the city’s magistrate stopped it, and signs her warrants in red.',
    intro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [KINGS.x + 100, 55, KINGS.z + 100], to: [KINGS.x + 60, 45, KINGS.z + 60], look: [clockX, 30, clockZ], lines: [{ speaker: S, text: 'Kingsbridge stood in its own fog, all brick and iron, its great clock frozen a minute before midnight.' }] },
      talk([{ speaker: 'Ada', text: 'Lady Hester Vane. Magistrate, philanthropist, and the Red Quill’s right hand. I have watched her for years.' }, { speaker: 'Ada', text: 'Climb the Great Clock and study her guards. Then we end this, quietly, if you can.' }], 8),
    ] },
    steps: [
      { text: 'Find Kingsbridge beyond the Wonders', goal: { kind: 'reach', x: KINGS.x, z: KINGS.z, radius: KINGS.r - 8 } },
      { text: 'Talk to Ada in the Kingsbridge plaza', goal: { kind: 'talk', npc: 'ada' } },
      { text: 'Climb the Great Clock and synchronise', goal: { kind: 'viewpoint', name: 'The Great Clock', x: clockX, z: clockZ } },
      { text: 'Assassinate Lady Hester Vane', goal: { kind: 'assassinate', name: 'Lady Hester Vane', x: vaneX, z: vaneZ, hp: 4, guards: 6 } },
    ],
    outro: { zone: ZoneId.Wonders, shots: [
      talk([{ speaker: 'Lady Hester Vane', text: 'Ashgrave waits where the first ink was spilled, beneath the arena. He has been writing you since the meadow, archer.' }, { speaker: 'Ada', text: 'Then let us go and correct his spelling.' }], 8),
    ] },
    reward: { shards: 700, item: 'charm-sun' },
  },
  {
    id: 'finale', act: 5, numeral: 'FINALE', title: 'The Last Page', zone: ZoneId.Wonders,
    synopsis: 'Under the Colosseum, the first scribe’s inkwell is bleeding red. Lord Ashgrave, the Red Quill, is waiting there with the last page.',
    intro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'Every wonder fell silent at once. In the arena, the sand turned to ink.' }] },
      { dur: 6, from: [14, 4, 136], to: [8, 3, 142], look: [0, 2.5, 150], lines: [{ speaker: ASH, text: 'Every Yaksha you banished, I wrote. Every banner you raised, I allowed.' }, { speaker: ASH, text: 'Tonight I write the last page of Hela, and you are in it.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'This is the last page of my atlas. After it, there is nothing written at all.' }, { speaker: S, text: 'Then write it yourself, archer.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Atlas of Wonders', goal: { kind: 'zone', zone: ZoneId.Wonders } },
      { text: 'Talk to Archivist Rhea', goal: { kind: 'talk', npc: 'rhea' } },
      { text: 'Reach hero level 15', goal: { kind: 'level', level: 15 } },
      { text: 'Write the Last Page: survive the final battle in the Colosseum', goal: { kind: 'trial', name: 'The Last Page', x: 0, z: 150, radius: 32, waves: [[10, 3, 2, 4], [10, 4, 2, 5], [10, 4, 3, 6], [8, 5, 4, 7], [8, 5, 5, 8], [6, 4, 6, 10], [6, 6, 6, 12], [0, 4, 8, 12]] } },
      { text: 'Strike down Lord Ashgrave, the Red Quill', goal: { kind: 'assassinate', name: ASH, x: 0, z: 150, hp: 9, guards: 6, boss: true } },
    ],
    outro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [14, 4, 136], to: [10, 6, 140], look: [0, 1.5, 150], lines: [{ speaker: ASH, text: 'You cannot unwrite me. Ink never dries…' }, { speaker: 'Edmund', text: 'Then we will paint over you.' }] },
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'The red quill snapped, and the red ink ran out of the world like a tide going home.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Listen. The wonders are making sound again, and the bells of three hidden cities with them.' }, { speaker: S, text: 'And this time, the scroll was truly finished, by the hand that drew the bow.' }], 7),
    ] },
    reward: { shards: 1200, item: 'bow-swift' },
  },
  // --- ACT VI · The Unwritten North: the Northern Highlands --------------------------------------
  {
    id: 'north', act: 6, numeral: 'CHAPTER', title: 'The Margin of the Map', zone: ZoneId.Highlands,
    synopsis: 'When the red quill snapped, its nib flew off the last page and into the margin, a northern land no scribe ever finished. Rhea’s compass has pointed there ever since.',
    intro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [castX + 120, 45, castZ - 90], to: [castX + 70, 30, castZ - 50], look: [castX, 10, castZ], lines: [{ speaker: S, text: 'Past the top of the atlas, where the ink thins to pencil, there was a loch, a castle, and a mist that never lifted.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'The nib of the Red Quill is up here, archer. A broken pen still wants a hand.' }, { speaker: 'Archivist Rhea', text: 'Find the burgh of Dunmarrow. If anyone knows where the mist comes from, its people will.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Northern Highlands', goal: { kind: 'zone', zone: ZoneId.Highlands } },
      { text: 'Find the granite burgh of Dunmarrow', goal: { kind: 'reach', x: DUN.x, z: DUN.z, radius: DUN.r - 8 } },
      { text: 'Talk to Isla MacRae in the Dunmarrow square', goal: { kind: 'talk', npc: 'isla' } },
      { text: 'Climb Dunmarrow Keep and synchronise', goal: { kind: 'viewpoint', name: 'Dunmarrow Keep', x: keepX, z: keepZ } },
    ],
    outro: { zone: ZoneId.Highlands, shots: [
      talk([{ speaker: 'Isla', text: 'A year ago a lady in grey rowed out to Eilean Mhor with a shard of red iron in her hand. The mist came the next morning.' }, { speaker: 'Isla', text: 'Now the stones have stopped singing, and things come up out of the loch.' }], 8),
    ] },
    reward: { shards: 800 },
  },
  {
    id: 'stones', act: 6, numeral: 'CHAPTER', title: 'The Singing Stones', zone: ZoneId.Highlands,
    synopsis: 'The Stones of Callan once sang the winter away. The Grey Lady silenced them and woke the Cailleach, the old winter hag, to stand guard in the circle.',
    intro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [stoneX - 40, 20, stoneZ - 40], to: [stoneX - 20, 10, stoneZ - 20], look: [stoneX, 3, stoneZ], lines: [{ speaker: 'Fergus the Piper', text: 'Thirteen stones, and not one of them with a voice left. I play to them every night. They do not answer.' }] },
      talk([{ speaker: 'Fergus the Piper', text: 'Find their song-stones and bring them home. Then deal with what sleeps in the middle.' }], 6),
    ] },
    steps: [
      { text: 'Talk to Fergus the Piper by the loch road', goal: { kind: 'talk', npc: 'fergus' } },
      { text: 'Return the song-stones to the Stones of Callan', goal: { kind: 'mission', id: 'h-stones' } },
      { text: 'Defeat the Cailleach, Winter Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [stoneX - 20, 6, stoneZ - 20], to: [stoneX - 12, 4, stoneZ - 12], look: [stoneX, 3, stoneZ], lines: [{ speaker: S, text: 'The circle hummed, then sang, and for a moment the mist drew back from the loch.' }, { speaker: 'Fergus the Piper', text: 'Look, the castle. For the first time in a year, you can see the castle.' }] },
    ] },
    reward: { shards: 850 },
  },
  {
    id: 'water-horse', act: 6, numeral: 'CHAPTER', title: 'The Water-Horse', zone: ZoneId.Highlands,
    synopsis: 'An Each-Uisge, a water-horse black as peat, drags travellers into Loch Dubh. Isla wants it gone before she will row anyone toward the castle.',
    intro: { zone: ZoneId.Highlands, shots: [
      talk([{ speaker: 'Isla', text: 'My father hunted the water-horse for twenty years. It took him in the end.' }, { speaker: 'Isla', text: 'Help me finish it, and help Dunmarrow hold its own walls. Then I will take you to the Grey Lady.' }], 8),
    ] },
    steps: [
      { text: 'Banish the Each-Uisge for Isla', goal: { kind: 'mission', id: 'h-kelpie' } },
      { text: 'Reclaim banner sites in the Highlands', goal: { kind: 'banners', count: 2 } },
      { text: 'Save townsfolk in a Dunmarrow rescue raid', goal: { kind: 'count', stat: 'saved', count: 4 } },
    ],
    outro: { zone: ZoneId.Highlands, shots: [
      talk([{ speaker: 'Isla', text: 'The loch is quiet. Thane Corrach holds the causeway to the castle with the Grey Lady’s men.' }, { speaker: 'Isla', text: 'He was our laird’s champion once. Now he guards her door.' }], 8),
    ] },
    reward: { shards: 900 },
  },
  {
    id: 'causeway', act: 6, numeral: 'CHAPTER', title: 'The Thane of the Causeway', zone: ZoneId.Highlands,
    synopsis: 'Thane Corrach and his masked guard hold the stone causeway to Eilean Mhor. No boat crosses the loch while he lives.',
    intro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [castX + 30, 10, castZ - 110], to: [castX + 14, 8, castZ - 90], look: [castX, 2, castZ - 70], lines: [{ speaker: 'Isla', text: 'There, on the shore end of the causeway. Corrach never sleeps, but his guards do.' }] },
      talk([{ speaker: 'Isla', text: 'Quietly, archer. If the Grey Lady hears the alarm, she will pull the mist over the whole loch.' }], 6),
    ] },
    steps: [
      { text: 'Reach hero level 17', goal: { kind: 'level', level: 17 } },
      { text: 'Perform silent takedowns on the Grey Lady’s guards', goal: { kind: 'count', stat: 'takedown', count: 4 } },
      { text: 'Assassinate Thane Corrach at the causeway', goal: { kind: 'assassinate', name: THANE, x: castX, z: castZ - 72, hp: 4.5, guards: 6 } },
    ],
    outro: { zone: ZoneId.Highlands, shots: [
      talk([{ speaker: THANE, text: 'You think she holds the nib? Fool. The nib holds her. It is writing her, the way it wrote Ashgrave.' }, { speaker: 'Isla', text: 'Then we take it off her before it finishes the sentence.' }], 8),
    ] },
    reward: { shards: 950 },
  },
  {
    id: 'grey-lady', act: 6, numeral: 'EPILOGUE', title: 'The Unwritten North', zone: ZoneId.Highlands,
    synopsis: 'On Eilean Mhor, Morwen the Grey Lady writes the mist with the last shard of the Red Quill. Cross the causeway and take the pen out of the world for good.',
    intro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [castX - 40, 30, castZ - 60], to: [castX - 20, 22, castZ - 30], look: [castX, 14, castZ], lines: [{ speaker: S, text: 'The mist rolled off the castle walls like ink off a page held upright.' }] },
      { dur: 6, from: [castX - 8, 3, castZ - 14], to: [castX - 5, 3, castZ - 9], look: [castX, 2, castZ], lines: [{ speaker: MOR, text: 'Ashgrave wrote with anger. I write with patience. Every mist I draw is a page you cannot read.' }, { speaker: MOR, text: 'Stay, archer. Be the last word in my margin.' }] },
      talk([{ speaker: 'Isla', text: 'The causeway is ours. Go, I will hold the shore.' }], 5),
    ] },
    steps: [
      { text: 'Hold the causeway shore against the mist', goal: { kind: 'trial', name: 'The Mist Rises', x: castX, z: castZ - 80, radius: 24, waves: [[10, 3, 2, 4], [10, 4, 3, 6], [8, 5, 4, 8], [6, 6, 6, 10], [0, 4, 8, 12]] } },
      { text: 'Cross the causeway to Eilean Mhor', goal: { kind: 'reach', x: castX, z: castZ, radius: 10 } },
      { text: 'Defeat Morwen, the Grey Lady', goal: { kind: 'assassinate', name: MOR, x: castX - 3, z: castZ - 3, hp: 10, guards: 6, boss: true } },
    ],
    outro: { zone: ZoneId.Highlands, shots: [
      { dur: 6, from: [castX - 8, 3, castZ - 14], to: [castX - 6, 5, castZ - 10], look: [castX, 1.5, castZ], lines: [{ speaker: MOR, text: 'It was so quiet… in the mist…' }, { speaker: 'Isla', text: 'Quiet is not the same as peace.' }] },
      { dur: 6, from: [castX + 120, 45, castZ - 90], to: [castX + 70, 30, castZ - 50], look: [castX, 10, castZ], lines: [{ speaker: S, text: 'The last shard of the Red Quill cracked in the archer’s hand, and the mist ran off the loch like a tide going home.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'The margin is blank again, truly blank. No one is writing it for us now.' }, { speaker: S, text: 'And so the scroll had room for more, and the archer picked up a brush.' }], 8),
    ] },
    reward: { shards: 1500, item: 'charm-lotus' },
  },
  // --- ACT VII · The Eastern Road: Yamato Province and the Joseon Valley ---------------------------
  {
    id: 'east', act: 7, numeral: 'CHAPTER', title: 'The Red Inkstone', zone: ZoneId.Yamato,
    synopsis: 'Every quill needs an inkstone. When Morwen fell, Rhea found the grain of the red ink in the shard, stone ground on stone, from somewhere far to the east, where the sun rises over painted roofs.',
    intro: { zone: ZoneId.Yamato, shots: [
      { dur: 6, from: [KYO.x - 120, 50, KYO.z + 110], to: [KYO.x - 70, 36, KYO.z + 70], look: [kyoPagodaX, 20, kyoPagodaZ], lines: [{ speaker: S, text: 'East of every map Hela had ever drawn, the scroll unrolled into cedar, rice and lacquer, and a city of a thousand roofs called Kyōhana.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'The quill is broken, but the ink was never made by the quill. It was ground, from a red inkstone, in the East.' }, { speaker: 'Archivist Rhea', text: 'Find the gatekeeper of Kyōhana. A woman named Tomoe wrote to me once, about ink that bleeds from castle walls.' }], 8),
    ] },
    steps: [
      { text: 'Travel to Yamato Province', goal: { kind: 'zone', zone: ZoneId.Yamato } },
      { text: 'Find the lantern city of Kyōhana', goal: { kind: 'reach', x: KYO.x, z: KYO.z, radius: KYO.r - 8 } },
      { text: 'Talk to Tomoe in the Kyōhana plaza', goal: { kind: 'talk', npc: 'tomoe' } },
      { text: 'Climb the Kyōhana Pagoda and synchronise', goal: { kind: 'viewpoint', name: 'Kyōhana Pagoda', x: kyoPagodaX, z: kyoPagodaZ } },
    ],
    outro: { zone: ZoneId.Yamato, shots: [
      talk([{ speaker: 'Tomoe', text: 'Lord Kurogane holds the White Heron Castle. Since winter, his ink-stone has never stopped grinding, and his walls weep red.' }, { speaker: 'Tomoe', text: 'Half the stone is his. The other half crossed the sea to Joseon, wrapped in a minister’s sleeve.' }], 8),
    ] },
    reward: { shards: 1000 },
  },
  {
    id: 'inari', act: 7, numeral: 'CHAPTER', title: 'A Thousand Gates', zone: ZoneId.Yamato,
    synopsis: 'Kurogane buys his servants cheap: a ronin with a debt, and a nine-tailed fox on Inari’s hill. Tomoe will not march on the castle until both are dealt with.',
    intro: { zone: ZoneId.Yamato, shots: [
      { dur: 6, from: [YAMATO.inari[0] + 50, 26, YAMATO.inari[1] + 60], to: [YAMATO.inari[0] + 26, 18, YAMATO.inari[1] + 34], look: [YAMATO.inari[0], 8, YAMATO.inari[1]], lines: [{ speaker: S, text: 'A thousand red gates climbed the hill of Inari, and something with nine tails ran through every one of them.' }] },
      talk([{ speaker: 'Tomoe', text: 'First the ronin on the castle road, he was my brother-in-arms once. Then the fox.' }, { speaker: 'Tomoe', text: 'A lord with no servants is just a man in a tall house.' }], 7),
    ] },
    steps: [
      { text: 'Stop the Quill’s ronin with Tomoe', goal: { kind: 'mission', id: 'y-ronin' } },
      { text: 'Banish the nine-tailed fox on the torii hill', goal: { kind: 'mission', id: 'y-kitsune' } },
      { text: 'Reclaim banner sites in Yamato', goal: { kind: 'banners', count: 2 } },
    ],
    outro: { zone: ZoneId.Yamato, shots: [
      talk([{ speaker: 'Tomoe', text: 'The fox spoke before it faded. Kurogane walks his courtyard alone at the hour of the ox, only his guards awake.' }], 6),
    ] },
    reward: { shards: 1050 },
  },
  {
    id: 'heron', act: 7, numeral: 'CHAPTER', title: 'The White Heron', zone: ZoneId.Yamato,
    synopsis: 'White Heron Castle rises over the paddies like a bird about to take flight. Inside its walls, Lord Kurogane grinds red ink by moonlight.',
    intro: { zone: ZoneId.Yamato, shots: [
      { dur: 6, from: [heronX - 70, 34, heronZ - 80], to: [heronX - 40, 28, heronZ - 50], look: [heronX, 26, heronZ], lines: [{ speaker: S, text: 'Five white storeys, five tiled roofs, and on the ridge two golden fish that had never once swum.' }] },
      talk([{ speaker: 'Tomoe', text: 'I serve no lord now, so I will tell you plainly: the honourable way is the front gate. The living way is over the wall.' }, { speaker: 'Tomoe', text: 'Take the living way, archer.' }], 7),
    ] },
    steps: [
      { text: 'Reach hero level 18', goal: { kind: 'level', level: 18 } },
      { text: 'Perform silent takedowns on Kurogane’s guards', goal: { kind: 'count', stat: 'takedown', count: 4 } },
      { text: 'Assassinate Lord Kurogane in the castle courtyard', goal: { kind: 'assassinate', name: KURO, x: heronX, z: heronZ - 19, hp: 5, guards: 6 } },
    ],
    outro: { zone: ZoneId.Yamato, shots: [
      talk([{ speaker: KURO, text: 'You split the stone, you split the ink… but Gwak holds the other half. In Hanyang the king signs whatever Gwak writes.' }, { speaker: 'Tomoe', text: 'Then the king will need a new minister.' }], 8),
    ] },
    reward: { shards: 1100, item: 'bow-kyo' },
  },
  {
    id: 'tengu', act: 7, numeral: 'CHAPTER', title: 'Storm over the Field of Swords', zone: ZoneId.Yamato,
    synopsis: 'With Kurogane fallen, his half of the inkstone cracked, and the storm it held broke loose. Ō-Tengu, a mountain goblin of wind and ink, has taken the old battlefield.',
    intro: { zone: ZoneId.Yamato, shots: [
      { dur: 6, from: [YAMATO.field[0] - 60, 30, YAMATO.field[1] - 70], to: [YAMATO.field[0] - 30, 20, YAMATO.field[1] - 40], look: [YAMATO.field[0], 6, YAMATO.field[1]], lines: [{ speaker: S, text: 'The banners on the Field of Swords stood up all at once, though there was no wind, and then there was nothing but wind.' }] },
      talk([{ speaker: 'Tomoe', text: 'Ō-Tengu. My grandmother said he taught swordsmen in the mountains. Now he teaches Yakshas.' }], 6),
    ] },
    steps: [
      { text: 'Finish missions in Yamato Province', goal: { kind: 'missions', zone: ZoneId.Yamato, count: 4 } },
      { text: 'Defeat Ō-Tengu, the Storm Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Yamato, shots: [
      talk([{ speaker: 'Tomoe', text: 'The storm is spent. The ship for Joseon sails from the lake at dawn, and my bow sails with you.' }, { speaker: S, text: 'Half of the red inkstone was dust. The other half was waiting across the water.' }], 8),
    ] },
    reward: { shards: 1150, item: 'charm-kyo' },
  },
  {
    id: 'hanyang', act: 7, numeral: 'CHAPTER', title: 'The Walled Capital', zone: ZoneId.Joseon,
    synopsis: 'Hanyang sits between its mountains like ink in a stone’s well. Its gates are kept by Seo-yeon, a royal archer who has watched the minister’s red seals multiply.',
    intro: { zone: ZoneId.Joseon, shots: [
      { dur: 6, from: [HAN.x + 120, 50, HAN.z + 110], to: [HAN.x + 70, 36, HAN.z + 70], look: [hanPagodaX, 20, hanPagodaZ], lines: [{ speaker: S, text: 'Across the sea, the valley of Joseon curled its roofs at the corners, as though every house were about to bow.' }] },
      talk([{ speaker: 'Tomoe', text: 'The palace archer, Seo-yeon. She answered Rhea’s letters too. Find her at the gate.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Joseon Valley', goal: { kind: 'zone', zone: ZoneId.Joseon } },
      { text: 'Find the walled capital of Hanyang', goal: { kind: 'reach', x: HAN.x, z: HAN.z, radius: HAN.r - 8 } },
      { text: 'Talk to Seo-yeon in the Hanyang plaza', goal: { kind: 'talk', npc: 'seoyeon' } },
      { text: 'Climb the Palsang Pagoda and synchronise', goal: { kind: 'viewpoint', name: 'Palsang Pagoda', x: hanPagodaX, z: hanPagodaZ } },
    ],
    outro: { zone: ZoneId.Joseon, shots: [
      talk([{ speaker: 'Seo-yeon', text: 'Minister Gwak keeps the king behind three gates and writes every edict himself, in red.' }, { speaker: 'Seo-yeon', text: 'The beacons on the mountains are how Joseon calls for help. He has had them all put out.' }], 8),
    ] },
    reward: { shards: 1200 },
  },
  {
    id: 'beacons', act: 7, numeral: 'CHAPTER', title: 'Beacon Fires', zone: ZoneId.Joseon,
    synopsis: 'Gwak’s bandits hold the eastern pass, a dokkaebi sinks the ferries, and Hanyang’s people fill his cages. Light the valley up again, one fire at a time.',
    intro: { zone: ZoneId.Joseon, shots: [
      { dur: 6, from: [JOSEON.fortress[0] - 80, 40, JOSEON.fortress[1] + 60], to: [JOSEON.fortress[0] - 50, 30, JOSEON.fortress[1] + 30], look: [JOSEON.fortress[0], 10, JOSEON.fortress[1]], lines: [{ speaker: S, text: 'On every ridge stood a beacon tower, and every one of them was cold.' }] },
      talk([{ speaker: 'Seo-yeon', text: 'Clear the pass, free the ferry, and open the cages. When the people see that, they will light the beacons themselves.' }], 6),
    ] },
    steps: [
      { text: 'Clear the bandit chief from the eastern pass', goal: { kind: 'mission', id: 'j-pass' } },
      { text: 'Banish the dokkaebi of the reeds', goal: { kind: 'mission', id: 'j-dokkaebi' } },
      { text: 'Save townsfolk in a Hanyang rescue raid', goal: { kind: 'count', stat: 'saved', count: 4 } },
    ],
    outro: { zone: ZoneId.Joseon, shots: [
      talk([{ speaker: 'Seo-yeon', text: 'Look, the first beacon is lit. Then the next ridge, and the next.' }, { speaker: 'Seo-yeon', text: 'Gwak will answer with iron. He has woken the fortress’s old guardian.' }], 8),
    ] },
    reward: { shards: 1250, item: 'charm-han' },
  },
  {
    id: 'iron-warden', act: 7, numeral: 'CHAPTER', title: 'The Iron Warden', zone: ZoneId.Joseon,
    synopsis: 'Bulgasari, the beast that eats iron and cannot be killed, was a children’s story. Gwak fed it red ink and the fortress gates, and now it stands in Hwaseong.',
    intro: { zone: ZoneId.Joseon, shots: [
      { dur: 6, from: [JOSEON.fortress[0] - 90, 36, JOSEON.fortress[1] - 40], to: [JOSEON.fortress[0] - 60, 26, JOSEON.fortress[1] - 20], look: [JOSEON.fortress[0], 8, JOSEON.fortress[1]], lines: [{ speaker: S, text: 'The great fortress of Hwaseong had been built to keep things out. Now it kept something in.' }] },
      talk([{ speaker: 'Seo-yeon', text: 'The story says Bulgasari cannot be killed. The story never met you.' }], 6),
    ] },
    steps: [
      { text: 'Reach hero level 19', goal: { kind: 'level', level: 19 } },
      { text: 'Reclaim banner sites in the Joseon Valley', goal: { kind: 'banners', count: 2 } },
      { text: 'Defeat Bulgasari, the Iron Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Joseon, shots: [
      talk([{ speaker: 'Seo-yeon', text: 'Every beacon in the valley is burning. Gwak has nowhere left to hide but the throne hall.' }, { speaker: 'Tomoe', text: 'Then we go in through the Gate of Light, together.' }], 8),
    ] },
    reward: { shards: 1300 },
  },
  {
    id: 'gwak', act: 7, numeral: 'EPILOGUE', title: 'The Gate of Light', zone: ZoneId.Joseon,
    synopsis: 'In Gyeongbok Palace, Minister Gwak grinds the last half of the red inkstone and writes edicts no one dares to read aloud. End the ink where it began.',
    intro: { zone: ZoneId.Joseon, shots: [
      { dur: 6, from: [palX + 60, 34, palZ - 120], to: [palX + 30, 22, palZ - 80], look: [palX, 10, palZ - 50], lines: [{ speaker: S, text: 'The beacons burned on every ridge, and their light fell on the Gate of Light, which had been shut for a year.' }] },
      { dur: 6, from: [palX - 8, 3, palZ - 26], to: [palX - 5, 3, palZ - 20], look: [palX, 2, palZ - 14], lines: [{ speaker: GWAK, text: 'Ashgrave wrote with anger, Morwen with patience. I write with law, archer, and the law has no ending.' }, { speaker: GWAK, text: 'Come in. The court is in session.' }] },
      talk([{ speaker: 'Seo-yeon', text: 'His guard will pour out of the gate. Hold them, and I will open the way.' }], 5),
    ] },
    steps: [
      { text: 'Hold the Gate of Light against Gwak’s guard', goal: { kind: 'trial', name: 'The Gate of Light', x: palX, z: palZ - 74, radius: 18, waves: [[10, 3, 2, 4], [10, 4, 3, 6], [8, 5, 4, 8], [6, 6, 6, 10], [0, 4, 8, 12]] } },
      { text: 'Enter the throne courtyard of Gyeongbok Palace', goal: { kind: 'reach', x: palX, z: palZ - 14, radius: 12 } },
      { text: 'Defeat Minister Gwak, keeper of the Red Inkstone', goal: { kind: 'assassinate', name: GWAK, x: palX, z: palZ - 14, hp: 11, guards: 6, boss: true } },
    ],
    outro: { zone: ZoneId.Joseon, shots: [
      { dur: 6, from: [palX - 8, 3, palZ - 26], to: [palX - 6, 5, palZ - 22], look: [palX, 1.5, palZ - 14], lines: [{ speaker: GWAK, text: 'Without the stone… who will write the law?' }, { speaker: 'Seo-yeon', text: 'Everyone. In black ink, where we can all read it.' }] },
      { dur: 6, from: [palX + 120, 50, palZ - 150], to: [palX + 70, 36, palZ - 90], look: [palX, 10, palZ], lines: [{ speaker: S, text: 'The red inkstone split into sand, and from Kyōhana to Hanyang the red ran out of every wall like rain off a tiled roof.' }] },
      talk([{ speaker: 'Tomoe', text: 'Two lands, one archer. Where will your road go next?' }, { speaker: S, text: 'And the archer, for once, did not answer, but dipped the brush in clear black ink, and kept walking east.' }], 8),
    ] },
    reward: { shards: 1800, item: 'bow-han' },
  },
  // --- ACT VIII · The Scribe's Past: the far provinces and the Margin -----------------------------
  {
    id: 'old-capital', act: 8, numeral: 'CHAPTER', title: 'The City of Tanks', zone: ZoneId.Anuradhapura,
    synopsis: 'With the red ink gone, Rhea found something under it in the oldest scrolls: the Scribe’s own early hand. The first city he ever drew was Anuradhapura, between its great tanks.',
    intro: { zone: ZoneId.Anuradhapura, shots: [
      { dur: 6, from: [ANU.x + 110, 50, ANU.z - 100], to: [ANU.x + 60, 34, ANU.z - 60], look: [ANU.x, 14, ANU.z], lines: [{ speaker: S, text: 'Before every other map, I drew one city, white domes, green water, and a tree that was already old.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'These lines are his earliest. If we want to know where the Blot came from, we start where he started.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Kingdom of Anuradhapura', goal: { kind: 'zone', zone: ZoneId.Anuradhapura } },
      { text: 'Find the royal city of Vijithapura', goal: { kind: 'reach', x: ANU.x, z: ANU.z, radius: ANU.r - 8 } },
      { text: 'Finish missions in Anuradhapura', goal: { kind: 'missions', zone: ZoneId.Anuradhapura, count: 2 } },
      { text: 'Defeat Riri Yaka, the Blood Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Anuradhapura, shots: [
      talk([{ speaker: 'Archivist Rhea', text: 'In the margin of his first page there are two names, side by side. One is yours.' }, { speaker: 'Archivist Rhea', text: 'The other is Akane.' }], 8),
    ] },
    reward: { shards: 1900 },
  },
  {
    id: 'paper-road', act: 8, numeral: 'CHAPTER', title: 'The Paper Road', zone: ZoneId.SilkRoad,
    synopsis: 'The Scribe learned to make paper on the Silk Road, from a family of mulberry-bark makers in Marakanda. The Red Quill wants that secret too.',
    intro: { zone: ZoneId.SilkRoad, shots: [
      { dur: 6, from: [SLK.x - 120, 50, SLK.z + 100], to: [SLK.x - 70, 34, SLK.z + 60], look: [SLK.x, 14, SLK.z], lines: [{ speaker: S, text: 'Paper came east to west along the road of silk, one caravan at a time, and so did I.' }] },
      talk([{ speaker: 'Aigerim', text: 'My eagle has seen a woman in red on the dunes, always a day ahead of you. She asks about the paper makers.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Silk Road', goal: { kind: 'zone', zone: ZoneId.SilkRoad } },
      { text: 'Talk to Aigerim the Falconer', goal: { kind: 'talk', npc: 'aigerim' } },
      { text: 'Walk Shirin and the secret of paper to the east gate', goal: { kind: 'mission', id: 's-paper' } },
      { text: 'Defeat Azhdaha, the Dune Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.SilkRoad, shots: [
      talk([{ speaker: 'Aigerim', text: 'Shirin says the Scribe stayed a whole winter. He came with two apprentices, and left with one.' }], 7),
    ] },
    reward: { shards: 1950 },
  },
  {
    id: 'churning', act: 8, numeral: 'CHAPTER', title: 'The Churning of the Sea', zone: ZoneId.Angkor,
    synopsis: 'On Angkor’s galleries, gods and demons pull a great serpent to churn the sea of milk. Chenda says one of the demons on the wall was drawn in red, and was not there last year.',
    intro: { zone: ZoneId.Angkor, shots: [
      { dur: 6, from: [KHM.x + 120, 50, KHM.z + 110], to: [KHM.x + 70, 34, KHM.z + 70], look: [KHM.x, 14, KHM.z], lines: [{ speaker: S, text: 'I carved my best work into stone, so that no one could rub it out. That was the year I stopped listening to anyone.' }] },
      talk([{ speaker: 'Chenda', text: 'Dance it with me, and you will see: the demons pull one way, the gods the other, and the sea gives up its treasures.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Angkor jungle', goal: { kind: 'zone', zone: ZoneId.Angkor } },
      { text: 'Talk to Chenda the Apsara', goal: { kind: 'talk', npc: 'chenda' } },
      { text: 'Follow the great hornbill over the temples', goal: { kind: 'mission', id: 'k-hornbill' } },
      { text: 'Defeat Kala Rahu, the Eclipse Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Angkor, shots: [
      talk([{ speaker: 'Chenda', text: 'The red demon on the wall has a bow. And under it, in the old script: the apprentice who was not chosen.' }], 7),
    ] },
    reward: { shards: 2000 },
  },
  {
    id: 'roof-of-world', act: 8, numeral: 'CHAPTER', title: 'The Roof of the World', zone: ZoneId.Himalaya,
    synopsis: 'Lama Karma keeps a scroll the Scribe left at the Great Chorten long ago, with a seal no one has dared to break. Something with a red mask walks round the chorten against the sun.',
    intro: { zone: ZoneId.Himalaya, shots: [
      { dur: 6, from: [HIM.x - 110, 60, HIM.z - 110], to: [HIM.x - 60, 40, HIM.z - 60], look: [HIM.x, 16, HIM.z], lines: [{ speaker: S, text: 'When I could no longer bear what I had done, I climbed until the air was too thin to argue with.' }] },
      talk([{ speaker: 'Karma', text: 'The seal will open for the one he chose. But first, the thing in the snow. It walks the wrong way, and the prayers unravel behind it.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the High Himalaya', goal: { kind: 'zone', zone: ZoneId.Himalaya } },
      { text: 'Talk to Lama Karma at the Great Chorten', goal: { kind: 'talk', npc: 'karma' } },
      { text: 'Follow the footprints in the snow', goal: { kind: 'mission', id: 'h2-migoi' } },
      { text: 'Reach hero level 22', goal: { kind: 'level', level: 22 } },
      { text: 'Defeat the Migoi, the Snow Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Himalaya, shots: [
      talk([{ speaker: 'Karma', text: 'The scroll says only this: I spilled the red ink myself, trying to write a world with no ending. Look for me in the margin.' }], 8),
    ] },
    reward: { shards: 2050, item: 'charm-sun' },
  },
  {
    id: 'margin-act', act: 8, numeral: 'CHAPTER', title: 'In the Margin', zone: ZoneId.Margin,
    synopsis: 'Past the edge of every map the world fades to pencil, and paper islands float above a blank page. The Scribe’s desk is still there, and so is the first blot.',
    intro: { zone: ZoneId.Margin, shots: [
      { dur: 6, from: [deskX + 80, 40, deskZ + 70], to: [deskX + 40, 22, deskZ + 36], look: [deskX, 4, deskZ], lines: [{ speaker: S, text: 'This is where I sat. This is where the red ink fell. I never cleaned it up; I only drew the world further and further away from it.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'The pencil lines are fading as we watch. Whatever he left unfinished is finishing itself, badly.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Margin', goal: { kind: 'zone', zone: ZoneId.Margin } },
      { text: 'Find the Scribe’s Desk on the blank page', goal: { kind: 'reach', x: deskX, z: deskZ, radius: 24 } },
      { text: 'Gather the loose pages of the floating library', goal: { kind: 'mission', id: 'mg-pages' } },
      { text: 'Hold the Blank Page as the Blot draws its Yakshas', goal: { kind: 'trial', name: 'The Blank Page', x: pageX, z: pageZ, radius: 20, waves: [[10, 3, 2, 3], [10, 4, 3, 5], [8, 5, 4, 7], [6, 6, 6, 9]] } },
    ],
    outro: { zone: ZoneId.Margin, shots: [
      talk([{ speaker: 'Akane', text: 'So you found his confession. He chose you because you would never ask him why.' }, { speaker: 'Akane', text: 'The Blot is waking. Go on, chosen one. Finish his page.' }], 8),
    ] },
    reward: { shards: 2100 },
  },
  {
    id: 'first-page', act: 8, numeral: 'EPILOGUE', title: 'The First Page', zone: ZoneId.Margin,
    synopsis: 'The first blot of red ink has risen off the desk as a Warden of its own. End it where the scroll began, and give the Scribe’s page its last line.',
    intro: { zone: ZoneId.Margin, shots: [
      { dur: 6, from: [pageX - 60, 30, pageZ - 60], to: [pageX - 30, 18, pageZ - 30], look: [pageX, 6, pageZ], lines: [{ speaker: S, text: 'Every story I ever wrote ran away from this spot. Here is where one finally runs toward it.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'No more trails to follow. Just the Blot, the page, and you.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Margin', goal: { kind: 'missions', zone: ZoneId.Margin, count: 3 } },
      { text: 'Defeat the Blot, the Margin Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Margin, shots: [
      { dur: 6, from: [deskX + 40, 20, deskZ + 30], to: [deskX + 20, 10, deskZ + 16], look: [deskX, 3, deskZ], lines: [{ speaker: S, text: 'The blot was gone. The desk was clean. For the first time in a hundred years, I had nothing left to hide from.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'He is not coming back to write the rest, is he?' }, { speaker: S, text: 'No. The rest belongs to whoever picks up the brush. I chose well, and I should have told her so, too.' }], 9),
    ] },
    reward: { shards: 2500, item: 'mat-ember' },
  },
  // --- Act IX: the Thousand Temples ---------------------------------------------------------------------
  {
    id: 'thousand-temples', act: 9, numeral: 'CHAPTER', title: 'The Thousand Temples', zone: ZoneId.Bagan,
    synopsis: 'A letter from Archivist Rhea: on the temple plain of Bagan, someone is copying the Scribe’s red ink onto the walls, and ogres in red lacquer masks have come out of the ruins.',
    intro: { zone: ZoneId.Bagan, shots: [
      { dur: 6, from: [anandaX + 120, 70, anandaZ - 120], to: [anandaX + 70, 40, anandaZ - 70], look: [anandaX, 14, anandaZ], lines: [{ speaker: 'Archivist Rhea', text: 'The Scribe’s page is finished. But someone in Bagan has found his recipe, and is writing with it.' }] },
      talk([{ speaker: 'Nanda', text: 'Every night something in a red lacquer mask walks Ananda’s corridors and scrapes the gold from the walls. It leaves red letters behind it.' }], 7),
    ] },
    steps: [
      { text: 'Travel to Bagan', goal: { kind: 'zone', zone: ZoneId.Bagan } },
      { text: 'Talk to Ashin Nanda at Ananda Temple', goal: { kind: 'talk', npc: 'nanda' } },
      { text: 'Hunt the masked ogre in Ananda’s corridors', goal: { kind: 'mission', id: 'bg-ananda' } },
      { text: 'Find the royal city of Arimaddana', goal: { kind: 'reach', x: ARI.x, z: ARI.z, radius: 40 } },
    ],
    outro: { zone: ZoneId.Bagan, shots: [
      talk([{ speaker: 'Nanda', text: 'The mask was lacquered in Myinkaba, but the red was not lacquer. It was his ink. Someone is making more masks.' }], 7),
    ] },
    reward: { shards: 2200, item: 'charm-lotus' },
  },
  {
    id: 'red-lacquer', act: 9, numeral: 'CHAPTER', title: 'Red Lacquer', zone: ZoneId.Bagan,
    synopsis: 'Daw Thiri of Myinkaba knows every lacquer recipe on the plain, and one that is not hers. The thirty-seven nats of Mount Popa remember every ink ever spilled, and someone wants them silenced.',
    intro: { zone: ZoneId.Bagan, shots: [
      talk([{ speaker: 'Daw Thiri', text: 'A stranger bought my best red and mixed something into it that smoked. He signed the bill “the Copyist”. Bring my bowls back and I will show you.' }], 7),
    ] },
    steps: [
      { text: 'Talk to Daw Thiri in Myinkaba', goal: { kind: 'talk', npc: 'thiri' } },
      { text: 'Recover the scattered lacquer bowls', goal: { kind: 'mission', id: 'bg-lacquer' } },
      { text: 'Walk Zaw the Nat Medium to Mount Popa', goal: { kind: 'mission', id: 'bg-popa' } },
      { text: 'Reach hero level 24', goal: { kind: 'level', level: 24 } },
      { text: 'Hold Shwezigon as the Copyist’s ogres come for its gold', goal: { kind: 'trial', name: 'The Golden Bell', x: shweX, z: shweZ - 22, radius: 16, waves: [[10, 3, 2, 3], [10, 4, 3, 5], [8, 5, 4, 7], [6, 6, 6, 9]] } },
    ],
    outro: { zone: ZoneId.Bagan, shots: [
      { dur: 6, from: [popaX + 50, 80, popaZ - 50], to: [popaX + 26, 66, popaZ - 26], look: [popaX, 54, popaZ], lines: [{ speaker: 'Zaw', text: 'The nats say the Copyist is no man at all. He is a page the Scribe tore out and threw away, a story that never got its last line.' }] },
      talk([{ speaker: COPY, text: 'Thrown away! Every temple on this plain will be written in red, and then they will read me.' }], 6),
    ] },
    reward: { shards: 2300, item: 'charm-elephant' },
  },
  {
    id: 'ogress-court', act: 9, numeral: 'CHAPTER', title: 'The Ogress’s Court', zone: ZoneId.Bagan,
    synopsis: 'The Copyist has written the old ogress of the stories back to life and given her his ink. Bilu Ma holds court among the ruined stupas in the north of the plain.',
    intro: { zone: ZoneId.Bagan, shots: [
      { dur: 6, from: [courtX - 70, 40, courtZ - 70], to: [courtX - 40, 24, courtZ - 40], look: [courtX, 4, courtZ], lines: [{ speaker: COPY, text: 'She was a story mothers told to keep children home after dark. I gave her my ink and now she is true.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Then finish his page for him. Not in red, in black.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in Bagan', goal: { kind: 'missions', zone: ZoneId.Bagan, count: 3 } },
      { text: 'Defeat Bilu Ma, the Ogress Warden', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Bagan, shots: [
      { dur: 6, from: [anandaX + 60, 30, anandaZ - 50], to: [anandaX + 34, 18, anandaZ - 30], look: [anandaX, 12, anandaZ], lines: [{ speaker: COPY, text: 'You wrote the end of me. It is… not a bad ending. Quieter than I hoped.' }] },
      talk([{ speaker: 'Nanda', text: 'The red letters are fading from the walls. By the next full moon the gilders will have the temples shining again.' }, { speaker: 'Archivist Rhea', text: 'Every torn-out page finds its way back eventually. I am glad this one found you.' }], 9),
    ] },
    reward: { shards: 2600, item: 'charm-sun' },
  },
  // --- Act X: Ravana's Kingdom ----------------------------------------------------------------------------
  {
    id: 'ravana-falls', act: 10, numeral: 'CHAPTER', title: 'The Falls of Ravana', zone: ZoneId.Lankapura,
    synopsis: 'A letter from Archivist Rhea: in the old kingdom of the Hela king, the legends are coming loose from the page. Someone has stolen the king’s ten faces and is wearing them.',
    intro: { zone: ZoneId.Lankapura, shots: [
      { dur: 6, from: [poolX + 90, 40, poolZ - 60], to: [poolX + 50, 26, poolZ - 30], look: [poolX - 30, 24, poolZ], lines: [{ speaker: 'Archivist Rhea', text: 'Every telling of this land has its king, healer, musician, builder of the flying chariot. Every telling but one, which has started to write over all the others.' }] },
      talk([{ speaker: 'Ruwan', text: 'At dusk something climbs out of the spray behind the falls, wearing a face carved in red ink. It is one of the king’s faces. I would know it anywhere.' }], 7),
    ] },
    steps: [
      { text: 'Travel to Ravana’s Kingdom', goal: { kind: 'zone', zone: ZoneId.Lankapura } },
      { text: 'Talk to Ruwan the Falls Keeper', goal: { kind: 'talk', npc: 'ruwan' } },
      { text: 'Banish the masked thing behind the falls', goal: { kind: 'mission', id: 'lp-falls' } },
      { text: 'Find Ravana Cave in the cliff', goal: { kind: 'reach', x: caveX + 22, z: caveZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.Lankapura, shots: [
      talk([{ speaker: 'Menaka', text: 'Look at the paintings. Someone has scratched out the king’s face in every one, ten times over. Whoever did it wanted the king to be only one thing.' }], 7),
    ] },
    reward: { shards: 2300, item: 'charm-lotus' },
  },
  {
    id: 'peacock-chariot', act: 10, numeral: 'CHAPTER', title: 'The Peacock Chariot', zone: ZoneId.Lankapura,
    synopsis: 'At Weragantota, the place where the aircraft landed, an old wright has mended the Dandu Monara, the peacock chariot of the stories. The red plain of Ussangoda can only be reached from the air.',
    intro: { zone: ZoneId.Lankapura, shots: [
      { dur: 6, from: [wgX + 40, 22, wgZ - 40], to: [wgX + 22, 12, wgZ - 22], look: [wgX, 2, wgZ], lines: [{ speaker: 'Vishva', text: 'A thousand years she has sat here, and I have spent forty of them on her wings. They say she flew on a word. I say she flies on balance, and a little stubbornness.' }] },
    ] },
    steps: [
      { text: 'Talk to Vishva the Wright at Weragantota', goal: { kind: 'talk', npc: 'vishva' } },
      { text: 'Fly the Dandu Monara through the rings', goal: { kind: 'mission', id: 'lp-monara' } },
      { text: 'Reach hero level 25', goal: { kind: 'level', level: 25 } },
      { text: 'Fly up to the red plain of Ussangoda', goal: { kind: 'reach', x: usX, z: usZ, radius: 30 } },
    ],
    outro: { zone: ZoneId.Lankapura, shots: [
      { dur: 6, from: [usX + 50, 50, usZ - 50], to: [usX + 26, 44, usZ - 26], look: [usX, 36, usZ], lines: [{ speaker: SHADOW, text: 'You fly his chariot as if it were yours. Nothing here is yours, archer. Soon nothing here will be his, either, only mine, and only one story.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'A shadow of the Scribe’s red ink, wearing stolen faces. It wants a land with one telling. Lands like that are very quiet, and very small.' }], 7),
    ] },
    reward: { shards: 2400, item: 'charm-feather' },
  },
  {
    id: 'grove-of-sorrow', act: 10, numeral: 'CHAPTER', title: 'The Grove of Sorrow', zone: ZoneId.Lankapura,
    synopsis: 'In Ashok Vatika the ashoka trees hold the sorrow of the old story in their blossom. The Shadow means to burn the grove, and with it the part of the tale where a captive waited, and was not forgotten.',
    intro: { zone: ZoneId.Lankapura, shots: [
      { dur: 6, from: [vatX - 40, 18, vatZ - 40], to: [vatX - 20, 10, vatZ - 22], look: [vatX, 4, vatZ], lines: [{ speaker: 'Padma', text: 'This grove remembers waiting. That is a kind of story too, archer, the kind that is easiest to burn.' }] },
    ] },
    steps: [
      { text: 'Talk to Padma in Ashok Vatika', goal: { kind: 'talk', npc: 'padma' } },
      { text: 'Gather the scattered ashoka blossoms', goal: { kind: 'mission', id: 'lp-grove' } },
      { text: 'Reach hero level 26', goal: { kind: 'level', level: 26 } },
      { text: 'Hold the grove as the Shadow’s Yakshas come to burn it', goal: { kind: 'trial', name: 'The Grove Besieged', x: vatX, z: vatZ - 18, radius: 16, waves: [[10, 3, 2, 3], [10, 4, 3, 5], [8, 5, 4, 7], [6, 6, 6, 9]] } },
    ],
    outro: { zone: ZoneId.Lankapura, shots: [
      talk([{ speaker: 'Padma', text: 'Not one tree lost. The blossoms are redder than ever, sorrow kept safe is not the same as sorrow forgotten.' }, { speaker: 'Kapurala Wijesinghe', text: 'The Shadow has gone north, to the old court. It is setting the ten faces on pillars, like trophies.' }], 9),
    ] },
    reward: { shards: 2500, item: 'charm-elephant' },
  },
  {
    id: 'ten-faces', act: 10, numeral: 'CHAPTER', title: 'The Ten-Faced Shadow', zone: ZoneId.Lankapura,
    synopsis: 'The Shadow holds court among ten pillars in the north, each crowned with one of the king’s faces. Take them back, and let every telling of the king be told again.',
    intro: { zone: ZoneId.Lankapura, shots: [
      { dur: 6, from: [tenX - 70, 40, tenZ - 70], to: [tenX - 40, 24, tenZ - 40], look: [tenX, 6, tenZ], lines: [{ speaker: SHADOW, text: 'Ten faces, and I chose the angriest for every one. Why should a king be a healer and a poet? A villain is so much easier to remember.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Then remember all of him. Every face back on its tower, archer.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in Ravana’s Kingdom', goal: { kind: 'missions', zone: ZoneId.Lankapura, count: 3 } },
      { text: 'Defeat the Ten-Faced Shadow', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Lankapura, shots: [
      { dur: 7, from: [triX + 60, 70, triZ - 60], to: [triX + 34, 56, triZ - 34], look: [triX, 50, triZ - 12], lines: [{ speaker: 'Kapurala Wijesinghe', text: 'Look, the tower. Ten tiers, and a lamp lit on every one. The healer, the musician, the builder, the scholar… all of him, as the old people tell it.' }] },
      talk([{ speaker: SHADOW, text: 'One story was so simple. Now there are ten, and they all disagree…' }, { speaker: 'Archivist Rhea', text: 'That is what a living land sounds like. Well done, archer. Rest, the island has more stories waiting.' }], 9),
    ] },
    reward: { shards: 2700, item: 'charm-sun' },
  },
  // --- Act XI: The Lantern Road ---------------------------------------------------------------------------
  {
    id: 'senkadagala', act: 11, numeral: 'CHAPTER', title: 'The Hill Capital', zone: ZoneId.Kandy,
    synopsis: 'Up in the hill country the lamps are going out. Every night more of them, from the tea lines to the temple walls, and in the morning there is soot on the stones in the shape of teeth.',
    intro: { zone: ZoneId.Kandy, shots: [
      { dur: 7, from: [lakeX - 60, 30, lakeZ - 50], to: [lakeX - 30, 20, lakeZ - 20], look: [toothX, 12, toothZ], lines: [{ speaker: 'Archivist Rhea', text: 'The last royal city of the island, archer: a lake, a temple with a golden roof, and a mountain the pilgrims climb by lantern light. Something up there is eating the light.' }] },
      talk([{ speaker: 'The Diyawadana Nilame', text: 'Three hundred lamps we light in the temple every night. Last night, by the third watch, forty were cold, and nobody had touched them.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Hill Country', goal: { kind: 'zone', zone: ZoneId.Kandy } },
      { text: 'Talk to the Diyawadana Nilame at the Temple of the Tooth', goal: { kind: 'talk', npc: 'nilame' } },
      { text: 'Cross the moat to the temple gate', goal: { kind: 'reach', x: toothX, z: toothZ - 26, radius: 10 } },
      { text: 'Hunt the lamp-eating Yaksha in the palace grounds', goal: { kind: 'mission', id: 'kd-palace' } },
    ],
    outro: { zone: ZoneId.Kandy, shots: [
      talk([{ speaker: 'Wijeratne of the Audience Hall', text: 'It was only a hound. Something bigger sends it, something that wants the Perahera dark. The procession goes round the lake in three nights.' }], 7),
    ] },
    reward: { shards: 2800, item: 'charm-lotus' },
  },
  {
    id: 'esala', act: 11, numeral: 'CHAPTER', title: 'The Night of the Perahera', zone: ZoneId.Kandy,
    synopsis: 'The Esala Perahera: whip crackers, fire dancers, drummers, a hundred dancers in silver and the tuskers strung with lamps. If the Lamp-Eater can put out the procession, it can put out the city.',
    intro: { zone: ZoneId.Kandy, shots: [
      { dur: 6, from: [toothX + 40, 16, toothZ - 70], to: [toothX + 18, 10, toothZ - 50], look: [toothX, 9, toothZ - 34], lines: [{ speaker: 'Ukku the Dance Master', text: 'Every step of the ves dance is a lamp, archer. Our feet keep the dark back. Tonight we will need every one of them.' }] },
    ] },
    steps: [
      { text: 'Talk to Ukku the Dance Master in Senkadagala', goal: { kind: 'talk', npc: 'ukku' } },
      { text: 'Escort the Esala Perahera round Kandy Lake', goal: { kind: 'mission', id: 'kd-perahera' } },
      { text: 'Reach hero level 27', goal: { kind: 'level', level: 27 } },
    ],
    outro: { zone: ZoneId.Kandy, shots: [
      { dur: 6, from: [lakeX + 70, 24, lakeZ - 40], to: [lakeX + 40, 16, lakeZ - 20], look: [lakeX, 6, lakeZ], lines: [{ speaker: LAMP, text: 'So many little lights, all walking in a circle. I can wait. The mountain has a longer road, and nobody walks it in a circle.' }] },
      talk([{ speaker: 'The Diyawadana Nilame', text: 'It means Sri Pada. The pilgrims climb all night to see the sun rise from the top. If the lantern road goes dark, they will fall.' }], 7),
    ] },
    reward: { shards: 2900, item: 'charm-elephant' },
  },
  {
    id: 'sri-pada', act: 11, numeral: 'CHAPTER', title: 'The Lantern Road', zone: ZoneId.Kandy,
    synopsis: 'Sri Pada, the holy mountain. All night the pilgrims climb its stairway by the light of the lanterns, to watch the sun come up out of a sea of cloud, and the peak throw its shadow across it.',
    intro: { zone: ZoneId.Kandy, shots: [
      { dur: 7, from: [peakX + 160, 60, peakZ - 160], to: [peakX + 110, 80, peakZ - 110], look: [peakX, 120, peakZ], lines: [{ speaker: 'Sudu Amma', text: 'Look at it, child, a necklace of lights all the way to the sky. Sixty seasons I have climbed it in the dark. You do not climb Sri Pada for the mountain. You climb it for the morning.' }] },
    ] },
    steps: [
      { text: 'Talk to Sudu Amma in Nallathanniya', goal: { kind: 'talk', npc: 'sudu-amma' } },
      { text: 'Climb the lantern road to the last rest halt', goal: { kind: 'reach', x: haltX, z: haltZ, radius: 10 } },
      { text: 'Watch the sun rise from the summit of Sri Pada', goal: { kind: 'count', stat: 'sunrise', count: 1 } },
    ],
    outro: { zone: ZoneId.Kandy, shots: [
      { dur: 7, from: [peakX + 30, 152, peakZ - 26], to: [peakX + 14, 150, peakZ - 12], look: [peakX - 200, 70, peakZ], lines: [{ speaker: 'Sudu Amma', text: 'There, the shadow of the mountain, lying on the clouds like a pointing finger. Every morning it points the same way. Today it points at the glade in the east, where the lamps never burn.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'A sunrise is the one light nobody can eat, archer. Now go and find what has been trying.' }], 6),
    ] },
    reward: { shards: 3000, item: 'charm-sun' },
  },
  {
    id: 'lamp-eater', act: 11, numeral: 'CHAPTER', title: 'The Lamp-Eater', zone: ZoneId.Kandy,
    synopsis: 'In the Lampless Glade every lamp stand is cold and dribbling ink. Andhakara, the Lamp-Eater, has swallowed a hill country’s worth of light and grown fat on it. Make it give the light back.',
    intro: { zone: ZoneId.Kandy, shots: [
      { dur: 6, from: [gladeX - 70, 40, gladeZ - 70], to: [gladeX - 40, 30, gladeZ - 40], look: [gladeX, 22, gladeZ], lines: [{ speaker: LAMP, text: 'Every lamp is a little story told against the dark. I have eaten ten thousand of them. Come closer, archer, let me see what you are burning.' }] },
    ] },
    steps: [
      { text: 'Finish missions in the Hill Country', goal: { kind: 'missions', zone: ZoneId.Kandy, count: 3 } },
      { text: 'Defeat Andhakara, the Lamp-Eater', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Kandy, shots: [
      { dur: 7, from: [toothX + 60, 30, toothZ - 80], to: [toothX + 30, 20, toothZ - 50], look: [toothX, 12, toothZ], lines: [{ speaker: 'The Diyawadana Nilame', text: 'Three hundred lamps, and not one cold. And look, up the mountain, all the way to the top.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Every light it swallowed, back where it belongs. The hill country will be telling this one by lamplight for a long time. Rest, archer, the south is calling.' }], 8),
    ] },
    reward: { shards: 3100, item: 'charm-feather' },
  },
  // --- Act XII: The Salt Witch ----------------------------------------------------------------------------
  {
    id: 'leopard-country', act: 12, numeral: 'CHAPTER', title: 'The Leopard Country', zone: ZoneId.Yala,
    synopsis: 'In the dry south the waterholes are turning to brine and the reef is going white. Rhea writes that something is salting the edge of the island, and salt is the one thing ink will not take to.',
    intro: { zone: ZoneId.Yala, shots: [
      { dur: 7, from: [lodgeX + 60, 30, lodgeZ - 40], to: [lodgeX + 30, 18, lodgeZ - 20], look: [sithX, 30, sithZ], lines: [{ speaker: 'Archivist Rhea', text: 'The south, archer: leopards on the rocks, elephants at the water, and a reef so bright it needs no ink at all. Someone is pouring salt on it. Salt keeps a page from rotting, and from ever being written on again.' }] },
      talk([{ speaker: 'Ranger Dissanayake', text: 'Every morning I count the park. Every morning the count is shorter. Not killed, archer, gone, as if the page they were drawn on had been scrubbed white.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Southern Shore', goal: { kind: 'zone', zone: ZoneId.Yala } },
      { text: 'Talk to Ranger Dissanayake at the safari lodge', goal: { kind: 'talk', npc: 'ranger' } },
      { text: 'Photograph the leopard country for the ranger', goal: { kind: 'mission', id: 'yl-safari' } },
      { text: 'Climb to the dagoba on top of Sithulpawwa', goal: { kind: 'reach', x: sithX, z: sithZ, radius: 9 } },
    ],
    outro: { zone: ZoneId.Yala, shots: [
      { dur: 7, from: [sithX + 30, 50, sithZ - 30], to: [sithX + 14, 44, sithZ - 14], look: [panX, 4, panZ], lines: [{ speaker: 'The Thero of Sithulpawwa', text: 'From up here you can see it: a white stain spreading from the salt pans in the south, a little further every night. Where it touches, the scrub stops growing and the tracks stop.' }] },
    ] },
    reward: { shards: 3200, item: 'charm-feather' },
  },
  {
    id: 'dry-waterholes', act: 12, numeral: 'CHAPTER', title: 'The Drying Waterholes', zone: ZoneId.Yala,
    synopsis: 'The big waterhole has gone brackish overnight and the herds will not drink. There are tracks round it that belong to no animal: long, dragging feet, and a crust of white wherever they stepped.',
    intro: { zone: ZoneId.Yala, shots: [
      { dur: 6, from: [holeX + 40, 14, holeZ - 30], to: [holeX + 22, 9, holeZ - 16], look: [holeX, 5, holeZ], lines: [{ speaker: 'Kumari the Tracker', text: 'Leopard, elephant, sambar, buffalo, I can read all of them. This one I cannot. It walks like something that has never had to find water, because it carries the sea with it.' }] },
    ] },
    steps: [
      { text: 'Talk to Kumari the Tracker at the waterhole', goal: { kind: 'talk', npc: 'kumari' } },
      { text: 'Banish the salt-crusted Yaksha at the waterhole', goal: { kind: 'mission', id: 'yl-waterhole' } },
      { text: 'Reach hero level 29', goal: { kind: 'level', level: 29 } },
    ],
    outro: { zone: ZoneId.Yala, shots: [
      { dur: 6, from: [holeX - 30, 16, holeZ + 30], to: [holeX - 16, 10, holeZ + 16], look: [holeX, 5, holeZ], lines: [{ speaker: SALT, text: 'Sweet water, sour water, it all goes back to the sea in the end. I only hurry it along. Come and look at my reef, archer, before it is finished, white as a fresh page.' }] },
      talk([{ speaker: 'Kumari the Tracker', text: 'The reef. She means Hikkaduwa, the coral garden. If the sea itself is going white, there will be nothing left for any of us.' }], 6),
    ] },
    reward: { shards: 3300, item: 'charm-elephant' },
  },
  {
    id: 'coral-garden', act: 12, numeral: 'CHAPTER', title: 'The Coral Garden', zone: ZoneId.Yala,
    synopsis: 'Off the southern beach the coral garden is losing its colour patch by patch, and the oysters are spitting out their pearls. Ayesha the diver will show you how to go under, and what lies out past the reef.',
    intro: { zone: ZoneId.Yala, shots: [
      { dur: 7, from: [reefX - 30, 10, reefZ - 30], to: [reefX - 14, 5, reefZ - 14], look: [reefX, 0, reefZ], lines: [{ speaker: 'Ayesha the Reef Diver', text: 'Take a breath, then crouch and let the sea have you. Down there the colours do not need anyone’s ink. That is exactly why she hates them.' }] },
    ] },
    steps: [
      { text: 'Talk to Ayesha the Reef Diver on the beach', goal: { kind: 'talk', npc: 'ayesha' } },
      { text: 'Dive for the pearls on the coral garden', goal: { kind: 'mission', id: 'yl-pearls' } },
      { text: 'Dive down to the wreck off Trincomalee', goal: { kind: 'count', stat: 'wreck', count: 1 } },
    ],
    outro: { zone: ZoneId.Yala, shots: [
      talk([{ speaker: 'Captain Fernando', text: 'You went down to her? Then you saw it, the salt crusted on her timbers, every one, like frost. It came from the south, from the pans. That is where the white begins.' }, { speaker: 'Archivist Rhea', text: 'Then that is where it ends, archer.' }], 9),
    ] },
    reward: { shards: 3400, item: 'charm-lotus' },
  },
  {
    id: 'salt-witch', act: 12, numeral: 'CHAPTER', title: 'The Salt Witch', zone: ZoneId.Yala,
    synopsis: 'On the salt pans of the south, Lunu Yakinni rakes the island’s colour into white heaps. Every waterhole she salts and every reef she bleaches is a page she wants blank. Make her give the colour back.',
    intro: { zone: ZoneId.Yala, shots: [
      { dur: 6, from: [panX - 70, 30, panZ - 70], to: [panX - 40, 18, panZ - 40], look: [panX, 4, panZ], lines: [{ speaker: SALT, text: 'Everything your Scribe ever wrote, I could preserve. Salted, it would never fade, never rot, never change again. Is that not what every writer wants, archer? A page that stays exactly as it is?' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'No. A page that stays exactly as it is, is a page nobody reads. Take her colour back.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions on the Southern Shore', goal: { kind: 'missions', zone: ZoneId.Yala, count: 3 } },
      { text: 'Defeat Lunu Yakinni, the Salt Witch', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Yala, shots: [
      { dur: 7, from: [reefX - 40, 14, reefZ - 40], to: [reefX - 20, 6, reefZ - 20], look: [reefX, 0, reefZ], lines: [{ speaker: 'Ayesha the Reef Diver', text: 'The white patch on the reef, it is pink again at the edges. Coral grows slowly, archer, but it grows. And the turtles never left.' }] },
      talk([{ speaker: SALT, text: 'Fade, then. Rot, then. Change… and see how you like it.' }, { speaker: 'Archivist Rhea', text: 'We like it very much. Well done, archer, the whole island, from the mountains to the reef, is written in its own colours again.' }], 9),
    ] },
    reward: { shards: 3500, item: 'charm-sun' },
  },
  // --- Act XIII: The Middle Kingdom ----------------------------------------------------------------------
  {
    id: 'li-river', act: 13, numeral: 'CHAPTER', title: 'The Li River', zone: ZoneId.China,
    synopsis: 'Far to the north-east, where the Silk Road ends, the Li River is forgetting itself: its karst peaks blur a little more every night, as if someone were washing the ink off the most painted landscape in the world.',
    intro: { zone: ZoneId.China, shots: [
      { dur: 7, from: [raftX + 60, 30, raftZ - 60], to: [raftX + 30, 16, raftZ - 30], look: [-315, 40, 90], lines: [{ speaker: 'Archivist Rhea', text: 'The Middle Kingdom, archer. Every painter for two thousand years has drawn these peaks, and every one of them is fading. Someone is washing the most painted country in the world back to a blank page.' }] },
      talk([{ speaker: 'Boatman Huang', text: 'I have poled this river since I was a boy. Last night I could not find the Nine Horses on the cliff. They have been there since before my grandfather. Now, wet stone.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Middle Kingdom', goal: { kind: 'zone', zone: ZoneId.China } },
      { text: 'Talk to Boatman Huang on the Li River', goal: { kind: 'talk', npc: 'huang' } },
      { text: 'Photograph the Li River for the boatman', goal: { kind: 'mission', id: 'cn-karsts' } },
      { text: 'Climb to the temple above the Giant Buddha', goal: { kind: 'reach', x: buddhaX + 6, z: buddhaZ, radius: 9 } },
    ],
    outro: { zone: ZoneId.China, shots: [
      { dur: 7, from: [buddhaX - 50, 30, buddhaZ - 30], to: [buddhaX - 34, 24, buddhaZ - 14], look: [buddhaX - 20, 18, buddhaZ], lines: [{ speaker: 'Sister Jing', text: 'He has sat here for twelve hundred years, and this morning there was ink on his cheek, running down like a tear. Whatever is washing the river away is not afraid of him.' }] },
    ] },
    reward: { shards: 3600, item: 'charm-feather' },
  },
  {
    id: 'silent-army', act: 13, numeral: 'CHAPTER', title: 'The Silent Army', zone: ZoneId.China,
    synopsis: 'Below the Lishan mound the First Emperor’s clay army has stood for two thousand years. Now the soldiers are turning their heads, and the old keeper swears he heard them march.',
    intro: { zone: ZoneId.China, shots: [
      { dur: 6, from: [pitX - 50, 16, pitZ - 40], to: [pitX - 28, 10, pitZ - 22], look: [pitX, 3, pitZ], lines: [{ speaker: 'Keeper Wu of the Clay Army', text: 'Eight thousand faces, and I know every one. Three of them looked at me this morning. Clay does not look at anyone, archer. Something is wearing them.' }] },
    ] },
    steps: [
      { text: 'Talk to Keeper Wu at the pit', goal: { kind: 'talk', npc: 'wu' } },
      { text: 'Banish the clay-cracked Yakshas in the pit', goal: { kind: 'mission', id: 'cn-pits' } },
      { text: 'Reach hero level 31', goal: { kind: 'level', level: 31 } },
    ],
    outro: { zone: ZoneId.China, shots: [
      { dur: 6, from: [pitX + 40, 14, pitZ + 30], to: [pitX + 22, 9, pitZ + 16], look: [pitX, 3, pitZ], lines: [{ speaker: NIAN, text: 'Every year at the turning of the year I come down from the mountain, and every year they drive me back with red paper and noise. This year there will be no red, little archer. I have taken it all.' }] },
      talk([{ speaker: 'Keeper Wu of the Clay Army', text: 'Nian. The beast of the old year. My grandmother hung red on the door to keep it away. If it has taken the red, then nothing keeps it out.' }], 6),
    ] },
    reward: { shards: 3700, item: 'charm-tusk' },
  },
  {
    id: 'cloud-sea', act: 13, numeral: 'CHAPTER', title: 'The Sea of Cloud', zone: ZoneId.China,
    synopsis: 'On the Yellow Mountain the welcoming pine has been robbed of its cones, and the sea of cloud that painters leave as empty paper is creeping down into the valleys, swallowing every colour it touches.',
    intro: { zone: ZoneId.China, shots: [
      { dur: 7, from: [huangX - 80, 60, huangZ - 80], to: [huangX - 40, 70, huangZ - 40], look: [huangX, 64, huangZ], lines: [{ speaker: 'Abbot Huiming', text: 'The painters leave half the paper empty and call it cloud. But now the cloud is leaving the paper. It is coming down the mountain, and where it passes there is nothing left to paint.' }] },
    ] },
    steps: [
      { text: 'Talk to Abbot Huiming below the summit', goal: { kind: 'talk', npc: 'huiming' } },
      { text: 'Recover the pine cones on the Yellow Mountain', goal: { kind: 'mission', id: 'cn-pines' } },
      { text: 'Climb to the pavilion on the summit of the Yellow Mountain', goal: { kind: 'reach', x: huangX, z: huangZ, radius: 8 } },
    ],
    outro: { zone: ZoneId.China, shots: [
      talk([{ speaker: 'Abbot Huiming', text: 'From here you can see where the cloud is coming from: the old court in the north, where the village used to set off the New Year firecrackers. There is no red there any more. Only the beast.' }, { speaker: 'Archivist Rhea', text: 'Then we bring the red back, archer.' }], 9),
    ] },
    reward: { shards: 3800, item: 'charm-lotus' },
  },
  {
    id: 'nian', act: 13, numeral: 'CHAPTER', title: 'Nian', zone: ZoneId.China,
    synopsis: 'In the Firecracker Court Nian waits with every red lantern of the Middle Kingdom heaped under its claws. It fears three things, noise, fire and the colour red. Bring all three.',
    intro: { zone: ZoneId.China, shots: [
      { dur: 6, from: [firecrackerX - 70, 30, firecrackerZ - 70], to: [firecrackerX - 40, 18, firecrackerZ - 40], look: [firecrackerX, 6, firecrackerZ], lines: [{ speaker: NIAN, text: 'Without red the year never turns. No new year, no new page, just this one, forever, slowly washing white. Is that not peaceful, archer? Nothing will ever be written over again.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Then let us make some noise.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Middle Kingdom', goal: { kind: 'missions', zone: ZoneId.China, count: 3 } },
      { text: 'Defeat Nian, the New Year Beast', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.China, shots: [
      { dur: 7, from: [raftX + 40, 18, raftZ - 40], to: [raftX + 20, 10, raftZ - 20], look: [-315, 40, 90], lines: [{ speaker: 'Boatman Huang', text: 'There, the Nine Horses on the cliff, every one, sharp as the day they were painted. And listen: firecrackers in Yangshuo. Somebody has found the red.' }] },
      talk([{ speaker: NIAN, text: 'Next year, then. And the year after that. I am very patient.' }, { speaker: 'Archivist Rhea', text: 'So are we. Happy new year, archer, the whole Middle Kingdom is written in its own colours again.' }], 9),
    ] },
    reward: { shards: 3900, item: 'charm-sun' },
  },
  // --- Act XIV: The Deathless ----------------------------------------------------------------------------
  {
    id: 'birch-woods', act: 14, numeral: 'CHAPTER', title: 'The Birch Woods', zone: ZoneId.Rus,
    synopsis: 'North of the steppe the birch woods are losing their paths: roads that were there at dusk are gone by morning, and the silver domes of the island church on Lake Svetloyar grow fainter in the mist.',
    intro: { zone: ZoneId.Rus, shots: [
      { dur: 7, from: [kizhiX + 90, 26, kizhiZ - 60], to: [kizhiX + 50, 16, kizhiZ - 30], look: [kizhiX, 14, kizhiZ], lines: [{ speaker: 'Archivist Rhea', text: 'The Birch Kingdom, archer. Every story my grandmother told me started here, the hut on hen’s legs, the drowned city, the man who could not die. And the stories are going quiet.' }] },
      talk([{ speaker: 'Ferryman Grigory', text: 'Forty years I have rowed to the island, and this morning I nearly missed it. The church was there, and then it was mist, and then it was there again.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Birch Kingdom', goal: { kind: 'zone', zone: ZoneId.Rus } },
      { text: 'Talk to Ferryman Grigory at the jetty', goal: { kind: 'talk', npc: 'grigory' } },
      { text: 'Photograph the island church for the ferryman', goal: { kind: 'mission', id: 'ru-kizhi' } },
      { text: 'Cross the lake to the church on Kizhi', goal: { kind: 'reach', x: kizhiX + 10, z: kizhiZ, radius: 12 } },
    ],
    outro: { zone: ZoneId.Rus, shots: [
      { dur: 7, from: [kitezhX + 40, 8, kitezhZ - 40], to: [kitezhX + 22, 4, kitezhZ - 22], look: [kitezhX, -2, kitezhZ], lines: [{ speaker: 'Fedot the Bell-Ringer', text: 'Hush, do you hear it? Under the water. The bells of Kitezh. They have not rung like that since the khan came. Something is waking the drowned city.' }] },
    ] },
    reward: { shards: 4000, item: 'charm-feather' },
  },
  {
    id: 'baba-yaga', act: 14, numeral: 'CHAPTER', title: 'Baba Yaga', zone: ZoneId.Rus,
    synopsis: 'Deep in the wood the hut on hen’s legs has stopped turning, and its fence of bones is full of Yakshas wearing the skulls as masks. Old Marfa says Baba Yaga never lets anyone in, or out.',
    intro: { zone: ZoneId.Rus, shots: [
      { dur: 6, from: [hutX - 46, 14, hutZ - 36], to: [hutX - 26, 9, hutZ - 20], look: [hutX, 5, hutZ], lines: [{ speaker: 'Old Marfa the Herbwife', text: 'Her fence lights up at dusk, a skull on every post. Last night every skull was looking the wrong way, at the hut, not at the road. Something has frightened Baba Yaga, archer. I did not know anything could.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Marfa at the edge of the wood', goal: { kind: 'talk', npc: 'marfa' } },
      { text: 'Banish the Yakshas at Baba Yaga’s fence', goal: { kind: 'mission', id: 'ru-hut' } },
      { text: 'Reach hero level 33', goal: { kind: 'level', level: 33 } },
    ],
    outro: { zone: ZoneId.Rus, shots: [
      { dur: 6, from: [hutX + 40, 12, hutZ + 30], to: [hutX + 22, 8, hutZ + 16], look: [hutX, 5, hutZ], lines: [{ speaker: KOSCHEI, text: 'The old witch was always fond of you heroes. She hid my death from me for a thousand years. Now I have her fence and her wood, and soon I will have the needle back.' }] },
      talk([{ speaker: 'Old Marfa the Herbwife', text: 'Koschei. The Deathless. His death is hidden in a needle, in an egg, in a duck, in a hare, in an iron chest up the oak on Buyan. If he finds it first, no one will ever be able to end him.' }], 7),
    ] },
    reward: { shards: 4100, item: 'charm-tusk' },
  },
  {
    id: 'kitezh', act: 14, numeral: 'CHAPTER', title: 'The Bells of Kitezh', zone: ZoneId.Rus,
    synopsis: 'Drowned Kitezh rings out of tune beneath Lake Svetloyar. Its bells have been torn loose, and only the bells can show the way to the oak on Buyan before Koschei reaches it.',
    intro: { zone: ZoneId.Rus, shots: [
      { dur: 7, from: [kitezhX + 60, 18, kitezhZ - 50], to: [kitezhX + 30, 8, kitezhZ - 26], look: [kitezhX, -3, kitezhZ], lines: [{ speaker: 'Fedot the Bell-Ringer', text: 'When Kitezh sank, its bells went down ringing. They say only the pure in heart can hear them. I am not pure in heart, archer, but I can hear these, and they are calling for help.' }] },
    ] },
    steps: [
      { text: 'Talk to Fedot the Bell-Ringer on the shore', goal: { kind: 'talk', npc: 'fedot' } },
      { text: 'Dive for the bells of Kitezh in the lake', goal: { kind: 'mission', id: 'ru-bells' } },
      { text: 'Climb to the great oak on the hill of Buyan', goal: { kind: 'reach', x: oakX + 6, z: oakZ - 6, radius: 10 } },
    ],
    outro: { zone: ZoneId.Rus, shots: [
      talk([{ speaker: 'Archivist Rhea', text: 'The chest is still here, hanging in the oak. He has not found it.' }, { speaker: 'Fedot the Bell-Ringer', text: 'But the chain is cut through at the top. Someone has been climbing.' }, { speaker: 'Archivist Rhea', text: 'Then we go to him first, archer, to his court, before he comes back for it.' }], 10),
    ] },
    reward: { shards: 4200, item: 'charm-lotus' },
  },
  {
    id: 'koschei', act: 14, numeral: 'CHAPTER', title: 'Koschei the Deathless', zone: ZoneId.Rus,
    synopsis: 'In his court of iron cages Koschei waits for the hero who will bring him the chest from the oak. He cannot die while his death is hidden, so the archer must carry his death to him.',
    intro: { zone: ZoneId.Rus, shots: [
      { dur: 6, from: [koscheiX - 70, 30, koscheiZ - 70], to: [koscheiX - 40, 18, koscheiZ - 40], look: [koscheiX, 6, koscheiZ], lines: [{ speaker: KOSCHEI, text: 'Bring me the chest, little archer. Inside it is the only thing in the world that can end me, and the only thing I fear. Open it here, in front of me. I want to watch.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Then we open it. Carefully.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Birch Kingdom', goal: { kind: 'missions', zone: ZoneId.Rus, count: 3 } },
      { text: 'Defeat Koschei the Deathless', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Rus, shots: [
      { dur: 7, from: [jettyX - 20, 14, jettyZ - 40], to: [jettyX - 40, 8, jettyZ - 20], look: [kizhiX, 14, kizhiZ], lines: [{ speaker: 'Ferryman Grigory', text: 'The church! Every dome as clear as glass, and the bells of Kitezh ringing in tune under the boat. The woods have their paths back, archer.' }] },
      talk([{ speaker: KOSCHEI, text: 'A needle. All this for a needle. Break it, then, and see how many stories still need a villain.' }, { speaker: 'Archivist Rhea', text: 'Plenty. But not you. The Birch Kingdom is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 4300, item: 'charm-sun' },
  },
  // --- Act XV: The Great Serpent -------------------------------------------------------------------------
  {
    id: 'two-rivers', act: 15, numeral: 'CHAPTER', title: 'Two Rivers', zone: ZoneId.Amazon,
    synopsis: 'Far across the ocean, where the Rio Negro meets the Amazon, two rivers have run side by side for a thousand miles without mixing, and now the black water is bleeding into the brown, and the forest’s colours are running with it.',
    intro: { zone: ZoneId.Amazon, shots: [
      { dur: 7, from: [meetX - 70, 26, meetZ - 70], to: [meetX - 30, 12, meetZ - 36], look: [meetX + 20, 0, meetZ], lines: [{ speaker: 'Archivist Rhea', text: 'The Green Sea, archer. Half the colours in the world grow here, and the river is carrying them away. Look at the water, even the two rivers are forgetting which one they are.' }] },
      talk([{ speaker: 'Captain Raimundo', text: 'Forty years I have steered between the black water and the brown. They never touched, the line was as sharp as a knife. Last night it blurred, and the river dolphins went quiet.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Green Sea', goal: { kind: 'zone', zone: ZoneId.Amazon } },
      { text: 'Talk to Captain Raimundo on the riverbank', goal: { kind: 'talk', npc: 'raimundo' } },
      { text: 'Photograph the river for the captain', goal: { kind: 'mission', id: 'am-meeting' } },
      { text: 'Cross the plank bridge to the north bank', goal: { kind: 'reach', x: AMAZON.bridgeX, z: northBankZ, radius: 10 } },
    ],
    outro: { zone: ZoneId.Amazon, shots: [
      { dur: 7, from: [kapokX + 40, 40, kapokZ - 40], to: [kapokX + 20, 34, kapokZ - 20], look: [kapokX, 30, kapokZ], lines: [{ speaker: 'Dona Iracema', text: 'You crossed my river, archer. Good. Now look up at my kapok, something is living in the canopy that was not there yesterday, and every parrot has gone.' }] },
    ] },
    reward: { shards: 4400, item: 'charm-feather' },
  },
  {
    id: 'kapok', act: 15, numeral: 'CHAPTER', title: 'The Kapok Tree', zone: ZoneId.Amazon,
    synopsis: 'The giant kapok is the oldest tree in the forest, and its crown is full of Yakshas tearing down the lianas the monkeys use as roads. Dona Iracema says the forest will not forgive whoever lets it fall.',
    intro: { zone: ZoneId.Amazon, shots: [
      { dur: 6, from: [kapokX - 46, 14, kapokZ - 36], to: [kapokX - 26, 22, kapokZ - 20], look: [kapokX, 26, kapokZ], lines: [{ speaker: 'Dona Iracema', text: 'Fifty years I have climbed this tree at dawn. This morning the stair was running with ink, and something up in the crown was singing in a voice like the river.' }] },
    ] },
    steps: [
      { text: 'Talk to Dona Iracema at the kapok', goal: { kind: 'talk', npc: 'iracema' } },
      { text: 'Banish the Yakshas in the kapok’s canopy', goal: { kind: 'mission', id: 'am-kapok' } },
      { text: 'Reach hero level 35', goal: { kind: 'level', level: 35 } },
    ],
    outro: { zone: ZoneId.Amazon, shots: [
      { dur: 6, from: [meetX + 40, 10, meetZ - 40], to: [meetX + 20, 4, meetZ - 20], look: [meetX, -1, meetZ], lines: [{ speaker: BOIUNA, text: 'The river was here before your forest, little archer, and it will be here after. Every colour that falls into it is mine. I am only taking back what the rain lent the trees.' }] },
      talk([{ speaker: 'Dona Iracema', text: 'Boiúna. The great serpent of the river. My grandmother said she sleeps under the riverbed, and that her eyes are the lights the fishermen follow to drown.' }], 7),
    ] },
    reward: { shards: 4500, item: 'charm-tusk' },
  },
  {
    id: 'tepui', act: 15, numeral: 'CHAPTER', title: 'The Lost World', zone: ZoneId.Amazon,
    synopsis: 'On top of the tepui grow orchids found nowhere else on earth, and from up there you can see where the serpent sleeps. Professor Bento has been waiting at the foot of the cliff for someone brave enough to climb.',
    intro: { zone: ZoneId.Amazon, shots: [
      { dur: 7, from: [tepuiX - 120, 50, tepuiZ - 120], to: [tepuiX - 80, 70, tepuiZ - 80], look: [tepuiX, 70, tepuiZ], lines: [{ speaker: 'Professor Bento', text: 'Up there is a garden older than the river, orchids that have never seen a human face. If the serpent drinks their colour too, there will be nothing left to remember them by. Will you climb? I will hold the ladder.' }] },
    ] },
    steps: [
      { text: 'Talk to Professor Bento at the foot of the tepui', goal: { kind: 'talk', npc: 'bento' } },
      { text: 'Gather the orchids on top of the tepui', goal: { kind: 'mission', id: 'am-orchids' } },
      { text: 'Climb to the cairn on top of the tepui', goal: { kind: 'reach', x: tepuiX, z: tepuiZ, radius: 8 } },
    ],
    outro: { zone: ZoneId.Amazon, shots: [
      talk([{ speaker: 'Professor Bento', text: 'There, look north, where the river bends. Every fisherman’s light in the Amazon is gathered on that sandbar, and not one of them is a fisherman.' }, { speaker: 'Archivist Rhea', text: 'Then that is where she is, archer.' }], 9),
    ] },
    reward: { shards: 4600, item: 'charm-lotus' },
  },
  {
    id: 'boiuna', act: 15, numeral: 'CHAPTER', title: 'Boiúna', zone: ZoneId.Amazon,
    synopsis: 'On the sandbar where the river bends, Boiúna has gathered every stolen colour of the forest in her coils. To make her give them back, the archer must face the river itself.',
    intro: { zone: ZoneId.Amazon, shots: [
      { dur: 6, from: [beachX - 70, 30, beachZ - 70], to: [beachX - 40, 16, beachZ - 40], look: [beachX, 4, beachZ], lines: [{ speaker: BOIUNA, text: 'Look at me, little archer. Every green leaf, every red macaw, every golden frog, all of it, here in my coils. Is it not beautiful? Why should the forest keep it when the river can hold it all?' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Because it was never yours to hold.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Green Sea', goal: { kind: 'missions', zone: ZoneId.Amazon, count: 3 } },
      { text: 'Defeat Boiúna, the Great Serpent', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Amazon, shots: [
      { dur: 7, from: [meetX - 50, 16, meetZ - 50], to: [meetX - 26, 8, meetZ - 26], look: [meetX + 20, 0, meetZ], lines: [{ speaker: 'Captain Raimundo', text: 'The line is back, black water and brown, sharp as a knife, all the way to the sea. And listen: the river dolphins are laughing again.' }] },
      talk([{ speaker: BOIUNA, text: 'Rain falls, archer. Leaves fall. Sooner or later every colour comes down to the river.' }, { speaker: 'Archivist Rhea', text: 'And the forest grows them again. That is the whole trick. The Green Sea is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 4700, item: 'bow-am' },
  },
  // --- Act XVI: The Siren --------------------------------------------------------------------------------
  {
    id: 'toll-castle', act: 16, numeral: 'CHAPTER', title: 'The Toll Castle', zone: ZoneId.Rhine,
    synopsis: 'Back across the sea, on the Rhine, the castles along the river are fading like old prints and the boatmen have stopped singing. Someone is collecting a toll from the whole land, and the toll is colour.',
    intro: { zone: ZoneId.Rhine, shots: [
      { dur: 7, from: [pfalzX + 60, 24, pfalzZ - 60], to: [pfalzX + 30, 12, pfalzZ - 30], look: [pfalzX, 8, pfalzZ], lines: [{ speaker: 'Archivist Rhea', text: 'The Rhineland, archer. A river of castles, every one of them painted by someone who loved it. And every one of them is going grey, one stone at a time.' }] },
      talk([{ speaker: 'Skipper Anneliese', text: 'Thirty years on this ferry, and I have never seen the river so quiet. No birds. No barges. And last night, from up on the rock, singing.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Rhineland', goal: { kind: 'zone', zone: ZoneId.Rhine } },
      { text: 'Talk to Skipper Anneliese at the ferry', goal: { kind: 'talk', npc: 'anneliese' } },
      { text: 'Photograph the Rhine for the skipper', goal: { kind: 'mission', id: 'rh-photo' } },
      { text: 'Reach the Pfalz on its island', goal: { kind: 'reach', x: pfalzX, z: pfalzZ, radius: 9 } },
    ],
    outro: { zone: ZoneId.Rhine, shots: [
      { dur: 7, from: [loreX + 60, 40, loreZ - 50], to: [loreX + 30, 36, loreZ - 20], look: [loreX, 32, loreZ], lines: [{ speaker: LORELEI, text: 'Row on, little archer. Everyone pays the toll on my river sooner or later. The boatmen pay with their boats. The castles pay with their colours. What will you pay with?' }] },
      talk([{ speaker: 'Skipper Anneliese', text: 'The Lorelei. My grandmother said she was only a story to keep boys from showing off on the rocks. My grandmother never heard her sing.' }], 7),
    ] },
    reward: { shards: 4800, item: 'charm-feather' },
  },
  {
    id: 'gingerbread', act: 16, numeral: 'CHAPTER', title: 'The Gingerbread House', zone: ZoneId.Rhine,
    synopsis: 'Deep in the Black Forest the chimney of the old gingerbread house is smoking again, and Yakshas are licking the icing off its walls. Old Gretel knows that house better than anyone alive.',
    intro: { zone: ZoneId.Rhine, shots: [
      { dur: 6, from: [witchX - 30, 10, witchZ - 30], to: [witchX - 16, 6, witchZ - 18], look: [witchX, 4, witchZ], lines: [{ speaker: 'Old Gretel', text: 'Seventy years since my brother and I pushed her into her own oven. I thought that was the end of it. But sweets do not go stale in this forest, archer, and neither do witches.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Gretel in the forest', goal: { kind: 'talk', npc: 'gretel' } },
      { text: 'Banish the Yakshas at the gingerbread house', goal: { kind: 'mission', id: 'rh-witch' } },
      { text: 'Reach hero level 37', goal: { kind: 'level', level: 37 } },
    ],
    outro: { zone: ZoneId.Rhine, shots: [
      talk([{ speaker: 'Old Gretel', text: 'The witch is gone, but she was only ever a cook. Somebody has been sending her the children’s laughter, bottled, like jam. The jars all have a little golden hair tied round the lid.' }, { speaker: 'Archivist Rhea', text: 'Golden hair. Then it is the same singer.' }], 9),
    ] },
    reward: { shards: 4900, item: 'charm-tusk' },
  },
  {
    id: 'cuckoo', act: 16, numeral: 'CHAPTER', title: 'The Clock Without a Heart', zone: ZoneId.Rhine,
    synopsis: 'Every clock in the Black Forest has stopped at midnight. Matthias the clockmaker says that if time stops here, the song on the Rhine will never end. The stolen cogs are on the castle hill.',
    intro: { zone: ZoneId.Rhine, shots: [
      { dur: 7, from: [castleX - 90, 70, castleZ - 90], to: [castleX - 50, 64, castleZ - 50], look: [castleX, 60, castleZ], lines: [{ speaker: 'Matthias the Clockmaker', text: 'A clock is a promise that tomorrow will come, archer. Somebody has broken every promise in the Black Forest. Bring me the cogs, and climb up to the castle, from the top you can see the whole Rhine to the Lorelei.' }] },
    ] },
    steps: [
      { text: 'Talk to Matthias the Clockmaker in Triberg', goal: { kind: 'talk', npc: 'matthias' } },
      { text: 'Gather the clock’s cogs on the castle hill', goal: { kind: 'mission', id: 'rh-cogs' } },
      { text: 'Climb to the castle on the hill', goal: { kind: 'reach', x: castleX, z: castleZ, radius: 10 } },
    ],
    outro: { zone: ZoneId.Rhine, shots: [
      talk([{ speaker: 'Matthias the Clockmaker', text: 'Cuckoo! There, time is running again. And look west: the river is glowing gold at the bend below the rock. That is not the sunset.' }, { speaker: 'Archivist Rhea', text: 'The Rhinegold. She is wearing it.' }], 9),
    ] },
    reward: { shards: 5000, item: 'charm-lotus' },
  },
  {
    id: 'lorelei', act: 16, numeral: 'CHAPTER', title: 'The Lorelei', zone: ZoneId.Rhine,
    synopsis: 'In the meadow where the Rhine bends below her rock, the Lorelei sits on the river’s gold, singing the colour out of the land. To stop the song, the archer must listen to it, and keep shooting.',
    intro: { zone: ZoneId.Rhine, shots: [
      { dur: 6, from: [meadowX - 60, 26, meadowZ - 60], to: [meadowX - 34, 12, meadowZ - 34], look: [meadowX, 3, meadowZ], lines: [{ speaker: LORELEI, text: 'Do you hear it, little archer? Every boatman who ever lived on this river is in my song. Every castle. Every vine. Why should the land keep its colours, when I can sing them so much better?' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Do not look up, archer. Whatever you hear, keep your eyes on the gold.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Rhineland', goal: { kind: 'missions', zone: ZoneId.Rhine, count: 3 } },
      { text: 'Defeat Lorelei, the Siren of the Rhine', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Rhine, shots: [
      { dur: 7, from: [ferryX + 40, 14, -60], to: [ferryX + 20, 8, -40], look: [pfalzX, 6, pfalzZ], lines: [{ speaker: 'Skipper Anneliese', text: 'Listen to that, boatmen singing on the river again, out of tune, every one of them. I have never heard anything so beautiful.' }] },
      talk([{ speaker: LORELEI, text: 'Rivers forget, archer. Sooner or later every song washes out to sea.' }, { speaker: 'Archivist Rhea', text: 'And the people on the banks make up new ones. The Rhineland is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 5100, item: 'charm-sun' },
  },
  // --- Act XVII: The One-Eyed Giant ----------------------------------------------------------------------
  {
    id: 'chimneys', act: 17, numeral: 'CHAPTER', title: 'Balloons at Dawn', zone: ZoneId.Anatolia,
    synopsis: 'Where Europe meets Asia, on the high plateau of Anatolia, the dawn has stopped coming. The balloons over Cappadocia rise into a grey sky, and the shepherds say a giant with one eye has been drinking the colours of the morning.',
    intro: { zone: ZoneId.Anatolia, shots: [
      { dur: 7, from: [valX - 90, 60, valZ - 90], to: [valX - 50, 40, valZ - 50], look: [valX, 12, valZ], lines: [{ speaker: 'Archivist Rhea', text: 'Anatolia, archer, where the oldest temple in the world stands, and the sun has risen over more empires than anywhere else on the page. And this morning it did not rise at all.' }] },
      talk([{ speaker: 'Kerem the Balloon Pilot', text: 'Twenty years I have watched the dawn from the basket. Pink, then gold, then blue. This morning, grey, grey, grey. And something huge walking on the plain, with one eye like a lamp.' }], 7),
    ] },
    steps: [
      { text: 'Travel to Anatolia', goal: { kind: 'zone', zone: ZoneId.Anatolia } },
      { text: 'Talk to Kerem the Balloon Pilot', goal: { kind: 'talk', npc: 'kerem' } },
      { text: 'Photograph Cappadocia for the pilot', goal: { kind: 'mission', id: 'an-photo' } },
      { text: 'Reach Göreme among the fairy chimneys', goal: { kind: 'reach', x: 40, z: 40, radius: 14 } },
    ],
    outro: { zone: ZoneId.Anatolia, shots: [
      { dur: 7, from: [plainX + 70, 30, plainZ - 70], to: [plainX + 40, 18, plainZ - 40], look: [plainX, 8, plainZ], lines: [{ speaker: TEPEGOZ, text: 'Little archer. I have one eye, and it is always hungry. The sunrise was sweet. The balloons were sweeter. I wonder what colour you taste like.' }] },
      talk([{ speaker: 'Kerem the Balloon Pilot', text: 'Tepegöz. The one-eyed giant from Dede Korkut’s stories. My grandfather said a shepherd blinded him once with a hot spit. It seems he has grown a new eye.' }], 7),
    ] },
    reward: { shards: 5200, item: 'charm-feather' },
  },
  {
    id: 'nemrut', act: 17, numeral: 'CHAPTER', title: 'The Gods of the Mountain', zone: ZoneId.Anatolia,
    synopsis: 'On the summit of Mount Nemrut the great stone heads of the gods have watched every sunrise for two thousand years. Now Yakshas are rolling them down the mountain, and Defne the archaeologist says the gods are the last ones who remember what colour the dawn should be.',
    intro: { zone: ZoneId.Anatolia, shots: [
      { dur: 7, from: [nemX - 110, 90, nemZ - 110], to: [nemX - 60, 80, nemZ - 60], look: [nemX, 72, nemZ], lines: [{ speaker: 'Defne the Archaeologist', text: 'Every head on that terrace faces the sunrise. If anyone can remind the dawn what it looks like, it is them. But they cannot do it lying in pieces at the bottom of the mountain.' }] },
    ] },
    steps: [
      { text: 'Talk to Defne the Archaeologist', goal: { kind: 'talk', npc: 'defne' } },
      { text: 'Banish the Yakshas on Nemrut’s summit terrace', goal: { kind: 'mission', id: 'an-heads' } },
      { text: 'Reach hero level 39', goal: { kind: 'level', level: 39 } },
    ],
    outro: { zone: ZoneId.Anatolia, shots: [
      talk([{ speaker: 'Defne the Archaeologist', text: 'Look east, a line of pink on the horizon! Only a line. But the heads saw it first, and now the mountain remembers.' }, { speaker: 'Archivist Rhea', text: 'Then let us find out where the rest of the morning went.' }], 9),
    ] },
    reward: { shards: 5300, item: 'charm-tusk' },
  },
  {
    id: 'gobekli', act: 17, numeral: 'CHAPTER', title: 'The Oldest Temple', zone: ZoneId.Anatolia,
    synopsis: 'Before writing, before the wheel, someone raised stone circles on a hill and carved them with foxes and cranes. Old Halil says the giant is afraid of only one thing, the oldest story in the world, carved in those stones. But five of them are missing.',
    intro: { zone: ZoneId.Anatolia, shots: [
      { dur: 6, from: [gobX - 40, 24, gobZ - 40], to: [gobX - 22, 16, gobZ - 22], look: [gobX, 14, gobZ], lines: [{ speaker: 'Old Halil', text: 'My grandfather said these stones were carved to tell the giants that people had come to stay. Tepegöz knows it too. That is why he took the carved ones, the fox, the boar, the crane, the snake and the vulture.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Halil among the stone circles', goal: { kind: 'talk', npc: 'halil' } },
      { text: 'Gather the carved stones of Göbekli Tepe', goal: { kind: 'mission', id: 'an-pillars' } },
      { text: 'Stand in the great circle of Göbekli Tepe', goal: { kind: 'reach', x: gobX - 6, z: gobZ - 4, radius: 6 } },
    ],
    outro: { zone: ZoneId.Anatolia, shots: [
      talk([{ speaker: 'Old Halil', text: 'Hear that? Thunder on the plain, but there are no clouds. He knows the circle is whole again, archer. He is coming to see who did it.' }, { speaker: 'Archivist Rhea', text: 'Good. Then we will not have to go looking for him.' }], 9),
    ] },
    reward: { shards: 5400, item: 'charm-lotus' },
  },
  {
    id: 'tepegoz', act: 17, numeral: 'CHAPTER', title: 'Tepegöz', zone: ZoneId.Anatolia,
    synopsis: 'On the stony plain where the shepherds once walled him out, Tepegöz waits with the stolen dawn glowing in his single eye. To bring the morning back to Anatolia, the archer must look the giant in the eye, and not miss.',
    intro: { zone: ZoneId.Anatolia, shots: [
      { dur: 6, from: [plainX - 60, 26, plainZ - 60], to: [plainX - 34, 12, plainZ - 34], look: [plainX, 8, plainZ], lines: [{ speaker: TEPEGOZ, text: 'They blinded me once, archer, a shepherd with a hot spit. I grew a new eye, and I filled it with every sunrise I could catch. Look into it. Is it not the most beautiful morning you have ever seen?' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'It is. And it belongs to everyone. Aim for the eye, archer.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in Anatolia', goal: { kind: 'missions', zone: ZoneId.Anatolia, count: 3 } },
      { text: 'Defeat Tepegöz, the One-Eyed Giant', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Anatolia, shots: [
      { dur: 7, from: [valX - 70, 50, valZ - 70], to: [valX - 40, 60, valZ - 40], look: [valX, 40, valZ], lines: [{ speaker: 'Kerem the Balloon Pilot', text: 'Pink! Then gold! Then blue! Look at them all going up, archer, every balloon in Cappadocia, and every one of them has a colour again.' }] },
      talk([{ speaker: TEPEGOZ, text: 'Every morning ends, archer. Every sunrise goes down in the west.' }, { speaker: 'Archivist Rhea', text: 'And comes back again in the east. That is what mornings are for. Anatolia is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 5500, item: 'charm-sun' },
  },
  // --- Act XVIII: The Wawel Dragon (Phase 10, X9) ---------------------------------------------------------
  {
    id: 'hejnal', act: 18, numeral: 'CHAPTER', title: 'The Broken Note', zone: ZoneId.Poland,
    synopsis: 'For seven hundred years a trumpeter has played the hejnał from St Mary’s tower in Kraków every hour, and broken off in the middle of a note for the one who was shot warning the city. This morning there was no note at all. The trumpet is grey, the market square is grey, and smoke is curling out of the Dragon’s Den under Wawel Hill.',
    intro: { zone: ZoneId.Poland, shots: [
      { dur: 7, from: [krkX - 90, 60, krkZ + 90], to: [krkX - 50, 44, krkZ + 50], look: [krkX, 18, krkZ], lines: [{ speaker: 'Archivist Rhea', text: 'Kraków, archer, a city of kings, students and dragons, where they have kept a trumpeter in a tower for seven hundred years to remind everyone of a single brave note. Today it fell silent.' }] },
      talk([{ speaker: 'Bartek the Trumpeter', text: 'I lifted the trumpet at noon, archer, and nothing came out but smoke. Grey smoke, and it smelled of sulphur and old sheep. There is only one creature in Kraków that smells like that.' }], 7),
    ] },
    steps: [
      { text: 'Travel to Poland', goal: { kind: 'zone', zone: ZoneId.Poland } },
      { text: 'Talk to Bartek the Trumpeter', goal: { kind: 'talk', npc: 'bartek' } },
      { text: 'Run the rooftops of Kraków before the hour strikes', goal: { kind: 'mission', id: 'pl-roofs' } },
      { text: 'Stand in Kraków’s market square', goal: { kind: 'reach', x: krkX, z: krkZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.Poland, shots: [
      { dur: 7, from: [denFX + 60, 26, denFZ - 60], to: [denFX + 34, 16, denFZ - 34], look: [denX, 10, denZ], lines: [{ speaker: SMOK, text: 'A trumpet, a sheep, a song, I have swallowed them all, little archer. The last time someone came to my cave he brought me a sheep full of sulphur. I have been hungry for revenge ever since.' }] },
      talk([{ speaker: 'Bartek the Trumpeter', text: 'Smok Wawelski. My grandmother said the shoemaker Skuba finished him with a sheep and a river. It seems dragons do not stay finished in this city.' }], 7),
    ] },
    reward: { shards: 5600, item: 'charm-feather' },
  },
  {
    id: 'salt', act: 18, numeral: 'CHAPTER', title: 'The Salt Cathedral', zone: ZoneId.Poland,
    synopsis: 'Deep under Wieliczka the miners carved a cathedral out of salt, saints, chandeliers and all, and salt keeps everything it touches. Old Kinga says the dragon is afraid of it. But Yakshas have come up out of the shafts and taken the mine yard.',
    intro: { zone: ZoneId.Poland, shots: [
      { dur: 7, from: [mineX - 50, 30, mineZ - 50], to: [mineX - 26, 18, mineZ - 26], look: [mineX, 8, mineZ], lines: [{ speaker: 'Old Kinga the Salt Miner', text: 'Salt keeps things, archer. Meat, fish, memories. A dragon is only fire and hunger, and salt does not burn. That is why he sent the Yakshas here first.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Kinga the Salt Miner', goal: { kind: 'talk', npc: 'kinga' } },
      { text: 'Banish the Yakshas in the mine yard at Wieliczka', goal: { kind: 'mission', id: 'pl-mine' } },
      { text: 'Reach hero level 40', goal: { kind: 'level', level: 40 } },
    ],
    outro: { zone: ZoneId.Poland, shots: [
      talk([{ speaker: 'Old Kinga the Salt Miner', text: 'Take a little salt with you, archer. Not for the dragon, for the road. A pinch on your tongue and you remember who you are.' }, { speaker: 'Archivist Rhea', text: 'Then the Tatras next. Something up there has been asleep a very long time.' }], 9),
    ] },
    reward: { shards: 5700, item: 'charm-tusk' },
  },
  {
    id: 'tatras', act: 18, numeral: 'CHAPTER', title: 'The Sleeping Knight', zone: ZoneId.Poland,
    synopsis: 'Giewont lies along the skyline above Zakopane like a knight asleep on his back, and the highlanders say a whole army sleeps in the mountain beneath him, waiting for the day they are needed. Łucja the guide says that day has come, but the knights will not wake to a grey sky.',
    intro: { zone: ZoneId.Poland, shots: [
      { dur: 7, from: [okoX - 90, 50, okoZ - 100], to: [okoX - 50, 36, okoZ - 60], look: [okoX, 10, okoZ + 40], lines: [{ speaker: 'Łucja the Mountain Guide', text: 'You see him? The nose, the chin, the crossed arms, Giewont, the Sleeping Knight. They say he wakes when the bells of every church ring at once. Today even the bells are grey.' }] },
    ] },
    steps: [
      { text: 'Talk to Łucja the Mountain Guide', goal: { kind: 'talk', npc: 'lucja' } },
      { text: 'Photograph the Tatras for the guide', goal: { kind: 'mission', id: 'pl-photo' } },
      { text: 'Stand on the shore of Morskie Oko', goal: { kind: 'reach', x: okoX, z: okoZ - POLAND.lakeR - 6, radius: 8 } },
    ],
    outro: { zone: ZoneId.Poland, shots: [
      talk([{ speaker: 'Łucja the Mountain Guide', text: 'Listen. Down in the valley, every bell in Zakopane, all at once. The knight has not woken, archer, but I think he turned over in his sleep.' }, { speaker: 'Archivist Rhea', text: 'Good. Let him sleep. We will deal with the dragon ourselves.' }], 9),
    ] },
    reward: { shards: 5800, item: 'charm-lotus' },
  },
  {
    id: 'smok', act: 18, numeral: 'CHAPTER', title: 'Smok Wawelski', zone: ZoneId.Poland,
    synopsis: 'Before the Dragon’s Den under Wawel Hill, Smok Wawelski waits with Kraków’s colours swirling in his smoke. A shoemaker beat him once with cunning. The archer will have to do it with arrows, and keep well clear of the fire.',
    intro: { zone: ZoneId.Poland, shots: [
      { dur: 6, from: [denFX - 50, 22, denFZ - 60], to: [denFX - 30, 12, denFZ - 34], look: [denX, 8, denZ], lines: [{ speaker: SMOK, text: 'No sheep this time? No sulphur? Only arrows? How disappointing, archer. Come closer, I will drink the Vistula afterwards either way.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'He swallowed a city’s worth of colour. Hit him hard enough and he will have to give it back. Aim for the belly, archer.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in Poland', goal: { kind: 'missions', zone: ZoneId.Poland, count: 3 } },
      { text: 'Defeat Smok Wawelski, the Wawel Dragon', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Poland, shots: [
      { dur: 7, from: [krkX - 70, 50, krkZ + 70], to: [krkX - 40, 40, krkZ + 40], look: [krkX, 24, krkZ], lines: [{ speaker: 'Bartek the Trumpeter', text: 'Listen to it, archer! North, south, east, west, and it breaks in the middle, just as it should. Seven hundred years, and I have never been so glad to stop in the middle of a note.' }] },
      talk([{ speaker: SMOK, text: 'Dragons always come back, archer. That is what the stories are for.' }, { speaker: 'Archivist Rhea', text: 'So do archers. Poland is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 5900, item: 'charm-sun' },
  },
  // --- Act XIX: The Beast of the Gévaudan (Phase 10, X9) --------------------------------------------------
  {
    id: 'bells', act: 19, numeral: 'CHAPTER', title: 'The Silent Bells', zone: ZoneId.France,
    synopsis: 'Every morning for eight hundred years the bells of Notre-Dame have woken Paris. This morning they did not ring, and the city woke grey: grey bread, grey river, grey flowers on the quays. And from the hills of the Gévaudan, far in the north, comes a howl that the old women say they have heard before.',
    intro: { zone: ZoneId.France, shots: [
      { dur: 7, from: [parX - 90, 60, parZ + 90], to: [parX - 50, 44, parZ + 50], look: [parX, 18, parZ], lines: [{ speaker: 'Archivist Rhea', text: 'Paris, archer, a city of bakers, painters, booksellers and bells. Somebody once wrote that you could not be sad here for long. Somebody has been trying very hard to prove them wrong.' }] },
      talk([{ speaker: 'Old Thibault the Bell-Ringer', text: 'I pulled the rope at dawn, archer, and the great bell did not answer. Not a hum. And at that very moment, from the north, a howl, long and low. My grandmother heard that howl once. She never told us what came after.' }], 7),
    ] },
    steps: [
      { text: 'Travel to France', goal: { kind: 'zone', zone: ZoneId.France } },
      { text: 'Talk to Old Thibault the Bell-Ringer', goal: { kind: 'talk', npc: 'thibault' } },
      { text: 'Run over the roofs of Paris to ring the great bell', goal: { kind: 'mission', id: 'fr-roofs' } },
      { text: 'Stand before Notre-Dame', goal: { kind: 'reach', x: parX, z: parZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.France, shots: [
      { dur: 7, from: [gevX + 60, 40, gevZ - 70], to: [gevX + 34, 28, gevZ - 40], look: [gevX, 18, gevZ], lines: [{ speaker: BEAST, text: 'Bells. Always bells. They rang them for three years to frighten me, little archer, and I ate the bell-ringers instead. Now I eat the colours. They do not run so fast.' }] },
      talk([{ speaker: 'Old Thibault the Bell-Ringer', text: 'The Beast of the Gévaudan. The king’s hunters never caught it. They only said they had. It seems the Beast heard them, and was offended.' }], 7),
    ] },
    reward: { shards: 6000, item: 'charm-feather' },
  },
  {
    id: 'tide', act: 19, numeral: 'CHAPTER', title: 'The Tide of the Mount', zone: ZoneId.France,
    synopsis: 'Out in its bay the abbey of Mont-Saint-Michel has watched the tide come and go for a thousand years, and Sister Yvonne keeps the tables that say when. Last night the tide came in grey, and it brought Yakshas with it up the abbey stairs.',
    intro: { zone: ZoneId.France, shots: [
      { dur: 7, from: [montX + 80, 30, montZ - 60], to: [montX + 46, 22, montZ - 34], look: [montX, 16, montZ], lines: [{ speaker: 'Sister Yvonne of the Mount', text: 'The tide comes in faster than a galloping horse, archer. But it always goes out again, and it always takes what it brought. These Yakshas do not mean to go.' }] },
    ] },
    steps: [
      { text: 'Talk to Sister Yvonne of the Mount', goal: { kind: 'talk', npc: 'yvonne' } },
      { text: 'Banish the Yakshas on Mont-Saint-Michel', goal: { kind: 'mission', id: 'fr-mount' } },
    ],
    outro: { zone: ZoneId.France, shots: [
      talk([{ speaker: 'Sister Yvonne of the Mount', text: 'The tide is going out, and the colour is going with it, out of the sea and back into the sand. Blue water, gold sand. Listen: the abbey bell.' }, { speaker: 'Archivist Rhea', text: 'One bell is a start. Now the hills of Provence.' }], 9),
    ] },
    reward: { shards: 6100, item: 'charm-tusk' },
  },
  {
    id: 'lavender', act: 19, numeral: 'CHAPTER', title: 'The Purple Plateau', zone: ZoneId.France,
    synopsis: 'In July the plateau of Provence should be purple to the horizon and loud with bees. Mireille, who grows the bluest lavender of all, says the Beast came down from the hills in the night and breathed on the fields, and in the morning they were ash.',
    intro: { zone: ZoneId.France, shots: [
      { dur: 7, from: [lavX - 80, 30, lavZ - 80], to: [lavX - 46, 22, lavZ - 46], look: [lavX, 9, lavZ], lines: [{ speaker: 'Mireille the Lavender Grower', text: 'My grandmother said the Beast hated the smell of lavender, that was why the shepherds wore it in their hats. It seems the Beast has found a way to stop smelling it.' }] },
    ] },
    steps: [
      { text: 'Talk to Mireille the Lavender Grower', goal: { kind: 'talk', npc: 'mireille' } },
      { text: 'Photograph France for the lavender grower', goal: { kind: 'mission', id: 'fr-photo' } },
      { text: 'Reach Gordes on its hill', goal: { kind: 'reach', x: 70, z: 30, radius: 14 } },
    ],
    outro: { zone: ZoneId.France, shots: [
      talk([{ speaker: 'Mireille the Lavender Grower', text: 'Smell that, archer! The wind is blowing north, over the hills, every bee in Provence is carrying lavender straight into the Beast’s nose.' }, { speaker: 'Archivist Rhea', text: 'Then let us follow the bees.' }], 9),
    ] },
    reward: { shards: 6200, item: 'charm-lotus' },
  },
  {
    id: 'beast', act: 19, numeral: 'CHAPTER', title: 'The Beast of the Gévaudan', zone: ZoneId.France,
    synopsis: 'In a clearing among the dark pines of the Gévaudan the Beast waits, as big as a calf and as quick as a shadow, with the colours of France caught in its fur. The king’s hunters failed. The archer must not.',
    intro: { zone: ZoneId.France, shots: [
      { dur: 6, from: [gevX - 50, 30, gevZ - 60], to: [gevX - 30, 20, gevZ - 34], look: [gevX, 15, gevZ], lines: [{ speaker: BEAST, text: 'They sent soldiers, and dragoons, and the king’s own wolf-hunter, and I ate the soldiers’ supper and slept in the dragoons’ beds. What did they send this time? One archer, smelling of lavender.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'It leaps when it thinks you cannot see it. Keep your eyes open and your bow ready, archer.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in France', goal: { kind: 'missions', zone: ZoneId.France, count: 3 } },
      { text: 'Defeat the Beast of the Gévaudan', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.France, shots: [
      { dur: 7, from: [parX - 70, 50, parZ + 70], to: [parX - 40, 40, parZ + 40], look: [parX, 24, parZ], lines: [{ speaker: 'Old Thibault the Bell-Ringer', text: 'All of them, archer! Every bell in Paris at once, the great bell, the little ones, the churches on the hill. I have not heard that since I was a boy.' }] },
      talk([{ speaker: BEAST, text: 'You have not caught me, archer. Nobody catches me. I am only tired.' }, { speaker: 'Archivist Rhea', text: 'Then sleep. France is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 6300, item: 'charm-sun' },
  },
  // --- Act XX: The Fifth Sun (Phase 10, X9) ------------------------------------------------------------------
  {
    id: 'fifth-sun', act: 20, numeral: 'CHAPTER', title: 'The Fading Sun', zone: ZoneId.Mexico,
    synopsis: 'The people of the valley say this is the fifth sun, that four suns came before it and every one was swallowed. This week the sun has risen later and paler every morning, and the sky-watchers on the Templo Mayor say something below the earth is drinking its light.',
    intro: { zone: ZoneId.Mexico, shots: [
      { dur: 7, from: [tnoX - 120, 60, tnoZ + 120], to: [tnoX - 70, 44, tnoZ + 70], look: [tnoX, 14, tnoZ], lines: [{ speaker: 'Archivist Rhea', text: 'Tenochtitlan, archer, a city built on a lake because an eagle sat on a cactus there, and grown into the greatest city of its world. They keep careful watch on the sun here. They have noticed something wrong.' }] },
      talk([{ speaker: 'Mixtli the Sky-Watcher', text: 'Four suns before this one, archer, and each was eaten, by jaguars, by wind, by fire, by flood. I have counted the days of this sun all my life. This morning it rose late, and it rose grey.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Valley of Mexico', goal: { kind: 'zone', zone: ZoneId.Mexico } },
      { text: 'Talk to Mixtli the Sky-Watcher', goal: { kind: 'talk', npc: 'mixtli' } },
      { text: 'Run over the roofs of Tenochtitlan before the sun clears the volcanoes', goal: { kind: 'mission', id: 'mx-roofs' } },
      { text: 'Stand before the Templo Mayor', goal: { kind: 'reach', x: tnoX, z: tnoZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.Mexico, shots: [
      { dur: 7, from: [bcX + 60, 30, bcZ - 70], to: [bcX + 34, 20, bcZ - 40], look: [bcX, 10, bcZ], lines: [{ speaker: CIPACTLI, text: 'They tore me apart to make the earth, little archer, my back the mountains, my scales the fields. I have been patient. Now I am swallowing the sun to warm my bones, and then I shall put myself back together.' }] },
      talk([{ speaker: 'Mixtli the Sky-Watcher', text: 'Cipactli. The crocodile of the first sea, older than the gods. They made the world out of it. It seems the world is being asked for it back.' }], 7),
    ] },
    reward: { shards: 6400, item: 'charm-feather' },
  },
  {
    id: 'teotihuacan', act: 20, numeral: 'CHAPTER', title: 'The City of the Gods', zone: ZoneId.Mexico,
    synopsis: 'At Teotihuacan, a ruin already ancient when Tenochtitlan was young, the people believe the fifth sun was born on top of the great pyramid. Now Yakshas are prising the stones off its terraces, and Nochtli the stonecutter says if the pyramid falls, the sun will have nowhere to come home to.',
    intro: { zone: ZoneId.Mexico, shots: [
      { dur: 7, from: [sunX + 80, 40, sunZ - 80], to: [sunX + 50, 34, sunZ - 50], look: [sunX, 24, sunZ], lines: [{ speaker: 'Nochtli the Stonecutter', text: 'A god threw himself into the fire on top of that pyramid, they say, and came out the sun. I only cut the stones. But I would like there to be a pyramid left for the next god who needs one.' }] },
    ] },
    steps: [
      { text: 'Talk to Nochtli the Stonecutter', goal: { kind: 'talk', npc: 'nochtli' } },
      { text: 'Banish the Yakshas on the Pyramid of the Sun', goal: { kind: 'mission', id: 'mx-sun' } },
    ],
    outro: { zone: ZoneId.Mexico, shots: [
      talk([{ speaker: 'Nochtli the Stonecutter', text: 'Look, the light on the top terrace. Gold, just for a moment. The pyramid remembers.' }, { speaker: 'Archivist Rhea', text: 'Then the lake next. Something moved under the water this morning.' }], 9),
    ] },
    reward: { shards: 6500, item: 'charm-tusk' },
  },
  {
    id: 'chinampas', act: 20, numeral: 'CHAPTER', title: 'The Floating Gardens', zone: ZoneId.Mexico,
    synopsis: 'Round the shores of Lake Texcoco the farmers of Xochimilco grow maize and flowers on gardens anchored in the water. Yaretzi says the canals have gone still and grey, and every night something huge rolls over under the lake, and the gardens rock like boats.',
    intro: { zone: ZoneId.Mexico, shots: [
      { dur: 7, from: [tnoX - 160, 30, tnoZ + 40], to: [tnoX - 120, 22, tnoZ + 20], look: [tnoX - 60, 2, tnoZ], lines: [{ speaker: 'Yaretzi of the Chinampas', text: 'The lake is the crocodile’s skin, my grandmother says, and the gardens are the flowers growing on it. When it wakes, the skin moves. Something has been moving all week.' }] },
    ] },
    steps: [
      { text: 'Talk to Yaretzi of the Chinampas', goal: { kind: 'talk', npc: 'yaretzi' } },
      { text: 'Race the canoe across the lake through the rings', goal: { kind: 'mission', id: 'mx-regatta' } },
      { text: 'Reach Xochimilco on the lake shore', goal: { kind: 'reach', x: 120, z: -110, radius: 14 } },
    ],
    outro: { zone: ZoneId.Mexico, shots: [
      talk([{ speaker: 'Yaretzi of the Chinampas', text: 'It has gone north, archer, up out of the lake and into the hills. I saw the reeds bend all the way to the ball court.' }, { speaker: 'Archivist Rhea', text: 'Then that is where the game will be played.' }], 9),
    ] },
    reward: { shards: 6600, item: 'charm-lotus' },
  },
  {
    id: 'cipactli', act: 20, numeral: 'CHAPTER', title: 'Cipactli', zone: ZoneId.Mexico,
    synopsis: 'In the Great Ball Court among the northern hills, Cipactli lies coiled with the fifth sun glowing faintly in its belly. The gods once tore it apart to make the world. The archer will have to stop it putting itself back together.',
    intro: { zone: ZoneId.Mexico, shots: [
      { dur: 6, from: [bcX - 50, 26, bcZ - 60], to: [bcX - 30, 14, bcZ - 34], look: [bcX, 9, bcZ], lines: [{ speaker: CIPACTLI, text: 'A ball court. How fitting. They say whoever wins here wins everything. I have a mouth at every joint, little archer, and every one of them is hungry.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'When it opens its jaws, the sun is right there. Aim inside, archer, and do not get caught when they close.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in the Valley of Mexico', goal: { kind: 'missions', zone: ZoneId.Mexico, count: 3 } },
      { text: 'Defeat Cipactli, the Crocodile of the First Sea', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Mexico, shots: [
      { dur: 7, from: [tnoX - 70, 50, tnoZ + 70], to: [tnoX - 40, 40, tnoZ + 40], look: [tnoX, 24, tnoZ], lines: [{ speaker: 'Mixtli the Sky-Watcher', text: 'There it is, archer! Over the volcanoes, gold and enormous and exactly on time. The count goes on, the fifth sun goes on.' }] },
      talk([{ speaker: CIPACTLI, text: 'Every sun is swallowed in the end, archer. Even this one.' }, { speaker: 'Archivist Rhea', text: 'In the end. Not today. The Valley of Mexico is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 6700, item: 'charm-sun' },
  },
  // --- Act XXI: The Dragon's Pearl (Phase 10, X9) -------------------------------------------------------------
  {
    id: 'rising-river', act: 21, numeral: 'CHAPTER', title: 'The Rising River', zone: ZoneId.Ayutthaya,
    synopsis: 'Every night for a week the river round Ayutthaya has risen past the oldest flood mark on the pillars of the wat, though no rain has fallen, and every morning it falls back and leaves the steps green with weed. Grandmother Noi says something out at sea is pulling the water up the river, the way the moon pulls the tide.',
    intro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 7, from: [ayX + 120, 60, ayZ + 120], to: [ayX + 70, 44, ayZ + 70], look: [ayX, 14, ayZ], lines: [{ speaker: 'Archivist Rhea', text: 'Ayutthaya, archer, the island city of three rivers, where the kings of Siam built more temples than anyone has ever counted, and gilded most of them. They live by the water here. The water is misbehaving.' }] },
      talk([{ speaker: 'Grandmother Noi the Flood-Watcher', text: 'Seventy years I have swept these steps, and the river has never come past my grandmother’s mark. This week it has come past it every night, and gone back out in the morning, like something breathing.' }], 7),
    ] },
    steps: [
      { text: 'Travel to Ayutthaya and Hạ Long Bay', goal: { kind: 'zone', zone: ZoneId.Ayutthaya } },
      { text: 'Talk to Grandmother Noi the Flood-Watcher', goal: { kind: 'talk', npc: 'noi' } },
      { text: 'Run over the roofs of Ayutthaya to ring the flood bells', goal: { kind: 'mission', id: 'ay-roofs' } },
      { text: 'Stand before the prang of Wat Chaiwatthanaram', goal: { kind: 'reach', x: ayX, z: ayZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 7, from: [cvX - 60, 30, cvZ - 70], to: [cvX - 34, 20, cvZ - 40], look: [cvX, 4, cvZ], lines: [{ speaker: THUONG, text: 'The dragons spat their pearls into the bay to break the ships, little archer, and the pearls became islands, and the islands kept the water still. I have been gathering the pearls back, one by one. When I have them all, the sea will come up every river in the world.' }] },
      talk([{ speaker: 'Grandmother Noi the Flood-Watcher', text: 'Thuồng Luồng. The serpent of the floods, from the stories the boat people tell. It is drinking the bay and spitting it up our river.' }], 7),
    ] },
    reward: { shards: 6800, item: 'charm-feather' },
  },
  {
    id: 'sanphet', act: 21, numeral: 'CHAPTER', title: 'The Three Chedis', zone: ZoneId.Ayutthaya,
    synopsis: 'The three great chedis of Wat Phra Si Sanphet hold the ashes of three kings, and their gold once shone so bright that ships saw it from the gulf. Now Yakshas are stripping the last of the gold leaf from them, and Somsak the gilder says the chedis are what the river has always bowed to.',
    intro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 7, from: [spX + 70, 30, spZ - 70], to: [spX + 44, 24, spZ - 44], look: [spX, 12, spZ], lines: [{ speaker: 'Somsak the Gilder', text: 'Three kings sleep under these three chedis, archer, and I have spent my life putting gold back on them, a leaf at a time. The gold is thin. But the river sees it, and the river remembers who is king.' }] },
    ] },
    steps: [
      { text: 'Talk to Somsak the Gilder', goal: { kind: 'talk', npc: 'somsak' } },
      { text: 'Banish the Yakshas at Wat Phra Si Sanphet', goal: { kind: 'mission', id: 'ay-chedi' } },
    ],
    outro: { zone: ZoneId.Ayutthaya, shots: [
      talk([{ speaker: 'Somsak the Gilder', text: 'Look, the light is on them again. And the water has gone back down the steps, a little.' }, { speaker: 'Archivist Rhea', text: 'A little is not enough. Whatever is pulling the river is out at sea. Let us go and see the bay.' }], 9),
    ] },
    reward: { shards: 6900, item: 'charm-tusk' },
  },
  {
    id: 'ha-long', act: 21, numeral: 'CHAPTER', title: 'The Bay of Descending Dragons', zone: ZoneId.Ayutthaya,
    synopsis: 'In Hạ Long Bay the limestone islands stand out of the green water by the thousand, and the boat people say every one is a jewel the dragons spat to wreck an invading fleet. Old Hùng the junk captain says the islands have started to dim, one by one, as if something were sucking the light out of them, and the fish have all gone east.',
    intro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 7, from: [200, 40, -160], to: [230, 30, -100], look: [300, 20, -40], lines: [{ speaker: 'Old Hùng the Junk Captain', text: 'My grandmother said the mother dragon spat these islands to break the ships of an emperor who wanted the bay. Her children came down after her and stayed to keep them. That is why we call it Hạ Long, where the dragon came down. Now look. The stone is going grey.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Hùng the Junk Captain', goal: { kind: 'talk', npc: 'hung' } },
      { text: 'Race the boat among the stone islands through the rings', goal: { kind: 'mission', id: 'ay-regatta' } },
      { text: 'Reach Cửa Vạn on the bay', goal: { kind: 'reach', x: 150, z: -80, radius: 14 } },
    ],
    outro: { zone: ZoneId.Ayutthaya, shots: [
      talk([{ speaker: 'Old Hùng the Junk Captain', text: 'There, out past the last islands, in the cove with the white sand. I have seen something coil there at low tide, as big as a junk, with a green light in its belly.' }, { speaker: 'Archivist Rhea', text: 'Then that is where we go, archer. Mind the tide.' }], 9),
    ] },
    reward: { shards: 7000, item: 'charm-lotus' },
  },
  {
    id: 'thuong-luong', act: 21, numeral: 'CHAPTER', title: 'Thuồng Luồng', zone: ZoneId.Ayutthaya,
    synopsis: 'In a hidden cove beyond the last stone islands, Thuồng Luồng lies coiled on the sand with the dragon’s pearl glowing green inside its coils. Every island it has drained is a little darker, and every night the sea climbs a little further up the rivers. The archer will have to take the pearl back.',
    intro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 6, from: [cvX - 50, 26, cvZ - 60], to: [cvX - 30, 14, cvZ - 34], look: [cvX, 4, cvZ], lines: [{ speaker: THUONG, text: 'A cove. How quiet. Did you know, little archer, that a dragon was only ever a serpent who was given a pearl? Let me keep this one, and I will be a dragon too, and then the sea will do what I say.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'It keeps the pearl in its coils. Make it uncoil, archer, every time it rears up to strike, the pearl is open to you.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions in Ayutthaya and Hạ Long Bay', goal: { kind: 'missions', zone: ZoneId.Ayutthaya, count: 3 } },
      { text: 'Defeat Thuồng Luồng, the Serpent of the Floods', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Ayutthaya, shots: [
      { dur: 7, from: [cvX + 30, 40, cvZ - 120], to: [cvX + 50, 30, cvZ - 80], look: [310, 20, 30], lines: [{ speaker: 'Old Hùng the Junk Captain', text: 'The islands! Look, archer, green to the very top, every one of them, and the fish are back under the junk.' }] },
      talk([{ speaker: THUONG, text: 'Every serpent dreams of being a dragon, archer. One day one of us will be.' }, { speaker: 'Archivist Rhea', text: 'One day. Not today. Ayutthaya and the bay are written in their own colours again, archer.' }], 9),
    ] },
    reward: { shards: 7100, item: 'charm-sun' },
  },
  // --- Act XXII: The Weighing of the Heart (Phase 10, X9) ------------------------------------------------------
  {
    id: 'erased-names', act: 22, numeral: 'CHAPTER', title: 'The Erased Names', zone: ZoneId.Nile,
    synopsis: 'In the Valley of the Kings the names of the dead are vanishing from the tomb walls, one sign at a time, and the people of Thebes say that a soul whose name is forgotten is unmade. Neferabu the scribe, who paints those names, says something is eating them, and it is getting hungrier.',
    intro: { zone: ZoneId.Nile, shots: [
      { dur: 7, from: [thX + 120, 60, thZ + 120], to: [thX + 70, 44, thZ + 70], look: [thX, 14, thZ], lines: [{ speaker: 'Archivist Rhea', text: 'Thebes, archer, the city of a hundred gates, where the river runs between the land of the living on one bank and the land of the dead on the other. Here they write the names of the dead on the walls so that they will live for ever. Someone is rubbing them out.' }] },
      talk([{ speaker: 'Neferabu the Scribe', text: 'I painted the name of a king on his tomb wall forty years ago, archer, in blue and gold. This morning there was a gap where it had been, smooth as river mud. As if it had never been written.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Nile', goal: { kind: 'zone', zone: ZoneId.Nile } },
      { text: 'Talk to Neferabu the Scribe', goal: { kind: 'talk', npc: 'neferabu' } },
      { text: 'Run over the roofs of Thebes to light the lamps for the dead', goal: { kind: 'mission', id: 'eg-roofs' } },
      { text: 'Stand before the pylon of Karnak', goal: { kind: 'reach', x: thX, z: thZ, radius: 14 } },
    ],
    outro: { zone: ZoneId.Nile, shots: [
      { dur: 7, from: [vkX + 60, 40, vkZ - 70], to: [vkX + 34, 28, vkZ - 40], look: [vkX, 10, vkZ], lines: [{ speaker: AMMIT, text: 'I am the Devourer, little archer. At the weighing, when a heart was heavier than the feather, I ate it, and that soul was never spoken of again. Nobody has been weighed for a very long time. I grew tired of waiting, so I am eating the names instead.' }] },
      talk([{ speaker: 'Neferabu the Scribe', text: 'Ammit. A crocodile’s head, a lion’s body and a hippopotamus behind, the Devourer of the Dead, who waits beside the scales. If she eats every name in the valley, the valley will forget it was ever full.' }], 7),
    ] },
    reward: { shards: 7200, item: 'charm-feather' },
  },
  {
    id: 'giza', act: 22, numeral: 'CHAPTER', title: 'The Pyramids at Dawn', zone: ZoneId.Nile,
    synopsis: 'The pyramids of Giza were cased in white stone that shone like the sun, and the people say they were built to send the kings’ names up to the stars. Now Yakshas are prising the casing from the Great Pyramid and grinding the carved names to sand, and Inenet the mason says that without the names the pyramids are only hills.',
    intro: { zone: ZoneId.Nile, shots: [
      { dur: 7, from: [gzX + 90, 40, gzZ - 90], to: [gzX + 60, 34, gzZ - 60], look: [gzX, 30, gzZ], lines: [{ speaker: 'Inenet the Mason', text: 'A king spent his whole life on this one pyramid, archer, and twenty thousand of us spent ours with him. We wrote all our names inside, in red paint, where no one would see. I would like them to stay there.' }] },
    ] },
    steps: [
      { text: 'Talk to Inenet the Mason', goal: { kind: 'talk', npc: 'inenet' } },
      { text: 'Banish the Yakshas at the Great Pyramid', goal: { kind: 'mission', id: 'eg-pyramid' } },
    ],
    outro: { zone: ZoneId.Nile, shots: [
      talk([{ speaker: 'Inenet the Mason', text: 'Look, the dawn on the casing. White as a lily. And the names are still inside, every one.' }, { speaker: 'Archivist Rhea', text: 'Then the river next. The boatmen say something swims against the current at night.' }], 9),
    ] },
    reward: { shards: 7300, item: 'charm-tusk' },
  },
  {
    id: 'felucca', act: 22, numeral: 'CHAPTER', title: 'The River of Life', zone: ZoneId.Nile,
    synopsis: 'Every year the Nile rises and lays down the black earth that feeds the Two Lands, and the boatmen sail north on the current and south on the wind. Old Bata the boatman says the river has gone sluggish and grey, and something big swims against the current at night, towards the cliffs of the west.',
    intro: { zone: ZoneId.Nile, shots: [
      { dur: 7, from: [nileRiverX(40) + 60, 24, 0], to: [nileRiverX(60) + 40, 16, 30], look: [nileRiverX(100), 2, 100], lines: [{ speaker: 'Old Bata the Boatman', text: 'Sixty years on this river, archer, north on the current, south on the wind, never the other way round. Last night something went south against both, under the water, and every fish in the river went belly-up behind it.' }] },
    ] },
    steps: [
      { text: 'Talk to Old Bata the Boatman', goal: { kind: 'talk', npc: 'bata' } },
      { text: 'Race the felucca along the river through the rings', goal: { kind: 'mission', id: 'eg-regatta' } },
      { text: 'Reach Edfu on the east bank', goal: { kind: 'reach', x: 120, z: 200, radius: 14 } },
    ],
    outro: { zone: ZoneId.Nile, shots: [
      talk([{ speaker: 'Old Bata the Boatman', text: 'It went west, archer, up out of the river and into the Valley of the Kings. The jackals have been crying there since sunset.' }, { speaker: 'Archivist Rhea', text: 'Then that is where the weighing will be held.' }], 9),
    ] },
    reward: { shards: 7400, item: 'charm-lotus' },
  },
  {
    id: 'ammit', act: 22, numeral: 'CHAPTER', title: 'Ammit', zone: ZoneId.Nile,
    synopsis: 'On the floor of the Valley of the Kings, among the open tombs, Ammit the Devourer waits beside a pair of broken scales, fat on the names of kings. Every name she swallows is a life that never happened. The archer will have to make her give them back.',
    intro: { zone: ZoneId.Nile, shots: [
      { dur: 6, from: [vkX + 50, 26, vkZ - 60], to: [vkX + 30, 16, vkZ - 34], look: [vkX, 9, vkZ], lines: [{ speaker: AMMIT, text: 'Here is a heart. Let us weigh it, little archer. I have no feather, I am afraid, I ate that too. So I shall have to guess.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'She has a crocodile’s jaws but a hippopotamus’s hide behind. Go for the head, archer, and keep moving; she cannot turn quickly.' }], 5),
    ] },
    steps: [
      { text: 'Finish missions on the Nile', goal: { kind: 'missions', zone: ZoneId.Nile, count: 3 } },
      { text: 'Defeat Ammit, the Devourer of the Dead', goal: { kind: 'warden' } },
    ],
    outro: { zone: ZoneId.Nile, shots: [
      { dur: 7, from: [vkX + 80, 40, vkZ - 40], to: [vkX + 50, 30, vkZ - 20], look: [vkX - 40, 20, vkZ], lines: [{ speaker: 'Neferabu the Scribe', text: 'The names! Look, archer, back on the walls, every one, in blue and gold, and wet as if I had only just painted them.' }] },
      talk([{ speaker: AMMIT, text: 'Every name is forgotten in the end, archer. Even yours.' }, { speaker: 'Archivist Rhea', text: 'In the end. Not today. The Nile is written in its own colours again, archer.' }], 9),
    ] },
    reward: { shards: 7500, item: 'charm-sun' },
  },
  // --- Act XXIII · The Gathering of Inks (Phase 10, X10): the Wardens' master, and every land against it ----------
  {
    id: 'erasure', act: 23, numeral: 'CHAPTER', title: 'The Blank Page', zone: ZoneId.Meadows,
    synopsis: 'At the edges of every map the colour is draining away again. Archivist Rhea has laid the last words of every Warden side by side, and each was promised the same thing by the same quiet voice: a clean page. The Wardens had a master all along, the Erasure, the white that was there before the first line was drawn.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 7, from: [homeX + 40, 30, homeZ - 40], to: [homeX + 20, 18, homeZ - 20], look: [homeX, 4, homeZ], lines: [{ speaker: 'Archivist Rhea', text: 'Mahasona, the Wawel Dragon, the Devourer, every Warden you ever beat. Read their last words side by side, archer. “A clean page.” “A quiet page.” “Nothing written.” They all served the same master.' }] },
      talk([{ speaker: S, text: 'Before I drew the first line there was only white. I thought it was nothing. It was waiting.' }], 7),
    ] },
    steps: [
      { text: 'Return to the Bone Meadows', goal: { kind: 'zone', zone: ZoneId.Meadows } },
      { text: 'Blow the war horn at your keep to call every land', goal: { kind: 'reach', x: homeX, z: homeZ, radius: 10 } },
    ],
    outro: { zone: ZoneId.Meadows, shots: [
      talk([{ speaker: 'Archivist Rhea', text: 'The horn carried, archer. Kandy has answered, and Kyōhana, and Cologne, and the Nile, every land you painted back.' }, { speaker: S, text: 'Then we meet the Erasure where I first met it: on the blank page, in the Margin.' }], 9),
    ] },
    reward: { shards: 7600 },
  },
  {
    id: 'gathering', act: 23, numeral: 'CHAPTER', title: 'The Gathering of Inks', zone: ZoneId.Margin,
    synopsis: 'On the blank page in the Margin the Erasure is unwriting the world from the edges in, and every Warden it ever sent is rising again as a white shadow. But this time the archer does not come alone: allies from every land have answered the horn.',
    intro: { zone: ZoneId.Margin, shots: [
      { dur: 7, from: [pageX - 70, 36, pageZ - 70], to: [pageX - 36, 20, pageZ - 36], look: [pageX, 4, pageZ], lines: [{ speaker: ERASE, text: 'So many colours. So much noise. Lie down on the page, little archer, and I will make it quiet for you.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Look behind you, archer. Everyone you ever fought beside is here. Hold the page together.' }], 7),
    ] },
    steps: [
      { text: 'Travel to the Margin', goal: { kind: 'zone', zone: ZoneId.Margin } },
      { text: 'Hold the blank page with your allies from every land', goal: { kind: 'trial', name: 'The Gathering of Inks', x: pageX, z: pageZ, radius: 26, waves: [[10, 4, 3, 5], [10, 5, 4, 7], [8, 6, 5, 9], [8, 6, 6, 11], [6, 6, 8, 12], [0, 6, 8, 14]] } },
    ],
    outro: { zone: ZoneId.Margin, shots: [
      talk([{ speaker: ERASE, text: 'You brought the whole world with you. How loud. How very, very loud.' }, { speaker: S, text: 'That is what a world sounds like.' }], 8),
    ] },
    reward: { shards: 7800 },
  },
  {
    id: 'last-line', act: 23, numeral: 'FINALE', title: 'The Last Line', zone: ZoneId.Margin,
    synopsis: 'Only the Erasure is left: a figure cut out of the page itself, white on white, with every colour it ever took swirling inside it. Strike it down and write the last line of Hela yourself.',
    intro: { zone: ZoneId.Margin, shots: [
      { dur: 6, from: [pageX + 40, 18, pageZ - 40], to: [pageX + 20, 8, pageZ - 18], look: [pageX, 3, pageZ], lines: [{ speaker: ERASE, text: 'Every story ends on a blank page, archer. I am only the ending, arriving early.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'It has no face to aim at. Aim at the colours inside it.' }], 5),
    ] },
    steps: [
      { text: 'Strike down the Erasure, master of the Wardens', goal: { kind: 'assassinate', name: ERASE, x: pageX, z: pageZ, hp: 12, guards: 6, boss: true } },
    ],
    outro: { zone: ZoneId.Margin, shots: [
      { dur: 7, from: [pageX - 60, 40, pageZ - 60], to: [pageX - 30, 24, pageZ - 30], look: [pageX, 6, pageZ], lines: [{ speaker: S, text: 'The Erasure tore like a page torn in two, and every colour it had ever swallowed came flooding out across the Margin at once.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Every land, archer, and every one written in its own colours.' }, { speaker: S, text: 'And the last line of Hela was written by the one who drew the bow. Not by me. I am very glad of that.' }], 10),
    ] },
    reward: { shards: 10000, item: 'charm-elephant' },
  },
];

/** Chapter numbers are assigned in order (the prologue and finale keep their names). */
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV', 'XXV', 'XXVI', 'XXVII', 'XXVIII', 'XXIX', 'XXX', 'XXXI', 'XXXII', 'XXXIII', 'XXXIV', 'XXXV', 'XXXVI', 'XXXVII', 'XXXVIII', 'XXXIX', 'XL', 'XLI', 'XLII', 'XLIII', 'XLIV', 'XLV', 'XLVI', 'XLVII', 'XLVIII', 'XLIX', 'L', 'LI', 'LII', 'LIII', 'LIV', 'LV', 'LVI', 'LVII', 'LVIII', 'LIX', 'LX', 'LXI', 'LXII', 'LXIII', 'LXIV', 'LXV', 'LXVI', 'LXVII', 'LXVIII', 'LXIX', 'LXX'];
CHAPTERS.forEach((c, i) => {
  if (c.numeral !== 'PROLOGUE' && c.numeral !== 'FINALE' && c.numeral !== 'EPILOGUE') (c as { numeral: string }).numeral = `CHAPTER ${ROMAN[i] ?? i}`;
});

export interface StoryProgress {
  /** Story version: 2 added Act V, 3 Act VI, 4 Act VII, 5 Act VIII, 6 Act IX, 7 Act X, 8 Act XI, 9 Act XII, 10 Act XIII, 11 Act XIV, 12 Act XV, 13 Act XVI, 14 Act XVII, 15 Act XVIII, 16 Act XIX, 17 Act XX, 18 Act XXI, 19 Act XXII, 20 Act XXIII (older finished saves continue into them). */
  v?: number;
  chapter: number;
  step: number;
  /** Banishes counted toward the current step. */
  count: number;
  /** Intro cutscene already seen for the current chapter. */
  seen: boolean;
  /** Current chapter id ('done' when finished) so saves survive chapters being added. */
  id?: string;
  /** Story choices made (F34): chapter id → option key. */
  choices?: Record<string, string>;
  /** The ending reached (D4), once the brush has been decided. */
  ending?: string;
  /**
   * A chapter that is finished but not yet paid (I4): its reward and Level
   * Complete wait for the outro, so a quit, crash or land change during the
   * outro still pays them out next time.
   */
  pending?: string;
}

export const STORY_VERSION = 20;
export const NEW_STORY: StoryProgress = { v: STORY_VERSION, chapter: 0, step: 0, count: 0, seen: false, id: 'prologue' };

/** Chapter order before the four-act campaign (saves without an id use it). */
const LEGACY = ['prologue', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6'];

/**
 * How far through its chapter (mission) a save is, 0..100: finished checkpoints, plus the part of the current
 * one that is counted (`partial`, 0..1: banishes, counters, or what the game knows live). A chapter only
 * reaches 100 when its last checkpoint is done; the next one unlocks then.
 */
export function chapterPercent(p: StoryProgress, partial?: number): number {
  const ch = CHAPTERS[p.chapter];
  if (!ch) return 100;
  const g = ch.steps[p.step]?.goal;
  const part = partial ?? (g && (g.kind === 'banish' || g.kind === 'count') ? Math.min(1, p.count / Math.max(1, g.count)) : 0);
  return Math.min(99, Math.floor(((p.step + Math.max(0, Math.min(1, part))) / ch.steps.length) * 100));
}

export function storyComplete(p: StoryProgress): boolean {
  return p.chapter >= CHAPTERS.length;
}

/** Clean a saved progress record. */
export function parseStory(raw: unknown): StoryProgress {
  const p = parseStoryProgress(raw);
  const choices = parseChoices((raw as { choices?: unknown } | null)?.choices);
  if (Object.keys(choices).length) p.choices = choices;
  const ending = (raw as { ending?: unknown } | null)?.ending;
  if (typeof ending === 'string' && /^[a-z-]{3,24}$/.test(ending)) p.ending = ending;
  const pending = (raw as { pending?: unknown } | null)?.pending;
  if (typeof pending === 'string' && CHAPTERS.some((c) => c.id === pending)) p.pending = pending;
  return p;
}

function parseStoryProgress(raw: unknown): StoryProgress {
  if (!raw || typeof raw !== 'object') return { ...NEW_STORY };
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  let chapter: number;
  const v = STORY_VERSION;
  // A story finished (or at the finale) before Act V existed continues into the secret cities.
  if ((typeof r.v !== 'number' || r.v < 2) && (r.id === 'done' || r.id === 'finale')) {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'red-quill'), step: 0, count: 0, seen: false, id: 'red-quill' };
  }
  // A story finished before Act VI existed continues north into the Highlands.
  if (r.v === 2 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'north'), step: 0, count: 0, seen: false, id: 'north' };
  }
  // A story finished before Act VII existed takes the eastern road.
  if (r.v === 3 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'east'), step: 0, count: 0, seen: false, id: 'east' };
  }
  // A story finished before Act VIII existed goes looking for the Scribe's past.
  if (r.v === 4 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'old-capital'), step: 0, count: 0, seen: false, id: 'old-capital' };
  }
  // A story finished before Act IX existed travels on to the temples of Bagan.
  if (r.v === 5 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'thousand-temples'), step: 0, count: 0, seen: false, id: 'thousand-temples' };
  }
  // A story finished before Act X existed sails on to Ravana's Kingdom.
  if (r.v === 6 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'ravana-falls'), step: 0, count: 0, seen: false, id: 'ravana-falls' };
  }
  // A story finished before Act XII existed goes down to the southern shore.
  if (r.v === 8 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'leopard-country'), step: 0, count: 0, seen: false, id: 'leopard-country' };
  }
  // A story finished before Act XIII existed travels on to the Middle Kingdom.
  if (r.v === 9 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'li-river'), step: 0, count: 0, seen: false, id: 'li-river' };
  }
  // A story finished before Act XIV existed travels on to the Birch Kingdom.
  if (r.v === 10 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'birch-woods'), step: 0, count: 0, seen: false, id: 'birch-woods' };
  }
  // A story finished before Act XV existed travels on to the Green Sea.
  if (r.v === 11 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'two-rivers'), step: 0, count: 0, seen: false, id: 'two-rivers' };
  }
  // A story finished before Act XVI existed travels on to the Rhineland.
  if (r.v === 12 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'toll-castle'), step: 0, count: 0, seen: false, id: 'toll-castle' };
  }
  // A story finished before Act XVII existed travels on to Anatolia.
  if (r.v === 13 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'chimneys'), step: 0, count: 0, seen: false, id: 'chimneys' };
  }
  // A story finished before Act XVIII existed travels on to Poland.
  if (r.v === 14 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'hejnal'), step: 0, count: 0, seen: false, id: 'hejnal' };
  }
  // A story finished before Act XIX existed travels on to France.
  if (r.v === 15 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'bells'), step: 0, count: 0, seen: false, id: 'bells' };
  }
  // A story finished before Act XX existed travels on to the Valley of Mexico.
  if (r.v === 16 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'fifth-sun'), step: 0, count: 0, seen: false, id: 'fifth-sun' };
  }
  // A story finished before Act XXII existed travels on to the Nile.
  // A story finished before Act XXIII existed goes home to the keep, where the Wardens' master is revealed.
  if (r.v === 19 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'erasure'), step: 0, count: 0, seen: false, id: 'erasure' };
  }
  if (r.v === 18 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'erased-names'), step: 0, count: 0, seen: false, id: 'erased-names' };
  }
  // A story finished before Act XXI existed travels on to Ayutthaya and Hạ Long Bay.
  if (r.v === 17 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'rising-river'), step: 0, count: 0, seen: false, id: 'rising-river' };
  }
  // A story finished before Act XI existed climbs into the hill country.
  if (r.v === 7 && r.id === 'done') {
    return { v, chapter: CHAPTERS.findIndex((c) => c.id === 'senkadagala'), step: 0, count: 0, seen: false, id: 'senkadagala' };
  }
  const byId = typeof r.id === 'string' ? CHAPTERS.findIndex((c) => c.id === r.id) : -1;
  if (byId >= 0) chapter = byId;
  else if (r.id === 'done') chapter = CHAPTERS.length;
  else {
    // Older save: map the old chapter index onto the campaign; a finished old story continues into Act IV.
    const n = int(r.chapter, LEGACY.length);
    chapter = CHAPTERS.findIndex((c) => c.id === (n >= LEGACY.length ? 'return' : LEGACY[n]));
    if (chapter < 0) chapter = 0;
    if (n >= LEGACY.length) return { v, chapter, step: 0, count: 0, seen: false, id: CHAPTERS[chapter].id };
  }
  const steps = CHAPTERS[chapter]?.steps.length ?? 0;
  return { v, chapter, step: int(r.step, steps), count: int(r.count, 9999), seen: r.seen === true, id: CHAPTERS[chapter]?.id ?? 'done' };
}

/** Advance past the current step; returns true if that finished the chapter. */
export function advance(p: StoryProgress): boolean {
  const ch = CHAPTERS[p.chapter];
  if (!ch) return false;
  p.count = 0;
  p.step++;
  if (p.step < ch.steps.length) return false;
  p.chapter++;
  p.step = 0;
  p.seen = false;
  p.id = CHAPTERS[p.chapter]?.id ?? 'done';
  return true;
}

/** Total Yakshas a trial sends (all waves, masked extras included). */
export function trialTotal(waves: readonly TrialWave[]): number {
  return waves.reduce((n, w) => n + w[0] + w[1] + w[2] + w[3], 0);
}

/** Total story completion 0..1. */
export function storyFraction(p: StoryProgress): number {
  const total = CHAPTERS.reduce((n, c) => n + c.steps.length, 0);
  let done = 0;
  for (let i = 0; i < Math.min(p.chapter, CHAPTERS.length); i++) done += CHAPTERS[i].steps.length;
  return Math.min(1, (done + (CHAPTERS[p.chapter] ? p.step : 0)) / total);
}
