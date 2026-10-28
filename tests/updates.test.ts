import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CHANGELOG, compareVersions, newSince } from '../shared/changelog';
import { updateLine, whatsNewOnStart } from '../src/platform/Updates';

const require = createRequire(import.meta.url);
const { updateMode, createUpdater, FIRST_CHECK_MS } = require('../desktop/updater.cjs');

function fakeUpdater() {
  const u = new EventEmitter() as EventEmitter & Record<string, unknown>;
  u.checkForUpdates = vi.fn(async () => null);
  u.downloadUpdate = vi.fn(async () => null);
  u.quitAndInstall = vi.fn();
  return u;
}

function make(mode = 'on', version = '0.7.0') {
  const autoUpdater = fakeUpdater();
  const sent: Record<string, unknown>[] = [];
  const timers = { setTimeout: vi.fn(), setInterval: vi.fn(() => 1), clearInterval: vi.fn() };
  const updater = createUpdater({ autoUpdater, mode, version, send: (s: Record<string, unknown>) => sent.push(s), log: () => {}, timers });
  return { autoUpdater, sent, timers, updater };
}

describe("What's new (I2)", () => {
  it('compares versions, pre-releases first', () => {
    expect(compareVersions('0.7.0', '0.6.9')).toBeGreaterThan(0);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.0-beta.2', '1.0.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0-beta.10', '1.0.0-beta.2')).toBeGreaterThan(0);
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
  });

  it('shows the notes newer than the version last played', () => {
    const log = [{ version: '0.9.0', date: '', title: 'c', items: [] }, { version: '0.8.0', date: '', title: 'b', items: [] }, { version: '0.7.0', date: '', title: 'a', items: [] }];
    expect(newSince('0.7.0', '0.9.0', log).map((e) => e.version)).toEqual(['0.9.0', '0.8.0']);
    expect(newSince(null, '0.9.0', log)).toEqual([]);
    expect(newSince('0.9.0', '0.9.0', log)).toEqual([]);
    expect(newSince('1.0.0', '0.9.0', log)).toEqual([]);
  });

  it('remembers the version: nothing on a first run, the new notes after an update', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(whatsNewOnStart(store, '0.6.0')).toEqual([]);
    expect(whatsNewOnStart(store, '0.6.0')).toEqual([]);
    // Every entry since the last version played, newest first.
    expect(whatsNewOnStart(store, CHANGELOG[0].version).map((e) => e.version)).toEqual(CHANGELOG.filter((e) => compareVersions(e.version, '0.6.0') > 0).map((e) => e.version));
    expect(whatsNewOnStart({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} }, '1.0.0')).toEqual([]);
  });

  it('has notes for the version being built, newest first', () => {
    const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
    expect(CHANGELOG[0].version).toBe(version);
    for (let i = 1; i < CHANGELOG.length; i++) expect(compareVersions(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBeGreaterThan(0);
    for (const e of CHANGELOG) expect(e.items.length).toBeGreaterThan(0);
  });

  it('says what the updater is doing', () => {
    expect(updateLine(null)).toMatch(/not available/);
    expect(updateLine({ state: 'off', reason: 'steam' })).toBe('Steam keeps the game up to date');
    expect(updateLine({ state: 'downloading', version: '0.8.0', percent: 42 })).toBe('Downloading version 0.8.0: 42%');
    expect(updateLine({ state: 'ready', version: '0.8.0' })).toBe('Version 0.8.0 is ready: restart to update');
    expect(updateLine({ state: 'none', current: '0.7.0' })).toBe('Up to date (version 0.7.0)');
  });
});

describe('Desktop auto-updater (I2)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-upd-'));
  fs.writeFileSync(path.join(dir, 'app-update.yml'), 'provider: github\n');
  const base = { packaged: true, platform: 'win32', env: {}, resourcesPath: dir, steam: false };

  it('updates only installed copies outside Steam', () => {
    expect(updateMode(base)).toBe('on');
    expect(updateMode({ ...base, packaged: false })).toBe('dev');
    expect(updateMode({ ...base, steam: true })).toBe('steam');
    expect(updateMode({ ...base, env: { SteamAppId: '480' } })).toBe('steam');
    expect(updateMode({ ...base, env: { PORTABLE_EXECUTABLE_DIR: 'D:\\' } })).toBe('portable');
    expect(updateMode({ ...base, env: { HELARROW_NO_UPDATE: '1' } })).toBe('disabled');
    expect(updateMode({ ...base, platform: 'darwin' })).toBe('unsupported');
    expect(updateMode({ ...base, resourcesPath: os.tmpdir() + '/none' })).toBe('no-feed');
  });

  it('checks soon after launch and every few hours', () => {
    const { timers, updater, autoUpdater } = make();
    updater.start();
    expect(timers.setTimeout).toHaveBeenCalledWith(expect.any(Function), FIRST_CHECK_MS);
    expect(timers.setInterval).toHaveBeenCalledTimes(1);
    expect(autoUpdater.autoDownload).toBe(true);
    expect(autoUpdater.autoInstallOnAppQuit).toBe(true);
    expect(autoUpdater.allowPrerelease).toBe(false);
    expect(make('on', '1.0.0-beta.1').autoUpdater.allowPrerelease).toBe(true);
  });

  it('follows a download through to restart-and-install', async () => {
    const { autoUpdater, sent, updater } = make();
    updater.check(true);
    await Promise.resolve();
    expect(autoUpdater.checkForUpdates).toHaveBeenCalled();
    autoUpdater.emit('checking-for-update');
    autoUpdater.emit('update-available', { version: '0.8.0' });
    autoUpdater.emit('download-progress', { percent: 41.6 });
    expect(updater.status).toMatchObject({ state: 'downloading', version: '0.8.0', percent: 42 });
    expect(updater.install()).toBe(false);
    autoUpdater.emit('update-downloaded', { version: '0.8.0' });
    expect(sent.at(-1)).toMatchObject({ state: 'ready', version: '0.8.0' });
    expect(updater.install()).toBe(true);
    expect(autoUpdater.quitAndInstall).toHaveBeenCalledWith(true, true);
  });

  it('stays quiet when an automatic check fails, and says so when the player asked', () => {
    const a = make();
    a.updater.check(false);
    a.autoUpdater.emit('checking-for-update');
    a.autoUpdater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
    expect(a.updater.status.state).toBe('idle');
    const b = make();
    b.updater.check(true);
    b.autoUpdater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
    expect(b.updater.status).toMatchObject({ state: 'error', error: 'net::ERR_INTERNET_DISCONNECTED' });
  });

  it('can leave downloads to the player', () => {
    const { autoUpdater, updater, timers } = make();
    updater.start();
    updater.setAuto(false);
    expect(autoUpdater.autoDownload).toBe(false);
    expect(timers.clearInterval).toHaveBeenCalled();
    autoUpdater.emit('update-available', { version: '0.8.0' });
    expect(updater.status.state).toBe('available');
    updater.download();
    return Promise.resolve().then(() => expect(autoUpdater.downloadUpdate).toHaveBeenCalled());
  });

  it('does nothing when off', () => {
    const { updater, autoUpdater, timers } = make('steam');
    updater.start();
    expect(updater.status).toMatchObject({ state: 'off', reason: 'steam' });
    expect(updater.check(true).state).toBe('off');
    expect(timers.setTimeout).not.toHaveBeenCalled();
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('ships the updater in the desktop app', () => {
    const pkg = JSON.parse(fs.readFileSync('desktop/package.json', 'utf8'));
    expect(pkg.dependencies['electron-updater']).toBeTruthy();
    expect(pkg.build.files).toContain('updater.cjs');
    expect(fs.readFileSync('desktop/preload.cjs', 'utf8')).toMatch(/updates:\s*\{/);
  });
});
