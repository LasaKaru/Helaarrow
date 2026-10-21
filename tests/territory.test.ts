import { describe, expect, it } from 'vitest';
import { TERRITORY, heldShare, marchOf, patrolSize, priceMul, territoryOf, threatFor } from '../shared/territory';
import { campsFor } from '../shared/outposts';
import { CITIES, ZoneId } from '../shared/terrain';

const ZONES = Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[];

describe('Yaksha territory control (G14)', () => {
  it('splits every land into territories around its camps, with the city at peace', () => {
    for (const z of ZONES) {
      const camps = campsFor(z);
      expect(camps.length, `zone ${z}`).toBe(4);
      const c = CITIES[z];
      expect(territoryOf(z, c.x, c.z)).toBeNull();
      // Each camp owns its own spot.
      for (const camp of camps) expect(territoryOf(z, camp.x, camp.z)?.id).toBe(camp.id);
    }
  });

  it('marches only on freed camps, the same for everyone, and more often while they hold land', () => {
    const z = ZoneId.Meadows;
    const ids = campsFor(z).map((c) => c.id);
    expect(threatFor(z, 3, [])).toBeNull();
    expect(threatFor(z, 3, [ids[0]])).toEqual(threatFor(z, 3, [ids[0]]));
    let one = 0, all = 0;
    for (let d = 0; d < 400; d++) {
      const t = threatFor(z, d, [ids[0]]);
      if (t) {
        one++;
        expect(t.id).toBe(ids[0]);
      }
      const u = threatFor(z, d, ids);
      if (u) {
        all++;
        expect(ids).toContain(u.id);
      }
    }
    // Three camps held: about 80% of marches; all free: about 25%.
    expect(one).toBeGreaterThan(400 * 0.65);
    expect(all).toBeLessThan(400 * 0.4);
    expect(all).toBeGreaterThan(400 * 0.1);
  });

  it('groups days into march windows', () => {
    expect(marchOf(0)).toBe(0);
    expect(marchOf(TERRITORY.marchDays - 1)).toBe(0);
    expect(marchOf(TERRITORY.marchDays)).toBe(1);
  });

  it('warbands grow with the land the Yakshas hold', () => {
    expect(patrolSize(1)).toEqual(TERRITORY.patrol);
    expect(patrolSize(4)[0]).toBeGreaterThan(patrolSize(1)[0]);
  });

  it('prices follow the land', () => {
    expect(priceMul(null)).toBe(1);
    expect(priceMul({ held: true })).toBeGreaterThan(1);
    expect(priceMul({ held: false })).toBeLessThan(1);
    expect(heldShare(ZoneId.Meadows, [])).toBe(1);
    expect(heldShare(ZoneId.Meadows, campsFor(ZoneId.Meadows).map((c) => c.id))).toBe(0);
  });
});
