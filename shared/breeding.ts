/**
 * Horses and hunting dogs (Phase 10, X10). Every mount in your stable and
 * every hound in your keep's kennel has three traits, 1 to 10:
 *
 * - **Mounts:** speed (top pace), stamina (how much faster the gallop is)
 *   and nerve (how hard you hit from the saddle).
 * - **Hounds:** nose (how far off it smells Yakshas), bite (what it does to
 *   one when you send it) and pace (how fast and far it runs).
 *
 * At your keep's stables and kennel you **train** an animal once a day (its
 * weakest trait goes up by one), **fit gear** you have bought for it (one
 * piece each), and **breed** two of a kind: a foal or pup arrives a couple of
 * days later with its parents' traits averaged and a little luck on top.
 *
 * Pure rules shared by the game and tests.
 */
import type { WildKind } from './taming';

export type Species = WildKind | 'hound';
export type Stats = [number, number, number];

export const TRAITS: Record<Species, [string, string, string]> = {
  horse: ['speed', 'stamina', 'nerve'],
  elephant: ['speed', 'stamina', 'nerve'],
  hound: ['nose', 'bite', 'pace'],
};

export const BREED = {
  /** Traits run 1..10. */
  min: 1,
  max: 10,
  /** In-game days from breeding to the birth. */
  days: 2,
  /** Breeding fee (shards). */
  fee: 100,
  /** Most hounds in the kennel (the stable's limit is `TAME.foals`). */
  kennel: 4,
  /** Stand within this of a post at the stables or kennel (m). */
  reach: 1.7,
} as const;

/** A small integer hash in [0, 1). */
function h(...n: number[]): number {
  let x = 0x2545f491;
  for (const v of n) x = Math.imul(x ^ (v | 0), 0x9e3779b1) ^ (x >>> 15);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

/** A string to an integer seed. */
export function seedOf(s: string): number {
  let o = 7;
  for (let i = 0; i < s.length; i++) o = (Math.imul(o, 31) + s.charCodeAt(i)) >>> 0;
  return o;
}

/** A wild animal's traits: 3..6 each, the same every time for the same seed. */
export function wildStats(seed: number): Stats {
  return [0, 1, 2].map((k) => 3 + Math.floor(h(seed, k, 11) * 4)) as Stats;
}

/** A mount's traits: its own, or worked out from its name and coat if it was tamed before mounts had them. */
export function mountStats(m: { stats?: number[]; name: string; color: number }): Stats {
  return cleanStats(m.stats) ?? wildStats((seedOf(m.name) ^ m.color) >>> 0);
}

/** Clean traits from a save (or null). */
export function cleanStats(v: unknown): Stats | null {
  if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
  return v.map((x) => Math.max(BREED.min, Math.min(BREED.max, Math.round(x)))) as Stats;
}

/** The trait training raises next: the weakest (the first of equals), or -1 if all are at the top. */
export function trainTarget(s: Stats): number {
  let k = -1;
  for (let i = 0; i < 3; i++) if (s[i] < BREED.max && (k < 0 || s[i] < s[k])) k = i;
  return k;
}

/** Shards to train a trait up from `level`. */
export function trainCost(level: number): number {
  return 20 * level;
}

/** Can an animal last trained on `last` be trained today? */
export function canTrain(last: number | undefined, day: number): boolean {
  return (last ?? -1) < day;
}

/**
 * A foal or pup: each trait the parents' average, then a roll of luck
 * (-1 one time in five, +1 three in ten, +2 one in ten), kept in 1..10.
 */
export function offspring(a: Stats, b: Stats, seed: number): Stats {
  return [0, 1, 2].map((k) => {
    const r = h(seed, k, 29);
    const luck = r < 0.2 ? -1 : r < 0.6 ? 0 : r < 0.9 ? 1 : 2;
    return Math.max(BREED.min, Math.min(BREED.max, Math.round((a[k] + b[k]) / 2) + luck));
  }) as Stats;
}

/** Which parent's coat a foal takes (0 or 1), or 2 for the rare coat (one in twenty). */
export function coatFrom(seed: number): 0 | 1 | 2 {
  const r = h(seed, 53);
  return r < 0.05 ? 2 : r < 0.525 ? 0 : 1;
}

// --- Gear ------------------------------------------------------------------------------------

export type GearId = 'saddle-riding' | 'saddle-war' | 'barding' | 'collar-spiked' | 'scent-pouch' | 'harness';

export interface GearDef {
  id: GearId;
  /** Mounts or hounds. */
  for: 'mount' | 'hound';
  name: string;
  icon: string;
  text: string;
  cost: { shards: number; mats: Record<string, number> };
}

export const GEAR: Record<GearId, GearDef> = {
  'saddle-riding': { id: 'saddle-riding', for: 'mount', name: 'Riding saddle', icon: '🏇', text: 'Faster at every pace', cost: { shards: 120, mats: { 'game-hide': 4 } } },
  'saddle-war': { id: 'saddle-war', for: 'mount', name: 'War saddle', icon: '⚔', text: 'Arrows and strikes from the saddle hit harder', cost: { shards: 180, mats: { 'game-hide': 3, 'mat-horn': 2 } } },
  barding: { id: 'barding', for: 'mount', name: 'Barding', icon: '🛡', text: 'You take less harm in the saddle', cost: { shards: 240, mats: { 'game-hide': 5, 'mat-horn': 3, 'mat-resin': 2 } } },
  'collar-spiked': { id: 'collar-spiked', for: 'hound', name: 'Spiked collar', icon: '⛓', text: 'Bites harder', cost: { shards: 90, mats: { 'game-tusk': 1, 'game-hide': 1 } } },
  'scent-pouch': { id: 'scent-pouch', for: 'hound', name: 'Scent pouch', icon: '👃', text: 'Smells Yakshas from further off', cost: { shards: 80, mats: { 'mat-petal': 2 } } },
  harness: { id: 'harness', for: 'hound', name: 'Running harness', icon: '🦮', text: 'Runs faster and further when sent', cost: { shards: 90, mats: { 'game-hide': 2 } } },
};

export const GEAR_IDS = Object.keys(GEAR) as GearId[];

export function isGearId(v: unknown): v is GearId {
  return typeof v === 'string' && (GEAR_IDS as string[]).includes(v);
}

/** The gear for mounts or hounds, in order. */
export function gearFor(kind: 'mount' | 'hound'): GearId[] {
  return GEAR_IDS.filter((g) => GEAR[g].for === kind);
}

/** The next piece to offer at the tack rack: after the one worn, wrapping round to none. */
export function nextGear(kind: 'mount' | 'hound', worn: GearId | null): GearId | null {
  const list = gearFor(kind);
  const i = worn ? list.indexOf(worn) : -1;
  return i + 1 < list.length ? list[i + 1] : null;
}

// --- What the traits do ----------------------------------------------------------------------

const step = (v: number, per: number): number => 1 + (v - 5) * per;

/** A mount's top speed multiplier (speed, plus the riding saddle). */
export function mountSpeed(s: Stats, gear: GearId | null): number {
  return step(s[0], 0.03) + (gear === 'saddle-riding' ? 0.06 : 0);
}

/** How much of the usual gallop a mount adds (stamina): half at 1, half again at 10. */
export function mountGallop(s: Stats): number {
  return step(s[1], 0.1);
}

/** Damage multiplier for arrows and strikes from the saddle (nerve, plus the war saddle). */
export function mountNerve(s: Stats, gear: GearId | null): number {
  return step(s[2], 0.03) + (gear === 'saddle-war' ? 0.1 : 0);
}

/** Harm you take in the saddle (barding). */
export function mountArmour(gear: GearId | null): number {
  return gear === 'barding' ? 0.8 : 1;
}

/** How far a hound smells Yakshas (m). */
export function houndNose(s: Stats, gear: GearId | null): number {
  return 30 + (s[0] - 5) * 4 + (gear === 'scent-pouch' ? 8 : 0);
}

/** What a hound's bite does to a Yaksha it is sent at. */
export function houndBite(s: Stats, gear: GearId | null): number {
  return 20 + s[1] * 6 + (gear === 'collar-spiked' ? 15 : 0);
}

/** A hound's running speed (m/s) and how far it can be sent (m). */
export function houndPace(s: Stats, gear: GearId | null): { speed: number; range: number } {
  const g = gear === 'harness' ? 1 : 0;
  return { speed: 9.5 * (step(s[2], 0.04) + g * 0.08), range: 30 + (s[2] - 5) * 3 + g * 6 };
}

/** A hound sent at a spot bites the nearest Yaksha within this of it, and pins it this long (s). */
export const BITE = { reach: 3.5, pin: 1.2 } as const;

// --- Hounds and the breeding pen -------------------------------------------------------------

export interface Hound {
  name: string;
  stats: Stats;
  gear: GearId | null;
  trained?: number;
}

export interface Pregnancy {
  species: Species;
  /** The in-game day it is born. */
  due: number;
  stats: Stats;
  coat: string;
  color: number;
}

export interface HusbandryState {
  hounds: Hound[];
  /** The hound that follows you when your companion is the dog. */
  chosen: number;
  /** Gear bought (each piece once; fitting it is free). */
  owned: GearId[];
  /** At most one foal and one pup on the way. */
  expecting: Pregnancy[];
  /** The kennel's first pup has been given. */
  pup: boolean;
}

export const NEW_HUSBANDRY: HusbandryState = { hounds: [], chosen: 0, owned: [], expecting: [], pup: false };

const HOUND_NAMES = ['Rook', 'Kalu', 'Sheba', 'Tiger', 'Bruno', 'Sudu', 'Juno', 'Rocket', 'Biscuit', 'Shadow', 'Ranger', 'Pepper'];

/** A name for a new hound that none in the kennel has yet. */
export function houndName(seed: number, taken: string[]): string {
  const start = Math.floor(h(seed, 3) * HOUND_NAMES.length);
  for (let i = 0; i < HOUND_NAMES.length; i++) {
    const n = HOUND_NAMES[(start + i) % HOUND_NAMES.length];
    if (!taken.includes(n)) return n;
  }
  return `${HOUND_NAMES[start]} ${taken.length + 1}`;
}

/** Saved hounds, gear and births, cleaned of anything malformed. */
export function parseHusbandry(raw: unknown): HusbandryState {
  const out: HusbandryState = { hounds: [], chosen: 0, owned: [], expecting: [], pup: false };
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.hounds)) {
    for (const v of o.hounds) {
      if (!v || typeof v !== 'object' || out.hounds.length >= BREED.kennel) continue;
      const d = v as Record<string, unknown>;
      const stats = cleanStats(d.stats);
      if (!stats || typeof d.name !== 'string' || !d.name.trim()) continue;
      const gear = isGearId(d.gear) && GEAR[d.gear].for === 'hound' ? d.gear : null;
      out.hounds.push({ name: d.name.slice(0, 24), stats, gear, ...(typeof d.trained === 'number' && Number.isFinite(d.trained) ? { trained: Math.floor(d.trained) } : {}) });
    }
  }
  out.chosen = typeof o.chosen === 'number' && o.chosen >= 0 && o.chosen < out.hounds.length ? Math.floor(o.chosen) : 0;
  out.owned = Array.isArray(o.owned) ? [...new Set(o.owned.filter(isGearId))] : [];
  if (Array.isArray(o.expecting)) {
    for (const v of o.expecting) {
      if (!v || typeof v !== 'object') continue;
      const d = v as Record<string, unknown>;
      const stats = cleanStats(d.stats);
      const species = d.species === 'horse' || d.species === 'elephant' || d.species === 'hound' ? d.species : null;
      if (!stats || !species || typeof d.due !== 'number' || !Number.isFinite(d.due)) continue;
      // One on the way per pen: the stable (horses and elephants) and the kennel.
      if (out.expecting.some((p) => (p.species === 'hound') === (species === 'hound'))) continue;
      out.expecting.push({ species, due: Math.floor(d.due), stats, coat: typeof d.coat === 'string' ? d.coat.slice(0, 20) : '', color: typeof d.color === 'number' && Number.isFinite(d.color) ? Math.max(0, Math.min(0xffffff, Math.floor(d.color))) : 0 });
    }
  }
  out.pup = o.pup === true || out.hounds.length > 0;
  return out;
}

/** Text the stables and kennel show (translated with the content). */
export const HUSBANDRY_TEXT = [
  'Build the stables', 'Breed, train and saddle your mounts here',
  ...GEAR_IDS.flatMap((g) => [GEAR[g].name, GEAR[g].text]),
  'speed', 'stamina', 'nerve', 'nose', 'bite', 'pace',
  'Train', 'Fit', 'Take off the gear', 'Breed', 'Whistle for a mount to work with it here', 'Fully trained', 'Trained today — come back tomorrow',
  'You need two of a kind to breed', 'A foal is on the way', 'A pup is on the way', 'due in', 'A foal is born!', 'A pup is born!', 'No room for the newborn — it waits until there is',
  'Take a pup from the kennel', 'The kennel’s first pup is yours', 'Call to heel as your hunting dog', 'is your hunting dog', 'The kennel is empty',
  'Your stable is full', 'Your kennel is full',
] as const;
