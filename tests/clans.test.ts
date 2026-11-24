import { describe, expect, it } from 'vitest';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { CLAN_MAX_MEMBERS, CLAN_REPORT_MAX, ClanStore } from '../shared/clans';
import { ClanApi } from '../server/clans';

const T = 1_800_000_000_000;

describe('clans (F42)', () => {
  it('founds, joins, reports and ranks clans', () => {
    const s = new ClanStore();
    expect(s.create('ink', 'Ink Hands', '#e0102f', 'Nila').ok).toBe(false);
    expect(s.create('INK', 'Ink Hands', '#e0102f', 'Nila').ok).toBe(true);
    expect(s.create('INK', 'Again', '#1e3bd6', 'Kavi').ok).toBe(false);
    expect(s.join('INK', 'Kavi').ok).toBe(true);
    expect(s.create('RED', 'Red Bows', '#1e3bd6', 'Dara').ok).toBe(true);
    s.report('Nila', 50, T);
    s.report('Kavi', 9999, T);
    s.report('Dara', 30, T);
    const top = s.top(T);
    expect(top[0]).toMatchObject({ tag: 'INK', points: 50 + CLAN_REPORT_MAX, members: 2 });
    expect(s.of('Kavi')?.memberWeek.Kavi).toBe(CLAN_REPORT_MAX);
    expect(s.report('Nobody', 5, T).ok).toBe(false);
  });

  it('moves members between clans and disbands empty ones', () => {
    const s = new ClanStore();
    s.create('AA', 'Alpha Archers', '#e0102f', 'One');
    s.create('BB', 'Beta Bows', '#1e3bd6', 'Two');
    s.join('BB', 'One');
    expect(s.clans.has('AA')).toBe(false);
    expect(s.of('One')?.tag).toBe('BB');
    for (let i = 0; i < CLAN_MAX_MEMBERS + 5; i++) s.join('BB', `M${i}`);
    expect(s.clans.get('BB')!.members.length).toBe(CLAN_MAX_MEMBERS);
    const copy = new ClanStore();
    copy.load(JSON.parse(JSON.stringify(s.save())));
    expect(copy.clans.get('BB')?.members.length).toBe(CLAN_MAX_MEMBERS);
  });

  it('serves the clan API over HTTP', async () => {
    const api = new ClanApi(path.join(os.tmpdir(), `clans-${Date.now()}.json`), () => T);
    const server = http.createServer((req, res) => {
      if (!api.handle(req, res, new URL(req.url ?? '/', 'http://x'))) res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, r));
    const port = (server.address() as { port: number }).port;
    const post = (b: object): Promise<{ ok: boolean; clan?: { tag: string }; secret?: string; error?: string }> => fetch(`http://127.0.0.1:${port}/api/clan`, { method: 'POST', body: JSON.stringify(b) }).then((r) => r.json());
    const made = await post({ op: 'create', tag: 'SUN', name: 'Sun Archers', color: '#f2c22e', member: 'Rani' });
    expect(made.ok).toBe(true);
    // Security audit: the name alone no longer speaks for Rani; her secret does.
    const secret = made.secret!;
    expect(secret).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect((await post({ op: 'points', member: 'Rani', pts: 40 })).ok).toBe(false);
    expect((await post({ op: 'leave', member: 'Rani', secret: 'guess' })).ok).toBe(false);
    expect((await post({ op: 'join', tag: 'SUN', member: 'Rani' })).ok).toBe(false);
    expect((await post({ op: 'points', member: 'Rani', pts: 40, secret })).ok).toBe(true);
    const top = await fetch(`http://127.0.0.1:${port}/api/clans`).then((r) => r.json()) as { clans: { tag: string; points: number }[] };
    expect(top.clans[0]).toMatchObject({ tag: 'SUN', points: 40 });
    const mine = await fetch(`http://127.0.0.1:${port}/api/clan?member=Rani`).then((r) => r.json()) as { clan: { tag: string } };
    expect(mine.clan.tag).toBe('SUN');
    expect((await post({ op: 'leave', member: 'Rani', secret })).ok).toBe(true);
    // Out of every clan, the name is free again.
    expect((await post({ op: 'create', tag: 'MOON', name: 'Moon Archers', color: '#1e3bd6', member: 'Rani' })).ok).toBe(true);
    server.close();
  });
});
