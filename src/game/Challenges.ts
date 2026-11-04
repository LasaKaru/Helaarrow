import { dailyFor, dayIndex, weekIndex, weeklyFor, type ChallengeDef, type ChallengeStat } from '../../shared/challenges';

const KEY = 'helarrow.challenges.v1';

interface Saved {
  day: number;
  week: number;
  progress: Record<string, number>;
  done: string[];
  /** Personal bests: best Endless wave (all time, today), banishes this week. */
  bestWave: number;
  bestWaveToday: number;
  weekBanish: number;
}

export interface ChallengeView {
  def: ChallengeDef;
  progress: number;
  done: boolean;
  weekly: boolean;
}

/**
 * Daily and weekly challenge tracker (README §16.2). Counts game stats
 * toward today's and this week's challenges, pays out as each completes and
 * resets on the UTC day/week boundary. Also keeps personal bests for the
 * leaderboards.
 */
export class Challenges {
  private s: Saved;
  /** Reward and announce a completed challenge. */
  onComplete: (c: ChallengeDef, weekly: boolean) => void = () => undefined;
  /** Every count, passed on (live events count the same play, L1). */
  onBump: ((stat: ChallengeStat, n: number) => void) | null = null;

  constructor(private readonly clock: () => number = Date.now) {
    let raw: Partial<Saved> = {};
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    } catch {
      raw = {};
    }
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
    this.s = {
      day: num(raw.day), week: num(raw.week),
      progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
      done: Array.isArray(raw.done) ? raw.done.filter((x) => typeof x === 'string') : [],
      bestWave: num(raw.bestWave), bestWaveToday: num(raw.bestWaveToday), weekBanish: num(raw.weekBanish),
    };
    this.roll();
  }

  /** Reset counters when the day or week turns over. */
  private roll(): void {
    const t = this.clock();
    const day = dayIndex(t), week = weekIndex(t);
    if (day !== this.s.day) {
      for (const c of dailyFor(this.s.day)) {
        delete this.s.progress[c.id];
        this.s.done = this.s.done.filter((x) => x !== `${this.s.day}:${c.id}`);
      }
      this.s.day = day;
      this.s.bestWaveToday = 0;
      this.save();
    }
    if (week !== this.s.week) {
      for (const c of weeklyFor(this.s.week)) delete this.s.progress[c.id];
      this.s.done = this.s.done.filter((x) => !x.startsWith(`w${this.s.week}:`));
      this.s.week = week;
      this.s.weekBanish = 0;
      this.save();
    }
  }

  private key(c: ChallengeDef, weekly: boolean): string {
    return weekly ? `w${this.s.week}:${c.id}` : `${this.s.day}:${c.id}`;
  }

  /** Count `n` toward a stat (or set a max for 'wave'). */
  bump(stat: ChallengeStat, n = 1): void {
    this.onBump?.(stat, n);
    this.roll();
    if (stat === 'banish') this.s.weekBanish += n;
    const lists: [ChallengeDef[], boolean][] = [[dailyFor(this.s.day), false], [weeklyFor(this.s.week), true]];
    let changed = false;
    for (const [list, weekly] of lists) {
      for (const c of list) {
        if (c.stat !== stat) continue;
        const k = this.key(c, weekly);
        if (this.s.done.includes(k)) continue;
        const cur = this.s.progress[c.id] ?? 0;
        const next = stat === 'wave' ? Math.max(cur, n) : cur + n;
        if (next === cur) continue;
        this.s.progress[c.id] = next;
        changed = true;
        if (next >= c.goal) {
          this.s.done.push(k);
          this.onComplete(c, weekly);
        }
      }
    }
    if (changed || stat === 'banish') this.saveSoon();
  }

  /** Record an Endless wave; returns true if it beat a personal best. */
  wave(w: number): boolean {
    this.bump('wave', w);
    const better = w > this.s.bestWaveToday || w > this.s.bestWave;
    this.s.bestWaveToday = Math.max(this.s.bestWaveToday, w);
    this.s.bestWave = Math.max(this.s.bestWave, w);
    if (better) this.save();
    return better;
  }

  get bests(): { wave: number; waveToday: number; weekBanish: number } {
    return { wave: this.s.bestWave, waveToday: this.s.bestWaveToday, weekBanish: this.s.weekBanish };
  }

  list(): ChallengeView[] {
    this.roll();
    const out: ChallengeView[] = [];
    for (const [list, weekly] of [[dailyFor(this.s.day), false], [weeklyFor(this.s.week), true]] as [ChallengeDef[], boolean][]) {
      for (const def of list) out.push({ def, weekly, progress: Math.min(def.goal, this.s.progress[def.id] ?? 0), done: this.s.done.includes(this.key(def, weekly)) });
    }
    return out;
  }

  private timer = 0;
  private saveSoon(): void {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.save();
    }, 2000);
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      // Storage unavailable: progress lasts for this session only.
    }
  }
}
