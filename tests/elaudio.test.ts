import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EL_AMB, EL_SFX, ZONE_BED, allTracks, ambienceMix, sfxFiles, stingerTrack, trackFor, zoneTrack, type AmbMixState } from '../shared/elaudio';
import { CITY_THEMES } from '../shared/music';
import { LANDS } from '../shared/soundscape';
import { WINTER } from '../shared/seasons';
import type { CityStyle } from '../shared/terrain';

const CITIES = Object.keys(CITY_THEMES) as CityStyle[];
const day: AmbMixState = { zone: 1, night: 0, rain: 0, city: 0, water: 0, season: null, cave: false, underwater: false };

describe('recorded effects, ambience and score (ElevenLabs)', () => {
  it('ships every effect and ambience bed, and nothing unlisted', () => {
    const want = new Set<string>();
    for (const name of Object.keys(EL_SFX)) for (const f of sfxFiles(name)) want.add(f);
    for (const a of EL_AMB) want.add(`${a}.ogg`);
    for (const f of want) {
      const p = `public/sfx/el/${f}`;
      expect(existsSync(p), p).toBe(true);
      expect(statSync(p).size, p).toBeGreaterThan(1000);
    }
    expect(readdirSync('public/sfx/el').filter((f) => f.endsWith('.ogg')).sort()).toEqual([...want].sort());
    expect(want.size).toBe(95);
  });

  it('names variants name_1..n', () => {
    expect(sfxFiles('bow_release')).toEqual(['bow_release_1.ogg', 'bow_release_2.ogg', 'bow_release_3.ogg']);
    expect(sfxFiles('slam')).toEqual(['slam.ogg']);
    expect(sfxFiles('nonsense')).toEqual([]);
  });

  it('has a track for every land, city, cue and stinger, and no stray files', () => {
    const tracks = allTracks(CITIES);
    expect(tracks.length).toBe(66);
    for (const id of tracks) {
      const p = `public/music/${id}.ogg`;
      expect(existsSync(p), p).toBe(true);
      expect(statSync(p).size, p).toBeGreaterThan(5000);
    }
    expect(readdirSync('public/music').filter((f) => f.endsWith('.ogg')).map((f) => f.slice(0, -4)).sort()).toEqual([...tracks].sort());
  });

  it('picks the track for each cue', () => {
    expect(trackFor('silence', 3, null)).toBeNull();
    expect(trackFor('explore', 7, null)).toBe('zone_07');
    expect(trackFor('war', 0, null)).toBe('cue_siege');
    expect(trackFor('city', 4, 'edo')).toBe('city_edo');
    expect(trackFor('city', 4, null)).toBe('zone_04');
    expect(trackFor('boss', 0, null)).toBe('cue_boss');
    expect(zoneTrack(99)).toBe('zone_24');
    expect(zoneTrack(-3)).toBe('zone_00');
    expect(stingerTrack('levelup')).toBe('st_levelup');
  });

  it('gives every land a bed', () => {
    expect(ZONE_BED.length).toBe(LANDS.length);
    for (const b of ZONE_BED) expect(EL_AMB).toContain(b);
  });

  it('mixes the beds for the hour, the weather, the town and the water', () => {
    expect(ambienceMix(day)).toEqual({ amb_highland: 1 });
    const night = ambienceMix({ ...day, night: 1 });
    expect(night.amb_night).toBe(1);
    expect(night.amb_highland).toBeUndefined();
    // Nothing sings in the Margin at night: its bed stays.
    expect(ambienceMix({ ...day, zone: 10, night: 1 })).toEqual({ amb_ink: 1 });
    expect(ambienceMix({ ...day, rain: 0.6 }).amb_rain).toBeCloseTo(0.6);
    expect(ambienceMix({ ...day, city: 1 }, 'sinhala').amb_bazaar).toBe(1);
    expect(ambienceMix({ ...day, city: 1 }, 'tudor').amb_city).toBe(1);
    expect(ambienceMix({ ...day, city: 1 }, 'tudor').amb_highland).toBeCloseTo(0.25);
    expect(ambienceMix({ ...day, water: 1 }).amb_river).toBeGreaterThan(0.3);
    expect(ambienceMix({ ...day, zone: 8, water: 1 }).amb_coast).toBeGreaterThan(0.3);
    expect(ambienceMix({ ...day, season: WINTER }).amb_snow).toBe(1);
    expect(ambienceMix({ ...day, zone: 24, season: WINTER }).amb_desert).toBe(1);
    expect(ambienceMix({ ...day, underwater: true, rain: 1 })).toEqual({});
    expect(ambienceMix({ ...day, cave: true }).amb_highland).toBeCloseTo(0.25);
    for (let z = 0; z < 25; z++) for (const n of [0, 0.5, 1]) {
      for (const v of Object.values(ambienceMix({ ...day, zone: z, night: n, rain: 1, city: 0.5, water: 1 }, 'kandyan'))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});
