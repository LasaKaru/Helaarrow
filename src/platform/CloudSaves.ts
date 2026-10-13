import { cloudSlotFile, pickNewer } from '../../shared/steam';
import { SLOT_COUNT, deleteSlot, parseSave, readSlot, writeSlot } from '../game/SaveGame';
import { native } from './Native';

/**
 * Steam Cloud save sync (README §19). Local storage stays the source the
 * game reads; each slot is mirrored to a cloud file after it is written,
 * and on boot any slot whose cloud copy is newer is pulled down. Deleting a
 * slot leaves a tombstone so the cloud does not bring it back. Without the
 * desktop shell (or with Steam Cloud off) every call is a no-op.
 */
export class CloudSaves {
  private enabled: boolean | null = null;

  async available(): Promise<boolean> {
    if (this.enabled !== null) return this.enabled;
    const nb = native();
    this.enabled = !!(nb?.cloudEnabled && nb.cloudRead && nb.cloudWrite && (await nb.cloudEnabled().catch(() => false)));
    return this.enabled;
  }

  /** Pull newer cloud copies into local slots; returns the slots that changed. */
  async pull(): Promise<number[]> {
    if (!(await this.available())) return [];
    const nb = native()!;
    const changed: number[] = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const text = await nb.cloudRead!(cloudSlotFile(i)).catch(() => null);
      if (!text) continue;
      let cloud = null;
      let tomb = 0;
      try {
        const raw = JSON.parse(text) as { deleted?: unknown };
        if (typeof raw?.deleted === 'number') tomb = raw.deleted;
        else cloud = parseSave(raw, i);
      } catch {
        continue;
      }
      const local = readSlot(i);
      if (tomb) {
        // Deleted on another machine after this copy was last played.
        if (local && local.updated < tomb) {
          deleteSlot(i);
          changed.push(i);
        }
        continue;
      }
      if (cloud && pickNewer(local, cloud) === 'cloud' && writeSlot(cloud)) changed.push(i);
    }
    return changed;
  }

  /** Mirror a slot after it was saved locally. */
  async push(slot: number): Promise<boolean> {
    if (!(await this.available())) return false;
    const data = readSlot(slot);
    const text = data ? JSON.stringify(data) : JSON.stringify({ deleted: Date.now() });
    return native()!.cloudWrite!(cloudSlotFile(slot), text).catch(() => false);
  }
}
