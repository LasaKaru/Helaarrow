import { describe, expect, it } from 'vitest';
import { FEST_CROWD, festivalCrowdSize, gatherRings, lineRoute } from '../shared/festivalcrowd';
import { ROADS, ZoneId } from '../shared/terrain';

const segDist = (x: number, z: number, route: [number, number][]): number => {
  let d = Infinity;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1], [bx, bz] = route[i];
    const vx = bx - ax, vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
};

describe('festival crowds (G6)', () => {
  it('brings hundreds out at normal density, fewer on low quality, within the cap', () => {
    expect(festivalCrowdSize(1, 'high')).toBe(FEST_CROWD.base);
    expect(festivalCrowdSize(1, 'low')).toBeLessThan(FEST_CROWD.base);
    expect(festivalCrowdSize(2, 'ultra')).toBe(FEST_CROWD.cap);
    expect(festivalCrowdSize(0, 'high')).toBe(0);
  });

  it('lines both sides of a procession route, off the road and facing it', () => {
    const route = ROADS[ZoneId.Lanka][0];
    const spots = lineRoute(route, 200);
    expect(spots).toHaveLength(200);
    for (const s of spots) {
      const d = segDist(s.x, s.z, route);
      // Off the road (half-width 2.2) and in one of the rows.
      expect(d).toBeGreaterThan(FEST_CROWD.rows[0] - 0.31);
      expect(d).toBeLessThan(FEST_CROWD.rows[FEST_CROWD.rows.length - 1] + 0.5);
      // Facing toward the road: a step forward gets closer to it.
      expect(segDist(s.x + Math.sin(s.yaw), s.z + Math.cos(s.yaw), route)).toBeLessThan(d);
    }
    // The start and end of the route are kept clear for the procession.
    expect(Math.min(...spots.map((s) => s.s!))).toBeGreaterThanOrEqual(8);
  });

  it('gathers loose rings round a centre, all facing in', () => {
    const spots = gatherRings(5, 5, 120, 10, 20, 2);
    expect(spots).toHaveLength(120);
    for (const s of spots) {
      const d = Math.hypot(s.x - 5, s.z - 5);
      expect(d).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(d).toBeLessThanOrEqual(20 + 1e-6);
      expect(Math.hypot(s.x + Math.sin(s.yaw) - 5, s.z + Math.cos(s.yaw) - 5)).toBeLessThan(d);
    }
  });
});
