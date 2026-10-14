import { describe, expect, it } from 'vitest';
import { RIVAL, newRival, parseRival, rivalBeaten, rivalStats, rivalWon } from '../shared/rival';

describe('rival archer (F31)', () => {
  it('ranks up and adapts to how she was beaten', () => {
    let s = newRival();
    s = rivalBeaten(s, 'arrow');
    expect(s.rank).toBe(2);
    expect(s.traits).toEqual(['warded']);
    s = rivalBeaten(s, 'blade');
    expect(s.traits).toEqual(['warded', 'wary']);
    expect(rivalStats(s).hp).toBeGreaterThan(rivalStats(newRival()).hp);
    expect(rivalStats(s).escorts).toBeGreaterThan(0);
  });

  it('grows proud when she wins, and ends after the final duel', () => {
    let s = rivalWon(newRival());
    expect(s.wins).toBe(1);
    expect(s.traits).toContain('proud');
    for (let i = 0; i < RIVAL.maxRank - 1; i++) s = rivalBeaten(s, 'arrow');
    expect(s.rank).toBe(RIVAL.maxRank);
    expect(s.done).toBe(false);
    s = rivalBeaten(s, 'arrow');
    expect(s.done).toBe(true);
  });

  it('cleans stored state', () => {
    expect(parseRival({ rank: 99, wins: -3, traits: ['wary', 'bogus', 'wary'], done: 'yes' })).toEqual({ rank: RIVAL.maxRank, wins: 0, losses: 0, traits: ['wary'], done: false });
  });
});
