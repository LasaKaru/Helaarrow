import { describe, expect, it } from 'vitest';
import { JOBS, LAND_TRADES, TRADE, tradeSites, workPose } from '../shared/trades';
import { CITIES, VILLAGES, ZoneId, terrainHeight } from '../shared/terrain';
import { CROWD_FACES, civilianLook } from '../shared/civilians';

const LANDS = Object.values(ZoneId).filter((z): z is ZoneId => typeof z === 'number');

describe('trades (X7)', () => {
  it('every land but the Margin has its people at work, outside its villages or on the city’s edge', () => {
    for (const z of LANDS) {
      const sites = tradeSites(z);
      if (z === ZoneId.Margin) {
        expect(sites).toEqual([]);
        continue;
      }
      expect(sites.length, `zone ${z}`).toBeGreaterThanOrEqual(2);
      const city = CITIES[z];
      for (const s of sites) {
        expect(LAND_TRADES[z].some((t) => t.job === s.job && t.name === s.name)).toBe(true);
        // Not inside a village or the city.
        for (const v of VILLAGES[z]) expect(Math.hypot(s.x - v.x, s.z - v.z)).toBeGreaterThan(v.r);
        expect(Math.hypot(s.x - city.x, s.z - city.z)).toBeGreaterThan(city.r);
        // Level ground along the row.
        const hs = [-3, 0, 3].map((k) => terrainHeight(s.x + Math.sin(s.along) * k, s.z + Math.cos(s.along) * k));
        expect(Math.max(...hs) - Math.min(...hs)).toBeLessThan(TRADE.slope + 0.6);
      }
      for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) expect(Math.hypot(sites[i].x - sites[j].x, sites[i].z - sites[j].z)).toBeGreaterThanOrEqual(24);
      expect(tradeSites(z)).toEqual(sites);
    }
  });

  it('each land works at its own trades', () => {
    expect(LAND_TRADES[ZoneId.Kandy][0].name).toBe('Tea pickers');
    expect(LAND_TRADES[ZoneId.Rhine][0].name).toBe('Grape harvesters');
    expect(LAND_TRADES[ZoneId.Amazon][0].name).toBe('Rubber tappers');
    expect(LAND_TRADES[ZoneId.Rus][0].name).toBe('Woodcutters');
    expect(LAND_TRADES[ZoneId.Anatolia][0].name).toBe('Carpet weavers');
    expect(LAND_TRADES[ZoneId.Yala][0].name).toBe('Salt rakers');
  });

  it('every job has a working pose that moves over time', () => {
    for (const j of JOBS) {
      const a = workPose(j, 0, 0), b = workPose(j, 0.7, 0);
      expect(Number.isFinite(a.bend) && a.arms.every(Number.isFinite)).toBe(true);
      expect(a.arms[0] !== b.arms[0] || a.drift !== b.drift || a.bend !== b.bend).toBe(true);
      // Workers are staggered: two side by side don't move in step.
      expect(workPose(j, 1, 0)).not.toEqual(workPose(j, 1, 1));
    }
    expect(workPose('plant', 0, 0).bend).toBeGreaterThan(0.8);
    expect(workPose('weave', 0, 0).seat).toBe(true);
  });

  it('crowds have more faces: freckles and old scars on some (X7)', () => {
    let freckles = 0, scars = 0;
    for (let i = 0; i < 400; i++) {
      const l = civilianLook('tudor', i).look;
      if (l.face === 'freckles') freckles++;
      if (l.face === 'scar') scars++;
      expect(l.build).toBeGreaterThanOrEqual(0.82);
      expect(l.build).toBeLessThanOrEqual(1.25);
    }
    expect(freckles / 400).toBeGreaterThan(CROWD_FACES.freckles * 0.5);
    expect(freckles / 400).toBeLessThan(CROWD_FACES.freckles * 1.6);
    expect(scars).toBeGreaterThan(0);
  });
});
