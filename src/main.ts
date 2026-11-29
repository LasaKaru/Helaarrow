import '@fontsource/bangers/400.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource/noto-sans-sinhala/400.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans-thai/400.css';
import './ui/styles.css';
import { Game } from './game/Game';
import { QUALITY_NAMES, holdSettings, loadSettings, saveSettings, type Settings } from './game/Settings';
import { DECK_PROFILE, looksLikeDeck } from '../shared/deck';
import { native } from './platform/Native';
import { watchDeckKeyboard } from './platform/DeckKeyboard';
import { loadLanguage, setLanguage, t } from './i18n';
import { BUILD, Telemetry } from './platform/Telemetry';
import { CrashGuard } from './platform/CrashGuard';
import { restoreMirror, startMirror } from './platform/StorageMirror';
import { fontsFor } from './ui/fonts';
import { detectGpu } from './render/detectGpu';
import { gpuProfile, type GpuInfo } from '../shared/gpuTier';
import { loadClips } from './characters/Clips';
import { preloadBody } from './characters/RiggedBody';
import { loadNature } from './world/NatureModels';

function webgl2Available(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

/**
 * First launch on a Steam Deck (G24): start with the Deck's graphics profile.
 * Runs once; after that the player's own settings always win.
 */
async function firstRunDeck(settings: Settings): Promise<boolean> {
  if (settings.deckChecked) return false;
  settings.deckChecked = true;
  const env = (await native()?.steamDeck?.().catch(() => false)) ?? false;
  const deck = looksLikeDeck({ steamDeckEnv: env, ua: navigator.userAgent, width: screen.width, height: screen.height, touch: navigator.maxTouchPoints > 0 });
  if (deck) Object.assign(settings, DECK_PROFILE);
  saveSettings(settings);
  return deck;
}

/**
 * Graphics card check (K2): on the first launch, and whenever the game finds
 * itself on a different card (a new PC, or a laptop now on its fast GPU),
 * start from the profile for that card. On the same card the player's own
 * settings always win. The Deck keeps its own profile.
 */
async function checkGpu(settings: Settings, deck: boolean): Promise<GpuInfo | null> {
  const info = await detectGpu();
  // Automated runs use software GL: leave their settings alone unless a test asks.
  const apply = !navigator.webdriver || new URLSearchParams(location.search).has('gpudetect');
  if (!apply || settings.gpuName === info.label) return null;
  settings.gpuName = info.label;
  if (!deck) Object.assign(settings, gpuProfile(info, { width: screen.width, height: screen.height, dpr: window.devicePixelRatio || 1 }));
  saveSettings(settings);
  return deck ? null : info;
}

async function boot(): Promise<void> {
  const app = document.getElementById('app')!;
  const bootEl = document.getElementById('boot');
  if (!webgl2Available()) {
    if (bootEl) bootEl.querySelector('.boot-sub')!.textContent = 'This browser does not support WebGL2. Try a recent Chrome, Edge, Firefox or Safari.';
    return;
  }
  // Desktop: a fresh storage gets the saves and settings the shell kept (H5).
  const restored = await restoreMirror();
  // Crash guard first (H2): it decides whether this session starts in Safe Mode.
  const guard = new CrashGuard(BUILD);
  const settings = loadSettings();
  const deck = await firstRunDeck(settings);
  // Text fields open Steam's on-screen keyboard on the Deck (Phase 9, Deck Verified).
  watchDeckKeyboard(native());
  const card = await checkGpu(settings, deck);
  if (guard.safeMode) holdSettings(guard.applySafeMode(settings));
  // Error capture starts before the game exists; nothing is sent without opt-in.
  const telemetry = new Telemetry();
  telemetry.errors = settings.shareErrors;
  telemetry.analytics = settings.shareAnalytics;
  telemetry.install();
  // The last session crashed (Q1): say where, for the crash dashboard (sent only with analytics opted in).
  if (guard.choice !== 'normal' && guard.previous) telemetry.track('crash', { phase: guard.previous.phase || '?', build: guard.previous.build || BUILD, safe: guard.previous.safe, auto: guard.choice === 'auto-safe' });
  // Only the chosen language's text is downloaded, before the first menu is built.
  // Authored animation clips (P1) load alongside; bodies animate procedurally until they arrive.
  void loadClips();
  // The goblin raiders' model (the common enemy) loads alongside; until it arrives they wear the old figure.
  preloadBody('goblin');
  preloadBody(settings.look.model ?? 'ranger');
  // The modelled trees, rocks and flowers of every land.
  loadNature().catch(() => undefined);
  await Promise.all([loadLanguage(settings.language), fontsFor(settings.language)]);
  setLanguage(settings.language);
  // The experimental WebGPU renderer (F48), by setting or ?renderer=webgpu; WebGL2 otherwise or if it fails.
  const want = new URLSearchParams(location.search).get('renderer') ?? settings.renderer;
  const gpu = want === 'webgpu' || want === 'webgpu-gl' ? await (await import('./render/gpu')).createGpu(want === 'webgpu-gl') : null;
  const game = new Game(app, settings, telemetry, gpu, guard);
  // Shaders compile behind the boot screen instead of stalling the first frames (G25).
  await game.warmShaders();
  if (deck) game.toast('Steam Deck detected: graphics are set for the Deck (Settings → Graphics to change)');
  else if (card) game.toast(`Graphics card: ${card.label}. Graphics set to ${t(QUALITY_NAMES[settings.quality])} (Settings → Graphics to change)`);
  guard.bootNotice();
  if (restored) game.toast('Restored your saves and settings from the desktop backup');
  startMirror();
  // Expose for debugging and automated smoke tests.
  (window as unknown as { helarrow: Game }).helarrow = game;
  bootEl?.classList.add('gone');
  window.setTimeout(() => bootEl?.remove(), 800);
}

void boot();
