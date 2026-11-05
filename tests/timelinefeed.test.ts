import { describe, it, expect } from 'vitest';
import { markerFor, timelineMode, TimelineFeed, type TimelineRequest } from '../shared/timeline';
import { parseRequest } from '../desktop/timeline.cjs';

describe('Steam timeline markers from the game (W6)', () => {
  it('marks the big moments and skips the small ones', () => {
    expect(markerFor({ kind: 'stat', stat: 'warden', value: 3, where: 'Yamato' })).toMatchObject({ icon: 'steam_crown', clip: 'featured', text: 'Yamato' });
    expect(markerFor({ kind: 'stat', stat: 'banner', value: 4, where: 'Kandy' })).toMatchObject({ title: 'Banner reclaimed' });
    expect(markerFor({ kind: 'stat', stat: 'wave', value: 7, where: 'Bagan' })).toMatchObject({ text: 'Wave 7 · Bagan' });
    expect(markerFor({ kind: 'stat', stat: 'roll', value: 100, where: 'Kandy' })).toBeNull();
    expect(markerFor({ kind: 'stat', stat: 'banish', value: 100, where: 'Kandy' })).toBeNull();
  });

  it('every marker passes the desktop shell’s own check unchanged', () => {
    const moments = [
      { kind: 'stat', stat: 'warden', value: 1, where: 'Lanka' }, { kind: 'stat', stat: 'chapter', value: 1, where: 'Lanka' },
      { kind: 'achievement', name: 'First Blood' }, { kind: 'downed', where: 'Lanka' }, { kind: 'ending', name: 'The Unwritten' },
    ] as const;
    for (const m of moments) {
      const r = markerFor(m)!;
      const p = parseRequest(r);
      expect(p, m.kind).toBeTruthy();
      expect(p!.icon, m.kind).toBe(r.kind === 'event' ? r.icon : '');
      expect(p!.offset).toBe(r.kind === 'event' ? r.offset : 0);
    }
  });

  it('knows playing, cutscenes, menus and loading', () => {
    expect(timelineMode({ state: 'playing', loading: false, cutscene: false })).toBe('playing');
    expect(timelineMode({ state: 'playing', loading: false, cutscene: true })).toBe('staging');
    expect(timelineMode({ state: 'paused', loading: false, cutscene: false })).toBe('menus');
    expect(timelineMode({ state: 'title', loading: false, cutscene: true })).toBe('menus');
    expect(timelineMode({ state: 'playing', loading: true, cutscene: false })).toBe('loading');
  });

  it('sends mode and state only when they change', () => {
    const sent: TimelineRequest[] = [];
    const f = new TimelineFeed((r) => sent.push(r));
    f.setMode('menus'); f.setMode('menus'); f.setMode('playing');
    f.setState('Campaign · Kandy'); f.setState('Campaign · Kandy');
    expect(sent.map((r) => r.kind)).toEqual(['mode', 'mode', 'state']);
  });

  it('keeps a burst of the same moment to one marker, but never drops a Warden', () => {
    const sent: TimelineRequest[] = [];
    const f = new TimelineFeed((r) => sent.push(r), 20, 3);
    expect(f.moment({ kind: 'stat', stat: 'banner', value: 1, where: 'a' }, 0)).toBe(true);
    expect(f.moment({ kind: 'stat', stat: 'banner', value: 2, where: 'a' }, 5)).toBe(false);
    expect(f.moment({ kind: 'stat', stat: 'banner', value: 3, where: 'a' }, 25)).toBe(true);
    f.moment({ kind: 'achievement', name: 'x' }, 26);
    expect(f.moment({ kind: 'downed', where: 'a' }, 27)).toBe(false); // 3 a minute
    expect(f.moment({ kind: 'stat', stat: 'warden', value: 1, where: 'a' }, 28)).toBe(true);
    expect(f.moment({ kind: 'stat', stat: 'warden', value: 2, where: 'a' }, 29)).toBe(true);
    expect(f.moment({ kind: 'downed', where: 'a' }, 100)).toBe(true);
  });
});
