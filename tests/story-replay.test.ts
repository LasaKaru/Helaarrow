import { describe, expect, it, vi } from 'vitest';
import { Story, type StoryHost } from '../src/game/Story';
import { LevelFlow } from '../src/game/LevelFlow';
import { CHAPTERS, STORY_VERSION } from '../shared/story';
import { LEVELS } from '../shared/levels';
import { ZoneId } from '../shared/terrain';

/** A host where the prologue's last step (hold one banner) is met; the Level Complete card waits to be closed. */
function host() {
  const scenes: (() => void)[] = [];
  const cards: { ch: { id: string }; reward: string; after: () => void; next: unknown }[] = [];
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
    choose: vi.fn(),
    chapterDone: vi.fn(),
    replayEnded: vi.fn(),
    level: () => 1,
    missionsDone: () => 0,
    trialDone: () => false,
    trialStatus: () => null,
    synced: () => false,
    contractDone: () => false,
    contractPos: () => null,
    levelDone: vi.fn((ch: { id: string }, reward: string, after: () => void, next?: unknown) => { cards.push({ ch, reward, after, next }); }),
    sceneActive: () => playing,
  };
  return { h: h as unknown as StoryHost & typeof h, scenes, cards };
}

const last = CHAPTERS[0].steps.length - 1;
const at = (chapter: number, step = 0) => ({ v: STORY_VERSION, chapter, step, count: 0, seen: true, id: CHAPTERS[chapter].id });

describe('Mission progress reaches 100% when a mission is done', () => {
  it('holds the finished mission at 100% (every checkpoint) through its outro and card, then shows the next one', () => {
    const { h, scenes, cards } = host();
    const story = new Story(h);
    story.load(at(0, last));
    expect(story.hudView()?.pct).toBeLessThan(100);
    story.update();
    // The outro is playing: the story has moved on, but the HUD shows the finished mission complete.
    expect(story.progress.chapter).toBe(1);
    expect(story.hudView()).toEqual({ ch: CHAPTERS[0], step: CHAPTERS[0].steps.length, pct: 100 });
    scenes[0]();
    // The card is up: still 100%.
    expect(cards).toHaveLength(1);
    expect(story.hudView()?.pct).toBe(100);
    cards[0].after();
    // Closed: the next mission, from 0%.
    expect(story.hudView()).toEqual({ ch: CHAPTERS[1], step: 0, pct: 0 });
  });

  it('the level strip of a finished level reads every checkpoint and 100%, with the time it took', () => {
    let now = 100;
    const flow = new LevelFlow({ playTime: () => now, banner: () => undefined, checkpoint: () => undefined, pay: () => undefined, showCard: () => undefined, save: () => undefined });
    flow.started(CHAPTERS[0]);
    now = 190;
    flow.done(CHAPTERS[0], '+10 ◆');
    now = 400;
    const strip = flow.hud(CHAPTERS[0], CHAPTERS[0].steps.length, 100)!;
    expect(strip.pct).toBe(100);
    expect(strip.done).toBe(strip.total);
    expect(strip.clock.startsWith('1:30')).toBe(true);
    // ...and it did not start a new run for the finished level: the next one starts its own.
    expect(flow.run).toBeNull();
  });
});

describe('Choose a level from the level map', () => {
  it('opens each level only when the one before is done (and none before training)', () => {
    const flow = new LevelFlow({ playTime: () => 0, banner: () => undefined, checkpoint: () => undefined, pay: () => undefined, showCard: () => undefined, save: () => undefined });
    expect(flow.map(0, false).every((r) => r.state === 'locked')).toBe(true);
    const rows = flow.map(3, true);
    expect(rows.slice(0, 3).every((r) => r.state === 'done')).toBe(true);
    expect(rows[3].state).toBe('current');
    expect(rows.slice(4).every((r) => r.state === 'locked')).toBe(true);
    expect(rows).toHaveLength(LEVELS.length);
  });

  it('replays a finished level without moving the story, paying twice or asking its choice again', () => {
    const { h, scenes, cards } = host();
    const story = new Story(h);
    story.load(at(3, 1));
    expect(story.replay(3)).toBe(false); // the open level is played, not replayed
    expect(story.replay(5)).toBe(false); // a locked one cannot be
    expect(story.replay(0)).toBe(true);
    expect(story.replaying).toBe(0);
    expect(story.progress).toMatchObject({ chapter: 0, step: 0, seen: false });
    // What is saved is the story as it stands.
    expect(story.saved).toMatchObject({ chapter: 3, step: 1 });
    story.progress.step = last;
    story.progress.seen = true;
    story.update();
    expect(story.saved).toMatchObject({ chapter: 3, step: 1 });
    scenes[0]();
    expect(h.reward).not.toHaveBeenCalled();
    expect(cards).toHaveLength(1);
    expect(cards[0].ch.id).toBe(CHAPTERS[0].id);
    // The card offers the story as it stands next.
    expect(cards[0].next).toBe(CHAPTERS[3]);
    cards[0].after();
    expect(h.choose).not.toHaveBeenCalled();
    expect(h.chapterDone).not.toHaveBeenCalled();
    expect(h.replayEnded).toHaveBeenCalledTimes(1);
    expect(story.replaying).toBeNull();
    expect(story.progress).toMatchObject({ chapter: 3, step: 1 });
  });

  it('leaving a replay unfinished goes back to the story as it stands; loading a save ends it', () => {
    const { h } = host();
    const story = new Story(h);
    story.load(at(2, 2));
    story.replay(1);
    story.endReplay();
    expect(story.progress).toMatchObject({ chapter: 2, step: 2 });
    story.replay(0);
    story.load(at(4));
    expect(story.replaying).toBeNull();
    expect(story.saved.chapter).toBe(4);
  });
});
