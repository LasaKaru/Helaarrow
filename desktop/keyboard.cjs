'use strict';
/**
 * Steam Deck on-screen keyboard (Phase 9, Deck Verified): when a text field
 * gets focus on the Deck (or in Big Picture), the game asks Steam to show its
 * floating keyboard over the field; the keys arrive as ordinary key presses.
 * Valve's Deck Verified review asks for exactly this.
 *
 * steamworks.js doesn't expose it, so this calls Steam's flat C API
 * (ISteamUtils v010) through koffi, from the same steam_api library. Without
 * Steam or koffi every call quietly does nothing.
 */
const fs = require('node:fs');
const { steamApiPath } = require('./screenshots.cjs');

/** Steam's floating keyboard modes (EFloatingGamepadTextInputMode). */
const MODES = { single: 0, multi: 1, email: 2, numeric: 3 };

/** Check one request from the page: a mode and the field's rectangle in window pixels. */
function parseKeyboard(req) {
  if (!req || typeof req !== 'object') return null;
  const n = (v) => Math.max(0, Math.min(16384, Math.round(Number(v) || 0)));
  if (req.hide) return { hide: true };
  return { mode: MODES[req.mode] ?? MODES.single, x: n(req.x), y: n(req.y), w: n(req.w), h: n(req.h) };
}

let api; // undefined: not tried yet; null: unavailable

function loadUtils() {
  if (api !== undefined) return api;
  api = null;
  try {
    const file = steamApiPath();
    if (!file || !fs.existsSync(file)) return null;
    const koffi = require('koffi');
    const lib = koffi.load(file);
    const self = lib.func('void *SteamAPI_SteamUtils_v010()')();
    if (!self) return null;
    api = {
      self,
      deck: lib.func('bool SteamAPI_ISteamUtils_IsSteamRunningOnSteamDeck(void *self)'),
      bigPicture: lib.func('bool SteamAPI_ISteamUtils_IsSteamInBigPictureMode(void *self)'),
      show: lib.func('bool SteamAPI_ISteamUtils_ShowFloatingGamepadTextInput(void *self, int mode, int x, int y, int w, int h)'),
      dismiss: lib.func('bool SteamAPI_ISteamUtils_DismissFloatingGamepadTextInput(void *self)'),
    };
  } catch {
    api = null;
  }
  return api;
}

/** Whether Steam would show a keyboard here: on the Deck, or in Big Picture with a controller. */
function keyboardWanted(opts = {}) {
  if (!opts.steamActive) return false;
  const u = (opts.load ?? loadUtils)();
  if (!u) return false;
  try {
    return !!(u.deck(u.self) || u.bigPicture(u.self));
  } catch {
    return false;
  }
}

/** Show (or hide) Steam's floating keyboard. Returns whether Steam took it. */
function keyboard(req, opts = {}) {
  const r = parseKeyboard(req);
  if (!r || !opts.steamActive) return false;
  const u = (opts.load ?? loadUtils)();
  if (!u) return false;
  try {
    if (r.hide) return !!u.dismiss(u.self);
    return !!u.show(u.self, r.mode, r.x, r.y, r.w, r.h);
  } catch {
    return false;
  }
}

module.exports = { keyboard, keyboardWanted, parseKeyboard, MODES };
