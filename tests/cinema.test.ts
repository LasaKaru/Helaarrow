import { describe, expect, it } from 'vitest';
import { frameShot, lineSeconds, yawTo, type Frame, type Stance } from '../shared/cinema';

const dist = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hero: Stance = { x: 0, y: 0, z: 0, yaw: 0, h: 1.55 };
const npc: Stance = { x: 0, y: 0, z: 2.4, yaw: Math.PI, h: 1.55 };

describe('cinematic framing (J1)', () => {
  it('a close-up sits in front of the subject at eye height and looks at the face', () => {
    const k = frameShot({ kind: 'close', a: 'hero' }, hero, null, 0);
    expect(k.pos[2]).toBeGreaterThan(1);
    expect(Math.abs(k.pos[1] - 1.5)).toBeLessThan(0.2);
    expect(dist(k.look, [0, 1.51, 0])).toBeLessThan(0.1);
  });

  it('over the shoulder: the camera is behind the listener, looking at the speaker', () => {
    const k = frameShot({ kind: 'ots', a: 'npc', b: 'hero' }, npc, hero, 0.5);
    // Behind the hero (negative z), at shoulder height, aimed at the NPC's head.
    expect(k.pos[2]).toBeLessThan(0);
    expect(k.pos[1]).toBeGreaterThan(1.5);
    expect(dist(k.look, [0, 1.5, 2.4])).toBeLessThan(0.1);
    // The reverse angle is on the other side of the line.
    const r = frameShot({ kind: 'ots', a: 'hero', b: 'npc' }, hero, npc, 0.5);
    expect(r.pos[2]).toBeGreaterThan(2.4);
  });

  it('a two-shot keeps both people at a comfortable distance, side-on', () => {
    const k = frameShot({ kind: 'two', a: 'hero', b: 'npc' }, hero, npc, 0);
    expect(Math.abs(k.pos[0])).toBeGreaterThan(3);
    expect(Math.abs(k.look[2] - 1.2)).toBeLessThan(0.01);
  });

  it('framings grow with the subject: a Warden is framed from further away', () => {
    const warden: Stance = { ...hero, h: 1.75 * 2.6 };
    for (const kind of ['close', 'low', 'orbit', 'wide'] as Frame['kind'][]) {
      const small = frameShot({ kind, a: 'x' }, hero, null, 0.5);
      const big = frameShot({ kind, a: 'x' }, warden, null, 0.5);
      expect(dist(big.pos, [0, 0, 0]), kind).toBeGreaterThan(dist(small.pos, [0, 0, 0]));
    }
  });

  it('pushes in and pulls out over the shot', () => {
    const f: Frame = { kind: 'close', a: 'hero', move: 'push' };
    expect(frameShot(f, hero, null, 0).pos[2]).toBeGreaterThan(frameShot(f, hero, null, 1).pos[2]);
    const g: Frame = { kind: 'close', a: 'hero', move: 'pull' };
    expect(frameShot(g, hero, null, 0).pos[2]).toBeLessThan(frameShot(g, hero, null, 1).pos[2]);
  });

  it('a reveal rises from behind the subject and ends looking at the target', () => {
    const target: Stance = { x: 0, y: 0, z: 40, yaw: 0, h: 6 };
    const a = frameShot({ kind: 'reveal', a: 'hero', b: 'x' }, hero, target, 0);
    const b = frameShot({ kind: 'reveal', a: 'hero', b: 'x' }, hero, target, 1);
    expect(a.pos[2]).toBeLessThan(0);
    expect(b.pos[1]).toBeGreaterThan(a.pos[1]);
    // It ends looking out toward the target, kept low enough that the hero stays in frame.
    expect(b.look[0]).toBeCloseTo(0);
    expect(b.look[2]).toBeCloseTo(40);
    expect(b.look[1]).toBeLessThanOrEqual(6);
    expect(b.look[1]).toBeGreaterThan(a.look[1] - 0.5);
  });

  it('every framing gives finite numbers', () => {
    for (const kind of ['close', 'ots', 'two', 'wide', 'low', 'reveal', 'orbit', 'aerial', 'track'] as Frame['kind'][]) {
      for (const move of ['still', 'push', 'pull', 'drift'] as const) {
        const k = frameShot({ kind, a: 'a', move }, hero, npc, 0.3);
        expect([...k.pos, ...k.look, k.fov].every(Number.isFinite), `${kind} ${move}`).toBe(true);
      }
    }
  });

  it('helpers', () => {
    expect(yawTo(0, 0, 0, 5)).toBeCloseTo(0);
    expect(yawTo(0, 0, 5, 0)).toBeCloseTo(Math.PI / 2);
    expect(lineSeconds('Hi')).toBe(2.6);
    expect(lineSeconds('x'.repeat(400))).toBe(9);
  });
});
