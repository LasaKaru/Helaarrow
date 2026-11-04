import { ZoneId } from '../../shared/terrain';
import { sanitizeLook, type PlayerLook } from '../../shared/protocol';
import { ABILITIES, type AbilityId } from '../../shared/abilities';
import { ZONES } from '../../shared/zones';
import { parseStory, type StoryProgress } from '../../shared/story';

export const SLOT_COUNT = 3;
const KEY = (slot: number): string => `helarrow.save.v1.slot${slot}`;

export interface ZoneProgress {
  captured: number[];
  victory: boolean;
  missions: string[];
  /** Freed Yaksha camps and found ink shrines (README §12.4). */
  camps?: string[];
  shrines?: string[];
}

/** One save slot (README §27). Everything is validated on load. */
export interface SaveData {
  v: 1;
  slot: number;
  created: number;
  updated: number;
  /** Seconds played. */
  playTime: number;
  zone: ZoneId;
  pos: [number, number, number];
  kills: number;
  ult: number;
  look: PlayerLook;
  hero: string;
  loadout: AbilityId[];
  waypoint: [number, number] | null;
  zones: Partial<Record<ZoneId, ZoneProgress>>;
  /** Story chapter progress (README §5.6). */
  story?: StoryProgress;
  /** New Game+ cycle (0 = first playthrough). */
  ngPlus?: number;
  /** This New Game+ cycle is played under the Scribe's Test (L2). */
  scribe?: boolean;
  inventory: unknown;
  /** Level records, the run in progress and star chests (H9); validated by LevelFlow.load. */
  levels?: unknown;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isZone = (v: unknown): v is ZoneId => isNum(v) && v in ZONES;

function cleanProgress(raw: unknown): ZoneProgress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    captured: Array.isArray(r.captured) ? r.captured.filter((n): n is number => isNum(n) && n >= 0 && n < 8).slice(0, 8) : [],
    victory: r.victory === true,
    missions: Array.isArray(r.missions) ? r.missions.filter((m): m is string => typeof m === 'string' && m.length <= 32).slice(0, 64) : [],
    camps: Array.isArray(r.camps) ? r.camps.filter((m): m is string => typeof m === 'string' && m.length <= 32).slice(0, 32) : [],
    shrines: Array.isArray(r.shrines) ? r.shrines.filter((m): m is string => typeof m === 'string' && m.length <= 32).slice(0, 64) : [],
  };
}

/** Parse and validate a stored slot; returns null when it is missing or corrupt. */
export function parseSave(raw: unknown, slot: number): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !isZone(r.zone)) return null;
  const pos = Array.isArray(r.pos) && r.pos.length === 3 && r.pos.every(isNum) ? (r.pos as [number, number, number]) : null;
  if (!pos) return null;
  const zones: Partial<Record<ZoneId, ZoneProgress>> = {};
  if (r.zones && typeof r.zones === 'object') {
    for (const [k, v] of Object.entries(r.zones as Record<string, unknown>)) {
      const id = Number(k);
      if (isZone(id)) zones[id] = cleanProgress(v);
    }
  }
  const loadout = Array.isArray(r.loadout) ? r.loadout.filter((a): a is AbilityId => typeof a === 'string' && a in ABILITIES).slice(0, 4) : [];
  const wp = Array.isArray(r.waypoint) && r.waypoint.length === 2 && r.waypoint.every(isNum) ? (r.waypoint as [number, number]) : null;
  return {
    v: 1,
    slot,
    created: isNum(r.created) ? r.created : Date.now(),
    updated: isNum(r.updated) ? r.updated : Date.now(),
    playTime: isNum(r.playTime) ? Math.max(0, r.playTime) : 0,
    zone: r.zone,
    pos: [pos[0], pos[1], pos[2]],
    kills: isNum(r.kills) ? Math.max(0, Math.floor(r.kills)) : 0,
    ult: isNum(r.ult) ? Math.max(0, r.ult) : 0,
    look: sanitizeLook(r.look),
    hero: typeof r.hero === 'string' && /^[a-z]{1,16}$/.test(r.hero) ? r.hero : 'nila',
    loadout,
    waypoint: wp,
    zones,
    inventory: r.inventory ?? null,
    story: parseStory(r.story),
    ngPlus: isNum(r.ngPlus) ? Math.max(0, Math.min(9, Math.floor(r.ngPlus))) : 0,
    scribe: r.scribe === true && isNum(r.ngPlus) && r.ngPlus > 0,
    levels: r.levels && typeof r.levels === 'object' ? r.levels : undefined,
  };
}

/** The copy kept from the save before (H2): a damaged slot falls back to it. */
const BACKUP = (slot: number): string => `${KEY(slot)}.bak`;

/** Slots that were damaged and read from their backup this session. */
export const restoredSlots = new Set<number>();

function parseStored(text: string | null, slot: number): SaveData | null {
  if (!text) return null;
  try {
    return parseSave(JSON.parse(text), slot);
  } catch {
    return null;
  }
}

export function readSlot(slot: number): SaveData | null {
  let main: string | null = null;
  try {
    main = localStorage.getItem(KEY(slot));
  } catch {
    return null;
  }
  const data = parseStored(main, slot);
  if (data || !main) return data;
  // The slot is there but damaged (a crash mid-write, a full disk): use the previous save.
  let backup: string | null = null;
  try {
    backup = localStorage.getItem(BACKUP(slot));
  } catch {
    return null;
  }
  const old = parseStored(backup, slot);
  if (old) restoredSlots.add(slot);
  return old;
}

export type SlotHealth = 'ok' | 'restored' | 'damaged' | 'empty';

/** Settings › Troubleshooting › Check saves (H3): what state each slot is in. */
export function checkSlots(): SlotHealth[] {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => {
    let main: string | null = null, backup: string | null = null;
    try {
      main = localStorage.getItem(KEY(slot));
      backup = localStorage.getItem(BACKUP(slot));
    } catch {
      return 'empty';
    }
    if (!main) return 'empty';
    if (parseStored(main, slot)) return 'ok';
    return parseStored(backup, slot) ? 'restored' : 'damaged';
  });
}

export function writeSlot(data: SaveData): boolean {
  const text = JSON.stringify(data);
  try {
    // Keep the last good save as the backup; never let a damaged one replace it.
    const prev = localStorage.getItem(KEY(data.slot));
    if (prev && parseStored(prev, data.slot)) {
      try {
        localStorage.setItem(BACKUP(data.slot), prev);
      } catch {
        // Not enough room for two copies: drop the backup rather than the save.
        localStorage.removeItem(BACKUP(data.slot));
      }
    }
    localStorage.setItem(KEY(data.slot), text);
    return true;
  } catch {
    return false;
  }
}

export function deleteSlot(slot: number): void {
  try {
    localStorage.removeItem(KEY(slot));
    localStorage.removeItem(BACKUP(slot));
  } catch {
    // Storage unavailable.
  }
}

/** Every slot as one portable file (browser backup / move to another device). */
export interface SaveBundle {
  helarrow: 'saves';
  v: 1;
  exported: number;
  slots: (SaveData | null)[];
}

export function exportSaves(): SaveBundle {
  return { helarrow: 'saves', v: 1, exported: Date.now(), slots: allSlots() };
}

/**
 * Restore slots from an exported file. Each slot is validated; a slot only
 * replaces the local one when it is newer (or `force`). Returns how many
 * slots were restored, or -1 when the file is not a Helarrow save file.
 */
export function importSaves(text: string, force = false): number {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return -1;
  }
  const r = raw as Partial<SaveBundle> | null;
  if (!r || r.helarrow !== 'saves' || !Array.isArray(r.slots)) return -1;
  let n = 0;
  r.slots.slice(0, SLOT_COUNT).forEach((s, i) => {
    const data = parseSave(s, i);
    if (!data) return;
    const local = readSlot(i);
    if (force || !local || data.updated > local.updated) n += writeSlot(data) ? 1 : 0;
  });
  return n;
}

export function allSlots(): (SaveData | null)[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(i));
}

/** The most recently played slot, for Continue. */
export function latestSlot(): SaveData | null {
  let best: SaveData | null = null;
  for (const s of allSlots()) if (s && (!best || s.updated > best.updated)) best = s;
  return best;
}

/** Overall completion: reclaimed sites, Wardens and missions across zones (0..1). */
export function completion(save: SaveData, missionsPerZone: (z: ZoneId) => number): number {
  let got = 0, total = 0;
  for (const z of Object.values(ZONES)) {
    const p = save.zones[z.id];
    total += z.sites.length + 1 + missionsPerZone(z.id);
    if (!p) continue;
    got += p.captured.length + (p.victory ? 1 : 0) + p.missions.length;
  }
  return total ? got / total : 0;
}

export function formatPlayTime(s: number): string {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
