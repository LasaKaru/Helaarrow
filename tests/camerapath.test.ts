import { describe, expect, it } from 'vitest';
import { PRESETS, catmull, decodePath, duration, ease, encodePath, preset, sample, type CamKey } from '../shared/camerapath';

const k = (x: number, dur = 2): CamKey => ({ pos: [x, 5, 0], target: [x, 0, 10], fov: 40 + x, roll: 0, dur, ease: 'linear' });

describe('trailer camera paths', () => {
  it('eases stay in range and hit the ends', () => {
    for (const e of ['linear', 'smooth', 'in', 'out'] as const) {
      expect(ease(e, 0)).toBe(0);
      expect(ease(e, 1)).toBe(1);
      expect(ease(e, 2)).toBe(1);
    }
    expect(ease('smooth', 0.5)).toBeCloseTo(0.5);
    expect(catmull(0, 1, 2, 3, 0.5)).toBeCloseTo(1.5);
  });

  it('samples pass through every key and clamp at the ends', () => {
    const keys = [k(0), k(10), k(20, 4), k(30)];
    expect(duration(keys)).toBe(8);
    expect(sample(keys, 0)!.pos[0]).toBeCloseTo(0);
    expect(sample(keys, 2)!.pos[0]).toBeCloseTo(10);
    expect(sample(keys, 4)!.pos[0]).toBeCloseTo(20);
    expect(sample(keys, 99)!.pos[0]).toBeCloseTo(30);
    expect(sample(keys, 99)!.fov).toBeCloseTo(70);
    expect(sample(keys, 6)!.seg).toBe(2);
    expect(sample([], 1)).toBeNull();
    expect(sample([k(3)], 5)!.pos[0]).toBe(3);
  });

  it('codes round-trip and reject junk', () => {
    const keys = [k(1.23), { ...k(-4), ease: 'smooth' as const, roll: 0.2 }];
    const back = decodePath(encodePath(keys))!;
    expect(back).toHaveLength(2);
    expect(back[0].pos[0]).toBeCloseTo(1.2);
    expect(back[1].ease).toBe('smooth');
    expect(back[1].roll).toBeCloseTo(0.2);
    expect(decodePath('nope')).toBeNull();
    expect(decodePath('HLC1.' + Buffer.from('[[1,2]]').toString('base64'))).toBeNull();
    expect(decodePath('HLC1.' + Buffer.from(JSON.stringify([[1e9, 0, 0, 0, 0, 0, 50, 0, 1, 0]])).toString('base64'))).toBeNull();
  });

  it('presets build valid paths above the ground', () => {
    const zone = { spawn: [0, 0] as [number, number], sites: [[50, 0], [0, 80]] as [number, number][], boss: [-60, 40] as [number, number], pois: [['Rock', 10, 10]] as [string, number, number][], height: () => 3 };
    for (const p of PRESETS) {
      const keys = preset(p.id, zone, [0, 3, 0]);
      expect(keys.length, p.id).toBeGreaterThanOrEqual(2);
      expect(duration(keys)).toBeGreaterThan(3);
      for (const key of keys) expect(key.pos[1]).toBeGreaterThan(3);
    }
  });

  it('sweeps a secret city from outside the walls to its tower', () => {
    const zone = { spawn: [0, 0] as [number, number], sites: [], boss: [0, 0] as [number, number], pois: [], height: () => 2, city: { x: 200, z: -200, r: 60, landmark: [230, 22, -170] as [number, number, number] } };
    const keys = preset('city', zone, [0, 3, 0]);
    expect(keys.length).toBeGreaterThanOrEqual(5);
    expect(Math.hypot(keys[0].pos[0] - 200, keys[0].pos[2] + 200)).toBeGreaterThan(60);
    expect(keys.some((k) => k.target[1] >= 22)).toBe(true);
    for (const key of keys) expect(key.pos[1]).toBeGreaterThan(2);
  });
});
