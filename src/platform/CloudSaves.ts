import { cloudSlotFile } from '../../shared/steam';
import { freeSlot, parseSyncRecord, syncDecision } from '../../shared/savesync';
import { SLOT_COUNT, deleteSlot, parseSave, readSlot, writeSlot, type SaveData } from '../game/SaveGame';
import { native } from './Native';

const SYNC_KEY = 'helarrow.cloudSync.v1';

/** A slot changed both here and in the cloud since they last agreed (G29). */
export interface SaveConflict {
  slot: number;
  local: SaveData;
  cloud: SaveData;
}

export type ConflictChoice = 'local' | 'cloud' | 'both';

/**
 * Steam Cloud save sync (README §19). Local storage stays the source the
 * game reads; each slot is mirrored to a cloud file after it is written.
 * On boot each slot is compared with its cloud copy and with the stamp of
 * the copy they last agreed on (G29): if only one side changed, it wins
 * quietly; if both did, the slot is reported as a conflict for the player
 * to settle on the save conflict screen. Deleting a slot leaves a tombstone
 * so the cloud does not bring it back. Without the desktop shell (or with
 * Steam Cloud off) every call is a no-op.
 */
export class CloudSaves {
  private enabled: boolean | null = null;

  async available(): Promise<boolean> {
    if (this.enabled !== null) return this.enabled;
    const nb = native();
    this.enabled = !!(nb?.cloudEnabled && nb.cloudRead && nb.cloudWrite && (await nb.cloudEnabled().catch(() => false)));
    return this.enabled;
  }

  private record(): Record<number, number> {
    try {
      return parseSyncRecord(JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null'));
    } catch {
      return {};
    }
  }

  private agree(slot: number, updated: number | null): void {
    const r = this.record();
    if (updated === null) delete r[slot];
    else r[slot] = updated;
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify(r));
    } catch {
      /* private mode: the next boot asks again */
    }
  }

  /** Bring the slots in line with the cloud; returns the slots that changed and those that need the player. */
  async pull(): Promise<{ changed: number[]; conflicts: SaveConflict[] }> {
    const out = { changed: [] as number[], conflicts: [] as SaveConflict[] };
    if (!(await this.available())) return out;
    const nb = native()!;
    const synced = this.record();
    for (let i = 0; i < SLOT_COUNT; i++) {
      const text = await nb.cloudRead!(cloudSlotFile(i)).catch(() => null);
      const local = readSlot(i);
      let cloud: SaveData | null = null;
      let tomb = 0;
      if (text) {
        try {
          const raw = JSON.parse(text) as { deleted?: unknown };
          if (typeof raw?.deleted === 'number') tomb = raw.deleted;
          else cloud = parseSave(raw, i);
        } catch {
          continue;
        }
      }
      if (tomb) {
        // Deleted on another machine after this copy was last played.
        if (local && local.updated < tomb) {
          deleteSlot(i);
          this.agree(i, null);
          out.changed.push(i);
        }
        continue;
      }
      const d = syncDecision(local, cloud, synced[i]);
      if (d === 'cloud' && cloud && writeSlot(cloud)) {
        this.agree(i, cloud.updated);
        out.changed.push(i);
      } else if (d === 'local') {
        await this.push(i);
      } else if (d === 'same') {
        this.agree(i, local!.updated);
      } else if (d === 'conflict' && local && cloud) {
        out.conflicts.push({ slot: i, local, cloud });
      }
    }
    return out;
  }

  /**
   * Settle a conflict: keep this machine's copy (it overwrites the cloud),
   * take the cloud's, or keep both — the cloud copy moves to an empty slot.
   * Returns false when "both" has nowhere to go.
   */
  async resolve(c: SaveConflict, choice: ConflictChoice): Promise<boolean> {
    if (choice === 'cloud') {
      if (!writeSlot({ ...c.cloud, slot: c.slot })) return false;
      this.agree(c.slot, c.cloud.updated);
      return true;
    }
    if (choice === 'both') {
      const free = freeSlot(Array.from({ length: SLOT_COUNT }, (_, i) => i === c.slot || readSlot(i) !== null));
      if (free === null || !writeSlot({ ...c.cloud, slot: free })) return false;
      await this.push(free);
    }
    await this.push(c.slot);
    return true;
  }

  /** Mirror a slot after it was saved locally. */
  async push(slot: number): Promise<boolean> {
    if (!(await this.available())) return false;
    const data = readSlot(slot);
    const text = data ? JSON.stringify(data) : JSON.stringify({ deleted: Date.now() });
    const ok = await native()!.cloudWrite!(cloudSlotFile(slot), text).catch(() => false);
    if (ok) this.agree(slot, data ? data.updated : null);
    return ok;
  }
}
