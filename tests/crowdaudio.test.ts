import { describe, expect, it } from 'vitest';
import { CROWD_AUDIO, cheerLevel, falloff, murmurLevel, nextIn } from '../shared/crowdaudio';

describe('crowd sound (G7)', () => {
  it('grows the murmur quickly with the first few people, then levels off', () => {
    expect(murmurLevel(0)).toBe(0);
    expect(murmurLevel(5)).toBeGreaterThan(0.35);
    expect(murmurLevel(20)).toBeGreaterThan(murmurLevel(5));
    expect(murmurLevel(20) - murmurLevel(5)).toBeGreaterThan(murmurLevel(70) - murmurLevel(55));
    expect(murmurLevel(CROWD_AUDIO.full)).toBe(1);
    expect(murmurLevel(1000)).toBe(1);
  });

  it('turns cheering up to a roar and back down', () => {
    expect(cheerLevel(0)).toBe(0);
    expect(cheerLevel(CROWD_AUDIO.cheerFull / 2)).toBeCloseTo(0.5);
    expect(cheerLevel(500)).toBe(1);
  });

  it('fades spot sounds with distance and spaces them out', () => {
    expect(falloff(0, 40)).toBe(1);
    expect(falloff(40, 40)).toBe(0);
    expect(falloff(80, 40)).toBe(0);
    expect(falloff(10, 40)).toBeGreaterThan(falloff(30, 40));
    expect(nextIn(CROWD_AUDIO.callEvery, 0)).toBe(CROWD_AUDIO.callEvery[0]);
    expect(nextIn(CROWD_AUDIO.callEvery, 1)).toBe(CROWD_AUDIO.callEvery[1]);
  });
});
