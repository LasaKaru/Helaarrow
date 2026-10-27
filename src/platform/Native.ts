/**
 * Desktop shell bridge (README §19). In the browser `native()` is null and
 * every call is skipped; in the desktop build the preload script exposes
 * this narrow API (Steam achievements and stats, Steam Cloud saves, rich
 * presence, fullscreen, quit). The newer calls are optional so an older
 * desktop shell still works.
 */
export interface NativeBridge {
  platform: 'desktop';
  steam(): Promise<boolean>;
  steamName(): Promise<string>;
  unlockAchievement(id: string): Promise<boolean>;
  setPresence(text: string): Promise<void>;
  setStats?(stats: Record<string, number>): Promise<boolean>;
  cloudEnabled?(): Promise<boolean>;
  cloudRead?(file: string): Promise<string | null>;
  cloudWrite?(file: string, text: string): Promise<boolean>;
  /** True when Steam launched the game on a Steam Deck (G24). */
  steamDeck?(): Promise<boolean>;
  toggleFullscreen(): Promise<void>;
  quit(): Promise<void>;
  /** The shell's copy of the page's saved data (H5), and sending it a fresh copy. */
  storeRead?(): Promise<Record<string, string> | null>;
  storeWrite?(data: Record<string, string>): void;
  /** Open the desktop shell's log folder (H5). */
  openLogs?(): Promise<string>;
  /** Shell version, OS, GPU feature status and Safe Mode, for diagnostics (H5). */
  info?(): Promise<Record<string, unknown>>;
}

export function native(): NativeBridge | null {
  const n = (window as unknown as { helarrowNative?: NativeBridge }).helarrowNative;
  return n && n.platform === 'desktop' ? n : null;
}
