import { describe, expect, it } from 'vitest';
import { ROADS, ZoneId } from '../shared/terrain';
import { rng } from '../shared/civilians';
import { TRAFFIC, placeTraveller, pointAt, roadLength, roadLinks, stepTraveller, trafficCount, trafficKinds, type Traveller } from '../shared/traffic';

const traveller = (over: Partial<Traveller> = {}): Traveller => ({
  kind: 'walker', road: 0, s: 0, dir: 1, walk: 1.4, speed: 0, pause: 0, dodge: 0, flee: 0, phase: 0, x: 0, z: 0, yaw: 0, ...over,
});

describe('road traffic (G3)', () => {
  it('scales the number of travellers with road length, density and quality, up to a cap', () => {
    const lanka = trafficCount(ROADS[ZoneId.Lanka], 1, 'high');
    expect(lanka).toBeGreaterThan(20);
    expect(trafficCount(ROADS[ZoneId.Lanka], 0, 'high')).toBe(0);
    expect(trafficCount(ROADS[ZoneId.Lanka], 1, 'low')).toBeLessThan(lanka);
    expect(trafficCount(ROADS[ZoneId.Anuradhapura], 2, 'ultra')).toBeLessThanOrEqual(TRAFFIC.max);
    expect(trafficCount(ROADS[ZoneId.Margin], 1, 'high')).toBeLessThan(trafficCount(ROADS[ZoneId.Yamato], 1, 'high'));
  });

  it('finds points along a polyline', () => {
    const road: [number, number][] = [[0, 0], [0, 10], [10, 10]];
    expect(roadLength(road)).toBeCloseTo(20);
    expect(pointAt(road, 5)).toMatchObject({ x: 0, z: 5 });
    const p = pointAt(road, 15);
    expect(p.x).toBeCloseTo(5);
    expect(p.z).toBeCloseTo(10);
    expect(p.yaw).toBeCloseTo(Math.PI / 2);
    expect(pointAt(road, 99)).toMatchObject({ x: 10, z: 10 });
  });

  it('keeps to the left of the road, whichever way it goes', () => {
    const road: [number, number][] = [[0, 0], [0, 100]];
    const north = traveller({ s: 50, dir: 1 });
    placeTraveller(north, road);
    // Heading +z, the left hand is +x.
    expect(north.x).toBeCloseTo(TRAFFIC.side.walker);
    const south = traveller({ s: 50, dir: -1, yaw: Math.PI });
    placeTraveller(south, road);
    expect(south.x).toBeCloseTo(-TRAFFIC.side.walker);
    // Stepping aside widens the gap from the centre line.
    const dodging = traveller({ s: 50, dodge: 1 });
    placeTraveller(dodging, road);
    expect(dodging.x).toBeCloseTo(TRAFFIC.side.walker + 1);
  });

  it('links road ends to the roads that meet them', () => {
    const links = roadLinks(ROADS[ZoneId.Lanka]);
    // Lanka's second road starts where the first does.
    expect(links[1][0].some((l) => l.road === 0 && l.s === 0)).toBe(true);
    // The fifth road starts at the fourth road's end.
    expect(links[4][0].some((l) => l.road === 3 && l.s > 0)).toBe(true);
  });

  it('walks to the end of a road, rests, then turns back or takes another road', () => {
    const roads = ROADS[ZoneId.Lanka];
    const lengths = roads.map(roadLength);
    const links = roadLinks(roads);
    const t = traveller({ road: 3, s: lengths[3] - 0.5, speed: 1.4 });
    const r = rng(3);
    let ended = false;
    for (let i = 0; i < 60 && !ended; i++) ended = stepTraveller(t, links, lengths, 0.1, r);
    expect(ended).toBe(true);
    expect(t.pause).toBeGreaterThan(0);
    // Either back down road 3, or onto a road that meets its end.
    if (t.road === 3) expect(t.dir).toBe(-1);
    else expect(links[3][1].map((l) => l.road)).toContain(t.road);
    // Resting: it does not move.
    const s = t.s;
    stepTraveller(t, links, lengths, 0.5, r);
    expect(t.s).toBe(s);
  });

  it('mixes walkers, pilgrim bands, carts, riders and caravans', () => {
    const kinds = trafficKinds(200, rng(9));
    expect(kinds).toHaveLength(200);
    for (const k of ['walker', 'pilgrim', 'cart', 'rider', 'caravan'] as const) expect(kinds).toContain(k);
    expect(kinds.filter((k) => k === 'walker').length).toBeGreaterThan(kinds.filter((k) => k === 'cart').length);
    // Pilgrims come in bands.
    const i = kinds.indexOf('pilgrim');
    expect(kinds.slice(i, i + TRAFFIC.band.pilgrim!).every((k) => k === 'pilgrim')).toBe(true);
    // Monks only walk the roads of Buddhist lands, four to a band.
    expect(kinds).not.toContain('monk');
    const withMonks = trafficKinds(200, rng(9), true);
    const m = withMonks.indexOf('monk');
    expect(m).toBeGreaterThanOrEqual(0);
    expect(withMonks.slice(m, m + TRAFFIC.band.monk!).every((k) => k === 'monk')).toBe(true);
  });
});
