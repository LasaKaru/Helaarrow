import { describe, expect, it, vi } from 'vitest';

// Input listens on window/document; a bare stub is enough for the touch path.
vi.stubGlobal('window', { addEventListener: () => undefined });
vi.stubGlobal('document', { addEventListener: () => undefined, pointerLockElement: null });
const { Input } = await import('../src/core/Input');

describe('touch controls input (F47)', () => {
  const make = (): InstanceType<typeof Input> => new Input({} as HTMLElement);

  it('a held button is down, pressed on its first frame and released on lift', () => {
    const i = make();
    i.setTouch('draw', true);
    expect(i.isDown('draw') && i.pressed('draw')).toBe(true);
    i.endFrame();
    expect(i.isDown('draw')).toBe(true);
    expect(i.pressed('draw')).toBe(false);
    i.setTouch('draw', false);
    expect(i.released('draw')).toBe(true);
    expect(i.isDown('draw')).toBe(false);
    expect(i.usingTouch).toBe(true);
  });

  it('a tap is a press and a release in one frame', () => {
    const i = make();
    i.tapTouch('interact');
    expect(i.pressed('interact') && i.released('interact')).toBe(true);
    i.endFrame();
    expect(i.pressed('interact')).toBe(false);
  });

  it('the stick moves and drags look, scaled by the touch sensitivity', () => {
    const i = make();
    i.setTouchStick(0, 1);
    expect(i.move()).toEqual({ x: 0, y: 1 });
    i.addTouchLook(100, 0);
    const a = i.look(1 / 60).x;
    i.endFrame();
    expect(i.look(1 / 60).x).toBe(0);
    i.touchSensitivity = 2;
    i.addTouchLook(100, 0);
    expect(i.look(1 / 60).x).toBeCloseTo(a * 2);
  });

  it('letting go of everything (blur) releases held touch buttons', () => {
    const i = make();
    i.setTouch('sprint', true);
    i.setTouchStick(1, 0);
    i.clear();
    expect(i.isDown('sprint')).toBe(false);
    expect(i.released('sprint')).toBe(true);
    expect(i.move()).toEqual({ x: 0, y: 0 });
  });

  it('touch mode never asks for pointer lock', () => {
    const i = make();
    const req = vi.fn();
    (i as unknown as { element: { requestPointerLock: () => void } }).element.requestPointerLock = req;
    i.touchMode = true;
    i.requestPointerLock();
    expect(req).not.toHaveBeenCalled();
  });
});
