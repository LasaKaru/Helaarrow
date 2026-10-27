import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { LIGHT_FX, NO_FX, dofFocus, lightFx, shaftStrength } from '../shared/lighting';
import { DEFAULT_SETTINGS } from '../src/game/Settings';
import { SAFE_MODE } from '../shared/crashguard';

describe('Lighting and water (I9)', () => {
  it('grows with the graphics quality, and switches off', () => {
    const order = ['low', 'medium', 'high', 'ultra'] as const;
    for (let i = 1; i < order.length; i++) {
      const a = LIGHT_FX[order[i - 1]], b = LIGHT_FX[order[i]];
      expect(b.shafts).toBeGreaterThanOrEqual(a.shafts);
      expect(b.ao).toBeGreaterThanOrEqual(a.ao);
      expect(b.reflectSteps).toBeGreaterThanOrEqual(a.reflectSteps);
      expect(b.shaftSamples).toBeLessThanOrEqual(24);
      expect(b.aoSamples).toBeLessThanOrEqual(12);
      expect(b.reflectSteps).toBeLessThanOrEqual(24);
    }
    // Low keeps the cheap sky tint on water but no marching or extra samples.
    expect(LIGHT_FX.low).toMatchObject({ shafts: 0, ao: 0, reflectSteps: 0, dof: false });
    expect(lightFx('ultra', false)).toBe(NO_FX);
    expect(lightFx('high', true)).toBe(LIGHT_FX.high);
  });

  it('is on by default and off in Safe Mode', () => {
    expect(DEFAULT_SETTINGS.lightFx).toBe(true);
    expect(SAFE_MODE.lightFx).toBe(false);
  });

  it('throws sun shafts only toward a visible, low-to-mid sun in a clear sky', () => {
    const centre = { x: 0.5, y: 0.6 };
    expect(shaftStrength(centre, true, 0.3, 0)).toBeCloseTo(1);
    expect(shaftStrength(centre, false, 0.3, 0)).toBe(0);
    expect(shaftStrength(centre, true, 0, 0)).toBe(0);
    expect(shaftStrength(centre, true, 0.3, 1)).toBe(0);
    expect(shaftStrength(centre, true, 0.9, 0)).toBeLessThan(0.6);
    // Fades out as the sun leaves the screen.
    expect(shaftStrength({ x: 1.2, y: 0.5 }, true, 0.3, 0)).toBeCloseTo(0.6);
    expect(shaftStrength({ x: 1.6, y: 0.5 }, true, 0.3, 0)).toBe(0);
  });

  it('focuses cutscenes on what the shot looks at', () => {
    expect(dofFocus(20)).toEqual({ focus: 20, range: 9 });
    expect(dofFocus(0.2).focus).toBe(1);
    expect(dofFocus(3).range).toBe(4);
  });

  it('keeps every effect inside the one post pass', () => {
    const glsl = fs.readFileSync('src/render/InkPost.ts', 'utf8');
    for (const u of ['uShafts', 'uAO', 'uReflect', 'uDof', 'uWaterRect', 'uSunUv']) expect(glsl).toMatch(new RegExp(`uniform \\w+ [^;]*\\b${u}\\b`));
    // Loops have constant upper bounds (GLSL ES) and stop at the quality's sample count.
    expect(glsl).toMatch(/for \(int i = 0; i < 24; i\+\+\) \{\s+if \(float\(i\) >= uShaftSamples\) break;/);
  });
});
