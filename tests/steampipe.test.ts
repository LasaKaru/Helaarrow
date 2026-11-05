import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
// @ts-expect-error plain ESM script without types
import { VOICE_DIR, appBuildVdf, depotBuildVdf, prepare, steamConfig, validBranch, vdfQuote, voiceDepotVdf } from '../scripts/steampipe.mjs';

// S1: publishing to Steam with SteamPipe.

const require = createRequire(import.meta.url);
const { resolveAppId } = require('../desktop/steam.cjs');

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

/** A fake electron-builder output folder. */
function gameFolder(exe: string, lib: string): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-pipe-'));
  dirs.push(d);
  fs.writeFileSync(path.join(d, exe), 'x');
  fs.writeFileSync(path.join(d, 'steam_appid.txt'), '480');
  fs.mkdirSync(path.join(d, 'resources/app.asar.unpacked/node_modules/steamworks.js/dist', lib === 'win' ? 'win64' : 'linux64'), { recursive: true });
  fs.writeFileSync(path.join(d, 'resources/app.asar'), 'x');
  fs.writeFileSync(path.join(d, 'resources/app.asar.unpacked/node_modules/steamworks.js/dist', lib === 'win' ? 'win64/steam_api64.dll' : 'linux64/libsteam_api.so'), 'x');
  return d;
}

const config = steamConfig({ appId: 0, depots: { windows: 0, linux: 0 } }, { STEAM_APP_ID: '3200000', STEAM_DEPOT_WINDOWS: '3200001', STEAM_DEPOT_LINUX: '3200002' });

describe('SteamPipe scripts (S1)', () => {
  it('takes ids from the file, with the environment winning', () => {
    expect(config).toMatchObject({ appId: 3200000, depots: { windows: 3200001, linux: 3200002 }, executables: { windows: 'HELARROW.exe', linux: 'helarrow' } });
    expect(steamConfig({ appId: 5, depots: { windows: 6 } }, {}).appId).toBe(5);
  });

  it('the demo and the Steam Playtest are their own apps with their own depots and no language depots (W6)', () => {
    const file = JSON.parse(fs.readFileSync(new URL('../desktop/steam/steampipe.json', import.meta.url), 'utf8'));
    const f = { ...file, appId: 1, depots: { windows: 2, linux: 3 }, voiceDepots: { ja: 9 }, demo: { appId: 10, depots: { windows: 11, linux: 12 } } };
    expect(steamConfig(f, {}, 'demo')).toMatchObject({ appId: 10, depots: { windows: 11, linux: 12 }, voiceDepots: {} });
    expect(steamConfig(f, { STEAM_DEMO_APP_ID: '20', STEAM_APP_ID: '30' }, 'demo').appId).toBe(20);
    expect(steamConfig(f, {}, 'playtest').appId).toBe(0);
    expect(steamConfig(f, {}).voiceDepots).toEqual({ ja: 9 });
    expect(file.demo).toBeTruthy();
    expect(file.playtest).toBeTruthy();
  });

  it('writes Valve-style build scripts: every file, minus the test app id and debug files', () => {
    const depot = depotBuildVdf({ depotId: 3200001, contentRoot: 'C:\\builds\\win-unpacked' });
    expect(depot).toContain('"DepotID" "3200001"');
    expect(depot).toContain('"ContentRoot" "C:\\builds\\win-unpacked"');
    expect(depot).toContain('"LocalPath" "*"');
    expect(depot).toContain('"Recursive" "1"');
    expect(depot).toContain('"FileExclusion" "steam_appid.txt"');
    const app = appBuildVdf({ appId: 3200000, desc: 'HELARROW 0.10.0 "test"', depots: [{ depotId: 3200001, script: 'depot_build_3200001.vdf' }], branch: 'beta', preview: false, buildOutput: '/tmp/out' });
    expect(app).toContain('"AppID" "3200000"');
    expect(app).toContain('"SetLive" "beta"');
    expect(app).toContain('"Preview" "0"');
    expect(app).toContain(`"Desc" "HELARROW 0.10.0 'test'"`);
    expect(app).toContain('"3200001" "depot_build_3200001.vdf"');
    expect(appBuildVdf({ appId: 1, desc: '', depots: [], branch: '', preview: true, buildOutput: 'o' })).not.toContain('SetLive');
    expect(vdfQuote('a\nb')).toBe('"a b"');
  });

  it('never sets the default branch live from a script', () => {
    expect(validBranch('beta')).toBe(true);
    expect(validBranch('')).toBe(true);
    expect(validBranch('default')).toBe(false);
    expect(validBranch('Default')).toBe(false);
    expect(validBranch('beta; rm')).toBe(false);
  });

  it('prepares an upload: scripts out, a Steam marker in each game folder', () => {
    const win = gameFolder('HELARROW.exe', 'win');
    const linux = gameFolder('helarrow', 'linux');
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-out-'));
    dirs.push(out);
    const r = prepare({ config, windows: win, linux, branch: 'beta', desc: 'HELARROW 0.10.0', preview: false, out });
    expect(r.ok).toBe(true);
    expect(fs.readFileSync(r.appScript, 'utf8')).toContain('"3200002" "depot_build_3200002.vdf"');
    expect(fs.existsSync(path.join(out, 'depot_build_3200001.vdf'))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(win, 'steam_build.json'), 'utf8'))).toEqual({ appId: 3200000, restartViaSteam: true });
  });

  it('ships each voice pack in its own language depot (W5)', () => {
    const win = gameFolder('HELARROW.exe', 'win');
    for (const lang of ['en', 'ja', 'fr']) {
      fs.mkdirSync(path.join(win, VOICE_DIR, lang), { recursive: true });
      fs.writeFileSync(path.join(win, VOICE_DIR, lang, 'manifest.json'), '{}');
    }
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-out-'));
    dirs.push(out);
    // Japanese has a depot; French is not set up yet (stays in the main depot); Korean has no pack in this build.
    const cfg = steamConfig({ appId: 0, depots: { windows: 0 }, voiceDepots: { ja: 3200010, fr: 0, ko: 3200011, en: 3200012 } }, { STEAM_APP_ID: '3200000', STEAM_DEPOT_WINDOWS: '3200001' });
    expect(cfg.voiceDepots).toEqual({ ja: 3200010, ko: 3200011 });
    const r = prepare({ config: cfg, windows: win, branch: 'beta', desc: 'x', preview: false, out });
    expect(r.ok).toBe(true);
    expect(r.depots.map((d: { os: string }) => d.os)).toEqual(['windows', 'voice:ja']);
    const main = fs.readFileSync(path.join(out, 'depot_build_3200001.vdf'), 'utf8');
    expect(main).toContain(`"FileExclusion" "${VOICE_DIR}/ja/*"`);
    expect(main).not.toContain('/fr/*');
    const ja = fs.readFileSync(path.join(out, 'depot_build_3200010.vdf'), 'utf8');
    expect(ja).toContain(`"LocalPath" "${VOICE_DIR}/ja/*"`);
    expect(ja).toContain(`"DepotPath" "${VOICE_DIR}/ja"`);
    expect(fs.readFileSync(r.appScript, 'utf8')).toContain('"3200010" "depot_build_3200010.vdf"');
    expect(voiceDepotVdf({ depotId: 1, contentRoot: 'x', lang: 'ja' })).toContain('"DepotID" "1"');
  });

  it('refuses an upload that would be broken, and says why', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-empty-'));
    dirs.push(empty);
    const noIds = prepare({ config: steamConfig({ appId: 0, depots: {} }, {}), windows: empty, branch: 'default', desc: '', preview: false, out: empty });
    expect(noIds.ok).toBe(false);
    expect(noIds.errors.join('\n')).toMatch(/App ID/);
    expect(noIds.errors.join('\n')).toMatch(/Windows depot/);
    expect(noIds.errors.join('\n')).toMatch(/default/);
    const broken = prepare({ config, windows: empty, branch: 'beta', desc: '', preview: false, out: empty });
    expect(broken.errors.join('\n')).toMatch(/HELARROW\.exe is missing/);
    expect(broken.errors.join('\n')).toMatch(/steamworks\.js/);
  });
});

describe('the Steam app id at launch (S1)', () => {
  const files = (map: Record<string, string>) => (f: string) => map[f] ?? null;

  it('trusts Steam first, then a test override, then the Steam build marker, then the dev file', () => {
    const all = files({ 'steam_build.json': '{"appId":3200000,"restartViaSteam":true}', 'steam_appid.txt': '480' });
    expect(resolveAppId({ SteamAppId: '3200000' }, all)).toEqual({ id: 3200000, from: 'steam' });
    expect(resolveAppId({ STEAM_APP_ID: '480' }, all)).toEqual({ id: 480, from: 'env' });
    expect(resolveAppId({}, all)).toEqual({ id: 3200000, from: 'build', restart: true });
    expect(resolveAppId({}, files({ 'steam_appid.txt': '480\n' }))).toEqual({ id: 480, from: 'txt' });
    expect(resolveAppId({}, files({}))).toEqual({ id: 0, from: 'none' });
    expect(resolveAppId({ SteamAppId: 'nonsense' }, files({ 'steam_build.json': '{broken' }))).toEqual({ id: 0, from: 'none' });
  });
});
