'use strict';
/**
 * Optional Steamworks bridge (README §19). Uses steamworks.js when it is
 * installed and Steam is running; otherwise every call is a quiet no-op so
 * the same build runs DRM-free (itch.io, direct download).
 *
 * App id: STEAM_APP_ID, else steam_appid.txt next to the executable
 * (480 = Valve's "Spacewar" test app, for development only).
 */
const fs = require('node:fs');
const path = require('node:path');

let client = null;

function appId() {
  if (process.env.STEAM_APP_ID) return Number(process.env.STEAM_APP_ID);
  for (const dir of [path.dirname(process.execPath), __dirname, process.cwd()]) {
    try {
      return Number(fs.readFileSync(path.join(dir, 'steam_appid.txt'), 'utf8').trim());
    } catch {
      // Try the next place.
    }
  }
  return 0;
}

function init() {
  if (process.env.HELARROW_NO_STEAM) return false;
  try {
    const steamworks = require('steamworks.js');
    const id = appId();
    if (!id) return false;
    client = steamworks.init(id);
    try {
      steamworks.electronEnableSteamOverlay();
    } catch {
      // Overlay is optional.
    }
    return true;
  } catch (e) {
    console.log('[steam] not available:', e && e.message);
    client = null;
    return false;
  }
}

module.exports = {
  init,
  get active() {
    return client !== null;
  },
  /** Achievement API names match shared/achievements.ts ids. */
  unlockAchievement(id) {
    if (!client || typeof id !== 'string') return false;
    try {
      if (client.achievement.isActivated(id)) return true;
      return client.achievement.activate(id);
    } catch {
      return false;
    }
  },
  setPresence(text) {
    if (!client || typeof text !== 'string') return;
    try {
      client.localplayer.setRichPresence('status', text.slice(0, 120));
    } catch {
      // Ignore.
    }
  },
  playerName() {
    try {
      return client ? client.localplayer.getName() : '';
    } catch {
      return '';
    }
  },
};
