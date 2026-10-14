import { describe, expect, it } from 'vitest';
import { DISHES, catchFor, dishCost, potQuality } from '../shared/crafts';
import { ITEMS } from '../shared/items';
import { ZoneId } from '../shared/terrain';

describe('fishing, cooking and pottery', () => {
  it('only lets the moonfish bite at night', () => {
    for (let r = 0; r < 1; r += 0.001) expect(catchFor(ZoneId.Yamato, false, r)).not.toBe('fish-moon');
    let moon = false;
    for (let r = 0; r < 1; r += 0.001) if (catchFor(ZoneId.Yamato, true, r) === 'fish-moon') moon = true;
    expect(moon).toBe(true);
    expect(catchFor(ZoneId.Himalaya, false, 0.5)).toBe('fish-trout');
  });

  it('cooks the best dish you can afford, spending common fish first', () => {
    const bag: Record<string, number> = { 'fish-carp': 2, 'fish-koi': 1, 'mat-petal': 1 };
    const have = (id: string): number => bag[id] ?? 0;
    const d = DISHES.find((x) => dishCost(x, have))!;
    expect(d.id).toBe('dish-ambul');
    expect(dishCost(d, have)).toEqual({ 'mat-petal': 1, 'fish-carp': 2 });
    expect(dishCost(DISHES.find((x) => x.id === 'dish-feast')!, have)).toBeNull();
    for (const x of DISHES) expect(ITEMS[x.id]?.slot).toBe('consumable');
  });

  it('grades pots by timing', () => {
    expect(potQuality([1, 1, 0.9])).toBe('pot-master');
    expect(potQuality([0.6, 0.5, 0.7])).toBe('pot-fine');
    expect(potQuality([0, 0.2, 0.1])).toBe('pot-crude');
  });
});
