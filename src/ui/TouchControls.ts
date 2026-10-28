import { h } from './dom';
import type { Action, Input } from '../core/Input';

/** What each on-screen button shows (also used for touch prompts). */
export const TOUCH_GLYPHS: Partial<Record<Action, string>> = {
  draw: '🏹', jump: '⤒', dodge: '↻', melee: '✊', interact: '✋', crow: '🐦', aim: '🎯', sprint: '»',
  inkNext: '🎨', weaponNext: '⚔', ability1: '①', ability2: '②', ability3: '③', ultimate: '⚡',
  pause: '☰', map: '🗺', inventory: '🎒', journal: '📜', item1: '🌿', photo: '📷', crouch: '⤓',
};

interface Btn {
  action: Action;
  /** Right / bottom offsets and diameter, in px at scale 1. */
  r: number;
  b: number;
  d: number;
  /** Tap only (a press and release), not held. */
  tap?: boolean;
  /** Dragging this button also aims (the loose button). */
  look?: boolean;
}

const RIGHT: Btn[] = [
  { action: 'draw', r: 26, b: 34, d: 96, look: true },
  { action: 'jump', r: 136, b: 20, d: 60 },
  { action: 'dodge', r: 132, b: 92, d: 52 },
  { action: 'melee', r: 80, b: 144, d: 50 },
  { action: 'aim', r: 20, b: 144, d: 50 },
  { action: 'interact', r: 208, b: 30, d: 54, tap: true },
  { action: 'crow', r: 200, b: 98, d: 48, tap: true },
  { action: 'crouch', r: 188, b: 158, d: 42 },
  { action: 'inkNext', r: 134, b: 158, d: 44, tap: true },
  // Playtest: up at the corner it sat under the minimap on a phone; above the crouch button it is clear.
  { action: 'weaponNext', r: 188, b: 210, d: 40, tap: true },
  // Powers along the bottom, left of the thumb cluster.
  { action: 'ability1', r: 432, b: 16, d: 46, tap: true },
  { action: 'ability2', r: 380, b: 16, d: 46, tap: true },
  { action: 'ability3', r: 328, b: 16, d: 46, tap: true },
  { action: 'ultimate', r: 272, b: 16, d: 50, tap: true },
];

/** Small buttons along the top edge (menus). */
const TOP: Action[] = ['pause', 'map', 'inventory', 'journal', 'item1', 'photo'];

/**
 * Touch controls (F47): a floating stick on the left half (push it to the
 * rim to sprint), drag anywhere else to look, and a thumb cluster of
 * buttons on the right. The loose button is held to draw and dragged to
 * aim. Everything feeds the same actions as the keyboard and gamepad.
 */
export class TouchControls {
  readonly root: HTMLDivElement;
  private readonly stickBase: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private readonly cluster: HTMLDivElement;
  private stickId = -1;
  private stickOrigin = { x: 0, y: 0 };
  private lookId = -1;
  private lookLast = { x: 0, y: 0 };
  private scale = 1;
  /** Mirror the layout: buttons on the left, stick on the right. */
  private lefty = false;
  private shown = false;

  constructor(parent: HTMLElement, private readonly input: Input) {
    this.root = h('div', { class: 'touch hidden' }) as HTMLDivElement;
    const stickZone = h('div', { class: 'touch-stick-zone' }) as HTMLDivElement;
    const lookZone = h('div', { class: 'touch-look-zone' }) as HTMLDivElement;
    this.stickBase = h('div', { class: 'touch-stick hidden' }, (this.stickKnob = h('div', { class: 'touch-knob' }) as HTMLDivElement)) as HTMLDivElement;
    this.cluster = h('div', { class: 'touch-cluster' }) as HTMLDivElement;
    const top = h('div', { class: 'touch-top' }) as HTMLDivElement;
    this.root.append(lookZone, stickZone, this.stickBase, this.cluster, top);
    parent.append(this.root);
    // No synthetic mouse clicks from these touches: lifting a finger off the
    // pause button must not "click" the menu that just opened under it.
    for (const t of ['touchstart', 'touchend'] as const) this.root.addEventListener(t, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

    stickZone.addEventListener('pointerdown', (e) => {
      if (this.stickId >= 0) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      stickZone.setPointerCapture(e.pointerId);
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickBase.classList.remove('hidden');
      this.stickBase.style.left = `${e.clientX}px`;
      this.stickBase.style.top = `${e.clientY}px`;
      this.moveStick(e.clientX, e.clientY);
    });
    stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.stickBase.classList.add('hidden');
      this.input.setTouchStick(0, 0);
      this.input.setTouch('sprint', false);
    };
    stickZone.addEventListener('pointerup', endStick);
    stickZone.addEventListener('pointercancel', endStick);

    lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookId >= 0) return;
      e.preventDefault();
      this.lookId = e.pointerId;
      lookZone.setPointerCapture(e.pointerId);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.input.addTouchLook(e.clientX - this.lookLast.x, e.clientY - this.lookLast.y);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e: PointerEvent): void => {
      if (e.pointerId === this.lookId) this.lookId = -1;
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    for (const b of RIGHT) this.cluster.append(this.button(b));
    window.addEventListener('resize', () => this.layout());
    for (const a of TOP) top.append(this.button({ action: a, r: 0, b: 0, d: 40, tap: true }, true));
    this.layout();
  }

  private moveStick(x: number, y: number): void {
    const max = 56 * this.scale;
    let dx = x - this.stickOrigin.x, dy = y - this.stickOrigin.y;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx *= max / len;
      dy *= max / len;
    }
    this.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / max, ny = -dy / max;
    // A small dead zone, then full range; pushed to the rim, you sprint.
    const mag = Math.hypot(nx, ny);
    const k = mag < 0.12 ? 0 : (mag - 0.12) / 0.88 / mag;
    this.input.setTouchStick(nx * k, ny * k);
    this.input.setTouch('sprint', len >= max * 0.98);
  }

  private button(b: Btn, small = false): HTMLElement {
    const el = h('button', { class: `touch-btn${small ? ' small' : ''}${b.action === 'draw' ? ' loose' : ''}`, 'data-action': b.action, 'aria-label': b.action, text: TOUCH_GLYPHS[b.action] ?? '•' }) as HTMLButtonElement;
    el.dataset.r = String(b.r);
    el.dataset.b = String(b.b);
    el.dataset.d = String(b.d);
    let id = -1;
    let last = { x: 0, y: 0 };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (id >= 0) return;
      id = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('on');
      last = { x: e.clientX, y: e.clientY };
      if (b.tap) this.input.tapTouch(b.action);
      else this.input.setTouch(b.action, true);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id || !b.look) return;
      this.input.addTouchLook(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    });
    const up = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      id = -1;
      el.classList.remove('on');
      if (!b.tap) this.input.setTouch(b.action, false);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return el;
  }

  /** Place the cluster buttons for the current scale and hand (shrunk to fit short, landscape phone screens). */
  private layout(): void {
    const fit = typeof window === 'undefined' ? 1 : Math.max(0.7, Math.min(1.15, window.innerHeight / 440));
    for (const el of Array.from(this.cluster.children) as HTMLElement[]) {
      const s = this.scale * fit;
      const d = Number(el.dataset.d) * s;
      el.style.width = el.style.height = `${d}px`;
      el.style.fontSize = `${Math.round(d * 0.42)}px`;
      el.style[this.lefty ? 'left' : 'right'] = `calc(${Number(el.dataset.r) * s}px + env(safe-area-inset-${this.lefty ? 'left' : 'right'}, 0px))`;
      el.style[this.lefty ? 'right' : 'left'] = '';
      el.style.bottom = `calc(${Number(el.dataset.b) * s}px + env(safe-area-inset-bottom, 0px))`;
    }
    this.root.classList.toggle('lefty', this.lefty);
  }

  configure(o: { scale: number; lefty: boolean; opacity: number }): void {
    this.scale = Math.max(0.6, Math.min(1.6, o.scale));
    this.lefty = o.lefty;
    this.root.style.setProperty('--touch-opacity', String(Math.max(0.2, Math.min(1, o.opacity))));
    this.layout();
  }

  /** Powers: their icons and cooldowns on the four power buttons. */
  setPowers(list: { icon: string; cd: number; ready: boolean }[]): void {
    (['ability1', 'ability2', 'ability3', 'ultimate'] as const).forEach((a, i) => {
      const el = this.cluster.querySelector<HTMLElement>(`[data-action="${a}"]`);
      const p = list[i];
      if (!el || !p) return;
      if (el.textContent !== p.icon) el.textContent = p.icon;
      el.classList.toggle('cooling', !p.ready);
      el.style.setProperty('--cd', `${Math.round(p.cd * 360)}deg`);
    });
  }

  /** The ink button wears the current ink's colour. */
  setInk(color: string): void {
    const el = this.cluster.querySelector<HTMLElement>('[data-action="inkNext"]');
    if (el) el.style.setProperty('--ink-hud', color);
  }

  setVisible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.root.classList.toggle('hidden', !on);
    // A leaner HUD while the touch controls are up: they carry the powers and the ink.
    document.body.classList.toggle('touch-ui', on);
    if (!on) {
      // Let go of everything so nothing stays held behind a menu.
      this.stickId = this.lookId = -1;
      this.stickBase.classList.add('hidden');
      this.input.setTouchStick(0, 0);
      for (const el of Array.from(this.root.querySelectorAll<HTMLElement>('.touch-btn.on'))) {
        el.classList.remove('on');
        this.input.setTouch(el.dataset.action as Action, false);
      }
      this.input.setTouch('sprint', false);
    }
  }

  /** Is this a touch-first device (no fine pointer)? */
  static detect(): boolean {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const fine = window.matchMedia?.('(any-pointer: fine)').matches ?? true;
    return coarse && !fine ? true : coarse && navigator.maxTouchPoints > 0;
  }
}
