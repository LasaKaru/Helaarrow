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
});
