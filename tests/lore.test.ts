import { describe, expect, it } from 'vitest';
import { LORE, LORE_PER_ZONE, loreFor, loreSpot } from '../shared/lore';
import { ZoneId } from '../shared/terrain';
import { CODEX } from '../shared/codex';

describe('lore pages (F35)', () => {
  it('places three pages in every zone, each with a codex entry', () => {
    const zones = Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[];
    for (const z of zones) expect(loreFor(z), String(z)).toHaveLength(LORE_PER_ZONE);
    expect(new Set(LORE.map((p) => p.id)).size).toBe(LORE.length);
    for (const p of LORE) expect(CODEX.some((c) => c.id === `lore-${p.id}`)).toBe(true);
  });

  it('puts every page in the same place for everyone, near its landmark', () => {
    for (const p of LORE) {
      const [x, z] = loreSpot(p);
      expect(loreSpot(p)).toEqual([x, z]);
      const d = Math.hypot(x - p.near[0], z - p.near[1]);
      expect(d).toBeGreaterThan(17.9);
      expect(d).toBeLessThanOrEqual(27);
      expect(Math.hypot(x, z)).toBeLessThan(440);
    }
  });
});
