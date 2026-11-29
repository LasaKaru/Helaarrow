import { describe, expect, it } from 'vitest';
import { CHAPTERS, NEW_STORY, chapterPercent } from '../shared/story';

describe('mission progress (0..100)', () => {
  it('starts a chapter at 0 and grows with each checkpoint', () => {
    const steps = CHAPTERS[0].steps.length;
    expect(chapterPercent({ ...NEW_STORY })).toBe(0);
    const mid = chapterPercent({ ...NEW_STORY, step: Math.floor(steps / 2) });
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
  });

  it('counts banishes toward a banish step', () => {
    const i = CHAPTERS.findIndex((c) => c.steps.some((s) => s.goal.kind === 'banish'));
    const ch = CHAPTERS[i];
    const step = ch.steps.findIndex((s) => s.goal.kind === 'banish');
    const goal = ch.steps[step].goal as { kind: 'banish'; count: number };
    const p = { ...NEW_STORY, chapter: i, step, count: 0 };
    const none = chapterPercent(p);
    const half = chapterPercent({ ...p, count: Math.ceil(goal.count / 2) });
    expect(half).toBeGreaterThan(none);
  });

  it('never shows 100 until the chapter is done, and a finished story is 100', () => {
    const ch = CHAPTERS[0];
    expect(chapterPercent({ ...NEW_STORY, step: ch.steps.length - 1 }, 1)).toBe(99);
    expect(chapterPercent({ ...NEW_STORY, chapter: CHAPTERS.length })).toBe(100);
  });
});
