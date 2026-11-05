import { describe, expect, it } from 'vitest';
import { RICOCHET, TRICKS, focusMul, reflect, ricochets, tierCrossed, trickById, trickTier } from '../shared/trickshots';

// D3: trick shots and the skill ceiling.

describe('trick shots (D3)', () => {
  it('every trick has rising tiers, rising rewards and a gold title', () => {
    expect(TRICKS.length).toBe(7);
    for (const t of TRICKS) {
      expect(t.tiers[0]).toBeLessThan(t.tiers[1]);
      expect(t.tiers[1]).toBeLessThan(t.tiers[2]);
      expect(t.reward[0]).toBeLessThan(t.reward[2]);
      expect(t.title.length).toBeGreaterThan(3);
      expect(t.bonus).toBeGreaterThanOrEqual(1);
    }
  });

  it('counts tiers and spots the one just reached', () => {
    const r = trickById('ricochet');
    expect(trickTier(r, 0)).toBe(0);
    expect(trickTier(r, 5)).toBe(1);
    expect(trickTier(r, 100)).toBe(3);
    expect(tierCrossed(r, 4, 5)).toBe(1);
    expect(tierCrossed(r, 5, 6)).toBeNull();
    expect(tierCrossed(r, 24, 100)).toBe(3);
  });

  it('Focus grows 5% a headshot, to 30%', () => {
    expect(focusMul(0)).toBe(1);
    expect(focusMul(2)).toBeCloseTo(1.1);
    expect(focusMul(50)).toBeCloseTo(1.3);
  });

  it('a shallow, strong shot glances once; a steep or weak one sticks', () => {
    expect(ricochets(0.3, 1, 0)).toBe(true);
    expect(ricochets(-0.3, 1, 0)).toBe(true);
    expect(ricochets(0.9, 1, 0)).toBe(false);
    expect(ricochets(0.3, 0.4, 0)).toBe(false);
    expect(ricochets(0.3, 1, RICOCHET.maxBounces)).toBe(false);
  });

  it('mirrors off the surface it hits', () => {
    expect(reflect({ x: 1, y: 0, z: -1 }, { x: 0, y: 0, z: 1 })).toEqual({ x: 1, y: 0, z: 1 });
    expect(reflect({ x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 })).toEqual({ x: 0, y: 1, z: 0 });
  });
});
