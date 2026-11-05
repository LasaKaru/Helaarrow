import { describe, expect, it } from 'vitest';
import { LANDS, STEPS, ambienceMix, landSound, muffleFor, surfaceAt, type AmbienceState, type GroundInfo } from '../shared/soundscape';
import { ZONE_THEMES } from '../shared/music';
import { ZoneId } from '../shared/terrain';
import { SUMMER, WINTER } from '../shared/seasons';

// A1: the soundscape — each land's ambience, the ground underfoot and the big moments.

const day: AmbienceState = { zone: ZoneId.Lanka, night: 0, rain: 0, city: 0, water: 0, season: SUMMER, cave: false, underwater: false };
const ground: GroundInfo = { zone: ZoneId.Meadows, onProp: false, bridge: false, inCity: false, wading: false, snow: 0, road: false };

describe('every land sounds like itself (A1)', () => {
  it('has an ambience for every zone', () => {
    expect(LANDS.length).toBe(ZONE_THEMES.length);
    expect(landSound(999)).toBe(LANDS[0]);
    for (const l of LANDS) {
      expect(l.wind).toBeGreaterThan(0);
      expect(l.wind).toBeLessThanOrEqual(1);
    }
  });

  it('gives each land its own birds, wind and water', () => {
    expect(landSound(ZoneId.Lanka).day).toContain('koel');
    expect(landSound(ZoneId.Yamato).day).toContain('warbler');
    expect(landSound(ZoneId.Yamato).nightInsects).toBe('bellcrickets');
    expect(landSound(ZoneId.Joseon).day).toContain('magpie');
    expect(landSound(ZoneId.Angkor).dayInsects).toBe('jungle');
    expect(landSound(ZoneId.Himalaya).wind).toBe(1);
    expect(landSound(ZoneId.Yala).water).toBe('surf');
    expect(landSound(ZoneId.Margin).paper).toBe(true);
    expect(landSound(ZoneId.Margin).day).toEqual([]);
  });
});

describe('ambience mix (A1)', () => {
  it('birds and cicadas by day; crickets and night birds after dark', () => {
    const d = ambienceMix(day);
    expect(d.birds).toBe(1);
    expect(d.insectKind).toBe('cicadas');
    const n = ambienceMix({ ...day, night: 0.9 });
    expect(n.insectKind).toBe('crickets');
    expect(n.birds).toBeLessThan(d.birds);
    // A land with no night birds is silent of them after dark.
    expect(ambienceMix({ ...day, zone: ZoneId.SilkRoad, night: 0.9 }).birds).toBe(0);
  });

  it('rain hushes the birds and insects and brings the frogs out', () => {
    const r = ambienceMix({ ...day, rain: 1, water: 0.5 });
    expect(r.birds).toBeLessThan(0.2);
    expect(r.insects).toBeLessThan(0.1);
    expect(r.frogs).toBeGreaterThan(0.5);
    expect(ambienceMix({ ...day, zone: ZoneId.Highlands, rain: 1, water: 1 }).frogs).toBe(0);
  });

  it('winter silences the insects; cities quieten the countryside', () => {
    expect(ambienceMix({ ...day, season: WINTER }).insects).toBe(0);
    const c = ambienceMix({ ...day, city: 1 });
    expect(c.birds).toBeLessThan(0.5);
    expect(c.wind).toBeLessThan(ambienceMix(day).wind);
  });

  it('water laps near lakes; surf always breaks on the southern shore', () => {
    expect(ambienceMix({ ...day, water: 0.8 }).water).toBe(0.8);
    expect(ambienceMix({ ...day, water: 0.8 }).surf).toBe(0);
    const shore = ambienceMix({ ...day, zone: ZoneId.Yala });
    expect(shore.surf).toBeGreaterThan(0);
    expect(shore.water).toBe(0);
  });

  it('caves drip and shut out the sky; under the water only the deep is heard', () => {
    const cave = ambienceMix({ ...day, cave: true });
    expect(cave.drips).toBe(1);
    expect(cave.birds).toBe(0);
    expect(cave.wind).toBeLessThan(0.1);
    const deep = ambienceMix({ ...day, underwater: true });
    expect(deep.birds + deep.insects + deep.wind + deep.frogs).toBe(0);
    expect(ambienceMix({ ...day, zone: ZoneId.Margin }).paper).toBeGreaterThan(0);
  });
});

describe('the ground underfoot (A1)', () => {
  it('reads water, bridges, props, snow, cities, roads and each land’s ground', () => {
    expect(surfaceAt(ground)).toBe('grass');
    expect(surfaceAt({ ...ground, wading: true, bridge: true })).toBe('water');
    expect(surfaceAt({ ...ground, onProp: true, bridge: true })).toBe('wood');
    expect(surfaceAt({ ...ground, onProp: true })).toBe('stone');
    expect(surfaceAt({ ...ground, snow: 1 })).toBe('snow');
    expect(surfaceAt({ ...ground, inCity: true })).toBe('stone');
    expect(surfaceAt({ ...ground, road: true })).toBe('dirt');
    expect(surfaceAt({ ...ground, zone: ZoneId.SilkRoad })).toBe('sand');
    expect(surfaceAt({ ...ground, zone: ZoneId.SilkRoad, road: true })).toBe('sand');
    expect(surfaceAt({ ...ground, zone: ZoneId.Himalaya })).toBe('gravel');
    expect(surfaceAt({ ...ground, zone: ZoneId.Angkor })).toBe('leaves');
    expect(surfaceAt({ ...ground, zone: ZoneId.Margin })).toBe('paper');
  });

  it('has a footstep for every surface, crunchy ones with grains', () => {
    for (const l of LANDS) expect(STEPS[l.ground]).toBeDefined();
    expect(STEPS.snow.grains).toBeGreaterThan(STEPS.stone.grains);
    expect(STEPS.wood.thump).toBeGreaterThan(0);
  });
});

describe('muffle (A1)', () => {
  it('under the water is most muffled, then down, then paused; otherwise clear', () => {
    const f = (paused: boolean, underwater: boolean, downed: boolean): number => muffleFor({ paused, underwater, downed });
    expect(f(false, false, false)).toBe(0);
    expect(f(true, false, false)).toBeGreaterThan(f(false, false, true));
    expect(f(false, false, true)).toBeGreaterThan(f(false, true, false));
    expect(f(true, true, true)).toBe(f(false, true, false));
  });
});
