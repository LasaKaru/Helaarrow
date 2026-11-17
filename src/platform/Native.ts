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
  /** Photo mode (L3): save a PNG (data URL) to Pictures/HELARROW and add it to the Steam screenshot library. */
  savePhoto?(dataUrl: string, location: string): Promise<{ ok: boolean; steam: boolean; path: string; error?: string }>;
  /** Steam game recording markers (W6): mode, state description and moments (shared/timeline.ts). */
  timeline?(req: import('../../shared/timeline').TimelineRequest): void;
  /** Steam's floating keyboard (Phase 9, Deck Verified): whether it applies here (Deck or Big Picture), and showing or hiding it over a field. */
  keyboardWanted?(): Promise<boolean>;
  showKeyboard?(req: { mode: 'single' | 'multi' | 'email' | 'numeric'; x: number; y: number; w: number; h: number } | { hide: true }): Promise<boolean>;
  /** True when Steam launched the game on a Steam Deck (G24). */
  steamDeck?(): Promise<boolean>;
  toggleFullscreen(): Promise<void>;
  /** The window going to the background and back (release QA): focus, blur, minimize, restore, hide, show. */
  onWindowState?(cb: (state: string) => void): () => void;
  quit(): Promise<void>;
  /** The shell's copy of the page's saved data (H5), and sending it a fresh copy. */
  storeRead?(): Promise<Record<string, string> | null>;
  storeWrite?(data: Record<string, string>): void;
  /** Open the desktop shell's log folder (H5). */
  openLogs?(): Promise<string>;
  /** Shell version, OS, GPU feature status and Safe Mode, for diagnostics (H5). */
  info?(): Promise<Record<string, unknown>>;
  /** Steam relay co-op (L1). */
  steamNet?: SteamNetBridge;
}

/** A friend's game advertised through a Steam lobby. */
export interface SteamJoin {
  lobby: string;
  room: string;
  /** The host's SteamID64. */
  host: string;
  hostName: string;
  mode: string;
  zone: number;
}

export interface SteamNetBridge {
  available(): Promise<boolean>;
  host(room: string, meta: { mode: string; zone: number }): Promise<{ ok: boolean; lobby?: string; error?: string }>;
  invite(): Promise<boolean>;
  stopHost(): Promise<void>;
  open(host: string): Promise<boolean>;
  pending(): Promise<SteamJoin | null>;
  send(text: string): void;
  close(): void;
  on(channel: 'steamnet:data', cb: (text: string) => void): () => void;
  on(channel: 'steamnet:closed', cb: (reason: string) => void): () => void;
  on(channel: 'steamnet:join', cb: (info: SteamJoin) => void): () => void;
}

export function native(): NativeBridge | null {
  const n = (window as unknown as { helarrowNative?: NativeBridge }).helarrowNative;
  return n && n.platform === 'desktop' ? n : null;
}
