import { describe, expect, it } from 'vitest';
import { DOCTRINES, PACK_READY, assignSlots, coverScore, doctrineFor, flankSlots, leadAim, shouldRetreat, wrap } from '../shared/squad';
import { FAMILIES } from '../shared/families';

// D1: squad tactics — flanking, packs, shield walls, retreat, cover and leading shots.

describe('doctrines (D1)', () => {
  it('every enemy family fights its own way; Sanni Yakshas are the default warband', () => {
    for (const f of FAMILIES) expect(DOCTRINES[f.id], f.id).toBeDefined();
    expect(doctrineFor(null).id).toBe('sanni');
    expect(doctrineFor('nope').id).toBe('sanni');
    const styles = new Set(Object.values(DOCTRINES).map((d) => d.advance));
    expect(styles.size).toBeGreaterThanOrEqual(6);
  });

  it('berserkers and shield walls never fall back; berserkers crowd in three at a time', () => {
    expect(DOCTRINES.oni.retreatAt).toBe(0);
    expect(DOCTRINES.bilu.retreatAt).toBe(0);
    expect(DOCTRINES.oni.attackers).toBe(3);
    expect(DOCTRINES.bilu.flank).toBe(0);
  });
});

describe('flanking slots (D1)', () => {
  it('goes for the sides first, or the back first for those that hunt that way', () => {
    const sides = flankSlots(2, DOCTRINES.sanni);
    expect(Math.abs(sides[0])).toBeGreaterThan(1);
    expect(Math.sign(sides[0])).not.toBe(Math.sign(sides[1]));
    expect(flankSlots(1, DOCTRINES.dokkaebi)[0]).toBeCloseTo(Math.PI);
  });

  it('a shield wall stays abreast, in front', () => {
    for (const a of flankSlots(5, DOCTRINES.bilu)) expect(Math.abs(a)).toBeLessThan(1.2);
  });

  it('gives each member the slot nearest it, no one crossing over', () => {
    const slots = [1.4, -1.4];
    expect(assignSlots([-1.2, 1.1], slots)).toEqual([1, 0]);
    expect(assignSlots([0.2, 0.3, 0.1], slots).filter((x) => x >= 0).length).toBe(2);
    expect(wrap(3 * Math.PI)).toBeCloseTo(Math.PI);
  });
});

describe('leading shots (D1)', () => {
  it('aims ahead of a running target by its speed times the flight time', () => {
    const flight = (d: number): number => d / 16;
    const aim = leadAim({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 20 }, { x: 5, y: 0, z: 0 }, flight);
    expect(aim.x).toBeGreaterThan(5);
    expect(aim.x).toBeLessThan(8);
    expect(aim.z).toBe(20);
    // A still target is aimed at directly; less skill leads less.
    expect(leadAim({ x: 0, y: 0, z: 0 }, { x: 3, y: 1, z: 9 }, { x: 0, y: 0, z: 0 }, flight)).toEqual({ x: 3, y: 1, z: 9 });
    expect(leadAim({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 20 }, { x: 5, y: 0, z: 0 }, flight, 0.5).x).toBeLessThan(aim.x);
  });
});

describe('falling back and cover (D1)', () => {
  it('the badly hurt regroup once; brutes and berserkers never do', () => {
    expect(shouldRetreat(0.2, DOCTRINES.sanni, false, false)).toBe(true);
    expect(shouldRetreat(0.2, DOCTRINES.sanni, false, true)).toBe(false);
    expect(shouldRetreat(0.2, DOCTRINES.sanni, true, false)).toBe(false);
    expect(shouldRetreat(0.1, DOCTRINES.oni, false, false)).toBe(false);
    expect(shouldRetreat(0.6, DOCTRINES.migoi, false, false)).toBe(false);
  });

  it('prefers hidden spots at throwing range, close by', () => {
    expect(coverScore(20, true, 4)).toBeGreaterThan(coverScore(20, false, 4));
    expect(coverScore(20, true, 4)).toBeGreaterThan(coverScore(8, true, 4));
    expect(coverScore(20, true, 4)).toBeGreaterThan(coverScore(20, true, 30));
    expect(PACK_READY).toBeGreaterThanOrEqual(2);
  });
});
