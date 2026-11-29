import { isRanged, type RangedWeapon } from '../../shared/firearms';
import { sanitizeFrameCap } from '../../shared/deck';
import { ARROW_CAMS, type ArrowCamSetting } from '../../shared/arrowcam';
import { isRegion } from '../../shared/regions';
import { isLook, type Look } from '../../shared/look';
import { isRuleset, type Ruleset } from '../../shared/ruleset';
import { CUTSCENE_SETTINGS, type CutsceneSetting } from '../../shared/cinema';
import { isPetId, isPetOutfit, type PetId, type PetOutfit } from '../../shared/pets';
import { PAD_GLYPH_SETTINGS, type PadGlyphSetting } from '../core/padGlyphs';
import { DEFAULT_LOOK, sanitizeLook, sanitizeName, type PlayerLook } from '../../shared/protocol';
import { heroById, isPlayable } from '../../shared/heroes';
import { DEFAULT_BINDINGS, type Bindings, type Action } from '../core/Input';
import { ABILITIES } from '../../shared/abilities';
import { LANGUAGES, detectLanguage, type Lang } from '../i18n';

export type Quality = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';
export type ColorBlind = 'off' | 'protanopia' | 'deuteranopia' | 'tritanopia';
export const COLOR_BLIND_MODES: ColorBlind[] = ['off', 'protanopia', 'deuteranopia', 'tritanopia'];

export const SEASON_SETTINGS = ['auto', 'spring', 'summer', 'autumn', 'winter'] as const;
export type SeasonSetting = (typeof SEASON_SETTINGS)[number];

/** Cutscene voices (W1): 'auto' = the interface language when it is voiced, else English; 'en' = always English. */
export const VOICE_LANGUAGES = ['auto', 'en'] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];

export interface Settings {
  name: string;
  /** Selected roster hero (perks). */
  hero: string;
  /** Three equipped powers (the ultimate is always the Thunder Sigil). */
  loadout: string[];
  look: PlayerLook;
  mouseSensitivity: number;
  padSensitivity: number;
  /** Controller button names: follow the controller, or force a family. */
  padGlyphs: PadGlyphSetting;
  invertY: boolean;
  /** Gyro aiming with a PlayStation or Switch Pro controller (L2): auto (unless Steam Input has it), on, off. */
  gyro: GyroSetting;
  gyroSensitivity: number;
  /** Gyro turns the camera only while aiming the bow. */
  gyroAimOnly: boolean;
  gyroInvertX: boolean;
  gyroInvertY: boolean;
  /** Controller rumble strength, 0–1 (L2). */
  rumble: number;
  fov: number;
  firstPerson: boolean;
  quality: Quality;
  renderScale: number;
  /** Contrast-adaptive sharpening of the picture, 0–1 (K1). */
  sharpness: number;
  shadows: boolean;
  outlines: number;
  grain: number;
  speedLines: boolean;
  /** Dynamic weather (rain, mist, storms, sandstorms). */
  weather: boolean;
  /** Seasons follow the calendar ('auto') or stay pinned to one (README §8.5). */
  season: SeasonSetting;
  /** Solo kill-cam replay when you are banished. */
  killCam: boolean;
  /** Ride the arrow on long headshots and wave-ending shots (L3). */
  arrowCam: ArrowCamSetting;
  /** Twitch channel for stream mode (README §18); '' = off. */
  twitchChannel: string;
  /** Streamer privacy: hide room codes on screen. */
  hideRoomCodes: boolean;
  /** Adaptive score; off = drums-only bed (README §21.2). */
  adaptiveMusic: boolean;
  /** When the window loses focus (Alt-Tab, another app): pause a solo game, and silence the sound (release QA). */
  pauseOnFocusLoss: boolean;
  muteInBackground: boolean;
  /** Spoken voice lines (barks) and their volume (README §21.3). */
  voices: boolean;
  voiceVolume: number;
  /** Which recordings cutscenes play (W1): the interface language's (when voiced, else English) or always English. */
  voiceLanguage: VoiceLanguage;
  /** Online region for matchmaking (W4): 'auto' (from the time zone) or a region id. */
  onlineRegion: string;
  /** Opt-in crash reports and anonymous gameplay stats (README §22). */
  shareErrors: boolean;
  shareAnalytics: boolean;
  /** The first-run privacy question has been answered. */
  telemetryAsked: boolean;
  /** Interface language (README §20). */
  language: Lang;
  cameraShake: boolean;
  headBob: boolean;
  damageNumbers: boolean;
  /** One-time field-guide hints (README §8.6). */
  hints: boolean;
  /** Act V allies follow and fight beside you in their zone. */
  allies: boolean;
  showFps: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  enemyLabel: 'yakshas' | 'ogres';
  aimAssist: boolean;
  dayCycle: boolean;
  /** Accessibility (README §28). */
  colorBlind: ColorBlind;
  soundCaptions: boolean;
  /** Which cutscenes play (J8). */
  cutscenes: CutsceneSetting;
  /** Cutscene subtitle size (J8). */
  subtitleSize: number;
  /** A dark plate behind cutscene subtitles (J8). */
  subtitleBackdrop: boolean;
  uiScale: number;
  sprintToggle: boolean;
  aimToggle: boolean;
  reducedMotion: boolean;
  readableFont: boolean;
  dynamicResolution: boolean;
  /** Frame-rate cap (0 = none; 30, 40 or 60) — the Steam Deck plays at 40 (G24). */
  frameCap: number;
  /** The first-run Steam Deck check has run (so a profile is offered once, never forced again). */
  deckChecked: boolean;
  /** The graphics card the profile was last chosen for (K2); a different card picks again. */
  gpuName: string;
  bindings: Bindings;
  /** Companion pet (README §15.4): none unless the player picks one. */
  pet: PetId;
  /** 2: the companion is off by default (saves from before, which were given the lion, start with none once). */
  petsV: number;
  /** 2: render scale and sharpening were reset to sharp once. */
  sharpV: number;
  /** 2: volumes left at the old defaults moved to the calmer ones once. */
  audioV: number;
  /** The pet's outfit. */
  petOutfit: PetOutfit;
  /** On-screen touch controls (F47): on touch-first devices, always, or never. */
  touchControls: TouchSetting;
  touchScale: number;
  touchOpacity: number;
  touchSensitivity: number;
  /** Mirror the touch layout (buttons under the left thumb). */
  touchLefty: boolean;
  /** Renderer (F48): WebGL2 (default) or the experimental WebGPU renderer. Applies on reload. */
  renderer: RendererSetting;
  /** How the world is drawn (R1, the Living World): the ink scroll, painted, or realistic. */
  worldLook: Look;
  /** The title screen's backdrop: the live world, or the illustrated key art brought to life. */
  menuArt: 'live' | 'illustrated';
  /** How people are drawn (V6): the slender scroll figures, or chunky ones with big heads and short thick limbs. */
  characterStyle: 'classic' | 'chunky';
  /** What the hero shoots with (W3): the ink bow, a musket or a pistol. */
  ranged: RangedWeapon;
  /** How much the game helps (R4): Story, Classic or Immersive. */
  rules: Ruleset;
  /** Assists (F49), per system. Aim assist pull for pad and touch (0–1). */
  aimAssistStrength: number;
  /** Stealth leniency: Yakshas notice you this many times slower (0.5–2.5). */
  stealthLeniency: number;
  /** Damage you take from Yakshas (0.25–1.5). PvP is never scaled. */
  damageScale: number;
  /** Mission and event timers run this many times longer (1–2). */
  timerLeniency: number;
  /** Width of the perfect-draw window (1–3). */
  perfectWindowScale: number;
  /** Control layout preset last applied (one-handed schemes). */
  layout: string;
  /** Background crowd in the cities (G1): 0 empty … 1 normal … 2 packed. */
  crowdDensity: number;
  /** Lag guard (H3): step graphics down by themselves when the game keeps running slowly. */
  autoTune: boolean;
  /** Sun shafts, soft shadows, water reflections and cutscene depth of field (I9), by quality. */
  lightFx: boolean;
}

export type RendererSetting = 'webgl' | 'webgpu';

export const GYRO_SETTINGS = ['auto', 'on', 'off'] as const;
export type GyroSetting = (typeof GYRO_SETTINGS)[number];

export type TouchSetting = 'auto' | 'on' | 'off';
export const TOUCH_SETTINGS: readonly TouchSetting[] = ['auto', 'on', 'off'];

export const DEFAULT_SETTINGS: Settings = {
  // Kumara, the forest ranger, is the hero a new player starts as (every hero is in the wardrobe).
  name: 'Kumara',
  hero: 'ranger',
  loadout: ['rain', 'swarm', 'wall'],
  look: { ...heroById('ranger').look },
  mouseSensitivity: 1,
  padSensitivity: 1,
  padGlyphs: 'auto',
  invertY: false,
  gyro: 'auto',
  gyroSensitivity: 1,
  gyroAimOnly: true,
  gyroInvertX: false,
  gyroInvertY: false,
  rumble: 0.7,
  fov: 62,
  firstPerson: false,
  quality: 'high',
  renderScale: 1,
  sharpness: 0.75,
  shadows: true,
  outlines: 1,
  grain: 1,
  speedLines: true,
  weather: true,
  season: 'auto',
  killCam: true,
  arrowCam: 'on',
  twitchChannel: '',
  hideRoomCodes: false,
  language: 'en',
  adaptiveMusic: true,
  pauseOnFocusLoss: true,
  muteInBackground: true,
  voices: true,
  voiceVolume: 0.8,
  voiceLanguage: 'auto',
  onlineRegion: 'auto',
  shareErrors: false,
  shareAnalytics: false,
  telemetryAsked: false,
  cameraShake: true,
  headBob: true,
  damageNumbers: true,
  hints: true,
  allies: true,
  showFps: false,
  masterVolume: 0.65,
  musicVolume: 0.5,
  sfxVolume: 0.75,
  enemyLabel: 'yakshas',
  aimAssist: false,
  dayCycle: true,
  colorBlind: 'off',
  soundCaptions: false,
  cutscenes: 'all',
  subtitleSize: 1,
  subtitleBackdrop: false,
  uiScale: 1,
  sprintToggle: false,
  aimToggle: false,
  reducedMotion: false,
  readableFont: false,
  dynamicResolution: true,
  frameCap: 0,
  deckChecked: false,
  gpuName: '',
  bindings: structuredClone(DEFAULT_BINDINGS),
  pet: 'none',
  petsV: 2,
  sharpV: 2,
  audioV: 2,
  petOutfit: 'none',
  touchControls: 'auto',
  touchScale: 1,
  touchOpacity: 0.75,
  touchSensitivity: 1,
  touchLefty: false,
  renderer: 'webgl',
  worldLook: 'ink',
  menuArt: 'illustrated',
  characterStyle: 'chunky',
  ranged: 'bow',
  rules: 'classic',
  aimAssistStrength: 0.6,
  stealthLeniency: 1,
  damageScale: 1,
  timerLeniency: 1,
  perfectWindowScale: 1,
  layout: 'standard',
  crowdDensity: 1,
  autoTune: true,
  lightFx: true,
};

const KEY = 'helarrow.settings.v1';

export function loadSettings(): Settings {
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const s: Settings = structuredClone(DEFAULT_SETTINGS);
  // First run: follow the browser / OS language when we have it.
  if (typeof navigator !== 'undefined') s.language = detectLanguage(navigator.languages ?? [navigator.language]);
  if (raw && typeof raw === 'object') {
    const r = raw as Partial<Settings>;
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = r[k];
      if (v === undefined || k === 'look' || k === 'bindings' || k === 'name' || k === 'loadout') continue;
      if (typeof v === typeof DEFAULT_SETTINGS[k]) (s as unknown as Record<string, unknown>)[k] = v;
    }
    s.name = sanitizeName(r.name ?? s.name);
    if (!COLOR_BLIND_MODES.includes(s.colorBlind)) s.colorBlind = 'off';
    if (!SEASON_SETTINGS.includes(s.season)) s.season = 'auto';
    if (!CUTSCENE_SETTINGS.includes(s.cutscenes)) s.cutscenes = 'all';
    if (!LANGUAGES.some((l) => l.id === s.language)) s.language = 'en';
    s.uiScale = Math.min(1.5, Math.max(0.75, Number(s.uiScale) || 1));
    s.frameCap = sanitizeFrameCap(s.frameCap);
    if (Array.isArray(r.loadout) && r.loadout.length === 3 && r.loadout.every((x) => typeof x === 'string' && x in ABILITIES && x !== 'thunder')) s.loadout = r.loadout.slice();
    // No saved look yet: the hero's own, pointed ears and all.
    s.look = r.look === undefined ? { ...DEFAULT_SETTINGS.look } : sanitizeLook(r.look);
    // Nila's old default look (never changed by the player) becomes her new one: the ranger in the feathered cap.
    const l = s.look;
    if (s.hero === 'nila' && l.hair === '#4b3fd1' && l.top === '#d9d9de' && l.skirt === '#4a4a52' && l.legs === '#e8752a' && l.bow === '#b5121b' && l.hairStyle === 'bob' && l.outfit === 'skirt' && l.headgear === 'none') {
      s.look = { ...DEFAULT_LOOK, ears: 'pointed', cape: l.cape === '#e0102f' ? DEFAULT_LOOK.cape : l.cape, skin: l.skin, height: l.height, build: l.build, capeStyle: l.capeStyle, inkReactive: l.inkReactive, ...(l.face ? { face: l.face } : {}), ...(l.faceColor ? { faceColor: l.faceColor } : {}), ...(l.pet ? { pet: l.pet } : {}), ...(l.petOutfit ? { petOutfit: l.petOutfit } : {}) };
    }
    // Only the heroes with a full 3D model can be played: a save on any other wakes as Kumara (keeping its height),
    // and a playable hero always wears their own model.
    if (!isPlayable(s.hero)) {
      s.hero = 'ranger';
      s.look = { ...heroById('ranger').look, height: s.look.height };
    } else if (s.look.model !== heroById(s.hero).look.model) {
      s.look = { ...heroById(s.hero).look, height: s.look.height };
    }
    // The old companions are retired: a save that had one wakes with the lion.
    // No companion unless the player picks one: older settings had the lion given by default, so they start with none once.
    if (!isPetId(s.pet) || r.petsV !== 2) s.pet = 'none';
    s.petsV = 2;
    // A calmer mix (v2): volumes still at the old defaults move to the new ones once; a player's own levels stay.
    if (r.audioV !== 2) {
      if (s.masterVolume === 0.8) s.masterVolume = 0.65;
      if (s.sfxVolume === 0.9) s.sfxVolume = 0.75;
    }
    s.audioV = 2;
    if (!isPetOutfit(s.petOutfit)) s.petOutfit = 'none';
    if (!PAD_GLYPH_SETTINGS.includes(s.padGlyphs)) s.padGlyphs = 'auto';
    if (!TOUCH_SETTINGS.includes(s.touchControls)) s.touchControls = 'auto';
    if (s.renderer !== 'webgl' && s.renderer !== 'webgpu') s.renderer = 'webgl';
    if (!isLook(s.worldLook)) s.worldLook = 'ink';
    if (s.menuArt !== 'live' && s.menuArt !== 'illustrated') s.menuArt = 'illustrated';
    if (s.characterStyle !== 'classic' && s.characterStyle !== 'chunky') s.characterStyle = 'chunky';
    if (!isRanged(s.ranged)) s.ranged = 'bow';
    if (!isRuleset(s.rules)) s.rules = 'classic';
    const clampN = (v: unknown, lo: number, hi: number, d: number): number => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : d));
    s.aimAssistStrength = clampN(s.aimAssistStrength, 0, 1, 0.6);
    s.stealthLeniency = clampN(s.stealthLeniency, 0.5, 2.5, 1);
    s.damageScale = clampN(s.damageScale, 0.25, 1.5, 1);
    s.timerLeniency = clampN(s.timerLeniency, 1, 2, 1);
    s.perfectWindowScale = clampN(s.perfectWindowScale, 1, 3, 1);
    s.crowdDensity = clampN(s.crowdDensity, 0, 2, 1);
    s.subtitleSize = clampN(s.subtitleSize, 0.8, 1.6, 1);
    s.sharpness = clampN(s.sharpness, 0, 1, 0.75);
    if (!GYRO_SETTINGS.includes(s.gyro)) s.gyro = 'auto';
    if (!ARROW_CAMS.includes(s.arrowCam)) s.arrowCam = 'on';
    if (!VOICE_LANGUAGES.includes(s.voiceLanguage)) s.voiceLanguage = 'auto';
    if (s.onlineRegion !== 'auto' && !isRegion(s.onlineRegion)) s.onlineRegion = 'auto';
    s.gyroSensitivity = clampN(s.gyroSensitivity, 0.25, 3, 1);
    s.rumble = clampN(s.rumble, 0, 1, 0.7);
    s.renderScale = clampN(s.renderScale, 0.5, 1.5, 1);
    // Sharper by default (v2): settings from before, which the slowdown guard or a first-run profile may have
    // left at a soft render scale or the old sharpening, start sharp once; the player can lower them again.
    if (r.sharpV !== 2) {
      if (s.renderScale < 1) s.renderScale = 1;
      if (s.sharpness === 0.6) s.sharpness = 0.75;
    }
    s.sharpV = 2;
    s.touchScale = Math.min(1.6, Math.max(0.6, Number(s.touchScale) || 1));
    s.touchOpacity = Math.min(1, Math.max(0.2, Number(s.touchOpacity) || 0.75));
    s.touchSensitivity = Math.min(3, Math.max(0.2, Number(s.touchSensitivity) || 1));
    if (r.bindings && typeof r.bindings === 'object') {
      for (const a of Object.keys(DEFAULT_BINDINGS) as Action[]) {
        const b = (r.bindings as Partial<Bindings>)[a];
        if (Array.isArray(b) && b.every((x) => typeof x === 'string')) s.bindings[a] = b.slice(0, 3);
        else s.bindings[a] = DEFAULT_BINDINGS[a].slice();
      }
    }
  }
  return s;
}

/** The player's own values for settings Safe Mode overrides (H2); these are what gets saved. */
let held: Partial<Settings> | null = null;

/** While Safe Mode is on, save the player's own values for its settings, not Safe Mode's. */
export function holdSettings(original: Partial<Settings> | null): void {
  held = original;
}

/** Safe Mode is overriding settings this session. */
export function settingsHeld(): boolean {
  return held !== null;
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(held ? { ...s, ...held } : s));
  } catch {
    // Storage unavailable (private mode) — settings stay for this session only.
  }
}

/**
 * Per-quality budgets. `shadowBox` is the half-size (m) of the sun's shadow
 * area around the archer and `rigShadow` how far (m) characters still cast
 * shadows (G24): each character is dozens of small meshes in the shadow pass.
 */
/** Names for the graphics presets (W5 added Very low). */
export const QUALITY_NAMES: Record<Quality, string> = { verylow: 'Very low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };

export const QUALITY_PRESETS: Record<Quality, { grassNear: number; grassFar: number; shadowSize: number; msaa: number; pixelRatioCap: number; shadowBox: number; rigShadow: number; propPerMetre: number; propFloor: number; unitFloor: number; rigDetail: number; rigCull: number }> = {
  // Very low (W5): internet cafés, old laptops and integrated graphics: sparse grass, no character shadows, short draw distances.
  verylow: { grassNear: 5000, grassFar: 0, shadowSize: 512, msaa: 0, pixelRatioCap: 1, shadowBox: 20, rigShadow: 0, propPerMetre: 30, propFloor: 25, unitFloor: 50, rigDetail: 14, rigCull: 45 },
  low: { grassNear: 14000, grassFar: 6000, shadowSize: 1024, msaa: 0, pixelRatioCap: 1.25, shadowBox: 28, rigShadow: 12, propPerMetre: 50, propFloor: 45, unitFloor: 80, rigDetail: 22, rigCull: 70 },
  medium: { grassNear: 30000, grassFar: 12000, shadowSize: 2048, msaa: 2, pixelRatioCap: 1.5, shadowBox: 36, rigShadow: 20, propPerMetre: 70, propFloor: 65, unitFloor: 120, rigDetail: 32, rigCull: 110 },
  high: { grassNear: 55000, grassFar: 22000, shadowSize: 2048, msaa: 4, pixelRatioCap: 2, shadowBox: 45, rigShadow: 32, propPerMetre: 100, propFloor: 90, unitFloor: 180, rigDetail: 45, rigCull: 170 },
  ultra: { grassNear: 90000, grassFar: 40000, shadowSize: 4096, msaa: 4, pixelRatioCap: 2, shadowBox: 55, rigShadow: 60, propPerMetre: 150, propFloor: 140, unitFloor: 260, rigDetail: 70, rigCull: 260 },
};
