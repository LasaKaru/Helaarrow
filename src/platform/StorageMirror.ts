/**
 * Desktop storage mirror (H5). The page keeps saves and settings in local
 * storage, which belongs to the page's address. The desktop shell keeps a
 * copy of every `helarrow.*` key in a file in its user-data folder, so a
 * changed address (the built-in server could not get its usual port) or
 * damaged browser storage does not lose anyone's saves.
 */
import { native } from './Native';

const PREFIX = 'helarrow.';
/** Set on the first visit of an address; its absence means this storage is new. */
const SETTINGS = 'helarrow.settings.v1';

function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) out[k] = localStorage.getItem(k) ?? '';
    }
  } catch {
    // Storage unavailable.
  }
  return out;
}

/**
 * On a fresh storage, put back everything the shell kept. Returns how many
 * keys came back. Storage that already has settings is never touched, so a
 * slot deleted on purpose stays deleted.
 */
export async function restoreMirror(): Promise<number> {
  const n = native();
  if (!n?.storeRead) return 0;
  try {
    if (localStorage.getItem(SETTINGS) !== null) return 0;
  } catch {
    return 0;
  }
  const data = await n.storeRead().catch(() => null);
  if (!data) return 0;
  let restored = 0;
  for (const [k, v] of Object.entries(data)) {
    if (!k.startsWith(PREFIX) || typeof v !== 'string') continue;
    try {
      localStorage.setItem(k, v);
      restored++;
    } catch {
      break;
    }
  }
  return restored;
}

let last = '';

/** Send the shell a copy when anything changed. */
export function mirrorNow(): void {
  const n = native();
  if (!n?.storeWrite) return;
  const snap = snapshot();
  const text = JSON.stringify(snap);
  if (text === last) return;
  last = text;
  n.storeWrite(snap);
}

/** Keep the copy fresh: every 10 s when something changed, and as the page closes. */
export function startMirror(): void {
  if (!native()?.storeWrite) return;
  mirrorNow();
  window.setInterval(mirrorNow, 10_000);
  window.addEventListener('pagehide', mirrorNow);
}
