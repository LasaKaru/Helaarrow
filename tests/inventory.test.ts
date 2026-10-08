import { describe, expect, it } from 'vitest';
import { Inventory, BAG_SLOTS } from '../src/game/Inventory';
import { ITEMS, rollLoot } from '../shared/items';
import { HEROES, perksFor } from '../shared/heroes';
import { sanitizeLook } from '../shared/protocol';

describe('Inventory', () => {
  it('stacks consumables and splits when a stack is full', () => {
    const inv = new Inventory(false);
    inv.bag = [];
    inv.add('herb', 15);
    expect(inv.count('herb')).toBe(15);
    expect(inv.bag.filter((s) => s.id === 'herb')).toHaveLength(2);
  });

  it('equips gear, returns the old piece to the bag and multiplies stats', () => {
    const inv = new Inventory(false);
    inv.add('bow-dunu');
    inv.add('charm-lotus');
    expect(inv.equip('bow-dunu')).toBe(true);
    expect(inv.equip('charm-lotus')).toBe(true);
    expect(inv.count('bow-yew')).toBe(1);
    const st = inv.stats();
    expect(st.damage).toBeCloseTo(1.18);
    expect(st.maxHealth).toBeCloseTo(1.15);
  });

  it('uses consumables, buys and sells with shards', () => {
    const inv = new Inventory(false);
    inv.bag = [];
    inv.shards = 30;
    expect(inv.buy('herb')).toBe(true);
    expect(inv.shards).toBe(5);
    expect(inv.buy('herb')).toBe(false);
    expect(inv.use('herb')).toEqual(ITEMS.herb.use);
    expect(inv.use('herb')).toBeNull();
    inv.add('bow-dunu');
    inv.sell('bow-dunu');
    expect(inv.shards).toBe(5 + 80);
  });

  it('refuses items when the bag is full', () => {
    const inv = new Inventory(false);
    inv.bag = [];
    for (let i = 0; i < BAG_SLOTS; i++) inv.add('bow-yew');
    expect(inv.add('bow-swift')).toBe(1);
  });

  it('loot table only yields real items', () => {
    let seed = 1;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 500; i++) {
      const id = rollLoot(i % 4, rnd);
      if (id) expect(ITEMS[id]).toBeDefined();
    }
  });
});

describe('Heroes', () => {
  it('every hero has a valid, sanitiser-stable look and sane perks', () => {
    for (const h of HEROES) {
      expect(sanitizeLook(h.look)).toEqual(h.look);
      const p = perksFor(h.id);
      for (const v of Object.values(p)) {
        expect(v).toBeGreaterThan(0.5);
        expect(v).toBeLessThan(1.6);
      }
    }
  });
});
