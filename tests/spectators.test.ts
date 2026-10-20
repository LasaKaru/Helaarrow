import { describe, expect, it } from 'vitest';
import { SPECTATE, arcSpots, bowPose, cheerPose, ringSpots } from '../shared/spectators';

describe('crowd reactions (G5)', () => {
  it('rings onlookers round a fight at a safe distance, all facing it', () => {
    const spots = ringSpots(10, -5, 14, SPECTATE.ring[0], SPECTATE.ring[1], 3);
    expect(spots).toHaveLength(14);
    for (const s of spots) {
      const d = Math.hypot(s.x - 10, s.z + 5);
      expect(d).toBeGreaterThanOrEqual(SPECTATE.ring[0] - 1e-6);
      expect(d).toBeLessThanOrEqual(SPECTATE.ring[1] + 1e-6);
      // Facing the middle.
      const want = Math.atan2(10 - s.x, -5 - s.z);
      expect(Math.cos(s.yaw - want)).toBeGreaterThan(0.999);
    }
  });

  it('keeps archery onlookers behind and beside the shooting line, never in front', () => {
    const facing = 0; // shooting toward +z
    const spots = arcSpots(0, 0, facing, 18, SPECTATE.arc[0], SPECTATE.arc[1], 1);
    for (const s of spots) {
      // In front would be z > 0 within a narrow cone ahead; nobody stands there.
      const ahead = s.z / Math.hypot(s.x, s.z);
      expect(ahead).toBeLessThan(0.36);
      // They look roughly down the range.
      expect(Math.cos(s.yaw - facing)).toBeGreaterThan(0.9);
    }
  });

  it('cheers with arms up and a hop, then settles; bows and straightens', () => {
    const mid = cheerPose(0.8);
    expect(mid.arms).toBeLessThan(-2);
    expect(cheerPose(SPECTATE.cheer + 0.1)).toEqual({ hop: 0, arms: 0 });
    expect(cheerPose(-0.1)).toEqual({ hop: 0, arms: 0 });
    expect(Math.max(...Array.from({ length: 20 }, (_, i) => cheerPose(i * 0.1).hop))).toBeGreaterThan(0.1);
    expect(bowPose(SPECTATE.bow / 2)).toBeGreaterThan(0.6);
    expect(bowPose(0)).toBe(0);
    expect(bowPose(SPECTATE.bow + 0.1)).toBe(0);
  });
});
