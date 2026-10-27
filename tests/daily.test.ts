import { describe, expect, it } from 'vitest';
import { DAILY_LADDER, claimDaily, localDay, parseDaily, sealIndex } from '../shared/daily';
import { ITEMS } from '../shared/items';

describe('daily streak and seals (H10)', () => {
  it('climbs the ladder on consecutive days, once a day, and restarts after a gap', () => {
    let r = claimDaily(null, 100);
    expect(r.day).toBe(1);
    expect(r.reward).toEqual(DAILY_LADDER[0]);
    expect(claimDaily(r.state, 100).reward).toBeNull();
    for (let d = 101; d <= 107; d++) r = claimDaily(r.state, d);
    expect(r.day).toBe(8);
    expect(r.reward).toEqual(DAILY_LADDER[0]);
    r = claimDaily(r.state, 110);
    expect(r.day).toBe(1);
    for (const step of DAILY_LADDER) if (step.item) expect(ITEMS[step.item]).toBeTruthy();
  });

  it('counts local days and reads stored state defensively', () => {
    expect(localDay(0, 0)).toBe(0);
    expect(localDay(86_400_000 - 1, 0)).toBe(0);
    expect(localDay(86_400_000, 0)).toBe(1);
    expect(parseDaily({ last: 5, streak: 3 })).toEqual({ last: 5, streak: 3 });
    expect(parseDaily({ last: 'x', streak: 3 })).toBeNull();
    expect(parseDaily(null)).toBeNull();
  });

  it('hides each seal at a stable spot', () => {
    expect(sealIndex('ch1', 50)).toBe(sealIndex('ch1', 50));
    expect(sealIndex('ch1', 50)).toBeLessThan(50);
    expect(sealIndex('ch1', 0)).toBe(-1);
    expect(new Set(['prologue', 'ch1', 'ch2', 'ch3', 'red-tide'].map((c) => sealIndex(c, 200))).size).toBeGreaterThan(3);
  });
});
