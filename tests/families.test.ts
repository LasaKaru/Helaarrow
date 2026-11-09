import { describe, expect, it } from 'vitest';
import { FAMILIES, FAMILY_TUNING, familyFor, familyName } from '../shared/families';
import { ZoneId } from '../shared/terrain';
import { EnemyKind } from '../shared/rules';
import { CODEX } from '../shared/codex';

describe('eastern enemy families (F26)', () => {
  it('gives each eastern zone one family and leaves Lanka to the Sanni', () => {
    for (const z of [ZoneId.Yamato, ZoneId.Joseon, ZoneId.SilkRoad, ZoneId.Angkor, ZoneId.Himalaya, ZoneId.Bagan, ZoneId.China, ZoneId.Rus, ZoneId.Amazon, ZoneId.Rhine, ZoneId.Anatolia]) expect(familyFor(z)).not.toBeNull();
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Anuradhapura, ZoneId.Margin, ZoneId.Lankapura, ZoneId.Kandy, ZoneId.Yala]) expect(familyFor(z)).toBeNull();
    expect(new Set(FAMILIES.map((f) => f.zone)).size).toBe(FAMILIES.length);
    expect(new Set(FAMILIES.map((f) => f.trait)).size).toBe(FAMILIES.length);
  });

  it('names grunts, brutes and throwers but not Wardens', () => {
    const oni = familyFor(ZoneId.Yamato)!;
    expect(familyName(oni, EnemyKind.Brute)).toBe('Aka-oni');
    expect(familyName(oni, EnemyKind.Warden)).toBeNull();
  });

  it('gives the five newest lands their own folk demons (X5)', () => {
    expect(familyFor(ZoneId.China)!.trait).toBe('undying');
    expect(familyFor(ZoneId.Rus)!.trait).toBe('regrow');
    expect(familyFor(ZoneId.Amazon)!.trait).toBe('venom');
    expect(familyFor(ZoneId.Rhine)!.trait).toBe('blastpowder');
    expect(familyFor(ZoneId.Anatolia)!.trait).toBe('colossal');
    expect(familyName(familyFor(ZoneId.Rus)!, EnemyKind.Thrower)).toBe('Kikimora');
    expect(FAMILY_TUNING.undyingHp).toBeGreaterThan(0);
    expect(FAMILY_TUNING.undyingHp).toBeLessThan(1);
    expect(FAMILY_TUNING.colossal).toBeGreaterThan(1);
    expect(FAMILY_TUNING.venom * FAMILY_TUNING.venomTicks).toBeGreaterThan(10);
  });

  it('has a codex entry per family', () => {
    for (const f of FAMILIES) expect(CODEX.some((c) => c.id === `family-${f.id}`)).toBe(true);
  });
});
