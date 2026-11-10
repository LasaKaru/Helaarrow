import { describe, expect, it } from 'vitest';
import { FORT, WARLORDS, fortColour, fortGarrison, fortId, fortName, warlordPhase } from '../shared/forts';
import { FORT_SITE, fortSpot, inZone, warbandSpots } from '../shared/factions';
import { CITIES, ZoneId, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { contentStrings } from '../shared/contentstrings';

const LANDS = Object.values(ZoneId).filter((z): z is ZoneId => typeof z === 'number');

describe('forts and warlords (X4)', () => {
  it('every land but the Margin has a warlord and a fort far from the city, on level ground', () => {
    for (const z of LANDS) {
      const w = WARLORDS[z];
      const f = fortSpot(z);
      if (z === ZoneId.Margin) {
        expect(w).toBeUndefined();
        expect(f).toBeNull();
        continue;
      }
      expect(w, `zone ${z}`).toBeDefined();
      expect(f, `zone ${z}`).not.toBeNull();
      expect(inZone(w!.faction, z) || w!.faction === 'redquill' || w!.faction === 'mercs').toBe(true);
      const c = CITIES[z];
      expect(Math.hypot(f!.x - c.x, f!.z - c.z)).toBeGreaterThan(c.r + FORT_SITE.cityClear - FORT_SITE.offRoad - 1);
      expect(Math.hypot(f!.x - ZONES[z].spawn[0], f!.z - ZONES[z].spawn[1])).toBeGreaterThan(FORT_SITE.spawnClear - FORT_SITE.offRoad - 1);
      const hs = Array.from({ length: 16 }, (_, k) => terrainHeight(f!.x + Math.sin(k) * (FORT.radius + 1), f!.z + Math.cos(k) * (FORT.radius + 1)));
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(FORT_SITE.slope + 1.5);
      // Roadside camps keep clear of it.
      for (const s of warbandSpots(z)) expect(Math.hypot(s.x - f!.x, s.z - f!.z)).toBeGreaterThanOrEqual(FORT_SITE.campsApart - 1);
      expect(fortSpot(z)).toEqual(f);
    }
  });

  it('a garrison: a captain, the faction’s fighters, no riders inside the walls, more in co-op', () => {
    for (const z of LANDS) {
      const w = WARLORDS[z];
      if (!w) continue;
      const g = fortGarrison(w.faction, z);
      expect(g.length).toBe(FORT.garrison);
      expect(g[0]).toBe('captain');
      expect(g).not.toContain('rider');
      expect(fortGarrison(w.faction, z, 3).length).toBe(FORT.garrison + 2 * FORT.perPlayer);
      expect(fortGarrison(w.faction, z)).toEqual(g);
    }
  });

  it('the warlord fights in three phases', () => {
    expect(warlordPhase(1)).toBe(0);
    expect(warlordPhase(0.7)).toBe(0);
    expect(warlordPhase(0.6)).toBe(1);
    expect(warlordPhase(0.3)).toBe(2);
    expect(warlordPhase(0)).toBe(2);
    expect(FORT.rage.speed).toBeGreaterThan(1);
    expect(FORT.rage.damage).toBeGreaterThan(1);
    expect(FORT.warlordHp).toBeGreaterThan(3);
  });

  it('names, ids and colours', () => {
    expect(fortId(ZoneId.Rhine)).toBe('fort-18');
    expect(fortId(ZoneId.Rhine).length).toBeLessThanOrEqual(32);
    expect(fortName(ZoneId.Rhine)).toBe('Götz Red-Banner’s Stockade');
    expect(fortName(ZoneId.Margin)).toBe('');
    for (const z of LANDS) expect(fortColour(z)).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('puts every warlord and fort up for translation', () => {
    const all = new Set(contentStrings().systems);
    for (const [z, w] of Object.entries(WARLORDS)) {
      expect(all.has(w!.name) && all.has(w!.title) && all.has(w!.lore) && all.has(fortName(Number(z)))).toBe(true);
    }
  });
});
