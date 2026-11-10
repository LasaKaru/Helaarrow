import type { CityStyle } from './terrain';

/**
 * Props that answer back (Phase 10, X8). Each land is dressed with its own
 * kit of things you can shoot or smash, set where fights happen: oil jars
 * by the camp fires and in fort yards (they burst into burning ground),
 * lanterns on the city squares (they fall in a burst of flame), beehives by
 * the village fields (the swarm stings and stuns whatever is under it),
 * bells (they ring and draw sentries to look), stacks of logs on the
 * slopes (cut the rope and they roll), and crates and pots that break open
 * for a little loot. Enterable buildings hide a pot or crate or two. Pure data and
 * numbers so they can be tested.
 */

export type PropKind = 'jar' | 'lantern' | 'hive' | 'bell' | 'logs' | 'crate' | 'pot';

export const PROP_KINDS: readonly PropKind[] = ['jar', 'lantern', 'hive', 'bell', 'logs', 'crate', 'pot'];

export const PROP = {
  /** An arrow or a blow this close sets a prop off. */
  hit: 0.9,
  /** Oil jar: burning ground, its radius, how long it burns, damage per tick (fire ink) and ticks a second. */
  jar: { radius: 2.4, burn: 6, dmg: 14, tick: 0.5 },
  /** Lantern: the burst where it lands. */
  lantern: { radius: 2.6, dmg: 60 },
  /** Beehive: the swarm's radius, how long it stays, sting per tick and the stun each sting gives. */
  hive: { radius: 4, time: 7, dmg: 8, tick: 0.5, stun: 0.45 },
  /** Bell: sentries this close come to look. */
  bell: { radius: 18 },
  /** Logs: how far they roll, how wide, how hard they hit. */
  logs: { roll: 12, width: 2.2, dmg: 140 },
  /** Crates and pots: shards inside, and the chance of a herb. */
  loot: { shards: [4, 14] as const, herb: 0.2 },
  /** Seconds before a spent prop is put back. */
  respawn: 300,
} as const;

/** Where props are set: around a place of a kind (the game passes the places). */
export type PlaceKind = 'square' | 'village' | 'camp' | 'fort' | 'slope';

export interface Place {
  kind: PlaceKind;
  x: number;
  z: number;
  /** Radius to set things round (a village's edge, the square's ring). */
  r: number;
}

export interface PropSpot {
  kind: PropKind;
  x: number;
  z: number;
  yaw: number;
}

/** What goes round each kind of place, at what share of its radius. */
const LAYOUT: Record<PlaceKind, [PropKind, number][]> = {
  square: [['lantern', 0.55], ['lantern', 0.55], ['bell', 0.35], ['crate', 0.8], ['pot', 0.8], ['jar', 0.8]],
  village: [['hive', 1.15], ['crate', 0.55], ['pot', 0.5], ['pot', 0.6], ['bell', 0.3]],
  camp: [['jar', 1], ['crate', 1]],
  fort: [['jar', 1], ['jar', 1], ['crate', 1]],
  slope: [['logs', 0]],
};

/** Lay out the props round the places (deterministic). */
export function propLayout(places: readonly Place[], seed: number): PropSpot[] {
  const out: PropSpot[] = [];
  places.forEach((pl, pi) => {
    const items = LAYOUT[pl.kind];
    items.forEach(([kind, share], i) => {
      const a = ((seed * 0.61 + pi * 1.7 + i * (Math.PI * 2 / items.length)) % (Math.PI * 2));
      const r = pl.r * share;
      out.push({ kind, x: pl.x + Math.sin(a) * r, z: pl.z + Math.cos(a) * r, yaw: a + Math.PI });
    });
  });
  return out;
}

/** Shards in a broken crate or pot (seeded). */
export function lootFor(seed: number): { shards: number; herb: boolean } {
  const r = Math.abs(Math.sin(seed * 91.17 + 3.3) * 43758.5453) % 1;
  const r2 = Math.abs(Math.sin(seed * 12.9898 + 7.1) * 24634.6345) % 1;
  const [lo, hi] = PROP.loot.shards;
  return { shards: Math.round(lo + (hi - lo) * r), herb: r2 < PROP.loot.herb };
}

/** Each land's look for its props: crate wood, pot glaze, lantern style. */
export interface PropKit {
  wood: number;
  glaze: number;
  lantern: 'paper' | 'oil' | 'iron' | 'brass' | 'stone';
  lanternColour: number;
}

export function propKit(style: CityStyle): PropKit {
  switch (style) {
    case 'edo': case 'hanok': case 'tang': return { wood: 0x8a6a44, glaze: 0x2a3a5a, lantern: 'paper', lanternColour: 0xd8281e };
    case 'sinhala': case 'kandyan': case 'hela': case 'ruhuna': return { wood: 0x7a4a2a, glaze: 0xa8522a, lantern: 'oil', lanternColour: 0xe8a02a };
    case 'khmer': case 'burmese': return { wood: 0x6a4a2a, glaze: 0x8a6a2a, lantern: 'oil', lanternColour: 0xe8b42a };
    case 'oasis': case 'ottoman': return { wood: 0x9a7a4a, glaze: 0x2a6aa8, lantern: 'brass', lanternColour: 0xd8a83a };
    case 'dzong': return { wood: 0x6a4a2a, glaze: 0x8a1a1a, lantern: 'stone', lanternColour: 0xf2c84a };
    case 'terem': return { wood: 0x8a6a3a, glaze: 0x3a5a3a, lantern: 'iron', lanternColour: 0xe8902a };
    case 'belle': return { wood: 0x5a3a22, glaze: 0xc85a2a, lantern: 'iron', lanternColour: 0xf2c84a };
    case 'sketch': return { wood: 0x888888, glaze: 0x555555, lantern: 'paper', lanternColour: 0xdddddd };
    default: return { wood: 0x6a4a2a, glaze: 0x8a5a3a, lantern: 'iron', lanternColour: 0xf2b84a };
  }
}

/**
 * Breakables inside an enterable building (the room's table, stools, shelf
 * and barrel are built with it): a pot and a crate in the free corners by
 * the door and a pot in the back corner, placed from the door's inside
 * point. `across` is along the door's width, `deep` how far inside.
 */
export interface InsideSpot {
  kind: 'pot' | 'crate';
  across: number;
  deep: number;
}

export function insideProps(width: number, depth: number): InsideSpot[] {
  // The door's inside point sits 1.2 m in from the front wall (the room's local z = depth/2 − 1.2).
  const front = depth / 2 - 1.2;
  return [
    { kind: 'pot', across: -(width / 2 - 0.75), deep: front - (depth / 2 - 0.75) },
    { kind: 'crate', across: width / 2 - 0.85, deep: front - (depth / 2 - 0.9) },
    { kind: 'pot', across: -(width / 2 - 0.75), deep: front + (depth / 2 - 0.75) },
  ];
}

/** Log stacks on the slopes above a land's roads: at most this many, this far apart, this steep. */
export const SLOPE = { max: 3, apart: 60, step: 18, off: 7, rise: 2.5 } as const;

/**
 * Where logs wait above a road: walk the roads and keep the points where
 * the ground beside the road rises steeply, so the logs roll down onto it.
 */
export function slopePlaces(roads: readonly (readonly [number, number])[][], heightAt: (x: number, z: number) => number, avoid: (x: number, z: number) => boolean = () => false): Place[] {
  const out: Place[] = [];
  for (const road of roads) {
    for (let i = 0; i + 1 < road.length && out.length < SLOPE.max; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      for (let d = SLOPE.step / 2; d < len && out.length < SLOPE.max; d += SLOPE.step) {
        const px = ax + ((bx - ax) * d) / len, pz = az + ((bz - az) * d) / len;
        const h = heightAt(px, pz);
        for (const side of [1, -1]) {
          const x = px + nx * side * SLOPE.off, z = pz + nz * side * SLOPE.off;
          if (heightAt(x, z) - h < SLOPE.rise || avoid(x, z)) continue;
          if (out.some((o) => Math.hypot(o.x - x, o.z - z) < SLOPE.apart)) continue;
          out.push({ kind: 'slope', x, z, r: 0 });
          break;
        }
      }
    }
  }
  return out;
}
