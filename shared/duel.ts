/**
 * PvP archery duels (F44). Two ranked formats for a room of archers:
 *
 * - Duel (mode 'duel'): a 1v1 arena, best of five rounds. Both archers
 *   start on their marks 28 m apart; a round goes to whoever downs the
 *   other, or, when the clock runs out, to whoever dealt more damage.
 * - Yabusame race (mode 'race', Yamato): two riders gallop the yabusame
 *   track side by side at the same signal; the higher score wins (boards
 *   plus time left), best of three heats.
 *
 * The room host runs the state and shares it in its world snapshot; anyone
 * past the first two archers watches. Each archer keeps their own Elo
 * rating and rank, updated from the result.
 */
export type DuelKind = 'duel' | 'race';
export type DuelPhase = 'wait' | 'ready' | 'fight' | 'between' | 'over';

export const DUEL = {
  /** Countdown on the marks before a round (s). */
  ready: 3,
  /** Pause to show a round's result (s). */
  between: 3.5,
  /** Round length (s). */
  round: 60,
  /** Rounds to win the match. */
  toWin: { duel: 3, race: 2 } as Record<DuelKind, number>,
  /** Rounds played at most (draws count as played). */
  maxRounds: { duel: 7, race: 4 } as Record<DuelKind, number>,
  /** Race: countdown before the gate opens, and how long a heat may last. */
  raceReady: 6,
  raceHeat: 75,
  /** Distance between the two marks (m). */
  gap: 28,
} as const;

export interface DuelState {
  kind: DuelKind;
  phase: DuelPhase;
  /** Seconds left in the phase. */
  t: number;
  /** The two duelists ('' while waiting). */
  a: string;
  b: string;
  /** Round number (1-based once the first round starts). */
  round: number;
  wins: Record<string, number>;
  /** This round: damage dealt (duel) or score posted (race, -1 = still riding). */
  dmg: Record<string, number>;
  /** Who took the last round ('' for none yet, '-' for a draw). */
  last: string;
  /** Match winner ('' playing, '-' draw). */
  winner: string;
  /** Each duelist's rating at the start (for the Elo update). */
  ratings: Record<string, number>;
}

export function newDuel(kind: DuelKind): DuelState {
  return { kind, phase: 'wait', t: 0, a: '', b: '', round: 0, wins: {}, dmg: {}, last: '', winner: '', ratings: {} };
}

/** Is `id` one of the two duelists? */
export function isDuelist(s: DuelState, id: string): boolean {
  return id !== '' && (s.a === id || s.b === id);
}

/** May `x` hurt `y`? Only the two duelists, only while a duel round is live. */
export function canHit(s: DuelState, x: string, y: string): boolean {
  return s.kind === 'duel' && s.phase === 'fight' && x !== y && isDuelist(s, x) && isDuelist(s, y);
}

/**
 * Keep the pair in step with the room: the first two archers duel. If a
 * duelist leaves mid-match the other wins it; the next pair starts afresh.
 * Returns true when it changed anything.
 */
export function syncDuelists(s: DuelState, ids: string[]): boolean {
  if (s.phase === 'over') return false;
  const set = new Set(ids);
  if (s.a && s.b) {
    if (set.has(s.a) && set.has(s.b)) return false;
    if (s.round > 0) {
      s.winner = set.has(s.a) ? s.a : set.has(s.b) ? s.b : '-';
      s.phase = 'over';
      s.t = 0;
      return true;
    }
  }
  const pair = [...new Set(ids)].slice(0, 2);
  if (pair.length < 2) {
    if (!s.a && !s.b && s.phase === 'wait') return false;
    Object.assign(s, newDuel(s.kind));
    return true;
  }
  s.a = pair[0];
  s.b = pair[1];
  s.wins = { [s.a]: 0, [s.b]: 0 };
  s.round = 0;
  s.winner = '';
  s.last = '';
  startRound(s);
  return true;
}

function startRound(s: DuelState): void {
  s.round++;
  s.phase = 'ready';
  s.t = s.kind === 'race' ? DUEL.raceReady : DUEL.ready;
  s.dmg = { [s.a]: s.kind === 'race' ? -1 : 0, [s.b]: s.kind === 'race' ? -1 : 0 };
}

/** Host: a duelist hurt the other (duel), counted toward a timed-out round. */
export function addDamage(s: DuelState, by: string, dmg: number): void {
  if (s.phase !== 'fight' || !isDuelist(s, by)) return;
  s.dmg[by] = (s.dmg[by] ?? 0) + Math.max(0, Math.min(1000, dmg));
}

/** Host: a race heat score came in. */
export function postRace(s: DuelState, id: string, score: number): void {
  if (s.kind !== 'race' || (s.phase !== 'fight' && s.phase !== 'ready') || !isDuelist(s, id) || s.dmg[id] >= 0) return;
  s.dmg[id] = Math.max(0, Math.min(200, Math.round(score)));
  if (s.dmg[s.a] >= 0 && s.dmg[s.b] >= 0) endRound(s, raceLeader(s));
}

function raceLeader(s: DuelState): string {
  const sa = Math.max(0, s.dmg[s.a] ?? 0), sb = Math.max(0, s.dmg[s.b] ?? 0);
  return sa === sb ? '-' : sa > sb ? s.a : s.b;
}

/** Host: end the round in `who`'s favour ('-' for a draw). */
export function endRound(s: DuelState, who: string): void {
  if (s.phase !== 'fight' && s.phase !== 'ready') return;
  if (who !== '-' && !isDuelist(s, who)) return;
  s.last = who;
  if (who !== '-') s.wins[who] = (s.wins[who] ?? 0) + 1;
  const need = DUEL.toWin[s.kind];
  const wa = s.wins[s.a] ?? 0, wb = s.wins[s.b] ?? 0;
  if (wa >= need || wb >= need || s.round >= DUEL.maxRounds[s.kind]) {
    s.winner = wa === wb ? '-' : wa > wb ? s.a : s.b;
    s.phase = 'over';
    s.t = 0;
    return;
  }
  s.phase = 'between';
  s.t = DUEL.between;
}

/** Host: a duelist was downed by the other. */
export function downed(s: DuelState, victim: string): void {
  if (s.kind !== 'duel' || s.phase !== 'fight' || !isDuelist(s, victim)) return;
  endRound(s, victim === s.a ? s.b : s.a);
}

/** Host: advance the clock. */
export function stepDuel(s: DuelState, dt: number): void {
  if (s.phase === 'wait' || s.phase === 'over') return;
  s.t = Math.max(0, s.t - dt);
  if (s.t > 0) return;
  if (s.phase === 'ready') {
    s.phase = 'fight';
    s.t = s.kind === 'race' ? DUEL.raceHeat : DUEL.round;
  } else if (s.phase === 'fight') {
    if (s.kind === 'race') endRound(s, raceLeader(s));
    else {
      const da = s.dmg[s.a] ?? 0, db = s.dmg[s.b] ?? 0;
      endRound(s, da === db ? '-' : da > db ? s.a : s.b);
    }
  } else if (s.phase === 'between') startRound(s);
}

// --- Ranking -------------------------------------------------------------------------------------

export const START_RATING = 1000;
export const ELO_K = 32;

/** Chance that a player rated `a` beats one rated `b`. */
export function expected(a: number, b: number): number {
  return 1 / (1 + Math.pow(10, (b - a) / 400));
}

/** New rating after a match: score 1 win, 0.5 draw, 0 loss. Never below 100. */
export function rated(mine: number, theirs: number, score: number, k = ELO_K): number {
  return Math.max(100, Math.round(mine + k * (score - expected(mine, theirs))));
}

export const RANKS = [
  { min: 0, name: 'Clay', color: '#9a7a5a' },
  { min: 900, name: 'Bronze', color: '#b0703a' },
  { min: 1100, name: 'Silver', color: '#a8b0b8' },
  { min: 1250, name: 'Gold', color: '#d8a820' },
  { min: 1400, name: 'Jade', color: '#3a9a6a' },
  { min: 1600, name: 'Ink Master', color: '#1e3bd6' },
] as const;

export function rankFor(rating: number): (typeof RANKS)[number] {
  let r: (typeof RANKS)[number] = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) r = x;
  return r;
}

/** The two marks for a duel, `gap` apart across a centre, facing each other. */
export function duelMarks(cx: number, cz: number, yaw: number, gap: number = DUEL.gap): [[number, number, number], [number, number, number]] {
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const h = gap / 2;
  return [
    [cx - rx * h, cz - rz * h, Math.atan2(rx, rz)],
    [cx + rx * h, cz + rz * h, Math.atan2(-rx, -rz)],
  ];
}

/** Validate a duel state from a snapshot. */
export function parseDuel(raw: unknown): DuelState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const str = (v: unknown, n = 40): v is string => typeof v === 'string' && v.length <= n;
  if (r.kind !== 'duel' && r.kind !== 'race') return null;
  if (!['wait', 'ready', 'fight', 'between', 'over'].includes(r.phase as string)) return null;
  if (!num(r.t) || !num(r.round) || !str(r.a) || !str(r.b) || !str(r.last) || !str(r.winner)) return null;
  const rec = (v: unknown, lo: number, hi: number): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 4)) if (str(k) && num(x)) out[k] = Math.max(lo, Math.min(hi, x));
    return out;
  };
  return {
    kind: r.kind, phase: r.phase as DuelPhase, t: Math.max(0, Math.min(120, r.t)), a: r.a, b: r.b,
    round: Math.max(0, Math.min(20, Math.round(r.round))), wins: rec(r.wins, 0, 20), dmg: rec(r.dmg, -1, 1e5),
    last: r.last, winner: r.winner, ratings: rec(r.ratings, 0, 5000),
  };
}
