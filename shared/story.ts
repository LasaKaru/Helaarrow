/**
 * Story mode (README §5.6): "The Unfinished Scroll". Seven chapters across
 * the three zones, each a few objective steps that reuse the systems the
 * world already has (banner sieges, wardens, missions, NPCs, the colossus),
 * framed by short in-engine cutscenes. Pure data plus progress helpers, so
 * saves and tests can use it without the renderer.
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
  | { kind: 'zone'; zone: ZoneId };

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
  numeral: string;
  title: string;
  zone: ZoneId;
  synopsis: string;
  intro: Cutscene;
  steps: StoryStep[];
  outro?: Cutscene;
  reward: { shards: number; item?: string };
}

const S = 'The Scribe';

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'prologue', numeral: 'PROLOGUE', title: 'The Blue Banner', zone: ZoneId.Meadows,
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
    id: 'ch1', numeral: 'CHAPTER I', title: 'The Meadow Warden', zone: ZoneId.Meadows,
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
    id: 'ch2', numeral: 'CHAPTER II', title: 'Across the Sea', zone: ZoneId.Lanka,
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
    id: 'ch3', numeral: 'CHAPTER III', title: 'Fire on the Nine Arches', zone: ZoneId.Lanka,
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
    id: 'ch4', numeral: 'CHAPTER IV', title: 'The Lion’s Paw', zone: ZoneId.Lanka,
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
    id: 'ch5', numeral: 'CHAPTER V', title: 'The Silent Wonders', zone: ZoneId.Wonders,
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
    id: 'ch6', numeral: 'CHAPTER VI', title: 'The Colossus Wakes', zone: ZoneId.Wonders,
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
      { dur: 5, player: true, from: [5, 2, 5], to: [8, 4, 8], look: [0, 1.5, 0], lines: [{ speaker: S, text: 'But ink never truly dries. Somewhere, a new page is waiting.' }] },
    ] },
    reward: { shards: 400, item: 'bow-swift' },
  },
];

export interface StoryProgress {
  chapter: number;
  step: number;
  /** Banishes counted toward the current step. */
  count: number;
  /** Intro cutscene already seen for the current chapter. */
  seen: boolean;
}

export const NEW_STORY: StoryProgress = { chapter: 0, step: 0, count: 0, seen: false };

export function storyComplete(p: StoryProgress): boolean {
  return p.chapter >= CHAPTERS.length;
}

/** Clean a saved progress record. */
export function parseStory(raw: unknown): StoryProgress {
  if (!raw || typeof raw !== 'object') return { ...NEW_STORY };
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  const chapter = int(r.chapter, CHAPTERS.length);
  const steps = CHAPTERS[chapter]?.steps.length ?? 0;
  return { chapter, step: int(r.step, steps), count: int(r.count, 9999), seen: r.seen === true };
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
  return true;
}

/** Total story completion 0..1. */
export function storyFraction(p: StoryProgress): number {
  const total = CHAPTERS.reduce((n, c) => n + c.steps.length, 0);
  let done = 0;
  for (let i = 0; i < Math.min(p.chapter, CHAPTERS.length); i++) done += CHAPTERS[i].steps.length;
  return Math.min(1, (done + (CHAPTERS[p.chapter] ? p.step : 0)) / total);
}
