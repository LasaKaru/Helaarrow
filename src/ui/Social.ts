import * as THREE from 'three';
import { h } from './dom';
import { WHEEL_SLOTS, CHAT_MAX, sanitizeChat } from '../../shared/emotes';

interface Ping {
  pos: THREE.Vector3;
  el: HTMLDivElement;
  dist: HTMLSpanElement;
  life: number;
}

/**
 * Co-op social layer (README §14): text chat with a fading log, the
 * hold-to-open emote wheel, and world-space "mark spot" pings.
 */
export class Social {
  private readonly log: HTMLDivElement;
  private readonly inputWrap: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly wheel: HTMLDivElement;
  private readonly wheelLabel: HTMLDivElement;
  private readonly wheelItems: HTMLDivElement[] = [];
  private readonly pings: Ping[] = [];
  private onSend: ((text: string) => void) | null = null;
  private onClose: (() => void) | null = null;
  chatOpen = false;
  wheelOpen = false;
  private wheelX = 0;
  private wheelY = 0;
  private selected = -1;

  constructor(parent: HTMLElement, private readonly layer: HTMLElement) {
    this.log = h('div', { class: 'chat-log' });
    this.input = h('input', { class: 'chat-input', maxlength: CHAT_MAX, placeholder: 'Say something to your party…', 'aria-label': 'Chat message' });
    this.inputWrap = h('div', { class: 'chat-entry hidden' }, h('span', { class: 'chat-hint', text: 'Enter to send · Esc to cancel' }), this.input);
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        const text = sanitizeChat(this.input.value);
        const send = this.onSend;
        this.closeChat();
        if (text && send) send(text);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeChat();
      }
    });
    this.input.addEventListener('blur', () => this.closeChat());

    this.wheelLabel = h('div', { class: 'wheel-label', text: '' });
    this.wheel = h('div', { class: 'wheel hidden' }, h('div', { class: 'wheel-hub' }), this.wheelLabel);
    const n = WHEEL_SLOTS.length;
    WHEEL_SLOTS.forEach((slot, i) => {
      const a = (i / n) * Math.PI * 2;
      const el = h('div', { class: 'wheel-item', title: slot.label }, h('span', { text: slot.icon }));
      el.style.left = `calc(50% + ${Math.sin(a) * 92}px)`;
      el.style.top = `calc(50% - ${Math.cos(a) * 92}px)`;
      this.wheelItems.push(el);
      this.wheel.append(el);
    });
    parent.append(this.log, this.inputWrap, this.wheel);
  }

  // --- Chat --------------------------------------------------------------------------------------
  openChat(onSend: (text: string) => void, onClose: () => void): void {
    if (this.chatOpen) return;
    this.chatOpen = true;
    this.onSend = onSend;
    this.onClose = onClose;
    this.input.value = '';
    this.inputWrap.classList.remove('hidden');
    this.log.classList.add('open');
    // Focus after the Enter keydown that opened us has finished.
    window.setTimeout(() => this.input.focus(), 0);
  }

  closeChat(): void {
    if (!this.chatOpen) return;
    this.chatOpen = false;
    this.inputWrap.classList.add('hidden');
    this.log.classList.remove('open');
    this.input.blur();
    const cb = this.onClose;
    this.onSend = this.onClose = null;
    cb?.();
  }

  line(name: string, text: string, kind: 'self' | 'ally' | 'system' = 'ally'): void {
    const el = h('div', { class: `chat-line ${kind}` },
      kind === 'system' ? null : h('b', { text: `${name}: ` }),
      document.createTextNode(text));
    this.log.append(el);
    while (this.log.children.length > 30) this.log.firstChild?.remove();
    window.setTimeout(() => el.classList.add('old'), 9000);
  }

  // --- Emote wheel --------------------------------------------------------------------------------
  openWheel(): void {
    this.wheelOpen = true;
    this.wheelX = this.wheelY = 0;
    this.selected = -1;
    this.wheel.classList.remove('hidden');
    this.refreshWheel();
  }

  /** Feed look deltas (radians) while the wheel is open. */
  steerWheel(dx: number, dy: number): void {
    this.wheelX += dx;
    this.wheelY += dy;
    const len = Math.hypot(this.wheelX, this.wheelY);
    const max = 0.25;
    if (len > max) {
      this.wheelX *= max / len;
      this.wheelY *= max / len;
    }
    const n = WHEEL_SLOTS.length;
    if (len < 0.04) this.selected = -1;
    else {
      const a = Math.atan2(this.wheelX, -this.wheelY);
      this.selected = ((Math.round(a / ((Math.PI * 2) / n)) % n) + n) % n;
    }
    this.refreshWheel();
  }

  /** Gamepad: point the right stick at a slot (absolute direction). */
  aimWheel(x: number, y: number): void {
    if (Math.hypot(x, y) < 0.35) return;
    this.wheelX = this.wheelY = 0;
    this.steerWheel(x * 0.25, y * 0.25);
  }

  /** Close the wheel and return the chosen slot (or -1). */
  closeWheel(): number {
    this.wheelOpen = false;
    this.wheel.classList.add('hidden');
    return this.selected;
  }

  private refreshWheel(): void {
    this.wheelItems.forEach((el, i) => el.classList.toggle('on', i === this.selected));
    this.wheelLabel.textContent = this.selected >= 0 ? WHEEL_SLOTS[this.selected].label : 'Move to choose';
  }

  // --- Pings ----------------------------------------------------------------------------------------
  ping(pos: THREE.Vector3, who: string, mine: boolean): void {
    const dist = h('span', { class: 'ping-dist' });
    const el = h('div', { class: `ping${mine ? ' mine' : ''}` }, h('span', { class: 'ping-pin', text: '📍' }), h('span', { class: 'ping-name', text: who }), dist);
    this.layer.append(el);
    this.pings.push({ pos: pos.clone(), el, dist, life: 10 });
    while (this.pings.length > 6) this.pings.shift()!.el.remove();
  }

  /** Live pings for the minimap and compass. */
  pingMarkers(): { x: number; z: number; label: string }[] {
    return this.pings.map((p) => ({ x: p.pos.x, z: p.pos.z, label: p.el.querySelector('.ping-name')?.textContent ?? '' }));
  }

  update(dt: number, camera: THREE.Camera, from: THREE.Vector3, width: number, height: number): void {
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.el.remove();
        this.pings.splice(i, 1);
        continue;
      }
      const v = p.pos.clone().setY(p.pos.y + 1.5).project(camera);
      const behind = v.z > 1;
      // Clamp to the screen edge so off-screen marks still point the way.
      let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
      const m = Math.max(Math.abs(x), Math.abs(y));
      if (behind || m > 0.92) {
        const k = 0.92 / Math.max(m, 1e-3);
        x *= k;
        y *= k;
      }
      p.el.style.transform = `translate(-50%, -100%) translate(${(x * 0.5 + 0.5) * width}px, ${(-y * 0.5 + 0.5) * height}px)`;
      p.el.style.opacity = String(Math.min(1, p.life));
      p.dist.textContent = `${Math.round(p.pos.distanceTo(from))} m`;
    }
  }

  clear(): void {
    for (const p of this.pings) p.el.remove();
    this.pings.length = 0;
    this.closeChat();
    if (this.wheelOpen) this.closeWheel();
  }
}
