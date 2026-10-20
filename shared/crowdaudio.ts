/**
 * Crowd sound (G7). The background murmur follows how many people are
 * actually around you — a quiet lane, a busy street, a festival — and a
 * cheering bed swells when the people near you cheer. Over it: stall
 * keepers calling their wares on market days, children's laughter where
 * they play, and temple gongs carrying over Buddhist lands.
 */
export const CROWD_AUDIO = {
  /** People within this distance (m) count toward the murmur; this many make it full. */
  hear: 26,
  full: 70,
  /** Cheering heard within this distance; this many make it a roar. */
  cheerHear: 45,
  cheerFull: 40,
  /** Market calls from stalls within `callRange`, every `callEvery` seconds. */
  callRange: 40,
  callEvery: [2.5, 6] as [number, number],
  /** Children's laughter within `kidRange`, every `kidEvery` seconds. */
  kidRange: 32,
  kidEvery: [3.5, 8] as [number, number],
  /** Temple gongs every `gongEvery` seconds near a town or village in a Buddhist land. */
  gongEvery: [24, 48] as [number, number],
  gongRange: 260,
} as const;

/** Murmur loudness (0..1) for `n` people within earshot: grows fast at first, then levels off. */
export function murmurLevel(n: number): number {
  if (n <= 0) return 0;
  return Math.min(1, Math.log1p(n) / Math.log1p(CROWD_AUDIO.full));
}

/** Cheering loudness (0..1) for `n` people cheering within earshot. */
export function cheerLevel(n: number): number {
  return Math.max(0, Math.min(1, n / CROWD_AUDIO.cheerFull));
}

/** Loudness of a spot sound at a distance within its range (1 close by, 0 at the edge). */
export function falloff(dist: number, range: number): number {
  return Math.max(0, Math.min(1, 1 - dist / range)) ** 1.5;
}

/** Seconds until the next spot sound, between `[lo, hi]`. */
export function nextIn(range: readonly [number, number], r: number): number {
  return range[0] + r * (range[1] - range[0]);
}
