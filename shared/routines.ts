/**
 * Villager routines (F39). The day cycle (README §8.3) runs on a 300 s
 * period: phase 0 is noon, 0.5 midnight. Villagers work through the day,
 * gather at the well at dusk, go home at night (one watchman stays out with
 * a lantern) and come back out at dawn.
 */
export type Activity = 'work' | 'gather' | 'home' | 'rise';

export const DAY_PERIOD = 300;

/** What villagers are doing at a point in the day (null phase: no day cycle, always work). */
export function activityAt(phase: number | null): Activity {
  if (phase === null) return 'work';
  const p = ((phase % 1) + 1) % 1;
  if (p < 0.2 || p >= 0.82) return 'work';
  if (p < 0.32) return 'gather';
  if (p < 0.72) return 'home';
  return 'rise';
}

/** Day phase from game time. */
export function dayPhase(time: number): number {
  return (time / DAY_PERIOD) % 1;
}

/** Walking pace between spots (m/s). */
export const STROLL = 1.4;
