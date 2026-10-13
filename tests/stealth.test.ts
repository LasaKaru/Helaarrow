import { describe, expect, it } from 'vitest';
import { BEHIND_COS, FOV_COS, SIGHT_RANGE, canAirAssassinate, canTakedown, detectRate, facingCos, hayLanding, inHay, type Seen } from '../shared/stealth';

const base: Seen = { dist: 10, facingCos: 1, crouch: false, sprint: false, vis: 1, night: 0, los: true, maxSight: Infinity };

describe('stealth', () => {
  it('sees you in front, not behind', () => {
    expect(detectRate(base)).toBeGreaterThan(0.5);
    expect(detectRate({ ...base, facingCos: -1 })).toBe(0);
    expect(detectRate({ ...base, facingCos: FOV_COS - 0.05 })).toBe(0);
  });

  it('walls, hiding and distance block sight', () => {
    expect(detectRate({ ...base, los: false })).toBe(0);
    expect(detectRate({ ...base, vis: 0 })).toBe(0);
    expect(detectRate({ ...base, dist: SIGHT_RANGE + 1 })).toBe(0);
    expect(detectRate({ ...base, dist: 20, maxSight: 15 })).toBe(0);
  });

  it('crouching, night and crowds slow detection; sprinting is heard', () => {
    const r = detectRate(base);
    expect(detectRate({ ...base, crouch: true })).toBeLessThan(r);
    expect(detectRate({ ...base, night: 1 })).toBeLessThan(r);
    expect(detectRate({ ...base, vis: 0.1 })).toBeLessThan(r * 0.3);
    expect(detectRate({ ...base, dist: 9, facingCos: -1, sprint: true })).toBeGreaterThan(0);
    expect(detectRate({ ...base, dist: 9, facingCos: -1 })).toBe(0);
    expect(detectRate({ ...base, dist: 3, facingCos: -1, crouch: true })).toBe(0);
    expect(detectRate({ ...base, dist: 1.5, facingCos: -1 })).toBeGreaterThan(0);
  });

  it('closer is faster', () => {
    expect(detectRate({ ...base, dist: 4 })).toBeGreaterThan(detectRate({ ...base, dist: 20 }));
  });

  it('measures facing', () => {
    expect(facingCos(0, 0, 0, 0, 5)).toBeCloseTo(1);
    expect(facingCos(0, 0, 0, 0, -5)).toBeCloseTo(-1);
    expect(facingCos(Math.PI / 2, 0, 0, 5, 0)).toBeCloseTo(1);
  });

  it('allows takedowns on the unaware or from behind', () => {
    // Enemy faces +z; player behind at -z.
    expect(canTakedown(0, 0, 0, 0, -1.5, true, false)).toBe(true);
    expect(facingCos(0, 0, 0, 0, -1.5)).toBeLessThan(BEHIND_COS);
    expect(canTakedown(0, 0, 0, 0, 1.5, true, false)).toBe(false);
    expect(canTakedown(0, 0, 0, 0, 1.5, false, false)).toBe(true);
    expect(canTakedown(0, 0, 0, 0, 4, false, false)).toBe(false);
    expect(canTakedown(0, 0, 0, 0, -1, false, true)).toBe(false);
  });

  it('air assassinations need a fall onto the target', () => {
    expect(canAirAssassinate(0.5, 0.5, 3, 6, false)).toBe(true);
    expect(canAirAssassinate(0.5, 0.5, 3, 0.5, false)).toBe(false);
    expect(canAirAssassinate(4, 0, 3, 6, false)).toBe(false);
    expect(canAirAssassinate(0, 0, 20, 6, false)).toBe(false);
    expect(canAirAssassinate(0, 0, 3, 6, true)).toBe(false);
  });

  it('finds hay carts', () => {
    const hay = [{ x: 10, y: 5.6, z: 10 }];
    expect(inHay(10.4, 4.9, 10, hay)).toBe(true);
    expect(inHay(13, 4.9, 10, hay)).toBe(false);
    expect(inHay(10, 9, 10, hay)).toBe(false);
    expect(hayLanding(11, 4.9, 10.5, hay)).toBe(true);
    expect(hayLanding(14, 4.9, 10, hay)).toBe(false);
  });
});
