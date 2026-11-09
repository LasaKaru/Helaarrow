import { describe, expect, it } from 'vitest';
import { OPEN_AFTER_MINUTES, parseSeenFeatures, toIntroduce, unlocked } from '../shared/onboarding';

const p = (chapter: number, extra: Partial<{ storyDone: boolean; ngPlus: number; minutes: number }> = {}) => ({ chapter, storyDone: false, ngPlus: 0, minutes: 10, ...extra });

describe('the first hour (G28)', () => {
  it('opens the open-world systems one at a time with the story', () => {
    expect(unlocked('events', p(0))).toBe(false);
    expect(unlocked('events', p(1))).toBe(true);
    expect(unlocked('patrols', p(1))).toBe(false);
    expect(unlocked('patrols', p(2))).toBe(true);
    expect(unlocked('disasters', p(3))).toBe(false);
    expect(unlocked('disasters', p(4))).toBe(true);
  });

  it('opens everything for a finished story, New Game+ or a long save', () => {
    for (const f of ['events', 'patrols', 'hunting', 'taming', 'disasters'] as const) {
      expect(unlocked(f, p(0, { storyDone: true }))).toBe(true);
      expect(unlocked(f, p(0, { ngPlus: 1 }))).toBe(true);
      expect(unlocked(f, p(0, { minutes: OPEN_AFTER_MINUTES }))).toBe(true);
    }
  });

  it('introduces each newly opened system once, in story order', () => {
    expect(toIntroduce(p(0), new Set())).toEqual([]);
    expect(toIntroduce(p(2), new Set(['events']))).toEqual(['patrols', 'hunting']);
    expect(toIntroduce(p(9), parseSeenFeatures(['events', 'patrols', 'hunting', 'taming', 'disasters', 'bogus']))).toEqual(['outlaws']);
    expect(toIntroduce(p(9), parseSeenFeatures(['events', 'patrols', 'hunting', 'taming', 'disasters', 'outlaws']))).toEqual([]);
  });
});
