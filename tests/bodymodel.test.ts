import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { BODY_MODELS, BODY_MODEL_NAMES, sanitizeLook } from '../shared/protocol';
import { heroById } from '../shared/heroes';

describe('worn 3D models', () => {
  it('keeps a known model and drops anything else from a save or another player', () => {
    expect(sanitizeLook({ model: 'arun' }).model).toBe('arun');
    expect(sanitizeLook({ model: '../../etc/passwd' }).model).toBeUndefined();
    expect(sanitizeLook({ model: 'ARUN' }).model).toBeUndefined();
    expect(sanitizeLook({}).model).toBeUndefined();
  });

  it('ships every model and names it', () => {
    for (const id of BODY_MODELS) {
      expect(fs.statSync(new URL(`../public/models/${id}.glb`, import.meta.url)).size).toBeGreaterThan(1000);
      expect(BODY_MODEL_NAMES[id]).toBeTruthy();
    }
  });

  it('ships the goblin raider, the Grunt\'s body', () => {
    const src = fs.readFileSync(new URL('../src/characters/RiggedBody.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/goblin: \{ file: 'models\/goblin\.glb'/);
    expect(fs.statSync(new URL('../public/models/goblin.glb', import.meta.url)).size).toBeGreaterThan(1000);
    const yaksha = fs.readFileSync(new URL('../src/ai/Yaksha.ts', import.meta.url), 'utf8');
    expect(yaksha).toMatch(/kind !== EnemyKind\.Warden \? \{ model: 'goblin'/);
  });

  it('dresses the world: villagers, captains and the default hero', () => {
    for (const id of ['ranger', 'baby', 'fisherman', 'elder', 'boy', 'woman', 'monk', 'musician', 'guard', 'samurai', 'ronin', 'elowen', 'raven', 'torii', 'lion', 'horse', 'door', 'van', 'house', 'elephant', 'elephant-statue', 'stall-cloth', 'stall-a', 'stall-b', 'stall-c', 'stall-meat-a', 'stall-meat-b', 'pagoda', 'clock-tower', 'stone-house', 'mei', 'oldman', 'grandma']) expect(fs.statSync(new URL(`../public/models/${id}.glb`, import.meta.url)).size).toBeGreaterThan(1000);
    expect(heroById('ranger').look.model).toBe('ranger');
    // Only hero models are taken from a save or another player.
    expect(sanitizeLook({ model: 'elder' }).model).toBeUndefined();
    expect(sanitizeLook({ model: 'ranger' }).model).toBe('ranger');
  });

  it('Arun wears his model', () => {
    expect(heroById('arun').look.model).toBe('arun');
  });
});

describe('warband captains and fighters', () => {
  it('the oni warriors and their swordsmen are samurai; other captains old warriors; sellswords armoured', async () => {
    const { humanLook } = await import('../shared/factions');
    const { ZoneId } = await import('../shared/terrain');
    expect(humanLook('bandits', 'captain', ZoneId.Lanka, 3).model).toBe('elder');
    expect(humanLook('bandits', 'blade', ZoneId.Lanka, 3).model).toBeUndefined();
    expect(humanLook('redquill', 'captain', ZoneId.Lanka, 3).model).toBe('samurai');
    expect(humanLook('redquill', 'blade', ZoneId.Lanka, 3).model).toBe('samurai');
    expect(humanLook('bandits', 'blade', ZoneId.Yamato, 3).model).toBe('samurai');
    expect(humanLook('mercs', 'spear', ZoneId.Lanka, 3).model).toBe('guard');
    expect(humanLook('mercs', 'shield', ZoneId.Lanka, 3).model).toBeUndefined();
    expect(humanLook('guild', 'captain', ZoneId.Lanka, 3).model).toBe('ronin');
    expect(humanLook('guild', 'scout', ZoneId.Lanka, 3).model).toBe('ronin');
  });
});

describe('the people of the world', () => {
  it('the watch, the saffron monks and the street musician wear their models', async () => {
    const { GUARD_LOOKS } = await import('../shared/villains');
    expect(GUARD_LOOKS.watch.look.model).toBe('guard');
    const missions = fs.readFileSync(new URL('../shared/missions.ts', import.meta.url), 'utf8');
    expect(missions.match(/model: 'monk'/g)?.length).toBe(2);
    const regulars = fs.readFileSync(new URL('../src/game/Regulars.ts', import.meta.url), 'utf8');
    expect(regulars).toMatch(/role === 'musician' \? \{ \.\.\.civ\.look, model: 'musician'/);
  });
});

describe('the roster', () => {
  it('offers only the heroes with a full model', async () => {
    const { PLAYABLE, isPlayable } = await import('../shared/heroes');
    expect(PLAYABLE.map((h) => h.id).sort()).toEqual(['arun', 'elowen', 'mei', 'ranger']);
    expect(isPlayable('nila')).toBe(false);
  });
});

describe('everyone wears a model', () => {
  it('a person given none gets the one that fits their look', async () => {
    const { dressModel } = await import('../shared/dress');
    const { DEFAULT_LOOK } = await import('../shared/protocol');
    const man = { ...DEFAULT_LOOK, hairStyle: 'short' as const, outfit: 'pants' as const, headgear: 'none' as const, build: 1 };
    expect(dressModel({ ...man, age: 'toddler' })).toBe('baby');
    expect(dressModel({ ...man, age: 'child' })).toBe('boy');
    expect(dressModel({ ...man, outfit: 'robe', top: '#f2a01e' })).toBe('monk');
    expect(dressModel({ ...man, outfit: 'robe', top: '#3a3a3a' })).toBe('elder');
    expect(dressModel({ ...man, headgear: 'oni' })).toBe('samurai');
    expect(dressModel({ ...man, hairStyle: 'bun' })).toBe('woman');
    expect(dressModel({ ...man, headgear: 'hood' })).toBe('ronin');
    expect(dressModel({ ...man, build: 1.15 })).toBe('guard');
    expect(dressModel(man)).toBe('fisherman');
    expect(dressModel({ ...man, hair: '#d0d0d0' })).toBe('oldman');
    expect(dressModel({ ...man, hair: '#e8e8e8', hairStyle: 'bun', outfit: 'skirt' })).toBe('grandma');
    expect(dressModel({ ...man, model: 'arun' })).toBe('arun');
  });
});
