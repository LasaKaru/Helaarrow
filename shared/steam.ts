import { ACHIEVEMENTS, type LifeStat } from './achievements';

/**
 * Steamworks mapping (README §19): achievement and stat API names, the
 * manifest the partner site needs, and the rule for merging Steam Cloud
 * saves with the local ones. Pure data so tests and build scripts share it.
 */

/** Steam API names are upper-case letters, digits and underscores ('first-stroke' → 'FIRST_STROKE'). */
export function steamApiName(id: string): string {
  return id.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
}

/** Lifetime stats mirrored to Steam (so achievement progress bars work in the overlay). */
export const STEAM_STATS: readonly LifeStat[] = ['banish', 'headshot', 'banner', 'warden', 'mission', 'saved', 'assassinate', 'sync', 'sink', 'city', 'chapter'];

export function steamStatName(stat: LifeStat): string {
  return `STAT_${steamApiName(stat)}`;
}

export interface SteamAchievementRow {
  apiName: string;
  name: string;
  description: string;
  hidden: boolean;
  /** Progress stat and goal (Steam shows a bar). */
  stat: string | null;
  goal: number;
}

/** Everything to enter on the Steamworks partner site, one row per achievement. */
export function steamManifest(): SteamAchievementRow[] {
  return ACHIEVEMENTS.map((a) => ({
    apiName: steamApiName(a.id),
    name: a.name,
    description: a.text,
    hidden: !!a.secret,
    stat: STEAM_STATS.includes(a.stat) ? steamStatName(a.stat) : null,
    goal: a.goal,
  }));
}

/** Cloud file for a save slot. */
export function cloudSlotFile(slot: number): string {
  return `slot${slot}.json`;
}

/**
 * Which copy of a save wins: the most recently updated one; a cloud copy
 * that fails to parse or is older never overwrites a good local save.
 */
export function pickNewer<T extends { updated: number }>(local: T | null, cloud: T | null): 'local' | 'cloud' | 'none' {
  if (!local && !cloud) return 'none';
  if (!cloud) return 'local';
  if (!local) return 'cloud';
  return cloud.updated > local.updated ? 'cloud' : 'local';
}
