import { CLAN_POINTS, CLAN_REPORT_MAX, type ClanDeed, type ClanRecord } from '../../shared/clans';

const KEY = 'helarrow.clan.v1';
/** The secret the clan server gave this archer name (security audit), by name. */
const SECRETS = 'helarrow.clan.secret.v1';

export interface ClanView {
  tag: string;
  name: string;
  color: string;
  members: string[];
  week: number;
  memberWeek: Record<string, number>;
  points: number;
  /** The guild hall stash (G19). */
  stash: Record<string, number>;
}

type Post = { ok: boolean; clan?: ClanRecord | null; error?: string; secret?: string };

/**
 * Clans (F42), client side: remembers your clan, talks to the clan API,
 * and batches the points your deeds earn into a report every half minute.
 * Everything fails quietly offline.
 */
export class Clans {
  mine: ClanView | null = null;
  private pending = 0;

  constructor(private readonly member: () => string) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ClanView | null;
      if (raw && typeof raw.tag === 'string') this.mine = raw;
    } catch {
      this.mine = null;
    }
    window.setInterval(() => void this.flush(), 30_000);
  }

  private view(c: ClanRecord | null | undefined): ClanView | null {
    if (!c) return null;
    const w = Math.max(...Object.keys(c.weeks).map(Number), -1);
    return { tag: c.tag, name: c.name, color: c.color, members: c.members, week: c.week, memberWeek: c.memberWeek, points: c.weeks[c.week] ?? c.weeks[w] ?? 0, stash: c.stash ?? {} };
  }

  private remember(c: ClanView | null): void {
    this.mine = c;
    try {
      localStorage.setItem(KEY, JSON.stringify(c));
    } catch {
      /* private */
    }
  }

  /** The clan server's secret for an archer name: proves to it that we are that archer. */
  private secrets(): Record<string, string> {
    try {
      const raw = JSON.parse(localStorage.getItem(SECRETS) ?? '{}') as unknown;
      return raw && typeof raw === 'object' ? (raw as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  private keepSecret(member: string, s: string): void {
    try {
      localStorage.setItem(SECRETS, JSON.stringify({ ...this.secrets(), [member]: s }));
    } catch {
      /* private */
    }
  }

  private async post(body: Record<string, unknown>): Promise<Post | null> {
    const member = this.member();
    try {
      const r = await fetch('/api/clan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, member, secret: this.secrets()[member] }) });
      const out = (await r.json()) as Post;
      if (typeof out.secret === 'string') this.keepSecret(member, out.secret);
      return out;
    } catch {
      return null;
    }
  }

  /** Re-read my clan from the server. */
  async refresh(): Promise<ClanView | null> {
    try {
      const r = await fetch(`/api/clan?member=${encodeURIComponent(this.member())}`);
      const b = (await r.json()) as { clan: ClanRecord | null };
      this.remember(this.view(b.clan));
    } catch {
      /* offline: keep the cached clan */
    }
    return this.mine;
  }

  /** Guild hall stash (G19): the server confirms before anything moves. */
  async deposit(item: string, n: number): Promise<string | null> {
    const r = await this.post({ op: 'deposit', item, n });
    if (!r) return 'The clan hall is closed (the clan server is offline)';
    if (!r.ok) return r.error ?? 'The stash refused it';
    this.remember(this.view(r.clan));
    return null;
  }

  async withdraw(item: string, n: number): Promise<string | null> {
    const r = await this.post({ op: 'withdraw', item, n });
    if (!r) return 'The clan hall is closed (the clan server is offline)';
    if (!r.ok) return r.error ?? 'The stash refused it';
    this.remember(this.view(r.clan));
    return null;
  }

  async create(tag: string, name: string, color: string): Promise<string | null> {
    const r = await this.post({ op: 'create', tag, name, color });
    if (!r) return 'The clan server is offline';
    if (!r.ok) return r.error ?? 'Could not create the clan';
    this.remember(this.view(r.clan));
    return null;
  }

  async join(tag: string): Promise<string | null> {
    const r = await this.post({ op: 'join', tag: tag.toUpperCase() });
    if (!r) return 'The clan server is offline';
    if (!r.ok) return r.error ?? 'Could not join';
    this.remember(this.view(r.clan));
    return null;
  }

  async leave(): Promise<void> {
    await this.post({ op: 'leave' });
    this.remember(null);
  }

  /** A deed done: its points go into the next report. */
  earn(deed: ClanDeed): void {
    if (!this.mine) return;
    this.pending = Math.min(CLAN_REPORT_MAX * 4, this.pending + CLAN_POINTS[deed]);
  }

  async flush(): Promise<void> {
    if (!this.mine || this.pending <= 0) return;
    const pts = Math.min(CLAN_REPORT_MAX, this.pending);
    this.pending -= pts;
    const r = await this.post({ op: 'points', pts });
    if (r?.ok) this.remember(this.view(r.clan));
    else if (!r) this.pending += pts;
  }

  async top(): Promise<{ tag: string; name: string; color: string; members: number; points: number }[] | null> {
    try {
      const r = await fetch('/api/clans');
      return ((await r.json()) as { clans: { tag: string; name: string; color: string; members: number; points: number }[] }).clans;
    } catch {
      return null;
    }
  }
}
