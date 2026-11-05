import { describe, it, expect } from 'vitest';
import { keyboard, keyboardWanted, parseKeyboard, MODES } from '../desktop/keyboard.cjs';

const fake = (deck: boolean, big = false) => {
  const calls: unknown[][] = [];
  return {
    calls,
    load: () => ({
      self: {},
      deck: () => deck,
      bigPicture: () => big,
      show: (...a: unknown[]) => { calls.push(['show', ...a.slice(1)]); return true; },
      dismiss: () => { calls.push(['dismiss']); return true; },
    }),
  };
};

describe('Steam Deck on-screen keyboard (Phase 9)', () => {
  it('checks the request from the page', () => {
    expect(parseKeyboard(null)).toBeNull();
    expect(parseKeyboard({ mode: 'numeric', x: 10.4, y: -5, w: 99999, h: 'x' })).toEqual({ mode: MODES.numeric, x: 10, y: 0, w: 16384, h: 0 });
    expect(parseKeyboard({ mode: 'nonsense' })).toMatchObject({ mode: MODES.single });
    expect(parseKeyboard({ hide: true })).toEqual({ hide: true });
  });

  it('asks Steam for the floating keyboard over the field, only with Steam running', () => {
    const f = fake(true);
    expect(keyboard({ mode: 'single', x: 100, y: 200, w: 300, h: 40 }, { steamActive: false, load: f.load })).toBe(false);
    expect(keyboard({ mode: 'single', x: 100, y: 200, w: 300, h: 40 }, { steamActive: true, load: f.load })).toBe(true);
    expect(keyboard({ hide: true }, { steamActive: true, load: f.load })).toBe(true);
    expect(f.calls).toEqual([['show', 0, 100, 200, 300, 40], ['dismiss']]);
  });

  it('is wanted on the Deck and in Big Picture, not on a desktop', () => {
    expect(keyboardWanted({ steamActive: true, load: fake(true).load })).toBe(true);
    expect(keyboardWanted({ steamActive: true, load: fake(false, true).load })).toBe(true);
    expect(keyboardWanted({ steamActive: true, load: fake(false).load })).toBe(false);
    expect(keyboardWanted({ steamActive: false, load: fake(true).load })).toBe(false);
    expect(keyboardWanted({ steamActive: true, load: () => null })).toBe(false);
  });
});
