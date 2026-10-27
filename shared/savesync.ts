/**
 * Steam Cloud sync decisions (G29). Each slot remembers the `updated` stamp
 * of the copy it last agreed on with the cloud. When only one side has
 * changed since, that side wins quietly; when both have (played offline on
 * two machines), neither is thrown away — the player is shown both copies
 * and picks. Pure rules shared by the game and tests.
 */
export type SyncDecision = 'none' | 'same' | 'local' | 'cloud' | 'conflict';

export function syncDecision(local: { updated: number } | null, cloud: { updated: number } | null, synced: number | undefined): SyncDecision {
  if (!local && !cloud) return 'none';
  if (!cloud) return 'local';
  if (!local) return 'cloud';
  if (local.updated === cloud.updated) return 'same';
  if (synced !== undefined) {
    if (local.updated === synced) return 'cloud';
    if (cloud.updated === synced) return 'local';
  }
  // Both moved on since they last agreed (or this machine never synced this slot): ask.
  return 'conflict';
}

/** Per-slot stamps of the last agreed copy, from storage. */
export function parseSyncRecord(raw: unknown): Record<number, number> {
  const out: Record<number, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const slot = Number(k);
      if (Number.isInteger(slot) && slot >= 0 && slot < 16 && typeof v === 'number' && Number.isFinite(v)) out[slot] = v;
    }
  }
  return out;
}

/** The first empty slot that can take a second copy ("keep both"), or null. */
export function freeSlot(occupied: readonly boolean[]): number | null {
  const i = occupied.indexOf(false);
  return i < 0 ? null : i;
}
