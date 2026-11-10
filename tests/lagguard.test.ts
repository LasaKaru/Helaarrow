import { describe, expect, it } from 'vitest';
import { LAG_HOLD, LagWatch, nextLighter, stepsToFix, type GraphicsKnobs } from '../shared/lagguard';

describe('lag guard (H3)', () => {
  it('walks the ladder down to nothing', () => {
    let k: GraphicsKnobs = { quality: 'ultra', renderScale: 1, shadows: true, crowdDensity: 1.5, weather: true };
    const labels: string[] = [];
    for (let i = 0; i < 20; i++) {
      const step = nextLighter(k);
      if (!step) break;
      labels.push(step.label);
      k = { ...k, ...step.patch };
    }
    expect(labels[0]).toBe('Graphics lowered to High');
    expect(labels).toContain('Graphics lowered to Low');
    expect(labels).toContain('Shadows turned off');
    // Very low (W5) comes after crowds, shadows and weather, before resolution.
    expect(labels).toContain('Graphics lowered to Very low');
    expect(labels.indexOf('Graphics lowered to Very low')).toBeGreaterThan(labels.indexOf('Weather effects turned off'));
    expect(k).toEqual({ quality: 'verylow', renderScale: 0.75, shadows: false, crowdDensity: 0.4, weather: false });
    // Resolution is the last thing to go (K1).
    expect(labels.at(-1)).toBe('Render scale lowered');
    expect(labels.indexOf('Render scale lowered')).toBeGreaterThan(labels.indexOf('Weather effects turned off'));
    expect(nextLighter(k)).toBeNull();
  });

  it('steps down only after sustained lag at the lowest resolution', () => {
    const w = new LagWatch();
    const budget = 1 / 60;
    let fired = 0;
    // Slow, but dynamic resolution still has room: no step.
    for (let t = 0; t < 30; t += 0.05) if (w.tick(0.05, 0.05, budget, false)) fired++;
    expect(fired).toBe(0);
    // Slow at the floor: one step after LAG_HOLD seconds, then a settling pause.
    let firstAt = -1;
    for (let t = 0; t < LAG_HOLD + 5; t += 0.05) if (w.tick(0.05, 0.05, budget, true) && firstAt < 0) firstAt = t;
    expect(firstAt).toBeGreaterThan(LAG_HOLD - 1);
    expect(firstAt).toBeLessThan(LAG_HOLD + 1);
    // Smooth again: never fires.
    w.reset();
    fired = 0;
    for (let t = 0; t < 60; t += 1 / 60) if (w.tick(1 / 60, 1 / 62, budget, true)) fired++;
    expect(fired).toBe(0);
    w.tick(0.3, 0.02, budget, true);
    expect(w.hitches).toBe(1);
  });

  it('sizes "Fix lag now" from the measured frame time', () => {
    expect(stepsToFix(1 / 60, 1 / 60)).toBe(0);
    expect(stepsToFix(1 / 45, 1 / 60)).toBe(2);
    expect(stepsToFix(1 / 20, 1 / 60)).toBe(5);
    expect(stepsToFix(1, 1 / 60)).toBe(6);
  });

  it('gives up the Realistic look first (R5)', () => {
    const k = { quality: 'high' as const, renderScale: 1, shadows: true, crowdDensity: 1, weather: true, worldLook: 'realistic' as const };
    expect(nextLighter(k)).toEqual({ label: 'Look set to Painted', patch: { worldLook: 'painted' } });
    expect(nextLighter({ ...k, worldLook: 'painted' })?.patch).toEqual({ quality: 'medium' });
    expect(nextLighter({ ...k, worldLook: 'ink' })?.patch).toEqual({ quality: 'medium' });
  });
});

