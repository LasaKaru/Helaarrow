/**
 * Steam Deck on-screen keyboard (Phase 9, Deck Verified): when a text field
 * takes focus on the Deck (or in Steam's Big Picture), Steam's floating
 * keyboard opens over it; leaving the field closes it. Keys arrive as normal
 * key presses, so the fields need nothing special. Only in the desktop build
 * with Steam; elsewhere nothing happens.
 */
import type { NativeBridge } from './Native';

type KeyboardBridge = Pick<NativeBridge, 'keyboardWanted' | 'showKeyboard'>;

/** The keyboard mode for a field: digits for number fields, several lines for text areas. */
export function keyboardMode(el: { tagName: string; type?: string; inputMode?: string }): 'single' | 'multi' | 'email' | 'numeric' | null {
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA') return 'multi';
  if (tag !== 'INPUT') return null;
  const type = (el.type ?? 'text').toLowerCase();
  if (type === 'number' || el.inputMode === 'numeric') return 'numeric';
  if (type === 'email') return 'email';
  return ['text', 'search', 'url', 'tel', 'password', ''].includes(type) ? 'single' : null;
}

/** Watch the page's text fields and open Steam's keyboard over the focused one. Returns a function that stops watching. */
export function watchDeckKeyboard(bridge: KeyboardBridge | null, page?: Document): () => void {
  if (!bridge?.keyboardWanted || !bridge.showKeyboard) return () => undefined;
  const doc = page ?? document;
  let wanted: boolean | null = null;
  const show = bridge.showKeyboard.bind(bridge);
  const onFocus = (e: FocusEvent): void => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el || !('tagName' in el)) return;
    const mode = keyboardMode(el);
    if (!mode || (el as HTMLInputElement).readOnly || el.disabled) return;
    const open = (): void => {
      const r = el.getBoundingClientRect();
      const k = window.devicePixelRatio || 1;
      void show({ mode, x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k });
    };
    if (wanted === null) void bridge.keyboardWanted!().then((w) => { wanted = w; if (w && doc.activeElement === el) open(); }).catch(() => { wanted = false; });
    else if (wanted) open();
  };
  const onBlur = (e: FocusEvent): void => {
    if (!wanted || !keyboardMode(e.target as HTMLElement)) return;
    void show({ hide: true });
  };
  doc.addEventListener('focusin', onFocus);
  doc.addEventListener('focusout', onBlur);
  return () => {
    doc.removeEventListener('focusin', onFocus);
    doc.removeEventListener('focusout', onBlur);
  };
}
