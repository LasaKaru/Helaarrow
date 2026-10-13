/**
 * Story mode (README §5.6): "The Unfinished Scroll". A four-act campaign —
 * nineteen chapters across the three zones — from the first trial in the
 * meadow to the Last Page. Steps reuse the systems the world already has
 * (banner sieges, wardens, missions, NPCs, the colossus) and add combat
 * trials, weapon trials, mission chains and level gates, framed by short
 * in-engine cutscenes. Pure data plus progress helpers, so saves and tests
 * can use it without the renderer.
 */
import { ZoneId } from './terrain';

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
  | { kind: 'missions'; zone: ZoneId; count: number };

export type CountStat = 'headshot' | 'reaction' | 'mask' | 'perfect' | 'weapon';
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
  /** Camera path start/end and look target (start/end). With `orbit`, offsets are relative to the player. */
  from: ScenePoint;
  to: ScenePoint;
  look: ScenePoint;
  lookTo?: ScenePoint;
  fov?: number;
  /** Camera offsets are relative to the player's position. */
  player?: boolean;
  lines?: CutLine[];
}

export interface Cutscene {
  /** Zone the shots are framed in (the player is already there). */
  zone: ZoneId;
  shots: CutShot[];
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

export const ACTS = ['', 'ACT I · The Meadow', 'ACT II · The Island of Lions', 'ACT III · The Silent Wonders', 'ACT IV · The Last Page'];

const S = 'The Scribe';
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
    intro: { zone: ZoneId.Meadows, shots: [talk([{ speaker: 'Old Scribe Piyal', text: 'Arrows win battles at a distance. But Yakshas close in. Take the Kastane — and prove you can use it.' }])] },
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
    synopsis: 'With the Warden gone, the meadow folk can work again — if someone clears the way for them.',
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
    intro: { zone: ZoneId.Wonders, shots: [talk([{ speaker: 'Gladiator Marcus', text: 'They fill the arena every night. Take the mace, archer — the crowd wants to see it swing.' }])] },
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
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'And so the scroll was finished — or so the scribes believed.' }] },
      { dur: 5, player: true, from: [5, 2, 5], to: [8, 4, 8], look: [0, 1.5, 0], lines: [{ speaker: S, text: 'But ink never truly dries. Back in the meadow, the grass was turning red from the roots.' }] },
    ] },
    reward: { shards: 400, item: 'quiver-lacquer' },
  },
  {
    id: 'return', act: 4, numeral: 'CHAPTER', title: 'Ink Never Dries', zone: ZoneId.Meadows,
    synopsis: 'The scroll was not finished. Back in the meadow, the blue grass is turning red again from the roots.',
    intro: { zone: ZoneId.Meadows, shots: [
      { dur: 6, from: [30, 14, -110], to: [10, 9, -90], look: [6, 2, -70], lines: [{ speaker: S, text: 'The scribes had written an ending. Something underneath was writing a different one.' }] },
      talk([{ speaker: 'Old Scribe Piyal', text: 'You came back. Good. The red is coming up through the soil — from below, not from the masks.' }]),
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
      { dur: 5.5, from: [-60, 30, 150], to: [30, 26, 160], look: [-10, 4, 218], lines: [{ speaker: S, text: 'From the empty ring, a red tide rose — every face behind a Sanni mask.' }] },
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
  {
    id: 'finale', act: 4, numeral: 'FINALE', title: 'The Last Page', zone: ZoneId.Wonders,
    synopsis: 'Under the Colosseum, the first scribe’s inkwell is bleeding red. Whatever writes the Yakshas is waiting there.',
    intro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'Every wonder fell silent at once. In the arena, the sand turned to ink.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'This is the last page of my atlas. After it, there is nothing written at all.' }, { speaker: S, text: 'Then write it yourself, archer.' }], 6),
    ] },
    steps: [
      { text: 'Travel to the Atlas of Wonders', goal: { kind: 'zone', zone: ZoneId.Wonders } },
      { text: 'Talk to Archivist Rhea', goal: { kind: 'talk', npc: 'rhea' } },
      { text: 'Reach hero level 15', goal: { kind: 'level', level: 15 } },
      { text: 'Write the Last Page: survive the final battle in the Colosseum', goal: { kind: 'trial', name: 'The Last Page', x: 0, z: 150, radius: 32, waves: [[10, 3, 2, 4], [10, 4, 2, 5], [10, 4, 3, 6], [8, 5, 4, 7], [8, 5, 5, 8], [6, 4, 6, 10], [6, 6, 6, 12], [0, 4, 8, 12]] } },
    ],
    outro: { zone: ZoneId.Wonders, shots: [
      { dur: 6, from: [60, 40, 60], to: [20, 30, 110], look: [0, 14, 150], lines: [{ speaker: S, text: 'The last Yaksha fell, and the red ink ran out of the world like a tide going home.' }] },
      talk([{ speaker: 'Archivist Rhea', text: 'Listen. The wonders are making sound again.' }, { speaker: S, text: 'And this time, the scroll was truly finished — by the hand that drew the bow.' }], 7),
    ] },
    reward: { shards: 1000, item: 'bow-swift' },
  },
];

/** Chapter numbers are assigned in order (the prologue and finale keep their names). */
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];
CHAPTERS.forEach((c, i) => {
  if (c.numeral !== 'PROLOGUE' && c.numeral !== 'FINALE') (c as { numeral: string }).numeral = `CHAPTER ${ROMAN[i] ?? i}`;
});

export interface StoryProgress {
  chapter: number;
  step: number;
  /** Banishes counted toward the current step. */
  count: number;
  /** Intro cutscene already seen for the current chapter. */
  seen: boolean;
  /** Current chapter id ('done' when finished) so saves survive chapters being added. */
  id?: string;
}

export const NEW_STORY: StoryProgress = { chapter: 0, step: 0, count: 0, seen: false, id: 'prologue' };

/** Chapter order before the four-act campaign (saves without an id use it). */
const LEGACY = ['prologue', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6'];

export function storyComplete(p: StoryProgress): boolean {
  return p.chapter >= CHAPTERS.length;
}

/** Clean a saved progress record. */
export function parseStory(raw: unknown): StoryProgress {
  if (!raw || typeof raw !== 'object') return { ...NEW_STORY };
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  let chapter: number;
  const byId = typeof r.id === 'string' ? CHAPTERS.findIndex((c) => c.id === r.id) : -1;
  if (byId >= 0) chapter = byId;
  else if (r.id === 'done') chapter = CHAPTERS.length;
  else {
    // Older save: map the old chapter index onto the campaign; a finished old story continues into Act IV.
    const n = int(r.chapter, LEGACY.length);
    chapter = CHAPTERS.findIndex((c) => c.id === (n >= LEGACY.length ? 'return' : LEGACY[n]));
    if (chapter < 0) chapter = 0;
    if (n >= LEGACY.length) return { chapter, step: 0, count: 0, seen: false, id: CHAPTERS[chapter].id };
  }
  const steps = CHAPTERS[chapter]?.steps.length ?? 0;
  return { chapter, step: int(r.step, steps), count: int(r.count, 9999), seen: r.seen === true, id: CHAPTERS[chapter]?.id ?? 'done' };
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
