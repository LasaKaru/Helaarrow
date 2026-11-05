import { describe, expect, it } from 'vitest';
import { DECAL_MIX, GROUND_DETAIL, WEATHERING, decalKind, decalMix } from '../shared/ground';

describe('close-up detail (P4)', () => {
  it('has a decal mix and weathering for every land', () => {
    expect(DECAL_MIX.length).toBe(15);
    expect(WEATHERING.length).toBe(15);
    for (let z = 0; z < 15; z++) {
      const m = decalMix(z);
      expect(m[0] + m[1] + m[2]).toBeCloseTo(1, 6);
    }
  });

  it('damp lands grow moss, dry lands crack, the Margin is spattered with ink', () => {
    expect(decalMix(8)[0]).toBeGreaterThan(decalMix(8)[1]); // Angkor
    expect(decalMix(7)[1]).toBeGreaterThan(0.8); // Silk Road
    expect(decalMix(10)[2]).toBeGreaterThan(0.6); // the Margin
    expect(WEATHERING[7].moss).toBe(0);
    expect(WEATHERING[9].snow).toBe(true);
  });

  it('picks decals in proportion to the mix', () => {
    const mix = decalMix(1);
    const n = [0, 0, 0];
    for (let i = 0; i < 1000; i++) n[decalKind(mix, (i + 0.5) / 1000)]++;
    expect(n[0] / 1000).toBeCloseTo(mix[0], 2);
    expect(n[1] / 1000).toBeCloseTo(mix[1], 2);
  });

  it('adds decals and close grass with quality, none on low', () => {
    expect(GROUND_DETAIL.low.decals).toBe(0);
    expect(GROUND_DETAIL.low.close).toBe(0);
    expect(GROUND_DETAIL.ultra.decals).toBeGreaterThan(GROUND_DETAIL.medium.decals);
    expect(GROUND_DETAIL.ultra.close).toBeGreaterThan(GROUND_DETAIL.high.close);
  });
});
