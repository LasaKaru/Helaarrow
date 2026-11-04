import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { MAX_BATCH_BYTES, TelemetryAggregate, parseBatch } from '../shared/telemetry';
import { CrashBook, qaFromReports, readLines, renderDashboard } from '../shared/crashdash';

/**
 * Telemetry sink (README §22):
 *   POST /api/telemetry           batch of opt-in error reports / events → 204
 *   GET  /api/telemetry/summary   aggregate (needs ?key=TELEMETRY_KEY when that env var is set)
 *   GET  /admin/crashes           the crash dashboard (Q1), an HTML page; same key rule, and with no
 *                                 key set it answers only on this machine (localhost)
 *   GET  /api/telemetry/dashboard the dashboard's data as JSON
 * Accepted batches are validated and scrubbed again server-side, appended to
 * a daily JSON-lines file under data/telemetry/, and folded into a summary.
 * Client addresses are used only for rate limiting and are never stored.
 */
export class TelemetrySink {
  readonly aggregate = new TelemetryAggregate();
  /** The crash dashboard's book (Q1), rebuilt from the last 30 days on disk at start. */
  readonly book = new CrashBook();
  private readonly hits = new Map<string, number[]>();
  private bytesToday = 0;
  private day = '';

  constructor(
    private readonly dir = process.env.TELEMETRY_DIR ?? path.resolve('data', 'telemetry'),
    private readonly key = process.env.TELEMETRY_KEY ?? '',
    private readonly now: () => number = Date.now,
    /** Daily disk cap. */
    private readonly maxBytesPerDay = 50_000_000,
    /** Where the nightly QA reports are (campaign.json, soak.json, leak.json), if any. */
    private readonly qaDir = process.env.QA_DIR ?? '',
  ) {
    this.replay();
  }

  /** Fold the last 30 days of saved batches back in, so a restart keeps the dashboard's history. */
  private replay(): void {
    let files: string[] = [];
    try {
      files = fs.readdirSync(this.dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).sort().slice(-30);
    } catch {
      return;
    }
    for (const f of files) {
      try {
        for (const { at, batch } of readLines(fs.readFileSync(path.join(this.dir, f), 'utf8'))) {
          const clean = parseBatch(batch, at);
          if (clean) this.book.add(clean, at);
        }
      } catch {
        // An unreadable day is skipped.
      }
    }
  }

  private qa(): ReturnType<typeof qaFromReports> {
    if (!this.qaDir) return [];
    const read = (name: string): unknown => {
      try {
        return JSON.parse(fs.readFileSync(path.join(this.qaDir, `${name}.json`), 'utf8'));
      } catch {
        return null;
      }
    };
    return qaFromReports({ campaign: read('campaign'), soak: read('soak'), leak: read('leak') });
  }

  /** May this request see the dashboard? The key when one is set; otherwise only from this machine. */
  private admin(req: http.IncomingMessage, url: URL): boolean {
    if (this.key) return url.searchParams.get('key') === this.key;
    const ip = req.socket.remoteAddress ?? '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  }

  accept(raw: unknown): boolean {
    const batch = parseBatch(raw, this.now());
    if (!batch) return false;
    this.aggregate.add(batch);
    this.book.add(batch, this.now());
    const day = new Date(this.now()).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.bytesToday = 0;
    }
    const line = JSON.stringify({ at: this.now(), ...batch }) + '\n';
    if (this.bytesToday + line.length > this.maxBytesPerDay) return true;
    this.bytesToday += line.length;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.appendFile(path.join(this.dir, `${day}.jsonl`), line, () => undefined);
    } catch {
      // Disk unavailable: the in-memory summary still counts it.
    }
    return true;
  }

  private allow(ip: string): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= 20) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 10_000) this.hits.clear();
    return true;
  }

  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    const json = (code: number, body: unknown): true => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(body === null ? undefined : JSON.stringify(body));
      return true;
    };
    if (url.pathname === '/api/telemetry/summary' && req.method === 'GET') {
      if (this.key && url.searchParams.get('key') !== this.key) return json(403, { error: 'forbidden' });
      return json(200, this.aggregate.summary());
    }
    if ((url.pathname === '/admin/crashes' || url.pathname === '/api/telemetry/dashboard') && req.method === 'GET') {
      if (!this.admin(req, url)) return json(403, { error: 'forbidden' });
      const snap = this.book.snapshot(this.now());
      if (url.pathname.startsWith('/api/')) return json(200, { ...snap, qa: this.qa() });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:" }).end(renderDashboard(snap, this.qa()));
      return true;
    }
    if (url.pathname !== '/api/telemetry' || req.method !== 'POST') return false;
    if (!this.allow(req.socket.remoteAddress ?? '?')) return json(429, { error: 'slow down' });
    let body = '';
    let tooBig = false;
    req.on('data', (c: Buffer) => {
      body += c.toString();
      if (body.length > MAX_BATCH_BYTES) {
        tooBig = true;
        req.destroy();
      }
    });
    req.on('end', () => {
      if (tooBig) return;
      let raw: unknown = null;
      try {
        raw = JSON.parse(body);
      } catch {
        raw = null;
      }
      if (this.accept(raw)) json(204, null);
      else json(400, { error: 'invalid batch' });
    });
    return true;
  }
}
