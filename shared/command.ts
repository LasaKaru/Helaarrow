/**
 * Leading a siege (Phase 10, X10). In a land that counts you a Friend, a war
 * horn waits on the road outside every fort still held against you. Blow it
 * and the land's militia muster at the rally point beside you — more of them
 * the better your standing, and the town's own captain brings two more. Then
 * they follow your orders:
 *
 * - **Hold:** they keep a ring at the rally point and fight whatever comes out.
 * - **Charge:** spear-carriers storm the fort. If the gate still stands, the
 *   first three batter it until it gives way; the rest go for the garrison.
 * - **Volley:** every archer looses at once where you aim. The arrows land
 *   together, hurt everyone near the mark and shake the garrison's nerve.
 *
 * Pure rules shared by the game and tests.
 */
import { FORT } from './forts';
import { MILITIA, militiaCount } from './militia';

export type SiegeOrder = 'hold' | 'charge';

export const COMMAND = {
  /** The rally point and its war horn: this far out from the fort's centre, in front of the gate (m). */
  rally: FORT.radius + 21,
  /** Stand within this of the horn to blow it (m). */
  horn: 4,
  /** The town captain's own men, on top of the volunteers the land sends. */
  extra: 2,
  /** Charging spear-carriers fight anything within this of the fort's centre (m). */
  engage: FORT.radius + 14,
  /** A volley: every archer at once, then this long to nock again (s); damage within `radius` of the mark. */
  volley: { every: 10, radius: 5, dmg: 26, perLevel: 2, flight: 1.3, nerve: 0.15 },
  /** Battering the gate: a full crew breaks it in this long (s); fewer take longer. The ram's hide roof turns aside most blows (`shelter` of the harm gets through). */
  batter: { seconds: 16, crew: 3, reach: 2.4, shelter: 0.3 },
  /** The siege is called off if you wander this far from the fort (m). */
  leave: FORT.far,
} as const;

/** Where the rally point and horn stand, given the fort's centre and the way its gate faces. */
export function rallyPoint(x: number, z: number, gateYaw: number): { x: number; z: number; yaw: number } {
  return { x: x + Math.sin(gateYaw) * COMMAND.rally, z: z + Math.cos(gateYaw) * COMMAND.rally, yaw: gateYaw + Math.PI };
}

/** How many answer the horn for this many reputation points (none until the land counts you a Friend). */
export function siegeVolunteers(points: number): number {
  const n = militiaCount(points);
  return n > 0 ? n + COMMAND.extra : 0;
}

/** How many of a muster carry bows (every third, as the militia always does). */
export function siegeArchers(n: number): number {
  return Math.floor(n / MILITIA.archerEvery);
}

/** Damage one volley does to a fighter at the mark, for this many archers at a hero level. */
export function volleyDamage(archers: number, level: number): number {
  if (archers <= 0) return 0;
  const each = COMMAND.volley.dmg + Math.max(0, level - 1) * COMMAND.volley.perLevel;
  // The first archers count fully; past four, more arrows mostly land on the same few men.
  return Math.round(each * Math.min(archers, 4) + each * 0.4 * Math.max(0, archers - 4));
}

/** Share of the gate battered down each second by this many spear-carriers at it. */
export function batterRate(spears: number): number {
  return Math.min(spears, COMMAND.batter.crew) / COMMAND.batter.crew / COMMAND.batter.seconds;
}

/** The order a tap of the key switches to. */
export function nextOrder(o: SiegeOrder): SiegeOrder {
  return o === 'hold' ? 'charge' : 'hold';
}

/** Text the siege shows (translated with the content). */
export const SIEGE_TEXT = [
  'Blow the war horn — muster the militia', 'The land does not trust you enough to march for you yet',
  'The militia musters', 'Hold the line!', 'Charge!', 'Volley!', 'The archers are still nocking',
  'The militia batters the gate', 'The militia breaks the gate', 'The militia goes home',
  'Siege orders: hold / charge (tap) · volley where you aim (hold)',
] as const;

/**
 * The Gathering of Inks (X10 finale): when the horn at your keep has called
 * every land, the allies you recruited fight beside you on the blank page,
 * with townsfolk from every land's city to make up the host.
 */
export const GATHERING = { least: 10, most: 24 } as const;

/** Who stands with you in the final battle: every recruited ally, then townsfolk of each land in turn, between `least` and `most`. */
export function gatheringHost(allies: string[], lands: number): { allies: string[]; folk: number[] } {
  const named = allies.slice(0, GATHERING.most);
  const folk: number[] = [];
  const total = Math.max(GATHERING.least, Math.min(GATHERING.most, named.length + Math.max(4, lands)));
  for (let i = 0; named.length + folk.length < total; i++) folk.push(i % Math.max(1, lands));
  return { allies: named, folk };
}

export const GATHERING_TEXT = ['Allies from every land answer the horn'] as const;
