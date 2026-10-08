import { describe, expect, it } from 'vitest';
import { CHAPTERS, NEW_STORY, advance, parseStory, storyComplete, storyFraction } from '../shared/story';
import { MISSIONS } from '../shared/missions';
import { ITEMS } from '../shared/items';

describe('story chapters', () => {
  it('references real NPCs, missions and items', () => {
    for (const c of CHAPTERS) {
      if (c.reward.item) expect(ITEMS[c.reward.item], c.reward.item).toBeDefined();
      for (const s of c.steps) {
        if (s.goal.kind === 'talk') expect(MISSIONS[c.zone].npcs.some((n) => n.id === (s.goal as { npc: string }).npc)).toBe(true);
        if (s.goal.kind === 'mission') expect(MISSIONS[c.zone].missions.some((m) => m.id === (s.goal as { id: string }).id)).toBe(true);
      }
      expect(c.intro.shots.length).toBeGreaterThan(0);
    }
  });

  it('advances step by step through every chapter', () => {
    const p = { ...NEW_STORY };
    const total = CHAPTERS.reduce((n, c) => n + c.steps.length, 0);
    let chapters = 0;
    for (let i = 0; i < total; i++) {
      expect(storyComplete(p)).toBe(false);
      if (advance(p)) chapters++;
    }
    expect(chapters).toBe(CHAPTERS.length);
    expect(storyComplete(p)).toBe(true);
    expect(storyFraction(p)).toBe(1);
    expect(advance(p)).toBe(false);
  });

  it('cleans saved progress', () => {
    expect(parseStory(null)).toEqual(NEW_STORY);
    expect(parseStory({ chapter: 2, step: 99, count: -4, seen: true })).toEqual({ chapter: 2, step: CHAPTERS[2].steps.length, count: 0, seen: true });
    expect(parseStory({ chapter: 'x' }).chapter).toBe(0);
  });
});
