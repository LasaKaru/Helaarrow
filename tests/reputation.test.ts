import { describe, expect, it } from 'vitest';
import { REP_GAIN, REP_TIERS, parseRep, repFraction, repTier } from '../shared/reputation';

describe('regional reputation (F40)', () => {
  it('climbs through five tiers with kinder prices', () => {
    expect(REP_TIERS.map((t) => t.name)).toEqual(['Stranger', 'Friend', 'Ally', 'Hero', 'Legend']);
    for (let i = 1; i < REP_TIERS.length; i++) {
      expect(REP_TIERS[i].buy).toBeLessThan(REP_TIERS[i - 1].buy);
      expect(REP_TIERS[i].sell).toBeGreaterThan(REP_TIERS[i - 1].sell);
    }
    expect(repTier(0).name).toBe('Stranger');
    expect(repTier(REP_GAIN.warden * 2).name).toBe('Ally');
    expect(repTier(100).name).toBe('Legend');
    expect(repFraction(100)).toBe(1);
  });

  it('stores a clean value for every land (the later lands too, X7)', () => {
    expect(parseRep([5, 999, -3, 'x'])).toEqual([5, 100, 0, 0, ...new Array(21).fill(0)]);
    const all = parseRep(Array.from({ length: 25 }, (_, i) => i));
    expect(all[24]).toBe(24);
    expect(parseRep(null)).toHaveLength(25);
  });
});
