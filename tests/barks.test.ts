import { describe, expect, it } from 'vitest';
import { BARKS, BARK_RANGE, VOICE_OF, barkVolume, pickLine, type BarkKey } from '../shared/barks';

describe('voice barks', () => {
  it('every key has lines and every voice has a profile', () => {
    for (const k of Object.keys(BARKS) as BarkKey[]) {
      expect(BARKS[k].length, k).toBeGreaterThan(0);
      for (const line of BARKS[k]) expect(line.length).toBeLessThan(60);
    }
    expect(BARKS.spot).toContain('Halt, you wretched worm!');
    for (const v of Object.values(VOICE_OF)) expect(v.pitch).toBeGreaterThanOrEqual(0);
  });

  it('does not repeat the last line', () => {
    const last = BARKS.spot[0];
    for (let i = 0; i < 20; i++) expect(pickLine('spot', () => 0, last)).not.toBe(last);
  });

  it('fades with distance and goes silent past the range', () => {
    expect(barkVolume(0)).toBe(1);
    expect(barkVolume(BARK_RANGE * 0.5)).toBeLessThan(1);
    expect(barkVolume(BARK_RANGE)).toBe(0);
  });
});
