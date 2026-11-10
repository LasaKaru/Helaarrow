import { describe, expect, it } from 'vitest';
import {
  CHAMPION, CONTEST, FINAL, NEW_CIRCUIT, STOPS, TOURNAMENT_TEXT, bestPossible, buttsPoints, canEnter, fieldSpot, finalOpen, parseCircuit,
  popinjayPoints, railPos, standings, stopIn,
} from '../shared/tournament';
import { CITIES, terrainHeight, ZoneId } from '../shared/terrain';
import { ITEMS } from '../shared/items';
import { contentStrings } from '../shared/contentstrings';

describe('the tournament circuit (Phase 10, X10)', () => {
  it('runs from Kyōhana to Cologne, one stop a land, with the final last and the prizes growing', () => {
    expect(STOPS[0].city).toBe('Kyōhana');
    expect(STOPS[STOPS.length - 1].id).toBe(FINAL);
    expect(STOPS[STOPS.length - 1].city).toBe('Cologne');
    expect(new Set(STOPS.map((s) => s.zone)).size).toBe(STOPS.length);
    for (const s of STOPS) expect(CITIES[s.zone].name).toBe(s.city);
    for (let i = 1; i < STOPS.length; i++) expect(STOPS[i].prize).toBeGreaterThan(STOPS[i - 1].prize);
    expect(new Set(STOPS.map((s) => s.kind))).toEqual(new Set(['butts', 'running', 'popinjay']));
    expect(stopIn(ZoneId.Yamato)?.id).toBe('kyohana');
    expect(stopIn(ZoneId.Meadows)).toBeNull();
    expect(ITEMS[CHAMPION.item]).toBeTruthy();
  });

  it('sets every rival a par that can be beaten, and harder ones further along', () => {
    for (const s of STOPS) {
      expect(s.par).toBeGreaterThan(0);
      expect(s.par).toBeLessThan(bestPossible(s.kind) * 0.7);
    }
    const byKind = (k: string) => STOPS.filter((s) => s.kind === k && s.id !== FINAL).map((s) => s.par);
    for (const k of ['butts', 'running', 'popinjay']) {
      const p = byKind(k);
      for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThan(p[i - 1]);
    }
  });

  it('opens the final only once every other stop is won', () => {
    const cologne = STOPS.find((s) => s.id === FINAL)!;
    const others = STOPS.filter((s) => s.id !== FINAL).map((s) => s.id);
    expect(finalOpen(others.slice(1))).toBe(false);
    expect(canEnter(cologne, others.slice(1))).toBe(false);
    expect(canEnter(STOPS[3], [])).toBe(true);
    expect(finalOpen(others)).toBe(true);
  });

  it('scores the far boards double and triple, the running target back and forth, and the popinjay body big', () => {
    expect(buttsPoints(0, 10)).toBe(10);
    expect(buttsPoints(1, 10)).toBe(20);
    expect(buttsPoints(2, 7)).toBe(21);
    for (let t = 0; t < 30; t += 0.37) expect(Math.abs(railPos(t, 4))).toBeLessThanOrEqual(1);
    expect(railPos(0, 4)).toBeCloseTo(-1);
    // A full there-and-back takes twice the rail's length at the board's pace.
    const period = (CONTEST.running.rail * 2) / 4;
    expect(railPos(period / 4, 4)).toBeCloseTo(0);
    expect(railPos(period / 2, 4)).toBeCloseTo(1);
    expect(railPos(period, 4)).toBeCloseTo(-1);
    expect(popinjayPoints(0, 30)).toBe(CONTEST.popinjay.piece);
    expect(popinjayPoints(CONTEST.popinjay.pieces - 1, 12.6)).toBe(CONTEST.popinjay.body + 12);
  });

  it('finds open, near-level ground for every field, outside the city walls', () => {
    for (const s of STOPS) {
      const f = fieldSpot(s.zone);
      expect(f, s.id).not.toBeNull();
      const city = CITIES[s.zone];
      let lo = Infinity, hi = -Infinity;
      for (let d = 0; d <= CONTEST.field.clear; d += 10) {
        const x = f!.x + Math.sin(f!.yaw) * d, z = f!.z + Math.cos(f!.yaw) * d;
        expect(Math.hypot(x - city.x, z - city.z)).toBeGreaterThan(city.r);
        lo = Math.min(lo, terrainHeight(x, z));
        hi = Math.max(hi, terrainHeight(x, z));
      }
      expect(hi - lo, s.id).toBeLessThan(5);
    }
  });

  it('keeps standings and cleans a malformed save', () => {
    expect(parseCircuit(null)).toEqual(NEW_CIRCUIT);
    const p = parseCircuit({ won: ['kyohana', 'kyohana', 'atlantis', 3], best: { kyohana: 61.7, paris: -4, x: 9 }, champion: true });
    expect(p).toEqual({ won: ['kyohana'], best: { kyohana: 61 }, champion: false });
    const table = standings(p);
    expect(table).toHaveLength(STOPS.length);
    expect(table[0]).toMatchObject({ best: 61, won: true });
    expect(table[1]).toMatchObject({ best: 0, won: false });
  });

  it('has its text translated', () => {
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of TOURNAMENT_TEXT) expect(all.has(s), s).toBe(true);
  });
});
