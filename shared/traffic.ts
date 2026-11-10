/**
 * Road traffic (G3). The roads between villages and cities carry their own
 * life: travellers on foot, pilgrims in white walking in small bands, ox
 * carts creaking along at a walk, riders, and merchant caravans of pack
 * horses. Everyone keeps to the left of the road (as Lanka does), turns
 * round or takes another road at the ends, and makes way for the player.
 */
import type { CrowdQuality } from './crowd';
import { hypot } from './fastmath';

export type TravellerKind = 'walker' | 'pilgrim' | 'monk' | 'cart' | 'rider' | 'caravan';

export const TRAFFIC = {
  /** Metres of road per traveller at density 1 on high quality. */
  spacing: 20,
  /** Most travellers in one zone. */
  max: 110,
  /** Mix of kinds, as weights. Pilgrims and monks walk in single file in bands. Monks only travel in Buddhist lands (G4). */
  mix: { walker: 0.5, pilgrim: 0.08, monk: 0.06, cart: 0.16, rider: 0.12, caravan: 0.1 } as Record<TravellerKind, number>,
  band: { pilgrim: 3, monk: 4 } as Partial<Record<TravellerKind, number>>,
  /** Walking pace (m/s) per kind: [min, max]. */
  speed: { walker: [1.1, 1.6], pilgrim: [0.8, 1.0], monk: [0.85, 1.0], cart: [1.0, 1.25], rider: [2.2, 3.2], caravan: [1.1, 1.3] } as Record<TravellerKind, [number, number]>,
  /** Distance from the centre line to the travelling side (m), by kind. Carts take the middle of their half. */
  side: { walker: 1.35, pilgrim: 1.2, monk: 1.2, cart: 0.95, rider: 1.1, caravan: 1.1 } as Record<TravellerKind, number>,
  /** Simulated within this distance of the player; drawn within `draw`. */
  active: 220,
  draw: 140,
  /** Limbs swing and wheels turn within this distance. */
  animate: 60,
  /** Carts and riders stop rather than run the player down; walkers step aside. */
  halt: 3.2,
  personal: 1,
  /** Rest this long (s) at a road's end before going on. */
  rest: [3, 10] as [number, number],
} as const;

const QUALITY_MUL: Record<CrowdQuality, number> = { verylow: 0.25, low: 0.45, medium: 0.7, high: 1, ultra: 1.25 };

export function roadLength(road: readonly [number, number][]): number {
  let n = 0;
  for (let i = 1; i < road.length; i++) n += hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
  return n;
}

/** Travellers for a zone's roads at a density (0–2) and quality. */
export function trafficCount(roads: readonly (readonly [number, number][])[], density: number, quality: CrowdQuality): number {
  const len = roads.reduce((n, r) => n + roadLength(r), 0);
  const d = Math.max(0, Math.min(2, density));
  return Math.min(TRAFFIC.max, Math.round((len / TRAFFIC.spacing) * d * QUALITY_MUL[quality]));
}

/** Point and heading `s` metres along a road. */
export function pointAt(road: readonly [number, number][], s: number): { x: number; z: number; yaw: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < road.length; i++) {
    const [ax, az] = road[i - 1], [bx, bz] = road[i];
    const len = hypot(bx - ax, bz - az);
    if (left <= len || i === road.length - 1) {
      const t = len > 0 ? Math.min(1, left / len) : 0;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(bx - ax, bz - az) };
    }
    left -= len;
  }
  const [x, z] = road[0] ?? [0, 0];
  return { x, z, yaw: 0 };
}

/** Distance along a road to its vertex `k`. */
function vertexS(road: readonly [number, number][], k: number): number {
  let n = 0;
  for (let i = 1; i <= k; i++) n += hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]);
  return n;
}

/** Where a road's end meets another road: that road and the distance along it. */
export interface Link {
  road: number;
  s: number;
}

/**
 * For each road, the roads that meet its start ([0]) and its end ([1]):
 * any road with a vertex within a couple of metres of that end.
 */
export function roadLinks(roads: readonly (readonly [number, number][])[]): [Link[], Link[]][] {
  return roads.map((road, ri) => {
    const ends: [Link[], Link[]] = [[], []];
    [road[0], road[road.length - 1]].forEach((end, e) => {
      roads.forEach((other, oi) => {
        if (oi === ri) return;
        other.forEach(([x, z], k) => {
          if (hypot(x - end[0], z - end[1]) < 2) ends[e].push({ road: oi, s: vertexS(other, k) });
        });
      });
    });
    return ends;
  });
}

export interface Traveller {
  kind: TravellerKind;
  road: number;
  /** Distance along the road and the way it is going (+1 toward the road's end, −1 back). */
  s: number;
  dir: 1 | -1;
  walk: number;
  speed: number;
  /** Seconds left resting (at a road's end, or waiting for the player to get out of the way). */
  pause: number;
  /** Extra sideways shift (m) while stepping out of the player's way. */
  dodge: number;
  /** Seconds left running from Yakshas. */
  flee: number;
  phase: number;
  /** World position and heading, written by `placeTraveller`. */
  x: number;
  z: number;
  yaw: number;
}

/** Put a traveller on its side of the road (the left, facing the way it goes) plus any dodge. */
export function placeTraveller(t: Traveller, road: readonly [number, number][], offset = 0): void {
  const p = pointAt(road, t.s - offset * t.dir);
  const yaw = t.dir > 0 ? p.yaw : p.yaw + Math.PI;
  // Left of the heading (sin yaw, cos yaw) is (cos yaw, −sin yaw).
  const side = TRAFFIC.side[t.kind] + t.dodge;
  t.x = p.x + Math.cos(yaw) * side;
  t.z = p.z - Math.sin(yaw) * side;
  let d = yaw - t.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  t.yaw = Math.abs(d) > 2.5 ? yaw : t.yaw + d * 0.25;
}

/**
 * Move a traveller along its road by `dt`. At an end it rests, then either
 * turns back or takes a road that meets it there. Returns true at an end.
 */
export function stepTraveller(t: Traveller, links: readonly [Link[], Link[]][], lengths: readonly number[], dt: number, rand: () => number, pace = 1): boolean {
  if (t.pause > 0) {
    t.pause -= dt;
    t.speed = Math.max(0, t.speed - dt * 3);
    return false;
  }
  t.speed += (t.walk * pace - t.speed) * Math.min(1, dt * 2);
  t.s += t.dir * t.speed * dt;
  t.phase += t.speed * dt * 2.4;
  const len = lengths[t.road];
  if (t.s > 0 && t.s < len) return false;
  const end = t.s >= len ? 1 : 0;
  t.s = Math.max(0, Math.min(len, t.s));
  const opts = links[t.road]?.[end] ?? [];
  t.pause = TRAFFIC.rest[0] + rand() * (TRAFFIC.rest[1] - TRAFFIC.rest[0]);
  if (opts.length && rand() < 0.75) {
    const l = opts[Math.floor(rand() * opts.length) % opts.length];
    t.road = l.road;
    t.s = l.s;
    const other = lengths[l.road];
    // Head off along the new road, away from where it joins if it joins at an end.
    t.dir = l.s <= 0.5 ? 1 : l.s >= other - 0.5 ? -1 : rand() < 0.5 ? 1 : -1;
    t.pause *= 0.3;
  } else t.dir = end === 1 ? -1 : 1;
  return true;
}

/** Pick kinds for a zone's travellers, in a fixed order for a seed. Bands come out together, leader first. */
export function trafficKinds(n: number, rand: () => number, monks = false): TravellerKind[] {
  const out: TravellerKind[] = [];
  const entries = (Object.entries(TRAFFIC.mix) as [TravellerKind, number][]).filter(([k]) => monks || k !== 'monk');
  const total = entries.reduce((a, [, w]) => a + w, 0);
  while (out.length < n) {
    let r = rand() * total, kind: TravellerKind = 'walker';
    for (const [k, w] of entries) {
      if ((r -= w) <= 0) { kind = k; break; }
    }
    const take = Math.min(TRAFFIC.band[kind] ?? 1, n - out.length);
    for (let i = 0; i < take; i++) out.push(kind);
  }
  return out;
}
