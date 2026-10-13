import { describe, expect, it } from 'vitest';
import { PETS, PET_IDS, followGoal, isPetId, petUnlocked } from '../shared/pets';
import { DEFAULT_LOOK, sanitizeLook } from '../shared/protocol';

describe('pets', () => {
  it('has five companions plus none', () => {
    expect(PET_IDS).toContain('none');
    expect(PET_IDS.filter((p) => p !== 'none')).toHaveLength(5);
    for (const id of PET_IDS) expect(PETS[id].id).toBe(id);
  });

  it('unlocks by lifetime stats', () => {
    expect(petUnlocked('dog', {})).toBe(true);
    expect(petUnlocked('mongoose', {})).toBe(false);
    expect(petUnlocked('mongoose', { saved: 10 })).toBe(true);
    expect(petUnlocked('peacock', { sync: 1 })).toBe(false);
    expect(petUnlocked('calf', { chapter: 12 })).toBe(true);
  });

  it('follows behind its owner', () => {
    // Owner at origin facing +z: the goal is behind (negative z).
    const g = followGoal(0, 0, 0, 0, -2, 2.4, 1);
    expect(g.z).toBeLessThan(0);
    expect(g.run).toBe(false);
    expect(followGoal(0, 0, 0, 30, 30, 2.4, 1).run).toBe(true);
  });

  it('syncs through the look, dropping junk', () => {
    expect(isPetId('dog')).toBe(true);
    expect(isPetId('dragon')).toBe(false);
    expect(sanitizeLook({ ...DEFAULT_LOOK, pet: 'cat' }).pet).toBe('cat');
    expect(sanitizeLook({ ...DEFAULT_LOOK, pet: 'dragon' }).pet).toBeUndefined();
    expect(sanitizeLook({ ...DEFAULT_LOOK, pet: 'none' })).toEqual(DEFAULT_LOOK);
  });
});
