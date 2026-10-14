/**
 * Puzzle shrines (F17): small sanctuaries with a riddle on a stone tablet,
 * solved with the bow. Each is solved once per save for its reward.
 */
import { ZoneId } from './terrain';

export type ShrineKind = 'bells' | 'braziers' | 'inks';

export interface ShrineDef {
  id: string;
  zone: ZoneId;
  kind: ShrineKind;
  name: string;
  at: [number, number];
  /** The riddle on the tablet. */
  hint: string;
  /** Bells: the order to strike them in (bell indices). */
  melody?: number[];
  /** Ink pillars: the ink each pillar wants (0 Bone, 1 Crimson, 2 Azure, 3 Dream). */
  inks?: number[];
  /** Braziers: how many, and how long a lit one burns. */
  braziers?: number;
  burn?: number;
  reward: { shards: number; item: string };
}

export const SHRINES: ShrineDef[] = [
  {
    id: 'four-winds', zone: ZoneId.Yamato, kind: 'bells', name: 'Shrine of the Four Winds', at: [-160, 200],
    hint: 'Four winds, four bells. Touch the stone and listen to the song the winds sing — then sing it back to them, bell by bell, with your arrows.',
    melody: [0, 2, 1, 3, 2], reward: { shards: 260, item: 'charm-kyo' },
  },
  {
    id: 'five-directions', zone: ZoneId.Joseon, kind: 'inks', name: 'Shrine of the Five Directions', at: [-280, 80],
    hint: 'Each pillar thirsts for the ink of its own colour: the red of fire, the blue of the east, the violet of dreams, and the bone-black of the north. Feed them all.',
    inks: [1, 2, 3, 0], reward: { shards: 260, item: 'charm-han' },
  },
  {
    id: 'sacred-fire', zone: ZoneId.Anuradhapura, kind: 'braziers', name: 'Shrine of the Sacred Fire', at: [-320, 160],
    hint: 'Five lamps for the five precepts. Kindle them with Crimson fire — but a lamp burns only a little while, so all five must burn at once.',
    braziers: 5, burn: 12, reward: { shards: 260, item: 'charm-vij' },
  },
  {
    id: 'singing-bowls', zone: ZoneId.Himalaya, kind: 'bells', name: 'Shrine of the Singing Bowls', at: [-360, -120],
    hint: 'The bowls sang a mantra once, and have waited a thousand years to sing it again. Touch the stone to hear it, then strike the bowls in the same order.',
    melody: [0, 4, 2, 1, 3, 2], reward: { shards: 280, item: 'charm-elephant' },
  },
];

export function shrinesIn(zone: ZoneId): ShrineDef[] {
  return SHRINES.filter((s) => s.zone === zone);
}

/** How many puzzle objects a shrine has. */
export function shrineCount(s: ShrineDef): number {
  return s.kind === 'bells' ? Math.max(...s.melody!) + 1 : s.kind === 'inks' ? s.inks!.length : s.braziers ?? 5;
}

/** Where object i of a shrine stands: an arc in front (south) of the shrine house. */
export function shrineSpot(s: ShrineDef, i: number): [number, number] {
  const n = shrineCount(s);
  const a = Math.PI + (i - (n - 1) / 2) * (1.9 / Math.max(1, n - 1));
  return [s.at[0] + Math.sin(a) * 7, s.at[1] + Math.cos(a) * 7];
}

/** The tablet you read (and touch to hear a melody). */
export function shrineTablet(s: ShrineDef): [number, number] {
  return [s.at[0], s.at[1] - 11];
}

export const INK_COLORS = [0x2a2a2a, 0xc8321e, 0x2a6ad8, 0x8f6bff];
