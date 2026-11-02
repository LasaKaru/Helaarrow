import { describe, expect, it } from 'vitest';
import { TALES, castVisible, parseTales, taleById } from '../shared/tales';
import { CITIES } from '../shared/terrain';

// D5: hand-written tales in the secret cities.

describe('tales (D5)', () => {
  it('six tales, each in a different city, each ending in a two-way choice', () => {
    expect(TALES.length).toBe(6);
    expect(new Set(TALES.map((t) => t.zone)).size).toBe(6);
    for (const t of TALES) {
      const last = t.steps[t.steps.length - 1];
      expect(last.goal.kind, t.id).toBe('choice');
      if (last.goal.kind === 'choice') {
        expect(last.goal.options.length).toBe(2);
        for (const o of last.goal.options) expect(o.reward.shards).toBeGreaterThan(0);
      }
      // A choice only at the end.
      expect(t.steps.slice(0, -1).every((s) => s.goal.kind !== 'choice')).toBe(true);
    }
  });

  it('each tale does more than fetch: it talks, travels, fights and has a twist', () => {
    for (const t of TALES) {
      const kinds = new Set(t.steps.map((s) => s.goal.kind));
      expect(kinds.has('talk'), t.id).toBe(true);
      expect(kinds.has('ambush'), t.id).toBe(true);
      expect(kinds.has('reach') || kinds.has('find'), t.id).toBe(true);
      expect(t.steps.length).toBeGreaterThanOrEqual(4);
      expect(t.steps.reduce((n, s) => n + s.lines.length, 0)).toBeGreaterThanOrEqual(8);
    }
  });

  it('speakers and talk targets are in the cast, and stand within reach of their city', () => {
    for (const t of TALES) {
      const c = CITIES[t.zone];
      for (const s of t.steps) {
        expect(s.speaker < t.cast.length, `${t.id} speaker`).toBe(true);
        if (s.goal.kind === 'talk') expect(t.cast[s.goal.who], `${t.id} talk`).toBeDefined();
      }
      for (const m of t.cast) expect(Math.hypot(m.at[0] - c.x, m.at[1] - c.z), `${t.id} ${m.name}`).toBeLessThan(c.r + 40);
    }
  });

  it('a character who arrives later is there when someone needs to talk to them', () => {
    for (const t of TALES) {
      t.steps.forEach((s, i) => {
        if (s.goal.kind === 'talk') expect(castVisible(t.cast[s.goal.who], i, false), `${t.id} step ${i}`).toBe(true);
        if (s.speaker >= 0 && t.cast[s.speaker].from !== undefined) expect(t.cast[s.speaker].from!, `${t.id} step ${i}`).toBeLessThanOrEqual(i);
      });
    }
  });

  it('keeps saved progress sane', () => {
    expect(parseTales({ 'two-wells': { step: 99, count: 3, ending: 'share' }, nope: { step: 1 } })).toEqual({ 'two-wells': { step: taleById('two-wells')!.steps.length, count: 3, ending: 'share' } });
    expect(parseTales({ 'two-wells': { step: 1, ending: 'bogus' } })).toEqual({ 'two-wells': { step: 1, count: 0 } });
    expect(parseTales(null)).toEqual({});
  });
});
