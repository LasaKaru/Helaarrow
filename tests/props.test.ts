import { describe, expect, it } from 'vitest';
import { PROP, PROP_KINDS, SLOPE, insideProps, lootFor, propKit, propLayout, slopePlaces, type Place } from '../shared/props';
import { CITIES, ROADS, ZoneId, setTerrainZone, terrainHeight } from '../shared/terrain';
import { isGameEvent } from '../shared/protocol';

describe('props (X8)', () => {
  it('sets each kind of place with its own things, the same each time', () => {
    const places: Place[] = [
      { kind: 'square', x: 0, z: 0, r: 40 },
      { kind: 'village', x: 100, z: 0, r: 24 },
      { kind: 'camp', x: 0, z: 100, r: 7 },
      { kind: 'fort', x: -100, z: 0, r: 9 },
      { kind: 'slope', x: 0, z: -100, r: 0 },
    ];
    const spots = propLayout(places, 5);
    expect(propLayout(places, 5)).toEqual(spots);
    const kinds = new Set(spots.map((s) => s.kind));
    for (const k of PROP_KINDS) expect(kinds.has(k), k).toBe(true);
    // Squares have lanterns and a bell; villages a beehive; camps and forts oil jars; slopes logs.
    const near = (x: number, z: number, r: number) => spots.filter((s) => Math.hypot(s.x - x, s.z - z) <= r + 0.01).map((s) => s.kind);
    expect(near(0, 0, 40).filter((k) => k === 'lantern')).toHaveLength(2);
    expect(near(100, 0, 30)).toContain('hive');
    expect(near(0, 100, 7)).toContain('jar');
    expect(near(-100, 0, 9).filter((k) => k === 'jar')).toHaveLength(2);
    expect(near(0, -100, 0)).toEqual(['logs']);
  });

  it('crates and pots hold a few shards and sometimes a herb', () => {
    let herbs = 0;
    for (let i = 0; i < 500; i++) {
      const l = lootFor(i);
      expect(l.shards).toBeGreaterThanOrEqual(PROP.loot.shards[0]);
      expect(l.shards).toBeLessThanOrEqual(PROP.loot.shards[1]);
      if (l.herb) herbs++;
    }
    expect(herbs / 500).toBeGreaterThan(PROP.loot.herb * 0.5);
    expect(herbs / 500).toBeLessThan(PROP.loot.herb * 1.6);
    expect(lootFor(7)).toEqual(lootFor(7));
  });

  it('each land dresses its props in its own kit', () => {
    expect(propKit('edo').lantern).toBe('paper');
    expect(propKit('ottoman').lantern).toBe('brass');
    expect(propKit('dzong').lantern).toBe('stone');
    expect(propKit('kandyan').lantern).toBe('oil');
    expect(propKit('edo').glaze).not.toBe(propKit('ottoman').glaze);
  });

  it('hides breakables inside a room, in its free corners, clear of the walls', () => {
    for (const [w, d] of [[6, 6], [8, 7]]) {
      const spots = insideProps(w, d);
      expect(spots.map((s) => s.kind)).toEqual(['pot', 'crate', 'pot']);
      const front = d / 2 - 1.2;
      for (const s of spots) {
        const lz = front - s.deep;
        // Inside the 0.35 m walls with room for the prop.
        expect(Math.abs(s.across)).toBeLessThanOrEqual(w / 2 - 0.35 - 0.34);
        expect(Math.abs(lz)).toBeLessThanOrEqual(d / 2 - 0.35 - 0.34);
        // Clear of the doorway (1.8 m wide).
        expect(Math.abs(s.across)).toBeGreaterThan(0.9 + 0.5);
      }
    }
  });

  it('finds log stacks on steep ground above the roads, kept apart', () => {
    let total = 0;
    for (const z of [ZoneId.Highlands, ZoneId.Yamato, ZoneId.Kandy]) {
      setTerrainZone(z);
      const city = CITIES[z];
      const out = slopePlaces(ROADS[z], terrainHeight, (x, zz) => Math.hypot(x - city.x, zz - city.z) < city.r);
      expect(out.length).toBeLessThanOrEqual(SLOPE.max);
      for (const p of out) expect(p.kind).toBe('slope');
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i].x - out[j].x, out[i].z - out[j].z)).toBeGreaterThanOrEqual(SLOPE.apart);
      total += out.length;
    }
    expect(total).toBeGreaterThan(0);
    // Flat ground has no slopes.
    expect(slopePlaces([[[0, 0], [200, 0]]], () => 0)).toEqual([]);
  });

  it('sends a set-off prop over the network as a small checked event', () => {
    expect(isGameEvent({ k: 'prop', i: 3 })).toBe(true);
    expect(isGameEvent({ k: 'prop', i: -1 })).toBe(false);
    expect(isGameEvent({ k: 'prop', i: 1.5 })).toBe(false);
    expect(isGameEvent({ k: 'prop', i: 'x' })).toBe(false);
  });
});
