import { describe, expect, it } from 'vitest';
import { SCROLLS, scrollStars } from '../shared/scrolls';

describe('challenge scrolls', () => {
  it('rates runs by time and wounds', () => {
    const lv = SCROLLS[0];
    expect(scrollStars(lv, lv.par[1] - 1, 0)).toBe(3);
    expect(scrollStars(lv, lv.par[1] - 1, lv.clean + 1)).toBe(2);
    expect(scrollStars(lv, lv.par[0] - 1, 0)).toBe(2);
    expect(scrollStars(lv, lv.par[0] + 30, 0)).toBe(1);
  });
  it('has sensible pars and unique ids', () => {
    expect(new Set(SCROLLS.map((s) => s.id)).size).toBe(SCROLLS.length);
    for (const s of SCROLLS) {
      expect(s.par[1]).toBeLessThan(s.par[0]);
      expect(s.waves.length).toBeGreaterThanOrEqual(3);
    }
  });
});
