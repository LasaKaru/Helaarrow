/**
 * Balance rules for repeatable activities (G26). One-time content (story,
 * missions, camps, shrines) pays in full once; things that can be farmed
 * pay in full for the first clear of a day and less for each repeat, and
 * enemies re-fought in the arenas (the Warden Gauntlet, the Ink Tower) are
 * worth a fraction of a first meeting. Pure rules shared by the game and tests.
 */
export const REPEAT = {
  /** Each repeat on the same day pays this much of the one before… */
  decay: 0.6,
  /** …but never less than this share of the full reward. */
  floor: 0.25,
  /** Kill shards, XP and drop chance for enemies spawned by the replayable arenas. */
  arenaKill: 0.35,
} as const;

/** What a repeatable reward pays after `before` clears earlier the same day. */
export function repeatPay(base: number, before: number): number {
  return Math.round(base * Math.max(REPEAT.floor, REPEAT.decay ** Math.max(0, before)));
}

/** The calendar day (UTC) a clock reading (ms) falls on: repeat counts reset each day. */
export function dayOf(ms: number): number {
  return Math.floor(ms / 86_400_000);
}

/** Counts clears per key per day; yesterday's counts are forgotten. */
export class RepeatLog {
  private day = -1;
  private counts = new Map<string, number>();

  /** Record a clear of `key` now and return how many came before it today. */
  clear(key: string, ms: number): number {
    const d = dayOf(ms);
    if (d !== this.day) {
      this.day = d;
      this.counts.clear();
    }
    const n = this.counts.get(key) ?? 0;
    this.counts.set(key, n + 1);
    return n;
  }

  /** Clears of `key` so far today (for showing the reward before taking the job). */
  peek(key: string, ms: number): number {
    return dayOf(ms) === this.day ? this.counts.get(key) ?? 0 : 0;
  }
}
