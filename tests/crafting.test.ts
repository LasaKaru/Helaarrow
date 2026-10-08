import { beforeEach, describe, expect, it } from 'vitest';
import { RECIPES, UPGRADE_MAX, rollMaterials, salvageYield, upgradeCost, upgradeStats } from '../shared/crafting';
import { ITEMS } from '../shared/items';
import { Inventory } from '../src/game/Inventory';

const mem: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(mem)) delete mem[k];
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
});

describe('crafting rules', () => {
  it('recipes and costs reference real items', () => {
    for (const r of RECIPES) {
      expect(ITEMS[r.out]).toBeDefined();
      for (const id of Object.keys(r.cost.mats)) expect(ITEMS[id]?.slot).toBe('material');
    }
    for (let l = 1; l <= UPGRADE_MAX; l++) for (const id of Object.keys(upgradeCost(ITEMS['charm-sun'], l).mats)) expect(ITEMS[id]).toBeDefined();
  });

  it('upgrades scale by slot', () => {
    expect(upgradeStats(ITEMS['bow-yew'], 2).damage).toBeCloseTo(1.07);
    expect(upgradeStats(ITEMS['quiver-leather'], 5).maxInk).toBeCloseTo(1.25);
    expect(upgradeStats(ITEMS['charm-lotus'], 5).maxHealth).toBeCloseTo(1 + 0.15 * 0.6);
    expect(upgradeStats(ITEMS['herb'], 3)).toEqual({});
  });

  it('wardens always drop an ember; grunts never do', () => {
    expect(rollMaterials(3, false, () => 0.99).some(([m]) => m === 'mat-ember')).toBe(true);
    for (let i = 0; i < 50; i++) expect(rollMaterials(0, false, Math.random).some(([m]) => m === 'mat-ember')).toBe(false);
    expect(rollMaterials(0, true, () => 0).some(([m]) => m === 'mat-mask')).toBe(true);
  });
});

describe('inventory forge', () => {
  it('upgrades the equipped bow when affordable and persists it', () => {
    const inv = new Inventory(false);
    expect(inv.upgrade('bow-yew')).toBe('Not enough materials');
    inv.add('mat-resin', 10);
    inv.shards = 500;
    expect(inv.upgrade('bow-yew')).toBeNull();
    expect(inv.level('bow-yew')).toBe(1);
    expect(inv.count('mat-resin')).toBe(8);
    expect(inv.stats().damage).toBeCloseTo(1.035);
    const copy = new Inventory(false);
    copy.fromJSON(inv.toJSON());
    expect(copy.level('bow-yew')).toBe(1);
  });

  it('crafts and salvages', () => {
    const inv = new Inventory(false);
    inv.add('mat-resin', 3);
    const herbs = inv.count('vial');
    expect(inv.craft('r-vial')).toBeNull();
    expect(inv.count('vial')).toBe(herbs + 2);
    expect(inv.count('mat-resin')).toBe(0);
    inv.add('bow-dunu', 1);
    expect(inv.salvage('bow-dunu')).toBe(true);
    expect(inv.count('mat-horn')).toBe(salvageYield(ITEMS['bow-dunu'])['mat-horn']);
    expect(inv.salvage('herb')).toBe(false);
  });
});
