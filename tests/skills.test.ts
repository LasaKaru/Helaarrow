import { describe, expect, it } from 'vitest';
import { BASE_EFFECTS, MAX_LEVEL, SKILLS, canRank, levelForXp, parseHeroProgress, pointsFree, skillEffects, xpForLevel } from '../shared/skills';
import { HEROES } from '../shared/heroes';

describe('hero skills', () => {
  it('xp curve is monotonic and invertible', () => {
    for (let l = 1; l < MAX_LEVEL; l++) {
      expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
      expect(levelForXp(xpForLevel(l))).toBe(l);
      expect(levelForXp(xpForLevel(l + 1) - 1)).toBe(l);
    }
    expect(levelForXp(1e9)).toBe(MAX_LEVEL);
  });

  it('every hero has exactly one signature and requirements exist', () => {
    for (const h of HEROES) expect(SKILLS.filter((s) => s.hero === h.id)).toHaveLength(1);
    for (const s of SKILLS) if (s.requires) expect(SKILLS.some((x) => x.id === s.requires)).toBe(true);
  });

  it('gates ranks by level, prerequisite and points', () => {
    const p = { xp: 0, ranks: {} as Record<string, number> };
    expect(canRank('nila', p, 'steady')).toBe('No skill points');
    p.xp = xpForLevel(4);
    expect(pointsFree(p)).toBe(3);
    expect(canRank('nila', p, 'keen')).toMatch(/Requires Steady/);
    expect(canRank('nila', p, 'steady')).toBeNull();
    p.ranks.steady = 1;
    expect(canRank('nila', p, 'keen')).toBeNull();
    expect(canRank('nila', p, 'quiver')).toMatch(/level 6/);
    expect(canRank('nila', p, 'sig-kavi')).toMatch(/Another hero/);
  });

  it('applies effects and ignores other heroes’ signatures', () => {
    const e = skillEffects('dara', { xp: 1e9, ranks: { steady: 3, 'sig-dara': 1, 'sig-kavi': 1, feather: 1 } });
    expect(e.drawSpeed).toBeCloseTo(1.12);
    expect(e.killHeal).toBe(5);
    expect(e.damageTaken).toBe(1);
    expect(e.featherfall).toBe(true);
    expect(skillEffects('nila', null)).toEqual(BASE_EFFECTS);
  });

  it('cleans saved progress and never overspends', () => {
    const p = parseHeroProgress({ xp: xpForLevel(3), ranks: { steady: 9, keen: 2, bogus: 4 } });
    expect(p.ranks.steady).toBe(2);
    expect(p.ranks.keen).toBeUndefined();
    expect(parseHeroProgress('x')).toEqual({ xp: 0, ranks: {} });
  });
});
