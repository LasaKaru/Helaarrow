import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import { BOARD_IDS, Leaderboards, parseSubmit, periodKey, type BoardId, type ScoreEntry } from '../shared/challenges';
import { writeFileAtomic } from './fsutil';
import { clientIp } from './security';

/**
 * Leaderboard HTTP API (README §16.2):
 *   GET  /api/leaderboard?board=endless-daily  → { board, period, entries }
 *   POST /api/score  { board, name, hero, score } → { rank, best }
 * Boards live in memory and are written to a JSON file (LEADERBOARD_FILE,
 * default ./data/leaderboards.json). Submissions are validated, size-capped
 * and rate limited per address. Scores are self-reported: this is a
 * friendly board, not an anti-cheat system.
 */
export class LeaderboardApi {
  readonly boards = new Leaderboards();
  private readonly file: string;
  private dirty = false;
  private readonly hits = new Map<string, number[]>();

  constructor(file = process.env.LEADERBOARD_FILE ?? path.resolve('data', 'leaderboards.json'), private readonly now: () => number = Date.now) {
    this.file = file;
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Record<string, ScoreEntry[]>;
      for (const [k, v] of Object.entries(raw)) if (Array.isArray(v)) this.boards.boards.set(k, v.filter((e) => e && typeof e.name === 'string' && typeof e.score === 'number'));
    } catch {
      // First run (or unreadable file): start empty.
    }
    this.boards.prune(this.now());
    setInterval(() => this.flush(), 15_000).unref();
  }

  /** Handle /api/* requests; returns false if the path is not ours. */
  handle(req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean {
    if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
      const board = url.searchParams.get('board') as BoardId | null;
      if (!board || !BOARD_IDS.includes(board)) return this.json(res, 400, { error: 'unknown board' });
      const t = this.now();
      return this.json(res, 200, { board, period: periodKey(board, t), entries: this.boards.top(board, t, 20) });
    }
    if (url.pathname === '/api/score' && req.method === 'POST') {
      const ip = clientIp(req);
      if (!this.allow(ip)) return this.json(res, 429, { error: 'slow down' });
      let body = '';
      req.on('data', (c: Buffer) => {
        body += c.toString();
        if (body.length > 2048) req.destroy();
      });
      req.on('end', () => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(body);
        } catch {
          parsed = null;
        }
        const s = parseSubmit(parsed);
        if (!s) {
          this.json(res, 400, { error: 'invalid score' });
          return;
        }
        const t = this.now();
        this.boards.prune(t);
        const r = this.boards.submit(s, t);
        this.dirty = true;
        this.json(res, 200, r);
      });
      return true;
    }
    return false;
  }

  /** 12 submissions per minute per address. */
  private allow(ip: string): boolean {
    const t = this.now();
    const list = (this.hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= 12) return false;
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }

  private json(res: http.ServerResponse, code: number, body: unknown): true {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
    return true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      writeFileAtomic(this.file, JSON.stringify(Object.fromEntries(this.boards.boards)));
    } catch (e) {
      console.warn('leaderboard save failed', e);
    }
  }
}
