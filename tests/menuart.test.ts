import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { DEFAULT_SETTINGS, loadSettings } from '../src/game/Settings';

const mem: Record<string, string> = {};
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
afterEach(() => { for (const k of Object.keys(mem)) delete mem[k]; });

describe('the illustrated title screen', () => {
  it('is off by default, can be turned on, and drops anything unknown', () => {
    expect(DEFAULT_SETTINGS.menuArt).toBe('live');
    mem['helarrow.settings.v1'] = JSON.stringify({ menuArt: 'illustrated' });
    expect(loadSettings().menuArt).toBe('illustrated');
    mem['helarrow.settings.v1'] = JSON.stringify({ menuArt: 'movie' });
    expect(loadSettings().menuArt).toBe('live');
  });

  it('ships its key art, small enough for the web build', () => {
    const art = new URL('../public/brand/menu-art.jpg', import.meta.url);
    expect(fs.existsSync(art)).toBe(true);
    expect(fs.statSync(art).size).toBeLessThan(600 * 1024);
  });
});
