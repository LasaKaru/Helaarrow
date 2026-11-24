import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { ClanStore, validMember } from '../shared/clans';
import { writeFileAtomic } from './fsutil';
import { clientIp, hashSecret, RateLimiter, safeEqual, secret } from './security';

/**
 * Clan HTTP API (F42):
 *   GET  /api/clans                         → { clans: top this week }
 *   GET  /api/clan?member=NAME | ?tag=TAG   → { clan } or { clan: null }
 *   POST /api/clan { op, member, secret?, tag?, name?, color?, pts? }
 *        op: create | join | leave | points  → { ok, clan?, secret?, error? }
 *        op: deposit | withdraw { item, n }   → the guild hall stash (G19)
 * Clans live in memory and are written to CLANS_FILE (default ./data/clans.json).
 * Requests are size-capped and rate limited per address.
 *
 * Who is a member (security audit): a member's name is public, so the name alone proves nothing. The
 * first time a name creates or joins a clan the server hands back a secret; every later request for
 * that name (points, the stash, leaving, joining another clan) must carry it. Only a hash of the secret
 * is stored, in CLANS_FILE.keys.json. A name already in a clan from before this rule claims its secret
 * on its next request. Leaving every clan frees the name.
 */
export class ClanApi {
  readonly store = new ClanStore();
  private dirty = false;
  private readonly limiter = new RateLimiter(30);
  /** Member name → hash of its secret. */
  private readonly keys = new Map<string, string>();
  private readonly keyFile: string;

  constructor(private readonly file = process.env.CLANS_FILE ?? path.resolve('data', 'clans.json'), private readonly now: () => number = Date.now) {
    this.keyFile = `${file}.keys.json`;
    try {
      this.store.load(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch {
      // First run: no clans yet.
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.keyFile, 'utf8')) as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) if (validMember(k) && typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)) this.keys.set(k, v);
    } catch {
      // No keys yet.
    }
    setInterval(() => this.flush(), 15_000).unref();
  }

  /**
   * Does this request speak for `member`? A name with a secret needs it; a name without one gets one
   * (returned to the caller) when `claim` is set: creating or joining, or a member from before the rule.
   */
  private vouch(member: unknown, given: unknown, claim: boolean): { ok: true; issued?: string } | { ok: false } {
    if (!validMember(member)) return { ok: false };
    const hash = this.keys.get(member);
    if (hash) return typeof given === 'string' && given.length > 0 && safeEqual(hashSecret(given), hash) ? { ok: true } : { ok: false };
    if (!claim && !this.store.of(member)) return { ok: true };
    const s = secret();
    this.keys.set(member, hashSecret(s));
    this.dirty = true;
    return { ok: true, issued: s };
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    if (url.pathname === '/api/clans' && req.method === 'GET') return this.json(res, 200, { clans: this.store.top(this.now()) });
    if (url.pathname === '/api/clan' && req.method === 'GET') {
      const tag = url.searchParams.get('tag'), member = url.searchParams.get('member');
      const clan = tag ? this.store.clans.get(tag) ?? null : member ? this.store.of(member) : null;
      return this.json(res, 200, { clan });
    }
    if (url.pathname === '/api/clan' && req.method === 'POST') {
      if (!this.limiter.allow(clientIp(req))) return this.json(res, 429, { ok: false, error: 'slow down' });
      let body = '';
      let tooBig = false;
      req.on('data', (c: Buffer) => {
        body += c.toString();
        if (body.length > 1024) {
          tooBig = true;
          req.destroy();
        }
      });
      req.on('end', () => {
        if (tooBig) return;
        let b: Record<string, unknown> = {};
        try {
          const parsed = JSON.parse(body) as unknown;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) b = parsed as Record<string, unknown>;
        } catch {
          b = {};
        }
        const v = this.vouch(b.member, b.secret, b.op === 'create' || b.op === 'join' || this.store.of(String(b.member)) !== null);
        if (!v.ok) {
          this.json(res, 403, { ok: false, error: 'That archer name belongs to someone else on this server' });
          return;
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
        // Out of every clan: the name is free for anyone again.
        if (r.ok && typeof b.member === 'string' && !s.of(b.member)) this.keys.delete(b.member);
        // A secret issued for a request that then failed is withdrawn, so a mistyped tag cannot squat a name.
        if (!r.ok && v.issued) this.keys.delete(String(b.member));
        this.json(res, r.ok ? 200 : 400, r.ok && v.issued ? { ...r, secret: v.issued } : r);
      });
      return true;
    }
    return false;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileAtomic(this.file, JSON.stringify(this.store.save()));
      writeFileAtomic(this.keyFile, JSON.stringify(Object.fromEntries(this.keys)));
    } catch {
      // Disk unavailable: kept in memory.
    }
  }

  private json(res: http.ServerResponse, status: number, body: unknown): true {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    return true;
  }
}
