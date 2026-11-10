/**
 * Hunting and tracking (G12). Every in-game day a few fresh trails start
 * outside the villages: hoof and paw prints, a scrape or a dropping now and
 * then, winding to where the quarry beds down. Follow them quietly, keep
 * the wind in your face, and take it with a clean shot; its meat, hide and
 * antlers go to the cooking fire and the crafting bench. Pure rules shared
 * by the game and tests.
 */
import { CITIES, VILLAGES, PLAY_RADIUS, ZoneId } from './terrain';

export type QuarryKind = 'stag' | 'boar' | 'hare' | 'ibex';

export interface QuarryDef {
  kind: QuarryKind;
  name: string;
  icon: string;
  hp: number;
  /** Metres at which it hears you walking; crouching divides this by CROUCH_QUIET. */
  hearing: number;
  /** Metres at which it scents you when you stand upwind. */
  scent: number;
  /** Flight speed (m/s). */
  speed: number;
  /** Turns and charges when wounded instead of running. */
  charges?: boolean;
  /** Prints: hoof (cloven pairs) or paw. */
  print: 'hoof' | 'paw';
  /** Spoils on a kill; a clean (head or one-shot) kill adds `clean`. */
  spoils: Record<string, number>;
  clean: Record<string, number>;
}

export const QUARRY: Record<QuarryKind, QuarryDef> = {
  stag: { kind: 'stag', name: 'Stag', icon: '🦌', hp: 90, hearing: 22, scent: 46, speed: 9, print: 'hoof', spoils: { 'game-meat': 2, 'game-hide': 1 }, clean: { 'game-antler': 1 } },
  boar: { kind: 'boar', name: 'Wild Boar', icon: '🐗', hp: 140, hearing: 16, scent: 38, speed: 7, charges: true, print: 'hoof', spoils: { 'game-meat': 3, 'game-hide': 1 }, clean: { 'game-tusk': 1 } },
  hare: { kind: 'hare', name: 'Hare', icon: '🐇', hp: 25, hearing: 14, scent: 24, speed: 11, print: 'paw', spoils: { 'game-meat': 1 }, clean: { 'game-hide': 1 } },
  ibex: { kind: 'ibex', name: 'Ibex', icon: '🐐', hp: 110, hearing: 26, scent: 50, speed: 8, print: 'hoof', spoils: { 'game-meat': 2, 'game-hide': 1 }, clean: { 'game-antler': 2 } },
};

/** What lives where, with weights. Nothing is hunted on the margin's sky islands. */
export const GROUNDS: Partial<Record<ZoneId, [QuarryKind, number][]>> = {
  [ZoneId.Meadows]: [['stag', 3], ['hare', 4], ['boar', 2]],
  [ZoneId.Lanka]: [['boar', 4], ['stag', 2], ['hare', 2]],
  [ZoneId.Wonders]: [['hare', 4], ['ibex', 2], ['boar', 1]],
  [ZoneId.Highlands]: [['stag', 4], ['hare', 3], ['boar', 1]],
  [ZoneId.Yamato]: [['stag', 3], ['boar', 3], ['hare', 2]],
  [ZoneId.Joseon]: [['boar', 3], ['stag', 3], ['hare', 2]],
  [ZoneId.Anuradhapura]: [['boar', 4], ['stag', 3], ['hare', 1]],
  [ZoneId.SilkRoad]: [['ibex', 3], ['hare', 4]],
  [ZoneId.Angkor]: [['boar', 5], ['stag', 2]],
  [ZoneId.Himalaya]: [['ibex', 5], ['hare', 2]],
  [ZoneId.Bagan]: [['boar', 3], ['hare', 3], ['stag', 2]],
  [ZoneId.Lankapura]: [['boar', 3], ['stag', 3], ['hare', 2]],
  [ZoneId.Kandy]: [['stag', 3], ['boar', 2], ['hare', 3]],
  [ZoneId.Yala]: [['boar', 3], ['stag', 3], ['hare', 2]],
  [ZoneId.China]: [['boar', 3], ['stag', 3], ['hare', 3]],
  [ZoneId.Rus]: [['boar', 4], ['stag', 3], ['hare', 3]],
  [ZoneId.Amazon]: [['boar', 4], ['stag', 2], ['hare', 3]],
  [ZoneId.Rhine]: [['boar', 4], ['stag', 3], ['hare', 3]],
  [ZoneId.Anatolia]: [['boar', 3], ['stag', 2], ['hare', 4]],
  [ZoneId.Poland]: [['boar', 4], ['stag', 3], ['hare', 3]],
  [ZoneId.France]: [['boar', 4], ['stag', 3], ['hare', 4]],
  [ZoneId.Mexico]: [['stag', 3], ['hare', 4], ['boar', 2]],
  [ZoneId.Ayutthaya]: [['boar', 4], ['stag', 2], ['hare', 2]],
  [ZoneId.Nile]: [['ibex', 3], ['hare', 4], ['boar', 1]],
};

export const HUNT = {
  /** Trails each day. */
  trails: 3,
  /** Metres between prints, and how far a print sits off the line. */
  stride: 1.7,
  splay: 0.28,
  /** Trail length range in prints. */
  minPrints: 40,
  maxPrints: 70,
  /** A scrape, dropping or rub every this many prints. */
  signEvery: 14,
  /** Prints shown ahead of the furthest one you have reached. */
  reveal: 8,
  /** You have "reached" a print within this many metres. */
  reach: 3.2,
  /** Distance from a village where trails begin; lands without villages start them this far out from the city instead. */
  startRing: [45, 85] as [number, number],
  cityRing: [130, 230] as [number, number],
  /** Keep out of the city. */
  cityClear: 90,
  /** Seconds a spooked quarry runs before bedding again. */
  fleeTime: 5,
  /** Prints a fled quarry leaves to its new bed. */
  fleePrints: 14,
} as const;

/** Crouching makes your footfalls this many times quieter. */
export const CROUCH_QUIET = 2.6;

/** Mulberry-style hash in [0, 1) of a few integers: the same trails for everyone on the same day. */
export function hashN(...n: number[]): number {
  let h = 0x811c9dc5;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
  }
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Pick a quarry for this zone from a roll in [0, 1). */
export function pickQuarry(zone: ZoneId, roll: number): QuarryKind {
  const table = GROUNDS[zone] ?? GROUNDS[ZoneId.Meadows]!;
  const total = table.reduce((a, [, w]) => a + w, 0);
  let r = roll * total;
  for (const [k, w] of table) {
    if (r < w) return k;
    r -= w;
  }
  return table[0][0];
}

export interface Print {
  x: number;
  z: number;
  /** Heading of travel (radians, atan2(dx, dz)). */
  yaw: number;
  /** -1 left foot, +1 right. */
  side: number;
  /** A scrape, dropping or rubbed bark beside the print. */
  sign: boolean;
}

/**
 * A meandering trail of `n` prints from (x, z) on initial heading `yaw`.
 * The walker turns gently (seeded noise), steers back towards the play
 * area, and side-steps anything `blocked` (water, walls, the city).
 */
export function walkTrail(x: number, z: number, yaw: number, n: number, seed: number, blocked: (x: number, z: number) => boolean): Print[] {
  const out: Print[] = [];
  let px = x, pz = z, h = yaw, turn = 0;
  for (let i = 0; i < n; i++) {
    // Wander: a slowly drifting turn rate.
    turn = turn * 0.85 + (hashN(seed, i, 7) - 0.5) * 0.22;
    h += turn;
    // Head home if the edge is near.
    const r = Math.hypot(px, pz);
    if (r > PLAY_RADIUS - 40) {
      const home = Math.atan2(-px, -pz);
      h += Math.atan2(Math.sin(home - h), Math.cos(home - h)) * 0.3;
    }
    // Side-step obstacles: try the heading, then fan out either way.
    let nx = px, nz = pz, ok = false;
    for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, Math.PI]) {
      const hh = h + d;
      nx = px + Math.sin(hh) * HUNT.stride;
      nz = pz + Math.cos(hh) * HUNT.stride;
      const sd = i % 2 ? 1 : -1;
      if (!blocked(nx, nz) && !blocked(nx + Math.cos(hh) * HUNT.splay * sd, nz - Math.sin(hh) * HUNT.splay * sd)) {
        h = hh;
        ok = true;
        break;
      }
    }
    if (!ok) break;
    px = nx;
    pz = nz;
    const side = i % 2 ? 1 : -1;
    out.push({
      x: px + Math.cos(h) * HUNT.splay * side,
      z: pz - Math.sin(h) * HUNT.splay * side,
      yaw: h, side, sign: i > 0 && i % HUNT.signEvery === 0,
    });
  }
  return out;
}

export interface TrailPlan {
  id: string;
  kind: QuarryKind;
  prints: Print[];
}

/** Today's trails in a zone. */
export function dayTrails(zone: ZoneId, day: number, blocked: (x: number, z: number) => boolean): TrailPlan[] {
  if (!GROUNDS[zone]) return [];
  const city = CITIES[zone];
  const anchors = VILLAGES[zone].length ? VILLAGES[zone] : [city];
  const ring = VILLAGES[zone].length ? HUNT.startRing : HUNT.cityRing;
  const out: TrailPlan[] = [];
  const block = (x: number, z: number): boolean => blocked(x, z) || Math.hypot(x - city.x, z - city.z) < HUNT.cityClear;
  for (let t = 0; t < HUNT.trails; t++) {
    const seed = Math.floor(hashN(zone, day, t) * 1e9);
    const v = anchors[Math.floor(hashN(seed, 1) * anchors.length)];
    // Find a clear start on a ring outside the village.
    let start: [number, number] | null = null;
    for (let k = 0; k < 12 && !start; k++) {
      const a = hashN(seed, 2, k) * Math.PI * 2;
      const d = ring[0] + hashN(seed, 3, k) * (ring[1] - ring[0]);
      const x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d;
      if (!block(x, z) && Math.hypot(x, z) < PLAY_RADIUS - 30) start = [x, z];
    }
    if (!start) continue;
    // Walk away from the village.
    const yaw = Math.atan2(start[0] - v.x, start[1] - v.z);
    const n = HUNT.minPrints + Math.floor(hashN(seed, 4) * (HUNT.maxPrints - HUNT.minPrints));
    const prints = walkTrail(start[0], start[1], yaw, n, seed, block);
    if (prints.length < 12) continue;
    out.push({ id: `${zone}:${day}:${t}`, kind: pickQuarry(zone, hashN(seed, 5)), prints });
  }
  return out;
}

/** Unit vector the wind blows towards at time t: a slow veer, or the weather's wind when there is one. */
export function windDir(t: number, zone: ZoneId, weather?: { x: number; z: number }): [number, number] {
  if (weather && Math.hypot(weather.x, weather.z) > 0.3) {
    const l = Math.hypot(weather.x, weather.z);
    return [weather.x / l, weather.z / l];
  }
  const a = hashN(zone, 99) * Math.PI * 2 + Math.sin(t / 240) * 1.2 + t / 900;
  return [Math.sin(a), Math.cos(a)];
}

/** Compass name for where a wind blowing towards (dx, dz) comes from (north is -z). */
export function windFrom(dx: number, dz: number): string {
  const a = Math.atan2(-dx, dz); // bearing of the source, 0 = north
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[(Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8 + 8) % 8];
}

/**
 * Does the quarry notice you? `dist` metres away, crouching or not, with
 * `downwind` the dot of the wind direction and the direction from you to
 * it (1 = your scent blows straight at it). Returns what gave you away.
 */
export function notices(def: Pick<QuarryDef, 'hearing' | 'scent'>, dist: number, crouched: boolean, downwind: number, moving: boolean): 'heard' | 'scented' | null {
  if (downwind > 0.55 && dist < def.scent * downwind) return 'scented';
  const ear = moving ? def.hearing / (crouched ? CROUCH_QUIET : 1) : def.hearing * 0.25;
  return dist < ear ? 'heard' : null;
}

/** Spoils for a kill. */
export function spoils(def: QuarryDef, clean: boolean): Record<string, number> {
  const out: Record<string, number> = { ...def.spoils };
  if (clean) for (const [k, n] of Object.entries(def.clean)) out[k] = (out[k] ?? 0) + n;
  return out;
}

/** Arrow damage to quarry: hunting arrows are deadly; a headshot always drops it. */
export function quarryDamage(def: QuarryDef, dmg: number, head: boolean): number {
  return head ? def.hp : dmg;
}

/** Which print of a trail you have reached (furthest within HUNT.reach), or -1. */
export function reachedPrint(prints: Print[], x: number, z: number, from: number): number {
  let best = from;
  const end = Math.min(prints.length, from + HUNT.reveal + 4);
  for (let i = Math.max(0, from); i < end; i++) {
    if (Math.hypot(prints[i].x - x, prints[i].z - z) < HUNT.reach) best = i;
  }
  return best;
}
