'use strict';
/**
 * Optional Steamworks bridge (README §19). Uses steamworks.js when it is
 * installed and Steam is running; otherwise every call is a quiet no-op so
 * the same build runs DRM-free (itch.io, direct download).
 *
 * App id (S1), first found:
 *   1. SteamAppId / SteamGameId: Steam sets these when it launches the game
 *   2. STEAM_APP_ID: set by hand for testing
 *   3. steam_build.json next to the executable: written into Steam builds by
 *      scripts/steampipe.mjs (the Steam build also relaunches through Steam
 *      when started directly, as Valve recommends)
 *   4. steam_appid.txt next to the executable (480 = Valve's "Spacewar" test
 *      app, for development only; never uploaded to Steam)
 */
const fs = require('node:fs');
const path = require('node:path');

let client = null;
/** Steam API names and cloud file names are short and plain; anything else is refused. */
const SAFE_NAME = /^[A-Z0-9_]{1,64}$/;
const SAFE_FILE = /^[a-z0-9_.-]{1,40}$/;
const MAX_CLOUD_BYTES = 1 << 20;

const positive = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/**
 * Which app this is, and where that came from. `read(file)` returns a file
 * next to the executable (or null); pure, for tests.
 */
function resolveAppId(env, read) {
  for (const k of ['SteamAppId', 'SteamGameId']) if (positive(env[k])) return { id: positive(env[k]), from: 'steam' };
  if (positive(env.STEAM_APP_ID)) return { id: positive(env.STEAM_APP_ID), from: 'env' };
  try {
    const b = JSON.parse(read('steam_build.json') ?? 'null');
    if (b && positive(b.appId)) return { id: positive(b.appId), from: 'build', restart: b.restartViaSteam === true };
  } catch {
    // A damaged file: carry on.
  }
  const txt = positive((read('steam_appid.txt') ?? '').trim());
  if (txt) return { id: txt, from: 'txt' };
  return { id: 0, from: 'none' };
}

function readBesideApp(file) {
  for (const dir of [path.dirname(process.execPath), __dirname, process.cwd()]) {
    try {
      return fs.readFileSync(path.join(dir, file), 'utf8');
    } catch {
      // Try the next place.
    }
  }
  return null;
}

/** Set when the Steam build was started outside Steam and handed over to Steam to relaunch it. */
let relaunching = false;

function init() {
  if (process.env.HELARROW_NO_STEAM) return false;
  try {
    const steamworks = require('steamworks.js');
    const app = resolveAppId(process.env, readBesideApp);
    if (!app.id) return false;
    // The Steam build, started by double-clicking the exe: let Steam start it properly
    // (overlay, ownership, the right account). Returns false when Steam launched us.
    if (app.restart && app.from === 'build') {
      try {
        if (steamworks.restartAppIfNecessary(app.id)) {
          relaunching = true;
          return false;
        }
      } catch {
        // Older steamworks.js: just carry on.
      }
    }
    client = steamworks.init(app.id);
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
  resolveAppId,
  /** The Steam build was started outside Steam; Steam is relaunching it, so quit now. */
  get relaunching() {
    return relaunching;
  },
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
