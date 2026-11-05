import { describe, expect, it } from 'vitest';
import { FEEL, deathStyle, hitFeel, hurtKick, rumbleSchedule, wobble } from '../shared/feel';
import { WEAPON_ORDER } from '../shared/weapons';

describe('combat feel (P2)', () => {
  it('every weapon has its own feel', () => {
    for (const w of WEAPON_ORDER) expect(FEEL[w], w).toBeDefined();
    // The gada lands hardest, the shuriken lightest.
    expect(FEEL.gada.stop).toBeGreaterThan(FEEL.kastane.stop);
    expect(FEEL.gada.rumble.strong).toBeGreaterThan(FEEL.shuriken.rumble.strong);
    expect(FEEL.chakram.rumble.pulses).toBeGreaterThan(1);
  });

  it('heavy hits, kills and headshots hold the freeze longer, within a cap', () => {
    const light = hitFeel('katana', {});
    const heavy = hitFeel('katana', { heavy: true });
    const kill = hitFeel('katana', { heavy: true, kill: true, head: true });
    expect(heavy.stop).toBeGreaterThan(light.stop);
    expect(kill.stop).toBeGreaterThan(heavy.stop);
    expect(hitFeel('gada', { heavy: true, kill: true, head: true }).stop).toBeLessThanOrEqual(0.2);
    expect(kill.kick).toBeGreaterThan(light.kick);
  });

  it('knocks the camera away from the blow', () => {
    expect(hurtKick(1, 0, 0.5).yaw).toBeLessThan(0);
    expect(hurtKick(-1, 0, 0.5).yaw).toBeGreaterThan(0);
    expect(hurtKick(0, 1, 1).pitch).toBeGreaterThan(hurtKick(0, -1, 1).pitch);
  });

  it('varies deaths', () => {
    expect(deathStyle({ head: true, power: 0.2, seed: 0.1 })).toBe('snap');
    expect(deathStyle({ head: false, power: 0.9, seed: 0.1 })).toBe('launch');
    expect(deathStyle({ head: true, power: 0.9, seed: 0.1, pinned: true })).toBe('topple');
    const seen = new Set(Array.from({ length: 20 }, (_, i) => deathStyle({ head: false, power: 0.3, seed: i / 20 })));
    expect([...seen].sort()).toEqual(['clip', 'crumple', 'topple']);
  });

  it('a stuck arrow quivers and settles', () => {
    const peak = Math.max(...Array.from({ length: 20 }, (_, i) => Math.abs(wobble(i / 200))));
    expect(peak).toBeGreaterThan(0.03);
    expect(Math.abs(wobble(0.7))).toBeLessThan(0.002);
    expect(wobble(1)).toBe(0);
  });

  it('schedules pulsed rumbles', () => {
    const s = rumbleSchedule(FEEL.chakram.rumble);
    expect(s.length).toBe(4);
    expect(s[1].at).toBe(FEEL.chakram.rumble.ms + (FEEL.chakram.rumble.gap ?? 0));
  });
});

describe('swing kicks (P2)', () => {
  it('slashes pull the camera opposite ways, slams dip it', async () => {
    const { swingKick } = await import('../shared/feel');
    expect(Math.sign(swingKick('slash', false).yaw)).toBe(-Math.sign(swingKick('backslash', false).yaw));
    expect(swingKick('slam', true).pitch).toBeLessThan(swingKick('slam', false).pitch);
  });
});
