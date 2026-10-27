import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { ClanStore } from '../shared/clans';
import { writeFileAtomic } from './fsutil';

/**
 * Clan HTTP API (F42):
 *   GET  /api/clans                         → { clans: top this week }
 *   GET  /api/clan?member=NAME | ?tag=TAG   → { clan } or { clan: null }
 *   POST /api/clan { op, member, tag?, name?, color?, pts? }
 *        op: create | join | leave | points  → { ok, clan? , error? }
 *        op: deposit | withdraw { item, n }   → the guild hall stash (G19)
 * Clans live in memory and are written to CLANS_FILE (default ./data/clans.json).
 * Requests are size-capped and rate limited per address.
 */
export class ClanApi {
  readonly store = new ClanStore();
  private dirty = false;
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly file = process.env.CLANS_FILE ?? path.resolve('data', 'clans.json'), private readonly now: () => number = Date.now) {
    try {
      this.store.load(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch {
      // First run: no clans yet.
    }
    setInterval(() => this.flush(), 15_000).unref();
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    if (url.pathname === '/api/clans' && req.method === 'GET') return this.json(res, 200, { clans: this.store.top(this.now()) });
    if (url.pathname === '/api/clan' && req.method === 'GET') {
      const tag = url.searchParams.get('tag'), member = url.searchParams.get('member');
      const clan = tag ? this.store.clans.get(tag) ?? null : member ? this.store.of(member) : null;
      return this.json(res, 200, { clan });
    }
    if (url.pathname === '/api/clan' && req.method === 'POST') {
      const ip = req.socket.remoteAddress ?? '?';
      if (!this.allow(ip)) return this.json(res, 429, { ok: false, error: 'slow down' });
      let body = '';
      req.on('data', (c: Buffer) => {
        body += c.toString();
        if (body.length > 1024) req.destroy();
      });
      req.on('end', () => {
        let b: Record<string, unknown> = {};
        try {
          b = JSON.parse(body) as Record<string, unknown>;
        } catch {
          b = {};
        }
        const s = this.store;
        const r = b.op === 'create' ? s.create(b.tag, b.name, b.color, b.member)
          : b.op === 'join' ? s.join(b.tag, b.member)
          : b.op === 'points' ? s.report(b.member, b.pts, this.now())
          : b.op === 'leave' ? (s.leave(b.member) ? { ok: true as const, clan: null } : { ok: false as const, error: 'Not in a clan' })
          : b.op === 'deposit' ? s.deposit(b.member, b.item, b.n)
          : b.op === 'withdraw' ? s.withdraw(b.member, b.item, b.n)
          : { ok: false as const, error: 'unknown op' };
        if (r.ok) this.dirty = true;
        this.json(res, r.ok ? 200 : 400, r);
      });
      return true;
    }
    return false;
  }

  /** 30 requests per minute per address. */
  private allow(ip: string): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= 30) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileAtomic(this.file, JSON.stringify(this.store.save()));
    } catch {
      // Disk unavailable: clans stay in memory.
    }
  }

  private json(res: http.ServerResponse, status: number, body: unknown): true {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    return true;
  }
}
