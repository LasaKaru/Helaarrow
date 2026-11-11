import { describe, expect, it } from 'vitest';
import { HOUSES, TOWN, chaserStep, henStep, laundryLine, newChaser, newHen, smokeStrength, stallsOpen, townCounts, washingOut } from '../shared/townlife';
import { VILLAGES } from '../shared/terrain';
import { BACKGROUND_SYSTEMS, SYSTEM_NAMES } from '../shared/crashguard';

/** A small seeded generator so the walks are the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

describe('living towns (W2)', () => {
  it('opens the market by day and shuts it at night, without flickering at dusk', () => {
    expect(stallsOpen(0, 0, true)).toBe(true);
    expect(stallsOpen(0.85, 0, true)).toBe(false);
    // Between the two marks the market keeps whatever state it was in.
    const between = (TOWN.closeAt + TOWN.openAt) / 2;
    expect(stallsOpen(between, 0, true)).toBe(true);
    expect(stallsOpen(between, 0, false)).toBe(false);
    expect(stallsOpen(TOWN.openAt - 0.01, 0, false)).toBe(true);
    // A downpour shuts it in broad daylight; drizzle does not.
    expect(stallsOpen(0, 0.9, true)).toBe(false);
    expect(stallsOpen(0, 0.4, true)).toBe(true);
    expect(stallsOpen(0, 0.7, false)).toBe(false);
  });

  it('smokes hardest at breakfast and supper, least at midday', () => {
    const noon = smokeStrength(0), dusk = smokeStrength(0.25), midnight = smokeStrength(0.5), dawn = smokeStrength(0.75);
    expect(dusk).toBeCloseTo(1);
    expect(dawn).toBeCloseTo(1);
    expect(noon).toBeCloseTo(0.3);
    expect(midnight).toBeGreaterThan(noon);
    expect(midnight).toBeLessThan(dusk);
    for (let p = 0; p <= 1; p += 0.01) {
      const s = smokeStrength(p);
      expect(s).toBeGreaterThanOrEqual(0.3);
      expect(s).toBeLessThanOrEqual(1);
    }
    expect(smokeStrength(1.25)).toBeCloseTo(dusk);
    expect(smokeStrength(null)).toBeGreaterThan(noon);
  });

  it('takes the washing in for rain and for dark', () => {
    expect(washingOut(0, 0)).toBe(true);
    expect(washingOut(0, TOWN.washRain + 0.05)).toBe(false);
    expect(washingOut(TOWN.washNight + 0.05, 0)).toBe(false);
  });

  it('knows every village style, and its smoke leaves above head height', () => {
    for (const list of Object.values(VILLAGES)) for (const v of list) {
      const shape = HOUSES[v.style];
      expect(shape, v.style).toBeTruthy();
      expect(shape.smoke[1]).toBeGreaterThan(2.5);
      expect(Math.abs(shape.smoke[0])).toBeLessThan(shape.half);
    }
  });

  it('strings the washing line clear of the wall, the same length on either side', () => {
    const h = { x: 10, z: -4, yaw: 0.7 };
    for (const side of [1, -1] as const) {
      const { a, b } = laundryLine(h, 3.5, side);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(TOWN.line);
      // Each pole's distance across the house's front is half the width plus room to walk.
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
      for (const p of [a, b]) {
        const lx = (p[0] - h.x) * c - (p[1] - h.z) * s;
        expect(lx * side).toBeCloseTo(5.5);
      }
    }
  });

  it('gives more hens and smoke at higher quality, and always a child to chase them', () => {
    const low = townCounts('verylow'), high = townCounts('ultra');
    expect(high.hens).toBeGreaterThan(low.hens);
    expect(high.puffs).toBeGreaterThan(low.puffs);
    expect(low.chasers).toBeGreaterThanOrEqual(1);
  });

  it('lets a hen peck and wander without leaving home', () => {
    const rnd = seeded(7), home: [number, number] = [0, 0];
    const h = newHen(2, 1, 0);
    const modes = new Set<string>();
    let far = 0;
    for (let i = 0; i < 60 * 120; i++) {
      henStep(h, home, [], null, 1 / 60, rnd);
      modes.add(h.mode);
      far = Math.max(far, Math.hypot(h.x, h.z));
    }
    expect(modes.has('peck')).toBe(true);
    expect(modes.has('walk')).toBe(true);
    expect(modes.has('flee')).toBe(false);
    expect(far).toBeLessThan(TOWN.range);
  });

  it('sends a hen running from whatever comes close, faster than a child, and never out of the village', () => {
    const rnd = seeded(3), home: [number, number] = [0, 0];
    const h = newHen(0, 0, 0);
    // Something steps up beside her: she is startled once, and runs directly away.
    const threat = { x: 1.5, z: 0 };
    expect(henStep(h, home, [threat], null, 1 / 60, rnd)).toBe(true);
    expect(h.mode).toBe('flee');
    expect(henStep(h, home, [threat], null, 1 / 60, rnd)).toBe(false);
    for (let i = 0; i < 30; i++) henStep(h, home, [threat], null, 1 / 60, rnd);
    expect(h.x).toBeLessThan(-1);
    expect(h.speed).toBeGreaterThan(TOWN.chase);
    // Chased without rest for two minutes by something that keeps on her tail, she stays near home.
    const dog = { x: 3, z: 3 };
    let far = 0;
    for (let i = 0; i < 60 * 120; i++) {
      const dx = h.x - dog.x, dz = h.z - dog.z, d = Math.hypot(dx, dz) || 1;
      dog.x += (dx / d) * TOWN.chase / 60;
      dog.z += (dz / d) * TOWN.chase / 60;
      henStep(h, home, [dog], null, 1 / 60, rnd);
      far = Math.max(far, Math.hypot(h.x, h.z));
    }
    expect(far).toBeLessThan(TOWN.range * 1.6);
    // Left alone she settles.
    for (let i = 0; i < 60 * 5; i++) henStep(h, home, [{ x: 500, z: 500 }], null, 1 / 60, rnd);
    expect(h.mode).not.toBe('flee');
  });

  it('walks a hen to her roost and brings her out again in the morning', () => {
    const rnd = seeded(5), home: [number, number] = [0, 0], roost: [number, number] = [8, 0];
    const h = newHen(0, 0, 0);
    let steps = 0;
    while (!h.inside && steps++ < 60 * 30) henStep(h, home, [], roost, 1 / 60, rnd);
    expect(h.inside).toBe(true);
    expect(Math.hypot(h.x - 8, h.z)).toBeLessThan(0.01);
    // Nothing startles a hen that has gone in.
    expect(henStep(h, home, [{ x: 8, z: 0.5 }], roost, 1 / 60, rnd)).toBe(false);
    expect(h.inside).toBe(true);
    henStep(h, home, [], null, 1 / 60, rnd);
    expect(h.inside).toBe(false);
  });

  it('has a child chase the hens in bursts, never catching one, and come in when called', () => {
    const rnd = seeded(11), home: [number, number] = [0, 0];
    const hens = [newHen(3, 0, 0), newHen(-2, 4, 1), newHen(1, -5, 2)];
    const k = newChaser(6, 6);
    let chasing = 0, resting = 0, closest = Infinity, far = 0, flights = 0;
    for (let i = 0; i < 60 * 180; i++) {
      chaserStep(k, hens, null, 1 / 60, rnd);
      for (const h of hens) if (henStep(h, home, [k], null, 1 / 60, rnd)) flights++;
      if (k.mode === 'chase') chasing++;
      else resting++;
      if (i > 60) for (const h of hens) closest = Math.min(closest, Math.hypot(h.x - k.x, h.z - k.z));
      far = Math.max(far, Math.hypot(k.x, k.z));
    }
    expect(chasing).toBeGreaterThan(60 * 40);
    expect(resting).toBeGreaterThan(60 * 20);
    expect(flights).toBeGreaterThan(5);
    expect(closest).toBeGreaterThan(0.3);
    expect(far).toBeLessThan(TOWN.range + 8);
    // Called home: straight to the door and in, and no more chasing while the door is given.
    const door: [number, number] = [10, 0];
    let steps = 0;
    while (!k.inside && steps++ < 60 * 30) chaserStep(k, hens, door, 1 / 60, rnd);
    expect(k.inside).toBe(true);
    chaserStep(k, hens, door, 1 / 60, rnd);
    expect(k.speed).toBe(0);
    chaserStep(k, hens, null, 1 / 60, rnd);
    expect(k.inside).toBe(false);
  });

  it('is a guarded background system with a readable name', () => {
    expect(BACKGROUND_SYSTEMS).toContain('townLife');
    expect(SYSTEM_NAMES.townLife).toBe('Town life');
  });
});
