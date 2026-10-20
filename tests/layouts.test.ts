import { describe, expect, it } from 'vitest';
import { CONTROL_LAYOUTS, layoutBindings } from '../src/core/layouts';
import { DEFAULT_BINDINGS, type Action } from '../src/core/Input';
import { DEFAULT_SETTINGS } from '../src/game/Settings';

describe('control layouts and assists (F49)', () => {
  it('no key does two things in any layout', () => {
    for (const l of CONTROL_LAYOUTS) {
      const b = layoutBindings(l.id);
      const seen = new Map<string, Action>();
      for (const [a, keys] of Object.entries(b) as [Action, string[]][]) {
        for (const k of keys) {
          expect(seen.get(k), `${l.id}: ${k} on ${seen.get(k)} and ${a}`).toBeUndefined();
          seen.set(k, a);
        }
      }
    }
  });

  it('every layout can move, look or turn, draw, jump, dodge, interact and pause', () => {
    for (const l of CONTROL_LAYOUTS) {
      const b = layoutBindings(l.id);
      for (const a of ['forward', 'draw', 'jump', 'dodge', 'interact', 'pause'] as Action[]) expect(b[a].length, `${l.id}: ${a}`).toBeGreaterThan(0);
    }
    // The keyboard-only layouts turn the camera with keys.
    for (const id of ['left', 'right'] as const) {
      const b = layoutBindings(id);
      for (const a of ['lookLeft', 'lookRight', 'lookUp', 'lookDown'] as Action[]) expect(b[a].length).toBe(1);
    }
    // The left-hand layout stays on the left half of the keyboard.
    const right = new Set(['KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyN', 'KeyM']);
    const lb = layoutBindings('left');
    for (const a of ['forward', 'back', 'left', 'right', 'draw', 'jump', 'dodge', 'interact', 'crow', 'melee', 'sprint', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'] as Action[]) {
      for (const k of lb[a]) expect(right.has(k) || k.startsWith('Mouse') || k.startsWith('Arrow'), `${a}: ${k}`).toBe(false);
    }
  });

  it('standard is exactly the defaults', () => {
    expect(layoutBindings('standard')).toEqual(DEFAULT_BINDINGS);
  });

  it('assists default to the normal game', () => {
    const s = DEFAULT_SETTINGS;
    expect([s.stealthLeniency, s.damageScale, s.timerLeniency, s.perfectWindowScale]).toEqual([1, 1, 1, 1]);
    expect(s.layout).toBe('standard');
  });
});
