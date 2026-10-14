import { describe, expect, it } from 'vitest';
import { BOUNTIES, MAX_GUARDS, TWIN_WINDOW, boardPos, bountyById, guardsFor, inSync } from '../shared/bounties';
import { CITIES, ZoneId } from '../shared/terrain';
import { isGameEvent } from '../shared/protocol';

describe('co-op contracts', () => {
  it('every city has a twin and a silent contract inside its walls', () => {
    const ids = new Set<string>();
    for (const [zone, list] of Object.entries(BOUNTIES)) {
      const c = CITIES[Number(zone) as ZoneId];
      expect(list.map((b) => b.kind).sort()).toEqual(['silent', 'twin']);
      for (const b of list) {
        expect(ids.has(b.id)).toBe(false);
        ids.add(b.id);
        expect(b.id).toMatch(/^[a-z0-9-]{1,32}$/);
        expect(bountyById(b.id)).toBe(b);
        for (const m of b.marks) expect(Math.hypot(m.x - c.x, m.z - c.z)).toBeLessThan(c.r - 4);
        if (b.kind === 'twin') {
          expect(b.marks).toHaveLength(2);
          expect(b.bonus).toBeDefined();
          // Far enough apart that one archer cannot cover both posts.
          expect(Math.hypot(b.marks[0].x - b.marks[1].x, b.marks[0].z - b.marks[1].z)).toBeGreaterThan(35);
        } else expect(b.marks).toHaveLength(1);
      }
      const [bx, bz] = boardPos(Number(zone) as ZoneId);
      expect(Math.hypot(bx - c.x, bz - c.z)).toBeLessThan(13);
    }
  });

  it('scales the guard with the party and judges the twin window', () => {
    expect(guardsFor(1, 1)).toBe(1);
    expect(guardsFor(1, 3)).toBe(5);
    expect(guardsFor(3, 4)).toBe(MAX_GUARDS);
    expect(inSync(10, 10 + TWIN_WINDOW)).toBe(true);
    expect(inSync(10, 10 + TWIN_WINDOW + 0.1)).toBe(false);
    expect(inSync(10, null)).toBe(false);
  });

  it('validates bounty and wanted pvp events', () => {
    expect(isGameEvent({ k: 'bounty', s: 'ask', id: 'b-galle-twins' })).toBe(true);
    expect(isGameEvent({ k: 'bounty', s: 'start', id: 'b-galle-twins' })).toBe(false);
    expect(isGameEvent({ k: 'bounty', s: 'start', id: 'b-galle-twins', e: [4, 9] })).toBe(true);
    expect(isGameEvent({ k: 'bounty', s: 'done', id: 'b-galle-twins', b: true })).toBe(true);
    expect(isGameEvent({ k: 'bounty', s: 'nope', id: 'x' })).toBe(false);
    expect(isGameEvent({ k: 'pvp', by: 'p1', dmg: 500, dead: true, head: false, w: 1, u: true })).toBe(true);
    expect(isGameEvent({ k: 'pvp', by: 'p1', dmg: 5, dead: false, head: false, w: 7 })).toBe(false);
  });
});
