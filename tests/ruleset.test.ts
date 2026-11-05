import { describe, it, expect } from 'vitest';
import { RULES, RULESETS, RULE_HINTS, RULE_NAMES, isRuleset, ruleOr } from '../shared/ruleset';

describe('rules: Story / Classic / Immersive (R4)', () => {
  it('Classic changes nothing', () => {
    const c = RULES.classic;
    expect([c.damageTaken, c.healthRegen, c.fallDamage, c.timing, c.stealth]).toEqual([1, 1, 1, 1, 1]);
    expect([c.damageNumbers, c.aimAssist, c.prompts]).toEqual([null, null, null]);
    expect(c.minimap && c.compassMarkers).toBe(true);
    expect(c.reticle).toBe('aiming');
  });

  it('Story is gentler and Immersive harder in every number', () => {
    const s = RULES.story, i = RULES.immersive;
    expect(s.damageTaken).toBeLessThan(1);
    expect(i.damageTaken).toBeGreaterThan(1);
    expect(s.healthRegen).toBeGreaterThan(1);
    expect(i.healthRegen).toBe(0);
    expect(s.fallDamage).toBeLessThan(i.fallDamage);
    expect(s.timing).toBeGreaterThan(1);
    expect(s.stealth).toBeGreaterThan(1);
    expect(i.stealth).toBeLessThan(1);
  });

  it('Immersive hides what the archer could not know', () => {
    const i = RULES.immersive;
    expect([i.minimap, i.compassMarkers, i.damageNumbers, i.prompts]).toEqual([false, false, false, false]);
    expect(i.reticle).toBe('drawn');
    expect(i.aimAssist).toBe(0);
  });

  it('names and hints every ruleset, and checks values', () => {
    for (const r of RULESETS) {
      expect(RULE_NAMES[r]).toBeTruthy();
      expect(RULE_HINTS[r]).toBeTruthy();
    }
    expect(isRuleset('immersive')).toBe(true);
    expect(isRuleset('hardcore')).toBe(false);
  });

  it('leaves the player’s own setting where the ruleset does', () => {
    expect(ruleOr(null, true)).toBe(true);
    expect(ruleOr(false, true)).toBe(false);
    expect(ruleOr(0, 0.6)).toBe(0);
  });
});
