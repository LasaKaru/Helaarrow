import { describe, expect, it } from 'vitest';
import { VAULT, cursedWave, parseVaultSave, vaultFor, vaultReward } from '../shared/vault';
import { ITEMS } from '../shared/items';
import { CURSES } from '../shared/modifiers';
import { ZONES } from '../shared/zones';
import { PLAY_RADIUS, ZoneId } from '../shared/terrain';

const ZONE_IDS = Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[];

describe('daily ink vaults (G17)', () => {
  it('opens one vault per land per day, the same for everyone', () => {
    for (const z of ZONE_IDS) {
      const a = vaultFor(z, 100), b = vaultFor(z, 100);
      expect(a).toEqual(b);
      expect(ZONES[z].pois.some(([n]) => n === a.landmark)).toBe(true);
      expect(Math.hypot(a.x, a.z)).toBeLessThan(PLAY_RADIUS);
      expect(a.waves).toHaveLength(3);
      expect(ITEMS[a.relic], a.relic).toBeTruthy();
      expect(CURSES.some((c) => c.id === a.curse)).toBe(true);
      expect(['tempest', 'nightfall', 'dry']).not.toContain(a.curse);
    }
  });

  it('moves the portal and changes the curse from day to day', () => {
    const days = Array.from({ length: 20 }, (_, d) => vaultFor(ZoneId.Yamato, d));
    expect(new Set(days.map((v) => v.landmark)).size).toBeGreaterThan(2);
    expect(new Set(days.map((v) => v.curse)).size).toBeGreaterThan(2);
  });

  it('applies the day’s curse to its waves', () => {
    expect(cursedWave([5, 2, 1], 'horde')).toEqual([7, 3, 1]);
    expect(cursedWave([5, 2, 1], 'brutes')).toEqual([5, 2, 3]);
    expect(cursedWave([5, 2, 1], 'iron')).toEqual([5, 2, 1]);
  });

  it('pays the reliquary once a day', () => {
    const first = vaultReward(true, 'quiver-well'), again = vaultReward(false, 'quiver-well');
    expect(first.shards).toBe(VAULT.firstReward);
    expect(first.items.map(([id]) => id)).toContain('quiver-well');
    expect(again.shards).toBeLessThan(first.shards);
    expect(again.items.map(([id]) => id)).not.toContain('quiver-well');
  });

  it('forgets yesterday’s clears', () => {
    expect(parseVaultSave({ day: 5, cleared: [1, 4, 4, 99] }, 5)).toEqual({ day: 5, cleared: [1, 4] });
    expect(parseVaultSave({ day: 4, cleared: [1] }, 5)).toEqual({ day: 5, cleared: [] });
    expect(parseVaultSave(null, 5)).toEqual({ day: 5, cleared: [] });
  });
});
