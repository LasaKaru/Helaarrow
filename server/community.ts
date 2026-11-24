import fs from 'node:fs';
import type http from 'node:http';
import { writeFileAtomic } from './fsutil';
import { COMMUNITY_DAILY_CAP, activeEvents, eventById } from '../shared/liveEvents';
import { clientIp } from './security';

/**
 * Community goals for live events (L1):
 *   GET  /api/community?runs=vesak-2026,obon-2026  → { [run]: { total, target, players } }
 *   POST /api/community  { id, run, add }          → { total, target, players }
 * Contributions are only taken for an event that is running (or ended in the
 * last hour, for a batch sent late), each install may add at most
 * COMMUNITY_DAILY_CAP a day to a goal (anything above is dropped silently),
 * and posts are rate limited. Totals are saved to disk; installs are kept
 * only as counts per day (no names, no addresses).
 */
interface RunTotal {
  total: number;
  players: number;
  /** install → [day, added that day] (pruned when the run ends). */
  given: Record<string, [string, number]>;
}

export class CommunityGoals {
  private runs: Record<string, RunTotal> = {};
  private dirty = false;
  private readonly hits = new Map<string, number[]>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly file: string, private readonly now: () => number = Date.now) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { runs?: Record<string, RunTotal> };
      if (raw && raw.runs && typeof raw.runs === 'object') this.runs = raw.runs;
    } catch {
      // No goals yet.
    }
  }

  /** Save every few seconds while totals change (call stop() on shutdown). */
  start(): void {
    this.timer ??= setInterval(() => this.flush(), 5000);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.flush();
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    // Old runs keep their totals but forget who gave what.
    const live = new Set(activeEvents(this.now()).map((r) => r.run));
    for (const [run, r] of Object.entries(this.runs)) if (!live.has(run)) r.given = {};
    try {
      writeFileAtomic(this.file, JSON.stringify({ runs: this.runs }));
    } catch {
      // Disk unavailable: totals stay in memory.
    }
  }

  /** Is this run taking contributions right now? */
  private open(run: string): { target: number } | null {
    const t = this.now();
    const id = run.replace(/-\d{4}$/, '');
    const def = eventById(id);
    if (!def) return null;
    const r = activeEvents(t - 3_600_000).concat(activeEvents(t)).find((x) => x.run === run);
    return r ? { target: def.community.target } : null;
  }

  status(run: string): { total: number; target: number; players: number } | null {
    const def = eventById(run.replace(/-\d{4}$/, ''));
    if (!def) return null;
    const r = this.runs[run];
    return { total: r?.total ?? 0, target: def.community.target, players: r?.players ?? 0 };
  }

  /** Add an install's contribution; returns the new status, or null when refused. */
  contribute(id: string, run: string, add: number): { total: number; target: number; players: number } | null {
    if (!/^[a-z0-9]{8,32}$/.test(id) || !Number.isFinite(add) || add <= 0) return null;
    const open = this.open(run);
    if (!open) return null;
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const r = (this.runs[run] ??= { total: 0, players: 0, given: {} });
    const prev = r.given[id];
    if (!prev) r.players++;
    const today = prev && prev[0] === day ? prev[1] : 0;
    const take = Math.max(0, Math.min(Math.floor(add), COMMUNITY_DAILY_CAP - today));
    r.given[id] = [day, today + take];
    r.total += take;
    if (take > 0) this.dirty = true;
    return { total: r.total, target: open.target, players: r.players };
  }

  private allow(ip: string): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= 12) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 10_000) this.hits.clear();
    return true;
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    if (url.pathname !== '/api/community') return false;
    const json = (code: number, body: unknown): true => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
      return true;
    };
    if (req.method === 'GET') {
      const out: Record<string, unknown> = {};
      for (const run of (url.searchParams.get('runs') ?? '').split(',').slice(0, 8)) {
        const s = /^[a-z]+-\d{4}$/.test(run) ? this.status(run) : null;
        if (s) out[run] = s;
      }
      return json(200, out);
    }
    if (req.method !== 'POST') return json(405, { error: 'method' });
    if (!this.allow(clientIp(req))) return json(429, { error: 'slow down' });
    let body = '';
    req.on('data', (c: Buffer) => {
      body += c.toString();
      if (body.length > 2000) req.destroy();
    });
    req.on('end', () => {
      try {
        const b = JSON.parse(body) as { id?: unknown; run?: unknown; add?: unknown };
        const s = typeof b.id === 'string' && typeof b.run === 'string' && typeof b.add === 'number' ? this.contribute(b.id, b.run, b.add) : null;
        if (s) json(200, s);
        else json(400, { error: 'refused' });
      } catch {
        json(400, { error: 'bad json' });
      }
    });
    return true;
  }
}
