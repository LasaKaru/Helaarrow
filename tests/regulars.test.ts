import { describe, expect, it } from 'vitest';
import { NEW_PROGRESS, REGULAR_DEFS, ROLES, cityRegulars, fill, nextBeat, parseProgress, regularSpot, type Progress, FRIEND, canGift } from '../shared/regulars';

describe('named regulars (G9)', () => {
  it('gives every city three different people with different jobs, the same each time', () => {
    const a = cityRegulars('galle', 'colonial', 42), b = cityRegulars('galle', 'colonial', 42);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    expect(new Set(a.map((r) => r.def.role)).size).toBe(3);
    expect(new Set(a.map((r) => r.name)).size).toBe(3);
    expect(a.every((r) => r.id.startsWith('galle:'))).toBe(true);
  });

  it('keeps a routine: home at night, out by day, at work without a day cycle', () => {
    const baker = REGULAR_DEFS.baker;
    expect(regularSpot(baker, null)).toBe('stall');
    expect(regularSpot(baker, 0.5)).toBe('home');
    expect(regularSpot(baker, 0.25)).toBe('plaza');
  });

  it('tells one chapter a day, waits on what it asked for, and ends', () => {
    const def = REGULAR_DEFS.veteran;
    let p: Progress = { ...NEW_PROGRESS };
    expect(nextBeat(def, p, 0)).toEqual({ kind: 'chapter', index: 0 });
    p = { ...NEW_PROGRESS, heard: 1, day: 0, kills: 0, rescues: 0 };
    const need = nextBeat(def, p, 0);
    expect(need.kind).toBe('need');
    p.kills = 8;
    // The deed is done, but it is still the same day.
    expect(nextBeat(def, p, 0)).toEqual({ kind: 'tomorrow' });
    expect(nextBeat(def, p, 1)).toEqual({ kind: 'chapter', index: 1 });
    p = { ...NEW_PROGRESS, heard: def.chapters.length, day: 3, kills: 0, rescues: 0 };
    expect(nextBeat(def, p, 9)).toEqual({ kind: 'done' });
  });

  it('every story has a beginning, a middle and an end, and fills in names', () => {
    for (const r of ROLES) {
      const d = REGULAR_DEFS[r];
      expect(d.chapters.length).toBe(3);
      expect(d.gift.shards).toBeGreaterThan(0);
      expect(d.chapters[d.chapters.length - 1].need).toBeUndefined();
    }
    expect(fill('{name} of {city}', 'Kumari', 'Galle Fort')).toBe('Kumari of Galle Fort');
  });

  it('cleans saved progress', () => {
    expect(parseProgress({ 'galle:baker': { heard: 2, day: 4, kills: 3, rescues: 'x' }, bad: 7 })).toEqual({ 'galle:baker': { heard: 2, day: 4, kills: 3, rescues: 0, gifts: 0, giftDay: -1 } });
    // Friendship (X7): gifts are kept, but never more than the most a regular takes.
    expect(parseProgress({ a: { gifts: 99, giftDay: 3 } }).a.gifts).toBe(FRIEND.max);
  });

  it('takes one cup of tea a day, up to five (X7)', () => {
    const p: Progress = { ...NEW_PROGRESS };
    expect(canGift(p, 0, false)).toBe(false);
    expect(canGift(p, 0, true)).toBe(true);
    expect(canGift({ ...p, gifts: 1, giftDay: 0 }, 0, true)).toBe(false);
    expect(canGift({ ...p, gifts: 1, giftDay: 0 }, 1, true)).toBe(true);
    expect(canGift({ ...p, gifts: FRIEND.max, giftDay: 0 }, 5, true)).toBe(false);
    expect(parseProgress(null)).toEqual({});
  });
});
