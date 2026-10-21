/**
 * Village rebuilding (G15). Every village has four things the Yaksha raids
 * broke: its well, its granary, its watchtower and its shrine. Bring
 * shards and materials to a site and the village rebuilds it; each one
 * brings people back to work there and gives something once a day. A
 * village with all four rebuilt holds a feast and names you its friend.
 * Pure rules shared by the game and tests.
 */
import type { VillageDef } from './terrain';

export type VProjectId = 'well' | 'granary' | 'tower' | 'shrine';

export interface VProjectDef {
  id: VProjectId;
  name: string;
  /** What you do there once it stands. */
  verb: string;
  icon: string;
  cost: { shards: number; mats: Record<string, number> };
  perk: string;
  /** People who come back to work there. */
  people: number;
}

export const VPROJECTS: VProjectDef[] = [
  { id: 'well', name: 'Dig out the well', verb: 'Draw water', icon: '🪣', cost: { shards: 80, mats: { 'mat-clay': 3 } }, perk: 'Drink to restore your health and stamina', people: 2 },
  { id: 'granary', name: 'Rebuild the granary', verb: 'Take today’s share', icon: '🌾', cost: { shards: 120, mats: { 'mat-resin': 6, 'game-hide': 2 } }, perk: 'A cooked meal waiting for you once a day', people: 3 },
  { id: 'tower', name: 'Raise the watchtower', verb: 'Climb the watchtower', icon: '🗼', cost: { shards: 150, mats: { 'mat-horn': 3, 'mat-resin': 4 } }, perk: 'A lookout marks Yakshas near the village on your map', people: 1 },
  { id: 'shrine', name: 'Repaint the shrine', verb: 'Pray at the shrine', icon: '⛩', cost: { shards: 100, mats: { 'mat-petal': 4 } }, perk: 'Pray once a day to refill your ink and powers', people: 2 },
];

export const VPROJECT_IDS = VPROJECTS.map((p) => p.id);

/** All four rebuilt: a one-time gift. */
export const FEAST = { shards: 250, item: 'charm-lotus' } as const;

/** How far the lookout on a rebuilt watchtower sees. */
export const LOOKOUT_RANGE = 110;

/** Where a project's site stands: on a ring inside the village, one per quarter, turned by the village's name so villages differ. */
export function sitePos(v: VillageDef, i: number): { x: number; z: number; yaw: number } {
  let h = 0;
  for (let k = 0; k < v.key.length; k++) h = (h * 31 + v.key.charCodeAt(k)) >>> 0;
  const a = (h % 628) / 100 + (i / VPROJECTS.length) * Math.PI * 2;
  const d = v.r * 0.62;
  return { x: v.x + Math.sin(a) * d, z: v.z + Math.cos(a) * d, yaw: a + Math.PI };
}

/** What is still missing to pay for a project: shards and each material short, or null if you can afford it. */
export function shortfall(def: VProjectDef, shards: number, have: (id: string) => number): { shards: number; mats: Record<string, number> } | null {
  const mats: Record<string, number> = {};
  for (const [id, n] of Object.entries(def.cost.mats)) if (have(id) < n) mats[id] = n - have(id);
  const s = Math.max(0, def.cost.shards - shards);
  return s > 0 || Object.keys(mats).length ? { shards: s, mats } : null;
}

export interface VillageState {
  done: VProjectId[];
  /** In-game day each project was last used. */
  used: Partial<Record<VProjectId, number>>;
  /** The feast has been held. */
  feast: boolean;
}

export const NEW_VILLAGE: VillageState = { done: [], used: {}, feast: false };

/** Can you use a rebuilt project today? */
export function readyToday(s: VillageState, id: VProjectId, day: number): boolean {
  return s.done.includes(id) && (s.used[id] ?? -1) < day;
}

/** Saved villages, cleaned of anything malformed. */
export function parseVillages(raw: unknown): Record<string, VillageState> {
  const out: Record<string, VillageState> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z0-9-]{1,24}$/.test(k) || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const done = Array.isArray(o.done) ? [...new Set(o.done.filter((x): x is VProjectId => typeof x === 'string' && (VPROJECT_IDS as string[]).includes(x)))] : [];
    const used: Partial<Record<VProjectId, number>> = {};
    if (o.used && typeof o.used === 'object') {
      for (const [p, d] of Object.entries(o.used as Record<string, unknown>)) {
        if ((VPROJECT_IDS as string[]).includes(p) && typeof d === 'number' && Number.isFinite(d)) used[p as VProjectId] = Math.floor(d);
      }
    }
    out[k] = { done, used, feast: o.feast === true && done.length === VPROJECTS.length };
  }
  return out;
}
