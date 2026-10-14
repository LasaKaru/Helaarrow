import { describe, expect, it } from 'vitest';
import { AUTUMN, SEASON_PERIOD, SPRING, SUMMER, WINTER, climateOf, freezes, seasonAt, seasonState, seasonalCanopy, snowCover } from '../shared/seasons';
import { seasonTable, weatherSlot } from '../shared/weather';
import { ZoneId } from '../shared/terrain';

describe('seasons', () => {
  it('cycles spring → summer → autumn → winter on the wall clock', () => {
    expect([0, 1, 2, 3, 4].map((i) => seasonAt(i * SEASON_PERIOD + 5))).toEqual([SPRING, SUMMER, AUTUMN, WINTER, SPRING]);
    const st = seasonState(2 * SEASON_PERIOD);
    expect(st).toMatchObject({ season: AUTUMN, prev: SUMMER, blend: 0 });
    expect(seasonState(2 * SEASON_PERIOD + SEASON_PERIOD / 2).blend).toBe(1);
  });

  it('only snows and freezes where it is cold', () => {
    expect(freezes(climateOf(ZoneId.Joseon), WINTER)).toBe(true);
    expect(freezes(climateOf(ZoneId.Angkor), WINTER)).toBe(false);
    expect(snowCover(climateOf(ZoneId.Yamato), WINTER)).toBe(1);
    expect(snowCover(climateOf(ZoneId.Lanka), WINTER)).toBe(0);
    for (let s = 0; s < 3000; s++) {
      expect(weatherSlot(ZoneId.Angkor, s, WINTER)).not.toBe('snow');
      expect(weatherSlot(ZoneId.Yamato, s, SUMMER)).not.toBe('snow');
      expect(weatherSlot(ZoneId.Yamato, s, WINTER)).not.toBe('rain');
    }
  });

  it('brings the monsoon to the tropics', () => {
    const rain = (s: 0 | 1 | 2 | 3): number => seasonTable(ZoneId.Angkor, s).find(([k]) => k === 'rain')?.[1] ?? 0;
    expect(rain(AUTUMN)).toBeGreaterThan(rain(SPRING) * 3);
    for (const s of [SPRING, SUMMER, AUTUMN, WINTER] as const) {
      const sum = seasonTable(ZoneId.Highlands, s).reduce((a, [, w]) => a + w, 0);
      expect(sum).toBeCloseTo(1, 6);
    }
  });

  it('keeps each zone’s painted look in its own season', () => {
    const t = climateOf(ZoneId.Yamato);
    expect(seasonalCanopy('sakura', 0xf2b8c8, t, SPRING)).toBe(0xf2b8c8);
    expect(seasonalCanopy('maple', 0xc8401e, t, AUTUMN)).toBe(0xc8401e);
    expect(seasonalCanopy('maple', 0xc8401e, t, SUMMER)).not.toBe(0xc8401e);
    expect(seasonalCanopy('palm', 0x3f7a3a, climateOf(ZoneId.Margin), WINTER)).toBe(0x3f7a3a);
  });
});
