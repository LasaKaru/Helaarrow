/**
 * Co-op boss raids (F41). A bronze gong near every zone's starting point
 * calls that zone's Warden back as an Ascendant raid boss: far tougher,
 * scaled to the party, calling waves of Yakshas at 75%, 50% and 25% health,
 * and beaten within six minutes or not at all. Everyone in the party is
 * rewarded, with a bonus for the first clear of the week in each zone.
 */
import { ZONES } from './zones';
import type { ZoneId } from './terrain';

export const RAID = {
  /** Seconds to beat the boss. */
  time: 360,
  /** Health multiplier: base plus this much per player beyond the first. */
  hpBase: 2.2,
  hpPerPlayer: 1.2,
  /** Health fractions that call a wave of adds. */
  adds: [0.75, 0.5, 0.25] as const,
  /** Rewards for each player, and the bonus for the week's first clear in a zone. */
  reward: { shards: 600, item: 'mat-ember' },
  weeklyBonus: 900,
  /** Gong distance from the zone spawn point, and the arena distance from the gong. */
  gongOffset: [10, 6] as const,
  arena: 22,
} as const;

/** Raid boss health multiplier for a party of `players`. */
export function raidHp(players: number): number {
  return RAID.hpBase + RAID.hpPerPlayer * Math.max(0, Math.min(8, players) - 1);
}

/** Adds in a wave (grunts, throwers, masked brutes), growing with the party and the wave. */
export function raidWave(players: number, wave: number): [number, number, number] {
  const p = Math.max(1, Math.min(8, players));
  return [3 + p + wave, 1 + Math.floor(p / 2) + wave, wave >= 1 ? 1 + Math.floor(p / 3) : 0];
}

/** The raid boss's name: the zone's Warden, ascendant. */
export function raidName(zone: ZoneId): string {
  return `${ZONES[zone].bossName.split(',')[0]} Ascendant`;
}

/** Where the gong stands in a zone. */
export function gongAt(zone: ZoneId): [number, number] {
  const [x, z] = ZONES[zone].spawn;
  return [x + RAID.gongOffset[0], z + RAID.gongOffset[1]];
}
