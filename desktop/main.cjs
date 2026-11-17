'use strict';
/**
 * HELARROW desktop shell (README §19). Runs the game server in-process
 * (single player, LAN co-op, leaderboards and the Workshop all work
 * offline) and shows the game in a window. Steamworks is optional.
 *
 * H5 hardening: one instance only, a log file, the window put back where it
 * was (and never off-screen), the fast GPU on dual-GPU laptops, recovery
 * from a crashed or frozen page and from GPU process crashes, Safe Mode
 * (`--safe-mode` or after repeated crashes), and no screen sleep while a
 * controller is the only input.
 *
 * I2: updates itself from GitHub Releases (updater.cjs).
 */
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, powerSaveBlocker, screen, session, shell } = require('electron');

/** Controllers whose motion sensor the page may read for gyro aiming (L2): DualShock 4, DualSense, Switch Pro. */
const GYRO_HID = [[0x054c, 0x05c4], [0x054c, 0x09cc], [0x054c, 0x0ba0], [0x054c, 0x0ce6], [0x054c, 0x0df2], [0x057e, 0x2009]];
const isGyroPad = (d) => !!d && GYRO_HID.some(([v, p]) => d.vendorId === v && d.productId === p);
const steam = require('./steam.cjs');
const screenshots = require('./screenshots.cjs');
const timeline = require('./timeline.cjs');
const keyboard = require('./keyboard.cjs');
const { createSteamNet, lobbyFromArgs } = require('./steamnet.cjs');
const { updateMode, createUpdater } = require('./updater.cjs');

const APP_ID = 'com.helarrow.game';
// Automated runs (the desktop smoke test): log instead of opening dialogs nobody can click.
const UNATTENDED = process.env.HELARROW_TEST === '1';

// A separate data folder (portable installs, automated tests): HELARROW_USER_DATA=<folder>.
if (process.env.HELARROW_USER_DATA) app.setPath('userData', path.resolve(process.env.HELARROW_USER_DATA));

// ---------- Log file (userData/logs/main.log, rotated at 1 MB) ----------
const logDir = path.join(app.getPath('userData'), 'logs');
const logFile = path.join(logDir, 'main.log');
function log(...parts) {
  const line = `[${new Date().toISOString()}] ${parts.map((p) => (p instanceof Error ? p.stack || p.message : typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}\n`;
  try {
    fs.mkdirSync(logDir, { recursive: true });
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1 << 20) fs.renameSync(logFile, `${logFile}.1`);
    fs.appendFileSync(logFile, line);
  } catch {
    // A read-only or full disk must never stop the game.
  }
  if (!app.isPackaged) process.stdout.write(line);
}

// ---------- Launch state (userData/launch.json) ----------
const stateFile = path.join(app.getPath('userData'), 'launch.json');
function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
const launch = readState();
function writeState() {
  try {
    const tmp = `${stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(launch));
    // Windows can refuse a rename over a file another program (antivirus) holds for a moment.
    try {
      fs.renameSync(tmp, stateFile);
    } catch {
      fs.copyFileSync(tmp, stateFile);
      fs.rmSync(tmp, { force: true });
    }
  } catch (e) {
    log('could not save launch state', e);
  }
}

// GPU process crashes last session: start the page in Safe Mode this time (lighter rendering).
const gpuCrashedLastTime = (launch.gpuCrashes | 0) >= 3;
const safeMode = process.argv.includes('--safe-mode') || gpuCrashedLastTime;
launch.gpuCrashes = 0;

// ---------- Before the app is ready ----------
if (!app.requestSingleInstanceLock()) {
  // A second copy: the lock request has already handed our arguments to the first one (see
  // 'second-instance'), so leave at once. app.quit() before 'ready' would wait for Electron to finish
  // starting, which can take a minute on a busy machine while the first copy is rendering.
  app.exit(0);
} else {
  // Dual-GPU laptops (Windows and macOS) otherwise often render on the slow integrated GPU.
  app.commandLine.appendSwitch('force_high_performance_gpu');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  // After a GPU reset Chromium would otherwise refuse WebGL for this page for the rest of the session.
  app.disableDomainBlockingFor3DAPIs();
  if (process.platform === 'win32') app.setAppUserModelId(APP_ID);
  start();
}

function start() {
  let server = null;
  /** Steam relay co-op (L1), when Steam is running. */
  let steamNet = null;
  let steamPump = null;
  let win = null;
  let quitting = false;
  let sleepBlock = -1;
  const crashes = [];
  let hangTimer = null;
  /** We crashed the frozen page ourselves to reload it: not a crash to count. */
  let expectGone = false;
  /** Auto-updater (I2), made once the window is up. */
  let updater = null;

  process.on('uncaughtException', (e) => log('main process error', e));
  process.on('unhandledRejection', (e) => log('main process rejection', e));

  function pageUrl(safe) {
    return `http://127.0.0.1:${server.port}/${safe ? '?safe=1' : ''}`;
  }

  /** Saved window bounds, only if they still land on a connected display. */
  function savedBounds() {
    const b = launch.window;
    if (!b || !Number.isFinite(b.width) || !Number.isFinite(b.height)) return null;
    const area = screen.getDisplayMatching({ x: b.x | 0, y: b.y | 0, width: b.width | 0, height: b.height | 0 }).workArea;
    const overlapX = Math.min(b.x + b.width, area.x + area.width) - Math.max(b.x, area.x);
    const overlapY = Math.min(b.y + b.height, area.y + area.height) - Math.max(b.y, area.y);
    // At least a good piece of the title bar must be visible, or Windows users cannot grab the window.
    if (overlapX < 200 || overlapY < 100) return null;
    return { x: b.x, y: b.y, width: Math.max(960, b.width), height: Math.max(540, b.height) };
  }

  function rememberWindow() {
    if (!win || win.isDestroyed()) return;
    const normal = win.getNormalBounds();
    launch.window = { ...normal, maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
  }

  /** The screen must not sleep while someone plays with only a controller (gamepads do not count as input for Windows). */
  function updateSleepBlock() {
    const want = win && !win.isDestroyed() && win.isFocused() && !win.isMinimized();
    if (want && sleepBlock < 0) sleepBlock = powerSaveBlocker.start('prevent-display-sleep');
    if (!want && sleepBlock >= 0) {
      powerSaveBlocker.stop(sleepBlock);
      sleepBlock = -1;
    }
  }

  async function onPageGone(details) {
    log('page process gone', details);
    if (quitting || details.reason === 'clean-exit') return;
    if (expectGone) {
      expectGone = false;
      return;
    }
    const now = Date.now();
    crashes.push(now);
    while (crashes.length && crashes[0] < now - 120_000) crashes.shift();
    if (crashes.length < 3 || UNATTENDED) {
      // The page notices the unclean end itself and offers Safe Mode.
      win.loadURL(pageUrl(safeMode)).catch((e) => log('reload failed', e));
      return;
    }
    const { response } = await dialog.showMessageBox(win, {
      type: 'error',
      title: 'HELARROW',
      message: 'HELARROW keeps crashing',
      detail: `The game has crashed ${crashes.length} times in two minutes. Safe Mode starts it with light graphics. The log is in:\n${logDir}`,
      buttons: ['Restart in Safe Mode', 'Open log folder', 'Quit'],
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 0) {
      crashes.length = 0;
      win.loadURL(pageUrl(true)).catch((e) => log('reload failed', e));
    } else {
      if (response === 1) void shell.openPath(logDir);
      app.quit();
    }
  }

  function onUnresponsive() {
    log('page unresponsive');
    clearTimeout(hangTimer);
    // Zone builds can block for a few seconds on slow PCs: only ask after 12 s.
    hangTimer = setTimeout(async () => {
      if (!win || win.isDestroyed()) return;
      if (UNATTENDED) return log('page still unresponsive after 12 s (no dialog: unattended run)');
      const { response } = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'HELARROW',
        message: 'HELARROW is not responding',
        detail: 'You can wait a little longer, or reload the game (progress since your last save may be lost).',
        buttons: ['Keep waiting', 'Reload', 'Reload in Safe Mode', 'Quit'],
        defaultId: 0,
        cancelId: 0,
      });
      if (response === 1 || response === 2) {
        expectGone = true;
        win.webContents.forcefullyCrashRenderer();
        win.loadURL(pageUrl(response === 2 || safeMode)).catch((e) => log('reload failed', e));
      } else if (response === 3) app.quit();
    }, 12_000);
  }

  async function boot() {
    Menu.setApplicationMenu(null);
    log(`HELARROW ${app.getVersion()} · Electron ${process.versions.electron} · ${process.platform} ${process.arch} · safe ${safeMode}`);
    // Clear last session's crash count now, so a hard kill does not keep Safe Mode on forever.
    writeState();
    steam.init();
    if (steam.relaunching) {
      log('started outside Steam: Steam relaunches the game');
      app.quit();
      return;
    }
    const { startServer } = require('./app-server.cjs');
    // Bind to localhost unless the player opts in to hosting for their LAN.
    const opts = { root: path.join(__dirname, 'web'), dataDir: app.getPath('userData'), host: process.env.HELARROW_LAN ? '0.0.0.0' : '127.0.0.1' };
    // The same port every launch (H5): the page's saved games and settings belong to its address, port included.
    const wanted = Number(process.env.HELARROW_PORT || launch.port || 0);
    try {
      server = await startServer({ ...opts, port: wanted });
    } catch (e) {
      log(`port ${wanted} unavailable, using another`, e && e.code);
      server = await startServer({ ...opts, port: 0 });
    }
    if (launch.port !== server.port) {
      launch.port = server.port;
      writeState();
    }
    // Steam relay co-op (L1): friends reach this PC's room server through Steam, no game server needed.
    if (steam.active && steam.client) {
      const appServer = require('./app-server.cjs');
      steamNet = createSteamNet({
        client: steam.client,
        protocol: appServer.PROTOCOL_VERSION,
        relayFor: (net, allowed) => new appServer.SteamRelayHost(net, server.attach, allowed),
        toPage: (channel, payload) => {
          if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
        },
        log: (...a) => log('[steamnet]', ...a),
      });
      steamPump = setInterval(() => steamNet.pump(), 15);
      // Launched by Steam to join a friend (+connect_lobby <id>).
      const lobby = lobbyFromArgs(process.argv);
      if (lobby) void steamNet.joinLobby(lobby);
    }
    // Gyro aiming (L2): the page may open those controllers (and only those) without a picker.
    session.defaultSession.setDevicePermissionHandler((d) => d.deviceType === 'hid' && isGyroPad(d.device));
    session.defaultSession.on('select-hid-device', (e, details, callback) => {
      e.preventDefault();
      callback(details.deviceList.find(isGyroPad)?.deviceId ?? '');
    });
    const bounds = savedBounds();
    win = new BrowserWindow({
      width: bounds?.width ?? 1600,
      height: bounds?.height ?? 900,
      ...(bounds ? { x: bounds.x, y: bounds.y } : { center: true }),
      minWidth: 960,
      minHeight: 540,
      backgroundColor: '#efede6',
      title: 'HELARROW',
      icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    if (launch.window?.maximized) win.maximize();
    if (launch.window?.fullscreen) win.setFullScreen(true);
    // Show once painted: no white flash on Windows.
    win.once('ready-to-show', () => win.show());
    // External links open in the system browser, never inside the game window.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith(`http://127.0.0.1:${server.port}`)) e.preventDefault();
    });
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type !== 'keyDown') return;
      // F11, or Alt+Enter as Windows games do.
      if (input.key === 'F11' || (input.key === 'Enter' && input.alt)) win.setFullScreen(!win.isFullScreen());
    });
    win.webContents.on('render-process-gone', (_e, details) => void onPageGone(details));
    win.webContents.on('console-message', (e, oldLevel, oldMessage, oldLine, oldSource) => {
      // Electron 35+ puts the details on the event (level 'error'); older builds passed them as arguments (level 3).
      const level = e.level ?? oldLevel;
      if (level === 'error' || level >= 3) log('page error', `${e.message ?? oldMessage} (${e.sourceId ?? oldSource}:${e.lineNumber ?? oldLine})`);
    });
    win.on('unresponsive', onUnresponsive);
    win.on('responsive', () => {
      clearTimeout(hangTimer);
      log('page responsive again');
    });
    for (const ev of ['focus', 'blur', 'minimize', 'restore']) win.on(ev, updateSleepBlock);
    // Tell the page when the window goes to the background and comes back (release QA): with background throttling
    // off the page always counts as visible, and a minimised window that never had focus sends it no blur.
    for (const ev of ['focus', 'blur', 'minimize', 'restore', 'hide', 'show']) {
      win.on(ev, () => {
        if (!win.isDestroyed()) win.webContents.send('window:state', ev);
      });
    }
    for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, rememberWindow);
    win.on('close', () => {
      rememberWindow();
      writeState();
    });
    await win.loadURL(pageUrl(safeMode));
    updateSleepBlock();
    initUpdater();
  }

  /** Updates from GitHub Releases (I2): off in development, under Steam and in unpacked builds. */
  function initUpdater() {
    let mode = updateMode({ packaged: app.isPackaged, platform: process.platform, env: process.env, resourcesPath: process.resourcesPath, steam: steam.active });
    let autoUpdater = null;
    if (mode === 'on') {
      try {
        ({ autoUpdater } = require('electron-updater'));
      } catch (e) {
        log('electron-updater unavailable', e);
        mode = 'missing';
      }
    }
    updater = createUpdater({
      autoUpdater,
      mode,
      log,
      version: app.getVersion(),
      auto: launch.autoUpdate !== false,
      send: (status) => {
        if (win && !win.isDestroyed()) win.webContents.send('updates:status', status);
      },
    });
    updater.start();
  }

  ipcMain.handle('steam:active', () => steam.active);
  ipcMain.handle('steam:name', () => steam.playerName());
  ipcMain.handle('steam:achievement', (_e, id) => steam.unlockAchievement(id));
  ipcMain.handle('steam:presence', (_e, text) => steam.setPresence(text));
  ipcMain.handle('steam:stats', (_e, stats) => steam.setStats(stats));
  ipcMain.handle('steam:cloud', () => steam.cloudEnabled());
  ipcMain.handle('steam:cloud-read', (_e, file) => steam.cloudRead(file));
  ipcMain.handle('steam:cloud-write', (_e, file, text) => steam.cloudWrite(file, text));
  // Photo mode (L3): save to Pictures/HELARROW and add to the Steam screenshot library.
  ipcMain.handle('photo:save', (_e, dataUrl, location) => screenshots.savePhoto(dataUrl, location, { pictures: app.getPath('pictures'), steamActive: steam.active }));
  // Steam game recording markers (W6): fire and forget.
  ipcMain.on('timeline', (_e, req) => { timeline.timeline(req, { steamActive: steam.active }); });
  // Steam Deck on-screen keyboard for text fields (Phase 9, Deck Verified).
  ipcMain.handle('keyboard:wanted', () => keyboard.keyboardWanted({ steamActive: steam.active }));
  ipcMain.handle('keyboard:show', (_e, req) => keyboard.keyboard(req, { steamActive: steam.active }));
  // Steam relay co-op (L1).
  ipcMain.handle('steamnet:available', () => !!steamNet);
  ipcMain.handle('steamnet:host', (_e, room, meta) => (steamNet ? steamNet.host(String(room), meta && typeof meta === 'object' ? meta : {}) : { ok: false, error: 'Steam is not running.' }));
  ipcMain.handle('steamnet:invite', () => (steamNet ? steamNet.invite() : false));
  ipcMain.handle('steamnet:stop-host', () => steamNet && steamNet.stopHost());
  ipcMain.handle('steamnet:open', (_e, host) => (steamNet ? steamNet.open(String(host)) : false));
  ipcMain.handle('steamnet:pending', () => (steamNet ? steamNet.takePending() : null));
  ipcMain.on('steamnet:send', (_e, text) => steamNet && steamNet.send(String(text)));
  ipcMain.on('steamnet:close', () => steamNet && steamNet.close());
  // Steam sets SteamDeck=1 for games it launches on a Steam Deck.
  ipcMain.handle('app:deck', () => process.env.SteamDeck === '1');
  ipcMain.handle('app:fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));
  ipcMain.handle('app:quit', () => app.quit());
  // Mirror of the page's saved data (H5): saves and settings survive a changed port or damaged browser storage.
  const mirrorFile = path.join(app.getPath('userData'), 'storage.json');
  ipcMain.handle('store:read', () => {
    try {
      const data = JSON.parse(fs.readFileSync(mirrorFile, 'utf8'));
      return data && typeof data === 'object' ? data : null;
    } catch {
      return null;
    }
  });
  ipcMain.on('store:write', (_e, data) => {
    if (!data || typeof data !== 'object') return;
    const clean = {};
    let size = 0;
    for (const [k, v] of Object.entries(data)) {
      if (typeof k !== 'string' || !k.startsWith('helarrow.') || typeof v !== 'string') continue;
      size += k.length + v.length;
      if (size > 20 << 20) break;
      clean[k] = v;
    }
    try {
      const tmp = `${mirrorFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(clean));
      try {
        fs.renameSync(tmp, mirrorFile);
      } catch {
        fs.copyFileSync(tmp, mirrorFile);
        fs.rmSync(tmp, { force: true });
      }
    } catch (e) {
      log('could not write the storage mirror', e);
    }
  });
  // Updates (I2): status, a check the player asked for, automatic downloads on/off, restart to install.
  ipcMain.handle('updates:status', () => (updater ? updater.status : null));
  ipcMain.handle('updates:check', () => (updater ? updater.check(true) : null));
  ipcMain.handle('updates:download', () => (updater ? updater.download() : null));
  ipcMain.handle('updates:install', () => (updater ? updater.install() : false));
  ipcMain.handle('updates:set-auto', (_e, on) => {
    launch.autoUpdate = !!on;
    writeState();
    return updater ? updater.setAuto(!!on) : null;
  });
  // Troubleshooting (H5): the log folder, and what the shell knows for diagnostics.
  ipcMain.handle('app:open-logs', () => shell.openPath(logDir));
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    os: `${process.platform} ${process.getSystemVersion()} ${process.arch}`,
    gpu: app.getGPUFeatureStatus(),
    safe: safeMode,
    gpuCrashedLastTime,
    logs: logDir,
  }));

  app.on('child-process-gone', (_e, details) => {
    log('child process gone', details);
    if (details.type === 'GPU' && details.reason !== 'clean-exit') {
      launch.gpuCrashes = (launch.gpuCrashes | 0) + 1;
      writeState();
    }
  });
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(boot).catch((e) => {
    log('start-up failed', e);
    dialog.showErrorBox('HELARROW could not start', `${e && e.message ? e.message : e}\n\nThe log is in:\n${logDir}`);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    quitting = true;
    rememberWindow();
    writeState();
    if (sleepBlock >= 0) powerSaveBlocker.stop(sleepBlock);
    if (steamPump) clearInterval(steamPump);
    if (steamNet) steamNet.dispose();
    if (server) server.close();
  });
}
