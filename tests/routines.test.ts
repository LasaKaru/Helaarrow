import { describe, expect, it } from 'vitest';
import { DAY_PERIOD, activityAt, dayPhase } from '../shared/routines';

describe('villager routines (F39)', () => {
  it('follows the day: work, gather at dusk, home at night, rise at dawn', () => {
    expect(activityAt(null)).toBe('work');
    expect(activityAt(0)).toBe('work');
    expect(activityAt(0.25)).toBe('gather');
    expect(activityAt(0.5)).toBe('home');
    expect(activityAt(0.75)).toBe('rise');
    expect(activityAt(0.9)).toBe('work');
    expect(activityAt(1.5)).toBe('home');
  });

  it('keeps step with the game clock', () => {
    expect(dayPhase(0)).toBe(0);
    expect(dayPhase(DAY_PERIOD / 2)).toBeCloseTo(0.5);
    // Night in the renderer: -cos(2πp) * 0.5 + 0.5 above 0.35 means the sky is dark at "home" time.
    const dark = (p: number): number => -Math.cos(2 * Math.PI * p) * 0.5 + 0.5;
    expect(dark(0.5)).toBeGreaterThan(0.9);
    expect(dark(0)).toBeLessThan(0.1);
  });
});
