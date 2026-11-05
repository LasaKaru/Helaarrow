/**
 * Festival crowds (G6). A festival brings the whole region out: hundreds of
 * people line both sides of a procession's route and cheer as the tusker or
 * the elephant lantern passes, a crowd gathers round the lanterns at Vesak,
 * an outer ring of dancers joins the Bon dance with onlookers behind them,
 * and fireworks go up over the night festivals — a great volley when one
 * ends well.
 */
import type { FestivalKind } from './festivals';

export const FEST_CROWD = {
  /** Most festival-goers at density 1 (scaled by density and quality, up to `cap`). */
  base: 220,
  cap: 360,
  /** Route lining: people every `spacing` m along both sides, in rows this far from the centre line. */
  spacing: 1.1,
  rows: [3.6, 4.6, 5.6] as readonly number[],
  /** Spectators cheer while the procession's lead is this close. */
  cheerRange: 14,
  /** Extra dancers in a procession, ahead of the lead. */
  dancers: 10,
  /** The Bon dance's outer ring and the onlookers behind it (radii, m). */
  danceRing: [10.5, 12] as [number, number],
  watchRing: [15, 24] as [number, number],
  /** Fireworks: a rocket every few seconds during a night festival; a volley of `finale` when it ends well. */
  rocketEvery: [1.6, 3.4] as [number, number],
  finale: 16,
  finaleTime: 7,
  /** Festival-goers linger this long after it ends, then go home. */
  linger: 12,
} as const;

/** Festivals with a procession along a road; the rest gather round a centre. */
export const PROCESSIONS: readonly FestivalKind[] = ['perahera', 'yeondeung'];
/** Festivals that light up the night with fireworks. */
export const FIREWORKS: readonly FestivalKind[] = ['vesak', 'perahera', 'obon', 'yeondeung', 'tanabata'];

const QUALITY_MUL = { verylow: 0.2, low: 0.4, medium: 0.7, high: 1, ultra: 1.3 } as const;

export function festivalCrowdSize(density: number, quality: keyof typeof QUALITY_MUL): number {
  return Math.min(FEST_CROWD.cap, Math.round(FEST_CROWD.base * Math.max(0, Math.min(2, density)) * QUALITY_MUL[quality]));
}

export interface Spot {
  x: number;
  z: number;
  yaw: number;
  /** Distance along the route (route lining only). */
  s?: number;
}

/**
 * Places along both sides of a route, facing the road. Leaves the first and
 * last few metres clear (the procession forms up and arrives there) and
 * spreads `n` people evenly over the rest, front rows first.
 */
export function lineRoute(route: readonly [number, number][], n: number, clear = 8): Spot[] {
  const segs: { ax: number; az: number; dx: number; dz: number; len: number; s0: number }[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1], [bx, bz] = route[i];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1e-3) continue;
    segs.push({ ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, s0: total });
    total += len;
  }
  const usable = Math.max(0, total - clear * 2);
  if (!segs.length || usable <= 0 || n <= 0) return [];
  const rows = FEST_CROWD.rows;
  // Slots per row along each side at the base spacing; use as many rows as it takes.
  const perRow = Math.max(1, Math.floor(usable / FEST_CROWD.spacing));
  const out: Spot[] = [];
  // On the inside of a bend a row would cut onto the road: skip places that close to any part of it.
  const clearOfRoad = (x: number, z: number): boolean => segs.every((g) => {
    const t = Math.max(0, Math.min(g.len, (x - g.ax) * g.dx + (z - g.az) * g.dz));
    return Math.hypot(x - g.ax - g.dx * t, z - g.az - g.dz * t) > rows[0] - 0.3;
  });
  for (let r = 0; r < rows.length && out.length < n; r++) {
    for (let k = 0; k < perRow * 2 && out.length < n; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      // Stagger the rows so the back row looks between the shoulders of the front.
      const s = clear + ((Math.floor(k / 2) + (r % 2) * 0.5) / perRow) * usable;
      const seg = segs.find((g) => s <= g.s0 + g.len) ?? segs[segs.length - 1];
      const t = Math.min(seg.len, s - seg.s0);
      const px = seg.ax + seg.dx * t, pz = seg.az + seg.dz * t;
      // Left of the heading (dx, dz) is (dz, −dx).
      const ox = seg.dz * side * rows[r], oz = -seg.dx * side * rows[r];
      if (clearOfRoad(px + ox, pz + oz)) out.push({ x: px + ox, z: pz + oz, yaw: Math.atan2(-ox, -oz), s });
    }
  }
  return out;
}

/** Concentric loose rings of people round a centre, facing it. */
export function gatherRings(cx: number, cz: number, n: number, r0: number, r1: number, seed = 0): Spot[] {
  const out: Spot[] = [];
  const rand = (i: number): number => {
    const x = Math.sin((i + seed * 31) * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < n; i++) {
    const a = rand(i * 3 + 1) * Math.PI * 2;
    // Denser toward the front (smaller radius).
    const r = r0 + Math.pow(rand(i * 3 + 2), 1.6) * (r1 - r0);
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    out.push({ x, z, yaw: Math.atan2(cx - x, cz - z) });
  }
  return out;
}
