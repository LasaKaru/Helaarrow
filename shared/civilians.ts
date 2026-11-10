import type { PlayerLook, HairStyle, Outfit, Headgear } from './protocol';
import type { CityStyle } from './terrain';
import type { VoiceKind } from './barks';

/**
 * Townsfolk of the secret cities (README §12.6): period clothes per city,
 * street-graph helpers and the numbers behind rescue raids. Pure data and
 * maths so it can be unit tested.
 */

export const CIVILIANS_PER_CITY = 20;
/** Share of townsfolk with freckles and (grown-ups only) an old scar (X7). */
export const CROWD_FACES = { freckles: 0.14, scar: 0.05 } as const;
/** Townsfolk run when a Yaksha comes this close… */
export const FLEE_RADIUS = 16;
/** …and curl up on the ground when it is right on top of them. */
export const COWER_RADIUS = 5;
export const WALK_SPEED: [number, number] = [1.2, 1.7];
export const RUN_SPEED = 4.6;
/** Only townsfolk this close to the camera are animated and drawn. */
export const CROWD_DRAW = 95;

/** Rescue raids: cages to break, guards per cage, time limit (s), hold-to-free (s). */
export const RAID = { cages: 3, guards: 2, time: 240, hold: 1.5, cooldown: 420, firstDelay: 50, reach: 2.6 } as const;
/**
 * Daily routines (README §12.6). Game days last DAY_SECONDS of play (matching
 * the day/night cycle). After dark most townsfolk go home; market days
 * (every other day) staff every stall; in rain umbrellas come out.
 */
export const ROUTINE = { daySeconds: 300, nightHome: 0.45, nightOut: 0.22, rainUmbrella: 0.35, rainHurry: 1.35, lampLit: 0.3, lampOut: 0.15 } as const;

/** Share of townsfolk still out on the streets at this much night (0 day … 0.85 full night). */
export function outFraction(night: number): number {
  const k = Math.min(1, Math.max(0, (night - ROUTINE.nightHome) / 0.3));
  return 1 - k * (1 - ROUTINE.nightOut);
}

/** In-game day number for a play time in seconds. */
export function dayIndex(seconds: number): number {
  return Math.floor(seconds / ROUTINE.daySeconds);
}

/** Every other day is market day. */
export function isMarketDay(day: number): boolean {
  return day % 2 === 0;
}

/** Every third market day is a grand market: half as many people again come to town (G2). */
export function isGrandMarket(day: number): boolean {
  return day % 6 === 0;
}

/** Stall queues on market days (G2). */
export const MARKET = {
  /** Shoppers in line at a stall, and on a grand market day. */
  queue: 3, grandQueue: 5,
  /** Gap between people in a line (m) and how far the first stands from the keeper's spot (across the counter). */
  spacing: 0.8, front: 3.3,
  /** Seconds the shopper at the counter haggles before going off with the goods. */
  haggle: [5, 11] as const,
  /** Extra people in town on a grand market day (share of the normal crowd). */
  grandExtra: 0.5,
} as const;

/** Where the `slot`-th shopper in line stands at a stall: the keeper stands behind the counter and faces along `yaw`, toward the square. */
export function queueSpot(stall: { x: number; z: number; yaw: number }, slot: number): { x: number; z: number; yaw: number } {
  const out = stall.yaw;
  const d = MARKET.front + slot * MARKET.spacing;
  const x = stall.x + Math.sin(out) * d, z = stall.z + Math.cos(out) * d;
  return { x, z, yaw: Math.atan2(stall.x - x, stall.z - z) };
}

export const RAID_XP = { perCaptive: 60, finish: 250 } as const;
export const RAID_SHARDS = { perCaptive: 20, finish: 120 } as const;

/** Small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length) % list.length];

const SKINS = ['#f1c9a5', '#e0ac86', '#c98e62', '#b9784f', '#8d5a3b', '#6b4029'];
const HAIRS = ['#1b1b1b', '#3a2a1a', '#6b4a2a', '#a8743a', '#d9c49a', '#8a8a8a', '#e8e8e8'];

/** Period wardrobes: tops, skirts/coats, legs, scarves and headgear. */
const WARDROBE: Record<CityStyle, { tops: string[]; lowers: string[]; legs: string[]; capes: string[]; headgear: Headgear[] }> = {
  // Ravensmoor: Tudor wool and linen, browns, russets, forest greens.
  tudor: { tops: ['#e8dcc0', '#d8c8a0', '#7a4a2a', '#5a6a3a', '#8a2a1a'], lowers: ['#4a3a2a', '#6a3a1a', '#3a4a2a', '#5a2a2a'], legs: ['#3a2a1a', '#4a3a2a', '#2a2a2a'], capes: ['#6a3a1a', '#3a4a2a', '#7a1a1a'], headgear: ['none', 'none', 'hood', 'hat'] },
  // Galle Fort: colonial whites and bright cottons.
  colonial: { tops: ['#f4f0e6', '#ffffff', '#f2c22e', '#e0702a', '#2a8a7a', '#d0305a'], lowers: ['#f4f0e6', '#2a4a8a', '#8a2a4a', '#e8d8b0'], legs: ['#e8e0d0', '#3a3a4a', '#6a4a2a'], capes: ['#f2c22e', '#d0305a', '#2a8a7a'], headgear: ['none', 'none', 'hat', 'circlet'] },
  // Kingsbridge: Victorian dark coats, waistcoats and top hats.
  victorian: { tops: ['#2a2a3a', '#3a2a2a', '#4a4a5a', '#e8e4dc', '#5a1a2a'], lowers: ['#1a1a24', '#2a2a2a', '#3a2a3a', '#4a3a4a'], legs: ['#1a1a1a', '#2a2a32', '#3a3a3a'], capes: ['#5a1a2a', '#1a2a4a', '#3a3a3a'], headgear: ['hat', 'hat', 'none', 'hood'] },
  // Dunmarrow: tartan plaids, knitted wool and bonnets.
  baronial: { tops: ['#e8e0d0', '#5a6a5a', '#8a1a1a', '#2a3a5a', '#6a5a3a'], lowers: ['#8a1a1a', '#1e4a2a', '#2a3a5a', '#4a3a2a', '#5a2a4a'], legs: ['#3a3a3a', '#5a4a3a', '#2a2a2a'], capes: ['#8a1a1a', '#1e4a2a', '#2a3a5a'], headgear: ['hat', 'none', 'none', 'hood'] },
  // Kyōhana: kimono and hakama in indigo, persimmon, plum and undyed hemp; straw hats and obi sashes.
  edo: { tops: ['#1e2a5a', '#e8dcc4', '#a8452a', '#6a2a4a', '#3a5a3a', '#f2e6d0'], lowers: ['#1e2a5a', '#3a2a2a', '#5a4a3a', '#2a3a4a', '#6a2a4a'], legs: ['#e8e0d0', '#2a2a2a', '#3a2a1a'], capes: ['#c8321e', '#d8a83a', '#1e2a5a'], headgear: ['none', 'none', 'hat', 'hood'] },
  // Hanyang: hanbok in white, jade, rose and saffron; black gat hats for the scholars.
  hanok: { tops: ['#f4f0e6', '#7ab8a0', '#e88aa0', '#f2c84a', '#4a6aa8', '#ffffff'], lowers: ['#c8321e', '#2a5aa8', '#f4f0e6', '#e8a0b8', '#3a7a5a'], legs: ['#f4f0e6', '#e8e0d0', '#3a3a3a'], capes: ['#c8321e', '#2a5aa8', '#f2c84a'], headgear: ['none', 'hat', 'none', 'none'] },
  // Vijithapura: white sarongs and osariya drapes, saffron, temple-flower pink and indigo; turbans for the courtiers.
  // Marginalia: half-drawn townsfolk in pencil greys and a single ink colour each.
  // Arimaddana: longyi and htamein in checks and stripes, white eingyi jackets, gaung baung headcloths, thanaka on the cheeks.
  // Alakamandawa: white cloth and gold borders, peacock blue and saffron, red lacquer sashes, jasmine in the hair.
  hela: { tops: ['#f4f0e6', '#e8b42a', '#a8222a', '#1e5aa8', '#2a7a4a', '#ffffff'], lowers: ['#f4f0e6', '#a8222a', '#2a4a8a', '#e8902a', '#5a2a1a'], legs: ['#a96f45', '#8d5a3b', '#c98e62'], capes: ['#e8b42a', '#a8222a', '#1e5aa8'], headgear: ['none', 'hat', 'none', 'circlet'] },
  // Senkadagala: white sarongs and osariya saris, Kandyan jackets, gold borders, the dancers' red and silver.
  // Mahagama: the south — batik sarongs, fishermen's checks, white for the temple, saffron and indigo.
  // Chang'an: Tang silk robes in vermilion, jade, saffron and plum; white hemp; black futou caps and red sashes.
  tang: { tops: ['#c8321e', '#2a7a5a', '#e8b42a', '#6a2a5a', '#f4f0e6', '#2a4a8a'], lowers: ['#3a3a4a', '#8a2a1a', '#2a5a4a', '#e8c48a', '#4a2a3a'], legs: ['#e0b48a', '#c99a72', '#d8a880'], capes: ['#c8321e', '#e8b42a', '#2a7a5a'], headgear: ['none', 'hat', 'none', 'circlet'] },
  // Novgorod: embroidered linen shirts and sarafans in red, blue and green; wool kaftans; kokoshniks and fur hats.
  terem: { tops: ['#f4f0e6', '#b8281e', '#2a5a9a', '#3a6a3a', '#e8c48a', '#6a2a1a'], lowers: ['#2a2a3a', '#b8281e', '#2a4a7a', '#5a4a3a', '#3a5a3a'], legs: ['#f0d0b0', '#e8c4a0', '#e0b896'], capes: ['#b8281e', '#2a5a9a', '#5a4a3a'], headgear: ['none', 'hat', 'circlet', 'none'] },
  // Manaus: white linen suits and lace, bright cotton prints, straw hats, and festival red and blue.
  belle: { tops: ['#f4f0e6', '#e8302a', '#2a5aa8', '#f2c22e', '#2a7a4a', '#e8a0b4'], lowers: ['#f4f0e6', '#2a2a3a', '#c8b48a', '#4a3a2a', '#2a5aa8'], legs: ['#c99a72', '#9a6a44', '#e0b896'], capes: ['#e8302a', '#2a5aa8', '#f2c22e'], headgear: ['hat', 'none', 'hat', 'circlet'] },
  // Cologne: dirndls and loden, aprons, bollenhut hats with red pompoms, and the guild colours.
  rhenish: { tops: ['#f4f0e6', '#2a4a2a', '#7a2a2a', '#2a3a5a', '#d8283a', '#4a5a2a'], lowers: ['#1e1e22', '#3a2a1e', '#2a3a5a', '#4a3a2a', '#f4f0e6'], legs: ['#f0d0b4', '#e8c4a4', '#d8a888'], capes: ['#2a4a2a', '#7a2a2a', '#3a3a3a'], headgear: ['hat', 'none', 'hat', 'none'] },
  // Istanbul: embroidered waistcoats, şalvar, headscarves and fezzes, in pomegranate red, tile blue and saffron.
  ottoman: { tops: ['#d8283a', '#2a5aa8', '#f2c22e', '#2a7a4a', '#f4f0e6', '#6a2a5a'], lowers: ['#2a2a3a', '#4a2a1a', '#f4f0e6', '#2a3a5a', '#6a5a3a'], legs: ['#c99a72', '#d8a888', '#b8865a'], capes: ['#d8283a', '#2a5aa8', '#2a7a4a'], headgear: ['hat', 'circlet', 'none', 'hat'] },
  // Kraków: embroidered waistcoats and flowered skirts, red coral beads, white shirts, in poppy red, cornflower blue and green.
  polish: { tops: ['#f4f0e6', '#d8283a', '#2a4a8a', '#2a6a3a', '#1a1a1a', '#e8c88a'], lowers: ['#d8283a', '#2a4a8a', '#f4f0e6', '#2a2a2a', '#4a3a2a'], legs: ['#e8c0a0', '#f0d0b0', '#d8b090'], capes: ['#d8283a', '#2a4a8a', '#f4f0e6'], headgear: ['hat', 'none', 'circlet', 'none'] },
  // Paris: blue workman’s smocks, striped shirts, white aprons and berets, in navy, red, cream and grey.
  parisian: { tops: ['#2a3a6a', '#f4f0e6', '#c8281e', '#4a4a52', '#e8d8b0', '#2a5a4a'], lowers: ['#2a2a3a', '#4a3a2a', '#f4f0e6', '#3a3a42', '#6a5a4a'], legs: ['#f0d0b0', '#e8c0a0', '#d8a888'], capes: ['#2a3a6a', '#c8281e', '#2a2a2a'], headgear: ['hat', 'none', 'hat', 'none'] },
  // Tenochtitlan: white cotton tilmas and skirts with red, turquoise and ochre borders, feather and flower headbands.
  aztec: { tops: ['#f4f0e6', '#c8281e', '#2aa8a0', '#e8a02a', '#3a2a1e', '#f4f0e6'], lowers: ['#f4f0e6', '#c8281e', '#2a5a8a', '#3a2a1e', '#e8d8b0'], legs: ['#a8724a', '#b8825a', '#8a5a3a'], capes: ['#c8281e', '#2aa8a0', '#e8a02a'], headgear: ['circlet', 'none', 'circlet', 'none'] },
  // Ayutthaya: silk sabai and pha nung in gold, saffron, deep green and plum, white cotton, conical hats on the water.
  siamese: { tops: ['#e8c02a', '#f4f0e6', '#2a6a4a', '#8a2a5a', '#c8461e', '#f4f0e6'], lowers: ['#8a2a5a', '#2a5a3a', '#3a2a5a', '#c8461e', '#e8a02a'], legs: ['#c89a6a', '#b8885a', '#d8a880'], capes: ['#e8c02a', '#8a2a5a', '#2a6a4a'], headgear: ['hat', 'none', 'circlet', 'none'] },
  // Thebes: white linen kilts and sheath dresses, broad collars of blue and green faience, striped headcloths.
  egyptian: { tops: ['#f4f0e6', '#f4f0e6', '#2a8aa8', '#e8c02a', '#c8461e', '#f4f0e6'], lowers: ['#f4f0e6', '#e8dcc0', '#2a5aa8', '#3a2a1e', '#f4f0e6'], legs: ['#8a5a3a', '#a8724a', '#6a4028'], capes: ['#2a8aa8', '#e8c02a', '#c8461e'], headgear: ['hood', 'none', 'circlet', 'none'] },
  ruhuna: { tops: ['#f4f0e6', '#2a5a8a', '#e8a02a', '#c8321e', '#3a6a5a', '#ffffff'], lowers: ['#2a3a6a', '#8a3a1a', '#3a5a3a', '#f4f0e6', '#6a2a5a'], legs: ['#8d5a3b', '#a96f45', '#6a4430'], capes: ['#e8a02a', '#2a5a8a', '#f4f0e6'], headgear: ['none', 'hat', 'none', 'none'] },
  kandyan: { tops: ['#f4f0e6', '#ffffff', '#c8321e', '#e8a02a', '#2a5a8a', '#8a2a5a'], lowers: ['#f4f0e6', '#2a3a6a', '#8a1f2a', '#e8c48a', '#3a5a3a'], legs: ['#a96f45', '#8d5a3b', '#c98e62'], capes: ['#c8321e', '#e8a02a', '#f4f0e6'], headgear: ['none', 'hat', 'none', 'circlet'] },
  burmese: { tops: ['#f4f0e6', '#e8c02a', '#2a8a5a', '#c8321e', '#8a2a5a', '#2a4a8a'], lowers: ['#2a5a3a', '#8a2a2a', '#3a3a6a', '#c8461e', '#5a3a6a', '#2a6a6a'], legs: ['#a96f45', '#8d5a3b', '#c98e62'], capes: ['#e8c02a', '#c8321e', '#f4f0e6'], headgear: ['none', 'hat', 'none', 'circlet'] },
  sketch: { tops: ['#f4f2ec', '#c8c6c0', '#8a8884', '#1a1a1a', '#b5121b', '#1e3bd6'], lowers: ['#2a2a2a', '#5a5a58', '#8a8884', '#c8c6c0', '#1a1a1a'], legs: ['#2a2a2a', '#5a5a58', '#f4f2ec'], capes: ['#1a1a1a', '#b5121b', '#8a8884'], headgear: ['none', 'hat', 'hood', 'none'] },
  // Dzongkhar: chuba robes in maroon and saffron, striped aprons, turquoise and coral, fur hats against the cold.
  dzong: { tops: ['#7a1a1a', '#e8902a', '#2a4a8a', '#f4f0e6', '#3a2a1a', '#c8321e'], lowers: ['#7a1a1a', '#3a2a1a', '#2a3a5a', '#5a4a3a', '#8a2a2a'], legs: ['#3a2a1a', '#2a2a2a', '#5a3a2a'], capes: ['#e8902a', '#2a8a9a', '#c8321e'], headgear: ['hat', 'hat', 'hood', 'none'] },
  // Yasodharapura: silk sampot in saffron, jade and plum, checked krama scarves, bare shoulders and parasols.
  khmer: { tops: ['#f2c22e', '#2a8a5a', '#8a2a5a', '#f4f0e6', '#c8461e', '#2a4a8a'], lowers: ['#8a2a5a', '#2a6a4a', '#c8461e', '#3a2a5a', '#e8a02a'], legs: ['#8d5a3b', '#b9784f', '#c98e62'], capes: ['#c8461e', '#2a4a8a', '#f4f0e6'], headgear: ['none', 'none', 'circlet', 'hat'] },
  // Marakanda: striped silk chapan coats, white and indigo turbans, embroidered skullcaps and bright ikat.
  oasis: { tops: ['#2a3a7a', '#a8323a', '#e8a02a', '#f4f0e6', '#2a8a9a', '#6a2a6a'], lowers: ['#2a3a7a', '#5a3a2a', '#a8323a', '#2a6a4a', '#e8d8b0'], legs: ['#3a2a1a', '#e8e0d0', '#2a2a2a'], capes: ['#2a8a9a', '#e8a02a', '#a8323a'], headgear: ['hat', 'hood', 'none', 'hat'] },
  sinhala: { tops: ['#f8f4ea', '#ffffff', '#e8a02a', '#c8463a', '#2a4a8a', '#e88aa0'], lowers: ['#f8f4ea', '#2a4a8a', '#8a2a3a', '#e8a02a', '#3a6a3a'], legs: ['#c98e62', '#f4f0e6', '#8d5a3b'], capes: ['#e8a02a', '#c8463a', '#f8f4ea'], headgear: ['none', 'none', 'circlet', 'hat'] },
};

export interface CivilianLook {
  look: PlayerLook;
  voice: VoiceKind;
}

/** A townsperson's clothes and voice, seeded by city and index. */
export function civilianLook(style: CityStyle, seed: number): CivilianLook {
  const r = rng(seed * 7919 + style.length * 131);
  const w = WARDROBE[style];
  const female = r() < 0.5;
  const elder = r() < 0.2;
  const child = !elder && r() < 0.14;
  const hairStyle: HairStyle = female ? pick(r, ['long', 'bun', 'ponytail', 'bob'] as const) : pick(r, ['short', 'short', 'bob'] as const);
  const outfit: Outfit = female ? pick(r, ['skirt', 'skirt', 'robe'] as const) : pick(r, ['pants', 'pants', 'robe'] as const);
  const look: PlayerLook = {
    hair: elder ? pick(r, ['#8a8a8a', '#d0d0d0', '#e8e8e8']) : pick(r, HAIRS),
    skin: pick(r, SKINS),
    cape: pick(r, w.capes),
    top: pick(r, w.tops),
    skirt: pick(r, w.lowers),
    legs: pick(r, w.legs),
    bow: '#3a2a1a',
    inkReactive: false,
    height: child ? 0.9 : elder ? 0.93 + r() * 0.03 : 0.95 + r() * 0.13,
    build: child ? 0.86 : 0.9 + r() * 0.3,
    hairStyle,
    outfit,
    capeStyle: r() < 0.3 ? 'scarf' : 'none',
    headgear: pick(r, w.headgear),
  };
  const voice: VoiceKind = child ? 'child' : elder ? 'elder' : female ? 'woman' : 'man';
  // More faces in the crowd (X7): freckles on some, an old scar on a few, and a wider spread of builds.
  // Drawn after everything else so each townsperson keeps the clothes they always had.
  const f = r();
  if (f < CROWD_FACES.freckles) look.face = 'freckles';
  else if (!child && f < CROWD_FACES.freckles + CROWD_FACES.scar) look.face = 'scar';
  if (!child) look.build = Math.min(1.25, Math.max(0.82, look.build + (r() - 0.5) * 0.2));
  return { look, voice };
}

/** Neighbours of each node in an undirected edge list. */
export function adjacency(count: number, edges: readonly [number, number][]): number[][] {
  const adj: number[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of edges) {
    if (a === b || a < 0 || b < 0 || a >= count || b >= count) continue;
    if (!adj[a].includes(b)) adj[a].push(b);
    if (!adj[b].includes(a)) adj[b].push(a);
  }
  return adj;
}

/** The neighbour that takes a fleeing townsperson farthest from the threat. */
export function fleeNode(nodes: readonly [number, number][], adj: readonly number[][], from: number, tx: number, tz: number): number {
  let best = from, bestD = -1;
  for (const n of adj[from] ?? []) {
    const d = Math.hypot(nodes[n][0] - tx, nodes[n][1] - tz);
    if (d > bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** A wandering step: any neighbour except where we came from (unless it is a dead end). */
export function wanderNode(adj: readonly number[][], from: number, prev: number, rand: () => number): number {
  const opts = (adj[from] ?? []).filter((n) => n !== prev);
  const list = opts.length ? opts : adj[from] ?? [];
  return list.length ? list[Math.floor(rand() * list.length) % list.length] : from;
}

/** Nearest node index to a point. */
export function nearestNode(nodes: readonly [number, number][], x: number, z: number): number {
  let best = 0, bd = Infinity;
  nodes.forEach(([nx, nz], i) => {
    const d = (nx - x) ** 2 + (nz - z) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Spread raid cages around the ring street: `count` nodes as far apart as possible. */
export function cageNodes(nodes: readonly [number, number][], cx: number, cz: number, ringR: number, count: number, rand: () => number): number[] {
  const ring = nodes.map((n, i) => ({ i, a: Math.atan2(n[1] - cz, n[0] - cx), d: Math.hypot(n[0] - cx, n[1] - cz) })).filter((n) => Math.abs(n.d - ringR) < ringR * 0.3);
  if (ring.length === 0) return [];
  const start = rand() * Math.PI * 2;
  const out: number[] = [];
  for (let k = 0; k < count; k++) {
    const want = start + (k / count) * Math.PI * 2;
    let best = ring[0], bd = Infinity;
    for (const n of ring) {
      if (out.includes(n.i)) continue;
      const da = Math.abs(Math.atan2(Math.sin(n.a - want), Math.cos(n.a - want)));
      if (da < bd) {
        bd = da;
        best = n;
      }
    }
    if (!out.includes(best.i)) out.push(best.i);
  }
  return out;
}
