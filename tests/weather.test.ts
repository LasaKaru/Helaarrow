import { describe, expect, it } from 'vitest';
import { WEATHER_FADE, WEATHER_PERIOD, mixWeather, weatherAt, weatherSlot } from '../shared/weather';
import { seasonAt } from '../shared/seasons';

describe('weather schedule', () => {
  it('is deterministic per zone and slot', () => {
    for (let s = 0; s < 50; s++) expect(weatherSlot(1, s)).toBe(weatherSlot(1, s));
    const t = 1_760_000_000;
    expect(weatherAt(2, t)).toEqual(weatherAt(2, t));
  });

  it('follows each zone table (no sandstorms in the hills, no mist in the desert)', () => {
    const seen = [new Set<string>(), new Set<string>(), new Set<string>()];
    for (let s = 0; s < 2000; s++) for (let z = 0; z < 3; z++) seen[z].add(weatherSlot(z, s));
    expect([...seen[0]].sort()).toEqual(['clear', 'mist', 'rain', 'storm']);
    expect(seen[1].has('dust')).toBe(false);
    expect([...seen[2]].sort()).toEqual(['clear', 'dust', 'storm']);
  });

  it('mostly clear in the Meadows', () => {
    let clear = 0;
    for (let s = 0; s < 4000; s++) if (weatherSlot(0, s) === 'clear') clear++;
    expect(clear / 4000).toBeGreaterThan(0.38);
    expect(clear / 4000).toBeLessThan(0.52);
  });

  it('cross-fades from the previous slot', () => {
    const base = 1000 * WEATHER_PERIOD;
    const start = weatherAt(1, base);
    expect(start.blend).toBe(0);
    expect(start.prev).toBe(weatherSlot(1, 999, seasonAt(999 * WEATHER_PERIOD)));
    expect(weatherAt(1, base + WEATHER_FADE).blend).toBe(1);
    const mid = weatherAt(1, base + WEATHER_FADE / 2);
    const m = mixWeather({ kind: 'storm', prev: 'clear', blend: mid.blend });
    expect(m.dark).toBeCloseTo(0.5, 5);
    expect(m.dust).toBe(0);
  });
});
