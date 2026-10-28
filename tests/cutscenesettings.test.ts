import { afterEach, describe, expect, it } from 'vitest';
import { CUTSCENE_SETTINGS, cutsceneAllowed } from '../shared/cinema';
import { DEFAULT_SETTINGS, loadSettings } from '../src/game/Settings';
import { STORY_VERSION, CHAPTERS } from '../shared/story';
import { Story, type StoryHost } from '../src/game/Story';

const mem: Record<string, string> = {};
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
afterEach(() => { for (const k of Object.keys(mem)) delete mem[k]; });

describe('cutscene settings (J8)', () => {
  it('all plays everything, story only the story, off nothing', () => {
    expect(CUTSCENE_SETTINGS).toEqual(['all', 'story', 'off']);
    expect(cutsceneAllowed('all', 'extra')).toBe(true);
    expect(cutsceneAllowed('all', 'story')).toBe(true);
    expect(cutsceneAllowed('story', 'story')).toBe(true);
    expect(cutsceneAllowed('story', 'extra')).toBe(false);
    expect(cutsceneAllowed('off', 'story')).toBe(false);
    expect(cutsceneAllowed('off', 'extra')).toBe(false);
  });

  it('defaults to every scene at normal size, and cleans up bad saved values', () => {
    expect(DEFAULT_SETTINGS.cutscenes).toBe('all');
    expect(DEFAULT_SETTINGS.subtitleSize).toBe(1);
    expect(DEFAULT_SETTINGS.subtitleBackdrop).toBe(false);
    mem['helarrow.settings.v1'] = JSON.stringify({ cutscenes: 'sometimes', subtitleSize: 9, subtitleBackdrop: true });
    const s = loadSettings();
    expect(s.cutscenes).toBe('all');
    expect(s.subtitleSize).toBe(1.6);
    expect(s.subtitleBackdrop).toBe(true);
    mem['helarrow.settings.v1'] = JSON.stringify({ cutscenes: 'story', subtitleSize: 1.2 });
    expect(loadSettings()).toMatchObject({ cutscenes: 'story', subtitleSize: 1.2 });
  });

  it('the journal says where to go to replay a chapter filmed in another land', () => {
    const h = { zoneId: () => CHAPTERS[0].intro.zone } as unknown as StoryHost;
    const story = new Story(h);
    const later = CHAPTERS.findIndex((c) => c.intro.zone !== CHAPTERS[0].intro.zone);
    story.load({ v: STORY_VERSION, chapter: later + 1, step: 0, count: 0, seen: true, id: CHAPTERS[later + 1].id });
    const entries = story.journal(() => {});
    expect(entries[0].replay).toBeTypeOf('function');
    expect(entries[0].replayWhere).toBeUndefined();
    expect(entries[later].replay).toBeUndefined();
    expect(entries[later].replayWhere).toContain('Replay in');
    // The chapter under way can't be replayed yet.
    expect(entries[later + 1].replay ?? entries[later + 1].replayWhere).toBeUndefined();
  });
});
