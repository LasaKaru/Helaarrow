import { describe, expect, it } from 'vitest';
import { CROWD, crowdSize, nextNode, stepAside, stepWalker, type Walker } from '../shared/crowd';

const walker = (o: Partial<Walker> = {}): Walker => ({ x: 0, z: 0, yaw: 0, from: 0, to: 1, lane: 0, walk: 1.4, speed: 1.4, pause: 0, phase: 0, ...o });
// A square of four streets.
const nodes: [number, number][] = [[0, 0], [0, 20], [20, 20], [20, 0]];
const adj = [[1, 3], [0, 2], [1, 3], [2, 0]];

describe('background crowds (G1)', () => {
  it('sizes the crowd by density and quality, within the cap', () => {
    expect(crowdSize(1, 'high')).toBe(CROWD.base);
    expect(crowdSize(0, 'ultra')).toBe(0);
    expect(crowdSize(1, 'low')).toBeLessThan(crowdSize(1, 'high'));
    expect(crowdSize(5, 'ultra', 100)).toBe(CROWD.max);
    // Bigger cities (H6) get more walkers, by area.
    expect(crowdSize(1, 'high', 62)).toBe(CROWD.base);
    expect(crowdSize(1, 'high', 100)).toBeGreaterThan(crowdSize(1, 'high', 76));
    expect(crowdSize(1, 'high', 76)).toBeGreaterThan(crowdSize(1, 'high', 62));
  });

  it('walks along a street to the next node and turns onto another', () => {
    const w = walker();
    let arrived = 0;
    const rand = (): number => 0.99;
    for (let i = 0; i < 60 * 30; i++) if (stepWalker(w, nodes, adj, 1 / 60, rand)) arrived++;
    expect(arrived).toBeGreaterThan(1);
    // Never off the square's streets by more than a lane.
    expect(Math.min(Math.abs(w.x), Math.abs(w.x - 20), Math.abs(w.z), Math.abs(w.z - 20))).toBeLessThan(1);
  });

  it('never turns straight back unless it is a dead end', () => {
    for (let r = 0; r < 1; r += 0.1) expect(nextNode(adj, 1, 0, r)).toBe(2);
    expect(nextNode([[1], [0]], 1, 0, 0.5)).toBe(0);
  });

  it('keeps a lane off the centre line and stands still while paused', () => {
    const w = walker({ lane: 1.5 });
    // It eases over to its lane along the street: most of the way there near the far end.
    for (let i = 0; i < 700; i++) stepWalker(w, nodes, adj, 1 / 60, () => 0.5);
    expect(Math.abs(w.x)).toBeGreaterThan(1);
    const p = walker({ pause: 2 });
    stepWalker(p, nodes, adj, 0.5, () => 0.5);
    expect([p.x, p.z]).toEqual([0, 0]);
  });

  it('steps out of the player’s way', () => {
    const w = walker({ x: 0.2, z: 0 });
    stepAside(w, 0, 0, CROWD.personal);
    expect(Math.hypot(w.x, w.z)).toBeCloseTo(CROWD.personal);
  });

  it('heads for the centre when asked', () => {
    // From node 1 (came from 0), neighbours are 2 only... use a star instead.
    const n: [number, number][] = [[0, 0], [0, 50], [50, 50], [-50, 50]];
    const a = [[1], [0, 2, 3], [1], [1]];
    const w = walker({ x: 0, z: 49.8, from: 0, to: 1 });
    stepWalker(w, n, a, 1 / 60, () => 0.1, 1, [40, 50]);
    expect(w.to).toBe(2);
  });
});

import { MARKET, isGrandMarket, isMarketDay, queueSpot } from '../shared/civilians';

describe('market crowds (G2)', () => {
  it('a grand market falls on every third market day', () => {
    const days = Array.from({ length: 12 }, (_, d) => d);
    expect(days.filter(isGrandMarket)).toEqual([0, 6]);
    for (const d of days) if (isGrandMarket(d)) expect(isMarketDay(d)).toBe(true);
  });

  it('lines up shoppers across the counter, toward the square, facing the stall', () => {
    // A stall whose keeper looks toward +z.
    const st = { x: 0, z: 0, yaw: 0 };
    const a = queueSpot(st, 0), b = queueSpot(st, 2);
    expect(a.z).toBeCloseTo(MARKET.front);
    expect(b.z - a.z).toBeCloseTo(2 * MARKET.spacing);
    expect(Math.abs(a.x)).toBeLessThan(1e-9);
    // Facing back toward the stall (−z).
    expect(Math.cos(a.yaw)).toBeCloseTo(-1);
  });
});
