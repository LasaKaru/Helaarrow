import { describe, expect, it } from 'vitest';
import { COMMAND, GATHERING, SIEGE_TEXT, gatheringHost, batterRate, nextOrder, rallyPoint, siegeArchers, siegeVolunteers, volleyDamage } from '../shared/command';
import { FORT } from '../shared/forts';
import { MILITIA, militiaCount } from '../shared/militia';
import { contentStrings } from '../shared/contentstrings';

describe('leading a siege (Phase 10, X10)', () => {
  it('puts the war horn on the road out in front of the gate, facing the fort', () => {
    const r = rallyPoint(100, -40, Math.PI / 2);
    expect(Math.hypot(r.x - 100, r.z + 40)).toBeCloseTo(COMMAND.rally);
    expect(r.x).toBeGreaterThan(100 + FORT.radius);
    // Facing back toward the fort.
    expect(Math.hypot(r.x + Math.sin(r.yaw) * 5 - 100, r.z + Math.cos(r.yaw) * 5 + 40)).toBeLessThan(COMMAND.rally);
    expect(COMMAND.leave).toBeGreaterThan(COMMAND.rally + COMMAND.engage);
  });

  it('musters nobody for a stranger, and the captain’s men on top of the volunteers for a friend', () => {
    expect(siegeVolunteers(0)).toBe(0);
    expect(siegeVolunteers(15)).toBe(militiaCount(15) + COMMAND.extra);
    expect(siegeVolunteers(100)).toBeGreaterThan(siegeVolunteers(15));
    expect(siegeArchers(siegeVolunteers(15))).toBeGreaterThan(0);
  });

  it('lands a volley harder with more archers and higher levels, with diminishing returns past four', () => {
    expect(volleyDamage(0, 10)).toBe(0);
    expect(volleyDamage(2, 1)).toBeGreaterThan(volleyDamage(1, 1));
    expect(volleyDamage(3, 20)).toBeGreaterThan(volleyDamage(3, 1));
    const step4 = volleyDamage(4, 1) - volleyDamage(3, 1);
    const step6 = volleyDamage(6, 1) - volleyDamage(5, 1);
    expect(step6).toBeLessThan(step4);
    expect(COMMAND.volley.nerve).toBeLessThan(0.25);
  });

  it('breaks the gate in the set time with a full crew, slower with fewer, no faster with more', () => {
    expect(batterRate(COMMAND.batter.crew) * COMMAND.batter.seconds).toBeCloseTo(1);
    expect(batterRate(1)).toBeLessThan(batterRate(2));
    expect(batterRate(6)).toBe(batterRate(COMMAND.batter.crew));
    expect(batterRate(0)).toBe(0);
    // The crew works under cover, or the garrison cuts it down before the gate gives.
    expect(MILITIA.hp / (MILITIA.hurt * COMMAND.batter.shelter)).toBeGreaterThan(COMMAND.batter.seconds);
  });

  it('switches between holding and charging, and has its text translated', () => {
    expect(nextOrder('hold')).toBe('charge');
    expect(nextOrder('charge')).toBe('hold');
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of SIEGE_TEXT) expect(all.has(s), s).toBe(true);
  });

  it('gathers every recruited ally for the finale, made up to a host with townsfolk from every land', () => {
    const none = gatheringHost([], 25);
    expect(none.allies).toEqual([]);
    expect(none.folk.length).toBeGreaterThanOrEqual(GATHERING.least);
    const some = gatheringHost(['tomoe', 'kiya', 'ulrich'], 25);
    expect(some.allies).toEqual(['tomoe', 'kiya', 'ulrich']);
    expect(some.allies.length + some.folk.length).toBeGreaterThanOrEqual(GATHERING.least);
    const all = gatheringHost(Array.from({ length: 30 }, (_, i) => `a${i}`), 25);
    expect(all.allies.length + all.folk.length).toBeLessThanOrEqual(GATHERING.most);
    // Townsfolk come from different lands in turn.
    expect(new Set(none.folk).size).toBeGreaterThan(5);
  });
});
