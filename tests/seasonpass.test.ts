import { describe, expect, it } from 'vitest';
import { PASS_TIERS, PASS_XP, passSeason, passTheme, tierFor, tierReward } from '../shared/seasonpass';

describe('cosmetic seasonal pass (F43)', () => {
  it('rotates themes with the seasons', () => {
    const t = 1_800_000_000_000;
    const s = passSeason(t);
    expect(passSeason(t + 56 * 86_400_000)).toBe(s + 1);
    expect(passTheme(s).name).not.toBe(passTheme(s + 1).name);
  });

  it('unlocks a cosmetic every tier, a title every fifth', () => {
    const ids = new Set<string>();
    for (let t = 1; t <= PASS_TIERS; t++) {
      const r = tierReward(3, t);
      ids.add(r.id);
      expect(r.kind).toBe(t % 5 === 0 ? 'title' : t % 2 === 0 ? 'bow' : 'cape');
      if (r.kind !== 'title') expect(r.value).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(ids.size).toBe(PASS_TIERS);
    expect(tierFor(PASS_XP * 3.5)).toBe(3);
    expect(tierFor(1e9)).toBe(PASS_TIERS);
  });
});
