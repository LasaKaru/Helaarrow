import { describe, expect, it } from 'vitest';
import { ABILITIES, DEFAULT_LOADOUT, POWER, inFrostFan, onStepPath, packFacing, stepReach, unpackFacing, vortexPull, type AbilityId } from '../shared/abilities';
import { FX_KINDS } from '../shared/protocol';
import { SIGILS } from '../shared/sigils';
import { BASE_EFFECTS, SKILL_BY_ID, canRank, skillEffects, xpForLevel } from '../shared/skills';

const NEW: AbilityId[] = ['step', 'frost', 'mend', 'vortex'];

describe('new powers (W1)', () => {
  it('adds four powers, each with a cost, a cooldown, an effect on the wire and a sigil to draw', () => {
    for (const id of NEW) {
      const def = ABILITIES[id];
      expect(def.id).toBe(id);
      expect(def.ultimate).toBeFalsy();
      expect(def.cooldown).toBeGreaterThan(5);
      expect(def.inkCost).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(20);
      expect(FX_KINDS as readonly string[]).toContain(id);
      expect(SIGILS.filter((s) => s.id === id)).toHaveLength(1);
    }
    // Every power has exactly one sigil, and the default loadout is unchanged.
    expect(SIGILS.map((s) => s.id).sort()).toEqual(Object.keys(ABILITIES).sort());
    expect(DEFAULT_LOADOUT).toEqual(['rain', 'swarm', 'wall', 'thunder']);
    // The step is the quick one.
    expect(ABILITIES.step.cooldown).toBeLessThan(ABILITIES.frost.cooldown);
  });

  it('steps the full reach over open ground and stops short of a wall', () => {
    expect(stepReach(() => false, 14)).toBeCloseTo(14);
    // A wall 6.2 m ahead: the last clear pace is at 6.
    expect(stepReach((d) => d > 6.2, 14)).toBeCloseTo(6);
    // Blocked at once: no step at all.
    expect(stepReach(() => true, 14)).toBe(0);
    // A longer brush reaches further.
    expect(stepReach(() => false, 14 * 1.24)).toBeGreaterThanOrEqual(17);
  });

  it('cuts only what stands along the stepped path', () => {
    // From (0,0) to (0,10), 1.7 m wide.
    expect(onStepPath(0.5, 5, 0, 0, 0, 10, 1.7)).toBe(true);
    expect(onStepPath(1.6, 9, 0, 0, 0, 10, 1.7)).toBe(true);
    expect(onStepPath(2.5, 5, 0, 0, 0, 10, 1.7)).toBe(false);
    // Past either end counts only within the width of the end point.
    expect(onStepPath(0, 11, 0, 0, 0, 10, 1.7)).toBe(true);
    expect(onStepPath(0, 12.5, 0, 0, 0, 10, 1.7)).toBe(false);
    expect(onStepPath(0, -3, 0, 0, 0, 10, 1.7)).toBe(false);
    // A step of no length is just a circle.
    expect(onStepPath(1, 0, 0, 0, 0, 0, 1.7)).toBe(true);
  });

  it('freezes what is in front, within range, and not what is behind or beside', () => {
    const yaw = 0; // facing +Z
    expect(inFrostFan(0, 10, 0, 0, yaw, 16)).toBe(true);
    expect(inFrostFan(5, 10, 0, 0, yaw, 16)).toBe(true);
    expect(inFrostFan(0, 17, 0, 0, yaw, 16)).toBe(false);
    expect(inFrostFan(0, -5, 0, 0, yaw, 16)).toBe(false);
    expect(inFrostFan(10, 2, 0, 0, yaw, 16)).toBe(false);
    // Turned to face +X, the same foe is now in the fan.
    expect(inFrostFan(10, 2, 0, 0, Math.PI / 2, 16)).toBe(true);
    // Anything on top of the caster is caught whichever way they face.
    expect(inFrostFan(0.2, -0.3, 0, 0, yaw, 16)).toBe(true);
  });

  it('drags foes toward the vortex without ever passing the core', () => {
    let [x, z] = [8, 0];
    const start = Math.hypot(x, z);
    [x, z] = vortexPull(x, z, 0, 0, POWER.vortex.radius, POWER.vortex.pull, 0.5);
    expect(Math.hypot(x, z)).toBeCloseTo(start - POWER.vortex.pull * 0.5);
    for (let i = 0; i < 600; i++) [x, z] = vortexPull(x, z, 0, 0, POWER.vortex.radius, POWER.vortex.pull, 1 / 60);
    expect(Math.hypot(x, z)).toBeCloseTo(POWER.vortex.core);
    // Outside the whirlpool nothing moves; the heavy are dragged less.
    expect(vortexPull(11, 0, 0, 0, POWER.vortex.radius, POWER.vortex.pull, 0.5)).toEqual([11, 0]);
    const light = vortexPull(8, 0, 0, 0, 10, POWER.vortex.pull, 0.1)[0], heavy = vortexPull(8, 0, 0, 0, 10, POWER.vortex.pull * 0.3, 0.1)[0];
    expect(heavy).toBeGreaterThan(light);
    // Over its three seconds it gathers everything in the ring to the middle.
    expect(POWER.vortex.pull * POWER.vortex.lasts).toBeGreaterThan(POWER.vortex.radius);
  });

  it('packs a facing and a size into the one number an effect carries', () => {
    for (const yaw of [0, 0.5, 3.1, -1.2, 6.2, 9.9]) {
      for (const scale of [0.4, 1, 1.24, 1.4]) {
        const u = unpackFacing(packFacing(yaw, scale));
        expect(u.scale).toBeCloseTo(scale, 2);
        expect(Math.sin(u.yaw)).toBeCloseTo(Math.sin(yaw), 5);
        expect(Math.cos(u.yaw)).toBeCloseTo(Math.cos(yaw), 5);
      }
    }
    // An Ink Step sends its distance in tens of metres.
    expect(unpackFacing(packFacing(1, 13.5 / 10)).scale * 10).toBeCloseTo(13.5, 1);
  });

  it('heals more over its life than the hit a grunt deals, and less than a full bar', () => {
    const total = POWER.mend.heal * POWER.mend.lasts;
    expect(total).toBeGreaterThan(40);
    expect(total).toBeLessThan(100);
  });
});

describe('new skills (W1)', () => {
  it('adds one to each tree at level 20, behind that tree\'s capstone of the first tier', () => {
    expect(SKILL_BY_ID.hunter.tree).toBe('bow');
    expect(SKILL_BY_ID.longbrush.tree).toBe('ink');
    expect(SKILL_BY_ID.slipstream.tree).toBe('wing');
    for (const id of ['hunter', 'longbrush', 'slipstream']) {
      const s = SKILL_BY_ID[id];
      expect(s.level).toBe(20);
      expect(s.ranks).toBe(2);
      expect(SKILL_BY_ID[s.requires!].tree).toBe(s.tree);
    }
  });

  it('applies their effects by rank', () => {
    expect(BASE_EFFECTS.controlDamage).toBe(1);
    expect(BASE_EFFECTS.powerReach).toBe(1);
    expect(BASE_EFFECTS.castHaste).toBe(0);
    const xp = xpForLevel(30);
    const e = skillEffects('nila', { xp, ranks: { hunter: 2, longbrush: 1, slipstream: 2 } });
    expect(e.controlDamage).toBeCloseTo(1.2);
    expect(e.powerReach).toBeCloseTo(1.12);
    expect(e.castHaste).toBeCloseTo(0.24);
  });

  it('needs the level and the skill before it', () => {
    const ranks = { steady: 1, keen: 1, quiver: 1, poise: 1 };
    expect(canRank('nila', { xp: xpForLevel(19), ranks: { ...ranks, volley: 1 } }, 'hunter')).toBe('Requires level 20');
    expect(canRank('nila', { xp: xpForLevel(20), ranks }, 'hunter')).toBe('Requires Twin Volley');
    expect(canRank('nila', { xp: xpForLevel(20), ranks: { ...ranks, volley: 1 } }, 'hunter')).toBeNull();
  });
});
