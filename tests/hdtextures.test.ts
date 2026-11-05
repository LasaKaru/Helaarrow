import { describe, expect, it } from 'vitest';
import { SLOTS, pickAsset } from '../scripts/hd-textures.mjs';

describe('the HD texture pack picker (R2)', () => {
  const assets = {
    grass_a: { name: 'Lush Meadow', tags: ['grass', 'green'], categories: ['terrain'], download_count: 10 },
    grass_b: { name: 'Dead Grass', tags: ['grass', 'dry'], categories: ['terrain'], download_count: 900 },
    rock_wall: { name: 'Castle Brick', tags: ['stone', 'brick', 'wall'], categories: ['man made'], download_count: 5000 },
    cliff: { name: 'Granite Cliff', tags: ['rock', 'cliff'], categories: ['terrain'], download_count: 300 },
    beach: { name: 'Coast Sand 01', tags: ['sand'], categories: ['terrain'], download_count: 50 },
    mud: { name: 'Brown Mud', tags: ['mud', 'soil'], categories: ['terrain'], download_count: 70 },
  };

  it('picks a fitting, popular texture per slot and skips the wrong kind', () => {
    expect(pickAsset(assets, 'grass')).toBe('grass_a');
    expect(pickAsset(assets, 'rock')).toBe('cliff');
    expect(pickAsset(assets, 'sand')).toBe('beach');
    expect(pickAsset(assets, 'soil')).toBe('mud');
    expect(Object.keys(SLOTS)).toEqual(['grass', 'soil', 'rock', 'sand']);
    expect(pickAsset({}, 'grass')).toBeNull();
  });
});
