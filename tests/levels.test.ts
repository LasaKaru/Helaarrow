import { describe, expect, it } from 'vitest';
import { LEVELS, MILESTONES, MAX_STARS, levelForChapter, nextMilestone, parseLevels, recordRun, starsFor, stepLabel, totalStars } from '../shared/levels';
import { CHAPTERS } from '../shared/story';
import { ITEMS } from '../shared/items';

describe('levels (H8)', () => {
  it('numbers every chapter as a level with one checkpoint per step', () => {
    expect(LEVELS.length).toBe(CHAPTERS.length);
    LEVELS.forEach((l, i) => {
      expect(l.n).toBe(i + 1);
      expect(l.steps.length).toBe(CHAPTERS[i].steps.length);
      expect(l.par).toBeGreaterThanOrEqual(3);
      expect(l.par).toBeLessThan(90);
    });
    expect(levelForChapter('ch1')!.n).toBe(3);
    expect(MAX_STARS).toBe(LEVELS.length * 3);
    expect(LEVELS.filter((l) => l.boss).length).toBeGreaterThan(8);
  });

  it('awards stars for finishing, par time and never being banished', () => {
    const l = LEVELS[0];
    expect(starsFor(l, { seconds: l.par * 60 + 1, banished: 2 })).toBe(1);
    expect(starsFor(l, { seconds: l.par * 60, banished: 2 })).toBe(2);
    expect(starsFor(l, { seconds: 9999, banished: 0 })).toBe(2);
    expect(starsFor(l, { seconds: 60, banished: 0 })).toBe(3);
  });

  it('keeps the best of every run', () => {
    const l = LEVELS[2];
    let r = recordRun(undefined, l, { seconds: 5000, banished: 3 });
    expect(r).toEqual({ stars: 1, best: 5000, fewest: 3, seal: false });
    r = recordRun({ ...r, seal: true }, l, { seconds: 600, banished: 0 });
    expect(r).toEqual({ stars: 3, best: 600, fewest: 0, seal: true });
    r = recordRun(r, l, { seconds: 9000, banished: 5 });
    expect(r.stars).toBe(3);
    expect(totalStars({ a: r, b: { stars: 2, best: 1, fewest: 0, seal: false } })).toBe(5);
  });

  it('reads stored progress defensively', () => {
    const p = parseLevels({ ch1: { stars: 9, best: -4, fewest: 2.4, seal: 'yes' }, bogus: { stars: 3 }, prologue: null });
    expect(Object.keys(p)).toEqual(['ch1']);
    expect(p.ch1).toEqual({ stars: 3, best: 0, fewest: 2, seal: false });
    expect(parseLevels('x')).toEqual({});
  });

  it('has a real reward at every milestone and labels steps', () => {
    for (const m of MILESTONES) {
      expect(m.level % 5).toBe(0);
      expect(m.level).toBeLessThanOrEqual(LEVELS.length);
      if (m.item) expect(ITEMS[m.item]).toBeTruthy();
    }
    expect(nextMilestone(0)!.level).toBe(5);
    expect(nextMilestone(5)!.level).toBe(10);
    expect(nextMilestone(45)!.level).toBe(50);
    expect(nextMilestone(MILESTONES[MILESTONES.length - 1].level)).toBeNull();
    expect(stepLabel(LEVELS[6], 1)).toBe(`LEVEL 7 · STEP 2/${LEVELS[6].steps.length}`);
  });
});
