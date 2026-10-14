/**
 * The Warden Gauntlet (F23): on the Blank Page in the Margin, the Scribe
 * redraws every zone's Warden in ink, one after another. Shorter fights
 * (each Warden at reduced health), a breather between them, and a weekly
 * leaderboard scored by Wardens beaten and time.
 */
import { ZoneId } from './terrain';

export const GAUNTLET_ORDER: ZoneId[] = [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders, ZoneId.Highlands, ZoneId.Yamato, ZoneId.Joseon, ZoneId.Anuradhapura, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya];

export const GAUNTLET = {
  /** Warden health multiplier in the gauntlet. */
  hp: 0.55,
  /** Seconds of rest between Wardens, and the share of health restored. */
  rest: 8,
  heal: 0.4,
  /** Leaving this radius of the arena ends the run. */
  radius: 46,
} as const;

/** Leaderboard score: a thousand per Warden, plus a time bonus once all are down. */
export function gauntletScore(beaten: number, seconds: number): number {
  const all = beaten >= GAUNTLET_ORDER.length;
  return beaten * 1000 + (all ? Math.max(0, 1800 - Math.round(seconds)) : 0);
}
