import { hypot } from './fastmath';
/**
 * Background crowds (G1). Beside the twenty townsfolk who greet you, panic
 * and get caught in raids, every secret city fills its streets with a
 * crowd of lightweight walkers: batched low-poly figures that swing their
 * limbs when you are near, slide still when far away, and borrow a fully
 * animated body when you walk right up to them.
 */
export const CROWD = {
  /** Walkers in a city at density 1 on high quality. */
  base: 140,
  /** Most walkers in one city (density 2, ultra, the biggest city). */
  max: 420,
  /** Nearer than this (m) a walker borrows a full character; released past `release`. */
  // (Wider since the full characters wear models: fewer batched figures stand out near you.)
  promote: 22,
  release: 27,
  /** Full characters the crowd can borrow at once. */
  pool: 14,
  /** Limbs swing within this distance (m); beyond it walkers glide and update every third frame. */
  animate: 65,
  /** Walkers are drawn within this distance of the camera. */
  draw: 150,
  /** Keep this far from the player (m), stepping aside. */
  personal: 0.9,
} as const;

export type CrowdQuality = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';
const QUALITY_MUL: Record<CrowdQuality, number> = { verylow: 0.25, low: 0.45, medium: 0.7, high: 1, ultra: 1.35 };

/** City radius the base crowd was tuned for; bigger cities (H6) get more walkers by area. */
export const CROWD_BASE_RADIUS = 62;

/** Walkers for a city at a density (0–2) and quality; `radius` scales the crowd with the city's area (H6). */
export function crowdSize(density: number, quality: CrowdQuality, radius = CROWD_BASE_RADIUS): number {
  const d = Math.max(0, Math.min(2, density));
  const area = Math.min(2.6, (radius / CROWD_BASE_RADIUS) ** 2);
  return Math.min(CROWD.max, Math.round(CROWD.base * d * QUALITY_MUL[quality] * area));
}

export interface Walker {
  x: number;
  z: number;
  yaw: number;
  /** Node it came from and the node it walks to. */
  from: number;
  to: number;
  /** Sideways offset from the street centre line (m), so walkers do not share one lane. */
  lane: number;
  /** Walking pace (m/s) and the current speed. */
  walk: number;
  speed: number;
  /** Seconds left standing still (window-shopping, chatting). */
  pause: number;
  /** Limb swing phase. */
  phase: number;
}

/** Pick the next node: any neighbour but the one just left (unless it is a dead end). */
export function nextNode(adj: readonly number[][], at: number, came: number, r: number): number {
  const opts = (adj[at] ?? []).filter((n) => n !== came);
  const list = opts.length ? opts : adj[at] ?? [];
  return list.length ? list[Math.floor(r * list.length) % list.length] : at;
}

/**
 * Advance a walker along the street graph by `dt`. `pace` scales the walk
 * (rain hurries people). Returns true when it arrived at a node this step.
 */
export function stepWalker(w: Walker, nodes: readonly [number, number][], adj: readonly number[][], dt: number, rand: () => number, pace = 1, centre?: [number, number]): boolean {
  if (w.pause > 0) {
    w.pause -= dt;
    w.speed = Math.max(0, w.speed - dt * 4);
    return false;
  }
  const [ax, az] = nodes[w.from] ?? [w.x, w.z];
  const [bx, bz] = nodes[w.to] ?? [w.x, w.z];
  const dx = bx - ax, dz = bz - az;
  const len = hypot(dx, dz) || 1;
  // Aim at the target node, shifted sideways by the walker's lane.
  const tx = bx + (-dz / len) * w.lane, tz = bz + (dx / len) * w.lane;
  const ex = tx - w.x, ez = tz - w.z;
  const dist = hypot(ex, ez);
  const want = w.walk * pace;
  w.speed += (want - w.speed) * Math.min(1, dt * 3);
  if (dist < 0.6) {
    const came = w.from;
    w.from = w.to;
    w.to = nextNode(adj, w.to, came, rand());
    // Busy hearts: half the time, prefer a street that leads toward the centre.
    if (centre && rand() < 0.5) {
      const opts = (adj[w.from] ?? []).filter((n) => n !== came);
      if (opts.length > 1) {
        const dc = (n: number): number => hypot(nodes[n][0] - centre[0], nodes[n][1] - centre[1]);
        w.to = opts.reduce((a, b) => (dc(b) < dc(a) ? b : a));
      }
    }
    // Now and then stop for a moment at a corner.
    if (rand() < 0.12) w.pause = 1.5 + rand() * 4;
    return true;
  }
  const step = Math.min(dist, w.speed * dt);
  w.x += (ex / dist) * step;
  w.z += (ez / dist) * step;
  const yaw = Math.atan2(ex, ez);
  let d = yaw - w.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  w.yaw += d * Math.min(1, dt * 6);
  w.phase += w.speed * dt * 2.4;
  return false;
}

/** Push a walker out of a circle (the player's personal space). */
export function stepAside(w: Walker, px: number, pz: number, r: number): void {
  const dx = w.x - px, dz = w.z - pz;
  const d = hypot(dx, dz);
  if (d >= r || d < 1e-4) return;
  w.x = px + (dx / d) * r;
  w.z = pz + (dz / d) * r;
}
