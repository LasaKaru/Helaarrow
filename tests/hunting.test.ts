import { describe, expect, it } from 'vitest';
import { CROUCH_QUIET, GROUNDS, HUNT, QUARRY, dayTrails, notices, pickQuarry, reachedPrint, spoils, walkTrail, windDir, windFrom } from '../shared/hunting';
import { CITIES, ZoneId, setTerrainZone } from '../shared/terrain';
import { ITEMS } from '../shared/items';
import { DISHES, dishCost } from '../shared/crafts';
import { RECIPES } from '../shared/crafting';

const ZONES = Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[];

describe('hunting and tracking (G12)', () => {
  it('every zone has quarry, and every spoil is a real item', () => {
    for (const z of ZONES) if (z !== ZoneId.Margin) expect(GROUNDS[z]?.length, `zone ${z}`).toBeGreaterThan(0);
    for (const q of Object.values(QUARRY)) for (const id of [...Object.keys(q.spoils), ...Object.keys(q.clean)]) expect(ITEMS[id]?.slot, id).toBe('material');
  });

  it('picks quarry by weight', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(pickQuarry(ZoneId.Meadows, i / 100));
    expect([...seen].sort()).toEqual(['boar', 'hare', 'stag']);
    expect(pickQuarry(ZoneId.Himalaya, 0)).toBe('ibex');
  });

  it('lays the same trails for everyone on the same day, new ones the next day', () => {
    expect(dayTrails(ZoneId.Margin, 4, () => false)).toEqual([]);
    for (const z of ZONES.filter((x) => x !== ZoneId.Margin)) {
      setTerrainZone(z);
      const a = dayTrails(z, 4, () => false), b = dayTrails(z, 4, () => false), c = dayTrails(z, 5, () => false);
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThan(0);
      expect(JSON.stringify(a)).not.toEqual(JSON.stringify(c));
      for (const t of a) {
        expect(t.prints.length).toBeGreaterThanOrEqual(12);
        expect(t.prints.length).toBeLessThanOrEqual(HUNT.maxPrints);
        // Out of the city.
        for (const p of t.prints) expect(Math.hypot(p.x - CITIES[z].x, p.z - CITIES[z].z)).toBeGreaterThan(HUNT.cityClear - 2);
      }
    }
  });

  it('walks round obstacles and keeps an even stride', () => {
    const wall = (x: number, z: number): boolean => z > 20 && z < 24 && x > -30 && x < 30;
    const t = walkTrail(0, 0, 0, 60, 99, wall);
    expect(t.length).toBeGreaterThan(30);
    for (const p of t) expect(wall(p.x, p.z)).toBe(false);
    for (let i = 1; i < t.length; i++) expect(Math.hypot(t[i].x - t[i - 1].x, t[i].z - t[i - 1].z)).toBeLessThan(HUNT.stride + HUNT.splay * 2 + 0.01);
    // Feet alternate, and signs turn up every so often.
    expect(t[0].side).toBe(-t[1].side);
    expect(t.filter((p) => p.sign).length).toBeGreaterThan(0);
  });

  it('crouching is quieter, and scent carries downwind', () => {
    const stag = QUARRY.stag;
    expect(notices(stag, stag.hearing - 1, false, 0, true)).toBe('heard');
    expect(notices(stag, stag.hearing - 1, true, 0, true)).toBeNull();
    expect(notices(stag, stag.hearing / CROUCH_QUIET - 1, true, 0, true)).toBe('heard');
    // Standing still is quieter still.
    expect(notices(stag, stag.hearing * 0.5, false, 0, false)).toBeNull();
    // Upwind of it (your scent blows at it) it smells you far beyond hearing; downwind it never does.
    expect(notices(stag, stag.scent * 0.9, true, 1, false)).toBe('scented');
    expect(notices(stag, stag.scent * 0.9, true, -1, false)).toBeNull();
  });

  it('a clean kill yields the trophy', () => {
    expect(spoils(QUARRY.stag, false)['game-antler']).toBeUndefined();
    expect(spoils(QUARRY.stag, true)['game-antler']).toBe(1);
    expect(spoils(QUARRY.boar, true)['game-tusk']).toBe(1);
  });

  it('reports the wind by where it comes from', () => {
    expect(windFrom(0, 1)).toBe('N'); // blowing south, from the north
    expect(windFrom(-1, 0)).toBe('E');
    const [x, z] = windDir(100, ZoneId.Meadows);
    expect(Math.hypot(x, z)).toBeCloseTo(1);
    expect(windDir(0, ZoneId.Meadows, { x: 3, z: 0 })).toEqual([1, 0]);
  });

  it('follows the furthest print you reach', () => {
    const t = walkTrail(0, 0, 0, 30, 5, () => false);
    expect(reachedPrint(t, t[5].x, t[5].z, 3)).toBeGreaterThanOrEqual(5);
    expect(reachedPrint(t, 999, 999, 3)).toBe(3);
  });

  it('game cooks and crafts', () => {
    const have = (id: string): number => (id === 'game-meat' ? 2 : id === 'mat-petal' ? 1 : 0);
    expect(DISHES.find((d) => dishCost(d, have))?.id).toBe('dish-venison');
    expect(DISHES.find((d) => dishCost(d, (id) => (id === 'game-meat' ? 1 : 0)))?.id).toBe('dish-skewer');
    for (const r of RECIPES.filter((x) => Object.keys(x.cost.mats).some((k) => k.startsWith('game-')))) expect(ITEMS[r.out], r.id).toBeTruthy();
  });
});
