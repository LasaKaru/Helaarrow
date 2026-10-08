import { describe, expect, it } from 'vitest';
import { WAR_TARGET, assignTeam, isWarOver, newWar, owner, parseWar, scoreKill, stepWar } from './warHelpers';

describe('banner war', () => {
  it('balances teams as archers join', () => {
    const w = newWar(3);
    expect(['a', 'b', 'c', 'd'].map((id) => assignTeam(w, id))).toEqual([0, 1, 0, 1]);
    expect(assignTeam(w, 'a')).toBe(0);
  });

  it('captures a site with more archers and scores while held', () => {
    const w = newWar(3);
    let flips: { site: number; team: number }[] = [];
    for (let i = 0; i < 60 && !flips.length; i++) flips = stepWar(w, [[1, 0], [0, 0], [1, 1]], 0.1);
    expect(flips).toEqual([{ site: 0, team: 0 }]);
    expect(owner(w.sites[0])).toBe(0);
    expect(owner(w.sites[2])).toBe(-1);
    const before = w.score[0];
    stepWar(w, [[0, 0], [0, 0], [0, 0]], 10);
    expect(w.score[0] - before).toBeCloseTo(10);
  });

  it('kills score, and the war ends at the target', () => {
    const w = newWar(1);
    assignTeam(w, 'x');
    assignTeam(w, 'y');
    scoreKill(w, 'y');
    expect(w.score[1]).toBe(5);
    w.score[1] = WAR_TARGET;
    stepWar(w, [[0, 0]], 0.1);
    expect(isWarOver(w)).toBe(true);
    expect(w.winner).toBe(1);
  });

  it('validates snapshots', () => {
    expect(parseWar({ score: [1, 2], sites: [0.5, -3], time: 10, winner: -1, teams: { a: 0, b: 7 } })).toEqual({ score: [1, 2], sites: [0.5, -1], time: 10, winner: -1, teams: { a: 0 } });
    expect(parseWar({ score: [1], sites: [], time: 1, winner: -1 })).toBeNull();
  });
});
