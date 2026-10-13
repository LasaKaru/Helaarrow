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

describe('pet outfits and commands', () => {
  it('has free outfits and earned ones', async () => {
    const { OUTFIT_IDS, PET_OUTFITS, outfitUnlocked, isPetOutfit, PET_GO } = await import('../shared/pets');
    expect(OUTFIT_IDS.filter((id) => !PET_OUTFITS[id].unlock).length).toBeGreaterThanOrEqual(3);
    expect(outfitUnlocked('crown', {})).toBe(false);
    expect(outfitUnlocked('crown', { warden: 4 })).toBe(true);
    expect(isPetOutfit('bonnet')).toBe(true);
    expect(isPetOutfit('tophat')).toBe(false);
    expect(PET_GO.sniff).toBeGreaterThan(PET_GO.bark);
  });
  it('syncs the outfit with the look and pet events', async () => {
    const { sanitizeLook, isGameEvent } = await import('../shared/protocol');
    expect(sanitizeLook({ pet: 'dog', petOutfit: 'bell' }).petOutfit).toBe('bell');
    expect(sanitizeLook({ pet: 'dog', petOutfit: 'jetpack' }).petOutfit).toBeUndefined();
    expect(isGameEvent({ k: 'pet', p: 'cat', o: 'crown' })).toBe(true);
    expect(isGameEvent({ k: 'pet', p: 'cat', o: 'jetpack' })).toBe(false);
  });
});
