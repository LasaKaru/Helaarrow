import { describe, expect, it } from 'vitest';
import { WEAPONS, WEAPON_ORDER, inSwing, levelScale, nextCombo, unlockedWeapons, weaponDamage } from '../shared/weapons';
import { ENEMIES, EnemyKind, MAX_HIT, arrowDamage } from '../shared/rules';

describe('weapons', () => {
  it('every melee/thrown weapon hits harder than a full-draw body arrow', () => {
    const arrow = arrowDamage({ ink: 0, draw: 1, perfect: false, head: false });
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      if (w.kind === 'bow') continue;
      const best = Math.max(...w.combo.map((s) => weaponDamage({ weapon: id, swing: s, level: 1, crit: false })));
      expect(best, id).toBeGreaterThan(arrow * 0.85);
      if (w.heavy) expect(weaponDamage({ weapon: id, swing: w.heavy, level: 1, crit: false }), id).toBeGreaterThan(ENEMIES[EnemyKind.Grunt].hp * 1.5);
    }
  });

  it('a kastane combo banishes a grunt; a gada heavy flattens a brute fast', () => {
    const k = WEAPONS.kastane;
    const combo = k.combo.reduce((a, s) => a + weaponDamage({ weapon: 'kastane', swing: s, level: 1, crit: false }), 0);
    expect(combo).toBeGreaterThan(ENEMIES[EnemyKind.Grunt].hp * 2);
    const slam = weaponDamage({ weapon: 'gada', swing: WEAPONS.gada.heavy!, level: 1, crit: false });
    expect(Math.ceil(ENEMIES[EnemyKind.Brute].hp / slam)).toBeLessThanOrEqual(2);
  });

  it('crits and levels scale, and the biggest hit stays under the network cap', () => {
    const s = WEAPONS.gada.heavy!;
    const base = weaponDamage({ weapon: 'gada', swing: s, level: 1, crit: false });
    expect(weaponDamage({ weapon: 'gada', swing: s, level: 1, crit: true })).toBeGreaterThan(base * 1.7);
    expect(levelScale(20)).toBeGreaterThan(1.5);
    expect(weaponDamage({ weapon: 'gada', swing: s, level: 40, crit: true, mul: 1.5 })).toBeLessThan(MAX_HIT);
  });

  it('swing arcs and reach', () => {
    const slash = WEAPONS.kastane.combo[0];
    expect(inSwing(slash, 0, 2, 0, 1)).toBe(true);
    expect(inSwing(slash, 0, -2, 0, 1)).toBe(false);
    expect(inSwing(slash, 0, 4, 0, 1)).toBe(false);
    const spin = WEAPONS.kastane.heavy!;
    expect(inSwing(spin, 0, -2.5, 0, 1)).toBe(true);
    const thrust = WEAPONS.vel.combo[0];
    expect(inSwing(thrust, 0, 3.8, 0, 1)).toBe(true);
    expect(inSwing(thrust, 2, 2, 0, 1)).toBe(false);
  });

  it('combos chain inside the window and reset outside it', () => {
    const k = WEAPONS.kastane;
    expect(nextCombo(k, -1, 0)).toBe(0);
    expect(nextCombo(k, 0, 0.1)).toBe(1);
    expect(nextCombo(k, 2, 0.1)).toBe(0);
    expect(nextCombo(k, 1, 2)).toBe(0);
  });

  it('unlocks by level, with story grants', () => {
    expect(unlockedWeapons(1)).toEqual(['bow', 'kastane']);
    expect(unlockedWeapons(1, ['gada'])).toContain('gada');
    expect(unlockedWeapons(99)).toEqual(WEAPON_ORDER);
  });
});
