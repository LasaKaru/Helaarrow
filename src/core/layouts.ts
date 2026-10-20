import { DEFAULT_BINDINGS, type Action, type Bindings } from './Input';

/**
 * Control layouts (F49): the standard layout and three one-handed ones.
 * Each starts from the defaults and moves the essential actions under one
 * hand; any key a layout claims is taken off every other action, so no key
 * ever does two things.
 */
export interface ControlLayout {
  id: 'standard' | 'mouse' | 'left' | 'right';
  name: string;
  text: string;
  overrides: Partial<Bindings>;
}

export const CONTROL_LAYOUTS: readonly ControlLayout[] = [
  { id: 'standard', name: 'Standard', text: 'Keyboard and mouse, both hands.', overrides: {} },
  {
    id: 'mouse', name: 'One hand: mouse',
    text: 'Hold the right button to walk where you look. Left button looses, the wheel picks ink, the middle button interacts, the side buttons jump and dodge.',
    overrides: { forward: ['Mouse2', 'KeyW', 'ArrowUp'], draw: ['Mouse0'], interact: ['Mouse1', 'KeyE'], jump: ['Mouse3', 'Space'], dodge: ['Mouse4', 'AltLeft'], aim: ['KeyX'], sigil: ['KeyH'] },
  },
  {
    id: 'left', name: 'One hand: left, keyboard only',
    text: 'WASD to move, Q/E to turn and R/F to look up and down. Space draws and looses, C jumps, G interacts.',
    overrides: {
      forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
      lookLeft: ['KeyQ'], lookRight: ['KeyE'], lookUp: ['KeyR'], lookDown: ['KeyF'],
      draw: ['Space'], jump: ['KeyC'], crouch: ['ControlLeft'], dodge: ['AltLeft'], sprint: ['ShiftLeft'], aim: ['KeyV'],
      interact: ['KeyG'], crow: ['KeyZ'], melee: ['KeyB'], weaponNext: ['Backquote'], inkNext: ['KeyT'], inkPrev: [],
      ability1: ['Digit5'], ability2: ['Digit6'], ability3: ['KeyX'], ultimate: ['CapsLock'], inventory: ['Tab'], shoulder: [], pause: ['Escape'],
    },
  },
  {
    id: 'right', name: 'One hand: right, arrows and numpad',
    text: 'Arrow keys to move, numpad 4/6/8/2 to look. Numpad 0 draws and looses, Enter jumps, 5 interacts, the dot dodges.',
    overrides: {
      forward: ['ArrowUp'], back: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
      lookLeft: ['Numpad4'], lookRight: ['Numpad6'], lookUp: ['Numpad8'], lookDown: ['Numpad2'],
      draw: ['Numpad0'], jump: ['NumpadEnter'], dodge: ['NumpadDecimal'], interact: ['Numpad5'], crow: ['Numpad9'], melee: ['Numpad7'],
      sprint: ['ShiftRight'], crouch: ['ControlRight'], aim: ['Numpad1'], inkNext: ['NumpadAdd'], inkPrev: ['NumpadSubtract'],
      ability1: ['Numpad3'], ultimate: ['NumpadMultiply'], weaponNext: ['NumpadDivide'], pause: ['Escape', 'KeyP'],
    },
  },
];

/** The full bindings for a layout. */
export function layoutBindings(id: ControlLayout['id']): Bindings {
  const layout = CONTROL_LAYOUTS.find((l) => l.id === id) ?? CONTROL_LAYOUTS[0];
  const out = structuredClone(DEFAULT_BINDINGS);
  const claimed = new Set(Object.values(layout.overrides).flat());
  for (const a of Object.keys(out) as Action[]) {
    out[a] = layout.overrides[a] ? layout.overrides[a]!.slice() : out[a].filter((k) => !claimed.has(k));
  }
  return out;
}
