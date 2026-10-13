import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS } from '../shared/achievements';
import { cloudSlotFile, pickNewer, steamApiName, steamManifest, steamStatName, STEAM_STATS } from '../shared/steam';
import { padStyleFromId, resolvePadStyle, styleGlyph } from '../src/core/padGlyphs';

describe('Steam achievements', () => {
  it('turns ids into valid, unique API names', () => {
    expect(steamApiName('first-stroke')).toBe('FIRST_STROKE');
    const names = ACHIEVEMENTS.map((a) => steamApiName(a.id));
    for (const n of names) expect(n).toMatch(/^[A-Z0-9_]{1,64}$/);
    expect(new Set(names).size).toBe(names.length);
  });

  it('lists every achievement in the manifest, secrets hidden, with progress stats', () => {
    const rows = steamManifest();
    expect(rows).toHaveLength(ACHIEVEMENTS.length);
    expect(rows.filter((r) => r.hidden).length).toBe(ACHIEVEMENTS.filter((a) => a.secret).length);
    const banish = rows.find((r) => r.apiName === 'FIRST_STROKE')!;
    expect(banish.stat).toBe('STAT_BANISH');
    for (const s of STEAM_STATS) expect(steamStatName(s)).toMatch(/^STAT_[A-Z0-9_]+$/);
  });

  it('keeps the checked-in partner-site list in sync (npm run steam:achievements)', () => {
    const file = JSON.parse(readFileSync(new URL('../desktop/steam/achievements.json', import.meta.url), 'utf8'));
    expect(file).toEqual(steamManifest());
  });
});

describe('Steam Cloud saves', () => {
  it('keeps the newer copy and never loses a local save to a missing cloud one', () => {
    expect(pickNewer({ updated: 5 }, { updated: 9 })).toBe('cloud');
    expect(pickNewer({ updated: 9 }, { updated: 5 })).toBe('local');
    expect(pickNewer({ updated: 9 }, { updated: 9 })).toBe('local');
    expect(pickNewer({ updated: 1 }, null)).toBe('local');
    expect(pickNewer(null, { updated: 1 })).toBe('cloud');
    expect(pickNewer(null, null)).toBe('none');
    expect(cloudSlotFile(2)).toBe('slot2.json');
  });
});

describe('controller glyphs', () => {
  it('recognises controller families from the Gamepad id', () => {
    expect(padStyleFromId('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
    expect(padStyleFromId('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('nintendo');
    expect(padStyleFromId('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(padStyleFromId('Steam Deck Controller')).toBe('xbox');
    expect(resolvePadStyle('nintendo', 'Xbox')).toBe('nintendo');
  });

  it('translates chords token by token', () => {
    expect(styleGlyph('LB+X', 'playstation')).toBe('L1+□');
    expect(styleGlyph('View+B', 'playstation')).toBe('Create+○');
    expect(styleGlyph('RT', 'nintendo')).toBe('ZR');
    expect(styleGlyph('A', 'nintendo')).toBe('B');
    expect(styleGlyph('D↑', 'playstation')).toBe('D↑');
    expect(styleGlyph('LB+X', 'xbox')).toBe('LB+X');
  });
});
