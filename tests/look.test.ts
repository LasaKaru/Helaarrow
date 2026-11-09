import { describe, expect, it } from 'vitest';
import { GROUND, LOOKS, LOOK_PARAMS, groundFor, isLook, rampLevels } from '../shared/look';
import { ZoneId } from '../shared/terrain';

describe('the Living World (R1)', () => {
  it('keeps the ink look exactly as it was', () => {
    expect(LOOK_PARAMS.ink).toMatchObject({ lines: 1, grain: 1, hatch: 1, saturation: 1, ramp: 'bands', detail: 0, spec: 0, ground: 0, tone: 0, aerial: 0, sky: 0, characters: 0 });
    // The scroll's three tones, unchanged.
    const bands = rampLevels('bands');
    expect([bands[0], bands[30], bands[63]]).toEqual([110, 196, 255]);
  });

  it('goes from ink to painted to realistic: fewer lines, more light and colour', () => {
    const [ink, painted, real] = LOOKS.map((l) => LOOK_PARAMS[l]);
    for (const k of ['lines', 'grain', 'hatch'] as const) expect(ink[k] > painted[k] && painted[k] >= real[k]).toBe(true);
    for (const k of ['detail', 'spec', 'ground', 'tone', 'aerial', 'sky', 'characters'] as const) expect(ink[k] < painted[k] && painted[k] < real[k]).toBe(true);
    expect(real.lines).toBe(0);
  });

  it('shades with a ramp that only ever gets lighter towards the sun', () => {
    for (const style of ['bands', 'soft', 'smooth'] as const) {
      const r = rampLevels(style);
      expect(r.length).toBe(64);
      for (let i = 1; i < 64; i++) expect(r[i]).toBeGreaterThanOrEqual(r[i - 1]);
      expect(r[63]).toBe(255);
    }
    // Smooth light keeps a lifted shadow (sky light), never black.
    expect(rampLevels('smooth')[0]).toBeGreaterThan(40);
  });

  it('gives every land a ground, with snow only where it belongs', () => {
    for (let z = 0; z <= 19; z++) {
      const g = groundFor(z as ZoneId);
      for (const c of [g.grass, g.soil, g.rock, g.sand, g.snow]) expect(c).toBeGreaterThanOrEqual(0);
    }
    expect(Object.keys(GROUND).length).toBe(21);
    expect(groundFor(ZoneId.Himalaya).snowline).toBeLessThan(groundFor(ZoneId.Lanka).snowline);
    expect(groundFor(ZoneId.Yala).snowline).toBeGreaterThan(5000);
  });

  it('accepts only the three looks from saved settings', () => {
    expect(isLook('realistic')).toBe(true);
    expect(isLook('photoreal')).toBe(false);
    expect(isLook(undefined)).toBe(false);
  });
});
