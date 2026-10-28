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
/** Steam API names and cloud file names are short and plain; anything else is refused. */
const SAFE_NAME = /^[A-Z0-9_]{1,64}$/;
const SAFE_FILE = /^[a-z0-9_.-]{1,40}$/;
const MAX_CLOUD_BYTES = 1 << 20;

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
  /** The steamworks.js API, for Steam relay co-op (steamnet.cjs); null without Steam. */
  get client() {
    return client;
  },
  /** Achievement API names come from shared/steam.ts (steamApiName: 'first-stroke' → 'FIRST_STROKE'). */
  unlockAchievement(id) {
    if (!client || typeof id !== 'string' || !SAFE_NAME.test(id)) return false;
    try {
      if (client.achievement.isActivated(id)) return true;
      return client.achievement.activate(id);
    } catch {
      return false;
    }
  },
  /** Mirror lifetime stats (progress bars in the overlay), then store once. */
  setStats(stats) {
    if (!client || !stats || typeof stats !== 'object') return false;
    try {
      for (const [name, value] of Object.entries(stats)) {
        if (SAFE_NAME.test(name) && Number.isFinite(value)) client.stats.setInt(name, Math.max(0, Math.floor(value)));
      }
      return client.stats.store();
    } catch {
      return false;
    }
  },
  /** Steam Cloud: is it on for this account and app? */
  cloudEnabled() {
    try {
      return !!client && client.cloud.isEnabledForAccount() && client.cloud.isEnabledForApp();
    } catch {
      return false;
    }
  },
  cloudRead(file) {
    if (!module.exports.cloudEnabled() || typeof file !== 'string' || !SAFE_FILE.test(file)) return null;
    try {
      return client.cloud.fileExists(file) ? client.cloud.readFile(file) : null;
    } catch {
      return null;
    }
  },
  cloudWrite(file, text) {
    if (!module.exports.cloudEnabled() || typeof file !== 'string' || !SAFE_FILE.test(file) || typeof text !== 'string' || text.length > MAX_CLOUD_BYTES) return false;
    try {
      return client.cloud.writeFile(file, text);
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
