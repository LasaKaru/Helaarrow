import { describe, expect, it } from 'vitest';
import { HARBOUR, boatHp, waterHeading, waveSize } from '../shared/harbour';
import { ACHIEVEMENTS } from '../shared/achievements';

describe('harbour battles', () => {
  it('grows each wave', () => {
    expect(waveSize(0)).toBe(2);
    expect(waveSize(HARBOUR.waves - 1)).toBeGreaterThan(waveSize(0));
    expect(boatHp(2)).toBeGreaterThan(boatHp(0));
    // A boat takes a few cannon hits, never one.
    expect(boatHp(0)).toBeGreaterThan(HARBOUR.cannon.damage);
  });
  it('steers around the shore', () => {
    // Water only where x < 0: a goal straight east must swing away.
    const wet = (x: number) => x < 0;
    expect(waterHeading(-10, 0, -20, 0, 4, wet)).toBeCloseTo(-Math.PI / 2);
    const h = waterHeading(-1, 0, 30, 0, 4, wet)!;
    expect(-1 + Math.sin(h) * 4).toBeLessThan(0);
    expect(waterHeading(5, 0, 30, 0, 4, wet)).toBeNull();
  });
  it('has achievements', () => {
    expect(ACHIEVEMENTS.some((a) => a.stat === 'harbour')).toBe(true);
    expect(ACHIEVEMENTS.some((a) => a.stat === 'sink')).toBe(true);
  });
});
