/**
 * Daily and weekly challenges + leaderboards (README §16.2). Challenges are
 * picked deterministically from the UTC day/week, so every player gets the
 * same set without asking a server. Leaderboard rules (boards, periods,
 * score validation, ranking) are shared by the server and the client.
 */

export type ChallengeStat =
  | 'banish' | 'headshot' | 'reaction' | 'banner' | 'mission' | 'craft' | 'perfect'
  | 'parkour' | 'drive' | 'brute' | 'mask' | 'xp' | 'wave';

export interface ChallengeDef {
  id: string;
  stat: ChallengeStat;
  goal: number;
  text: string;
  reward: { shards: number; xp: number; mat?: [string, number] };
}

const D = (id: string, stat: ChallengeStat, goal: number, text: string, shards: number, xp: number, mat?: [string, number]): ChallengeDef =>
  ({ id, stat, goal, text, reward: { shards, xp, mat } });

export const DAILY_POOL: readonly ChallengeDef[] = [
  D('d-banish', 'banish', 40, 'Banish 40 Yakshas', 60, 150, ['mat-resin', 4]),
  D('d-head', 'headshot', 15, 'Land 15 headshots', 60, 150),
  D('d-react', 'reaction', 10, 'Set off 10 ink reactions', 70, 180, ['mat-petal', 4]),
  D('d-perfect', 'perfect', 20, 'Loose 20 perfect-draw arrows', 50, 140),
  D('d-banner', 'banner', 1, 'Reclaim a banner site', 80, 200),
  D('d-mission', 'mission', 1, 'Complete a mission', 70, 160),
  D('d-craft', 'craft', 3, 'Craft or upgrade 3 times', 50, 120, ['mat-horn', 1]),
  D('d-parkour', 'parkour', 15, 'Vault, mantle, wall-run or climb 15 times', 50, 140),
  D('d-drive', 'drive', 1500, 'Travel 1.5 km by vehicle', 40, 120),
  D('d-brute', 'brute', 5, 'Banish 5 brutes', 70, 170, ['mat-horn', 2]),
  D('d-mask', 'mask', 3, 'Shatter 3 Sanni masks', 80, 190, ['mat-mask', 1]),
  D('d-wave', 'wave', 8, 'Reach wave 8 in Endless Siege', 90, 220),
];

export const WEEKLY_POOL: readonly ChallengeDef[] = [
  D('w-banish', 'banish', 400, 'Banish 400 Yakshas', 300, 900, ['mat-mask', 2]),
  D('w-react', 'reaction', 80, 'Set off 80 ink reactions', 300, 900, ['mat-petal', 15]),
  D('w-head', 'headshot', 120, 'Land 120 headshots', 280, 850),
  D('w-banner', 'banner', 6, 'Reclaim 6 banner sites', 320, 1000, ['mat-ember', 1]),
  D('w-mission', 'mission', 5, 'Complete 5 missions', 300, 900),
  D('w-xp', 'xp', 6000, 'Earn 6,000 hero XP', 250, 0, ['mat-horn', 4]),
  D('w-mask', 'mask', 20, 'Shatter 20 Sanni masks', 320, 950, ['mat-mask', 3]),
  D('w-wave', 'wave', 15, 'Reach wave 15 in Endless Siege', 400, 1200, ['mat-ember', 1]),
];

const DAY_MS = 86_400_000;

/** UTC day number. */
export function dayIndex(t: number): number {
  return Math.floor(t / DAY_MS);
}

/** Week number, weeks starting Monday 00:00 UTC. */
export function weekIndex(t: number): number {
  return Math.floor((dayIndex(t) + 3) / 7);
}

/** Milliseconds until the next daily / weekly reset. */
export function untilReset(t: number, weekly: boolean): number {
  if (!weekly) return (dayIndex(t) + 1) * DAY_MS - t;
  return ((weekIndex(t) + 1) * 7 - 3) * DAY_MS - t;
}

function pick(pool: readonly ChallengeDef[], seed: number, n: number): ChallengeDef[] {
  let h = (seed * 2654435761) >>> 0;
  const rnd = (): number => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const idx = pool.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, n).map((i) => pool[i]);
}

export function dailyFor(day: number): ChallengeDef[] {
  return pick(DAILY_POOL, day + 11, 3);
}

export function weeklyFor(week: number): ChallengeDef[] {
  return pick(WEEKLY_POOL, week * 7 + 5, 3);
}

// --- Leaderboards -----------------------------------------------------------------------------

export type BoardId = 'endless-daily' | 'endless-best' | 'banish-weekly' | 'yabusame-weekly' | 'gungdo-weekly' | 'dunu-weekly' | 'gauntlet-weekly' | 'tower-weekly' | 'duel-rating' | 'photo-weekly';

export const BOARDS: Record<BoardId, { name: string; unit: string; max: number; period: 'day' | 'week' | 'all' }> = {
  'endless-daily': { name: 'Endless Siege, today', unit: 'wave', max: 999, period: 'day' },
  'endless-best': { name: 'Endless Siege, all time', unit: 'wave', max: 999, period: 'all' },
  'banish-weekly': { name: 'Banishes this week', unit: 'banished', max: 200_000, period: 'week' },
  'yabusame-weekly': { name: 'Yabusame, this week', unit: 'points', max: 120, period: 'week' },
  'gungdo-weekly': { name: 'Gungdo, this week', unit: 'points', max: 20, period: 'week' },
  'dunu-weekly': { name: 'Dunu Shilpa, this week', unit: 'points', max: 600, period: 'week' },
  'gauntlet-weekly': { name: 'Warden Gauntlet, this week', unit: 'points', max: 12_000, period: 'week' },
  'tower-weekly': { name: 'Ink Tower, this week', unit: 'points', max: 200_000, period: 'week' },
  'duel-rating': { name: 'Duel rating, best ever', unit: 'rating', max: 5000, period: 'all' },
  'photo-weekly': { name: 'Photo contest, this week', unit: 'points', max: 1000, period: 'week' },
};

export const BOARD_IDS = Object.keys(BOARDS) as BoardId[];

export function periodKey(board: BoardId, t: number): string {
  const p = BOARDS[board].period;
  return p === 'day' ? `d${dayIndex(t)}` : p === 'week' ? `w${weekIndex(t)}` : 'all';
}

export interface ScoreEntry {
  name: string;
  hero: string;
  score: number;
  t: number;
}

export interface ScoreSubmit {
  board: BoardId;
  name: string;
  hero: string;
  score: number;
}

/** Validate a submitted score (server and client). */
export function parseSubmit(raw: unknown): ScoreSubmit | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  // Own keys only: 'constructor' or 'toString' are in every object (security audit).
  if (typeof r.board !== 'string' || !Object.hasOwn(BOARDS, r.board)) return null;
  const board = r.board as BoardId;
  if (typeof r.score !== 'number' || !Number.isInteger(r.score) || r.score <= 0 || r.score > BOARDS[board].max) return null;
  const name = typeof r.name === 'string' ? r.name.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) : '';
  if (!name) return null;
  const hero = typeof r.hero === 'string' && /^[a-z]{1,16}$/.test(r.hero) ? r.hero : 'nila';
  return { board, name, hero, score: r.score };
}

export const BOARD_KEEP = 100;

/** In-memory boards: best score per name per period, sorted high to low. */
export class Leaderboards {
  readonly boards = new Map<string, ScoreEntry[]>();

  submit(s: ScoreSubmit, t: number): { rank: number; best: number } {
    const key = `${s.board}:${periodKey(s.board, t)}`;
    const list = this.boards.get(key) ?? [];
    const lower = s.name.toLowerCase();
    const prev = list.find((e) => e.name.toLowerCase() === lower);
    if (prev) {
      if (s.score > prev.score) {
        prev.score = s.score;
        prev.hero = s.hero;
        prev.t = t;
      }
    } else list.push({ name: s.name, hero: s.hero, score: s.score, t });
    list.sort((a, b) => b.score - a.score || a.t - b.t);
    if (list.length > BOARD_KEEP) list.length = BOARD_KEEP;
    this.boards.set(key, list);
    const me = list.findIndex((e) => e.name.toLowerCase() === lower);
    return { rank: me + 1, best: me >= 0 ? list[me].score : s.score };
  }

  top(board: BoardId, t: number, n = 20): ScoreEntry[] {
    return (this.boards.get(`${board}:${periodKey(board, t)}`) ?? []).slice(0, n);
  }

  /** Drop finished daily/weekly periods older than the current ones. */
  prune(t: number): void {
    for (const key of this.boards.keys()) {
      const [board, period] = key.split(':') as [BoardId, string];
      if (period !== 'all' && period !== periodKey(board, t)) this.boards.delete(key);
    }
  }
}
