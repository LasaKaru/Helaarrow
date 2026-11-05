import { describe, expect, it } from 'vitest';
import { LIVE_EVENTS, activeEvents, communityProgress, counts, eventById, fullMoonsBetween, newMoonsBetween, orthodoxEaster, runsBetween, timeLeft, upcomingEvents, westernEaster } from '../shared/liveEvents';

const D = (y: number, m: number, d: number, h = 12): number => Date.UTC(y, m - 1, d, h);
const on = (id: string, y: number, m: number, d: number): boolean => activeEvents(D(y, m, d)).some((r) => r.def.id === id);

describe('live events calendar (L1)', () => {
  it('finds the moon within a day', () => {
    // Known full moons: 1 May 2026 (17:23 UTC), 26 Sep 2026; new moon 17 Feb 2026 (12:01 UTC).
    const full = fullMoonsBetween(D(2026, 4, 25), D(2026, 5, 5));
    expect(full.length).toBe(1);
    expect(Math.abs(full[0] - Date.UTC(2026, 4, 1, 17, 23))).toBeLessThan(86_400_000);
    const nm = newMoonsBetween(D(2026, 2, 10), D(2026, 2, 25));
    expect(Math.abs(nm[0] - Date.UTC(2026, 1, 17, 12, 1))).toBeLessThan(86_400_000);
  });

  it('runs each festival on its real dates', () => {
    expect(on('seollal', 2026, 2, 17)).toBe(true);
    expect(on('chuseok', 2026, 9, 25)).toBe(true);
    expect(on('chuseok', 2025, 10, 6)).toBe(true);
    expect(on('deepavali', 2026, 11, 8)).toBe(true);
    expect(on('vesak', 2025, 5, 12)).toBe(true);
    expect(on('vesak', 2026, 5, 1)).toBe(true);
    expect(on('avurudu', 2027, 4, 14)).toBe(true);
    expect(on('obon', 2026, 8, 15)).toBe(true);
    expect(on('tanabata', 2026, 7, 7)).toBe(true);
    expect(on('longnight', 2026, 12, 31)).toBe(true);
    expect(on('longnight', 2027, 1, 2)).toBe(true);
    expect(on('vesak', 2026, 6, 20)).toBe(false);
  });

  it('the Esala Perahera runs for the ten nights before its full moon', () => {
    const r = runsBetween(D(2026, 7, 1), D(2026, 9, 1)).find((x) => x.def.id === 'perahera')!;
    expect((r.end - r.start) / 86_400_000).toBe(12);
    expect(new Date(r.end).getUTCMonth() + 1).toBeGreaterThanOrEqual(7);
  });

  it('every year has every event once, each a few days long', () => {
    for (const y of [2026, 2027, 2028, 2030]) {
      for (const def of LIVE_EVENTS) {
        const w = def.window(y);
        expect(w, `${def.id} ${y}`).not.toBeNull();
        const days = (w![1] - w![0]) / 86_400_000;
        expect(days).toBeGreaterThanOrEqual(3);
        // Up to three weeks: the Spring Festival runs to the Lantern Festival, the winter markets through Advent.
        expect(days).toBeLessThanOrEqual(24);
      }
    }
  });

  it('works out Western and Orthodox Easter (W3)', () => {
    const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
    expect([2025, 2026, 2027, 2028, 2030].map((y) => iso(westernEaster(y)))).toEqual(['2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2030-04-21']);
    expect([2025, 2026, 2027, 2028, 2030].map((y) => iso(orthodoxEaster(y)))).toEqual(['2025-04-20', '2026-04-12', '2027-05-02', '2028-04-16', '2030-04-28']);
  });

  it('puts the festivals of the wider world on their real dates (W3)', () => {
    const on = (id: string, y: number, m: number, day: number): boolean => activeEvents(D(y, m, day)).some((r) => r.def.id === id);
    expect(on('chunjie', 2027, 2, 6)).toBe(true); // Chinese New Year 2027
    expect(on('chunjie', 2027, 2, 20)).toBe(true); // the Lantern Festival
    expect(on('zhongqiu', 2027, 9, 15)).toBe(true); // Mid-Autumn 2027
    expect(on('maslenitsa', 2027, 3, 14)).toBe(true); // Forgiveness Sunday 2027
    expect(on('maslenitsa', 2027, 3, 15)).toBe(false); // Clean Monday: Lent has begun
    expect(on('carnaval', 2027, 2, 8)).toBe(true); // Carnival Monday 2027
    expect(on('carnaval', 2026, 2, 16)).toBe(true); // Carnival Monday 2026
    expect(on('festajunina', 2027, 6, 24)).toBe(true); // São João
    expect(on('kupala', 2027, 6, 23)).toBe(true);
    expect(on('hallows', 2027, 11, 1)).toBe(true);
    expect(on('bonfire', 2026, 11, 5)).toBe(true);
    expect(on('wintermarkets', 2026, 12, 6)).toBe(true);
    expect(on('hidrellez', 2027, 5, 5)).toBe(true);
  });

  it('lets a festival with no land of its own count everywhere', () => {
    const carn = eventById('carnaval')!;
    expect(carn.zone).toBeUndefined();
    for (const c of carn.challenges) expect(c.zone).toBeUndefined();
    expect(counts(carn.challenges[2], 'banish', 7)).toBe(true);
  });

  it('is never empty for long: something is always coming', () => {
    for (let m = 1; m <= 12; m++) {
      const next = upcomingEvents(D(2026, m, 1), 1)[0];
      expect((next.start - D(2026, m, 1)) / 86_400_000).toBeLessThan(65);
    }
  });

  it('challenges count in their land only, and goals cap at full', () => {
    const c = eventById('perahera')!.challenges[0];
    expect(counts(c, 'banish', 13)).toBe(true);
    expect(counts(c, 'banish', 1)).toBe(false);
    expect(counts(eventById('vesak')!.challenges[0], 'banish', 7)).toBe(true);
    expect(communityProgress(750, 500)).toBe(1);
    expect(timeLeft(3 * 86_400_000 + 5)).toBe('3 days');
    expect(timeLeft(5 * 3_600_000)).toBe('5 h');
  });

  it('every event names real challenge stats and a festival that exists', async () => {
    const { FESTIVAL_KINDS } = await import('../shared/festivals');
    const ids = new Set<string>();
    for (const e of LIVE_EVENTS) {
      expect(e.challenges.length).toBe(3);
      for (const c of e.challenges) {
        expect(ids.has(c.id)).toBe(false);
        ids.add(c.id);
      }
      if (e.festival) expect(FESTIVAL_KINDS).toContain(e.festival);
    }
  });
});

describe('community goals on the server (L1)', () => {
  it('adds contributions during the event, caps each player a day, and keeps totals across a restart', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { CommunityGoals } = await import('../server/community');
    const { COMMUNITY_DAILY_CAP } = await import('../shared/liveEvents');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-comm-')), 'community.json');
    let now = D(2026, 8, 14);
    const goals = new CommunityGoals(file, () => now);
    expect(goals.contribute('player0001', 'obon-2026', 50)?.total).toBe(50);
    expect(goals.contribute('player0002', 'obon-2026', 25)?.players).toBe(2);
    // The daily cap: anything above it is dropped.
    goals.contribute('player0001', 'obon-2026', 99_999);
    expect(goals.status('obon-2026')!.total).toBe(COMMUNITY_DAILY_CAP + 25);
    // A new day, a fresh allowance.
    now += 86_400_000;
    goals.contribute('player0001', 'obon-2026', 10);
    expect(goals.status('obon-2026')!.total).toBe(COMMUNITY_DAILY_CAP + 35);
    // Not running: refused. Unknown events and bad ids too.
    expect(goals.contribute('player0001', 'vesak-2026', 10)).toBeNull();
    expect(goals.contribute('player0001', 'nonsense-2026', 10)).toBeNull();
    expect(goals.contribute('NO!', 'obon-2026', 10)).toBeNull();
    goals.stop();
    const again = new CommunityGoals(file, () => now);
    expect(again.status('obon-2026')!.total).toBe(COMMUNITY_DAILY_CAP + 35);
    expect(again.status('obon-2026')!.players).toBe(2);
  });
});

describe('live events in the game (L1)', () => {
  it('counts challenges by land, rewards once, queues community contributions and opens the festival', async () => {
    const { LiveEvents } = await import('../src/game/LiveEvents');
    const toasts: string[] = [];
    let shards = 0, banners = 0;
    const now = D(2026, 8, 14); // Obon (Yamato)
    const ev = new LiveEvents({ toast: (t) => toasts.push(t), banner: () => { banners++; }, reward: (n) => { shards += n; }, now: () => now });
    ev.update(0);
    expect(ev.running.map((r) => r.def.id)).toContain('obon');
    expect(toasts.some((t) => t.includes('Obon'))).toBe(true);
    expect(ev.festivalOn('obon')).toBe(true);
    expect(ev.festivalOn('vesak')).toBe(false);
    const run = ev.running.find((r) => r.def.id === 'obon')!;
    // Banishes elsewhere do not count toward "in Yamato"; masks and missions count anywhere.
    ev.bump('banish', 100, 1);
    expect(ev.progress(run.run, 'obon-banish')).toBe(0);
    ev.bump('banish', 200, 4);
    expect(ev.progress(run.run, 'obon-banish')).toBe(150);
    ev.bump('mask', 10, 1);
    expect(shards).toBe(0);
    ev.bump('mission', 2, 9);
    expect(shards).toBe(run.def.reward.shards);
    expect(banners).toBe(1);
    expect(ev.seals).toContain(run.def.reward.seal);
    ev.bump('mission', 5, 9);
    expect(shards).toBe(run.def.reward.shards);
    // Every banish anywhere goes toward the community goal (waiting to be sent while offline).
    expect(ev.yourPart(run.run)).toBe(300);
  });
});
