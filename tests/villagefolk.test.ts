import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, sanitizeLook } from '../shared/protocol';
import { humanLook } from '../shared/factions';
import { ZoneId } from '../shared/terrain';
import { rng } from '../shared/civilians';
import { villageLook } from '../src/game/VillageLife';

describe('village folk and the masked warrior (reference art)', () => {
  it('dresses grown-ups, children and toddlers like the references, all barefoot', () => {
    const r = rng(5);
    const adult = villageLook(DEFAULT_LOOK, 'adult', r);
    expect(adult).toMatchObject({ outfit: 'wrap', barefoot: true, legs: DEFAULT_LOOK.skin, headgear: 'none' });
    expect(adult.age).toBeUndefined();
    expect(villageLook(DEFAULT_LOOK, 'child', r)).toMatchObject({ outfit: 'rags', age: 'child', charm: 'pendant', barefoot: true });
    expect(villageLook(DEFAULT_LOOK, 'toddler', r)).toMatchObject({ outfit: 'drape', age: 'toddler', charm: 'rattle', barefoot: true });
  });

  it('masks the Red Quill captains and the ronin captain of Yamato as oni warriors', () => {
    for (const z of [ZoneId.Meadows, ZoneId.Lanka, ZoneId.Nile]) {
      expect(humanLook('redquill', 'captain', z, 3)).toMatchObject({ headgear: 'oni', outfit: 'samurai', hairStyle: 'long', cape: '#e0102f' });
      expect(humanLook('redquill', 'blade', z, 3).headgear).toBe('mask');
    }
    expect(humanLook('mercs', 'captain', ZoneId.Yamato, 2)).toMatchObject({ headgear: 'oni', outfit: 'samurai' });
    expect(humanLook('mercs', 'captain', ZoneId.Rhine, 2).headgear).not.toBe('oni');
  });

  it('a player may go barefoot or carry a charm, but is never a child over the wire', () => {
    const l = sanitizeLook({ ...DEFAULT_LOOK, barefoot: true, charm: 'rattle', age: 'toddler', outfit: 'samurai', headgear: 'oni' });
    expect(l).toMatchObject({ barefoot: true, charm: 'rattle', outfit: 'samurai', headgear: 'oni' });
    expect(l.age).toBeUndefined();
    expect(sanitizeLook({ ...DEFAULT_LOOK, charm: 'sword' }).charm).toBeUndefined();
  });
});
