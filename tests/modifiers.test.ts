import { describe, expect, it } from 'vitest';
import { BOONS, CURSES, applyRunMods, curseEffects, omenAfterWave, rollBoons, rollCurse, scoreMultiplier } from '../shared/modifiers';
import { BASE_EFFECTS } from '../shared/skills';

describe('endless modifiers', () => {
  it('omens fall every third wave', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(omenAfterWave)).toEqual([false, false, false, true, false, false, true]);
  });

  it('never repeats a curse and runs out cleanly', () => {
    const active: string[] = [];
    for (let i = 0; i < CURSES.length; i++) {
      const c = rollCurse(active, i * 97 + 3)!;
      expect(active).not.toContain(c.id);
      active.push(c.id);
    }
    expect(rollCurse(active, 1)).toBeNull();
    expect(scoreMultiplier(active)).toBeCloseTo(1 + 0.25 * CURSES.length);
  });

  it('offers three distinct boons and Twin Volley only once', () => {
    for (let s = 0; s < 50; s++) {
      const b = rollBoons(['volley'], s);
      expect(new Set(b.map((x) => x.id)).size).toBe(3);
      expect(b.some((x) => x.id === 'volley')).toBe(false);
    }
    expect(BOONS.length).toBeGreaterThanOrEqual(6);
  });

  it('applies curse and boon effects', () => {
    expect(curseEffects(['iron', 'horde', 'masks'])).toMatchObject({ hp: 1.35, count: 1.4, allMasked: true, speed: 1 });
    const e = { ...BASE_EFFECTS };
    applyRunMods(e, ['nib', 'nib', 'leech'], ['dry']);
    expect(e.damage).toBeCloseTo(1.3225);
    expect(e.killHeal).toBe(4);
    expect(e.inkRegen).toBeCloseTo(0.7);
  });
});
