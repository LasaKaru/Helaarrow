/**
 * Archery contests (F12): ranges you can shoot again and again for a
 * personal best and a weekly leaderboard. The ranges are built into their
 * zones (src/world/zones/archery.ts); src/game/Archery.ts runs a round.
 */
import { ZoneId } from './terrain';
import type { BoardId } from './challenges';

export type ArcheryKind = 'yabusame' | 'gungdo' | 'popup';

export interface ArcheryTarget {
  x: number;
  z: number;
  /** Centre height above the ground. */
  h: number;
  /** The way the face looks (radians, world yaw). */
  yaw: number;
  /** Half-width and half-height of the face. */
  w: number;
  hh: number;
}

export interface ArcheryRange {
  id: string;
  zone: ZoneId;
  kind: ArcheryKind;
  title: string;
  /** What the judge says before a round. */
  rules: string;
  /** Where the judge stands (start a round here). */
  judge: [number, number];
  /** Shooting line (gungdo: you must loose from here). */
  line?: [number, number];
  targets: ArcheryTarget[];
  /** Round length in seconds. */
  time: number;
  /** Gungdo: arrows per round. */
  arrows?: number;
  board: BoardId;
  /** Shards per point scored. */
  pay: number;
}

const track = (x: number): ArcheryTarget => ({ x, z: 247, h: 2.2, yaw: Math.PI, w: 0.55, hh: 0.55 });

export const ARCHERY: ArcheryRange[] = [
  {
    id: 'yabusame', zone: ZoneId.Yamato, kind: 'yabusame', title: 'Yabusame',
    rules: 'Ride the track at a gallop and loose at the three boards as you pass. Each board scores up to 10 for a centre hit; time left at the end is a bonus. Stay in the saddle!',
    judge: [54, 233], targets: [track(100), track(140), track(180)], time: 30, board: 'yabusame-weekly', pay: 6,
  },
  {
    id: 'gungdo', zone: ZoneId.Joseon, kind: 'gungdo', title: 'Gungdo',
    rules: 'Ten arrows from the pavilion at the gwanyeok, a hundred and forty-five metres off. One point a hit, two for the centre — and mind the wind.',
    judge: [46, -208], line: [40, -212], targets: [{ x: 40, z: -357, h: 1.6, yaw: 0, w: 1.0, hh: 1.35 }], time: 120, arrows: 10, board: 'gungdo-weekly', pay: 12,
  },
  {
    id: 'dunu', zone: ZoneId.Anuradhapura, kind: 'popup', title: 'Dunu Shilpa',
    rules: 'The old art of the bow. When a target’s red cloth is raised, hit it before it drops. Sixty seconds — the quicker and truer, the more it scores.',
    judge: [-360, -22],
    targets: [[-384, 2], [-372, 14], [-356, 20], [-340, 10], [-392, 28], [-368, 40], [-346, 44], [-328, 30]].map(([x, z]) => ({ x, z, h: 1.5, yaw: Math.atan2(-360 - x, -22 - z), w: 0.5, hh: 0.5 })),
    time: 60, board: 'dunu-weekly', pay: 3,
  },
];

export function rangesIn(zone: ZoneId): ArcheryRange[] {
  return ARCHERY.filter((r) => r.zone === zone);
}

/**
 * Score a hit on a target face: 10 at the centre falling to 4 at the rim,
 * 0 off the face. `dx`/`dy` are offsets across and up the face.
 */
export function faceScore(t: ArcheryTarget, dx: number, dy: number): number {
  const r = Math.hypot(dx / t.w, dy / t.hh);
  if (r > 1.05) return 0;
  return Math.max(4, Math.round(10 - r * 6));
}
