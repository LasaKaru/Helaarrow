/**
 * Village life (G4). Beside the handful of villagers who greet you, every
 * village fills out with batched figures going about the day: farmers
 * stooped over the paddies in their hats, children playing tag round the
 * well, people washing clothes and fishing at the nearest water. (Monks
 * walking the roads to the temples travel with the road traffic.)
 */
import type { CrowdQuality } from './crowd';
import { hypot } from './fastmath';

export const VILLAGE_LIFE = {
  /** At density 1 on high quality, per village: */
  farmersPerField: 3,
  children: 5,
  /** Washers and fishers at each shore spot, and shore spots per village. */
  washers: 2,
  fishers: 2,
  shores: 2,
  /** Look for water this far beyond the village edge (m). */
  shoreSearch: 70,
  /** Children run this fast (m/s), and keep within this distance of the well. */
  run: 3.1,
  play: 6.5,
  /** Tagged when the chaser gets this close; the new chaser waits a moment. */
  tag: 0.7,
  /** Farmers shuffle along their row this fast (m/s), this far either side of the field centre. */
  shuffle: 0.25,
  row: 4.5,
  /** Everyone runs indoors when Yakshas come this close to the village centre. */
  flee: 26,
  /** Drawn within this distance. */
  draw: 110,
  animate: 55,
} as const;

const QUALITY_MUL: Record<CrowdQuality, number> = { verylow: 0.3, low: 0.5, medium: 0.75, high: 1, ultra: 1.2 };

/** How many of each kind a village gets at a density (0–2) and quality. */
export function lifeCounts(density: number, quality: CrowdQuality): { farmersPerField: number; children: number; washers: number; fishers: number } {
  const k = Math.max(0, Math.min(2, density)) * QUALITY_MUL[quality];
  const n = (base: number): number => Math.round(base * k);
  return { farmersPerField: n(VILLAGE_LIFE.farmersPerField), children: n(VILLAGE_LIFE.children), washers: n(VILLAGE_LIFE.washers), fishers: n(VILLAGE_LIFE.fishers) };
}

export interface Shore {
  /** A dry spot at the water's edge, facing the water. */
  x: number;
  z: number;
  yaw: number;
}

/**
 * Find up to `max` places near a village where dry ground meets water:
 * walk outward along spokes until the ground gives way to water, and stand
 * at the last dry step. Spots are kept apart from each other.
 */
export function findShores(cx: number, cz: number, r: number, waterAt: (x: number, z: number) => number | null, max: number = VILLAGE_LIFE.shores): Shore[] {
  const out: Shore[] = [];
  const spokes = 24;
  for (let i = 0; i < spokes && out.length < max; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const dx = Math.sin(a), dz = Math.cos(a);
    let dry: [number, number] | null = null;
    for (let d = r * 0.6; d < r + VILLAGE_LIFE.shoreSearch; d += 1.5) {
      const x = cx + dx * d, z = cz + dz * d;
      if (waterAt(x, z) === null) {
        dry = [x, z];
        continue;
      }
      if (dry && !out.some((s) => hypot(s.x - dry![0], s.z - dry![1]) < 25)) out.push({ x: dry[0], z: dry[1], yaw: a });
      break;
    }
  }
  return out;
}

export interface Kid {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Seconds the new chaser counts before running. */
  wait: number;
}

/**
 * One step of tag round a hub. The chaser `it` runs at the nearest child;
 * the rest run away from it while it is near and drift about otherwise,
 * all kept within the play radius. Returns the chaser after the step.
 */
export function tagStep(kids: Kid[], it: number, hub: [number, number], dt: number, rand: () => number): number {
  const chaser = kids[it];
  if (!chaser) return it;
  let prey = -1, pd = Infinity;
  kids.forEach((k, i) => {
    if (i === it) return;
    const d = hypot(k.x - chaser.x, k.z - chaser.z);
    if (d < pd) { pd = d; prey = i; }
  });
  kids.forEach((k, i) => {
    let vx = 0, vz = 0;
    if (i === it) {
      if (k.wait > 0) k.wait -= dt;
      else if (prey >= 0) { vx = kids[prey].x - k.x; vz = kids[prey].z - k.z; }
    } else {
      const dx = k.x - chaser.x, dz = k.z - chaser.z, d = hypot(dx, dz);
      if (d < 4) { vx = dx / (d || 1); vz = dz / (d || 1); }
      else { vx = Math.sin(k.yaw + (rand() - 0.5)); vz = Math.cos(k.yaw + (rand() - 0.5)); }
    }
    // Stay in the play area: turn back toward the hub near its edge.
    const hx = hub[0] - k.x, hz = hub[1] - k.z, hd = hypot(hx, hz);
    if (hd > VILLAGE_LIFE.play * 0.7) { const w = (hd - VILLAGE_LIFE.play * 0.7) / 1.5; vx += (hx / hd) * w; vz += (hz / hd) * w; }
    const len = hypot(vx, vz);
    const chasing = i === it ? k.wait <= 0 : hypot(k.x - chaser.x, k.z - chaser.z) < 4;
    const want = len < 1e-3 ? 0 : VILLAGE_LIFE.run * (chasing ? 1 : 0.45);
    k.speed += (want - k.speed) * Math.min(1, dt * 4);
    if (len > 1e-3) {
      const yaw = Math.atan2(vx, vz);
      let d = yaw - k.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      k.yaw += d * Math.min(1, dt * 8);
    }
    k.x += Math.sin(k.yaw) * k.speed * dt;
    k.z += Math.cos(k.yaw) * k.speed * dt;
    // Never leave the play area outright.
    const ox = k.x - hub[0], oz = k.z - hub[1], od = hypot(ox, oz);
    if (od > VILLAGE_LIFE.play) { k.x = hub[0] + (ox / od) * VILLAGE_LIFE.play; k.z = hub[1] + (oz / od) * VILLAGE_LIFE.play; }
  });
  if (prey >= 0 && chaser.wait <= 0 && hypot(kids[prey].x - chaser.x, kids[prey].z - chaser.z) < VILLAGE_LIFE.tag) {
    kids[prey].wait = 1.2;
    kids[prey].speed = 0;
    return prey;
  }
  return it;
}
