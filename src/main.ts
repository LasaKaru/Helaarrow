import '@fontsource/bangers/400.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource/noto-sans-sinhala/400.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-jp/400.css';
import '@fontsource/noto-sans-kr/400.css';
import '@fontsource/noto-sans-thai/400.css';
import './ui/styles.css';
import { Game } from './game/Game';
import { loadSettings } from './game/Settings';
import { setLanguage } from './i18n';
import { Telemetry } from './platform/Telemetry';

function webgl2Available(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

function boot(): void {
  const app = document.getElementById('app')!;
  const bootEl = document.getElementById('boot');
  if (!webgl2Available()) {
    if (bootEl) bootEl.querySelector('.boot-sub')!.textContent = 'This browser does not support WebGL2. Try a recent Chrome, Edge, Firefox or Safari.';
    return;
  }
  const settings = loadSettings();
  // Error capture starts before the game exists; nothing is sent without opt-in.
  const telemetry = new Telemetry();
  telemetry.errors = settings.shareErrors;
  telemetry.analytics = settings.shareAnalytics;
  telemetry.install();
  setLanguage(settings.language);
  const game = new Game(app, settings, telemetry);
  // Expose for debugging and automated smoke tests.
  (window as unknown as { helarrow: Game }).helarrow = game;
  bootEl?.classList.add('gone');
  window.setTimeout(() => bootEl?.remove(), 800);
}

boot();
