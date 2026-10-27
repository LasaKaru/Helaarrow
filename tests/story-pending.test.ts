import { describe, expect, it, vi } from 'vitest';
import { Story, type StoryHost } from '../src/game/Story';
import { CHAPTERS, parseStory, STORY_VERSION } from '../shared/story';
import { ZoneId } from '../shared/terrain';

/** A host where the prologue's last step (hold one banner) is already met. */
function host(over: Partial<StoryHost> = {}) {
  const scenes: (() => void)[] = [];
  let playing = false;
  const h = {
    zoneId: () => ZoneId.Meadows,
    playerPos: () => ({ x: 0, y: 0, z: 0 }),
    captured: () => 1,
    victory: () => false,
    missionDone: () => false,
    talkingTo: () => null,
    colossusFelled: () => false,
    play: vi.fn((_scene: unknown, done: () => void) => { playing = true; scenes.push(() => { playing = false; done(); }); }),
    banner: vi.fn(),
    toast: vi.fn(),
    reward: vi.fn(),
    save: vi.fn(),
    level: () => 1,
    missionsDone: () => 0,
    trialDone: () => false,
    trialStatus: () => null,
    synced: () => false,
    contractDone: () => false,
    contractPos: () => null,
    levelDone: vi.fn((_ch: unknown, _reward: string, after: () => void) => after()),
    sceneActive: () => playing,
    ...over,
  };
  return { h: h as unknown as StoryHost & typeof h, scenes, abort: () => { playing = false; } };
}

const last = CHAPTERS[0].steps.length - 1;
const atLastStep = () => ({ v: STORY_VERSION, chapter: 0, step: last, count: 0, seen: true, id: CHAPTERS[0].id });

describe('A finished chapter is always paid (I4)', () => {
  it('pays after the outro, once', () => {
    const { h, scenes } = host();
    const story = new Story(h);
    story.load(atLastStep());
    story.update();
    // The chapter is finished and remembered as unpaid before the outro plays, and saved.
    expect(story.progress.chapter).toBe(1);
    expect(story.progress.pending).toBe(CHAPTERS[0].id);
    expect(h.save).toHaveBeenCalled();
    expect(h.reward).not.toHaveBeenCalled();
    scenes[0]();
    expect(h.reward).toHaveBeenCalledTimes(1);
    expect(h.levelDone).toHaveBeenCalledTimes(1);
    expect(story.progress.pending).toBeUndefined();
    story.update();
    expect(h.reward).toHaveBeenCalledTimes(1);
  });

  it('still pays when the outro is cut short (a land change aborts it without calling back)', () => {
    const { h, abort } = host();
    const story = new Story(h);
    story.load(atLastStep());
    story.update();
    abort();
    story.update();
    expect(h.reward).toHaveBeenCalledTimes(1);
    expect(h.levelDone).toHaveBeenCalledTimes(1);
    expect(story.progress.pending).toBeUndefined();
  });

  it('pays on the next load after a quit or crash during the outro, without replaying it', () => {
    const saved = JSON.parse(JSON.stringify({ ...atLastStep(), chapter: 1, step: 0, seen: false, id: CHAPTERS[1].id, pending: CHAPTERS[0].id }));
    const p = parseStory(saved);
    expect(p.pending).toBe(CHAPTERS[0].id);
    const { h } = host();
    const story = new Story(h);
    story.load(p);
    story.update();
    expect(h.play).not.toHaveBeenCalled();
    expect(h.reward).toHaveBeenCalledWith(CHAPTERS[0].reward.shards, CHAPTERS[0].reward.item, CHAPTERS[0].reward.weapon);
    expect(story.progress.pending).toBeUndefined();
    expect(story.progress.chapter).toBe(1);
  });

  it('ignores a pending chapter that no longer exists', () => {
    expect(parseStory({ ...atLastStep(), pending: 'no-such-chapter' }).pending).toBeUndefined();
  });
});
