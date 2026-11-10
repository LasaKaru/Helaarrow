'use strict';
/**
 * Steam game recording markers (W6): the big moments of a run appear on the
 * Steam timeline (Steam's background recording, Shift+Tab › Recordings), so
 * players can find and clip them: a Warden falling, a banner reclaimed, a
 * chapter finished, being downed. The timeline also knows whether the player
 * is playing, in a menu or loading, and which land they are in.
 *
 * steamworks.js has no timeline calls, so this uses Steam's flat C API
 * (ISteamTimeline v001, Steamworks SDK 1.60+) through koffi, from the same
 * steam_api library steamworks.js loads. Without koffi, Steam or a new enough
 * library, every call quietly does nothing.
 */
const fs = require('node:fs');
const { steamApiPath } = require('./screenshots.cjs');

/** Steam's timeline modes (ETimelineGameMode). */
const MODES = { playing: 1, staging: 2, menus: 3, loading: 4 };
/** How likely a moment is to be worth a clip (ETimelineEventClipPriority). */
const CLIP = { none: 1, standard: 2, featured: 3 };
/** Built-in Steam timeline icons the game uses. */
const ICONS = new Set(['steam_marker', 'steam_combat', 'steam_crown', 'steam_death', 'steam_trophy', 'steam_flag', 'steam_achievement', 'steam_skull', 'steam_heart', 'steam_bolt']);

/** Plain text for Steam (no control characters), at most `max` characters. */
function clean(text, max = 80) {
  return String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Check and normalise one request from the page; null if it is not a valid one. */
function parseRequest(req) {
  if (!req || typeof req !== 'object') return null;
  if (req.kind === 'mode') return MODES[req.mode] ? { kind: 'mode', mode: MODES[req.mode] } : null;
  if (req.kind === 'state') return { kind: 'state', text: clean(req.text, 100) };
  if (req.kind === 'event') {
    const title = clean(req.title);
    if (!title) return null;
    return {
      kind: 'event',
      icon: ICONS.has(req.icon) ? req.icon : 'steam_marker',
      title,
      text: clean(req.text, 120),
      priority: Math.max(0, Math.min(1000, Math.round(Number(req.priority) || 0))),
      offset: Math.max(-30, Math.min(0, Number(req.offset) || 0)),
      duration: Math.max(0, Math.min(60, Number(req.duration) || 0)),
      clip: CLIP[req.clip] ?? CLIP.standard,
    };
  }
  return null;
}

let api; // undefined: not tried yet; null: unavailable

function loadTimeline() {
  if (api !== undefined) return api;
  api = null;
  try {
    const file = steamApiPath();
    if (!file || !fs.existsSync(file)) return null;
    const koffi = require('koffi');
    const lib = koffi.load(file);
    const get = lib.func('void *SteamAPI_SteamTimeline_v001()');
    const self = get();
    if (!self) return null;
    api = {
      self,
      mode: lib.func('void SteamAPI_ISteamTimeline_SetTimelineGameMode(void *self, int mode)'),
      state: lib.func('void SteamAPI_ISteamTimeline_SetTimelineStateDescription(void *self, const char *text, float delta)'),
      clear: lib.func('void SteamAPI_ISteamTimeline_ClearTimelineStateDescription(void *self, float delta)'),
      event: lib.func('void SteamAPI_ISteamTimeline_AddTimelineEvent(void *self, const char *icon, const char *title, const char *text, uint32_t priority, float offset, float duration, int clip)'),
    };
  } catch {
    api = null;
  }
  return api;
}

/** Pass one request to Steam. Returns whether Steam took it. */
function timeline(req, opts = {}) {
  const r = parseRequest(req);
  if (!r || !opts.steamActive) return false;
  const t = (opts.load ?? loadTimeline)();
  if (!t) return false;
  try {
    if (r.kind === 'mode') t.mode(t.self, r.mode);
    else if (r.kind === 'state') {
      if (r.text) t.state(t.self, r.text, 0);
      else t.clear(t.self, 0);
    } else t.event(t.self, r.icon, r.title, r.text, r.priority, r.offset, r.duration, r.clip);
    return true;
  } catch {
    return false;
  }
}

module.exports = { timeline, parseRequest, MODES, CLIP };
