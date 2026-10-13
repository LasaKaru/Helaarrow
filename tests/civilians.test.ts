import { describe, expect, it } from 'vitest';
import { adjacency, cageNodes, civilianLook, fleeNode, nearestNode, rng, wanderNode, RAID } from '../shared/civilians';
import { ACHIEVEMENTS } from '../shared/achievements';
import { BARKS } from '../shared/barks';

const nodes: [number, number][] = [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10]];
const edges: [number, number][] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 3]];

describe('civilians', () => {
  it('builds a symmetric adjacency without duplicates', () => {
    const adj = adjacency(nodes.length, [...edges, [1, 0], [2, 2], [9, 1]]);
    expect(adj[0].sort()).toEqual([1, 2, 3, 4]);
    expect(adj[1].sort()).toEqual([0, 3]);
    expect(adj[2]).toEqual([0]);
  });

  it('flees to the neighbour farthest from the threat', () => {
    const adj = adjacency(nodes.length, edges);
    expect(fleeNode(nodes, adj, 0, 9, 0)).toBe(2);
    expect(fleeNode(nodes, adj, 0, 0, -9)).toBe(3);
  });

  it('wanders without turning straight back unless at a dead end', () => {
    const adj = adjacency(nodes.length, edges);
    const r = rng(4);
    for (let i = 0; i < 50; i++) expect(wanderNode(adj, 0, 1, r)).not.toBe(1);
    expect(wanderNode(adj, 2, 0, r)).toBe(0);
  });

  it('finds the nearest node', () => {
    expect(nearestNode(nodes, 8, 1)).toBe(1);
    expect(nearestNode(nodes, -1, -7)).toBe(4);
  });

  it('dresses townsfolk per city and gives them a voice', () => {
    for (const style of ['tudor', 'colonial', 'victorian', 'baronial'] as const) {
      for (let i = 0; i < 30; i++) {
        const { look, voice } = civilianLook(style, i);
        expect(look.height).toBeGreaterThanOrEqual(0.85);
        expect(look.height).toBeLessThanOrEqual(1.1);
        expect(['man', 'woman', 'elder', 'child']).toContain(voice);
        expect(look.capeStyle === 'none' || look.capeStyle === 'scarf').toBe(true);
      }
    }
    // Seeded: same seed, same person.
    expect(civilianLook('tudor', 3)).toEqual(civilianLook('tudor', 3));
    const hats = Array.from({ length: 40 }, (_, i) => civilianLook('victorian', i).look.headgear === 'hat').filter(Boolean).length;
    expect(hats).toBeGreaterThan(10);
  });

  it('spreads cages around the ring street', () => {
    const ring: [number, number][] = Array.from({ length: 16 }, (_, i) => [Math.sin((i / 16) * Math.PI * 2) * 36, Math.cos((i / 16) * Math.PI * 2) * 36]);
    const all: [number, number][] = [[0, 0], [5, 5], ...ring];
    const picked = cageNodes(all, 0, 0, 36, RAID.cages, rng(9));
    expect(new Set(picked).size).toBe(RAID.cages);
    for (const i of picked) expect(i).toBeGreaterThanOrEqual(2);
    const angles = picked.map((i) => Math.atan2(all[i][1], all[i][0])).sort((a, b) => a - b);
    for (let k = 1; k < angles.length; k++) expect(angles[k] - angles[k - 1]).toBeGreaterThan(1.2);
  });

  it('has rescue achievements and lines', () => {
    expect(ACHIEVEMENTS.some((a) => a.stat === 'saved')).toBe(true);
    expect(BARKS.rescue.length).toBeGreaterThan(0);
    expect(BARKS.thanks.length).toBeGreaterThan(0);
  });
});

describe('daily routines', () => {
  it('sends most townsfolk home after dark', async () => {
    const { outFraction, ROUTINE } = await import('../shared/civilians');
    expect(outFraction(0)).toBe(1);
    expect(outFraction(0.4)).toBe(1);
    expect(outFraction(0.85)).toBeCloseTo(ROUTINE.nightOut);
    expect(outFraction(0.6)).toBeLessThan(1);
    expect(outFraction(0.6)).toBeGreaterThan(ROUTINE.nightOut);
  });
  it('holds market every other day', async () => {
    const { dayIndex, isMarketDay } = await import('../shared/civilians');
    expect(dayIndex(0)).toBe(0);
    expect(dayIndex(301)).toBe(1);
    expect(isMarketDay(0)).toBe(true);
    expect(isMarketDay(1)).toBe(false);
  });
});
