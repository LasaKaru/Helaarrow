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

/**
 * Raid rotation (G18). Each week one land's Ascendant is the featured raid:
 * it fights with two affixes drawn for the week, pays half again as much,
 * and drops an Ascendant's Sigil (two on the week's first clear). Six
 * sigils and two embers forge the Ascendant's Longbow. Every player sees
 * the same rotation, and the gong shows what is coming.
 */
export type AffixId = 'enraged' | 'thralls' | 'warded' | 'swift' | 'regrowth' | 'masked';

export interface AffixDef {
  id: AffixId;
  name: string;
  icon: string;
  text: string;
}

export const AFFIXES: AffixDef[] = [
  { id: 'enraged', name: 'Enraged', icon: '💢', text: 'Below 30% health it moves 35% faster' },
  { id: 'thralls', name: 'Thralls', icon: '👥', text: 'An extra wave of adds at 90%, and every wave is bigger' },
  { id: 'warded', name: 'Warded', icon: '🛡', text: 'While its adds live, it shrugs off every blow' },
  { id: 'swift', name: 'Swift Thralls', icon: '💨', text: 'Its adds move 25% faster' },
  { id: 'regrowth', name: 'Regrowth', icon: '🌱', text: 'It regains 0.4% of its health every second' },
  { id: 'masked', name: 'Masquerade', icon: '🎭', text: 'Every add wears a Sanni mask' },
];

/** The order the lands' Ascendants take their turn (the Margin's sits it out). */
const ROTATION: ZoneId[] = [0, 4, 6, 1, 5, 8, 2, 9, 7, 3, 11];

export const FEATURED = { rewardMul: 1.5, sigil: 'raid-sigil' } as const;

function weekHash(week: number, salt: number): number {
  let h = Math.imul(week ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export interface FeaturedRaid {
  week: number;
  zone: ZoneId;
  affixes: AffixId[];
}

/** This week's featured raid. */
export function featuredRaid(week: number): FeaturedRaid {
  const zone = ROTATION[((week % ROTATION.length) + ROTATION.length) % ROTATION.length];
  const a = Math.floor(weekHash(week, 1) * AFFIXES.length);
  let b = Math.floor(weekHash(week, 2) * (AFFIXES.length - 1));
  if (b >= a) b++;
  return { week, zone, affixes: [AFFIXES[a].id, AFFIXES[b].id] };
}

/** The next `n` weeks' featured raids, starting with this one. */
export function raidSchedule(week: number, n: number): FeaturedRaid[] {
  return Array.from({ length: n }, (_, i) => featuredRaid(week + i));
}

/** Health thresholds that call adds, with the Thralls affix's extra wave. */
export function addThresholds(affixes: readonly AffixId[]): number[] {
  return affixes.includes('thralls') ? [0.9, ...RAID.adds] : [...RAID.adds];
}

/** Sigils for a featured clear. */
export function sigilsFor(firstThisWeek: boolean): number {
  return firstThisWeek ? 2 : 1;
}
