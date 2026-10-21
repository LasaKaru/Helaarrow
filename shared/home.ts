/**
 * The player home (F36): a cottage in the Bone Meadows, on clear ground a short walk south of
 * where every story starts. Buy it with Ink Shards; then its walls fill with
 * Warden trophies, its shelves with your fish and pottery, and a frame of
 * lore pages. Sleep in its bed to wake at dawn, rested.
 */
import { MEADOWS, ZoneId } from './terrain';

export const HOME = {
  zone: ZoneId.Meadows,
  /** Centre of the cottage floor, and which way its door faces (yaw, door on +z after rotation). */
  at: MEADOWS.home,
  yaw: 0.35,
  /** Half extents of the floor (x, z) and wall height. */
  half: [4.5, 3.4] as const,
  height: 3,
  price: 1500,
  /** Rested after a night in your own bed: bonus XP for this long. */
  restedXp: 1.1,
  restedFor: 600,
} as const;

export interface HomeState {
  owned: boolean;
  /** Zones whose Warden has fallen (trophies on the wall). */
  trophies: ZoneId[];
}

export function parseHome(raw: unknown): HomeState {
  const out: HomeState = { owned: false, trophies: [] };
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  out.owned = o.owned === true;
  if (Array.isArray(o.trophies)) for (const z of o.trophies) if (typeof z === 'number' && Number.isInteger(z) && ZoneId[z] !== undefined && !out.trophies.includes(z)) out.trophies.push(z);
  return out;
}

/** World position of a point given in the cottage's own frame (x right, z toward the door). */
export function homePoint(lx: number, lz: number): [number, number] {
  const c = Math.cos(HOME.yaw), s = Math.sin(HOME.yaw);
  return [HOME.at[0] + lx * c + lz * s, HOME.at[1] - lx * s + lz * c];
}
