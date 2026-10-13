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
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders]) {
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
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Wonders]) {
      const a = shrinesFor(z), b = shrinesFor(z);
      expect(a).toEqual(b);
      expect(a).toHaveLength(SHRINES_PER_ZONE);
      for (const s of a) expect(Math.hypot(s.x, s.z)).toBeLessThan(PLAY_RADIUS);
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) expect(Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z)).toBeGreaterThan(20);
    }
  });
});
