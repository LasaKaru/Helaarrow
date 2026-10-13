import { describe, expect, it } from 'vitest';
import { ASHGRAVE_PHASES, VILLAINS, bossPhase } from '../shared/villains';
import { CHAPTERS } from '../shared/story';
import { sanitizeLook } from '../shared/protocol';

describe('the Red Quill', () => {
  it('every assassination target has a human look', () => {
    for (const c of CHAPTERS) for (const s of c.steps) if (s.goal.kind === 'assassinate') expect(VILLAINS[s.goal.name], s.goal.name).toBeDefined();
    for (const v of Object.values(VILLAINS)) expect(sanitizeLook(v.look)).toEqual(v.look);
  });

  it('Ashgrave escalates through three phases', () => {
    expect(ASHGRAVE_PHASES).toHaveLength(3);
    expect(bossPhase(1)).toBe(0);
    expect(bossPhase(0.6)).toBe(1);
    expect(bossPhase(0.2)).toBe(2);
    for (let i = 1; i < ASHGRAVE_PHASES.length; i++) expect(ASHGRAVE_PHASES[i].at).toBeLessThan(ASHGRAVE_PHASES[i - 1].at);
  });
});
