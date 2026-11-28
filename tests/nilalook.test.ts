import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, sanitizeLook } from '../shared/protocol';
import { HEROES, heroById } from '../shared/heroes';
import { DEFAULT_SETTINGS, loadSettings } from '../src/game/Settings';

const mem: Record<string, string> = {};
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
afterEach(() => { for (const k of Object.keys(mem)) delete mem[k]; });

const OLD_NILA = { hair: '#4b3fd1', skin: '#f3c9a8', cape: '#e0102f', top: '#d9d9de', skirt: '#4a4a52', legs: '#e8752a', bow: '#b5121b', inkReactive: true, height: 1, build: 1, hairStyle: 'bob', outfit: 'skirt', capeStyle: 'long', headgear: 'none' };

describe('Nila, the ranger in the feathered cap', () => {
  it('wears the tunic, the feathered cap and pointed ears', () => {
    const nila = HEROES.find((h) => h.id === 'nila')!;
    expect(nila.look).toMatchObject({ outfit: 'tunic', headgear: 'cap', hairStyle: 'long', ears: 'pointed' });
  });

  it('keeps pointed ears over the wire and drops anything else', () => {
    expect(sanitizeLook({ ...DEFAULT_LOOK, ears: 'pointed' }).ears).toBe('pointed');
    expect(sanitizeLook({ ...DEFAULT_LOOK, ears: 'round' }).ears).toBeUndefined();
    expect(sanitizeLook({ ...DEFAULT_LOOK, ears: 'horns' }).ears).toBeUndefined();
    expect(sanitizeLook({ ...DEFAULT_LOOK, outfit: 'tunic', headgear: 'cap' })).toMatchObject({ outfit: 'tunic', headgear: 'cap' });
  });

  it('a new player starts as Kumara, the forest ranger (a rigged model)', () => {
    mem['helarrow.settings.v1'] = JSON.stringify({ quality: 'low' });
    const s = loadSettings();
    expect(s.hero).toBe('ranger');
    expect(s.look).toEqual(heroById('ranger').look);
    expect(s.look.model).toBe('ranger');
    expect(DEFAULT_SETTINGS.name).toBe('Kumara');
  });

  it("Nila's old default look becomes the new one, keeping what the player chose", () => {
    mem['helarrow.settings.v1'] = JSON.stringify({ hero: 'nila', look: { ...OLD_NILA, skin: '#c98e62', height: 1.05, pet: 'cat' } });
    const look = loadSettings().look;
    expect(look).toMatchObject({ outfit: 'tunic', headgear: 'cap', ears: 'pointed', cape: DEFAULT_LOOK.cape, skin: '#c98e62', height: 1.05, pet: 'cat' });
  });

  it('a look the player made their own is left alone', () => {
    mem['helarrow.settings.v1'] = JSON.stringify({ hero: 'nila', look: { ...OLD_NILA, hairStyle: 'twin' } });
    expect(loadSettings().look).toMatchObject({ hairStyle: 'twin', outfit: 'skirt', headgear: 'none' });
    expect(loadSettings().look.ears).toBeUndefined();
  });
});
