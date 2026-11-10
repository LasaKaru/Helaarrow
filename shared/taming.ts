/**
 * Taming mounts (G13). Wild horses graze in the open lands and wild
 * elephants roam the southern jungles. Creep up crouched, hold still beside
 * one to win its trust, then climb on and ride out its bucking by leaning
 * against it. A tamed mount joins your stable for good: whistle and it
 * comes to you in any land. Pure rules shared by the game and tests.
 */
import { ZoneId } from './terrain';

export type WildKind = 'horse' | 'elephant';

/** Wild herds: [kind, x, z, count]. */
export const HERDS: Partial<Record<ZoneId, [WildKind, number, number, number][]>> = {
  [ZoneId.Meadows]: [['horse', 120, 90, 5]],
  [ZoneId.Lanka]: [['elephant', -90, 195, 2]],
  [ZoneId.Wonders]: [['horse', -130, -150, 4]],
  [ZoneId.Highlands]: [['horse', -180, 235, 5]],
  [ZoneId.Yamato]: [['horse', 215, -40, 4]],
  [ZoneId.Joseon]: [['horse', 140, 100, 4]],
  [ZoneId.Anuradhapura]: [['elephant', -265, 165, 3]],
  [ZoneId.SilkRoad]: [['horse', 140, 140, 6]],
  [ZoneId.Angkor]: [['elephant', -40, -175, 3]],
  [ZoneId.Himalaya]: [['horse', -170, 85, 4]],
  [ZoneId.Bagan]: [['elephant', 240, 145, 2], ['horse', 150, 100, 3]],
  [ZoneId.Lankapura]: [['elephant', 170, 250, 2], ['horse', 260, -20, 3]],
  [ZoneId.Kandy]: [['elephant', -70, -140, 2], ['horse', 240, 60, 3]],
  [ZoneId.Yala]: [['elephant', -90, 90, 3], ['horse', -280, 40, 2]],
  [ZoneId.China]: [['horse', 150, 60, 3], ['horse', -100, -260, 2]],
  [ZoneId.Rus]: [['horse', 120, 160, 3], ['horse', -40, -260, 2]],
  [ZoneId.Amazon]: [['horse', 160, -60, 2], ['horse', -60, -260, 2]],
  [ZoneId.Rhine]: [['horse', 160, -80, 3], ['horse', -20, -280, 2]],
  [ZoneId.Anatolia]: [['horse', 120, 20, 4], ['horse', -40, -260, 3]],
  [ZoneId.Poland]: [['horse', 120, 20, 3], ['horse', -40, -260, 3]],
  [ZoneId.France]: [['horse', 120, 20, 4], ['horse', -40, -260, 3]],
  [ZoneId.Mexico]: [['horse', 120, 20, 3], ['horse', -40, -260, 3]],
  [ZoneId.Ayutthaya]: [['elephant', 40, -40, 3], ['elephant', -60, 220, 2]],
  [ZoneId.Nile]: [['horse', 60, 120, 3], ['horse', 40, -300, 2]],
};

/** Coats: [name, colour, weight]. The last of each is rare. */
export const COATS: Record<WildKind, [string, number, number][]> = {
  horse: [['bay', 0x6a4024, 5], ['chestnut', 0x8a4a22, 4], ['black', 0x1a1210, 3], ['grey', 0xb8b0a8, 3], ['dun', 0xb08a5a, 3], ['palomino', 0xd0a860, 2], ['white', 0xf0ece4, 0.6]],
  elephant: [['grey', 0x6a625e, 6], ['dusky', 0x5a5450, 4], ['ruddy', 0x7a6458, 3], ['white', 0xe8dcd0, 0.4]],
};

export const TAME = {
  /** Seconds of holding still beside it to win its trust. */
  soothe: { horse: 3, elephant: 5 } as Record<WildKind, number>,
  /** Seconds of bucking to ride out. */
  ride: { horse: 7, elephant: 9 } as Record<WildKind, number>,
  /** How hard it bucks (balance units per second², the elephant sways slower but heavier). */
  buck: { horse: 5.2, elephant: 4.2 } as Record<WildKind, number>,
  /** How hard leaning pushes back. */
  lean: 6.5,
  /** Within this many metres you can soothe it. */
  reach: 3.6,
  /** It hears / scents you walking up like quarry does. */
  hearing: 18,
  scent: 34,
  /** Most mounts you can tame; foals bred at your keep's stables (X10) can fill it up to `foals`. */
  stable: 4,
  foals: 6,
} as const;

/** Mulberry32-style hash of integers in [0, 1). */
function h(...n: number[]): number {
  let x = 0x9e3779b9;
  for (const v of n) x = Math.imul(x ^ (v | 0), 0x85ebca6b) ^ (x >>> 13);
  x = Math.imul(x ^ (x >>> 16), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** The coat of herd member `i` in a zone: the same for everyone. */
export function herdCoat(kind: WildKind, zone: ZoneId, herd: number, i: number): { name: string; color: number } {
  const table = COATS[kind];
  const total = table.reduce((a, [, , w]) => a + w, 0);
  let r = h(zone, herd, i, 41) * total;
  for (const [name, color, w] of table) {
    if (r < w) return { name, color };
    r -= w;
  }
  return { name: table[0][0], color: table[0][1] };
}

export interface Buck {
  /** -1..1: fall off at either end. */
  balance: number;
  vel: number;
  t: number;
  /** Current shove direction and seconds left in it. */
  shove: number;
  shoveT: number;
}

export const NEW_BUCK: Buck = { balance: 0, vel: 0, t: 0, shove: 0, shoveT: 0 };

/**
 * One step of riding out a buck. The animal shoves you one way then the
 * other in irregular bursts; leaning (-1..1, the move axis) pushes back.
 * `roll` in [0, 1) decides the next shove. Returns the new state and the
 * outcome so far.
 */
export function buckStep(b: Buck, kind: WildKind, lean: number, dt: number, roll: number): { b: Buck; result: 'riding' | 'thrown' | 'tamed' } {
  const n: Buck = { ...b, t: b.t + dt, shoveT: b.shoveT - dt };
  if (n.shoveT <= 0) {
    // A new burst: mostly away from centre, sometimes a feint back.
    const side = roll < 0.5 ? -1 : 1;
    n.shove = side * (0.6 + roll * 0.8);
    n.shoveT = 0.35 + (roll * 7919 % 1) * 0.55;
  }
  // Bucking eases off as it tires.
  const tire = 1 - Math.min(0.45, n.t / TAME.ride[kind] * 0.45);
  n.vel += (n.shove * TAME.buck[kind] * tire - Math.max(-1, Math.min(1, lean)) * TAME.lean) * dt;
  n.vel *= Math.exp(-1.8 * dt);
  n.balance += n.vel * dt;
  if (Math.abs(n.balance) >= 1) return { b: n, result: 'thrown' };
  if (n.t >= TAME.ride[kind]) return { b: n, result: 'tamed' };
  return { b: n, result: 'riding' };
}

const NAMES: Record<WildKind, string[]> = {
  horse: ['Kandula', 'Swift Ink', 'Asvaka', 'Sora', 'Gale', 'Bumblebee', 'Chetak', 'Ash', 'Tengri', 'Dawn', 'Pebble', 'Thunder'],
  elephant: ['Raja', 'Kandula', 'Airavata', 'Mangala', 'Gemunu', 'Tusker', 'Pearl', 'Mountain', 'Lotus', 'Old Moon'],
};

/** A name for a newly tamed mount that no one in the stable has yet. */
export function mountName(kind: WildKind, seed: number, taken: string[]): string {
  const list = NAMES[kind];
  const start = Math.floor(h(seed, 7) * list.length);
  for (let i = 0; i < list.length; i++) {
    const n = list[(start + i) % list.length];
    if (!taken.includes(n)) return n;
  }
  return `${list[start]} ${taken.length + 1}`;
}

export interface StableMount {
  kind: WildKind;
  color: number;
  coat: string;
  name: string;
  /** Where it was tamed (zone id). */
  from: number;
  /** Speed, stamina and nerve 1..10 (X10; a mount tamed before has them worked out from its name and coat). */
  stats?: [number, number, number];
  /** The gear it wears and the in-game day it was last trained (X10). */
  gear?: string;
  trained?: number;
}

/** Saved stable, cleaned of anything malformed. */
export function parseStable(raw: unknown): StableMount[] {
  if (!Array.isArray(raw)) return [];
  const out: StableMount[] = [];
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    if (o.kind !== 'horse' && o.kind !== 'elephant') continue;
    if (typeof o.color !== 'number' || !Number.isFinite(o.color)) continue;
    out.push({
      kind: o.kind, color: Math.max(0, Math.min(0xffffff, Math.floor(o.color))),
      coat: typeof o.coat === 'string' ? o.coat.slice(0, 20) : o.kind === 'elephant' ? 'grey' : 'bay',
      name: typeof o.name === 'string' && o.name.trim() ? o.name.slice(0, 24) : o.kind === 'elephant' ? 'Elephant' : 'Horse',
      from: typeof o.from === 'number' ? Math.floor(o.from) : 0,
    });
    const m = out[out.length - 1];
    if (Array.isArray(o.stats) && o.stats.length === 3 && o.stats.every((x) => typeof x === 'number' && Number.isFinite(x))) m.stats = o.stats.map((x: number) => Math.max(1, Math.min(10, Math.round(x)))) as [number, number, number];
    if (typeof o.gear === 'string' && /^[a-z-]{1,20}$/.test(o.gear)) m.gear = o.gear;
    if (typeof o.trained === 'number' && Number.isFinite(o.trained)) m.trained = Math.floor(o.trained);
    if (out.length >= TAME.foals) break;
  }
  return out;
}

/**
 * Vehicle id of a tamed mount: high enough never to clash with a zone's
 * vehicles (1..n), and carrying its owner, kind and coat so other players
 * in co-op can build it the moment they see it ridden.
 */
const TAMED_BASE = 2 ** 40;
export function tamedId(owner: string, kind: WildKind, color: number): number {
  let o = 0;
  for (let i = 0; i < owner.length; i++) o = (Math.imul(o, 31) + owner.charCodeAt(i)) >>> 0;
  return TAMED_BASE + (o % 4096) * 2 ** 25 + (kind === 'elephant' ? 2 ** 24 : 0) + (color & 0xffffff);
}

export function isTamedId(id: number): boolean {
  return Number.isSafeInteger(id) && id >= TAMED_BASE;
}

export function decodeTamed(id: number): { kind: WildKind; color: number } | null {
  if (!isTamedId(id)) return null;
  const low = (id - TAMED_BASE) % 2 ** 25;
  return { kind: low >= 2 ** 24 ? 'elephant' : 'horse', color: low % 2 ** 24 };
}
