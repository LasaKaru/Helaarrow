import { describe, expect, it } from 'vitest';
describe('city gear sets', () => {
  it('has a full set for every secret city', async () => {
    const { GEAR_SETS, ITEMS: all } = await import('../shared/items');
    const { CITIES } = await import('../shared/terrain');
    for (const c of Object.values(CITIES)) {
      const set = GEAR_SETS[c.key];
      expect(set, c.key).toBeDefined();
      expect(set.pieces.map((p) => all[p]?.slot)).toEqual(['bow', 'quiver', 'charm']);
      for (const p of set.pieces) expect(all[p].set).toBe(c.key);
    }
  });
  it('gives the bonus only for all three pieces', async () => {
    const { setBonus, setProgress } = await import('../shared/items');
    expect(setBonus(['bow-ravens', 'quiver-ravens', null]).sets).toHaveLength(0);
    const full = setBonus(['bow-ravens', 'quiver-ravens', 'charm-ravens']);
    expect(full.sets.map((s) => s.key)).toEqual(['ravensmoor']);
    expect(full.stats.damage).toBeGreaterThan(1);
    expect(setProgress(['bow-galle', 'quiver-ravens', null]).map((x) => x.worn)).toEqual([1, 1]);
  });
});
