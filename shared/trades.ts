import { CITIES, VILLAGES, ZoneId, terrainHeight } from './terrain';

/**
 * Trades (Phase 10, X7): the people of each land at their own work. Outside
 * every village (or on the city's edge where a land has none) a few workers
 * keep at the trade the land is known for — tea pickers on the hill
 * estates, rice planters bent double in the paddies, woodcutters in the
 * birch woods, rubber tappers on the Rio Negro, grape harvesters on the
 * Rhine, carpet weavers in Anatolia. They keep the day's routine and duck
 * indoors when Yakshas come. Pure data and poses so they can be tested.
 */

export type Job = 'pick' | 'plant' | 'chop' | 'dig' | 'tend' | 'haul' | 'tap' | 'weave' | 'rake';

export const JOBS: readonly Job[] = ['pick', 'plant', 'chop', 'dig', 'tend', 'haul', 'tap', 'weave', 'rake'];

/** What each land works at, in turn round its villages (for the docs and the codex of the land's life). */
export const LAND_TRADES: Record<ZoneId, { job: Job; name: string }[]> = {
  [ZoneId.Meadows]: [{ job: 'tend', name: 'Shepherds' }, { job: 'rake', name: 'Haymakers' }],
  [ZoneId.Lanka]: [{ job: 'pick', name: 'Tea pickers' }, { job: 'haul', name: 'Tea porters' }],
  [ZoneId.Wonders]: [{ job: 'chop', name: 'Stonemasons' }, { job: 'haul', name: 'Hauliers' }],
  [ZoneId.Highlands]: [{ job: 'dig', name: 'Peat cutters' }, { job: 'tend', name: 'Drovers' }],
  [ZoneId.Yamato]: [{ job: 'plant', name: 'Rice planters' }, { job: 'weave', name: 'Basket weavers' }, { job: 'pick', name: 'Tea pickers' }],
  [ZoneId.Joseon]: [{ job: 'dig', name: 'Ginseng diggers' }, { job: 'plant', name: 'Rice planters' }, { job: 'weave', name: 'Hemp weavers' }],
  [ZoneId.Anuradhapura]: [{ job: 'plant', name: 'Paddy farmers' }, { job: 'dig', name: 'Tank menders' }, { job: 'haul', name: 'Water carriers' }],
  [ZoneId.SilkRoad]: [{ job: 'haul', name: 'Camel drovers' }, { job: 'weave', name: 'Carpet weavers' }, { job: 'tend', name: 'Herders' }],
  [ZoneId.Angkor]: [{ job: 'tap', name: 'Palm-sugar tappers' }, { job: 'plant', name: 'Rice planters' }, { job: 'weave', name: 'Silk weavers' }],
  [ZoneId.Himalaya]: [{ job: 'tend', name: 'Yak herders' }, { job: 'haul', name: 'Porters' }, { job: 'weave', name: 'Prayer-flag weavers' }],
  [ZoneId.Margin]: [],
  [ZoneId.Bagan]: [{ job: 'weave', name: 'Lacquer workers' }, { job: 'plant', name: 'Peanut farmers' }, { job: 'haul', name: 'Ox-cart drivers' }],
  [ZoneId.Lankapura]: [{ job: 'tap', name: 'Toddy tappers' }, { job: 'haul', name: 'Coconut carriers' }, { job: 'dig', name: 'Gem miners' }],
  [ZoneId.Kandy]: [{ job: 'pick', name: 'Tea pickers' }, { job: 'haul', name: 'Tea porters' }, { job: 'pick', name: 'Spice gatherers' }],
  [ZoneId.Yala]: [{ job: 'rake', name: 'Salt rakers' }, { job: 'haul', name: 'Fish carriers' }, { job: 'weave', name: 'Net menders' }],
  [ZoneId.China]: [{ job: 'plant', name: 'Rice planters' }, { job: 'weave', name: 'Silk weavers' }, { job: 'pick', name: 'Tea pickers' }],
  [ZoneId.Rus]: [{ job: 'chop', name: 'Woodcutters' }, { job: 'rake', name: 'Haymakers' }, { job: 'weave', name: 'Bast weavers' }],
  [ZoneId.Amazon]: [{ job: 'tap', name: 'Rubber tappers' }, { job: 'dig', name: 'Manioc farmers' }, { job: 'haul', name: 'Brazil-nut gatherers' }],
  [ZoneId.Rhine]: [{ job: 'pick', name: 'Grape harvesters' }, { job: 'chop', name: 'Woodcutters' }, { job: 'haul', name: 'Cask rollers' }],
  [ZoneId.Anatolia]: [{ job: 'weave', name: 'Carpet weavers' }, { job: 'rake', name: 'Apricot driers' }, { job: 'pick', name: 'Olive pickers' }],
  [ZoneId.Poland]: [{ job: 'rake', name: 'Hay makers' }, { job: 'chop', name: 'Shingle splitters' }, { job: 'tend', name: 'Sheep herders' }],
  [ZoneId.France]: [{ job: 'pick', name: 'Lavender cutters' }, { job: 'haul', name: 'Barge haulers' }, { job: 'tend', name: 'Goatherds' }],
  [ZoneId.Mexico]: [{ job: 'plant', name: 'Chinampa farmers' }, { job: 'haul', name: 'Canoe porters' }, { job: 'weave', name: 'Featherworkers' }],
  [ZoneId.Ayutthaya]: [{ job: 'plant', name: 'Rice planters' }, { job: 'haul', name: 'Boat vendors' }, { job: 'weave', name: 'Silk weavers' }],
  [ZoneId.Nile]: [{ job: 'plant', name: 'Flax farmers' }, { job: 'haul', name: 'Felucca boatmen' }, { job: 'dig', name: 'Tomb diggers' }],
};

export const TRADE = {
  /** Workers at each site, and the gap between them (m). */
  workers: 4, spacing: 2.2,
  /** Set out this far past a village's edge; around the city at this distance past its edge. */
  fromVillage: 12, fromCity: 32,
  /** Ground across a site may rise no more than this. */
  slope: 1.6,
  /** Drawn and animated when a player is this close. */
  draw: 130,
  /** Duck indoors when a Yaksha is this close. */
  threat: 18,
} as const;

export interface TradeSite {
  id: string;
  job: Job;
  name: string;
  /** Middle of the work, which way the row runs, and which way the workers face. */
  x: number;
  z: number;
  along: number;
  face: number;
  /** Where they go when the day ends or trouble comes. */
  home: [number, number];
}

/** Where each land's trades are worked (deterministic; skips water, buildings and steep ground). */
export function tradeSites(zone: ZoneId, blocked: (x: number, z: number) => boolean = () => false): TradeSite[] {
  const trades = LAND_TRADES[zone];
  if (!trades.length) return [];
  const villages = VILLAGES[zone] ?? [];
  const city = CITIES[zone];
  const anchors = villages.length
    ? villages.map((v) => ({ x: v.x, z: v.z, r: v.r + TRADE.fromVillage, key: v.key }))
    : [0, 1].map((i) => ({ x: city.x, z: city.z, r: city.r + TRADE.fromCity, key: `edge${i}` }));
  const out: TradeSite[] = [];
  anchors.forEach((a, i) => {
    const t = trades[i % trades.length];
    // Try round the anchor, starting away from the land's middle, for level open ground.
    const start = Math.atan2(a.x, a.z) + i * 2.1;
    for (let k = 0; k < 12; k++) {
      const ang = start + k * (Math.PI / 6);
      const x = a.x + Math.sin(ang) * a.r, z = a.z + Math.cos(ang) * a.r;
      if (Math.hypot(x, z) > 380) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 25)) continue;
      const along = ang + Math.PI / 2;
      const half = ((TRADE.workers - 1) / 2) * TRADE.spacing + 1;
      const pts = [-1, 0, 1].map((s) => [x + Math.sin(along) * half * s, z + Math.cos(along) * half * s] as const);
      if (pts.some(([px, pz]) => blocked(px, pz))) continue;
      const hs = pts.map(([px, pz]) => terrainHeight(px, pz));
      if (Math.max(...hs) - Math.min(...hs) > TRADE.slope) continue;
      out.push({ id: `${zone}-${a.key}`, job: t.job, name: t.name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, along, face: ang + Math.PI, home: [a.x, a.z] });
      return;
    }
  });
  return out;
}

export interface WorkPose {
  /** Stoop from the hips, arm angles (forward is negative), sitting, small drift along the row. */
  bend: number;
  arms: [number, number];
  seat: boolean;
  drift: number;
  /** Walking limb swing (hauliers and herders on the move). */
  swing: number;
}

/** A worker's pose at time `t` (s); `i` staggers the workers so they don't move in step. */
export function workPose(job: Job, t: number, i: number): WorkPose {
  const p = t * 1.6 + i * 1.9;
  const s = Math.sin(p), c = Math.cos(p);
  switch (job) {
    case 'pick': return { bend: 0.35, arms: [-1.3 + s * 0.35, -1.0 - s * 0.35], seat: false, drift: Math.sin(t * 0.08 + i) * 0.8, swing: 0 };
    case 'plant': return { bend: 1.05, arms: [-0.35 + s * 0.2, -0.25 - s * 0.2], seat: false, drift: Math.sin(t * 0.05 + i) * 1.6, swing: 0 };
    case 'chop': {
      // Both arms come up over the head and down hard, once every two seconds.
      const k = (p * 0.5) % (Math.PI * 2);
      const a = k < Math.PI * 1.4 ? -0.6 - (k / (Math.PI * 1.4)) * 2.2 : -2.8 + ((k - Math.PI * 1.4) / (Math.PI * 0.6)) * 2.2;
      return { bend: k < Math.PI * 1.4 ? 0.05 : 0.35, arms: [a, a], seat: false, drift: 0, swing: 0 };
    }
    case 'dig': return { bend: 0.5 + Math.max(0, s) * 0.25, arms: [-0.7 - s * 0.3, -0.7 - s * 0.3], seat: false, drift: 0, swing: 0 };
    case 'tend': return { bend: 0, arms: [-0.2, -1.2 + c * 0.1], seat: false, drift: Math.sin(t * 0.25 + i) * 3, swing: Math.cos(t * 0.25 + i) * 0.35 };
    case 'haul': return { bend: 0.15, arms: [-1.45, -1.45], seat: false, drift: Math.sin(t * 0.3 + i * 1.3) * 4, swing: Math.cos(t * 0.3 + i * 1.3) * 0.5 };
    case 'tap': return { bend: 0.1, arms: [-1.5 + s * 0.15, -1.5 - s * 0.15], seat: false, drift: 0, swing: 0 };
    case 'weave': return { bend: 0.15, arms: [-1.0 + s * 0.25, -1.0 - s * 0.25], seat: true, drift: 0, swing: 0 };
    case 'rake': return { bend: 0.25, arms: [-0.9 + s * 0.4, -0.9 + s * 0.4], seat: false, drift: s * 0.3, swing: 0 };
  }
}
