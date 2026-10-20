import { START_RATING, addDamage, canHit, downed, isDuelist, newDuel, parseDuel, postRace, rankFor, rated, stepDuel, syncDuelists, type DuelKind, type DuelState } from '../../shared/duel';

const KEY = 'helarrow.duel.v1';

export interface DuelRecord {
  rating: number;
  /** Best rating reached. */
  peak: number;
  wins: number;
  losses: number;
  draws: number;
  /** Yabusame races won. */
  races: number;
}

/** Your duel record, kept on this device. */
export function loadDuelRecord(): DuelRecord {
  const blank: DuelRecord = { rating: START_RATING, peak: START_RATING, wins: 0, losses: 0, draws: 0, races: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<DuelRecord> | null;
    if (!raw || typeof raw.rating !== 'number') return blank;
    const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
    return { rating: Math.max(100, n(raw.rating)), peak: Math.max(n(raw.peak), n(raw.rating)), wins: n(raw.wins), losses: n(raw.losses), draws: n(raw.draws), races: n(raw.races) };
  } catch {
    return blank;
  }
}

/**
 * PvP duel controller (F44). The host steps the shared rules; every client
 * mirrors the host's state from the world snapshot, notices new rounds and
 * settles its own rating when the match ends.
 */
export class Duel {
  state: DuelState;
  record = loadDuelRecord();
  private seenRound = 0;
  private seenPhase = '';
  private settled = false;

  constructor(readonly kind: DuelKind) {
    this.state = newDuel(kind);
  }

  isDuelist(id: string): boolean {
    return isDuelist(this.state, id);
  }

  canHit(a: string, b: string): boolean {
    return canHit(this.state, a, b);
  }

  get over(): boolean {
    return this.state.phase === 'over';
  }

  /** Host step. */
  update(dt: number, ids: string[]): void {
    syncDuelists(this.state, ids);
    stepDuel(this.state, dt);
  }

  /** Host: a duelist's rating arrived (or the host's own); the first one for the match counts. */
  rating(id: string, r: number): void {
    if (this.isDuelist(id) && !(id in this.state.ratings) && Number.isFinite(r)) this.state.ratings[id] = Math.max(100, Math.min(5000, Math.round(r)));
  }

  /** Host: PvP damage reported by its victim. */
  hit(by: string, victim: string, dmg: number, dead: boolean): void {
    if (!this.canHit(by, victim)) return;
    addDamage(this.state, by, dmg);
    if (dead) downed(this.state, victim);
  }

  /** Host: a rider's heat score. */
  race(id: string, score: number): void {
    postRace(this.state, id, score);
  }

  apply(raw: unknown): void {
    const s = parseDuel(raw);
    if (s && s.kind === this.kind) this.state = s;
  }

  /** A round that has not been seen yet (or null). */
  newRound(): number | null {
    const s = this.state;
    if (s.round === this.seenRound || s.phase !== 'ready') return null;
    this.seenRound = s.round;
    return s.round;
  }

  /** The phase changed since the last call? Returns the new one. */
  phaseChange(): string | null {
    const p = this.state.phase;
    if (p === this.seenPhase) return null;
    this.seenPhase = p;
    return p;
  }

  /** Settle my rating once the match is over. Returns the change, or null (spectating or already done). */
  settle(me: string): { before: number; after: number; result: 'win' | 'loss' | 'draw' } | null {
    const s = this.state;
    if (this.settled || s.phase !== 'over' || !this.isDuelist(me)) return null;
    this.settled = true;
    const other = s.a === me ? s.b : s.a;
    const result = s.winner === '-' ? 'draw' : s.winner === me ? 'win' : 'loss';
    const r = this.record;
    const before = r.rating;
    const theirs = s.ratings[other] ?? START_RATING;
    r.rating = rated(before, theirs, result === 'win' ? 1 : result === 'draw' ? 0.5 : 0);
    r.peak = Math.max(r.peak, r.rating);
    if (result === 'win') {
      r.wins++;
      if (this.kind === 'race') r.races++;
    } else if (result === 'loss') r.losses++;
    else r.draws++;
    try {
      localStorage.setItem(KEY, JSON.stringify(r));
    } catch {
      /* private window */
    }
    return { before, after: r.rating, result };
  }

  rankName(): string {
    return rankFor(this.record.rating).name;
  }
}
