import { describe, expect, it } from 'vitest';
import { SCRIBES_TEST, UNBOUND_SHIFT, bossPhaseCount, phaseFor, remixSpawn, spawnSeed, unboundWeakPoint } from '../shared/remix';
import { EnemyKind } from '../shared/rules';

describe('New Game+ remix (L2)', () => {
  it('leaves the first playthrough and every Warden alone', () => {
    expect(remixSpawn(EnemyKind.Grunt, 0, 123)).toEqual({ kind: EnemyKind.Grunt, dx: 0, dz: 0, escorts: [] });
    for (let s = 0; s < 50; s++) expect(remixSpawn(EnemyKind.Warden, 3, s).kind).toBe(EnemyKind.Warden);
  });

  it('is the same on a retry and different next cycle', () => {
    const a = remixSpawn(EnemyKind.Grunt, 1, spawnSeed(1, 100, -40, 3));
    const b = remixSpawn(EnemyKind.Grunt, 1, spawnSeed(1, 100, -40, 3));
    expect(a).toEqual(b);
    const differs = [...Array(30).keys()].some((n) => JSON.stringify(remixSpawn(EnemyKind.Grunt, 1, spawnSeed(1, 100, -40, n))) !== JSON.stringify(remixSpawn(EnemyKind.Grunt, 2, spawnSeed(2, 100, -40, n))));
    expect(differs).toBe(true);
  });

  it('changes more of the horde each cycle, stays near the planned spot, and adds escorts from NG+2', () => {
    const share = (ng: number): number => {
      let changed = 0;
      for (let s = 0; s < 2000; s++) if (remixSpawn(EnemyKind.Grunt, ng, spawnSeed(ng, s, s * 3, s)).kind !== EnemyKind.Grunt) changed++;
      return changed / 2000;
    };
    expect(share(1)).toBeGreaterThan(0.25);
    expect(share(3)).toBeGreaterThan(share(1));
    expect(share(9)).toBeLessThanOrEqual(0.6);
    let escorts1 = 0, escorts3 = 0;
    for (let s = 0; s < 500; s++) {
      const r = remixSpawn(EnemyKind.Grunt, 1, s);
      expect(Math.hypot(r.dx, r.dz)).toBeLessThanOrEqual(5.01);
      escorts1 += remixSpawn(EnemyKind.Grunt, 1, s).escorts.length;
      escorts3 += remixSpawn(EnemyKind.Grunt, 3, s).escorts.length;
    }
    expect(escorts1).toBe(0);
    expect(escorts3).toBeGreaterThan(50);
  });

  it('gives Wardens a fourth phase in New Game+', () => {
    expect(bossPhaseCount(0)).toBe(3);
    expect(bossPhaseCount(1)).toBe(4);
    expect(phaseFor(0.2, 0)).toBe(3);
    expect(phaseFor(0.2, 1)).toBe(4);
    expect(phaseFor(0.6, 1)).toBe(2);
    expect(unboundWeakPoint(0)).toBe('head');
    expect(unboundWeakPoint(UNBOUND_SHIFT + 0.1)).toBe('back');
    expect(unboundWeakPoint(UNBOUND_SHIFT * 2 + 0.1)).toBe('core');
    expect(unboundWeakPoint(UNBOUND_SHIFT * 3 + 0.1)).toBe('head');
  });

  it('the Scribe’s Test is harder and pays more', () => {
    expect(SCRIBES_TEST.enemyDamage).toBeGreaterThan(1);
    expect(SCRIBES_TEST.perfectWindow).toBeLessThan(1);
    expect(SCRIBES_TEST.reward).toBeGreaterThan(1);
  });
});
