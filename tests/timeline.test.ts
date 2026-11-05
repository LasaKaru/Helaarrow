import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tl = require('../desktop/timeline.cjs') as {
  timeline(req: unknown, opts: { steamActive: boolean; load?: () => unknown }): boolean;
  parseRequest(req: unknown): Record<string, unknown> | null;
  MODES: Record<string, number>;
  CLIP: Record<string, number>;
};

describe('Steam game recording markers (W6)', () => {
  it('checks what the page sends', () => {
    expect(tl.parseRequest({ kind: 'mode', mode: 'menus' })).toEqual({ kind: 'mode', mode: tl.MODES.menus });
    expect(tl.parseRequest({ kind: 'mode', mode: 'dancing' })).toBeNull();
    const e = tl.parseRequest({ kind: 'event', icon: 'steam_crown', title: 'Warden down\u0007', text: 'x'.repeat(500), priority: 9999, offset: -90, duration: 300, clip: 'featured' })!;
    expect(e).toMatchObject({ icon: 'steam_crown', title: 'Warden down', priority: 1000, offset: -30, duration: 60, clip: tl.CLIP.featured });
    expect((e.text as string).length).toBe(120);
    expect(tl.parseRequest({ kind: 'event', icon: 'http://evil', title: 'A' })!.icon).toBe('steam_marker');
    expect(tl.parseRequest({ kind: 'event', title: '' })).toBeNull();
    expect(tl.parseRequest('nope')).toBeNull();
  });

  it('passes events, states and modes to Steam only when Steam is running', () => {
    const calls: unknown[][] = [];
    const fake = {
      self: 'S',
      mode: (...a: unknown[]) => calls.push(['mode', ...a]),
      state: (...a: unknown[]) => calls.push(['state', ...a]),
      clear: (...a: unknown[]) => calls.push(['clear', ...a]),
      event: (...a: unknown[]) => calls.push(['event', ...a]),
    };
    expect(tl.timeline({ kind: 'mode', mode: 'playing' }, { steamActive: false, load: () => fake })).toBe(false);
    expect(calls.length).toBe(0);
    expect(tl.timeline({ kind: 'mode', mode: 'playing' }, { steamActive: true, load: () => fake })).toBe(true);
    expect(tl.timeline({ kind: 'state', text: 'Lanka Highlands · Siege' }, { steamActive: true, load: () => fake })).toBe(true);
    expect(tl.timeline({ kind: 'state', text: '' }, { steamActive: true, load: () => fake })).toBe(true);
    expect(tl.timeline({ kind: 'event', icon: 'steam_trophy', title: 'Banner reclaimed', clip: 'standard' }, { steamActive: true, load: () => fake })).toBe(true);
    expect(calls).toEqual([
      ['mode', 'S', 1],
      ['state', 'S', 'Lanka Highlands · Siege', 0],
      ['clear', 'S', 0],
      ['event', 'S', 'steam_trophy', 'Banner reclaimed', '', 0, 0, 0, tl.CLIP.standard],
    ]);
    // No library (no koffi, no Steam): nothing happens, nothing throws.
    expect(tl.timeline({ kind: 'mode', mode: 'menus' }, { steamActive: true, load: () => null })).toBe(false);
  });
});
