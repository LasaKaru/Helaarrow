import { describe, expect, it } from 'vitest';
import { AFFIXES, RAID, addThresholds, featuredRaid, raidSchedule, sigilsFor } from '../shared/bossraid';
import { ZONES } from '../shared/zones';
import { ITEMS } from '../shared/items';
import { RECIPES } from '../shared/crafting';
import { ZoneId } from '../shared/terrain';

describe('raid boss rotation (G18)', () => {
  it('features one land a week with two different affixes, the same for everyone', () => {
    for (let w = 0; w < 60; w++) {
      const f = featuredRaid(w);
      expect(f).toEqual(featuredRaid(w));
      expect(ZONES[f.zone]).toBeTruthy();
      expect(f.zone).not.toBe(ZoneId.Margin);
      expect(f.affixes).toHaveLength(2);
      expect(f.affixes[0]).not.toBe(f.affixes[1]);
      for (const a of f.affixes) expect(AFFIXES.some((d) => d.id === a)).toBe(true);
    }
  });

  it('gets round every Ascendant and varies the affixes', () => {
    const weeks = Array.from({ length: 22 }, (_, w) => featuredRaid(w));
    expect(new Set(weeks.map((f) => f.zone)).size).toBe(11);
    expect(new Set(weeks.flatMap((f) => f.affixes)).size).toBe(AFFIXES.length);
    // Consecutive weeks never feature the same land.
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].zone).not.toBe(weeks[i - 1].zone);
  });

  it('shows the coming weeks', () => {
    const s = raidSchedule(40, 3);
    expect(s.map((f) => f.week)).toEqual([40, 41, 42]);
  });

  it('adds an early wave for Thralls', () => {
    expect(addThresholds([])).toEqual([...RAID.adds]);
    expect(addThresholds(['thralls'])[0]).toBe(0.9);
  });

  it('pays sigils that forge the Ascendant’s Longbow', () => {
    expect(sigilsFor(true)).toBe(2);
    expect(sigilsFor(false)).toBe(1);
    expect(ITEMS['raid-sigil'].slot).toBe('material');
    const r = RECIPES.find((x) => x.out === 'bow-ascendant')!;
    expect(r.cost.mats['raid-sigil']).toBe(6);
    expect(ITEMS['bow-ascendant'].rarity).toBe('legendary');
  });
});
