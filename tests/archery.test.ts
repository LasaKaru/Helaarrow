import { describe, expect, it } from 'vitest';
import { ARCHERY, faceScore, rangesIn } from '../shared/archery';
import { BOARDS, parseSubmit } from '../shared/challenges';
import { ZoneId } from '../shared/terrain';

describe('archery contests', () => {
  it('scores the centre highest and nothing off the face', () => {
    const t = ARCHERY[0].targets[0];
    expect(faceScore(t, 0, 0)).toBe(10);
    expect(faceScore(t, t.w * 0.9, 0)).toBeGreaterThanOrEqual(4);
    expect(faceScore(t, t.w * 2, 0)).toBe(0);
  });

  it('has a range in each eastern zone, each with its own weekly board', () => {
    expect(rangesIn(ZoneId.Yamato).map((r) => r.kind)).toContain('yabusame');
    expect(rangesIn(ZoneId.Joseon).map((r) => r.kind)).toContain('gungdo');
    expect(rangesIn(ZoneId.Anuradhapura).map((r) => r.kind)).toContain('popup');
    for (const r of ARCHERY) {
      expect(BOARDS[r.board].period).toBe('week');
      expect(parseSubmit({ board: r.board, name: 'Archer', hero: 'nila', score: 5 })).not.toBeNull();
      expect(parseSubmit({ board: r.board, name: 'Archer', hero: 'nila', score: BOARDS[r.board].max + 1 })).toBeNull();
    }
  });

  it('puts the gungdo target about 145 m from the shooting line', () => {
    const g = ARCHERY.find((r) => r.kind === 'gungdo')!;
    const d = Math.hypot(g.targets[0].x - g.line![0], g.targets[0].z - g.line![1]);
    expect(d).toBeGreaterThan(140);
    expect(d).toBeLessThan(150);
  });
});
