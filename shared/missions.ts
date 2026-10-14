import { CITIES, HIGHLANDS, YAMATO, JOSEON, ZoneId } from './terrain';
import { heroById } from './heroes';
import type { PlayerLook } from './protocol';
import { DEFAULT_LOOK } from './protocol';

/** courier: on foot to a point in time; rooftop: rings on foot through the city; escort: walk a townsperson to safety. */
export type MissionType = 'hunt' | 'relics' | 'race' | 'delivery' | 'vesak' | 'perahera' | 'courier' | 'rooftop' | 'escort';

export interface MissionDef {
  id: string;
  type: MissionType;
  title: string;
  /** What the NPC says when offering it. */
  pitch: string;
  /** Objective line shown on the HUD. */
  objective: string;
  done: string;
  /** Hunt: elite spawn point. Relics: scatter centre. Race: ring path. Delivery: [from, to]. */
  points: [number, number][];
  /** Ring heights for races (metres above ground). */
  heights?: number[];
  timeLimit?: number;
  count?: number;
  reward: { shards: number; item?: string };
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  pos: [number, number];
  yaw: number;
  look: PlayerLook;
  mission: string;
}

const villager = (o: Partial<PlayerLook>): PlayerLook => ({ ...DEFAULT_LOOK, inkReactive: false, capeStyle: 'none', ...o });

/** A point in a zone's secret city, `dx`/`dz` metres from its centre. */
const inCity = (zone: ZoneId, dx: number, dz: number): [number, number] => [CITIES[zone].x + dx, CITIES[zone].z + dz];
/** Ring of race gates around a city's walls. */
const cityRing = (zone: ZoneId, n: number, r: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => inCity(zone, Math.round(Math.sin((i / n) * Math.PI * 2) * r), Math.round(Math.cos((i / n) * Math.PI * 2) * r)));

const RR = (zone: ZoneId): number => Math.round(CITIES[zone].r * 0.58);
const RW = (zone: ZoneId): number => CITIES[zone].r - 3;
/** On the ring street at angle `a`. */
const ringAt = (zone: ZoneId, a: number): [number, number] => inCity(zone, Math.round(Math.sin(a) * RR(zone)), Math.round(Math.cos(a) * RR(zone)));
/** Inside the gate at angle `a` (0 north, π/2 east…). */
const gateAt = (zone: ZoneId, a: number): [number, number] => inCity(zone, Math.round(Math.sin(a) * (RW(zone) - 5)), Math.round(Math.cos(a) * (RW(zone) - 5)));
/** On top of a gatehouse pillar. */
const gateTop = (zone: ZoneId, a: number): [number, number] => inCity(zone, Math.round(Math.sin(a) * RW(zone) + Math.cos(a) * 4.5), Math.round(Math.cos(a) * RW(zone) - Math.sin(a) * 4.5));
/** A rooftop run: round the ring street, up a gatehouse, back to the plaza. */
const runRoute = (zone: ZoneId, start: number): [number, number][] => [
  ringAt(zone, start), ringAt(zone, start + 0.5), ringAt(zone, start + 1.0), gateTop(zone, Math.round((start + 1.4) / (Math.PI / 2)) * (Math.PI / 2)),
  ringAt(zone, start + 2.0), ringAt(zone, start + 2.5), ringAt(zone, start + 3.0), inCity(zone, 0, 9),
];
const RUN_HEIGHTS = [1.8, 1.8, 1.8, 1.6, 1.8, 1.8, 1.8, 1.8];

/** Act V allies (README §12.5): they live in the secret cities and fight beside you once you have helped them. */
export const ALLY_NPCS = ['edmund', 'leela', 'ada', 'isla'] as const;

export const MISSIONS: Record<ZoneId, { npcs: NpcDef[]; missions: MissionDef[] }> = {
  [ZoneId.Meadows]: {
    npcs: [
      { id: 'piyal', name: 'Old Scribe Piyal', role: 'Keeper of the meadow', pos: [-6, -62], yaw: 0.4, mission: 'm-breaker', look: villager({ skin: '#c98e62', hair: '#d8d8d8', top: '#e8e2d0', skirt: '#e8e2d0', legs: '#c9c2b0', hairStyle: 'short', outfit: 'robe', headgear: 'none', height: 0.95 }) },
      { id: 'ama', name: 'Crow-keeper Ama', role: 'Trainer of ink crows', pos: [24, -40], yaw: -0.6, mission: 'm-crowrace', look: villager({ hair: '#111111', top: '#2a2a32', skirt: '#4a4a52', legs: '#2a2a32', hairStyle: 'long', outfit: 'pants', capeStyle: 'scarf', cape: '#111111', headgear: 'hood' }) },
      { id: 'mala', name: 'Courier Mala', role: 'Fastest wheels in Hela', pos: [16, -60], yaw: -1.2, mission: 'm-dispatch', look: villager({ hair: '#5a2a12', top: '#f2a01e', skirt: '#3a2a1a', legs: '#2a2a2a', hairStyle: 'ponytail', outfit: 'pants', headgear: 'hat' }) },
      { id: 'edmund', name: 'Edmund', role: 'Last of the Ravensmoor watch', pos: inCity(ZoneId.Meadows, -9, 9), yaw: 2.4, mission: 'm-bells', look: heroById('edmund').look },
      { id: 'gwen', name: 'Gwen of the Crooked Tankard', role: 'Ravensmoor tavern keeper', pos: inCity(ZoneId.Meadows, 9, 9), yaw: -2.4, mission: 'm-letter', look: villager({ skin: '#f1c9a5', hair: '#a8743a', top: '#e8dcc0', skirt: '#6a3a1a', legs: '#4a3a2a', hairStyle: 'bun', outfit: 'skirt', headgear: 'none' }) },
      { id: 'tom', name: 'Tom the Lamplighter', role: 'Knows every roof in town', pos: inCity(ZoneId.Meadows, -11, -3), yaw: 1.6, mission: 'm-lamps', look: villager({ skin: '#e0ac86', hair: '#3a2a1a', top: '#5a6a3a', skirt: '#3a2a1a', legs: '#3a2a1a', hairStyle: 'short', outfit: 'pants', headgear: 'hat', height: 0.96 }) },
      { id: 'agnes', name: 'Widow Agnes', role: 'Too frightened to walk alone', pos: inCity(ZoneId.Meadows, 3, -11), yaw: 0.2, mission: 'm-escort', look: villager({ skin: '#e8c4a0', hair: '#d0d0d0', top: '#3a2a3a', skirt: '#2a1a2a', legs: '#1a1a1a', hairStyle: 'bun', outfit: 'robe', headgear: 'hood', height: 0.93 }) },
      { id: 'tissa', name: 'Tissa the Collector', role: 'Hunter of lost relics', pos: [-20, -48], yaw: 0.9, mission: 'm-relics', look: villager({ skin: '#a96f45', hair: '#2a1a12', top: '#6a5a3a', skirt: '#4a3a2a', legs: '#3a2a1a', hairStyle: 'bun', outfit: 'skirt' }) },
    ],
    missions: [
      { id: 'm-breaker', type: 'hunt', title: 'The Pennant Breaker', pitch: 'A brute has been snapping our red pennants on the eastern ridge. Banish it before it reaches the spawn banner.', objective: 'Banish the Pennant Breaker on the eastern ridge', done: 'The ridge is quiet again. Take these shards.', points: [[95, -25]], reward: { shards: 120, item: 'charm-lotus' } },
      { id: 'm-crowrace', type: 'race', title: 'Feathers on the Wind', pitch: 'Become the crow and pass through every ink ring before the sand runs out. My birds did it in forty breaths!', objective: 'Fly through the ink rings as a crow', done: 'Swift as my best bird. This feather is yours.', points: [[30, -10], [70, 30], [90, 90], [40, 140], [-30, 150], [-90, 100], [-80, 30], [-30, -20]], heights: [18, 26, 22, 30, 24, 20, 28, 16], timeLimit: 60, reward: { shards: 90, item: 'charm-feather' } },
      { id: 'm-dispatch', type: 'delivery', title: 'Urgent Dispatch', pitch: 'Take a tuk-tuk to the Fallen Tablets with this sealed scroll. The Yakshas read slowly — you have ninety seconds.', objective: 'Drive the scroll to the Fallen Tablets', done: 'Delivered with seconds to spare!', points: [[10, -58], [-118, 112]], timeLimit: 90, reward: { shards: 80, item: 'tea' } },
      { id: 'm-bells', type: 'relics', title: 'The Silent Bells', pitch: 'When Ravensmoor fell, the watch hid the clappers of the old bells all over town so no traitor could ring them. Find five, and the watch can call the city to arms again.', objective: 'Collect the hidden bell clappers in Ravensmoor', done: 'Five clappers. Ravensmoor will hear its bells again. My bow is yours, archer.', points: [inCity(ZoneId.Meadows, 0, 0)], count: 5, reward: { shards: 220, item: 'quiver-well' } },
      { id: 'm-letter', type: 'courier', title: 'A Letter for the Watch', pitch: 'The watch captain at the north gate needs this letter before the bell — run it over, love. On foot, mind; the cobbles are quicker than you think.', objective: 'Run the letter to the north gate of Ravensmoor', done: 'Delivered before the bell! Your next ale is on the house.', points: [inCity(ZoneId.Meadows, 9, 9), gateAt(ZoneId.Meadows, 0)], timeLimit: 45, reward: { shards: 120, item: 'tea' } },
      { id: 'm-lamps', type: 'rooftop', title: 'Lamplighter’s Run', pitch: 'I light Ravensmoor’s lamps faster than any man alive — over the gatehouse and back. Beat my time through the rings, no crow tricks.', objective: 'Run through the rings around Ravensmoor', done: 'Ha! Faster than me. The lamps are yours to light, archer.', points: runRoute(ZoneId.Meadows, 0.4), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 160, item: 'charm-feather' } },
      { id: 'm-escort', type: 'escort', title: 'Safe Passage', pitch: 'My son keeps the east gate. The streets are not safe any more… would you walk with me, archer? Slowly, please.', objective: 'Walk Widow Agnes safely to the east gate', done: 'Bless you, child. Here — my husband’s old charm.', points: [inCity(ZoneId.Meadows, 3, -11), gateAt(ZoneId.Meadows, Math.PI / 2)], timeLimit: 150, reward: { shards: 180, item: 'charm-lotus' } },
      { id: 'm-relics', type: 'relics', title: 'Shards of the Inkstone', pitch: 'The First Scribe’s inkstone shattered over Obelisk Hollow. Find five glowing shards for me.', objective: 'Collect inkstone shards in Obelisk Hollow', done: 'Five shards! The inkstone remembers.', points: [[132, 150]], count: 5, reward: { shards: 140, item: 'quiver-lacquer' } },
    ],
  },
  [ZoneId.Lanka]: {
    npcs: [
      { id: 'sunil', name: 'Tea Planter Sunil', role: 'Ella estate manager', pos: [-24, 14], yaw: 1.6, mission: 'l-tea', look: villager({ skin: '#a96f45', hair: '#111111', top: '#f4f2ec', skirt: '#f4f2ec', legs: '#2a2a2a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'ananda', name: 'Monk Ananda', role: 'Guardian of the Lion Rock', pos: [-36, 30], yaw: 2.4, mission: 'l-relics', look: villager({ skin: '#b9784f', hair: '#2a1a12', top: '#f2a01e', skirt: '#e88a14', legs: '#e88a14', hairStyle: 'short', outfit: 'robe', capeStyle: 'scarf', cape: '#f2a01e' }) },
      { id: 'perera', name: 'Station Master Perera', role: 'Nine Arch line', pos: [-46, -10], yaw: 0.2, mission: 'l-race', look: villager({ skin: '#c98e62', hair: '#2a2a2a', top: '#1f4fa0', skirt: '#1a1a2a', legs: '#1a1a2a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'gunapala', name: 'Gunapala', role: 'Vesak dansal keeper', pos: [-42, 12], yaw: 2.0, mission: 'l-vesak', look: villager({ skin: '#a96f45', hair: '#d8d8d8', top: '#f4f2ec', skirt: '#f4f2ec', legs: '#f4f2ec', hairStyle: 'short', outfit: 'robe', headgear: 'none', height: 0.95 }) },
      { id: 'sirisena', name: 'Basnayake Nilame Sirisena', role: 'Custodian of the Perahera', pos: [-24, -4], yaw: 0.6, mission: 'l-perahera', look: villager({ skin: '#b9784f', hair: '#2a1a12', top: '#f4f2ec', skirt: '#e2a72e', legs: '#f4f2ec', hairStyle: 'short', outfit: 'robe', capeStyle: 'scarf', cape: '#e2a72e', headgear: 'hat' }) },
      { id: 'leela', name: 'Leela', role: 'Harbour pilot of Galle Fort', pos: inCity(ZoneId.Lanka, 9, -9), yaw: -0.8, mission: 'l-ramparts', look: heroById('leela').look },
      { id: 'farah', name: 'Farah of the Spice House', role: 'Galle Fort merchant', pos: inCity(ZoneId.Lanka, 9, 9), yaw: -2.4, mission: 'l-manifest', look: villager({ skin: '#b9784f', hair: '#1b1b1b', top: '#f2c22e', skirt: '#2a8a7a', legs: '#e8e0d0', hairStyle: 'long', outfit: 'skirt', headgear: 'none' }) },
      { id: 'kumar', name: 'Kumar the Runner', role: 'Fastest feet on the ramparts', pos: inCity(ZoneId.Lanka, -11, -3), yaw: 1.6, mission: 'l-sprint', look: villager({ skin: '#8d5a3b', hair: '#111111', top: '#ffffff', skirt: '#2a4a8a', legs: '#2a4a8a', hairStyle: 'short', outfit: 'pants', headgear: 'none' }) },
      { id: 'nila-de-silva', name: 'Nalini de Silva', role: 'A merchant’s daughter', pos: inCity(ZoneId.Lanka, 3, -11), yaw: 0.2, mission: 'l-escort', look: villager({ skin: '#c98e62', hair: '#2a1a12', top: '#d0305a', skirt: '#f4f0e6', legs: '#e8e0d0', hairStyle: 'ponytail', outfit: 'skirt', headgear: 'hat', height: 0.95 }) },
      { id: 'nimali', name: 'Nimali the Tracker', role: 'Highland hunter', pos: [-8, 30], yaw: -2.2, mission: 'l-kumbha', look: villager({ skin: '#a96f45', hair: '#111111', top: '#2f6b34', skirt: '#3a3a2a', legs: '#2a2a1a', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'short', cape: '#2f6b34' }) },
    ],
    missions: [
      { id: 'l-tea', type: 'delivery', title: 'Fresh Leaves for the Village', pitch: 'The morning plucking is waiting at the estate bungalow. Drive it down to the village while it is still fresh — two minutes!', objective: 'Drive the tea from the estate to the village', done: 'Perfect leaves. Have a cup on me — and these shards.', points: [[200, -66], [-58, 66]], timeLimit: 120, reward: { shards: 110, item: 'tea' } },
      { id: 'l-relics', type: 'relics', title: 'The Mirror Wall Verses', pitch: 'Fragments of the old verses glow at the foot of Sigiriya. Gather five before the Yakshas trample them.', objective: 'Collect verse shards around the Lion Rock', done: 'The verses sing again. May the path be gentle.', points: [[0, 205]], count: 5, reward: { shards: 150, item: 'charm-elephant' } },
      { id: 'l-race', type: 'race', title: 'Racing the Night Mail', pitch: 'Fly the line like the night mail — under the bridge arches, over the tunnels. Beat the clock!', objective: 'Fly through the rings along the railway', done: 'Faster than the mail train! Here, a station reward.', points: [[-60, 0], [-95, -60], [-100, -120], [-95, -170], [-80, -230], [-40, -200], [-20, -130]], heights: [14, 12, 6, 8, 16, 22, 18], timeLimit: 55, reward: { shards: 100, item: 'charm-feather' } },
      { id: 'l-vesak', type: 'vesak', title: 'Vesak Night', pitch: 'It is the full moon of Vesak, but the Yakshas snuffed our lanterns. Light the eight Vesak koodu with fire. Crimson arrows will do.', objective: 'Light the Vesak lanterns with Crimson arrows', done: 'The village glows again. Come, eat at the dansal: it is free tonight!', points: [[-40, 30]], reward: { shards: 160, item: 'tea' } },
      { id: 'l-perahera', type: 'perahera', title: 'The Esala Perahera', pitch: 'The Perahera must reach the Lion Gate: the tusker, the dancers, the drummers. Yakshas will try to break it. Walk with us and keep the lead tusker safe.', objective: 'Escort the Perahera to the Lion Gate', done: 'The procession arrived in glory. The highlands will sing of your bow.', points: [[0, 111]], reward: { shards: 220, item: 'charm-elephant' } },
      { id: 'l-ramparts', type: 'race', title: 'Lamps on the Ramparts', pitch: 'Every night I fly the ramparts to check the harbour lamps. Become the crow and keep up with me — the smugglers watch for slow lamps.', objective: 'Fly through the rings around Galle Fort as a crow', done: 'Faster than the monsoon wind! I will sail with you — and shoot with you.', points: cityRing(ZoneId.Lanka, 8, 72), heights: [14, 20, 26, 18, 30, 22, 16, 24], timeLimit: 70, reward: { shards: 220, item: 'charm-feather' } },
      { id: 'l-manifest', type: 'courier', title: 'The Spice Manifest', pitch: 'The harbour clerk at the west gate must stamp this manifest before the tide turns. Run, archer — tuk-tuks are too slow in these lanes.', objective: 'Run the manifest to the west gate of Galle Fort', done: 'Stamped in time! Cinnamon money for you.', points: [inCity(ZoneId.Lanka, 9, 9), gateAt(ZoneId.Lanka, Math.PI * 1.5)], timeLimit: 45, reward: { shards: 120, item: 'tea' } },
      { id: 'l-sprint', type: 'rooftop', title: 'Rampart Sprint', pitch: 'Every boy in Galle has tried to beat me round the fort. Through the rings and over the gate — think you can?', objective: 'Run through the rings around Galle Fort', done: 'Nobody has ever done that! Take my lucky feather.', points: runRoute(ZoneId.Lanka, 1.2), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 160, item: 'charm-feather' } },
      { id: 'l-escort', type: 'escort', title: 'The Merchant’s Daughter', pitch: 'Father says I must not walk to the north gate alone, with the Red Quill about. Would you come with me?', objective: 'Walk Nalini safely to the north gate', done: 'Thank you! Father will hear how brave you were.', points: [inCity(ZoneId.Lanka, 3, -11), gateAt(ZoneId.Lanka, 0)], timeLimit: 150, reward: { shards: 180, item: 'charm-elephant' } },
      { id: 'l-kumbha', type: 'hunt', title: 'The Terrace Trampler', pitch: 'A huge Yakka is crushing the tea rows above the estate. Bring it down.', objective: 'Banish the Terrace Trampler on the tea hills', done: 'The pluckers can return. Thank you, archer.', points: [[170, -20]], reward: { shards: 130, item: 'bow-dunu' } },
    ],
  },
  [ZoneId.Wonders]: {
    npcs: [
      { id: 'rhea', name: 'Archivist Rhea', role: 'Cartographer of wonders', pos: [-30, -142], yaw: 0.5, mission: 'w-relics', look: villager({ skin: '#e0ac86', hair: '#8a4a2a', top: '#5a3fd6', skirt: '#2b2a33', legs: '#2b2a33', hairStyle: 'long', outfit: 'robe', headgear: 'circlet' }) },
      { id: 'marcus', name: 'Gladiator Marcus', role: 'Last of the arena', pos: [6, -120], yaw: -0.3, mission: 'w-bull', look: villager({ skin: '#c98e62', hair: '#2a1a12', top: '#8a6a3a', skirt: '#b5121b', legs: '#5a4a3a', hairStyle: 'short', outfit: 'skirt', capeStyle: 'short', cape: '#b5121b' }) },
      { id: 'inti', name: 'Courier Inti', role: 'Runner of the high roads', pos: [-4, -152], yaw: 0.0, mission: 'w-courier', look: villager({ skin: '#a96f45', hair: '#111111', top: '#e0102f', skirt: '#f2a01e', legs: '#2a2a2a', hairStyle: 'twin', outfit: 'pants', headgear: 'none' }) },
      { id: 'ada', name: 'Ada', role: 'Inspector of the Kingsbridge watch', pos: inCity(ZoneId.Wonders, -9, -9), yaw: 0.8, mission: 'w-ripper', look: heroById('ada').look },
      { id: 'pip', name: 'Pip the Newsboy', role: 'Sells the Kingsbridge Gazette', pos: inCity(ZoneId.Wonders, 9, 9), yaw: -2.4, mission: 'w-paper', look: villager({ skin: '#f1c9a5', hair: '#6b4a2a', top: '#4a4a5a', skirt: '#2a2a32', legs: '#2a2a32', hairStyle: 'short', outfit: 'pants', headgear: 'hat', height: 0.9, build: 0.86 }) },
      { id: 'sweep', name: 'Bert the Sweep', role: 'Chimney sweep, roof runner', pos: inCity(ZoneId.Wonders, -11, -3), yaw: 1.6, mission: 'w-chimney', look: villager({ skin: '#e0ac86', hair: '#1a1a1a', top: '#2a2a2a', skirt: '#1a1a1a', legs: '#1a1a1a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'hale', name: 'Dr. Hale', role: 'The fog district’s physician', pos: inCity(ZoneId.Wonders, 3, -11), yaw: 0.2, mission: 'w-escort', look: villager({ skin: '#f1d0b5', hair: '#8a8a8a', top: '#1a1a24', skirt: '#2a2a2a', legs: '#1a1a1a', hairStyle: 'short', outfit: 'robe', headgear: 'hat', height: 1.0 }) },
      { id: 'chen', name: 'Wind-reader Chen', role: 'Watcher of the Wall', pos: [-40, -130], yaw: 1.2, mission: 'w-race', look: villager({ skin: '#e8c29a', hair: '#111111', top: '#1e3bd6', skirt: '#1a1a2a', legs: '#1a1a2a', hairStyle: 'bun', outfit: 'robe', capeStyle: 'scarf', cape: '#e0102f' }) },
    ],
    missions: [
      { id: 'w-relics', type: 'relics', title: 'Pages of the Atlas', pitch: 'Pages of my atlas blew across the Colosseum. Five, all glowing. Please find them.', objective: 'Collect atlas pages around the Colosseum', done: 'My atlas is whole again. Thank you!', points: [[0, 150]], count: 5, reward: { shards: 150, item: 'quiver-well' } },
      { id: 'w-bull', type: 'hunt', title: 'The Bronze Bull', pitch: 'A bronze-crowned brute stalks the Garden of the Taj. Face it, as I once faced the lions.', objective: 'Banish the Bronze Bull in the Taj gardens', done: 'A worthy fight. Take my old charm.', points: [[-150, -90]], reward: { shards: 140, item: 'charm-sun' } },
      { id: 'w-courier', type: 'delivery', title: 'Message to the Wall', pitch: 'Drive this message to the Wall Gate before the beacons are lit — eighty seconds!', objective: 'Drive the message to the Great Wall gate', done: 'Message received. The beacons stay dark tonight.', points: [[-13, -130], [160, 118]], timeLimit: 80, reward: { shards: 100, item: 'tea' } },
      { id: 'w-ripper', type: 'hunt', title: 'The Fog Ripper', pitch: 'Something with too many teeth walks Kingsbridge’s back lanes when the fog is thick. Three of my constables went in. None came out. Find it, archer.', objective: 'Banish the Fog Ripper in the lanes of Kingsbridge', done: 'Case closed. Kingsbridge owes you, and so do I — I will watch your back from now on.', points: [inCity(ZoneId.Wonders, 30, -24)], reward: { shards: 240, item: 'charm-sun' } },
      { id: 'w-paper', type: 'courier', title: 'Extra! Extra!', pitch: 'The magistrate’s clerk at the south gate pays double for the first Gazette. I’ve got a stitch — run it for me, guv?', objective: 'Run the Gazette to the south gate of Kingsbridge', done: 'Double pay! Half’s yours, fair’s fair.', points: [inCity(ZoneId.Wonders, 9, 9), gateAt(ZoneId.Wonders, Math.PI)], timeLimit: 45, reward: { shards: 120, item: 'tea' } },
      { id: 'w-chimney', type: 'rooftop', title: 'The Sweep’s Dash', pitch: 'Chim-chiminey! I can cross Kingsbridge without touching the cobbles twice. Through my rings, over the gatehouse, and back — go!', objective: 'Run through the rings around Kingsbridge', done: 'Blimey, you’re quick! Have my lucky brush-feather.', points: runRoute(ZoneId.Wonders, 2.2), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 160, item: 'charm-feather' } },
      { id: 'w-escort', type: 'escort', title: 'The Doctor’s Rounds', pitch: 'A child is sick by the east gate, and the fog is full of teeth tonight. Walk with me, archer — I cannot hold a bow and a bag at once.', objective: 'Walk Dr. Hale safely to the east gate', done: 'Just in time. The child will live — thanks to you.', points: [inCity(ZoneId.Wonders, 3, -11), gateAt(ZoneId.Wonders, Math.PI / 2)], timeLimit: 150, reward: { shards: 180, item: 'charm-sun' } },
      { id: 'w-race', type: 'race', title: 'Dragon’s Spine', pitch: 'Fly the Great Wall from tower to tower as a crow. The wind will help the brave.', objective: 'Fly through the rings along the Great Wall', done: 'You rode the dragon’s spine! Here is your reward.', points: [[180, -150], [215, -90], [225, -10], [195, 60], [180, 130], [210, 210]], heights: [20, 26, 22, 30, 24, 28], timeLimit: 50, reward: { shards: 110, item: 'bow-swift' } },
    ],
  },
  [ZoneId.Highlands]: {
    npcs: [
      { id: 'isla', name: 'Isla MacRae', role: 'Ghillie of Dunmarrow', pos: inCity(ZoneId.Highlands, -9, 9), yaw: 2.4, mission: 'h-kelpie', look: heroById('isla').look },
      { id: 'hamish', name: 'Hamish the Distiller', role: 'Keeper of the Dunmarrow still', pos: inCity(ZoneId.Highlands, 9, 9), yaw: -2.4, mission: 'h-cask', look: villager({ skin: '#f1c9a5', hair: '#a8743a', top: '#e8e0d0', skirt: '#1e4a2a', legs: '#5a4a3a', hairStyle: 'short', outfit: 'robe', headgear: 'hat', build: 1.2 }) },
      { id: 'callum', name: 'Callum the Slater', role: 'Roofs every gable in the burgh', pos: inCity(ZoneId.Highlands, -11, -3), yaw: 1.6, mission: 'h-slates', look: villager({ skin: '#e8c4a0', hair: '#3a2a1a', top: '#5a6a5a', skirt: '#3a3a3a', legs: '#3a3a3a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'elspeth', name: 'Old Elspeth', role: 'Spinner of the Wool Exchange', pos: inCity(ZoneId.Highlands, 3, -11), yaw: 0.2, mission: 'h-escort', look: villager({ skin: '#f1d0b5', hair: '#e8e8e8', top: '#2a3a5a', skirt: '#8a1a1a', legs: '#2a2a2a', hairStyle: 'bun', outfit: 'robe', headgear: 'hood', height: 0.92 }) },
      { id: 'fergus', name: 'Fergus the Piper', role: 'Plays the lament on the shore', pos: [14, -176], yaw: 0.3, mission: 'h-stones', look: villager({ skin: '#e0ac86', hair: '#6b4a2a', top: '#1e4a2a', skirt: '#8a1a1a', legs: '#e8e0d0', hairStyle: 'short', outfit: 'skirt', headgear: 'hat' }) },
    ],
    missions: [
      { id: 'h-kelpie', type: 'hunt', title: 'The Each-Uisge', pitch: 'A water-horse has come up out of the loch, black as peat, and it drags folk under. My father’s bow could not touch it. Yours might.', objective: 'Banish the Each-Uisge on the loch shore', done: 'It is gone back to the dark water. I will walk the bens with you now, archer — wherever you go.', points: [[-140, -140]], reward: { shards: 260, item: 'charm-feather' } },
      { id: 'h-cask', type: 'courier', title: 'The Laird’s Cask', pitch: 'The gatekeeper at the south port is owed a dram before the bell, and I promised it warm. Run it, lass — no cart, the cobbles crack the casks.', objective: 'Run the cask to the south gate of Dunmarrow', done: 'Just in time! Here — and a wee bit for the road.', points: [inCity(ZoneId.Highlands, 9, 9), gateAt(ZoneId.Highlands, Math.PI)], timeLimit: 45, reward: { shards: 130, item: 'tea' } },
      { id: 'h-slates', type: 'rooftop', title: 'Over the Gables', pitch: 'I slate every roof in Dunmarrow and never touch the street. Through my rings, over the gatehouse and home — faster than me, if you can.', objective: 'Run through the rings around Dunmarrow', done: 'Ye’re lighter on the slates than a cat. Take my lucky feather.', points: runRoute(ZoneId.Highlands, 0.8), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 170, item: 'charm-feather' } },
      { id: 'h-escort', type: 'escort', title: 'Wool for the Weaver', pitch: 'My grandson weaves by the west port, and the mist has eyes in it these nights. Walk with an old woman, will you?', objective: 'Walk Old Elspeth safely to the west gate', done: 'There now. Take this — I spun it for a braver soul than me.', points: [inCity(ZoneId.Highlands, 3, -11), gateAt(ZoneId.Highlands, Math.PI * 1.5)], timeLimit: 150, reward: { shards: 190, item: 'charm-lotus' } },
      { id: 'h-stones', type: 'relics', title: 'The Singing Stones', pitch: 'The Stones of Callan have lost their voices — five song-stones, scattered round the circle. Bring them back and I will play them home.', objective: 'Collect the song-stones around the Stones of Callan', done: 'Hear that? The circle is singing again. Thank you, archer.', points: [[HIGHLANDS.stones[0], HIGHLANDS.stones[1]]], count: 5, reward: { shards: 230, item: 'quiver-well' } },
    ],
  },
  [ZoneId.Yamato]: {
    npcs: [
      { id: 'hana', name: 'Shrine Maiden Hana', role: 'Keeps the fox shrine on the torii hill', pos: [14, -176], yaw: 0.3, mission: 'y-kitsune', look: villager({ skin: '#f1d0b5', hair: '#111111', top: '#ffffff', skirt: '#c8321e', legs: '#ffffff', hairStyle: 'long', outfit: 'robe', headgear: 'none' }) },
      { id: 'sayo', name: 'Sayo the Lantern Maker', role: 'Paper and light for every street in Kyōhana', pos: inCity(ZoneId.Yamato, -9, 9), yaw: 2.4, mission: 'y-lanterns', look: villager({ skin: '#f1c9a5', hair: '#1b1b1b', top: '#6a2a4a', skirt: '#1e2a5a', legs: '#e8e0d0', hairStyle: 'bun', outfit: 'robe' }) },
      { id: 'genzo', name: 'Old Genzō the Brewer', role: 'Brews the town’s plum wine', pos: inCity(ZoneId.Yamato, 9, 9), yaw: -2.4, mission: 'y-sake', look: villager({ skin: '#e0ac86', hair: '#d0d0d0', top: '#1e2a5a', skirt: '#3a2a2a', legs: '#2a2a2a', hairStyle: 'short', outfit: 'robe', height: 0.94 }) },
      { id: 'kaito', name: 'Kaito the Roof-Tiler', role: 'Lays every tile from the gate to the pagoda', pos: inCity(ZoneId.Yamato, -11, -3), yaw: 1.6, mission: 'y-roofs', look: villager({ skin: '#e0ac86', hair: '#1b1b1b', top: '#3a5a3a', skirt: '#2a2a2a', legs: '#2a2a2a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'oyuki', name: 'Lady Oyuki', role: 'A merchant’s widow, afraid of the night streets', pos: inCity(ZoneId.Yamato, 3, -11), yaw: 0.2, mission: 'y-escort', look: villager({ skin: '#f1d0b5', hair: '#1b1b1b', top: '#a8452a', skirt: '#6a2a4a', legs: '#f4f0e6', hairStyle: 'bun', outfit: 'robe', height: 0.93 }) },
      { id: 'tadashi', name: 'Tadashi the Crane-Keeper', role: 'Feeds the white cranes on the lake', pos: [-56, -18], yaw: -0.8, mission: 'y-cranes', look: villager({ skin: '#c98e62', hair: '#8a8a8a', top: '#e8dcc4', skirt: '#5a4a3a', legs: '#3a2a1a', hairStyle: 'short', outfit: 'pants', headgear: 'hat' }) },
      { id: 'rin', name: 'Courier Rin', role: 'Rides the old capital road', pos: [22, -170], yaw: -0.4, mission: 'y-tea', look: villager({ skin: '#e0ac86', hair: '#1b1b1b', top: '#c8321e', skirt: '#1e2a5a', legs: '#2a2a2a', hairStyle: 'ponytail', outfit: 'pants', headgear: 'hat' }) },
    ],
    missions: [
      { id: 'y-kitsune', type: 'hunt', title: 'The Nine-Tailed Fox', pitch: 'A fox with nine tails of red ink has taken the offerings from Inari’s hill and taught the Yakshas its tricks. Climb through the torii and send it back to the dark.', objective: 'Banish the nine-tailed fox on the torii hill', done: 'The torii are quiet again. Inari will remember your arrows.', points: [[YAMATO.inari[0] + 30, YAMATO.inari[1] + 40]], reward: { shards: 240, item: 'charm-feather' } },
      { id: 'y-lanterns', type: 'relics', title: 'Lanterns for the Obon Dance', pitch: 'The wind tore my paper lanterns from their strings and scattered them through Kyōhana. Find five before the dance, or the ancestors will lose their way home.', objective: 'Collect the scattered paper lanterns in Kyōhana', done: 'Five lanterns — the ancestors will find the way. Wear this for the dance.', points: [inCity(ZoneId.Yamato, 0, 0)], count: 5, reward: { shards: 220, item: 'charm-lotus' } },
      { id: 'y-sake', type: 'courier', title: 'Plum Wine for the Gate', pitch: 'The gate captain at the north gate is owed a flask before the evening drum. Run it — on foot, mind; horses spill more than they carry.', objective: 'Run the plum wine to the north gate of Kyōhana', done: 'Before the drum! The captain will toast your name.', points: [inCity(ZoneId.Yamato, 9, 9), gateAt(ZoneId.Yamato, 0)], timeLimit: 45, reward: { shards: 130, item: 'tea' } },
      { id: 'y-roofs', type: 'rooftop', title: 'Across the Kawara', pitch: 'I walk the tiles from the gate to the pagoda every morning and never touch the street. Through my rings, over the gate tower and home — if your feet are quiet enough.', objective: 'Run through the rings around Kyōhana', done: 'Not a single tile cracked. You walk like a cat on a temple roof.', points: runRoute(ZoneId.Yamato, 0.3), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 170, item: 'charm-feather' } },
      { id: 'y-escort', type: 'escort', title: 'The Widow’s Lantern', pitch: 'My son keeps the east gate, and the Quill’s men watch the lanes after dark. Walk with me, archer — slowly; my geta are not made for running.', objective: 'Walk Lady Oyuki safely to the east gate', done: 'Thank you. Take this charm — my husband carried it at Sekigahara.', points: [inCity(ZoneId.Yamato, 3, -11), gateAt(ZoneId.Yamato, Math.PI / 2)], timeLimit: 150, reward: { shards: 190, item: 'charm-sun' } },
      { id: 'y-cranes', type: 'race', title: 'Flight of the Thousand Cranes', pitch: 'Fold yourself into a crow and follow my cranes: over the golden pavilion, round the castle and home past the pagoda, before the incense burns down.', objective: 'Fly through the ink rings as a crow', done: 'The cranes bowed to you. Here — a feather from the eldest.', points: [[-80, 20], [-128, 52], [-60, 120], [60, 140], [150, 120], [150, 40], [60, -40], [0, -120]], heights: [14, 22, 18, 24, 40, 26, 30, 16], timeLimit: 70, reward: { shards: 160, item: 'charm-feather' } },
      { id: 'y-tea', type: 'delivery', title: 'Tea for the Great Buddha', pitch: 'The monks of the Great Buddha Hall await the first tea of spring. Ride it there before it cools — eighty breaths, no more.', objective: 'Ride the tea to the Great Buddha Hall', done: 'Still warm! The monks will chant your name tonight.', points: [[16, -176], [YAMATO.todaiji[0] - 30, YAMATO.todaiji[1] - 30]], timeLimit: 80, reward: { shards: 110, item: 'tea' } },
    ],
  },
  [ZoneId.Joseon]: {
    npcs: [
      { id: 'bongsu', name: 'Ferryman Bong-su', role: 'Poles the ferry across the Han', pos: [14, -176], yaw: 0.3, mission: 'j-dokkaebi', look: villager({ skin: '#c98e62', hair: '#1b1b1b', top: '#f4f0e6', skirt: '#f4f0e6', legs: '#e8e0d0', hairStyle: 'bun', outfit: 'pants', headgear: 'hat' }) },
      { id: 'seoah', name: 'Seo-ah the Lantern Maker', role: 'Makes lotus lanterns for the Buddha’s birthday', pos: inCity(ZoneId.Joseon, -9, 9), yaw: 2.4, mission: 'j-lanterns', look: villager({ skin: '#f1d0b5', hair: '#1b1b1b', top: '#e88aa0', skirt: '#c8321e', legs: '#f4f0e6', hairStyle: 'long', outfit: 'skirt' }) },
      { id: 'haeun', name: 'Potter Ha-eun', role: 'Fires celadon the colour of spring water', pos: inCity(ZoneId.Joseon, 9, 9), yaw: -2.4, mission: 'j-celadon', look: villager({ skin: '#e8c4a0', hair: '#1b1b1b', top: '#7ab8a0', skirt: '#2a5aa8', legs: '#f4f0e6', hairStyle: 'bun', outfit: 'skirt' }) },
      { id: 'doyun', name: 'Do-yun the Tile Setter', role: 'Knows the curve of every roof in Hanyang', pos: inCity(ZoneId.Joseon, -11, -3), yaw: 1.6, mission: 'j-tiles', look: villager({ skin: '#e0ac86', hair: '#1b1b1b', top: '#f4f0e6', skirt: '#3a3a3a', legs: '#e8e0d0', hairStyle: 'short', outfit: 'pants' }) },
      { id: 'scholarkim', name: 'Scholar Kim', role: 'Bound for the civil examination, and not brave', pos: inCity(ZoneId.Joseon, 3, -11), yaw: 0.2, mission: 'j-escort', look: villager({ skin: '#f1d0b5', hair: '#1b1b1b', top: '#f4f0e6', skirt: '#4a6aa8', legs: '#f4f0e6', hairStyle: 'bun', outfit: 'robe', headgear: 'hat' }) },
      { id: 'minjun', name: 'Kite Flyer Min-jun', role: 'Flies kites from the star-gazing tower', pos: [96, 16], yaw: 2.6, mission: 'j-kites', look: villager({ skin: '#e0ac86', hair: '#1b1b1b', top: '#f2c84a', skirt: '#c8321e', legs: '#f4f0e6', hairStyle: 'short', outfit: 'pants', height: 0.92 }) },
      { id: 'jae', name: 'Royal Messenger Jae', role: 'Carries the king’s seal', pos: [22, -170], yaw: -0.4, mission: 'j-edict', look: villager({ skin: '#e0ac86', hair: '#1b1b1b', top: '#c8321e', skirt: '#2a2a2a', legs: '#2a2a2a', hairStyle: 'short', outfit: 'robe', headgear: 'hat' }) },
    ],
    missions: [
      { id: 'j-dokkaebi', type: 'hunt', title: 'The Dokkaebi of the Reeds', pitch: 'A dokkaebi with an ink club has been sinking my ferry from the reed bank — it laughs as the boat goes down. It is no prankster any more. Banish it.', objective: 'Banish the dokkaebi on the reed bank', done: 'Its club is broken and the reeds are still. Cross for free, archer, whenever you like.', points: [[-150, 70]], reward: { shards: 240, item: 'charm-feather' } },
      { id: 'j-lanterns', type: 'relics', title: 'Lotus Lanterns', pitch: 'The Quill’s men tipped my lotus lanterns into the lanes of Hanyang. Five are missing, and the Buddha’s birthday is tomorrow.', objective: 'Collect the lost lotus lanterns in Hanyang', done: 'Five lotuses, all unbroken. Hanyang will glow tomorrow night.', points: [inCity(ZoneId.Joseon, 0, 0)], count: 5, reward: { shards: 220, item: 'charm-lotus' } },
      { id: 'j-celadon', type: 'courier', title: 'A Vase of Spring Water', pitch: 'The gate officer at the south gate ordered a celadon vase for his mother. Carry it on foot — no horse, it would crack — and be quick, the kiln master is watching.', objective: 'Run the celadon vase to the south gate of Hanyang', done: 'Not a scratch! The officer’s mother will weep for joy.', points: [inCity(ZoneId.Joseon, 9, 9), gateAt(ZoneId.Joseon, Math.PI)], timeLimit: 45, reward: { shards: 130, item: 'tea' } },
      { id: 'j-tiles', type: 'rooftop', title: 'The Curve of the Eaves', pitch: 'Every roof in Hanyang sweeps up at the corners like a crane’s wing. Run them with me — through my rings, over the gate pavilion and home.', objective: 'Run through the rings around Hanyang', done: 'Light as a magpie. Take this — it brings luck to roof-walkers.', points: runRoute(ZoneId.Joseon, 1.1), heights: RUN_HEIGHTS, timeLimit: 120, reward: { shards: 170, item: 'charm-feather' } },
      { id: 'j-escort', type: 'escort', title: 'The Examination Road', pitch: 'The examination hall is past the west gate, and I hear the Quill waylays scholars for their brushes. Walk with me, archer? My courage is all in my books.', objective: 'Walk Scholar Kim safely to the west gate', done: 'I will pass, I know it now! Keep this brush-charm for luck.', points: [inCity(ZoneId.Joseon, 3, -11), gateAt(ZoneId.Joseon, Math.PI * 1.5)], timeLimit: 150, reward: { shards: 190, item: 'charm-sun' } },
      { id: 'j-kites', type: 'race', title: 'Kites over the Kingdom', pitch: 'My kites fly from the star-gazing tower to the palace roofs and back. Be the crow and follow them — before the wind changes!', objective: 'Fly through the ink rings as a crow', done: 'You flew higher than my best kite. Take its tail-feather.', points: [[110, 50], [60, 120], [10, 170], [-60, 200], [-120, 120], [-90, 0], [20, -40], [100, 20]], heights: [16, 22, 30, 24, 20, 18, 22, 14], timeLimit: 70, reward: { shards: 160, item: 'charm-feather' } },
      { id: 'j-edict', type: 'delivery', title: 'The King’s Edict', pitch: 'This edict must reach the commander of Hwaseong before the beacon fires are lit. Ride — eighty breaths!', objective: 'Ride the edict to the fortress of Hwaseong', done: 'The commander has it. The beacons stay dark tonight.', points: [[16, -176], [JOSEON.fortress[0] - 40, JOSEON.fortress[1] - 20]], timeLimit: 80, reward: { shards: 110, item: 'tea' } },
    ],
  },
};
