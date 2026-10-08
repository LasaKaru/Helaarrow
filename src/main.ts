import '@fontsource/bangers/400.css';
import '@fontsource/permanent-marker/400.css';
import './ui/styles.css';
import { Game } from './game/Game';
import { loadSettings } from './game/Settings';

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
  const game = new Game(app, loadSettings());
  // Expose for debugging and automated smoke tests.
  (window as unknown as { helarrow: Game }).helarrow = game;
  bootEl?.classList.add('gone');
  window.setTimeout(() => bootEl?.remove(), 800);
}

boot();
