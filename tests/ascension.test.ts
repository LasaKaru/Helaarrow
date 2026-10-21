import { describe, expect, it } from 'vitest';
import { ASCENSION_MAX, RULES, afterWarden, canAscend, choose, mods, parseAscension } from '../shared/ascension';
import { threatFor } from '../shared/territory';
import { campsFor } from '../shared/outposts';
import { ZoneId } from '../shared/terrain';

describe('ascension (G16)', () => {
  it('has one rule per level', () => {
    expect(RULES.map((r) => r.level)).toEqual(Array.from({ length: ASCENSION_MAX }, (_, i) => i + 1));
  });

  it('stacks rules and rewards level by level', () => {
    expect(mods(0)).toMatchObject({ enemyHp: 1, enemyDamage: 1, healMul: 1, reward: 1, marchAlways: false, downedLoss: 0 });
    expect(mods(3)).toMatchObject({ enemyHp: 1.2, enemyDamage: 1.15, healMul: 0.75, wardenHp: 1 });
    expect(mods(10)).toMatchObject({ marchAlways: true, downedLoss: 0.1, enemySpeed: 1.12 });
    expect(mods(10).reward).toBeCloseTo(2);
    expect(mods(99)).toEqual(mods(10));
    // Every level makes things at least as hard as the one before.
    for (let l = 1; l <= ASCENSION_MAX; l++) {
      const a = mods(l - 1), b = mods(l);
      expect(b.enemyHp).toBeGreaterThanOrEqual(a.enemyHp);
      expect(b.healMul).toBeLessThanOrEqual(a.healMul);
      expect(b.reward).toBeGreaterThan(a.reward);
    }
  });

  it('unlocks a level only by beating a Warden at the highest one', () => {
    expect(afterWarden({ level: 0, max: 0 })).toEqual({ level: 0, max: 1 });
    expect(afterWarden({ level: 0, max: 3 })).toEqual({ level: 0, max: 3 });
    expect(afterWarden({ level: 3, max: 3 })).toEqual({ level: 3, max: 4 });
    expect(afterWarden({ level: 10, max: 10 })).toEqual({ level: 10, max: 10 });
    expect(choose({ level: 0, max: 4 }, 9)).toEqual({ level: 4, max: 4 });
  });

  it('opens after the story or in New Game+', () => {
    expect(canAscend(false, 0)).toBe(false);
    expect(canAscend(true, 0)).toBe(true);
    expect(canAscend(false, 1)).toBe(true);
  });

  it('makes every march strike at No Quarter', () => {
    const ids = campsFor(ZoneId.Meadows).map((c) => c.id);
    for (let w = 0; w < 30; w++) expect(threatFor(ZoneId.Meadows, w, ids, true)).not.toBeNull();
  });

  it('cleans saved ascension', () => {
    expect(parseAscension({ 0: { level: 7, max: 3 }, 2: { level: 2, max: 50 }, x: {}, 1: 'no' })).toEqual({ 0: { level: 3, max: 3 }, 2: { level: 2, max: 10 } });
  });
});
