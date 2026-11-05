'use strict';
/**
 * Photo mode pictures (L3) in the desktop build.
 *
 * Every captured picture is saved as a PNG in Pictures/HELARROW (a copy the
 * player can always find). When Steam is running it is also added to the
 * player's Steam screenshot library, where Steam's own uploader shares it to
 * the community, friends or social sites, tagged with where it was taken.
 *
 * steamworks.js has no screenshot calls, so this talks to Steam's flat C API
 * (ISteamScreenshots::AddScreenshotToLibrary and SetLocation) through koffi,
 * using the very steam_api library steamworks.js has already loaded and
 * initialised. Without koffi, Steam, or the library, it only saves the file.
 */
const fs = require('node:fs');
const path = require('node:path');

/** The largest picture accepted from the page (a 4K PNG fits comfortably). */
const MAX_PNG_BYTES = 40 * 1024 * 1024;
const PNG_PREFIX = 'data:image/png;base64,';

/** The installed steamworks.js package folder, or null. */
function steamworksDir() {
  try {
    return path.dirname(require.resolve('steamworks.js/package.json'));
  } catch {
    return null;
  }
}

/** Where steamworks.js keeps the Steam API library for this platform (unpacked from the app archive). */
function steamApiPath(platform = process.platform, arch = process.arch, base = steamworksDir()) {
  if (!base) return null;
  const dir = base.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
  if (platform === 'win32') return path.join(dir, 'dist', 'win64', 'steam_api64.dll');
  if (platform === 'darwin') return path.join(dir, 'dist', 'osx', 'libsteam_api.dylib');
  if (platform === 'linux' && arch === 'x64') return path.join(dir, 'dist', 'linux64', 'libsteam_api.so');
  return null;
}

/** Width and height from a PNG's header (IHDR), or null if it is not a PNG. */
function pngSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20);
  if (!width || !height || width > 16384 || height > 16384) return null;
  return { width, height };
}

/** Decode the page's data URL into PNG bytes, refusing anything else. */
function decodePng(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(PNG_PREFIX)) return null;
  const b64 = dataUrl.slice(PNG_PREFIX.length);
  if (b64.length > Math.ceil((MAX_PNG_BYTES * 4) / 3) || !/^[A-Za-z0-9+/]+=*$/.test(b64.slice(0, 4096))) return null;
  const buf = Buffer.from(b64, 'base64');
  return pngSize(buf) ? buf : null;
}

/** A plain location tag (the land's name) for Steam. */
function cleanLocation(text) {
  return String(text ?? '').replace(/[^\p{L}\p{N} ’'.,()-]/gu, '').trim().slice(0, 60);
}

let steamApi; // undefined: not tried yet; null: unavailable

function loadSteamApi() {
  if (steamApi !== undefined) return steamApi;
  steamApi = null;
  try {
    const file = steamApiPath();
    if (!file || !fs.existsSync(file)) return null;
    const koffi = require('koffi');
    const lib = koffi.load(file);
    const getInterface = lib.func('void *SteamAPI_SteamScreenshots_v003()');
    const add = lib.func('uint32_t SteamAPI_ISteamScreenshots_AddScreenshotToLibrary(void *self, const char *file, const char *thumb, int width, int height)');
    const setLocation = lib.func('bool SteamAPI_ISteamScreenshots_SetLocation(void *self, uint32_t screenshot, const char *location)');
    const self = getInterface();
    if (!self) return null;
    steamApi = { self, add, setLocation };
  } catch {
    steamApi = null;
  }
  return steamApi;
}

/**
 * Save a picture; add it to Steam's library when Steam is running.
 * Returns where it was saved and whether Steam took it.
 */
function savePhoto(dataUrl, location, opts) {
  const png = decodePng(dataUrl);
  if (!png) return { ok: false, steam: false, path: '', error: 'not a PNG' };
  const size = pngSize(png);
  const dir = path.join(opts.pictures, 'HELARROW');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(dir, `helarrow-${stamp}.png`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, png);
  } catch (e) {
    return { ok: false, steam: false, path: '', error: String(e && e.message ? e.message : e) };
  }
  let steam = false;
  if (opts.steamActive) {
    const api = (opts.load ?? loadSteamApi)();
    if (api) {
      try {
        const handle = api.add(api.self, file, null, size.width, size.height);
        // 0 is INVALID_SCREENSHOT_HANDLE.
        if (handle) {
          steam = true;
          const where = cleanLocation(location);
          if (where) api.setLocation(api.self, handle, where);
        }
      } catch {
        steam = false;
      }
    }
  }
  return { ok: true, steam, path: file };
}

module.exports = { savePhoto, pngSize, decodePng, cleanLocation, steamApiPath };
