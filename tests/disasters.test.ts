import { describe, expect, it } from 'vitest';
import { DISASTER, DISASTERS, LAND_DISASTERS, douse, downhill, inAvalanche, pickDisaster, spreadFire } from '../shared/disasters';
import { ZoneId } from '../shared/terrain';

describe('natural disasters (G21)', () => {
  it('gives every land but the Margin something to fear, and avalanches only to the Himalaya', () => {
    for (const z of Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[]) {
      if (z === ZoneId.Margin) expect(pickDisaster(z, 0.5)).toBeNull();
      else expect(pickDisaster(z, 0.5)).not.toBeNull();
    }
    for (const [z, list] of Object.entries(LAND_DISASTERS)) if (list!.includes('avalanche')) expect(Number(z)).toBe(ZoneId.Himalaya);
    expect(Object.keys(DISASTERS)).toEqual(['wildfire', 'quake', 'sandstorm', 'avalanche']);
  });

  it('spreads fire step by step, up to a cap, never onto wet ground', () => {
    let r = 1;
    const rand = (): number => ((r = (r * 16807) % 2147483647) / 2147483647);
    let fires: [number, number][] = [[0, 0]];
    for (let i = 0; i < 40; i++) fires = spreadFire(fires, rand, (x) => x > 10);
    expect(fires.length).toBeGreaterThan(3);
    expect(fires.length).toBeLessThanOrEqual(DISASTER.maxFires);
    for (const [x] of fires) expect(x).toBeLessThanOrEqual(10);
  });

  it('smothers the fires near a Dream bloom', () => {
    const fires: [number, number][] = [[0, 0], [3, 0], [20, 0]];
    expect(douse(fires, 1, 0)).toEqual([[20, 0]]);
  });

  it('finds the way downhill', () => {
    const slope = (x: number): number => -x; // falls away to +x
    const d = downhill(0, 0, slope)!;
    expect(d[0]).toBeCloseTo(1);
    expect(downhill(0, 0, () => 5)).toBeNull();
  });

  it('knows who the avalanche front catches', () => {
    expect(inAvalanche(0, 2, 0, 0, [0, 1])).toBe(true);
    expect(inAvalanche(0, 20, 0, 0, [0, 1])).toBe(false);
    expect(inAvalanche(DISASTER.snowWidth, 0, 0, 0, [0, 1])).toBe(false);
  });
});
