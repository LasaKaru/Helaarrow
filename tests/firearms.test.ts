import { describe, expect, it } from 'vitest';
import { GUNS, GUN_TEXT, RANGED, gunVelocity, isGunTag, isRanged } from '../shared/firearms';
import { ARROW_GRAVITY } from '../shared/rules';
import { ROLE_TUNING } from '../shared/factions';
import { DEFAULT_BINDINGS } from '../src/core/Input';
import { contentStrings } from '../shared/contentstrings';

describe('a gun for the hero (W3)', () => {
  it('offers the bow, a musket and a pistol, and nothing else', () => {
    expect(RANGED).toEqual(['bow', 'musket', 'pistol']);
    expect(isRanged('musket')).toBe(true);
    expect(isRanged('cannon')).toBe(false);
    expect(isGunTag('pistol')).toBe(true);
    expect(isGunTag('split')).toBe(false);
  });

  it('makes the musket the heavy single shot and the pistol the quick pair', () => {
    const m = GUNS.musket, p = GUNS.pistol;
    expect(m.rounds).toBe(1);
    expect(p.rounds).toBe(2);
    expect(m.damage).toBeGreaterThan(p.damage);
    expect(p.damage).toBeGreaterThan(1);
    expect(m.speed).toBeGreaterThan(p.speed);
    expect(p.ready).toBeLessThan(m.ready);
    expect(p.reload).toBeLessThan(m.reload);
    expect(p.length).toBeLessThan(m.length);
    // You reload faster than the men who shoot at you, but not by so much the gun beats the bow outright.
    expect(m.reload).toBeLessThan(ROLE_TUNING.gunner.reload);
    expect(m.reload).toBeGreaterThan(1.5);
  });

  it('flies a ball fast and nearly flat onto the point you aim at', () => {
    for (const g of [GUNS.musket, GUNS.pistol]) {
      const o = { x: 0, y: 1.5, z: 0 }, aim = { x: 30, y: 2.5, z: 40 };
      const v = gunVelocity(o, aim, g.speed, ARROW_GRAVITY);
      const t = Math.hypot(30, 1, 40) / g.speed;
      // Where the ball is after the flight time, under gravity.
      expect(o.x + v[0] * t).toBeCloseTo(aim.x, 3);
      expect(o.z + v[2] * t).toBeCloseTo(aim.z, 3);
      expect(o.y + v[1] * t - 0.5 * ARROW_GRAVITY * t * t).toBeCloseTo(aim.y, 3);
      // Nearly flat: it never rises more than a hand's breadth above the straight line.
      expect((0.5 * ARROW_GRAVITY * (t / 2) * (t / 2))).toBeLessThan(0.6);
    }
  });

  it('binds a reload key, and has its text translated', () => {
    expect(DEFAULT_BINDINGS.reload.length).toBeGreaterThan(0);
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of GUN_TEXT) expect(all.has(s), s).toBe(true);
  });
});
