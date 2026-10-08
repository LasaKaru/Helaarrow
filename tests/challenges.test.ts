import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAILY_POOL, Leaderboards, dailyFor, dayIndex, parseSubmit, periodKey, untilReset, weekIndex, weeklyFor } from '../shared/challenges';
import { LeaderboardApi } from '../server/leaderboard';

const T = Date.UTC(2026, 9, 8, 15, 30); // a Thursday

describe('challenge schedule', () => {
  it('picks three distinct, deterministic challenges per day and week', () => {
    const d = dayIndex(T);
    expect(dailyFor(d).map((c) => c.id)).toEqual(dailyFor(d).map((c) => c.id));
    expect(new Set(dailyFor(d).map((c) => c.id)).size).toBe(3);
    expect(new Set(weeklyFor(weekIndex(T)).map((c) => c.id)).size).toBe(3);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) for (const c of dailyFor(d + i)) seen.add(c.id);
    expect(seen.size).toBe(DAILY_POOL.length);
  });

  it('weeks start on Monday UTC and resets count down', () => {
    const mon = Date.UTC(2026, 9, 5, 0, 0);
    expect(weekIndex(mon)).toBe(weekIndex(T));
    expect(weekIndex(mon - 1)).toBe(weekIndex(T) - 1);
    expect(untilReset(T, false)).toBe(Date.UTC(2026, 9, 9) - T);
    expect(untilReset(T, true)).toBe(Date.UTC(2026, 9, 12) - T);
  });
});

describe('leaderboards', () => {
  it('validates submissions', () => {
    expect(parseSubmit({ board: 'endless-best', name: 'Nila<script>', hero: 'nila', score: 12 })).toEqual({ board: 'endless-best', name: 'Nilascript', hero: 'nila', score: 12 });
    expect(parseSubmit({ board: 'endless-best', name: 'x', score: 5000 })).toBeNull();
    expect(parseSubmit({ board: 'nope', name: 'x', score: 3 })).toBeNull();
    expect(parseSubmit({ board: 'endless-best', name: '   ', score: 3 })).toBeNull();
    expect(parseSubmit({ board: 'endless-best', name: 'a', score: 2.5 })).toBeNull();
  });

  it('keeps one best score per name, ranked', () => {
    const lb = new Leaderboards();
    lb.submit({ board: 'endless-daily', name: 'Ama', hero: 'nila', score: 5 }, T);
    lb.submit({ board: 'endless-daily', name: 'Kavi', hero: 'kavi', score: 9 }, T);
    expect(lb.submit({ board: 'endless-daily', name: 'ama', hero: 'nila', score: 3 }, T)).toEqual({ rank: 2, best: 5 });
    expect(lb.submit({ board: 'endless-daily', name: 'Ama', hero: 'nila', score: 12 }, T).rank).toBe(1);
    expect(lb.top('endless-daily', T).map((e) => e.score)).toEqual([12, 9]);
    lb.prune(T + 86_400_000);
    expect(lb.top('endless-daily', T)).toEqual([]);
    expect(periodKey('endless-best', T)).toBe('all');
  });

  it('serves the HTTP API and persists to disk', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hlb-')), 'lb.json');
    const api = new LeaderboardApi(file, () => T);
    const srv = http.createServer((req, res) => {
      if (!api.handle(req, res, new URL(req.url ?? '/', 'http://x'))) res.writeHead(404).end();
    });
    await new Promise<void>((r) => srv.listen(0, r));
    const port = (srv.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;
    const post = (body: unknown): Promise<Response> => fetch(`${base}/api/score`, { method: 'POST', body: JSON.stringify(body) });
    expect((await post({ board: 'endless-best', name: 'Sanda', hero: 'sanda', score: 7 })).status).toBe(200);
    expect((await post({ board: 'endless-best', name: 'Sanda', score: -1 })).status).toBe(400);
    const got = await (await fetch(`${base}/api/leaderboard?board=endless-best`)).json() as { entries: { name: string; score: number }[] };
    expect(got.entries[0]).toMatchObject({ name: 'Sanda', score: 7 });
    expect((await fetch(`${base}/api/leaderboard?board=bogus`)).status).toBe(400);
    let limited = 0;
    for (let i = 0; i < 14; i++) if ((await post({ board: 'endless-best', name: 'Spam', score: 1 })).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
    api.flush();
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))['endless-best:all'][0].name).toBe('Sanda');
    srv.close();
  });
});
