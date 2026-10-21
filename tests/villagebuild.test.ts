import { describe, expect, it } from 'vitest';
import { NEW_VILLAGE, VPROJECTS, parseVillages, readyToday, shortfall, sitePos } from '../shared/villagebuild';
import { VILLAGES, ZoneId } from '../shared/terrain';
import { ITEMS } from '../shared/items';

describe('village rebuilding (G15)', () => {
  it('has four projects whose costs are real items', () => {
    expect(VPROJECTS.map((p) => p.id)).toEqual(['well', 'granary', 'tower', 'shrine']);
    for (const p of VPROJECTS) for (const id of Object.keys(p.cost.mats)) expect(ITEMS[id], id).toBeTruthy();
  });

  it('puts the four sites inside each village, apart from each other', () => {
    for (const z of Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[]) {
      for (const v of VILLAGES[z]) {
        const sites = VPROJECTS.map((_, i) => sitePos(v, i));
        for (const s of sites) expect(Math.hypot(s.x - v.x, s.z - v.z)).toBeLessThan(v.r);
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.hypot(sites[i].x - sites[j].x, sites[i].z - sites[j].z)).toBeGreaterThan(6);
      }
    }
  });

  it('says exactly what you are short of', () => {
    const well = VPROJECTS[0];
    expect(shortfall(well, 1000, () => 99)).toBeNull();
    expect(shortfall(well, 50, () => 1)).toEqual({ shards: 30, mats: { 'mat-clay': 2 } });
  });

  it('lets daily projects be used once a day, only once rebuilt', () => {
    const s = { ...NEW_VILLAGE, done: ['granary' as const], used: { granary: 4 } };
    expect(readyToday(s, 'granary', 4)).toBe(false);
    expect(readyToday(s, 'granary', 5)).toBe(true);
    expect(readyToday(s, 'shrine', 5)).toBe(false);
  });

  it('cleans saved villages', () => {
    const v = parseVillages({ shirakawa: { done: ['well', 'well', 'castle'], used: { well: 3, moat: 1 }, feast: true }, 'BAD KEY': {}, x: null });
    expect(v).toEqual({ shirakawa: { done: ['well'], used: { well: 3 }, feast: false } });
    expect(parseVillages('nope')).toEqual({});
  });
});
