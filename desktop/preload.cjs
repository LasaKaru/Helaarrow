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
  steamDeck: () => ipcRenderer.invoke('app:deck'),
  toggleFullscreen: () => ipcRenderer.invoke('app:fullscreen'),
  quit: () => ipcRenderer.invoke('app:quit'),
  openLogs: () => ipcRenderer.invoke('app:open-logs'),
  storeRead: () => ipcRenderer.invoke('store:read'),
  // Fire-and-forget so it still reaches the shell while the page is closing.
  storeWrite: (data) => ipcRenderer.send('store:write', data),
  info: () => ipcRenderer.invoke('app:info'),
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
