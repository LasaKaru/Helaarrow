import { describe, it, expect } from 'vitest';
import { keyboardMode, watchDeckKeyboard } from '../src/platform/DeckKeyboard';

describe('Deck keyboard in the page (Phase 9)', () => {
  it('picks the keyboard for each kind of field', () => {
    expect(keyboardMode({ tagName: 'input', type: 'text' })).toBe('single');
    expect(keyboardMode({ tagName: 'INPUT', type: 'number' })).toBe('numeric');
    expect(keyboardMode({ tagName: 'INPUT', type: 'text', inputMode: 'numeric' })).toBe('numeric');
    expect(keyboardMode({ tagName: 'TEXTAREA' })).toBe('multi');
    expect(keyboardMode({ tagName: 'INPUT', type: 'range' })).toBeNull();
    expect(keyboardMode({ tagName: 'INPUT', type: 'checkbox' })).toBeNull();
    expect(keyboardMode({ tagName: 'BUTTON' })).toBeNull();
  });

  it('opens Steam’s keyboard over a focused text field and closes it on leaving', async () => {
    const handlers: Record<string, (e: unknown) => void> = {};
    const field = { tagName: 'INPUT', type: 'text', readOnly: false, disabled: false, getBoundingClientRect: () => ({ left: 10, top: 20, width: 200, height: 30 }) };
    const doc = { activeElement: field, addEventListener: (k: string, f: (e: unknown) => void) => { handlers[k] = f; }, removeEventListener: () => undefined } as unknown as Document;
    (globalThis as { window?: unknown }).window = { devicePixelRatio: 2 };
    const sent: unknown[] = [];
    const stop = watchDeckKeyboard({ keyboardWanted: async () => true, showKeyboard: async (r) => { sent.push(r); return true; } }, doc);
    handlers.focusin({ target: field });
    await new Promise((r) => setTimeout(r, 0));
    handlers.focusout({ target: field });
    handlers.focusin({ target: { ...field, type: 'range' } });
    expect(sent).toEqual([{ mode: 'single', x: 20, y: 40, w: 400, h: 60 }, { hide: true }]);
    stop();
  });

  it('does nothing without the desktop bridge or off the Deck', async () => {
    expect(() => watchDeckKeyboard(null)()).not.toThrow();
    const handlers: Record<string, (e: unknown) => void> = {};
    const field = { tagName: 'INPUT', type: 'text', getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) };
    const doc = { activeElement: field, addEventListener: (k: string, f: (e: unknown) => void) => { handlers[k] = f; }, removeEventListener: () => undefined } as unknown as Document;
    const sent: unknown[] = [];
    watchDeckKeyboard({ keyboardWanted: async () => false, showKeyboard: async (r) => { sent.push(r); return true; } }, doc);
    handlers.focusin({ target: field });
    await new Promise((r) => setTimeout(r, 0));
    handlers.focusout({ target: field });
    expect(sent).toEqual([]);
  });
});
