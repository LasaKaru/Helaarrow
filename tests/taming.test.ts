import { describe, expect, it } from 'vitest';
import { COATS, HERDS, NEW_BUCK, TAME, buckStep, decodeTamed, herdCoat, isTamedId, mountName, parseStable, tamedId, type Buck } from '../shared/taming';
import { ZoneId, PLAY_RADIUS } from '../shared/terrain';

describe('taming mounts (G13)', () => {
  it('has herds in most lands, inside the play area', () => {
    const zones = Object.keys(HERDS).map(Number) as ZoneId[];
    expect(zones.length).toBeGreaterThanOrEqual(10);
    for (const z of zones) for (const [kind, x, zz, n] of HERDS[z]!) {
      expect(['horse', 'elephant']).toContain(kind);
      expect(Math.hypot(x, zz)).toBeLessThan(PLAY_RADIUS - 40);
      expect(n).toBeGreaterThan(0);
    }
  });

  it('gives every herd member a stable coat, rare coats rarely', () => {
    expect(herdCoat('horse', ZoneId.Meadows, 0, 2)).toEqual(herdCoat('horse', ZoneId.Meadows, 0, 2));
    let white = 0;
    for (let i = 0; i < 2000; i++) if (herdCoat('horse', i % 12, i, i * 7).name === 'white') white++;
    expect(white).toBeGreaterThan(0);
    expect(white).toBeLessThan(2000 * 0.08);
    for (const c of COATS.elephant) expect(c[1]).toBeLessThanOrEqual(0xffffff);
  });

  it('throws you if you never lean, and is ridden out by leaning against it', () => {
    const ride = (lean: (b: Buck) => number, seed: number): string => {
      let b = { ...NEW_BUCK };
      let r = seed;
      for (let i = 0; i < 60 * 20; i++) {
        r = (r * 16807) % 2147483647;
        const s = buckStep(b, 'horse', lean(b), 1 / 60, r / 2147483647);
        b = s.b;
        if (s.result !== 'riding') return s.result;
      }
      return 'riding';
    };
    let thrown = 0, tamed = 0;
    for (let k = 1; k <= 20; k++) {
      if (ride(() => 0, k * 7919) === 'thrown') thrown++;
      // A decent rider leans against the drift and its speed.
      if (ride((b) => Math.max(-1, Math.min(1, b.balance * 2.5 + b.vel * 0.8)), k * 7919) === 'tamed') tamed++;
    }
    expect(thrown).toBeGreaterThanOrEqual(15);
    expect(tamed).toBeGreaterThanOrEqual(15);
  });

  it('elephants take longer to break in', () => {
    expect(TAME.ride.elephant).toBeGreaterThan(TAME.ride.horse);
    expect(TAME.soothe.elephant).toBeGreaterThan(TAME.soothe.horse);
  });

  it('names mounts without repeats', () => {
    const taken: string[] = [];
    for (let i = 0; i < 14; i++) taken.push(mountName('horse', 3, taken));
    expect(new Set(taken).size).toBe(14);
  });

  it('encodes owner, kind and coat in the vehicle id', () => {
    const a = tamedId('p1', 'horse', 0x6a4024), b = tamedId('p2', 'horse', 0x6a4024), e = tamedId('p1', 'elephant', 0xe8dcd0);
    expect(a).not.toBe(b);
    expect(isTamedId(a)).toBe(true);
    expect(isTamedId(12)).toBe(false);
    expect(Number.isSafeInteger(e)).toBe(true);
    expect(decodeTamed(a)).toEqual({ kind: 'horse', color: 0x6a4024 });
    expect(decodeTamed(e)).toEqual({ kind: 'elephant', color: 0xe8dcd0 });
    expect(decodeTamed(5)).toBeNull();
  });

  it('cleans a saved stable', () => {
    const s = parseStable([{ kind: 'horse', color: 0x123456, coat: 'bay', name: 'Gale', from: 4 }, { kind: 'dragon', color: 1 }, null, { kind: 'elephant', color: 'x' }, { kind: 'elephant', color: 99, name: '' }]);
    expect(s).toEqual([{ kind: 'horse', color: 0x123456, coat: 'bay', name: 'Gale', from: 4 }, { kind: 'elephant', color: 99, coat: 'grey', name: 'Elephant', from: 0 }]);
    expect(parseStable('nope')).toEqual([]);
    expect(parseStable(Array.from({ length: 9 }, () => ({ kind: 'horse', color: 1 }))).length).toBe(TAME.foals);
    expect(parseStable([{ kind: 'horse', color: 1, stats: [0, 12, 4.6], gear: 'barding', trained: 3.5 }])[0]).toMatchObject({ stats: [1, 10, 5], gear: 'barding', trained: 3 });
  });
});
