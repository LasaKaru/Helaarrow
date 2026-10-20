import { describe, expect, it } from 'vitest';
import { ECONOMY, buyPrice, dailySwing, goodsOf, marketMultiplier, marketReport, recover, sellPrice } from '../shared/economy';
import { ITEMS } from '../shared/items';
import { ZoneId } from '../shared/terrain';

describe('living economy (F37)', () => {
  it('sorts items into goods', () => {
    expect(goodsOf(ITEMS['fish-carp'])).toBe('fish');
    expect(goodsOf(ITEMS['pot-fine'])).toBe('pottery');
    expect(goodsOf(ITEMS['dish-grilled'])).toBe('dishes');
  });

  it('pays more for fish in the desert than on the coast', () => {
    for (let day = 0; day < 30; day++) expect(marketMultiplier(ZoneId.SilkRoad, 'fish', day)).toBeGreaterThan(marketMultiplier(ZoneId.Lanka, 'fish', day));
  });

  it('swings daily within bounds, the same for everyone', () => {
    const seen = new Set<number>();
    for (let day = 0; day < 50; day++) {
      const s = dailySwing(day, ZoneId.Yamato, 'pottery');
      expect(s).toBeGreaterThanOrEqual(1 - ECONOMY.swing);
      expect(s).toBeLessThanOrEqual(1 + ECONOMY.swing);
      expect(dailySwing(day, ZoneId.Yamato, 'pottery')).toBe(s);
      seen.add(Math.round(s * 100));
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it('sags with a glut and recovers with time', () => {
    const fresh = sellPrice('pot-master', ZoneId.Yamato, 5, 0);
    const glut = sellPrice('pot-master', ZoneId.Yamato, 5, 10);
    expect(glut).toBeLessThan(fresh);
    expect(recover(10, 10)).toBeLessThan(1);
    expect(marketMultiplier(ZoneId.Yamato, 'pottery', 5, 999)).toBe(ECONOMY.floor);
    expect(buyPrice('herb', ZoneId.Meadows, 5)).toBeGreaterThan(0);
    expect(marketReport(ZoneId.Himalaya, 5)).toHaveLength(6);
  });
});
