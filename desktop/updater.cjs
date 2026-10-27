'use strict';
/**
 * Desktop auto-updater (I2). Checks GitHub Releases (the `publish` setting
 * in package.json) shortly after launch and every few hours, downloads a new
 * version in the background, tells the page, and installs it when the player
 * restarts (or quits). Never in development, never under Steam (Steam updates
 * its own copy), never in a portable or unpacked build. Offline or a failed
 * check is only logged: the game always starts.
 */
const fs = require('node:fs');
const path = require('node:path');

const FIRST_CHECK_MS = 20_000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

/** Whether this copy may update itself: 'on', or why not. */
function updateMode({ packaged, platform, env, resourcesPath, steam }) {
  if (!packaged) return 'dev';
  if (env.HELARROW_NO_UPDATE === '1') return 'disabled';
  if (steam || env.SteamAppId || env.SteamGameId || env.SteamClientLaunch) return 'steam';
  if (env.PORTABLE_EXECUTABLE_DIR) return 'portable';
  if (platform !== 'win32' && !(platform === 'linux' && env.APPIMAGE)) return 'unsupported';
  // electron-builder writes app-update.yml next to app.asar for installer builds only.
  if (!resourcesPath || !fs.existsSync(path.join(resourcesPath, 'app-update.yml'))) return 'no-feed';
  return 'on';
}

/**
 * The updater. `autoUpdater` is electron-updater's (or a stand-in in tests);
 * `send(status)` tells the page; `log` is the shell's log.
 */
function createUpdater({ autoUpdater, mode, send, log, version, auto = true, timers = { setTimeout, setInterval, clearInterval } }) {
  let status = mode === 'on' ? { state: 'idle', current: version, auto } : { state: 'off', reason: mode, current: version, auto };
  let manual = false;
  let interval = null;
  const set = (next) => {
    status = { ...status, ...next };
    send(status);
  };

  if (mode === 'on') {
    autoUpdater.logger = { info: (m) => log('updater', m), warn: (m) => log('updater warning', m), error: (m) => log('updater error', m), debug: () => {} };
    autoUpdater.autoDownload = auto;
    autoUpdater.autoInstallOnAppQuit = true;
    // Beta builds get betas; release builds only releases.
    autoUpdater.allowPrerelease = /-/.test(version);
    autoUpdater.on('checking-for-update', () => set({ state: 'checking', error: undefined }));
    autoUpdater.on('update-available', (info) => set({ state: autoUpdater.autoDownload ? 'downloading' : 'available', version: info.version, percent: 0 }));
    autoUpdater.on('update-not-available', () => set({ state: 'none', checkedAt: Date.now() }));
    autoUpdater.on('download-progress', (p) => set({ state: 'downloading', percent: Math.round(p.percent ?? 0) }));
    autoUpdater.on('update-downloaded', (info) => {
      log(`update ${info.version} downloaded; it installs on restart`);
      set({ state: 'ready', version: info.version, percent: 100 });
    });
    autoUpdater.on('error', (e) => {
      log('update check failed', e && e.message ? e.message : e);
      // An automatic check that fails (offline) stays quiet; one the player asked for says so.
      set(manual ? { state: 'error', error: String(e && e.message ? e.message : e).slice(0, 200) } : { state: status.state === 'checking' ? 'idle' : status.state });
      manual = false;
    });
  }

  function check(byPlayer = false) {
    if (mode !== 'on' || status.state === 'downloading' || status.state === 'ready') return status;
    manual = byPlayer;
    Promise.resolve()
      .then(() => autoUpdater.checkForUpdates())
      .catch(() => { /* reported through the 'error' event */ });
    return status;
  }

  function schedule() {
    if (interval) timers.clearInterval(interval);
    interval = null;
    if (mode !== 'on' || !status.auto) return;
    interval = timers.setInterval(() => check(false), CHECK_EVERY_MS);
  }

  return {
    get status() { return status; },
    start() {
      if (mode !== 'on') {
        log(`auto-update off: ${mode}`);
        return;
      }
      if (status.auto) timers.setTimeout(() => check(false), FIRST_CHECK_MS);
      schedule();
    },
    check,
    /** Download a found update (when automatic downloads are off). */
    download() {
      if (mode === 'on' && status.state === 'available') Promise.resolve().then(() => autoUpdater.downloadUpdate()).catch((e) => log('update download failed', e));
      return status;
    },
    setAuto(on) {
      set({ auto: !!on });
      if (mode === 'on') autoUpdater.autoDownload = !!on;
      schedule();
      return status;
    },
    /** Restart into the new version: the installer runs silently and starts the game again. */
    install() {
      if (status.state !== 'ready') return false;
      log(`installing update ${status.version}`);
      autoUpdater.quitAndInstall(true, true);
      return true;
    },
  };
}

module.exports = { updateMode, createUpdater, FIRST_CHECK_MS, CHECK_EVERY_MS };
