import { describe, expect, it } from 'vitest';
import { FEATURE_RADIUS, PLANTED, THEMES, emptiness, planCountryside } from '../shared/countryside';
import { ZoneId } from '../shared/terrain';

const flat = { dry: () => true, roadDist: () => 99, height: () => 0 };

describe('countryside (H7)', () => {
  it('fills open land with themed features that never overlap or touch reserved spots', () => {
    const avoid: [number, number, number][] = [[0, 0, 80], [200, 200, 40]];
    const f = planCountryside(ZoneId.Meadows, { ...flat, avoid });
    expect(f.length).toBeGreaterThan(120);
    for (const a of f) {
      expect(Math.hypot(a.x, a.z) + a.r).toBeLessThan(440);
      for (const [x, z, r] of avoid) expect(Math.hypot(a.x - x, a.z - z)).toBeGreaterThan(r + a.r);
      const [lo, hi] = FEATURE_RADIUS[a.kind];
      expect(a.r).toBeLessThanOrEqual(hi);
      expect(a.r).toBeGreaterThanOrEqual(PLANTED.has(a.kind) ? lo * 0.7 - 1e-9 : lo);
    }
    for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) expect(Math.hypot(f[i].x - f[j].x, f[i].z - f[j].z)).toBeGreaterThan(f[i].r + f[j].r);
    expect(new Set(f.map((x) => x.kind)).size).toBeGreaterThan(8);
  });

  it('is the same every time, and follows the land', () => {
    const a = planCountryside(ZoneId.Lanka, { ...flat, avoid: [] });
    const b = planCountryside(ZoneId.Lanka, { ...flat, avoid: [] });
    expect(a).toEqual(b);
    // Water, roads and steep ground stay clear.
    const wet = planCountryside(ZoneId.Lanka, { ...flat, avoid: [], dry: (x) => x > 0 });
    expect(wet.every((f) => f.x > 0)).toBe(true);
    const road = planCountryside(ZoneId.Lanka, { ...flat, avoid: [], roadDist: (x) => Math.abs(x) });
    expect(road.every((f) => Math.abs(f.x) > f.r * 0.6 + 3.5)).toBe(true);
    const steep = planCountryside(ZoneId.Lanka, { ...flat, avoid: [], height: (x) => x * 0.5 });
    expect(steep.some((f) => f.kind === 'field' || f.kind === 'well')).toBe(false);
    // The desert gets camps and outcrops, the jungle forests.
    const count = (z: ZoneId, k: string) => planCountryside(z, { ...flat, avoid: [] }).filter((f) => f.kind === k).length;
    expect(count(ZoneId.SilkRoad, 'outcrop')).toBeGreaterThan(count(ZoneId.SilkRoad, 'grove'));
    expect(count(ZoneId.Angkor, 'grove')).toBeGreaterThan(count(ZoneId.Angkor, 'outcrop'));
    for (const t of Object.values(THEMES)) expect(Object.keys(t).length).toBeGreaterThan(5);
  });

  it('leaves far less of the land empty', () => {
    const before = emptiness([], flat);
    const f = planCountryside(ZoneId.Meadows, { ...flat, avoid: [] });
    const after = emptiness(f.map((x) => [x.x, x.z, x.r]), flat);
    expect(before).toBe(1);
    expect(after).toBeLessThan(0.1);
  });
});
