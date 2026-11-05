import { activeEvents, counts, type EventRun } from '../../shared/liveEvents';
import { newInstallId } from '../../shared/telemetry';
import type { ChallengeStat } from '../../shared/challenges';
import { t } from '../i18n';

const KEY = 'helarrow.events.v1';

interface RunState {
  /** Challenge id → progress. */
  prog: Record<string, number>;
  /** All three challenges done and the reward given. */
  claimed: boolean;
  /** Toward the community goal: what is waiting to be sent, and what the server took. */
  pending: number;
  given: number;
}

interface Saved {
  runs: Record<string, RunState>;
  seals: string[];
  /** Runs already announced (once per run). */
  told: string[];
  /** Anonymous id for community contributions (not tied to anything else). */
  id: string;
}

export interface LiveEventsHost {
  toast(text: string): void;
  banner(title: string, sub: string): void;
  reward(shards: number): void;
  now?(): number;
}

/** What the community goal stands at, as the server last said. */
export interface CommunityStatus {
  total: number;
  target: number;
  players: number;
}

/**
 * Live events in the game (L1, shared/liveEvents.ts): which events run now,
 * their limited-time challenges (fed by the same counters as the daily
 * challenges, by land), the seal and shards for finishing them, and the
 * community goal (contributions batched and sent to /api/community; while
 * offline they wait and your own part still shows).
 */
export class LiveEvents {
  private s: Saved;
  private active: EventRun[] = [];
  private checkT = 0;
  private sendT = 20;
  private dirty = false;
  readonly community = new Map<string, CommunityStatus>();

  constructor(private readonly host: LiveEventsHost) {
    let raw: Partial<Saved> = {};
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    } catch {
      raw = {};
    }
    this.s = {
      runs: raw.runs && typeof raw.runs === 'object' ? raw.runs : {},
      seals: Array.isArray(raw.seals) ? raw.seals.filter((x) => typeof x === 'string') : [],
      told: Array.isArray(raw.told) ? raw.told.filter((x) => typeof x === 'string').slice(-40) : [],
      id: typeof raw.id === 'string' && /^[a-z0-9]{16}$/.test(raw.id) ? raw.id : newInstallId(),
    };
    // Know what is on from the start; announce it on the first update (when the HUD is up).
    this.active = activeEvents(this.now());
  }

  private now(): number {
    return this.host.now?.() ?? Date.now();
  }

  private state(run: string): RunState {
    return (this.s.runs[run] ??= { prog: {}, claimed: false, pending: 0, given: 0 });
  }

  /** Events running now. */
  get running(): readonly EventRun[] {
    return this.active;
  }

  get seals(): readonly string[] {
    return this.s.seals;
  }

  progress(run: string, challenge: string): number {
    return this.s.runs[run]?.prog[challenge] ?? 0;
  }

  /** Your part of a community goal (sent and waiting). */
  yourPart(run: string): number {
    const r = this.s.runs[run];
    return r ? r.given + r.pending : 0;
  }

  /** Add a seal earned elsewhere (the Scribe's Test, L2); false if already held. */
  addSeal(name: string): boolean {
    if (this.s.seals.includes(name)) return false;
    this.s.seals.push(name);
    this.save();
    return true;
  }

  claimed(run: string): boolean {
    return this.s.runs[run]?.claimed ?? false;
  }

  /** Is a festival offered by a running event (so it plays whatever the in-game season)? */
  festivalOn(kind: string): boolean {
    return this.active.some((r) => r.def.festival === kind);
  }

  /** Recheck the calendar (a minute at a time) and announce events that just began. */
  private refresh(): void {
    this.active = activeEvents(this.now());
    for (const r of this.active) {
      if (this.s.told.includes(r.run)) continue;
      this.s.told.push(r.run);
      this.dirty = true;
      this.host.toast(`🎉 ${r.def.name} has begun — ${r.def.blurb} (Events in the menu)`);
    }
  }

  /** Count a stat (from the challenge counters) in a land. */
  bump(stat: ChallengeStat, n: number, zone: number): void {
    if (n <= 0) return;
    for (const r of this.active) {
      const st = this.state(r.run);
      for (const c of r.def.challenges) {
        if (!counts(c, stat, zone)) continue;
        const cur = st.prog[c.id] ?? 0;
        if (cur >= c.goal) continue;
        st.prog[c.id] = stat === 'wave' ? Math.max(cur, n) : Math.min(c.goal, cur + n);
        this.dirty = true;
        if (st.prog[c.id] >= c.goal) this.host.toast(`✔ ${r.def.name}: ${c.text}`);
      }
      if (!st.claimed && r.def.challenges.every((c) => (st.prog[c.id] ?? 0) >= c.goal)) {
        st.claimed = true;
        if (!this.s.seals.includes(r.def.reward.seal)) this.s.seals.push(r.def.reward.seal);
        this.host.reward(r.def.reward.shards);
        // Translated before upper-casing (the HUD can't match an upper-cased name).
        this.host.banner(t(r.def.name).toUpperCase(), `${r.def.reward.seal} · +${r.def.reward.shards} ◆`);
      }
      if (r.def.community.stat === stat && stat !== 'wave') {
        st.pending += n;
        this.dirty = true;
      }
    }
  }

  update(dt: number): void {
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 60;
      this.refresh();
    }
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 60;
      void this.sync();
    }
    if (this.dirty) this.save();
  }

  /** Send waiting contributions and fetch the totals. Quietly does nothing offline. */
  async sync(): Promise<void> {
    const runs = this.active.map((r) => r.run);
    if (!runs.length || typeof fetch !== 'function') return;
    for (const run of runs) {
      const st = this.state(run);
      if (st.pending <= 0) continue;
      const add = st.pending;
      const res = await post('/api/community', { id: this.s.id, run, add });
      if (res) {
        st.pending -= add;
        st.given += add;
        this.community.set(run, res);
        this.dirty = true;
      }
    }
    const got = await get(`/api/community?runs=${runs.join(',')}`);
    if (got) for (const [run, s] of Object.entries(got)) this.community.set(run, s);
  }

  private save(): void {
    this.dirty = false;
    // Forget runs over a year old.
    const keep = new Set(Object.keys(this.s.runs).sort().slice(-60));
    for (const k of Object.keys(this.s.runs)) if (!keep.has(k)) delete this.s.runs[k];
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      // Storage full or blocked.
    }
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const post = (url: string, body: unknown): Promise<CommunityStatus | null> => call(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (url: string): Promise<Record<string, CommunityStatus> | null> => call(url);
