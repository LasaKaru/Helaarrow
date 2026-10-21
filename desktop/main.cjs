'use strict';
/**
 * HELARROW desktop shell (README §19). Runs the game server in-process
 * (single player, LAN co-op, leaderboards and the Workshop all work
 * offline) and shows the game in a window. Steamworks is optional.
 */
const path = require('node:path');
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const steam = require('./steam.cjs');

let server = null;
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();

async function boot() {
  Menu.setApplicationMenu(null);
  steam.init();
  const { startServer } = require('./app-server.cjs');
  // Bind to localhost unless the player opts in to hosting for their LAN.
  server = await startServer({
    port: Number(process.env.HELARROW_PORT || 0),
    root: path.join(__dirname, 'web'),
    dataDir: app.getPath('userData'),
    host: process.env.HELARROW_LAN ? '0.0.0.0' : '127.0.0.1',
  });
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#efede6',
    title: 'HELARROW',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  // External links open in the system browser, never inside the game window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${server.port}`)) e.preventDefault();
  });
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  await win.loadURL(`http://127.0.0.1:${server.port}/`);
}

ipcMain.handle('steam:active', () => steam.active);
ipcMain.handle('steam:name', () => steam.playerName());
ipcMain.handle('steam:achievement', (_e, id) => steam.unlockAchievement(id));
ipcMain.handle('steam:presence', (_e, text) => steam.setPresence(text));
ipcMain.handle('steam:stats', (_e, stats) => steam.setStats(stats));
ipcMain.handle('steam:cloud', () => steam.cloudEnabled());
ipcMain.handle('steam:cloud-read', (_e, file) => steam.cloudRead(file));
ipcMain.handle('steam:cloud-write', (_e, file, text) => steam.cloudWrite(file, text));
// Steam sets SteamDeck=1 for games it launches on a Steam Deck.
ipcMain.handle('app:deck', () => process.env.SteamDeck === '1');
ipcMain.handle('app:fullscreen', () => win && win.setFullScreen(!win.isFullScreen()));
ipcMain.handle('app:quit', () => app.quit());

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.whenReady().then(boot).catch((e) => {
  console.error(e);
  app.quit();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => server && server.close());
