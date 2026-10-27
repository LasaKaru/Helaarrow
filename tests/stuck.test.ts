import { describe, expect, it } from 'vitest';
import { STUCK, SafeTrail, StuckWatch, spiral, type HeroSample } from '../shared/stuck';

const hero = (o: Partial<HeroSample>): HeroSample => ({ x: 0, y: 0, z: 0, ground: 0, grounded: true, input: 0, special: false, cave: false, ...o });

describe('stuck guard (H4)', () => {
  it('keeps a spaced trail of safe spots and picks the newest free one away from here', () => {
    const t = new SafeTrail(4, 5);
    for (let i = 0; i < 40; i++) t.offer(i, 0, 0, i);
    expect(t.points.length).toBe(5);
    expect(t.points.every((p, i, a) => i === 0 || p.x - a[i - 1].x >= 4)).toBe(true);
    const last = t.points[t.points.length - 1];
    // Standing on the newest point: it is too close, the one before is picked.
    expect(t.pick(last.x, 0, () => true)!.x).toBeLessThan(last.x);
    // A point that is no longer free is skipped.
    const blocked = t.points[t.points.length - 2].x;
    expect(t.pick(last.x, 0, (p) => p.x !== blocked)!.x).toBeLessThan(blocked);
    expect(t.pick(0, 0, () => false)).toBeNull();
  });

  it('spots a broken position, falling through the ground and leaving the land at once', () => {
    const w = new StuckWatch(480);
    expect(w.tick(0.016, hero({ x: NaN }))).toBe('broken');
    expect(w.tick(0.016, hero({ y: -10, ground: 0 }))).toBe('fell-out');
    // Under the surface inside a cave is fine.
    expect(w.tick(0.016, hero({ y: -10, ground: 0, cave: true }))).toBe('ok');
    expect(w.tick(0.016, hero({ x: 600 }))).toBe('fell-out');
  });

  it('calls an endless fall, but not crow flight or a glide', () => {
    const w = new StuckWatch(480);
    let v = 'ok';
    for (let t = 0; t < STUCK.airborne + 1 && v === 'ok'; t += 0.1) v = w.tick(0.1, hero({ grounded: false, y: 50 }));
    expect(v).toBe('falling');
    const crow = new StuckWatch(480);
    for (let t = 0; t < 30; t += 0.1) expect(crow.tick(0.1, hero({ grounded: false, y: 50, special: true }))).toBe('ok');
  });

  it('hints once when pushing into a wall without moving', () => {
    const w = new StuckWatch(480);
    const seen: string[] = [];
    for (let t = 0; t < STUCK.wedged * 3; t += 0.1) seen.push(w.tick(0.1, hero({ input: 1 })));
    expect(seen.filter((s) => s === 'wedged').length).toBe(1);
    // Walking freely never hints.
    const free = new StuckWatch(480);
    for (let t = 0; t < 30; t += 0.1) expect(free.tick(0.1, hero({ input: 1, x: t * 5 }))).toBe('ok');
  });

  it('searches outward, nearest first', () => {
    const pts = [...spiral(10, 10, 6, 2)];
    expect(pts[0]).toEqual([10, 10]);
    const d = pts.map(([x, z]) => Math.hypot(x - 10, z - 10));
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 1e-9);
    expect(Math.max(...d)).toBeCloseTo(6);
  });
});
