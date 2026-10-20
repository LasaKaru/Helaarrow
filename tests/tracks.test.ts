import { describe, expect, it } from 'vitest';
import { GraphTrack, RoadTrack, hash01, queueAt } from '../shared/tracks';
import { ROADS, ZoneId } from '../shared/terrain';
import { roadLength, roadLinks } from '../shared/traffic';

// A 3×3 grid of streets.
const nodes: [number, number][] = [];
for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) nodes.push([x * 20, z * 20]);
const adj: number[][] = nodes.map(() => []);
for (let i = 0; i < 9; i++) {
  if (i % 3 < 2) { adj[i].push(i + 1); adj[i + 1].push(i); }
  if (i < 6) { adj[i].push(i + 3); adj[i + 3].push(i); }
}

describe('shared routes (G10)', () => {
  it('hashes evenly and repeatably', () => {
    expect(hash01(1, 2, 3)).toBe(hash01(1, 2, 3));
    expect(hash01(1, 2, 3)).not.toBe(hash01(1, 2, 4));
    let sum = 0;
    for (let i = 0; i < 2000; i++) sum += hash01(i, 5);
    expect(sum / 2000).toBeGreaterThan(0.45);
    expect(sum / 2000).toBeLessThan(0.55);
  });

  it('puts a walker in the same place whatever the frame rate, and for a late joiner', () => {
    const a = new GraphTrack(nodes, adj, 42, 1.3, 0.8, [20, 20]);
    const b = new GraphTrack(nodes, adj, 42, 1.3, 0.8, [20, 20]);
    // a steps at 60 fps for five minutes; b jumps straight there.
    for (let t = 0; t < 300; t += 1 / 60) a.at(t);
    const pa = a.at(300), pb = b.at(300);
    expect(pa.x).toBeCloseTo(pb.x, 6);
    expect(pa.z).toBeCloseTo(pb.z, 6);
    // Going back in time works too (a resync).
    const back = a.at(120), fresh = new GraphTrack(nodes, adj, 42, 1.3, 0.8, [20, 20]).at(120);
    expect(back.x).toBeCloseTo(fresh.x, 6);
  });

  it('walks the streets at walking pace, never teleporting', () => {
    const tr = new GraphTrack(nodes, adj, 7, 1.4, 0.6, null);
    let prev = tr.at(0);
    let px = prev.x, pz = prev.z;
    for (let t = 0.1; t < 200; t += 0.1) {
      const p = tr.at(t);
      // Lane easing at corners adds a little; nothing like a jump.
      expect(Math.hypot(p.x - px, p.z - pz)).toBeLessThan(1.4 * 0.1 + 0.25);
      px = p.x; pz = p.z;
      prev = p;
    }
  });

  it('follows the roads the same way for everyone', () => {
    const roads = ROADS[ZoneId.Lanka];
    const lengths = roads.map(roadLength), links = roadLinks(roads);
    const a = new RoadTrack(lengths, links, 9, 1.2), b = new RoadTrack(lengths, links, 9, 1.2);
    for (let t = 0; t < 900; t += 0.5) a.at(t);
    expect(a.at(900)).toEqual(b.at(900));
    const p = a.at(900);
    expect(p.s).toBeGreaterThanOrEqual(0);
    expect(p.s).toBeLessThanOrEqual(lengths[p.road] + 1e-9);
  });

  it('lines a stall with different people, moving up one place an epoch', () => {
    const q0 = queueAt(17, 3, 10, 2), q1 = queueAt(17, 3, 11, 2);
    expect(new Set(q0.slots).size).toBe(3);
    expect(q0.slots).not.toContain(q0.coming);
    // Everyone steps up one place; the one coming joins the back.
    expect(q1.slots.slice(0, 2)).toEqual(q0.slots.slice(1));
    expect(q1.slots[2]).toBe(q0.coming);
    // Too few people for a line: no line.
    expect(queueAt(3, 3, 0, 0).slots).toEqual([]);
  });
});
