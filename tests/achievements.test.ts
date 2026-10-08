import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newlyUnlocked } from '../shared/achievements';
import { CODEX, CODEX_CATEGORIES, placeId } from '../shared/codex';
import { ZONES } from '../shared/zones';

describe('achievements', () => {
  it('ids are unique and goals positive', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(a.goal).toBeGreaterThan(0);
  });

  it('unlocks exactly the met goals once', () => {
    const got = newlyUnlocked({ banish: 100, combo: 5 }, new Set());
    expect(got.map((a) => a.id).sort()).toEqual(['first-stroke', 'flowing', 'hundred']);
    expect(newlyUnlocked({ banish: 100 }, new Set(['first-stroke', 'hundred']))).toEqual([]);
  });
});

describe('lore codex', () => {
  it('has unique ids and every category is populated', () => {
    expect(new Set(CODEX.map((c) => c.id)).size).toBe(CODEX.length);
    for (const [cat] of CODEX_CATEGORIES) expect(CODEX.some((c) => c.cat === cat)).toBe(true);
  });

  it('covers every point of interest in every zone', () => {
    for (const z of Object.values(ZONES)) for (const [name] of z.pois) expect(CODEX.some((c) => c.id === placeId(name)), name).toBe(true);
  });
});
