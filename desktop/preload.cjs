'use strict';
/** Narrow, explicit bridge from the game page to the desktop shell (no Node in the page). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('helarrowNative', {
  platform: 'desktop',
  steam: () => ipcRenderer.invoke('steam:active'),
  steamName: () => ipcRenderer.invoke('steam:name'),
  unlockAchievement: (id) => ipcRenderer.invoke('steam:achievement', String(id)),
  setPresence: (text) => ipcRenderer.invoke('steam:presence', String(text)),
  setStats: (stats) => ipcRenderer.invoke('steam:stats', stats),
  cloudEnabled: () => ipcRenderer.invoke('steam:cloud'),
  cloudRead: (file) => ipcRenderer.invoke('steam:cloud-read', String(file)),
  cloudWrite: (file, text) => ipcRenderer.invoke('steam:cloud-write', String(file), String(text)),
  // Photo mode (L3): a captured picture to Pictures/HELARROW and the Steam screenshot library.
  savePhoto: (dataUrl, location) => ipcRenderer.invoke('photo:save', String(dataUrl), String(location ?? '')),
  // Steam game recording markers (W6); checked again in the main process.
  timeline: (req) => ipcRenderer.send('timeline', req && typeof req === 'object' ? { ...req } : null),
  // Steam's floating keyboard over a text field on the Deck (Phase 9); checked again in the main process.
  keyboardWanted: () => ipcRenderer.invoke('keyboard:wanted'),
  showKeyboard: (req) => ipcRenderer.invoke('keyboard:show', req && typeof req === 'object' ? { ...req } : null),
  steamDeck: () => ipcRenderer.invoke('app:deck'),
  toggleFullscreen: () => ipcRenderer.invoke('app:fullscreen'),
  // The window going to the background and coming back (focus, blur, minimize, restore, hide, show).
  onWindowState: (cb) => {
    const listener = (_e, state) => cb(String(state));
    ipcRenderer.on('window:state', listener);
    return () => ipcRenderer.removeListener('window:state', listener);
  },
  quit: () => ipcRenderer.invoke('app:quit'),
  openLogs: () => ipcRenderer.invoke('app:open-logs'),
  storeRead: () => ipcRenderer.invoke('store:read'),
  // Fire-and-forget so it still reaches the shell while the page is closing.
  storeWrite: (data) => ipcRenderer.send('store:write', data),
  info: () => ipcRenderer.invoke('app:info'),
  // Steam relay co-op (L1): host through a Steam lobby, or talk to a friend's game over Steam P2P.
  steamNet: {
    available: () => ipcRenderer.invoke('steamnet:available'),
    host: (room, meta) => ipcRenderer.invoke('steamnet:host', String(room), meta),
    invite: () => ipcRenderer.invoke('steamnet:invite'),
    stopHost: () => ipcRenderer.invoke('steamnet:stop-host'),
    open: (host) => ipcRenderer.invoke('steamnet:open', String(host)),
    pending: () => ipcRenderer.invoke('steamnet:pending'),
    send: (text) => ipcRenderer.send('steamnet:send', String(text)),
    close: () => ipcRenderer.send('steamnet:close'),
    on: (channel, cb) => {
      if (!['steamnet:data', 'steamnet:closed', 'steamnet:join'].includes(channel)) return () => {};
      const listener = (_e, payload) => cb(payload);
      ipcRenderer.on(channel, listener);
      return () => ipcRenderer.removeListener(channel, listener);
    },
  },
  // Auto-updates (I2).
  updates: {
    status: () => ipcRenderer.invoke('updates:status'),
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    setAuto: (on) => ipcRenderer.invoke('updates:set-auto', !!on),
    onStatus: (cb) => {
      const listener = (_e, status) => cb(status);
      ipcRenderer.on('updates:status', listener);
      return () => ipcRenderer.removeListener('updates:status', listener);
    },
  },
});
