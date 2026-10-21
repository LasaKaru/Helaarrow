import { describe, expect, it } from 'vitest';
import { HOME, homePoint, parseHome } from '../shared/home';
import { grassDensity, setTerrainZone, ZoneId } from '../shared/terrain';

describe('player home (F36)', () => {
  it('stores ownership and unique trophies', () => {
    expect(parseHome(null)).toEqual({ owned: false, trophies: [] });
    expect(parseHome({ owned: true, trophies: [0, 4, 4, 99, 'x'] })).toEqual({ owned: true, trophies: [0, 4] });
    expect(parseHome({ owned: true, trophies: [ZoneId.Bagan] }).trophies).toEqual([ZoneId.Bagan]);
  });

  it('maps the cottage frame into the world', () => {
    const [x, z] = homePoint(0, 0);
    expect(x).toBeCloseTo(HOME.at[0]);
    expect(z).toBeCloseTo(HOME.at[1]);
    const [dx, dz] = homePoint(0, 5);
    expect(Math.hypot(dx - x, dz - z)).toBeCloseTo(5);
  });

  it('keeps grass off the cottage floor', () => {
    setTerrainZone(ZoneId.Meadows);
    expect(grassDensity(HOME.at[0], HOME.at[1])).toBe(0);
  });
});
