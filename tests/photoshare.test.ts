import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { weekIndex } from '../shared/challenges';
import { FEATURED_COUNT, cleanSubmission, featuredFor, upsert, type PhotoSubmission } from '../shared/photoshare';

const require = createRequire(import.meta.url);
const NOW = Date.UTC(2026, 10, 4, 12);
const JPEG = `data:image/jpeg;base64,/9j/${'A'.repeat(4000)}`;
const sub = (o: Record<string, unknown> = {}): Record<string, unknown> => ({ id: 'abcdefgh1234', week: weekIndex(NOW), score: 640, name: 'Lasa', thumb: JPEG, ...o });

describe('weekly featured photos (L3)', () => {
  it('takes a clean JPEG for this week (or last), and refuses the rest', () => {
    const ok = cleanSubmission(sub(), NOW);
    expect(typeof ok).toBe('object');
    expect((ok as PhotoSubmission).approved).toBe(false);
    expect(typeof cleanSubmission(sub({ week: weekIndex(NOW) - 1 }), NOW)).toBe('object');
    expect(cleanSubmission(sub({ week: weekIndex(NOW) - 2 }), NOW)).toBe('wrong week');
    expect(cleanSubmission(sub({ thumb: 'data:image/png;base64,iVBOR' }), NOW)).toBe('not a jpeg');
    expect(cleanSubmission(sub({ thumb: `data:image/jpeg;base64,${'A'.repeat(4000)}` }), NOW)).toBe('not a jpeg');
    expect(cleanSubmission(sub({ thumb: `data:image/jpeg;base64,/9j/${'A'.repeat(100_000)}` }), NOW)).toBe('too big');
    expect(cleanSubmission(sub({ score: 5000 }), NOW)).toBe('bad score');
    expect(cleanSubmission(sub({ id: 'x' }), NOW)).toBe('bad id');
    expect((cleanSubmission(sub({ name: '<script>Bob</script>' }), NOW) as PhotoSubmission).name).toBe('scriptBobscript');
  });

  it('keeps each player’s best of the week, and features only approved photos, best first', () => {
    let list: PhotoSubmission[] = [];
    const w = weekIndex(NOW);
    for (let i = 0; i < 9; i++) list = upsert(list, { ...(cleanSubmission(sub({ id: `player${i}xxxx`, score: 100 + i * 50 }), NOW) as PhotoSubmission), approved: i % 2 === 0 });
    list = upsert(list, { ...(cleanSubmission(sub({ id: 'player0xxxx', score: 50 }), NOW) as PhotoSubmission) });
    expect(list.filter((s) => s.id === 'player0xxxx')[0].score).toBe(100);
    const f = featuredFor(list, w);
    expect(f.length).toBeLessThanOrEqual(FEATURED_COUNT);
    expect(f.map((x) => x.score)).toEqual([500, 400, 300, 200, 100]);
  });
});

describe('Steam screenshots from the desktop build (L3)', () => {
  const shots = require('../desktop/screenshots.cjs');
  // A 1x1 PNG.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  it('reads PNG sizes and refuses anything that is not a PNG', () => {
    expect(shots.pngSize(shots.decodePng(PNG))).toEqual({ width: 1, height: 1 });
    expect(shots.decodePng('data:image/jpeg;base64,/9j/AAAA')).toBeNull();
    expect(shots.decodePng('data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).toBeNull();
    expect(shots.cleanLocation('Ravana’s Kingdom <img>')).toBe('Ravana’s Kingdom img');
  });

  it('finds the Steam API library steamworks.js ships for each platform', () => {
    // A fixed folder: the unit-test job does not install the desktop shell's packages.
    const base = path.join('app', 'resources', 'app.asar', 'node_modules', 'steamworks.js');
    const win = shots.steamApiPath('win32', 'x64', base);
    expect(win).toMatch(/steam_api64\.dll$/);
    // Taken from outside the app archive (asarUnpack), since a DLL cannot load from inside it.
    expect(win).toContain(`app.asar.unpacked${path.sep}`);
    expect(shots.steamApiPath('linux', 'x64', base)).toMatch(/libsteam_api\.so$/);
    expect(shots.steamApiPath('darwin', 'arm64', base)).toMatch(/libsteam_api\.dylib$/);
    expect(shots.steamApiPath('linux', 'arm64', base)).toBeNull();
    expect(shots.steamApiPath('win32', 'x64', null)).toBeNull();
  });

  it('saves to Pictures/HELARROW and adds to the Steam library when Steam is running', () => {
    const pictures = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-pics-'));
    const calls: unknown[][] = [];
    const fake = { self: {}, add: (...a: unknown[]) => { calls.push(['add', ...a]); return 42; }, setLocation: (...a: unknown[]) => { calls.push(['loc', ...a]); return true; } };
    const r = shots.savePhoto(PNG, 'The Hill Country', { pictures, steamActive: true, load: () => fake });
    expect(r.ok).toBe(true);
    expect(r.steam).toBe(true);
    expect(fs.existsSync(r.path)).toBe(true);
    expect(calls[0].slice(2)).toEqual([r.path, null, 1, 1]);
    expect(calls[1][3]).toBe('The Hill Country');
    // No Steam: saved, not added.
    const off = shots.savePhoto(PNG, 'x', { pictures, steamActive: false, load: () => fake });
    expect(off.steam).toBe(false);
    expect(off.ok).toBe(true);
    // Steam refused (handle 0): still saved.
    const refused = shots.savePhoto(PNG, 'x', { pictures, steamActive: true, load: () => ({ ...fake, add: () => 0 }) });
    expect(refused.steam).toBe(false);
    fs.rmSync(pictures, { recursive: true, force: true });
  });
});

describe('photo board on the server (L3)', () => {
  it('holds submissions for a moderator, then features them', async () => {
    const { PhotoBoard } = await import('../server/photos');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-photos-')), 'photos.json');
    const board = new PhotoBoard(file, 'k', false, () => NOW);
    expect(board.submit(sub())).toEqual({ ok: true, pending: true });
    expect(board.featured().featured.length).toBe(0);
    expect(board.moderate('abcdefgh1234', weekIndex(NOW), 'approve')).toBe(true);
    expect(board.featured().featured[0].name).toBe('Lasa');
    const again = new PhotoBoard(file, 'k', false, () => NOW);
    expect(again.featured().featured.length).toBe(1);
    expect(again.moderate('abcdefgh1234', weekIndex(NOW), 'remove')).toBe(true);
    expect(again.featured().featured.length).toBe(0);
  });
});
