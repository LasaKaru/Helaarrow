/**
 * Daily streak (H10): the first campaign session of each day pays a reward
 * from a seven-day ladder. Missing a day starts the ladder again; day 7
 * pays the most, then it loops. Pure, keyed by the local calendar day.
 */

export interface DailyState {
  /** Last day claimed (days since epoch, local time). */
  last: number;
  /** Days in a row so far (1 on the first day). */
  streak: number;
}

export interface DailyReward {
  shards: number;
  item?: string;
  count?: number;
}

/** The ladder (index = streak day − 1, looping after 7). */
export const DAILY_LADDER: readonly DailyReward[] = [
  { shards: 50 },
  { shards: 30, item: 'herb', count: 2 },
  { shards: 80 },
  { shards: 40, item: 'tea', count: 2 },
  { shards: 120, item: 'vial', count: 1 },
  { shards: 60, item: 'herb', count: 3 },
  { shards: 250, item: 'raid-sigil', count: 1 },
];

/** Local calendar day number for a timestamp. */
export function localDay(ms: number, tzOffsetMin = new Date(ms).getTimezoneOffset()): number {
  return Math.floor((ms - tzOffsetMin * 60_000) / 86_400_000);
}

/** Claim today's reward: the new state and the reward, or null when today is already claimed. */
export function claimDaily(prev: DailyState | null, today: number): { state: DailyState; reward: DailyReward | null; day: number } {
  if (prev && prev.last === today) return { state: prev, reward: null, day: prev.streak };
  const streak = prev && prev.last === today - 1 ? prev.streak + 1 : 1;
  return { state: { last: today, streak }, reward: DAILY_LADDER[(streak - 1) % DAILY_LADDER.length], day: streak };
}

export function parseDaily(raw: unknown): DailyState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const last = Number(r.last), streak = Number(r.streak);
  return Number.isInteger(last) && Number.isInteger(streak) && streak > 0 ? { last, streak: Math.min(streak, 9999) } : null;
}

/** Hidden ink seals (H10): which built countryside feature of the land hides a level's seal. */
export function sealIndex(chapterId: string, count: number): number {
  let h = 2166136261;
  for (const c of chapterId) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return count > 0 ? h % count : -1;
}

/** Shards for finding a level's seal. */
export const SEAL_REWARD = 60;
