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
    expect(yaksha).toMatch(/kind === EnemyKind\.Grunt \? \{ model: 'goblin'/);
  });

  it('Arun wears his model', () => {
    expect(heroById('arun').look.model).toBe('arun');
  });
});
