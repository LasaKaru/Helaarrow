/**
 * Your own fort (Phase 10, X10). A ruined keep stands on the rise between the
 * Bone Meadows camp and Pennant Ridge. Bring shards and materials and you
 * rebuild it piece by piece: the curtain walls, the gate, a watchtower, a
 * barracks, a forge and a kennel. Townsfolk you free from the cages come to
 * live there and take up spears for you — one for every few you have saved,
 * and more once the barracks stands.
 *
 * A fort draws raiders. Once the walls are up, a bandit band comes every few
 * days. Be there and you fight them off beside your recruits; be away and the
 * keep holds or falls on its own strength (works standing plus recruits
 * against the size of the band). Held, it pays; fallen, the raiders wreck a
 * work, which you repair for half its cost.
 *
 * Pure rules shared by the game and tests.
 */
import { ZoneId } from './zones';

export type WorkId = 'walls' | 'gate' | 'tower' | 'barracks' | 'forge' | 'kennel' | 'stables';

export interface WorkDef {
  id: WorkId;
  name: string;
  icon: string;
  cost: { shards: number; mats: Record<string, number> };
  /** What it gives once it stands. */
  perk: string;
  /** What it adds to the keep's strength against a raid you are not there for. */
  defense: number;
  /** Where it stands inside the keep: angle round the centre from the gate (rad) and distance (m). */
  at: [number, number];
}

export const KEEP = {
  zone: ZoneId.Meadows,
  x: 60,
  z: -20,
  /** Curtain wall radius (m); the gate faces the camp. */
  radius: 11,
  gateYaw: Math.atan2(6 - 60, -70 + 20),
  /** You are "at the keep" within `near` (a raid starts) and have left it beyond `far` (m). */
  near: 55,
  far: 110,
  /** Stand within this of a work to build or use it (m). */
  reach: 3.2,
} as const;

export const WORKS: WorkDef[] = [
  { id: 'walls', name: 'Raise the curtain walls', icon: '🧱', cost: { shards: 200, mats: { 'mat-clay': 6, 'mat-resin': 4 } }, perk: 'The keep is yours to hold — and raiders will come for it', defense: 3, at: [0.55, 11] },
  { id: 'gate', name: 'Hang the gate', icon: '🚪', cost: { shards: 150, mats: { 'mat-horn': 3, 'game-hide': 2 } }, perk: 'A gate that bars raiders while your recruits hold the walls', defense: 2, at: [0, 11] },
  { id: 'tower', name: 'Raise the watchtower', icon: '🗼', cost: { shards: 180, mats: { 'mat-resin': 5, 'mat-horn': 2 } }, perk: 'A lookout who sees raiders coming a day ahead', defense: 2, at: [2.4, 8] },
  { id: 'barracks', name: 'Build the barracks', icon: '🛏', cost: { shards: 220, mats: { 'game-hide': 4, 'mat-resin': 6 } }, perk: 'Room for eight recruits instead of three', defense: 1, at: [-2.3, 6] },
  { id: 'forge', name: 'Light the forge', icon: '⚒', cost: { shards: 250, mats: { 'game-antler': 3, 'game-tusk': 2 } }, perk: 'Recruits fight harder, and the smith has ink vials for you once a day', defense: 2, at: [1.3, 5] },
  { id: 'kennel', name: 'Build the kennel', icon: '🐕', cost: { shards: 160, mats: { 'game-meat': 4, 'game-hide': 2 } }, perk: 'Hounds that guard the keep and bring in game once a day', defense: 1, at: [-1.1, 6.5] },
  { id: 'stables', name: 'Build the stables', icon: '🐎', cost: { shards: 200, mats: { 'game-hide': 3, 'mat-resin': 5 } }, perk: 'Breed, train and saddle your mounts here', defense: 0, at: [Math.PI, 7.5] },
];

export const WORK_IDS = WORKS.map((w) => w.id);

export const RECRUIT = {
  /** One recruit for every this many townsfolk you have saved from the cages. */
  perSaved: 3,
  /** How many the keep can house without and with the barracks. */
  cap: 3,
  capBarracks: 8,
  /** The forge's steel: recruits fight as if you were this many levels higher. */
  forgeLevels: 4,
} as const;

export const RAID = {
  /** Days between raids once the walls stand (an in-game day is five minutes). */
  every: 3,
  /** A raid you are not there for is fought without you a day after it was due. */
  grace: 1,
  /** Raiders in a band: a base, one more for every raid held, up to a cap. */
  base: 4,
  grow: 1,
  max: 10,
  /** They come in from this far out (m). */
  from: 48,
  /** A raid held pays this in shards (plus `perRaider` each) and XP; one you fight in pays half again. */
  shards: 60,
  perRaider: 12,
  xp: 120,
  live: 1.5,
} as const;

/** Where a work stands, in world space, and the way it faces (toward the centre). */
export function workPos(id: WorkId): { x: number; z: number; yaw: number } {
  const w = WORKS.find((d) => d.id === id)!;
  const a = KEEP.gateYaw + w.at[0];
  const x = KEEP.x + Math.sin(a) * w.at[1], z = KEEP.z + Math.cos(a) * w.at[1];
  return { x, z, yaw: a + Math.PI };
}

/** The gate's spot on the wall ring. */
export function gatePos(): { x: number; z: number; yaw: number } {
  return { x: KEEP.x + Math.sin(KEEP.gateYaw) * KEEP.radius, z: KEEP.z + Math.cos(KEEP.gateYaw) * KEEP.radius, yaw: KEEP.gateYaw };
}

/** What is still missing to pay for a work (or its repair, which is half the shards and no materials), or null. */
export function workShortfall(def: WorkDef, shards: number, have: (id: string) => number, repair = false): { shards: number; mats: Record<string, number> } | null {
  const need = repair ? repairCost(def) : def.cost.shards;
  const mats: Record<string, number> = {};
  if (!repair) for (const [id, n] of Object.entries(def.cost.mats)) if (have(id) < n) mats[id] = n - have(id);
  const s = Math.max(0, need - shards);
  return s > 0 || Object.keys(mats).length ? { shards: s, mats } : null;
}

export function repairCost(def: WorkDef): number {
  return Math.ceil(def.cost.shards / 2);
}

export interface KeepState {
  done: WorkId[];
  /** Works the raiders wrecked: they stand but give nothing until repaired. */
  broken: WorkId[];
  /** In-game day each daily work was last used. */
  used: Partial<Record<WorkId, number>>;
  /** The in-game day the next raid comes (-1 until the walls stand). */
  nextRaid: number;
  held: number;
  fallen: number;
  /** Recruits the keep has already greeted (so a new arrival is announced once). */
  seen: number;
}

export const NEW_KEEP: KeepState = { done: [], broken: [], used: {}, nextRaid: -1, held: 0, fallen: 0, seen: 0 };

/** A work that stands and is not wrecked. */
export function working(s: KeepState, id: WorkId): boolean {
  return s.done.includes(id) && !s.broken.includes(id);
}

/** Recruits living at the keep for this many townsfolk saved (none until the walls stand to house them). */
export function recruits(s: KeepState, saved: number): number {
  if (!working(s, 'walls')) return 0;
  const cap = working(s, 'barracks') ? RECRUIT.capBarracks : RECRUIT.cap;
  return Math.min(cap, Math.floor(Math.max(0, saved) / RECRUIT.perSaved));
}

/** Raiders in the next band. */
export function raidSize(s: KeepState): number {
  return Math.min(RAID.max, RAID.base + s.held * RAID.grow);
}

/** The keep's strength in a raid you are not there for. */
export function keepDefense(s: KeepState, saved: number): number {
  let d = 0;
  for (const w of WORKS) if (working(s, w.id)) d += w.defense;
  const r = recruits(s, saved);
  return d + r * (working(s, 'forge') ? 1.5 : 1);
}

export function raidDue(s: KeepState, day: number): boolean {
  return s.nextRaid >= 0 && day >= s.nextRaid;
}

/** Can you use a daily work today? */
export function readyToday(s: KeepState, id: WorkId, day: number): boolean {
  return working(s, id) && (s.used[id] ?? -1) < day;
}

/** Shards a held raid pays. */
export function raidPay(size: number, live: boolean): number {
  const n = RAID.shards + size * RAID.perRaider;
  return live ? Math.round(n * RAID.live) : n;
}

/** The work a fallen raid wrecks: the last one built that still stands, never the walls themselves. */
export function wreckTarget(s: KeepState): WorkId | null {
  for (let i = s.done.length - 1; i >= 0; i--) {
    const id = s.done[i];
    if (id !== 'walls' && !s.broken.includes(id)) return id;
  }
  return null;
}

/**
 * Settle a raid: held or fallen, and what changes. `live` raids are held when
 * you and your recruits beat the band; others on the keep's strength.
 */
export function settleRaid(s: KeepState, day: number, held: boolean): { held: boolean; pay: number; wrecked: WorkId | null } {
  const size = raidSize(s);
  s.nextRaid = day + RAID.every;
  if (held) {
    s.held++;
    return { held, pay: raidPay(size, false), wrecked: null };
  }
  s.fallen++;
  const w = wreckTarget(s);
  if (w) s.broken.push(w);
  return { held, pay: 0, wrecked: w };
}

/** Would the keep hold a raid on its own? */
export function holdsAlone(s: KeepState, saved: number): boolean {
  return keepDefense(s, saved) >= raidSize(s);
}

/** A saved keep, cleaned of anything malformed. */
export function parseKeep(raw: unknown): KeepState {
  if (!raw || typeof raw !== 'object') return { ...NEW_KEEP, done: [], broken: [], used: {} };
  const o = raw as Record<string, unknown>;
  const ids = (v: unknown): WorkId[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is WorkId => typeof x === 'string' && (WORK_IDS as string[]).includes(x)))] : []);
  const done = ids(o.done);
  const broken = ids(o.broken).filter((id) => done.includes(id) && id !== 'walls');
  const used: Partial<Record<WorkId, number>> = {};
  if (o.used && typeof o.used === 'object') {
    for (const [k, d] of Object.entries(o.used as Record<string, unknown>)) if ((WORK_IDS as string[]).includes(k) && typeof d === 'number' && Number.isFinite(d)) used[k as WorkId] = Math.floor(d);
  }
  const num = (v: unknown, lo: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.floor(v)) : lo);
  return { done, broken, used, nextRaid: done.includes('walls') ? num(o.nextRaid, 0) : -1, held: num(o.held, 0), fallen: num(o.fallen, 0), seen: num(o.seen, 0) };
}

/** Text the keep shows (translated with the content). */
export const STRONGHOLD_TEXT = [
  ...WORKS.flatMap((w) => [w.name, w.perk]),
  'Your keep', 'The ruined keep', 'Rebuild it stone by stone', 'Raiders are coming for your keep!', 'The keep holds!', 'The keep has fallen',
  'Raiders struck your keep while you were away', 'Repair', 'still need',
  'recruits', 'Next raid in', 'days', 'Raiders come today', 'The lookout sees raiders on the road — they come tomorrow',
  'Your recruits held off the raiders', 'The raiders wrecked a work at your keep — repair it for half its cost', 'Raise the walls to house recruits',
  'Freed townsfolk have come to live at your keep', 'The smith hands you ink vials', 'The hounds bring in game',
  'The smith has nothing ready today', 'The hounds have hunted today', 'come back tomorrow', 'Wrecked by raiders',
] as const;
