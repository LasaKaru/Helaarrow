import { describe, expect, it } from 'vitest';
import { assignTargets, band, canStrike, disguiseSeed, hunterOf, killValue, newWanted, parseWanted, ranking, scoreKill, stepWanted, syncRoster, WANTED_POINTS, WANTED_TIME } from '../shared/wanted';

const seq = (...v: number[]): (() => number) => { let i = 0; return () => v[i++ % v.length]; };

describe('Wanted', () => {
  it('hands out one ring: one target and one hunter each', () => {
    const w = newWanted();
    const ids = ['a', 'b', 'c', 'd'];
    assignTargets(w, ids, seq(0.3, 0.7, 0.1));
    expect(Object.keys(w.targets).sort()).toEqual(ids);
    expect(new Set(Object.values(w.targets)).size).toBe(4);
    for (const id of ids) {
      expect(w.targets[id]).not.toBe(id);
      expect(hunterOf(w, id)).not.toBeNull();
    }
    // Following the ring visits everyone once.
    const seen = new Set<string>();
    let at = 'a';
    for (let i = 0; i < 4; i++) { seen.add(at); at = w.targets[at]; }
    expect(seen.size).toBe(4);
    expect(at).toBe('a');
  });

  it('two archers hunt each other; one alone has no contract', () => {
    const w = newWanted();
    assignTargets(w, ['a', 'b']);
    expect(w.targets).toEqual({ a: 'b', b: 'a' });
    assignTargets(w, ['a']);
    expect(w.targets).toEqual({});
  });

  it('only contract pairs can strike each other', () => {
    const w = newWanted();
    w.targets = { a: 'b', b: 'c', c: 'a' };
    expect(canStrike(w, 'a', 'b')).toBe(true);
    expect(canStrike(w, 'b', 'a')).toBe(true); // the target fights back
    w.targets = { a: 'b', b: 'c', c: 'd', d: 'a' };
    expect(canStrike(w, 'a', 'c')).toBe(false);
  });

  it('scores contracts, incognito bonuses and stuns, then redraws', () => {
    const w = newWanted();
    const ids = ['a', 'b', 'c'];
    w.targets = { a: 'b', b: 'c', c: 'a' };
    expect(killValue(w, 'a', 'b', 'melee', true)).toEqual({ kind: 'contract', points: WANTED_POINTS.melee + WANTED_POINTS.incognito });
    expect(killValue(w, 'b', 'a', 'arrow', false)).toEqual({ kind: 'stun', points: WANTED_POINTS.stun });
    const round = w.round;
    scoreKill(w, 'a', 'b', 'arrow', false, ids);
    expect(w.scores.a).toBe(WANTED_POINTS.arrow);
    expect(w.round).toBe(round + 1);
    w.targets = { a: 'b', b: 'c', c: 'a' };
    expect(scoreKill(w, 'a', 'c', 'melee', false, ids)).toEqual({ kind: 'stun', points: WANTED_POINTS.stun });
  });

  it('repairs the ring when people join or leave', () => {
    const w = newWanted();
    assignTargets(w, ['a', 'b', 'c']);
    expect(syncRoster(w, ['a', 'b', 'c'])).toBe(false);
    expect(syncRoster(w, ['a', 'b', 'c', 'd'])).toBe(true);
    expect(Object.keys(w.targets)).toHaveLength(4);
    expect(syncRoster(w, ['a', 'c'])).toBe(true);
    expect(w.targets).toEqual({ a: 'c', c: 'a' });
  });

  it('ends on time with the best score (ties are a draw)', () => {
    const w = newWanted();
    w.scores = { a: 500, b: 800 };
    expect(stepWanted(w, WANTED_TIME - 1)).toBe(false);
    expect(stepWanted(w, 2)).toBe(true);
    expect(w.winner).toBe('b');
    expect(ranking(w)[0]).toEqual(['b', 800]);
    const t = newWanted();
    t.scores = { a: 5, b: 5 };
    stepWanted(t, WANTED_TIME);
    expect(t.winner).toBe('-');
    expect(canStrike(w, 'a', 'b')).toBe(false);
  });

  it('bands, disguise seeds and snapshot validation', () => {
    expect(band(10)).toBe('here');
    expect(band(50)).toBe('near');
    expect(band(500)).toBe('far');
    expect(disguiseSeed('abc')).toBe(disguiseSeed('abc'));
    expect(disguiseSeed('abc')).not.toBe(disguiseSeed('abd'));
    expect(parseWanted({ targets: { a: 'b' }, scores: { a: 1, b: 'x' }, time: 9e9, winner: '', round: 2 })).toEqual({ targets: { a: 'b' }, scores: { a: 1 }, time: WANTED_TIME, winner: '', round: 2 });
    expect(parseWanted({ time: 'x' })).toBeNull();
  });
});
