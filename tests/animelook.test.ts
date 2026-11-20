import { describe, expect, it } from 'vitest';
import { LOOKS, LOOK_NAMES, LOOK_PARAMS, animeWashFor, groundFor, inkWashFor, isLook, rampLevels } from '../shared/look';
import { ZoneId } from '../shared/terrain';

const luma = (c: number): number => (((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)) / 3;

describe('the Anime look', () => {
  it('is a fourth look beside Ink, Painted and Realistic', () => {
    expect(LOOKS).toEqual(['ink', 'painted', 'realistic', 'anime']);
    expect(isLook('anime')).toBe(true);
    expect(LOOK_NAMES.anime).toBe('Anime');
  });

  it('draws bold lines on a paper sky, stone block by block, and bursts hits in ink', () => {
    const a = LOOK_PARAMS.anime;
    expect(a.lines).toBeGreaterThan(1);
    expect(a.sky).toBe(0);
    expect(a.ramp).toBe('cel');
    expect(a.wash && a.inkBursts).toBe(true);
    expect(a.masonry).toBe(1);
    for (const l of ['ink', 'painted', 'realistic'] as const) expect(LOOK_PARAMS[l]).toMatchObject({ wash: false, masonry: 0, inkBursts: false });
  });

  it('shades in two cel tones', () => {
    const levels = [...new Set(rampLevels('cel'))];
    expect(levels).toHaveLength(2);
    expect(Math.max(...levels)).toBe(255);
  });

  it('colours every land in, in paler washes of its own ground', () => {
    for (const z of Object.values(ZoneId).filter((v): v is ZoneId => typeof v === 'number')) {
      const w = animeWashFor(z);
      expect(w.wash, String(z)).toBeGreaterThan(0);
      expect(w.clump).toBe(1);
      if (inkWashFor(z).wash > 0) continue;
      expect(luma(w.ground!.grass!), String(z)).toBeGreaterThan(luma(groundFor(z).grass));
    }
    // A land with its own wash keeps it.
    expect(animeWashFor(ZoneId.Angkor)).toBe(inkWashFor(ZoneId.Angkor));
  });
});
