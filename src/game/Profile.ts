import { MAX_STATS, newlyUnlocked, type AchievementDef, type LifeStat } from '../../shared/achievements';
import { CODEX, CODEX_IDS, type CodexEntry } from '../../shared/codex';

const KEY = 'helarrow.profile.v1';

/**
 * Lifetime profile (README §16.3): stats across every mode and slot, the
 * achievements they unlock, and the Lore Codex entries discovered.
 */
export class Profile {
  readonly stats: Partial<Record<LifeStat, number>> = {};
  readonly unlocked = new Set<string>();
  readonly codex = new Set<string>();
  onAchievement: (a: AchievementDef) => void = () => undefined;
  onDiscover: (e: CodexEntry) => void = () => undefined;
  /** Every stat change (analytics listens for a few of them). */
  onStat: (stat: LifeStat, value: number) => void = () => undefined;
  private timer = 0;

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
      if (raw.stats && typeof raw.stats === 'object') {
        for (const [k, v] of Object.entries(raw.stats)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) this.stats[k as LifeStat] = v;
      }
      if (Array.isArray(raw.unlocked)) for (const id of raw.unlocked) if (typeof id === 'string') this.unlocked.add(id);
      if (Array.isArray(raw.codex)) for (const id of raw.codex) if (typeof id === 'string' && CODEX_IDS.has(id)) this.codex.add(id);
    } catch {
      // Fresh profile.
    }
  }

  get(stat: LifeStat): number {
    return this.stats[stat] ?? 0;
  }

  /** Count toward a stat (stats in MAX_STATS keep their maximum instead). */
  add(stat: LifeStat, n = 1): void {
    if (!(n > 0)) return;
    const cur = this.stats[stat] ?? 0;
    const next = MAX_STATS.has(stat) ? Math.max(cur, n) : cur + n;
    if (next === cur) return;
    this.stats[stat] = next;
    this.onStat(stat, next);
    this.check();
    this.saveSoon();
  }

  /** Unlock a codex entry; returns true the first time. */
  discover(id: string): boolean {
    if (this.codex.has(id) || !CODEX_IDS.has(id)) return false;
    this.codex.add(id);
    const e = CODEX.find((c) => c.id === id)!;
    this.onDiscover(e);
    this.add('codex', Math.floor((this.codex.size / CODEX.length) * 100));
    if (id.startsWith('hero-')) this.add('heroes', [...this.codex].filter((c) => c.startsWith('hero-')).length);
    this.saveSoon();
    return true;
  }

  get codexPercent(): number {
    return Math.round((this.codex.size / CODEX.length) * 100);
  }

  private check(): void {
    for (const a of newlyUnlocked(this.stats, this.unlocked)) {
      this.unlocked.add(a.id);
      this.onAchievement(a);
    }
  }

  private saveSoon(): void {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.save();
    }, 2000);
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ stats: this.stats, unlocked: [...this.unlocked], codex: [...this.codex] }));
    } catch {
      // Storage unavailable.
    }
  }
}
