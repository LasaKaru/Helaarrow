/**
 * Shared routes (G10). So every player in co-op sees the same people in the
 * same places, crowd walkers and road travellers do not wander at random:
 * each follows a route that is a pure function of its seed and the shared
 * clock. Every choice along the way (which street next, whether to stop,
 * which road to take on) comes from a hash of the walker and the leg
 * number, so a player who joins late, or steps the world at a different
 * frame rate, computes exactly the same positions. Routes are advanced
 * incrementally, so following one costs almost nothing per frame.
 */
import { TRAFFIC, type Link } from './traffic';

/** A well-mixed hash of a few integers to [0, 1). */
export function hash01(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca77) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae3d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export interface TrackPose {
  x: number;
  z: number;
  yaw: number;
  /** Walking speed right now (0 while stopped). */
  speed: number;
}

interface GraphLeg {
  k: number;
  prev: number;
  a: number;
  b: number;
  /** The node after b (decided now, so the walker can ease round the corner). */
  c: number;
  t0: number;
  dur: number;
  pause: number;
}

/**
 * A crowd walker's route through a city's street graph. Same seed, same
 * graph, same clock: same place.
 */
export class GraphTrack {
  private leg: GraphLeg;

  constructor(
    private readonly nodes: readonly [number, number][],
    private readonly adj: readonly number[][],
    private readonly seed: number,
    private readonly walk: number,
    private readonly lane: number,
    private readonly centre: [number, number] | null,
  ) {
    this.leg = this.first();
  }

  private len(a: number, b: number): number {
    const [ax, az] = this.nodes[a], [bx, bz] = this.nodes[b];
    return Math.hypot(bx - ax, bz - az) || 0.01;
  }

  /** The next node after reaching `at` from `came`, decided by the hash of leg `k`. */
  private choose(at: number, came: number, k: number): number {
    const all = this.adj[at] ?? [];
    const opts = all.filter((n) => n !== came);
    const list = opts.length ? opts : all;
    if (!list.length) return at;
    // Busy hearts: half the time, take the street that leads toward the centre.
    if (this.centre && list.length > 1 && hash01(this.seed, k, 7) < 0.5) {
      const [cx, cz] = this.centre;
      return list.reduce((p, n) => (Math.hypot(this.nodes[n][0] - cx, this.nodes[n][1] - cz) < Math.hypot(this.nodes[p][0] - cx, this.nodes[p][1] - cz) ? n : p));
    }
    return list[Math.floor(hash01(this.seed, k, 3) * list.length) % list.length];
  }

  private first(): GraphLeg {
    const n = this.nodes.length;
    const a = Math.floor(hash01(this.seed, -1, 1) * n) % n;
    const nb = this.adj[a] ?? [];
    const b = nb.length ? nb[Math.floor(hash01(this.seed, -1, 2) * nb.length) % nb.length] : a;
    const dur = this.len(a, b) / this.walk;
    // Already partway along at time zero.
    const t0 = -hash01(this.seed, -1, 4) * dur;
    return { k: 0, prev: a, a, b, c: this.choose(b, a, 0), t0, dur, pause: this.pauseFor(0) };
  }

  private pauseFor(k: number): number {
    return hash01(this.seed, k, 5) < 0.12 ? 1.5 + hash01(this.seed, k, 6) * 4 : 0;
  }

  private advance(): void {
    const l = this.leg;
    const k = l.k + 1;
    const a = l.b, b = l.c;
    const t0 = l.t0 + l.dur + l.pause;
    this.leg = { k, prev: l.a, a, b, c: this.choose(b, a, k), t0, dur: this.len(a, b) / this.walk, pause: this.pauseFor(k) };
  }

  /** Where the walker is at clock time `t` (moving forward is cheap; going back restarts the route). */
  at(t: number, out: TrackPose = { x: 0, z: 0, yaw: 0, speed: 0 }): TrackPose {
    if (t < this.leg.t0) this.leg = this.first();
    let guard = 0;
    while (t >= this.leg.t0 + this.leg.dur + this.leg.pause && guard++ < 100000) this.advance();
    const l = this.leg;
    const [ax, az] = this.nodes[l.a], [bx, bz] = this.nodes[l.b];
    const len = this.len(l.a, l.b);
    const u = Math.min(1, Math.max(0, (t - l.t0) / l.dur));
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    // Keep to a lane beside the centre line, easing round corners into the next street's lane.
    let px = -dz, pz = dx;
    const ease = 1.5;
    const along = u * len;
    const blend = (n0: number, n1: number, k: number): void => {
      const [x0, z0] = this.nodes[n0], [x1, z1] = this.nodes[n1];
      const l2 = Math.hypot(x1 - x0, z1 - z0) || 1;
      const qx = -(z1 - z0) / l2, qz = (x1 - x0) / l2;
      const mx = px + qx, mz = pz + qz, ml = Math.hypot(mx, mz) || 1;
      px = px + (mx / ml - px) * k;
      pz = pz + (mz / ml - pz) * k;
    };
    if (len - along < ease && l.c !== l.b) blend(l.b, l.c, 1 - (len - along) / ease);
    else if (along < ease && l.prev !== l.a) blend(l.prev, l.a, 1 - along / ease);
    out.x = ax + (bx - ax) * u + px * this.lane;
    out.z = az + (bz - az) * u + pz * this.lane;
    out.yaw = Math.atan2(dx, dz);
    out.speed = u < 1 ? this.walk : 0;
    return out;
  }
}

interface RoadLeg {
  k: number;
  road: number;
  s0: number;
  dir: 1 | -1;
  t0: number;
  dur: number;
  /** Rest at the end of the leg. */
  rest: number;
}

/**
 * A traveller's route along a zone's roads: walk to a road's end, rest,
 * then turn back or take a road that meets it there — every choice hashed.
 * Returns the distance along the current road; place it with `placeTraveller`.
 */
export class RoadTrack {
  private leg: RoadLeg;

  constructor(
    private readonly lengths: readonly number[],
    private readonly links: readonly [Link[], Link[]][],
    private readonly seed: number,
    private readonly walk: number,
  ) {
    this.leg = this.first();
  }

  private make(k: number, road: number, s0: number, dir: 1 | -1, t0: number): RoadLeg {
    const len = this.lengths[road] ?? 0;
    const left = dir > 0 ? len - s0 : s0;
    const rest = TRAFFIC.rest[0] + hash01(this.seed, k, 11) * (TRAFFIC.rest[1] - TRAFFIC.rest[0]);
    return { k, road, s0, dir, t0, dur: Math.max(0.01, left / this.walk), rest };
  }

  private first(): RoadLeg {
    const total = this.lengths.reduce((a, b) => a + b, 0);
    let at = hash01(this.seed, -1, 1) * total, road = 0;
    while (road < this.lengths.length - 1 && at > this.lengths[road]) at -= this.lengths[road++];
    const dir: 1 | -1 = hash01(this.seed, -1, 2) < 0.5 ? 1 : -1;
    return this.make(0, road, at, dir, 0);
  }

  private advance(): void {
    const l = this.leg;
    const k = l.k + 1;
    const end = l.dir > 0 ? 1 : 0;
    const t0 = l.t0 + l.dur + l.rest;
    const opts = this.links[l.road]?.[end] ?? [];
    if (opts.length && hash01(this.seed, k, 12) < 0.75) {
      const link = opts[Math.floor(hash01(this.seed, k, 13) * opts.length) % opts.length];
      const len = this.lengths[link.road];
      const dir: 1 | -1 = link.s <= 0.5 ? 1 : link.s >= len - 0.5 ? -1 : hash01(this.seed, k, 14) < 0.5 ? 1 : -1;
      this.leg = this.make(k, link.road, link.s, dir, t0);
    } else this.leg = this.make(k, l.road, end ? this.lengths[l.road] : 0, end ? -1 : 1, t0);
  }

  /** Road, distance along it, direction and speed at clock time `t`. */
  at(t: number): { road: number; s: number; dir: 1 | -1; speed: number } {
    if (t < this.leg.t0) this.leg = this.first();
    let guard = 0;
    while (t >= this.leg.t0 + this.leg.dur + this.leg.rest && guard++ < 100000) this.advance();
    const l = this.leg;
    const u = Math.min(1, Math.max(0, (t - l.t0) / l.dur));
    const len = this.lengths[l.road] ?? 0;
    const s = l.dir > 0 ? l.s0 + (len - l.s0) * u : l.s0 * (1 - u);
    return { road: l.road, s, dir: l.dir, speed: u < 1 ? this.walk : 0 };
  }
}

/**
 * Market queues as a function of the clock (G10): customer `c` of a stall
 * is a fixed walker from that stall's pool, so every player sees the same
 * faces in the same line. Returns, for each slot from the counter back,
 * which pool member stands there at epoch `e`, plus who is walking up to
 * join the back.
 */
export function queueAt(pool: number, want: number, e: number, stall: number): { slots: number[]; coming: number } {
  if (pool <= want + 1) return { slots: [], coming: -1 };
  // Step through the pool with a stride that shares no factor with its size, so no one is in line twice at once.
  let stride = 1 + Math.floor(hash01(stall, pool, 21) * (pool - 1));
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  while (gcd(stride, pool) !== 1) stride = (stride % pool) + 1;
  const offset = Math.floor(hash01(stall, pool, 22) * pool);
  const who = (c: number): number => (((c * stride + offset) % pool) + pool) % pool;
  const slots: number[] = [];
  for (let j = 0; j < want; j++) slots.push(who(e + j));
  return { slots, coming: who(e + want) };
}
