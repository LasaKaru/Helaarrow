import { describe, expect, it } from 'vitest';
import { ABILITIES, BOND_MAX, BOND_THRESHOLDS, bondFraction, bondLevel, bondStats, parseBonds } from '../shared/companions';
import { ALLY_NPCS } from '../shared/missions';

describe('companion upgrades (F30)', () => {
  it('gives every recruitable ally an ability', () => {
    for (const id of ALLY_NPCS) expect(ABILITIES[id], id).toBeTruthy();
  });

  it('levels bonds from 1 to 5 and improves arrows', () => {
    expect(bondLevel(0)).toBe(1);
    expect(bondLevel(BOND_THRESHOLDS[1])).toBe(2);
    expect(bondLevel(1e6)).toBe(BOND_MAX);
    expect(bondFraction(1e6)).toBe(1);
    expect(bondStats(1)).toEqual({ damage: 1, interval: 1 });
    expect(bondStats(5).damage).toBeGreaterThan(1.4);
    expect(bondStats(5).interval).toBeLessThan(0.75);
  });

  it('cleans stored bonds', () => {
    expect(parseBonds({ edmund: 12.5, nobody: 3, leela: -1 }, ['edmund', 'leela'])).toEqual({ edmund: 12 });
  });
});
