import { describe, expect, it } from 'vitest';
import { STORE_ASSETS, shotCamera } from '../shared/storeassets';

describe('Steam store art (F50)', () => {
  it('has every image Steam asks for at its required size', () => {
    const size = Object.fromEntries(STORE_ASSETS.map((a) => [a.id, `${a.w}x${a.h}`]));
    expect(size).toEqual({
      header_capsule: '920x430', small_capsule: '462x174', main_capsule: '1232x706', vertical_capsule: '748x896',
      page_background: '1438x810', library_capsule: '600x900', library_header: '920x430', library_hero: '3840x1240', library_logo: '1280x720',
    });
  });

  it('frames the subject: camera above the ground, looking toward (and left of) it', () => {
    for (const a of STORE_ASSETS) {
      if (!a.shot) continue;
      const c = shotCamera(a.shot, () => 0);
      expect(c.pos[1]).toBeGreaterThan(c.target[1]);
      const d = Math.hypot(c.pos[0] - a.shot.target[0], c.pos[2] - a.shot.target[1]);
      expect(d).toBeCloseTo(a.shot.dist, 3);
    }
    // A positive shift puts the subject on the right of the frame.
    const s = { zone: 0, target: [0, 0] as [number, number], h: 0, yaw: 0, dist: 100, up: 10, shift: 20 };
    const c = shotCamera(s, () => 0);
    const f = [c.target[0] - c.pos[0], c.target[2] - c.pos[2]];
    const right = [-f[1], f[0]];
    const toSubject = [0 - c.pos[0], 0 - c.pos[2]];
    expect(toSubject[0] * right[0] + toSubject[1] * right[1]).toBeGreaterThan(0);
  });
});
