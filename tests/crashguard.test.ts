import { describe, expect, it } from 'vitest';
import { ErrorWindow, FRAME_ERRORS, SAFE_MODE, SYSTEM_NAMES, BACKGROUND_SYSTEMS, bootChoice, parseSessionMark, uncleanStreak, type SessionMark } from '../shared/crashguard';
import { DEFAULT_SETTINGS } from '../src/game/Settings';

const mark = (o: Partial<SessionMark>): SessionMark => ({ v: 1, start: 0, beat: 60_000, clean: false, phase: 'playing', unclean: 1, build: 'x', safe: false, ...o });

describe('crash guard (H2)', () => {
  it('trips only when errors bunch up inside the window', () => {
    const w = new ErrorWindow(1000, 3);
    expect(w.hit(0)).toBe(false);
    expect(w.hit(2000)).toBe(false);
    expect(w.hit(2100)).toBe(false);
    expect(w.hit(2200)).toBe(true);
    w.reset();
    expect(w.count).toBe(0);
    // A frame failing at 60 fps trips the frame window in well under two seconds.
    const f = new ErrorWindow(FRAME_ERRORS.windowMs, FRAME_ERRORS.limit);
    let tripped = -1;
    for (let i = 0; i < 200 && tripped < 0; i++) if (f.hit(i * 16.7)) tripped = i;
    expect(tripped).toBeGreaterThan(10);
    expect(tripped * 16.7).toBeLessThan(1500);
  });

  it('decides how to start after the last session', () => {
    expect(bootChoice(null)).toBe('normal');
    expect(bootChoice(mark({ clean: true }))).toBe('normal');
    // Closed during the first seconds of the title screen: not a crash.
    expect(bootChoice(mark({ beat: 1000, phase: 'title' }))).toBe('normal');
    expect(bootChoice(mark({}))).toBe('offer-safe');
    // A crash while loading counts even when it came quickly.
    expect(bootChoice(mark({ beat: 1000, phase: 'loading Lanka Highlands' }))).toBe('offer-safe');
    // Twice in a row while loading: straight to Safe Mode, unless that was Safe Mode already.
    expect(bootChoice(mark({ unclean: 2, phase: 'loading Lanka Highlands' }))).toBe('auto-safe');
    expect(bootChoice(mark({ unclean: 2, phase: 'loading Lanka Highlands', safe: true }))).toBe('offer-safe');
    expect(bootChoice(mark({ unclean: 3, phase: 'playing' }))).toBe('offer-safe');
  });

  it('counts unclean exits in a row', () => {
    expect(uncleanStreak(null)).toBe(1);
    expect(uncleanStreak(mark({ clean: true, unclean: 4 }))).toBe(1);
    expect(uncleanStreak(mark({ unclean: 2 }))).toBe(3);
  });

  it('reads stored marks defensively', () => {
    expect(parseSessionMark(null)).toBeNull();
    expect(parseSessionMark({ v: 2 })).toBeNull();
    const m = parseSessionMark({ v: 1, start: 'x', unclean: 500, phase: 7, clean: 'yes' })!;
    expect(m.start).toBe(0);
    expect(m.unclean).toBe(99);
    expect(m.phase).toBe('');
    expect(m.clean).toBe(false);
  });

  it('Safe Mode only touches real settings, and every paused system has a name', () => {
    for (const [k, v] of Object.entries(SAFE_MODE)) expect(typeof (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[k]).toBe(typeof v);
    for (const s of BACKGROUND_SYSTEMS) expect(SYSTEM_NAMES[s]).toBeTruthy();
  });
});
