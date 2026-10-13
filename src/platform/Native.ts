/**
 * Desktop shell bridge (README §19). In the browser `native()` is null and
 * every call is skipped; in the desktop build the preload script exposes
 * this narrow API (Steam achievements, rich presence, fullscreen, quit).
 */
export interface NativeBridge {
  platform: 'desktop';
  steam(): Promise<boolean>;
  steamName(): Promise<string>;
  unlockAchievement(id: string): Promise<boolean>;
  setPresence(text: string): Promise<void>;
  toggleFullscreen(): Promise<void>;
  quit(): Promise<void>;
}

export function native(): NativeBridge | null {
  const n = (window as unknown as { helarrowNative?: NativeBridge }).helarrowNative;
  return n && n.platform === 'desktop' ? n : null;
}
