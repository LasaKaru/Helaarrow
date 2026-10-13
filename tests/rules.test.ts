import { describe, expect, it } from 'vitest';
import { ARROW_GRAVITY, arrowDamage, arrowSpeed, solveLaunchAngle, wavePlan, ENEMIES, EnemyKind, HEADSHOT_MUL, PERFECT_MUL, CRIT_MUL, MAX_HIT } from '../shared/rules';
import { INKS } from '../shared/inks';

describe('ballistics', () => {
  it('launch angle lands the arrow on the target', () => {
    const cases: [number, number, number][] = [[30, 0, 60], [80, -5, 70], [120, 10, 92], [10, 2, 40]];
    for (const [dx, dy, v] of cases) {
      const a = solveLaunchAngle(dx, dy, v);
      expect(a).not.toBeNull();
      const vx = Math.cos(a!) * v, vy = Math.sin(a!) * v;
      const t = dx / vx;
      const y = vy * t - 0.5 * ARROW_GRAVITY * t * t;
      expect(y).toBeCloseTo(dy, 3);
    }
  });

  it('returns null when the target is out of range', () => {
    expect(solveLaunchAngle(5000, 0, 40)).toBeNull();
  });

  it('arrow speed grows with draw and is clamped', () => {
    expect(arrowSpeed(0)).toBeLessThan(arrowSpeed(0.5));
    expect(arrowSpeed(0.5)).toBeLessThan(arrowSpeed(1));
    expect(arrowSpeed(5)).toBe(arrowSpeed(1));
  });
});

describe('damage', () => {
  it('headshots and perfect shots multiply damage', () => {
    const body = arrowDamage({ ink: 0, draw: 1, perfect: false, head: false });
    const head = arrowDamage({ ink: 0, draw: 1, perfect: false, head: true });
    const perfectHead = arrowDamage({ ink: 0, draw: 1, perfect: true, head: true });
    expect(head).toBe(Math.round(body * HEADSHOT_MUL));
    expect(perfectHead).toBe(Math.round(INKS[0].baseDamage * HEADSHOT_MUL * PERFECT_MUL));
    const crit = arrowDamage({ ink: 0, draw: 1, perfect: false, head: false, crit: true });
    expect(crit).toBe(Math.round(body * CRIT_MUL));
  });

  it('kills feel decisive: two body shots or one headshot banish a grunt', () => {
    const grunt = ENEMIES[EnemyKind.Grunt].hp;
    expect(arrowDamage({ ink: 0, draw: 1, perfect: false, head: false }) * 2).toBeGreaterThanOrEqual(grunt * 0.99);
    expect(arrowDamage({ ink: 0, draw: 1, perfect: false, head: true })).toBeGreaterThanOrEqual(grunt);
    expect(arrowDamage({ ink: 0, draw: 1, perfect: true, head: false })).toBeGreaterThanOrEqual(grunt);
    // Quick taps still hit for at least half of a full draw.
    expect(arrowDamage({ ink: 0, draw: 0, perfect: false, head: false })).toBeGreaterThanOrEqual(arrowDamage({ ink: 0, draw: 1, perfect: false, head: false }) / 2);
    // The hardest possible hit stays under the network cap.
    expect(arrowDamage({ ink: 0, draw: 1, perfect: true, head: true, crit: true }) * 2).toBeLessThan(MAX_HIT);
  });

  it('a perfect full-draw headshot banishes a grunt in one arrow', () => {
    expect(arrowDamage({ ink: 0, draw: 1, perfect: true, head: true })).toBeGreaterThanOrEqual(ENEMIES[EnemyKind.Grunt].hp);
  });

  it('weak draws still deal some damage', () => {
    expect(arrowDamage({ ink: 0, draw: 0, perfect: false, head: false })).toBeGreaterThan(0);
  });
});

describe('waves', () => {
  it('scale with wave number and party size', () => {
    const solo0 = wavePlan(0, 1);
    const solo2 = wavePlan(2, 1);
    const party2 = wavePlan(2, 4);
    expect(solo2.grunts).toBeGreaterThan(solo0.grunts);
    expect(party2.grunts).toBeGreaterThan(solo2.grunts);
    expect(solo0.brutes).toBe(0);
    expect(solo2.brutes).toBeGreaterThanOrEqual(1);
  });
});
