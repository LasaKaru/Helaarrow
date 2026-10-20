import { describe, expect, it } from 'vitest';
import { rng } from '../shared/civilians';
import { VILLAGE_LIFE, findShores, lifeCounts, tagStep, type Kid } from '../shared/villagelife';

describe('village life (G4)', () => {
  it('scales each village by density and quality', () => {
    const hi = lifeCounts(1, 'high');
    expect(hi).toEqual({ farmersPerField: VILLAGE_LIFE.farmersPerField, children: VILLAGE_LIFE.children, washers: VILLAGE_LIFE.washers, fishers: VILLAGE_LIFE.fishers });
    expect(lifeCounts(0, 'ultra').children).toBe(0);
    expect(lifeCounts(2, 'high').children).toBeGreaterThan(hi.children);
    expect(lifeCounts(1, 'low').farmersPerField).toBeLessThanOrEqual(hi.farmersPerField);
  });

  it('finds dry ground at the water’s edge, facing the water', () => {
    // A lake east of the village: everything with x > 40 is water.
    const waterAt = (x: number): number | null => (x > 40 ? 0 : null);
    const shores = findShores(0, 0, 20, waterAt, 2);
    expect(shores.length).toBeGreaterThan(0);
    for (const s of shores) {
      expect(waterAt(s.x)).toBeNull();
      expect(s.x).toBeGreaterThan(36);
      // Facing roughly east (+x).
      expect(Math.sin(s.yaw)).toBeGreaterThan(0.3);
    }
    // Spots are kept apart.
    if (shores.length === 2) expect(Math.hypot(shores[0].x - shores[1].x, shores[0].z - shores[1].z)).toBeGreaterThanOrEqual(25);
    // No water anywhere: no shore.
    expect(findShores(0, 0, 20, () => null)).toEqual([]);
  });

  it('plays tag: the chaser catches someone, who becomes it, and nobody leaves the play area', () => {
    const kids: Kid[] = Array.from({ length: 5 }, (_, i) => ({ x: Math.sin(i) * 3, z: Math.cos(i) * 3, yaw: i, speed: 0, wait: 0 }));
    const hub: [number, number] = [0, 0];
    const r = rng(4);
    let it = 0, swaps = 0;
    for (let i = 0; i < 60 * 120; i++) {
      const next = tagStep(kids, it, hub, 1 / 60, r);
      if (next !== it) {
        swaps++;
        expect(kids[next].wait).toBeGreaterThan(0);
      }
      it = next;
      for (const k of kids) expect(Math.hypot(k.x, k.z)).toBeLessThanOrEqual(VILLAGE_LIFE.play + 1e-6);
    }
    expect(swaps).toBeGreaterThan(2);
  });
});
