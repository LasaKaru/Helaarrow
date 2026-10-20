import { describe, expect, it } from 'vitest';
import { RAID, gongAt, raidHp, raidName, raidWave } from '../shared/bossraid';
import { isGameEvent as validEvent } from '../shared/protocol';
import { ZoneId } from '../shared/terrain';

describe('co-op boss raids (F41)', () => {
  it('scales the boss and its waves with the party', () => {
    expect(raidHp(1)).toBe(RAID.hpBase);
    expect(raidHp(4)).toBeGreaterThan(raidHp(2));
    expect(raidHp(99)).toBe(raidHp(8));
    const [g1] = raidWave(1, 0), [g4] = raidWave(4, 0);
    expect(g4).toBeGreaterThan(g1);
    expect(raidWave(2, 0)[2]).toBe(0);
    expect(raidWave(2, 2)[2]).toBeGreaterThan(0);
  });

  it('names the Ascendant and places a gong in every zone', () => {
    expect(raidName(ZoneId.Yamato)).toContain('Ascendant');
    for (let z = 0; z <= 10; z++) expect(Math.hypot(...gongAt(z as ZoneId))).toBeLessThan(450);
  });

  it('validates raid events on the wire', () => {
    expect(validEvent({ k: 'bossraid', s: 'ask' })).toBe(true);
    expect(validEvent({ k: 'bossraid', s: 'start', e: 12 })).toBe(true);
    expect(validEvent({ k: 'bossraid', s: 'end', won: true })).toBe(true);
    expect(validEvent({ k: 'bossraid', s: 'boom' })).toBe(false);
    expect(validEvent({ k: 'bossraid', s: 'start', e: -1 })).toBe(false);
  });
});
