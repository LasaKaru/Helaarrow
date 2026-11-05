import { describe, expect, it } from 'vitest';
import { GRADES, NEUTRAL, applyGrade, gradeFor, mixGrade, valleyStrength, valleyTop } from '../shared/grade';
import { ZoneId } from '../shared/terrain';

describe('per-land grade and valley fog (P3)', () => {
  it('every land has a grade', () => {
    for (let z = 0; z <= ZoneId.Yala; z++) expect(GRADES[z as ZoneId], `zone ${z}`).toBeDefined();
    expect(gradeFor(999)).toBe(NEUTRAL);
  });

  it('the neutral grade leaves colour alone', () => {
    const c = applyGrade([0.3, 0.5, 0.7], NEUTRAL);
    expect(c[0]).toBeCloseTo(0.3, 5);
    expect(c[2]).toBeCloseTo(0.7, 5);
  });

  it('the Himalaya grades cold, the Silk Road hot', () => {
    const grey: [number, number, number] = [0.6, 0.6, 0.6];
    const cold = applyGrade(grey, GRADES[ZoneId.Himalaya]);
    const hot = applyGrade(grey, GRADES[ZoneId.SilkRoad]);
    expect(cold[2]).toBeGreaterThan(cold[0]);
    expect(hot[0]).toBeGreaterThan(hot[2]);
  });

  it('blends between lands', () => {
    const m = mixGrade(NEUTRAL, GRADES[ZoneId.Kandy], 0.5);
    expect(m.valley).toBeCloseTo(GRADES[ZoneId.Kandy].valley / 2, 5);
  });

  it('valley fog finds the low ground and stays out of flat land', () => {
    const valley = [0, 1, 2, 3, 20, 25, 30, 35, 40, 45, 50, 55];
    const top = valleyTop(valley);
    expect(top).toBeGreaterThan(2);
    expect(top).toBeLessThan(20);
    const flat = valleyTop(Array.from({ length: 12 }, () => 5));
    expect(flat - 5).toBeLessThanOrEqual(1.5 + 1e-9);
  });

  it('is thickest at dawn, thin at noon, gone in a dust storm or a cave', () => {
    expect(valleyStrength(0.8, 0.1, 0, false)).toBeGreaterThan(valleyStrength(0.8, 0.9, 0, false));
    expect(valleyStrength(0.8, 0.1, 1, false)).toBe(0);
    expect(valleyStrength(0.8, 0.1, 0, true)).toBe(0);
  });
});
