/**
 * Natural disasters (G21). Now and then the land itself turns on everyone:
 * a wildfire races through dry grass, the ground quakes and sends boulders
 * down the slopes, a sandstorm swallows the desert and raiders ride in on
 * it, or an avalanche thunders off the Himalayan peaks. Each has a goal, a
 * timer and a reward. Pure rules shared by the game and tests.
 */
import { ZoneId } from './terrain';

export type DisasterKind = 'wildfire' | 'quake' | 'sandstorm' | 'avalanche';

export interface DisasterDef {
  kind: DisasterKind;
  title: string;
  hook: string;
  objective: string;
  time: number;
  reward: number;
}

export const DISASTERS: Record<DisasterKind, DisasterDef> = {
  wildfire: { kind: 'wildfire', title: 'Wildfire', hook: 'Fire is racing through the dry grass — Dream ink blooms smother it, Crimson only spreads it', objective: 'Put out the fires', time: 120, reward: 260 },
  quake: { kind: 'quake', title: 'Earthquake', hook: 'The ground heaves — boulders are tumbling down the slopes', objective: 'Ride out the quake', time: 40, reward: 140 },
  sandstorm: { kind: 'sandstorm', title: 'Sandstorm', hook: 'A wall of dust swallows the land, and raiders ride in on the wind', objective: 'Banish the raiders in the storm', time: 120, reward: 240 },
  avalanche: { kind: 'avalanche', title: 'Avalanche', hook: 'A roar from the peaks — a wall of snow is coming down', objective: 'Get out of the avalanche’s path', time: 30, reward: 180 },
};

/** Which disasters each land can suffer. */
export const LAND_DISASTERS: Partial<Record<ZoneId, DisasterKind[]>> = {
  [ZoneId.Meadows]: ['wildfire', 'quake'],
  [ZoneId.Lanka]: ['quake'],
  [ZoneId.Wonders]: ['wildfire', 'sandstorm', 'quake'],
  [ZoneId.Highlands]: ['quake'],
  [ZoneId.Yamato]: ['quake', 'wildfire'],
  [ZoneId.Joseon]: ['quake', 'wildfire'],
  [ZoneId.Anuradhapura]: ['wildfire', 'quake'],
  [ZoneId.SilkRoad]: ['sandstorm', 'quake'],
  [ZoneId.Angkor]: ['quake'],
  [ZoneId.Himalaya]: ['avalanche', 'quake'],
  [ZoneId.Bagan]: ['wildfire', 'sandstorm', 'quake'],
  [ZoneId.Lankapura]: ['wildfire', 'quake'],
  [ZoneId.Kandy]: ['quake', 'wildfire'],
  [ZoneId.Yala]: ['wildfire', 'sandstorm'],
  [ZoneId.China]: ['quake', 'wildfire'],
  [ZoneId.Rus]: ['wildfire'],
  [ZoneId.Amazon]: ['wildfire'],
  [ZoneId.Rhine]: ['wildfire'],
  [ZoneId.Anatolia]: ['quake'],
  [ZoneId.Poland]: ['wildfire'],
  [ZoneId.France]: ['wildfire'],
  [ZoneId.Mexico]: ['quake'],
  [ZoneId.Ayutthaya]: ['wildfire'],
  [ZoneId.Nile]: ['sandstorm'],
};

export const DISASTER = {
  /** Minutes of open-world play between disasters (random in range), and before the first. */
  every: [14, 24] as [number, number],
  first: 9,
  /** Fires: how many at most, how far a new one leaps, seconds between spreads, Dream reach, and fire damage per second. */
  maxFires: 18,
  leap: [3.5, 6] as [number, number],
  spread: 4.5,
  douse: 4.5,
  burn: 14,
  /** Quake: seconds between boulders, their damage, and how hard they hit Yakshas. */
  boulderEvery: 2.2,
  boulderHurt: 30,
  boulderCrush: 120,
  /** Sandstorm: arrow wind (m/s²) and raider waves. */
  wind: 7,
  raiders: [[4, 1], [5, 2]] as [number, number][],
  /** Avalanche: warning seconds, speed (m/s), width, damage. */
  warn: 6,
  snowSpeed: 14,
  snowWidth: 46,
  snowHurt: 55,
} as const;

/** Pick a disaster for a land from a roll in [0, 1), or null if it has none. */
export function pickDisaster(zone: ZoneId, roll: number): DisasterKind | null {
  const list = LAND_DISASTERS[zone];
  if (!list || !list.length) return null;
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))];
}

/**
 * One spread of a wildfire: each fire may light a neighbour a few metres
 * away (never on a spot `blocked` says is wet or walled), until the cap.
 */
export function spreadFire(fires: [number, number][], rand: () => number, blocked: (x: number, z: number) => boolean): [number, number][] {
  const out = fires.slice();
  for (const [x, z] of fires) {
    if (out.length >= DISASTER.maxFires) break;
    if (rand() < 0.45) continue;
    const a = rand() * Math.PI * 2;
    const d = DISASTER.leap[0] + rand() * (DISASTER.leap[1] - DISASTER.leap[0]);
    const nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
    if (blocked(nx, nz) || out.some(([ox, oz]) => Math.hypot(ox - nx, oz - nz) < 2.5)) continue;
    out.push([nx, nz]);
  }
  return out;
}

/** Fires a Dream bloom at (x, z) puts out. */
export function douse(fires: [number, number][], x: number, z: number): [number, number][] {
  return fires.filter(([fx, fz]) => Math.hypot(fx - x, fz - z) > DISASTER.douse);
}

/** Unit direction straight down the slope at (x, z) (where boulders and snow roll), or null on the flat. */
export function downhill(x: number, z: number, height: (x: number, z: number) => number): [number, number] | null {
  const e = 1.5;
  const gx = (height(x + e, z) - height(x - e, z)) / (2 * e);
  const gz = (height(x, z + e) - height(x, z - e)) / (2 * e);
  const l = Math.hypot(gx, gz);
  return l < 0.02 ? null : [-gx / l, -gz / l];
}

/** Is a point inside the avalanche's sweeping front (centre, travel direction, width, depth)? */
export function inAvalanche(px: number, pz: number, cx: number, cz: number, dir: [number, number], width = DISASTER.snowWidth, depth = 6): boolean {
  const rx = px - cx, rz = pz - cz;
  const along = rx * dir[0] + rz * dir[1];
  const across = Math.abs(rx * -dir[1] + rz * dir[0]);
  return along > -depth && along < depth && across < width / 2;
}
