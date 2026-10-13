import { describe, expect, it } from 'vitest';
import { COFFER, PROJECTS, cofferIncome, parseRestore } from '../shared/restoration';

describe('city restoration', () => {
  it('has six projects with costs and perks', () => {
    expect(PROJECTS).toHaveLength(6);
    for (const p of PROJECTS) {
      expect(p.cost).toBeGreaterThan(0);
      expect(p.perk.length).toBeGreaterThan(5);
    }
  });

  it('fills the coffer over time, faster with the tavern, up to a cap', () => {
    expect(cofferIncome([], 60, 0)).toBe(0);
    expect(cofferIncome(['smithy'], 10, 0)).toBeCloseTo(15);
    expect(cofferIncome(['smithy', 'tavern'], 10, 0)).toBeCloseTo(60);
    expect(cofferIncome(['smithy'], 10_000, 0)).toBe(COFFER.cap);
    expect(cofferIncome(['smithy'], -5, 7)).toBe(7);
  });

  it('parses saves safely', () => {
    const r = parseRestore({ galle: { done: ['smithy', 'nope', 'smithy'], coffer: 9999, at: 5 }, 'Bad!': {} });
    expect(r.galle.done).toEqual(['smithy']);
    expect(r.galle.coffer).toBe(COFFER.cap);
    expect(Object.keys(r)).toEqual(['galle']);
  });
});
