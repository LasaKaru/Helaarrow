/**
 * Updates and What's new (I2). The desktop shell's updater talks to the
 * page through the preload bridge (`helarrowNative.updates`); this wraps it
 * and turns its status into words for the menu. What's new works in every
 * build: the version last played is remembered, and the notes newer than it
 * are shown once after an update.
 */
import { CHANGELOG, newSince, type ChangelogEntry } from '../../shared/changelog';
import { native } from './Native';

declare const __VERSION__: string | undefined;

/** This build's version (package.json, stamped from the release tag). */
export const VERSION: string = typeof __VERSION__ === 'string' ? __VERSION__ : CHANGELOG[0].version;

export type UpdateState = 'off' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';

export interface UpdateStatus {
  state: UpdateState;
  /** Why updates are off: dev, steam, portable, unsupported, no-feed, disabled, missing. */
  reason?: string;
  current?: string;
  /** The new version (available, downloading, ready). */
  version?: string;
  percent?: number;
  /** Download updates by themselves. */
  auto?: boolean;
  error?: string;
}

export interface UpdateBridge {
  status(): Promise<UpdateStatus | null>;
  check(): Promise<UpdateStatus | null>;
  download(): Promise<UpdateStatus | null>;
  install(): Promise<boolean>;
  setAuto(on: boolean): Promise<UpdateStatus | null>;
  onStatus(cb: (s: UpdateStatus) => void): () => void;
}

/** The shell's updater, or null in the browser and in older shells. */
export function updateBridge(): UpdateBridge | null {
  const n = native() as unknown as { updates?: UpdateBridge } | null;
  return n?.updates ?? null;
}

/** One line for Settings › Updates (English; the menu translates it). */
export function updateLine(s: UpdateStatus | null): string {
  if (!s) return 'Updates are not available in this version';
  switch (s.state) {
    case 'off':
      return s.reason === 'steam' ? 'Steam keeps the game up to date'
        : s.reason === 'dev' ? 'Updates are off in development builds'
          : s.reason === 'portable' ? 'This portable copy does not update itself'
            : 'Updates are off for this copy';
    case 'idle': return `Version ${s.current ?? VERSION}`;
    case 'checking': return 'Checking for updates…';
    case 'none': return `Up to date (version ${s.current ?? VERSION})`;
    case 'available': return `Version ${s.version} is available`;
    case 'downloading': return `Downloading version ${s.version}: ${s.percent ?? 0}%`;
    case 'ready': return `Version ${s.version} is ready: restart to update`;
    case 'error': return 'Could not check for updates. Are you online?';
  }
}

const LAST_KEY = 'helarrow.lastVersion.v1';

/**
 * The notes to show now: entries newer than the version last played. The
 * first run only remembers the version (a new player has nothing to catch up on).
 */
export function whatsNewOnStart(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage, current = VERSION): ChangelogEntry[] {
  let last: string | null = null;
  try {
    last = store.getItem(LAST_KEY);
    store.setItem(LAST_KEY, current);
  } catch {
    return [];
  }
  return newSince(last, current);
}
