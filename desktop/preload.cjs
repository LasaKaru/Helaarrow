'use strict';
/** Narrow, explicit bridge from the game page to the desktop shell (no Node in the page). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('helarrowNative', {
  platform: 'desktop',
  steam: () => ipcRenderer.invoke('steam:active'),
  steamName: () => ipcRenderer.invoke('steam:name'),
  unlockAchievement: (id) => ipcRenderer.invoke('steam:achievement', String(id)),
  setPresence: (text) => ipcRenderer.invoke('steam:presence', String(text)),
  toggleFullscreen: () => ipcRenderer.invoke('app:fullscreen'),
  quit: () => ipcRenderer.invoke('app:quit'),
});
