import { describe, expect, it } from 'vitest';
import { MORALE, MORALE_BASE, QUESTION, YIELD_CHANCE, broken, givesCloak, moraleAfter, moraleRally, questionOutcome, torchLit, yields } from '../shared/morale';
import { FACTION_IDS } from '../shared/factions';

describe('human morale (X3)', () => {
  it('falls when friends and captains drop and when badly hurt, and stays in range', () => {
    expect(moraleAfter(0.8, 'ally-down')).toBeCloseTo(0.8 - MORALE.allyDown);
    expect(moraleAfter(0.8, 'captain-down')).toBeCloseTo(0.8 - MORALE.captainDown);
    expect(moraleAfter(0.1, 'captain-down')).toBe(0);
    expect(MORALE.captainDown).toBeGreaterThan(MORALE.allyDown);
  });

  it('a captain steadies a band back up to where it started, no further', () => {
    expect(moraleRally(0.3, 1, 0.8)).toBeCloseTo(0.3 + MORALE.rally);
    expect(moraleRally(0.79, 10, 0.8)).toBe(0.8);
  });

  it('outlaws break and kneel more readily than fanatics; captains and hounds never break', () => {
    expect(MORALE_BASE.bandits).toBeLessThan(MORALE_BASE.redquill);
    expect(YIELD_CHANCE.bandits).toBeGreaterThan(YIELD_CHANCE.redquill);
    expect(broken(0.1, 'blade')).toBe(true);
    expect(broken(0.1, 'captain')).toBe(false);
    expect(broken(0.1, 'hound')).toBe(false);
    expect(broken(0.5, 'blade')).toBe(false);
    for (const f of FACTION_IDS) {
      expect(yields(f, 0)).toBe(true);
      expect(yields(f, 0.999)).toBe(false);
      // Losing a captain and two friends breaks any faction that started steady.
      expect(broken(moraleAfter(moraleAfter(moraleAfter(MORALE_BASE[f], 'captain-down'), 'ally-down'), 'hurt'), 'blade')).toBe(MORALE_BASE[f] - MORALE.captainDown - MORALE.allyDown - MORALE.hurt < MORALE.breakAt);
    }
  });

  it('questioning hands over a purse, the next camp, and an outlaw’s cloak', () => {
    for (let s = 0; s < 30; s++) {
      const q = questionOutcome('bandits', s);
      expect(q.shards).toBeGreaterThanOrEqual(QUESTION.purse[0]);
      expect(q.shards).toBeLessThanOrEqual(QUESTION.purse[1]);
      expect(q.reveal).toBe(true);
    }
    expect(questionOutcome('bandits', 3).cloak).toBe(true);
    expect(questionOutcome('redquill', 3).cloak).toBe(false);
    expect(givesCloak('poachers')).toBe(true);
    expect(questionOutcome('mercs', 7)).toEqual(questionOutcome('mercs', 7));
  });

  it('sentries light torches after dark (not riders or hounds)', () => {
    expect(torchLit(0.2, 'blade')).toBe(false);
    expect(torchLit(0.7, 'blade')).toBe(true);
    expect(torchLit(0.7, 'hound')).toBe(false);
    expect(torchLit(0.7, 'rider')).toBe(false);
  });
});
