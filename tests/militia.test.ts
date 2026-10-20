import { describe, expect, it } from 'vitest';
import { MILITIA, holdSpots, militiaCount, militiaDamage } from '../shared/militia';

describe('militia (G8)', () => {
  it('sends more volunteers the better your standing, none to a stranger', () => {
    expect(militiaCount(0)).toBe(0);
    expect(militiaCount(14)).toBe(0);
    expect(militiaCount(15)).toBe(MILITIA.byTier.Friend);
    expect(militiaCount(40)).toBeGreaterThan(militiaCount(15));
    expect(militiaCount(70)).toBeGreaterThan(militiaCount(40));
    expect(militiaCount(100)).toBe(MILITIA.byTier.Legend);
  });

  it('rings the banner, alternating front and back ranks, facing out', () => {
    const spots = holdSpots(10, 20, 6, 0);
    expect(spots).toHaveLength(6);
    spots.forEach((s, i) => {
      const d = Math.hypot(s.x - 10, s.z - 20);
      expect(d).toBeCloseTo(i % 2 ? MILITIA.hold[1] : MILITIA.hold[0]);
      // Facing away from the banner.
      expect(Math.hypot(s.x + Math.sin(s.yaw) - 10, s.z + Math.cos(s.yaw) - 20)).toBeGreaterThan(d);
    });
  });

  it('hits harder as you level, spears harder than bows', () => {
    expect(militiaDamage('spear', 1)).toBe(MILITIA.spear.dmg);
    expect(militiaDamage('spear', 10)).toBeGreaterThan(militiaDamage('spear', 1));
    expect(militiaDamage('spear', 5)).toBeGreaterThan(militiaDamage('bow', 5));
  });
});
