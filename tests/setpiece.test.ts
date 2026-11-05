import { describe, expect, it } from 'vitest';
import { ARENA_TEXT, FINISH_AT, SET_PIECES, WEAK_TEXT, arenaFor, finisherLands, phaseOf, ringRadius, setPieceFor, weakMultiplier, weakPointFor } from '../shared/setpiece';
import { ZoneId } from '../shared/terrain';
import { PHASE_LINES } from '../src/ai/Boss';

// D2: Warden set pieces — weak points, the arena turning, the finishing blow.

describe('Warden set pieces (D2)', () => {
  it('every Warden has three weak points (each different), two arena turns and a finale', () => {
    for (const z of Object.keys(PHASE_LINES).map(Number)) {
      const sp = SET_PIECES[z as ZoneId];
      expect(sp, String(z)).toBeDefined();
      expect(new Set(sp.weak).size).toBe(3);
      expect(sp.arena.length).toBe(2);
      expect(sp.finale.length).toBeGreaterThan(20);
      for (const w of sp.weak) expect(WEAK_TEXT[w]).toBeDefined();
      for (const a of sp.arena) expect(ARENA_TEXT[a]).toBeDefined();
    }
    expect(setPieceFor(999)).toBe(SET_PIECES[ZoneId.Meadows]);
  });

  it('phases follow health, and the arena only turns from phase two', () => {
    expect(phaseOf(0.9)).toBe(1);
    expect(phaseOf(0.5)).toBe(2);
    expect(phaseOf(0.1)).toBe(3);
    expect(arenaFor(ZoneId.Meadows, 1)).toBeNull();
    expect(arenaFor(ZoneId.Meadows, 2)).toBe('flood');
    expect(arenaFor(ZoneId.Meadows, 3)).toBe('ring');
    expect(weakPointFor(ZoneId.Meadows, 1)).toBe('head');
    expect(weakPointFor(ZoneId.Meadows, 3)).toBe('core');
  });

  it('rewards hitting the weak point and blunts everything else', () => {
    const base = { head: false, fromBehind: false, exposed: false };
    expect(weakMultiplier('head', { ...base, head: true })).toBeGreaterThan(1);
    expect(weakMultiplier('head', base)).toBeLessThan(1);
    expect(weakMultiplier('back', { ...base, fromBehind: true })).toBe(2);
    expect(weakMultiplier('back', { ...base, head: true })).toBeLessThan(1);
    expect(weakMultiplier('core', { ...base, exposed: true })).toBeGreaterThan(2);
    expect(weakMultiplier('core', base)).toBeLessThan(1);
  });

  it('only a headshot or a blade finishes a kneeling Warden; the ring of fire closes to a duelling circle', () => {
    expect(finisherLands(true, 0)).toBe(true);
    expect(finisherLands(false, 9)).toBe(true);
    expect(finisherLands(false, 1)).toBe(false);
    expect(FINISH_AT).toBeLessThan(0.12);
    expect(ringRadius(0)).toBe(34);
    expect(ringRadius(100)).toBe(16);
  });
});
