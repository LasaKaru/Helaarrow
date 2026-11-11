/**
 * Action-based input layer. Gameplay code only ever asks about *actions*
 * ("draw", "jump"), never raw keys, so every binding can be remapped and
 * keyboard/mouse and gamepad are interchangeable (README §15.6, §16).
 */

export type Action =
  | 'forward' | 'back' | 'left' | 'right'
  | 'sprint' | 'jump' | 'crouch' | 'dodge'
  | 'draw' | 'aim'
  | 'ink1' | 'ink2' | 'ink3' | 'ink4' | 'inkNext' | 'inkPrev'
  | 'crow' | 'interact' | 'melee' | 'weaponNext'
  | 'camera' | 'shoulder' | 'pause'
  | 'inventory' | 'journal' | 'skills' | 'codex' | 'item1' | 'item2' | 'item3'
  | 'ability1' | 'ability2' | 'ability3' | 'ultimate' | 'chat' | 'emote' | 'map' | 'photo' | 'sigil'
  | 'whistle' | 'throwStone' | 'petCommand' | 'command' | 'reload'
  | 'lookLeft' | 'lookRight' | 'lookUp' | 'lookDown';

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  sprint: 'Sprint', jump: 'Jump / Glide', crouch: 'Crouch / Slide', dodge: 'Dodge roll',
  draw: 'Draw & loose arrow', aim: 'Aim (zoom)',
  ink1: 'Bone ink', ink2: 'Crimson ink', ink3: 'Azure ink', ink4: 'Dream ink',
  inkNext: 'Next ink', inkPrev: 'Previous ink',
  crow: 'Crow form', interact: 'Interact / Plant banner / Revive', melee: 'Bow bash', weaponNext: 'Switch weapon',
  camera: 'First / third person', shoulder: 'Swap shoulder', pause: 'Pause menu',
  inventory: 'Inventory', journal: 'Mission journal', skills: 'Hero skills', codex: 'Achievements & codex', item1: 'Use Kothala herb', item2: 'Use ink vial', item3: 'Use Ceylon tea',
  ability1: 'Power 1', ability2: 'Power 2', ability3: 'Power 3', ultimate: 'Ultimate (Thunder Sigil)', chat: 'Chat', emote: 'Emote wheel', map: 'World map', photo: 'Photo mode', sigil: 'Brush Sigil (hold, draw)',
  whistle: 'Whistle (lure a sentry)', throwStone: 'Throw a stone (distraction)', petCommand: 'Pet: send (tap) / stay (hold)', command: 'Siege orders: hold / charge (tap) · volley where you aim (hold)', reload: 'Reload the gun',
  lookLeft: 'Look left (keys)', lookRight: 'Look right (keys)', lookUp: 'Look up (keys)', lookDown: 'Look down (keys)',
};

export type Bindings = Record<Action, string[]>;

export const DEFAULT_BINDINGS: Bindings = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft'], jump: ['Space'], crouch: ['KeyC', 'ControlLeft'], dodge: ['AltLeft', 'KeyX'],
  draw: ['Mouse0'], aim: ['Mouse2'],
  ink1: ['Digit1'], ink2: ['Digit2'], ink3: ['Digit3'], ink4: ['Digit4'],
  inkNext: ['WheelDown'], inkPrev: ['WheelUp'],
  crow: ['KeyQ'], interact: ['KeyE'], melee: ['KeyF'], weaponNext: ['KeyN', 'Backquote'],
  camera: ['KeyV'], shoulder: ['Tab'], pause: ['Escape', 'KeyP'],
  inventory: ['KeyI'], journal: ['KeyJ'], skills: ['KeyK'], codex: ['KeyL'], item1: ['Digit5'], item2: ['Digit6'], item3: ['Digit7'],
  ability1: ['KeyZ'], ability2: ['KeyR'], ability3: ['KeyT'], ultimate: ['KeyG'], chat: ['Enter'], emote: ['KeyB'], map: ['KeyM'], photo: ['F2'], sigil: ['Mouse1', 'KeyH'],
  whistle: ['KeyY'], throwStone: ['KeyU'], petCommand: ['KeyO'], command: ['Digit8'], reload: ['Digit9', 'Mouse3'],
  lookLeft: [], lookRight: [], lookUp: [], lookDown: [],
};

/** Standard-mapping gamepad button indices → actions (README §16.2). */
const PAD_BUTTONS: Partial<Record<Action, number[]>> = {
  jump: [0], dodge: [1], interact: [2], crow: [3],
  melee: [5], aim: [6], draw: [7], pause: [9],
  sprint: [10], camera: [11], map: [8],
  ink1: [12], ink2: [15], ink3: [13], ink4: [14],
};

/** LB (button 4) held: a second layer for powers, items and the emote wheel. */
export const PAD_LB = 4;
const PAD_LAYER: Partial<Record<Action, number[]>> = {
  ability1: [2], ability2: [3], ability3: [1], ultimate: [0],
  item1: [14], item2: [12], item3: [15], emote: [13],
  shoulder: [11], weaponNext: [5], aim: [6], draw: [7], sigil: [10], pause: [9], map: [8],
};

/**
 * View (button 8) held: a small chord layer for the stealth tools. View on
 * its own still opens the map, on release, when no chord was used.
 */
export const PAD_VIEW = 8;
const PAD_VIEW_LAYER: Partial<Record<Action, number[]>> = {
  whistle: [2], throwStone: [3], petCommand: [1], command: [0],
};

/** On-screen glyphs for gamepad prompts (Xbox naming, translated per controller by padGlyphs.ts). */
export const PAD_GLYPHS: Partial<Record<Action, string>> = {
  jump: 'A', dodge: 'B', interact: 'X', crow: 'Y', melee: 'RB', aim: 'LT', draw: 'RT', pause: 'Menu',
  sprint: 'L3', camera: 'R3', map: 'View', ink1: 'D↑', ink2: 'D→', ink3: 'D↓', ink4: 'D←',
  ability1: 'LB+X', ability2: 'LB+Y', ability3: 'LB+B', ultimate: 'LB+A',
  item1: 'LB+D←', item2: 'LB+D↑', item3: 'LB+D→', emote: 'LB+D↓', shoulder: 'LB+R3', sigil: 'LB+L3', weaponNext: 'LB+RB',
  whistle: 'View+X', throwStone: 'View+Y', petCommand: 'View+B', command: 'View+A',
  inventory: 'Menu', journal: 'Menu', skills: 'Menu', codex: 'Menu', forward: 'L-stick', back: 'L-stick', left: 'L-stick', right: 'L-stick',
};

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${({ Enter: '↵', Decimal: '.', Add: '+', Subtract: '−', Multiply: '×', Divide: '÷' } as Record<string, string>)[code.slice(6)] ?? code.slice(6)}`;
  const map: Record<string, string> = {
    Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'Mouse4', Mouse4: 'Mouse5',
    WheelUp: 'Wheel ↑', WheelDown: 'Wheel ↓', Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Escape: 'Esc',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Enter: 'Enter',
  };
  return map[code] ?? code;
}

/** What gameplay code reads from input; implemented by Input and by bots. */
export interface InputLike {
  isDown(a: Action): boolean;
  pressed(a: Action): boolean;
  released(a: Action): boolean;
  move(): { x: number; y: number };
}

export class Input implements InputLike {
  bindings: Bindings;
  mouseSensitivity = 1;
  padSensitivity = 1;
  invertY = false;

  private down = new Set<string>();
  private pressedCodes = new Set<string>();
  private releasedCodes = new Set<string>();
  private padDown = new Set<Action>();
  private padPrev = new Set<Action>();
  private mouseDX = 0;
  private mouseDY = 0;
  private padMove = { x: 0, y: 0 };
  private padLook = { x: 0, y: 0 };
  /** Gyro turn this frame, already in radians (L2). */
  private gyroLook = { x: 0, y: 0 };
  /** Index of the gamepad in use (for rumble). */
  private padIndex = -1;
  /**
   * A second local player's controller (W4): couch co-op, and Steam Remote
   * Play Together (a remote friend's controller arrives as a local one).
   * Player 2 joins from the pause menu ("Add Player 2", then A on their
   * controller); that controller is then left out of Player 1's input.
   */
  p2Index: number | null = null;
  p2Listening = false;
  readonly p2 = { mx: 0, my: 0, lx: 0, ly: 0, fire: false, ability: false, revive: false };
  onP2?: (joined: boolean) => void;
  /** Raw right stick (emote wheel, map panning). */
  readonly padStick = { x: 0, y: 0 };
  /** LB layer currently held. */
  padLayer = false;
  /** Gamepad id of the controller in use (picks PlayStation / Nintendo glyphs). */
  padId = '';
  private viewHeld = false;
  private viewChord = false;
  private captureCb: ((code: string) => void) | null = null;
  usingGamepad = false;
  pointerLocked = false;
  enabled = false;

  // Touch controls (F47): the on-screen stick, look drag and buttons feed these.
  private touchDown = new Set<Action>();
  private touchPressed = new Set<Action>();
  private touchReleased = new Set<Action>();
  private touchStick = { x: 0, y: 0 };
  private touchDX = 0;
  private touchDY = 0;
  touchSensitivity = 1;
  /** Touch controls are on: no pointer lock, look comes from drags. */
  touchMode = false;
  /** The last input came from the touch screen. */
  usingTouch = false;

  constructor(private readonly element: HTMLElement, bindings?: Partial<Bindings>) {
    this.bindings = { ...DEFAULT_BINDINGS, ...(bindings ?? {}) };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.element;
    });
  }

  requestPointerLock(): void {
    if (this.touchMode) return;
    if (document.pointerLockElement !== this.element) {
      const p = this.element.requestPointerLock?.() as unknown;
      if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => undefined);
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Next physical input is reported to `cb` instead of gameplay (rebinding UI). */
  captureNext(cb: (code: string) => void): void {
    this.captureCb = cb;
  }

  private press(code: string): void {
    if (this.captureCb) {
      const cb = this.captureCb;
      this.captureCb = null;
      cb(code);
      return;
    }
    if (!this.down.has(code)) this.pressedCodes.add(code);
    this.down.add(code);
    this.usingGamepad = false;
    this.usingTouch = false;
  }

  private release(code: string): void {
    if (this.down.has(code)) this.releasedCodes.add(code);
    this.down.delete(code);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && !this.captureCb) return;
    if (this.enabled && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'AltLeft')) e.preventDefault();
    this.press(e.code);
  };
  private onKeyUp = (e: KeyboardEvent): void => this.release(e.code);
  private onMouseDown = (e: MouseEvent): void => {
    // Side buttons (one-handed mouse layout) must not navigate the page back or forward.
    if ((this.enabled || this.captureCb) && e.button > 2) e.preventDefault();
    if (!this.enabled && !this.captureCb) return;
    if (this.enabled && !this.pointerLocked && !this.captureCb) return;
    this.press(`Mouse${e.button}`);
  };
  private onMouseUp = (e: MouseEvent): void => {
    if ((this.enabled || this.captureCb) && e.button > 2) e.preventDefault();
    this.release(`Mouse${e.button}`);
  };
  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
    this.usingGamepad = false;
  };
  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled && !this.captureCb) return;
    const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
    this.press(code);
    this.release(code);
  };

  clear(): void {
    for (const c of this.down) this.releasedCodes.add(c);
    this.down.clear();
    for (const a of this.touchDown) this.touchReleased.add(a);
    this.touchDown.clear();
    this.touchStick.x = this.touchStick.y = 0;
  }

  /** An on-screen button went down or up. */
  setTouch(a: Action, down: boolean): void {
    if (down && !this.touchDown.has(a)) {
      this.touchDown.add(a);
      this.touchPressed.add(a);
    } else if (!down && this.touchDown.has(a)) {
      this.touchDown.delete(a);
      this.touchReleased.add(a);
    }
    this.usingTouch = true;
    this.usingGamepad = false;
  }

  /** A quick tap: down this frame, up the next. */
  tapTouch(a: Action): void {
    this.touchPressed.add(a);
    this.touchReleased.add(a);
    this.usingTouch = true;
    this.usingGamepad = false;
  }

  /** The virtual stick, in [-1,1]² (x right, y forward). */
  setTouchStick(x: number, y: number): void {
    this.touchStick.x = x;
    this.touchStick.y = y;
    if (x || y) {
      this.usingTouch = true;
      this.usingGamepad = false;
    }
  }

  /** A look drag, in screen pixels. */
  addTouchLook(dx: number, dy: number): void {
    this.touchDX += dx;
    this.touchDY += dy;
    this.usingTouch = true;
    this.usingGamepad = false;
  }

  /** Any gamepad button is held (hold to skip a cutscene). */
  get padAny(): boolean {
    return this.padDown.size > 0;
  }

  /** Poll gamepads; call once per frame before gameplay reads input. */
  pollGamepad(): void {
    this.padPrev = new Set(this.padDown);
    this.padDown.clear();
    this.padMove.x = this.padMove.y = this.padLook.x = this.padLook.y = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pollP2(pads);
    for (const pad of pads) {
      if (!pad || !pad.connected || pad.index === this.p2Index) continue;
      const dz = (v: number): number => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
      const mx = dz(pad.axes[0] ?? 0), my = dz(pad.axes[1] ?? 0);
      const lx = dz(pad.axes[2] ?? 0), ly = dz(pad.axes[3] ?? 0);
      this.padMove.x += mx;
      this.padMove.y += -my;
      this.padLook.x += lx;
      this.padLook.y += ly;
      this.padStick.x = lx;
      this.padStick.y = ly;
      const held = (i: number): boolean => { const b = pad.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
      this.padId = pad.id;
      this.padIndex = pad.index;
      const layer = held(PAD_LB);
      this.padLayer = layer;
      const view = !layer && held(PAD_VIEW);
      if (view) {
        this.viewHeld = true;
        for (const [action, idxs] of Object.entries(PAD_VIEW_LAYER) as [Action, number[]][]) {
          for (const i of idxs) if (held(i)) { this.padDown.add(action); this.viewChord = true; }
        }
        // The rest of the pad keeps working (move, aim, draw) — only the chord buttons and the map are taken.
        const taken = new Set([PAD_VIEW, ...Object.values(PAD_VIEW_LAYER).flat()]);
        for (const [action, idxs] of Object.entries(PAD_BUTTONS) as [Action, number[]][]) {
          for (const i of idxs) if (!taken.has(i) && held(i)) this.padDown.add(action);
        }
      } else {
        if (this.viewHeld && !this.viewChord && !layer) this.padDown.add('map');
        this.viewHeld = this.viewChord = false;
        for (const [action, idxs] of Object.entries(layer ? PAD_LAYER : PAD_BUTTONS) as [Action, number[]][]) {
          for (const i of idxs) if (i !== PAD_VIEW || layer) { if (held(i)) this.padDown.add(action); }
        }
      }
      if (Math.abs(mx) + Math.abs(my) + Math.abs(lx) + Math.abs(ly) > 0 || this.padDown.size > 0) this.usingGamepad = true;
      break;
    }
  }

  /** Player 2 (W4): wait for their A, then read their stick and buttons; drop them if the controller goes. */
  private pollP2(pads: readonly (Gamepad | null)[]): void {
    const live = pads.filter((p): p is Gamepad => !!p && p.connected);
    if (this.p2Listening) {
      for (const pad of live) {
        // Player 1's own controller can't be taken while another one is plugged in.
        if (this.usingGamepad && pad.index === this.padIndex && live.length > 1) continue;
        if (pad.buttons[0]?.pressed) {
          this.p2Index = pad.index;
          this.p2Listening = false;
          this.onP2?.(true);
          break;
        }
      }
    }
    const p2 = this.p2;
    p2.mx = p2.my = p2.lx = p2.ly = 0;
    p2.fire = p2.ability = p2.revive = false;
    if (this.p2Index === null) return;
    const pad = pads[this.p2Index];
    if (!pad || !pad.connected) {
      this.p2Index = null;
      this.onP2?.(false);
      return;
    }
    const dz = (v: number): number => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
    const held = (i: number): boolean => { const b = pad.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
    p2.mx = dz(pad.axes[0] ?? 0);
    p2.my = -dz(pad.axes[1] ?? 0);
    p2.lx = dz(pad.axes[2] ?? 0);
    p2.ly = -dz(pad.axes[3] ?? 0);
    p2.fire = held(7) || held(5);
    p2.ability = held(3) || held(4);
    p2.revive = held(2);
  }

  /** Player 2 leaves (pause menu); their controller goes back to Player 1. */
  dropP2(): void {
    if (this.p2Index === null && !this.p2Listening) return;
    this.p2Listening = false;
    if (this.p2Index !== null) {
      this.p2Index = null;
      this.onP2?.(false);
    }
  }

  /** Actions that latch on press instead of needing to be held (accessibility). */
  readonly toggles = new Set<Action>();
  private readonly latched = new Set<Action>();

  /** Flip latched toggle actions on their press edge. Call once per frame before gameplay reads input. */
  updateToggles(): void {
    for (const a of this.toggles) {
      if (this.pressed(a)) {
        if (this.latched.has(a)) this.latched.delete(a);
        else this.latched.add(a);
      }
    }
    for (const a of [...this.latched]) if (!this.toggles.has(a)) this.latched.delete(a);
  }

  /** Release a latched toggle (e.g. sprint stops when the player stops moving). */
  unlatch(a: Action): void {
    this.latched.delete(a);
  }

  isDown(a: Action): boolean {
    if (this.toggles.has(a)) return this.latched.has(a);
    if (this.padDown.has(a) || this.touchDown.has(a)) return true;
    for (const c of this.bindings[a]) if (this.down.has(c)) return true;
    return false;
  }

  pressed(a: Action): boolean {
    if (this.padDown.has(a) && !this.padPrev.has(a)) return true;
    if (this.touchPressed.has(a)) return true;
    for (const c of this.bindings[a]) if (this.pressedCodes.has(c)) return true;
    return false;
  }

  released(a: Action): boolean {
    if (!this.padDown.has(a) && this.padPrev.has(a)) return true;
    if (this.touchReleased.has(a)) return true;
    for (const c of this.bindings[a]) if (this.releasedCodes.has(c)) return true;
    return false;
  }

  /** Movement axis in [-1,1]² (x = right, y = forward). */
  move(): { x: number; y: number } {
    let x = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    let y = (this.isDown('forward') ? 1 : 0) - (this.isDown('back') ? 1 : 0);
    x += this.padMove.x + this.touchStick.x;
    y += this.padMove.y + this.touchStick.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  /** Look delta in radians for this frame. */
  look(dt: number): { x: number; y: number } {
    const mouseScale = 0.0022 * this.mouseSensitivity;
    const padScale = 3.2 * this.padSensitivity * dt;
    const touchScale = 0.0045 * this.touchSensitivity;
    // Look keys (one-handed layouts) turn at a steady rate.
    const keyScale = 2.4 * this.padSensitivity * dt;
    const kx = (this.isDown('lookRight') ? 1 : 0) - (this.isDown('lookLeft') ? 1 : 0);
    const ky = (this.isDown('lookDown') ? 1 : 0) - (this.isDown('lookUp') ? 1 : 0);
    const x = this.mouseDX * mouseScale + this.padLook.x * padScale + this.touchDX * touchScale + kx * keyScale;
    let y = this.mouseDY * mouseScale + this.padLook.y * padScale + this.touchDY * touchScale + ky * keyScale;
    if (this.invertY) y = -y;
    // Gyro has its own invert setting (L2).
    return { x: x + this.gyroLook.x, y: y + this.gyroLook.y };
  }

  /** Add a gyro turn (radians) to this frame's look (L2). */
  addGyro(x: number, y: number): void {
    this.gyroLook.x += x;
    this.gyroLook.y += y;
  }

  /**
   * Rumble the controller in use (L2). Strengths 0–1; quietly does nothing
   * where the browser or controller can't.
   */
  rumble(strong: number, weak: number, ms: number): void {
    if (!this.usingGamepad || this.padIndex < 0 || !navigator.getGamepads) return;
    const pad = navigator.getGamepads()[this.padIndex] as (Gamepad & { vibrationActuator?: { playEffect?(type: string, p: object): Promise<unknown> } }) | null;
    void pad?.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch(() => undefined);
  }

  endFrame(): void {
    this.pressedCodes.clear();
    this.releasedCodes.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.touchPressed.clear();
    this.touchReleased.clear();
    this.touchDX = 0;
    this.touchDY = 0;
    this.gyroLook.x = this.gyroLook.y = 0;
  }
}
