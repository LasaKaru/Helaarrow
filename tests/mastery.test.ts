import { describe, expect, it } from 'vitest';
import { MASTERY_MAX, MASTERY_THRESHOLDS, MASTERY_TRACKS, inkTrack, isMasteryId, masteryEffects, masteryFraction, masteryRank, masteryTitles, parseMastery } from '../shared/mastery';
import { WEAPON_ORDER } from '../shared/weapons';
import { INKS } from '../shared/inks';

describe('weapon and ink mastery (F25)', () => {
  it('has a track for every weapon and ink', () => {
    expect(MASTERY_TRACKS).toHaveLength(WEAPON_ORDER.length + INKS.length);
    for (const w of WEAPON_ORDER) expect(isMasteryId(w)).toBe(true);
    for (const k of INKS) expect(isMasteryId(inkTrack(k.id))).toBe(true);
    expect(new Set(MASTERY_TRACKS.map((t) => t.title)).size).toBe(MASTERY_TRACKS.length);
  });

  it('ranks up at the thresholds', () => {
    expect(masteryRank(0)).toBe(0);
    expect(masteryRank(MASTERY_THRESHOLDS[0] - 1)).toBe(0);
    expect(masteryRank(MASTERY_THRESHOLDS[0])).toBe(1);
    expect(masteryRank(1e6)).toBe(MASTERY_MAX);
    expect(masteryFraction(MASTERY_THRESHOLDS[0] / 2)).toBeCloseTo(0.5);
    expect(masteryFraction(1e6)).toBe(1);
  });

  it('turns ranks into bonuses for that weapon or ink only', () => {
    const fx = masteryEffects({ kastane: MASTERY_THRESHOLDS[2], 'ink-crimson': 1e6 });
    expect(fx.weapon.kastane).toBeCloseTo(1.09);
    expect(fx.weaponCrit.kastane).toBeCloseTo(0.03);
    expect(fx.weapon.bow).toBe(1);
    expect(fx.ink[1]).toBeCloseTo(1.15);
    expect(fx.inkCost[1]).toBeCloseTo(0.75);
    expect(fx.ink[0]).toBe(1);
    expect(masteryTitles({ 'ink-crimson': 1e6 })).toEqual(['Crimson Hand']);
  });

  it('cleans stored records', () => {
    expect(parseMastery({ bow: 12.7, nope: 5, gada: -3, vel: 'x', 'ink-azure': 4 })).toEqual({ bow: 12, 'ink-azure': 4 });
    expect(parseMastery(null)).toEqual({});
  });
});
