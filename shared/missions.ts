import { CITIES, ZoneId } from './terrain';
import { heroById } from './heroes';
import type { PlayerLook } from './protocol';
import { DEFAULT_LOOK } from './protocol';

export type MissionType = 'hunt' | 'relics' | 'race' | 'delivery' | 'vesak' | 'perahera';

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

/** Act V allies (README §12.5): they live in the secret cities and fight beside you once you have helped them. */
export const ALLY_NPCS = ['edmund', 'leela', 'ada'] as const;

export const MISSIONS: Record<ZoneId, { npcs: NpcDef[]; missions: MissionDef[] }> = {
  [ZoneId.Meadows]: {
    npcs: [
      { id: 'piyal', name: 'Old Scribe Piyal', role: 'Keeper of the meadow', pos: [-6, -62], yaw: 0.4, mission: 'm-breaker', look: villager({ skin: '#c98e62', hair: '#d8d8d8', top: '#e8e2d0', skirt: '#e8e2d0', legs: '#c9c2b0', hairStyle: 'short', outfit: 'robe', headgear: 'none', height: 0.95 }) },
      { id: 'ama', name: 'Crow-keeper Ama', role: 'Trainer of ink crows', pos: [24, -40], yaw: -0.6, mission: 'm-crowrace', look: villager({ hair: '#111111', top: '#2a2a32', skirt: '#4a4a52', legs: '#2a2a32', hairStyle: 'long', outfit: 'pants', capeStyle: 'scarf', cape: '#111111', headgear: 'hood' }) },
      { id: 'mala', name: 'Courier Mala', role: 'Fastest wheels in Hela', pos: [16, -60], yaw: -1.2, mission: 'm-dispatch', look: villager({ hair: '#5a2a12', top: '#f2a01e', skirt: '#3a2a1a', legs: '#2a2a2a', hairStyle: 'ponytail', outfit: 'pants', headgear: 'hat' }) },
      { id: 'edmund', name: 'Edmund', role: 'Last of the Ravensmoor watch', pos: inCity(ZoneId.Meadows, -9, 9), yaw: 2.4, mission: 'm-bells', look: heroById('edmund').look },
      { id: 'tissa', name: 'Tissa the Collector', role: 'Hunter of lost relics', pos: [-20, -48], yaw: 0.9, mission: 'm-relics', look: villager({ skin: '#a96f45', hair: '#2a1a12', top: '#6a5a3a', skirt: '#4a3a2a', legs: '#3a2a1a', hairStyle: 'bun', outfit: 'skirt' }) },
    ],
    missions: [
      { id: 'm-breaker', type: 'hunt', title: 'The Pennant Breaker', pitch: 'A brute has been snapping our red pennants on the eastern ridge. Banish it before it reaches the spawn banner.', objective: 'Banish the Pennant Breaker on the eastern ridge', done: 'The ridge is quiet again. Take these shards.', points: [[95, -25]], reward: { shards: 120, item: 'charm-lotus' } },
      { id: 'm-crowrace', type: 'race', title: 'Feathers on the Wind', pitch: 'Become the crow and pass through every ink ring before the sand runs out. My birds did it in forty breaths!', objective: 'Fly through the ink rings as a crow', done: 'Swift as my best bird. This feather is yours.', points: [[30, -10], [70, 30], [90, 90], [40, 140], [-30, 150], [-90, 100], [-80, 30], [-30, -20]], heights: [18, 26, 22, 30, 24, 20, 28, 16], timeLimit: 60, reward: { shards: 90, item: 'charm-feather' } },
      { id: 'm-dispatch', type: 'delivery', title: 'Urgent Dispatch', pitch: 'Take a tuk-tuk to the Fallen Tablets with this sealed scroll. The Yakshas read slowly — you have ninety seconds.', objective: 'Drive the scroll to the Fallen Tablets', done: 'Delivered with seconds to spare!', points: [[10, -58], [-118, 112]], timeLimit: 90, reward: { shards: 80, item: 'tea' } },
      { id: 'm-bells', type: 'relics', title: 'The Silent Bells', pitch: 'When Ravensmoor fell, the watch hid the clappers of the old bells all over town so no traitor could ring them. Find five, and the watch can call the city to arms again.', objective: 'Collect the hidden bell clappers in Ravensmoor', done: 'Five clappers. Ravensmoor will hear its bells again. My bow is yours, archer.', points: [inCity(ZoneId.Meadows, 0, 0)], count: 5, reward: { shards: 220, item: 'quiver-well' } },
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
      { id: 'nimali', name: 'Nimali the Tracker', role: 'Highland hunter', pos: [-8, 30], yaw: -2.2, mission: 'l-kumbha', look: villager({ skin: '#a96f45', hair: '#111111', top: '#2f6b34', skirt: '#3a3a2a', legs: '#2a2a1a', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'short', cape: '#2f6b34' }) },
    ],
    missions: [
      { id: 'l-tea', type: 'delivery', title: 'Fresh Leaves for the Village', pitch: 'The morning plucking is waiting at the estate bungalow. Drive it down to the village while it is still fresh — two minutes!', objective: 'Drive the tea from the estate to the village', done: 'Perfect leaves. Have a cup on me — and these shards.', points: [[200, -66], [-58, 66]], timeLimit: 120, reward: { shards: 110, item: 'tea' } },
      { id: 'l-relics', type: 'relics', title: 'The Mirror Wall Verses', pitch: 'Fragments of the old verses glow at the foot of Sigiriya. Gather five before the Yakshas trample them.', objective: 'Collect verse shards around the Lion Rock', done: 'The verses sing again. May the path be gentle.', points: [[0, 205]], count: 5, reward: { shards: 150, item: 'charm-elephant' } },
      { id: 'l-race', type: 'race', title: 'Racing the Night Mail', pitch: 'Fly the line like the night mail — under the bridge arches, over the tunnels. Beat the clock!', objective: 'Fly through the rings along the railway', done: 'Faster than the mail train! Here, a station reward.', points: [[-60, 0], [-95, -60], [-100, -120], [-95, -170], [-80, -230], [-40, -200], [-20, -130]], heights: [14, 12, 6, 8, 16, 22, 18], timeLimit: 55, reward: { shards: 100, item: 'charm-feather' } },
      { id: 'l-vesak', type: 'vesak', title: 'Vesak Night', pitch: 'It is the full moon of Vesak, but the Yakshas snuffed our lanterns. Light the eight Vesak koodu with fire. Crimson arrows will do.', objective: 'Light the Vesak lanterns with Crimson arrows', done: 'The village glows again. Come, eat at the dansal: it is free tonight!', points: [[-40, 30]], reward: { shards: 160, item: 'tea' } },
      { id: 'l-perahera', type: 'perahera', title: 'The Esala Perahera', pitch: 'The Perahera must reach the Lion Gate: the tusker, the dancers, the drummers. Yakshas will try to break it. Walk with us and keep the lead tusker safe.', objective: 'Escort the Perahera to the Lion Gate', done: 'The procession arrived in glory. The highlands will sing of your bow.', points: [[0, 111]], reward: { shards: 220, item: 'charm-elephant' } },
      { id: 'l-ramparts', type: 'race', title: 'Lamps on the Ramparts', pitch: 'Every night I fly the ramparts to check the harbour lamps. Become the crow and keep up with me — the smugglers watch for slow lamps.', objective: 'Fly through the rings around Galle Fort as a crow', done: 'Faster than the monsoon wind! I will sail with you — and shoot with you.', points: cityRing(ZoneId.Lanka, 8, 72), heights: [14, 20, 26, 18, 30, 22, 16, 24], timeLimit: 70, reward: { shards: 220, item: 'charm-feather' } },
      { id: 'l-kumbha', type: 'hunt', title: 'The Terrace Trampler', pitch: 'A huge Yakka is crushing the tea rows above the estate. Bring it down.', objective: 'Banish the Terrace Trampler on the tea hills', done: 'The pluckers can return. Thank you, archer.', points: [[170, -20]], reward: { shards: 130, item: 'bow-dunu' } },
    ],
  },
  [ZoneId.Wonders]: {
    npcs: [
      { id: 'rhea', name: 'Archivist Rhea', role: 'Cartographer of wonders', pos: [-30, -142], yaw: 0.5, mission: 'w-relics', look: villager({ skin: '#e0ac86', hair: '#8a4a2a', top: '#5a3fd6', skirt: '#2b2a33', legs: '#2b2a33', hairStyle: 'long', outfit: 'robe', headgear: 'circlet' }) },
      { id: 'marcus', name: 'Gladiator Marcus', role: 'Last of the arena', pos: [6, -120], yaw: -0.3, mission: 'w-bull', look: villager({ skin: '#c98e62', hair: '#2a1a12', top: '#8a6a3a', skirt: '#b5121b', legs: '#5a4a3a', hairStyle: 'short', outfit: 'skirt', capeStyle: 'short', cape: '#b5121b' }) },
      { id: 'inti', name: 'Courier Inti', role: 'Runner of the high roads', pos: [-4, -152], yaw: 0.0, mission: 'w-courier', look: villager({ skin: '#a96f45', hair: '#111111', top: '#e0102f', skirt: '#f2a01e', legs: '#2a2a2a', hairStyle: 'twin', outfit: 'pants', headgear: 'none' }) },
      { id: 'ada', name: 'Ada', role: 'Inspector of the Kingsbridge watch', pos: inCity(ZoneId.Wonders, -9, -9), yaw: 0.8, mission: 'w-ripper', look: heroById('ada').look },
      { id: 'chen', name: 'Wind-reader Chen', role: 'Watcher of the Wall', pos: [-40, -130], yaw: 1.2, mission: 'w-race', look: villager({ skin: '#e8c29a', hair: '#111111', top: '#1e3bd6', skirt: '#1a1a2a', legs: '#1a1a2a', hairStyle: 'bun', outfit: 'robe', capeStyle: 'scarf', cape: '#e0102f' }) },
    ],
    missions: [
      { id: 'w-relics', type: 'relics', title: 'Pages of the Atlas', pitch: 'Pages of my atlas blew across the Colosseum. Five, all glowing. Please find them.', objective: 'Collect atlas pages around the Colosseum', done: 'My atlas is whole again. Thank you!', points: [[0, 150]], count: 5, reward: { shards: 150, item: 'quiver-well' } },
      { id: 'w-bull', type: 'hunt', title: 'The Bronze Bull', pitch: 'A bronze-crowned brute stalks the Garden of the Taj. Face it, as I once faced the lions.', objective: 'Banish the Bronze Bull in the Taj gardens', done: 'A worthy fight. Take my old charm.', points: [[-150, -90]], reward: { shards: 140, item: 'charm-sun' } },
      { id: 'w-courier', type: 'delivery', title: 'Message to the Wall', pitch: 'Drive this message to the Wall Gate before the beacons are lit — eighty seconds!', objective: 'Drive the message to the Great Wall gate', done: 'Message received. The beacons stay dark tonight.', points: [[-13, -130], [160, 118]], timeLimit: 80, reward: { shards: 100, item: 'tea' } },
      { id: 'w-ripper', type: 'hunt', title: 'The Fog Ripper', pitch: 'Something with too many teeth walks Kingsbridge’s back lanes when the fog is thick. Three of my constables went in. None came out. Find it, archer.', objective: 'Banish the Fog Ripper in the lanes of Kingsbridge', done: 'Case closed. Kingsbridge owes you, and so do I — I will watch your back from now on.', points: [inCity(ZoneId.Wonders, 30, -24)], reward: { shards: 240, item: 'charm-sun' } },
      { id: 'w-race', type: 'race', title: 'Dragon’s Spine', pitch: 'Fly the Great Wall from tower to tower as a crow. The wind will help the brave.', objective: 'Fly through the rings along the Great Wall', done: 'You rode the dragon’s spine! Here is your reward.', points: [[180, -150], [215, -90], [225, -10], [195, 60], [180, 130], [210, 210]], heights: [20, 26, 22, 30, 24, 28], timeLimit: 50, reward: { shards: 110, item: 'bow-swift' } },
    ],
  },
};
