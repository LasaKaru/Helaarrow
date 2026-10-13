import { describe, expect, it } from 'vitest';
import { NOTORIETY, clampNotoriety, notorietyVis, parseNotoriety, wantedLevel } from '../shared/notoriety';

describe('notoriety', () => {
  it('climbs through three levels', () => {
    expect(wantedLevel(0)).toBe(0);
    expect(wantedLevel(40)).toBe(1);
    expect(wantedLevel(80)).toBe(2);
    expect(clampNotoriety(150)).toBe(100);
    expect(clampNotoriety(-5)).toBe(0);
  });

  it('notorious archers are spotted faster; disguises hide them', () => {
    expect(notorietyVis(0, false)).toBe(1);
    expect(notorietyVis(2, false)).toBeGreaterThan(notorietyVis(1, false));
    expect(notorietyVis(2, true)).toBeLessThan(1);
  });

  it('the herald clears more than a poster and costs shards', () => {
    expect(NOTORIETY.herald).toBeGreaterThan(NOTORIETY.poster);
    expect(NOTORIETY.heraldCost).toBeGreaterThan(0);
  });

  it('parses saved values safely', () => {
    expect(parseNotoriety({ ravensmoor: 40, galle: 999, 'bad key!': 5, kings: 'x' })).toEqual({ ravensmoor: 40, galle: 100 });
    expect(parseNotoriety(null)).toEqual({});
  });
});
