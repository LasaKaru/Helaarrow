/**
 * Daily Ink Vaults (G17). Every day each land opens one vault: a portal
 * beside one of its landmarks leads up to a sealed chamber pinned in the
 * sky. Inside, three waves and a masked champion under the day's curse;
 * the first clear of the day opens the reliquary chest, later clears pay a
 * little. The landmark, the curse and the waves are seeded by the date, so
 * everyone faces the same vault on the same day. Pure rules shared by the
 * game and tests.
 */
import { ZONES } from './zones';
import { CURSES } from './modifiers';
import type { ZoneId } from './terrain';

export const VAULT = {
  /** The chamber floats this high above the land's centre. */
  floorY: 420,
  /** Floor radius, and the wall ring just outside it. */
  radius: 19,
  /** Seconds between waves. */
  rest: 4,
  /** Fall this far below the floor and the vault throws you out. */
  fallOut: 25,
  /** First clear of the day, and any clear after. */
  firstReward: 260,
  repeatReward: 60,
} as const;

/** Curses a vault can lay: the ones on the Yakshas (weather doesn't reach the sky, and Dry Ink belongs to long runs). */
const VAULT_CURSES = CURSES.map((c) => c.id).filter((id) => id !== 'tempest' && id !== 'nightfall' && id !== 'dry');

/** The reliquary: one of these, chosen by the day. */
const RELICS = ['quiver-well', 'charm-elephant', 'bow-colossus', 'charm-tusk', 'quiver-hunter', 'charm-antler', 'bow-swift', 'charm-feather'];

function hash(...n: number[]): number {
  let h = 0x811c9dc5;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export interface VaultDay {
  zone: ZoneId;
  day: number;
  /** The landmark the portal stands beside, and the portal spot. */
  landmark: string;
  x: number;
  z: number;
  curse: string;
  /** Waves: [grunts, throwers, brutes]. */
  waves: [number, number, number][];
  /** The relic in today's chest. */
  relic: string;
}

/** Today's vault in a land. */
export function vaultFor(zone: ZoneId, day: number): VaultDay {
  const pois = ZONES[zone].pois.filter(([, x, z]) => Math.hypot(x, z) < 430);
  const [landmark, px, pz] = pois[Math.floor(hash(zone, day, 1) * pois.length)] ?? ['the centre', 0, 0];
  const a = hash(zone, day, 2) * Math.PI * 2;
  const curse = VAULT_CURSES[Math.floor(hash(zone, day, 3) * VAULT_CURSES.length)];
  const tier = Math.min(4, Math.floor(zone / 3));
  const waves: [number, number, number][] = [
    [4 + tier, 1, 0],
    [4 + tier, 2, 1],
    [5 + tier, 2, 1 + Math.floor(tier / 2)],
  ];
  return { zone, day, landmark, x: px + Math.sin(a) * 9, z: pz + Math.cos(a) * 9, curse, waves, relic: RELICS[Math.floor(hash(zone, day, 4) * RELICS.length)] };
}

/** A wave under the day's curse: the Horde brings 40% more, Brute Force two more brutes. */
export function cursedWave([g, t, b]: [number, number, number], curse: string): [number, number, number] {
  if (curse === 'horde') return [Math.round(g * 1.4), Math.round(t * 1.4), b];
  if (curse === 'brutes') return [g, t, b + 2];
  return [g, t, b];
}

/** What a clear pays: the chest the first time today, a little after that. */
export function vaultReward(firstToday: boolean, relic: string): { shards: number; items: [string, number][] } {
  return firstToday
    ? { shards: VAULT.firstReward, items: [[relic, 1], ['mat-ember', 1], ['mat-mask', 2]] }
    : { shards: VAULT.repeatReward, items: [['mat-resin', 3]] };
}

/** Saved clears: the day, and the lands cleared that day. */
export interface VaultSave {
  day: number;
  cleared: number[];
}

export function parseVaultSave(raw: unknown, today: number): VaultSave {
  if (!raw || typeof raw !== 'object') return { day: today, cleared: [] };
  const o = raw as Record<string, unknown>;
  if (o.day !== today || !Array.isArray(o.cleared)) return { day: today, cleared: [] };
  return { day: today, cleared: [...new Set(o.cleared.filter((z): z is number => typeof z === 'number' && Number.isInteger(z) && ZONES[z as ZoneId] !== undefined))] };
}
