import { describe, expect, it } from 'vitest';
import { WORLD_EVENTS, WORLD_EVENT_KINDS, nextEventKind } from '../shared/worldevents';
import { ITEMS } from '../shared/items';

describe('dynamic world events (F38)', () => {
  it('defines four events with real rewards', () => {
    expect(WORLD_EVENT_KINDS).toHaveLength(4);
    for (const k of WORLD_EVENT_KINDS) {
      const d = WORLD_EVENTS[k];
      expect(d.time).toBeGreaterThan(20);
      if (d.reward.item) expect(ITEMS[d.reward.item], d.reward.item).toBeTruthy();
    }
  });

  it('never repeats the last event', () => {
    for (const last of WORLD_EVENT_KINDS) for (let i = 0; i < 20; i++) expect(nextEventKind(last, i / 20)).not.toBe(last);
    expect(WORLD_EVENT_KINDS).toContain(nextEventKind(null, 0.99));
  });
});
