import { describe, expect, it } from 'vitest';
import { CAMPS, SHRINES_PER_ZONE, campsFor, shrinesFor } from '../shared/outposts';
import { ITEMS } from '../shared/items';
import { PLAY_RADIUS, RIM_START, RIM_END, ZoneId } from '../shared/terrain';
import { ZONES } from '../shared/zones';

describe('the larger world and its outer ring', () => {
  it('grew the play area and keeps the rim outside it', () => {
    expect(PLAY_RADIUS).toBeGreaterThanOrEqual(450);
    expect(RIM_START).toBeLessThan(PLAY_RADIUS);
    expect(RIM_END).toBeGreaterThan(PLAY_RADIUS + 100);
  });

  it('places four camps per zone inside the outer ring, away from banner sites', () => {
    expect(new Set(CAMPS.map((c) => c.id)).size).toBe(CAMPS.length);
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders, ZoneId.Highlands, ZoneId.Yamato, ZoneId.Joseon, ZoneId.Anuradhapura, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya, ZoneId.Margin, ZoneId.Bagan, ZoneId.Lankapura, ZoneId.Kandy, ZoneId.Yala]) {
      const camps = campsFor(z);
      expect(camps).toHaveLength(4);
      for (const c of camps) {
        const r = Math.hypot(c.x, c.z);
        expect(r, c.id).toBeGreaterThan(300);
        expect(r, c.id).toBeLessThan(PLAY_RADIUS - 10);
        for (const [sx, sz] of ZONES[z].sites) expect(Math.hypot(c.x - sx, c.z - sz)).toBeGreaterThan(60);
        if (c.reward.item) expect(ITEMS[c.reward.item]).toBeDefined();
        expect(c.garrison.reduce((a, b) => a + b, 0)).toBeGreaterThan(6);
      }
    }
  });

  it('seeds ten shrines per zone, stable across calls and spread out', () => {
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders, ZoneId.Highlands, ZoneId.Yamato, ZoneId.Joseon, ZoneId.Anuradhapura, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya, ZoneId.Margin, ZoneId.Bagan, ZoneId.Lankapura, ZoneId.Kandy, ZoneId.Yala]) {
      const a = shrinesFor(z), b = shrinesFor(z);
      expect(a).toEqual(b);
      expect(a).toHaveLength(SHRINES_PER_ZONE);
      for (const s of a) expect(Math.hypot(s.x, s.z)).toBeLessThan(PLAY_RADIUS);
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) expect(Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z)).toBeGreaterThan(20);
    }
  });
});

describe('secret cities', () => {
  it('sit on flat plateaus inside the play area, clear of camps, sites and spawns', async () => {
    const { CITIES, CITY_BLEND, cityHeight, setTerrainZone, terrainHeight } = await import('../shared/terrain');
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders, ZoneId.Highlands, ZoneId.Yamato, ZoneId.Joseon, ZoneId.Anuradhapura, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya, ZoneId.Margin, ZoneId.Bagan, ZoneId.Lankapura, ZoneId.Kandy, ZoneId.Yala]) {
      const c = CITIES[z];
      setTerrainZone(z);
      expect(Math.hypot(c.x, c.z) + c.r + CITY_BLEND).toBeLessThan(PLAY_RADIUS);
      // The whole floor out to 90 % of the radius is flat; near the land's edge the rim may lift it a few centimetres (H6).
      expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(z), 3);
      for (let a = 0; a < Math.PI * 2; a += 0.2) {
        for (const k of [0.6, 0.9]) expect(Math.abs(terrainHeight(c.x + Math.sin(a) * c.r * k, c.z + Math.cos(a) * c.r * k) - cityHeight(z))).toBeLessThan(0.25);
      }
      for (const camp of campsFor(z)) expect(Math.hypot(camp.x - c.x, camp.z - c.z)).toBeGreaterThan(c.r + 40);
      for (const [sx, sz] of ZONES[z].sites) expect(Math.hypot(sx - c.x, sz - c.z)).toBeGreaterThan(c.r + 40);
      expect(Math.hypot(ZONES[z].spawn[0] - c.x, ZONES[z].spawn[1] - c.z)).toBeGreaterThan(c.r + 60);
    }
    setTerrainZone(ZoneId.Meadows);
  });
});
