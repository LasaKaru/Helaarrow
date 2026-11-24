import fs from 'node:fs';
import type http from 'node:http';
import { writeFileAtomic } from './fsutil';
import { weekIndex } from '../shared/challenges';
import { themeFor } from '../shared/photocontest';
import { cleanSubmission, featuredFor, prune, upsert, type PhotoSubmission } from '../shared/photoshare';
import { adminAllowed, clientIp, sameSite } from './security';

/**
 * The weekly featured photos (L3):
 *   POST /api/photos           { id, week, score, name, thumb }  submit your best of the week
 *   GET  /api/photos/featured  this week's and last week's featured photos
 *   GET  /admin/photos         moderation page (PHOTO_KEY, or localhost only when no key is set)
 *   POST /admin/photos         { id, week, action: 'approve' | 'remove' } from that page
 * Submissions wait for a moderator unless PHOTO_AUTOAPPROVE=1. Posts are
 * rate limited; one entry per player per week (the best score).
 */
export class PhotoBoard {
  private list: PhotoSubmission[] = [];
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly file: string,
    private readonly key = process.env.PHOTO_KEY ?? process.env.TELEMETRY_KEY ?? '',
    private readonly autoApprove = process.env.PHOTO_AUTOAPPROVE === '1',
    private readonly now: () => number = Date.now,
  ) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { list?: PhotoSubmission[] };
      if (Array.isArray(raw?.list)) this.list = raw.list;
    } catch {
      // No photos yet.
    }
  }

  private save(): void {
    this.list = prune(this.list, weekIndex(this.now()));
    try {
      writeFileAtomic(this.file, JSON.stringify({ list: this.list }));
    } catch {
      // Disk unavailable: kept in memory.
    }
  }

  submit(raw: unknown): { ok: true; pending: boolean } | { ok: false; error: string } {
    const s = cleanSubmission(raw, this.now());
    if (typeof s === 'string') return { ok: false, error: s };
    s.approved = this.autoApprove;
    const before = this.list;
    this.list = upsert(this.list, s);
    if (this.list !== before) this.save();
    return { ok: true, pending: !this.autoApprove };
  }

  featured(): { week: number; theme: string; featured: ReturnType<typeof featuredFor>; last: { week: number; theme: string; featured: ReturnType<typeof featuredFor> } } {
    const w = weekIndex(this.now());
    return {
      week: w, theme: themeFor(w).name, featured: featuredFor(this.list, w),
      last: { week: w - 1, theme: themeFor(w - 1).name, featured: featuredFor(this.list, w - 1) },
    };
  }

  moderate(id: string, week: number, action: string): boolean {
    const i = this.list.findIndex((s) => s.id === id && s.week === week);
    if (i < 0) return false;
    if (action === 'approve') this.list[i] = { ...this.list[i], approved: true };
    else if (action === 'remove') this.list.splice(i, 1);
    else return false;
    this.save();
    return true;
  }

  private admin(req: http.IncomingMessage, url: URL): boolean {
    return adminAllowed(req, url, this.key);
  }

  private allow(ip: string): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= 4) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 10_000) this.hits.clear();
    return true;
  }

  /** The moderation page: pending first, then approved, each with approve / remove. */
  private page(url: URL): string {
    const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    const key = url.searchParams.get('key') ?? '';
    const w = weekIndex(this.now());
    const rows = this.list.filter((s) => s.week >= w - 1).sort((a, b) => Number(a.approved) - Number(b.approved) || b.score - a.score).map((s) => `
      <div class="ph ${s.approved ? 'ok' : 'wait'}"><img src="${esc(s.thumb)}" alt=""><p><b>${esc(s.name)}</b> · ${s.score} · week ${s.week} · ${s.approved ? 'approved' : 'waiting'}</p>
      <form method="post" action="/admin/photos?key=${encodeURIComponent(key)}"><input type="hidden" name="id" value="${esc(s.id)}"><input type="hidden" name="week" value="${s.week}">
      ${s.approved ? '' : '<button name="action" value="approve">Approve</button>'} <button name="action" value="remove">Remove</button></form></div>`).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HELARROW · Photo moderation</title>
<style>body{font:15px system-ui,sans-serif;background:#f4f1e8;color:#16130f;margin:0;padding:20px 16px}main{max-width:1000px;margin:auto}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.ph{background:#fffdf7;border:2px solid #d9d2c3;border-radius:8px;padding:8px}.ph.wait{border-color:#c8102e}.ph img{width:100%;border-radius:4px;display:block}.ph p{margin:6px 0}button{font:inherit;padding:4px 10px}</style></head>
<body><main><h1>Photo moderation</h1><p>This week: ${esc(themeFor(w).name)}. Waiting photos are outlined in red; only approved ones are featured in the game.</p><div class="grid">${rows || '<p>No submissions yet.</p>'}</div></main></body></html>`;
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    const json = (code: number, body: unknown): true => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
      return true;
    };
    const readBody = (limit: number, done: (text: string) => void): void => {
      let body = '';
      req.on('data', (c: Buffer) => {
        body += c.toString();
        if (body.length > limit) req.destroy();
      });
      req.on('end', () => done(body));
    };
    if (url.pathname === '/api/photos/featured' && req.method === 'GET') return json(200, this.featured());
    if (url.pathname === '/api/photos' && req.method === 'POST') {
      if (!this.allow(clientIp(req))) return json(429, { error: 'slow down' });
      readBody(100_000, (text) => {
        try {
          const r = this.submit(JSON.parse(text));
          json(r.ok ? 200 : 400, r);
        } catch {
          json(400, { error: 'bad json' });
        }
      });
      return true;
    }
    if (url.pathname === '/admin/photos') {
      if (!this.admin(req, url)) return json(403, { error: 'forbidden' });
      const html = (): true => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'" }).end(this.page(url));
        return true;
      };
      if (req.method === 'GET') return html();
      if (req.method === 'POST') {
        // Only from this page: another site cannot make a moderator's browser approve or remove photos.
        if (!sameSite(req)) return json(403, { error: 'cross-site request refused' });
        readBody(2000, (text) => {
          const f = new URLSearchParams(text);
          this.moderate(f.get('id') ?? '', Number(f.get('week')), f.get('action') ?? '');
          html();
        });
        return true;
      }
    }
    return false;
  }
}
