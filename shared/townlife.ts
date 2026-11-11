/**
 * Living towns (W2). The small things that make a place look lived in:
 * market stalls that hang out their wares by day and are covered and
 * shuttered at night; smoke from every roof, thickest when the morning and
 * evening meals are on the fire; washing on a line beside the houses, taken
 * in when it rains or gets dark; and hens pecking round the well with a
 * child or two forever chasing them.
 *
 * Pure rules shared by the game and tests.
 */
import type { CrowdQuality } from './crowd';
import type { VillageStyle } from './terrain';

export const TOWN = {
  /** Stalls shut when the night passes this, and open again once it falls back below the lower mark. */
  closeAt: 0.45,
  openAt: 0.36,
  /** Heavy rain shuts them too. */
  rainClose: 0.8,
  rainOpen: 0.6,
  /** Seconds to put the cover on or take it off. */
  shutter: 1.8,
  /** A puff of smoke lives this long (s), rising and drifting this fast (m/s). */
  puffLife: 6,
  rise: 0.85,
  drift: 0.5,
  /** The washing line: length and height (m), cloths on it. */
  line: 4.2,
  lineHeight: 1.8,
  cloths: 5,
  /** Washing is taken in above this much rain or night. */
  washRain: 0.25,
  washNight: 0.5,
  /** Hens: startled within `scare` metres, calm again beyond `calm`; speeds (m/s); kept within `range` of home. */
  scare: 3,
  calm: 6.5,
  run: 3.7,
  walk: 0.7,
  range: 9,
  /** The chasing child: speed, how long a chase lasts, how long they catch their breath. */
  chase: 3,
  chaseFor: 7,
  rest: 4.5,
  /** Everything goes indoors when Yakshas come this close to the village. */
  flee: 26,
  /** Hens and children are drawn and moved within this distance of the camera. */
  draw: 120,
} as const;

/** Should the market be open? (Keeps its state between the two marks, so dusk does not flicker.) */
export function stallsOpen(night: number, rain: number, wasOpen: boolean): boolean {
  if (wasOpen) return night < TOWN.closeAt && rain < TOWN.rainClose;
  return night < TOWN.openAt && rain < TOWN.rainOpen;
}

/**
 * How hard the chimneys smoke, 0.3–1, from the day phase (0 noon, 0.25 dusk, 0.5 midnight, 0.75 dawn):
 * a thread of smoke at midday, thick at breakfast and supper, banked fires through the night.
 * Without a day cycle the fires burn at an even half.
 */
export function smokeStrength(phase: number | null): number {
  if (phase === null) return 0.55;
  const p = ((phase % 1) + 1) % 1;
  const bump = (at: number): number => {
    const d = Math.abs(p - at), c = Math.min(d, 1 - d);
    return Math.max(0, 1 - c / 0.13);
  };
  const night = Math.max(0, 1 - Math.abs(p - 0.5) / 0.22);
  return 0.3 + 0.7 * Math.max(bump(0.25), bump(0.75), night * 0.35);
}

/** Is the washing out on the line? */
export function washingOut(night: number, rain: number): boolean {
  return night < TOWN.washNight && rain < TOWN.washRain;
}

export interface HouseShape {
  /** Half the width of the house across its front (m). */
  half: number;
  /** Where the smoke leaves the roof, in the house's own frame: across, height above the ground, toward the front. */
  smoke: [number, number, number];
  /** A masonry chimney stack is built there (its height, m); otherwise the smoke seeps from the ridge or the smoke hole. */
  stack?: number;
}

/** Village houses by style: how wide, and where the hearth's smoke comes out. */
export const HOUSES: Record<VillageStyle, HouseShape> = {
  gassho: { half: 3.5, smoke: [0, 10.1, 0] },
  minka: { half: 4, smoke: [0, 6.1, 0] },
  choga: { half: 3.2, smoke: [1.9, 3.3, -0.6] },
  giwa: { half: 4.7, smoke: [0, 6.1, 0] },
  gama: { half: 3.2, smoke: [0, 5, 0.7] },
  yurt: { half: 3, smoke: [0, 3.7, 0] },
  adobe: { half: 3.5, smoke: [2.2, 3.5, -1.4], stack: 0.9 },
  stilt: { half: 3.5, smoke: [0, 8.1, 0] },
  stone: { half: 3.7, smoke: [2.4, 6.3, -1.6], stack: 1 },
  tent: { half: 3.5, smoke: [0, 2.8, 0] },
  bagan: { half: 3.5, smoke: [0, 8.1, 0] },
  izba: { half: 3.5, smoke: [0, 7.2, 0], stack: 1.5 },
  fachwerk: { half: 3.5, smoke: [0, 10.8, 0], stack: 1.6 },
  konak: { half: 3.7, smoke: [1.5, 7.7, 0.4], stack: 1.5 },
  chata: { half: 3.4, smoke: [0, 8.6, 0], stack: 1.5 },
  mas: { half: 3.5, smoke: [1.6, 5.2, 0], stack: 1.4 },
};

export interface HouseAt {
  x: number;
  z: number;
  /** The front faces local +Z turned by this. */
  yaw: number;
}

/** House frame → world. */
export function houseToWorld(h: HouseAt, lx: number, lz: number): [number, number] {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
  return [h.x + lx * c + lz * s, h.z - lx * s + lz * c];
}

/**
 * The two poles of a washing line beside a house: it runs front to back, clear of the wall,
 * on the side asked for (1 or -1).
 */
export function laundryLine(h: HouseAt, half: number, side: 1 | -1): { a: [number, number]; b: [number, number] } {
  const lx = side * (half + 2);
  return { a: houseToWorld(h, lx, 2.6 - TOWN.line), b: houseToWorld(h, lx, 2.6) };
}

const QUALITY: Record<CrowdQuality, { hens: number; chasers: number; puffs: number }> = {
  verylow: { hens: 3, chasers: 1, puffs: 3 },
  low: { hens: 4, chasers: 1, puffs: 4 },
  medium: { hens: 6, chasers: 1, puffs: 5 },
  high: { hens: 8, chasers: 2, puffs: 6 },
  ultra: { hens: 10, chasers: 2, puffs: 7 },
};

/** Hens and chasing children per village, and puffs of smoke per chimney, at a quality. */
export function townCounts(quality: CrowdQuality): { hens: number; chasers: number; puffs: number } {
  return QUALITY[quality];
}

export interface Hen {
  x: number;
  z: number;
  yaw: number;
  mode: 'peck' | 'walk' | 'flee';
  /** Seconds left in this mode. */
  t: number;
  /** Where a walk is headed. */
  tx: number;
  tz: number;
  /** Gone in to roost. */
  inside: boolean;
  /** Speed this step (m/s), for the animation. */
  speed: number;
}

export function newHen(x: number, z: number, yaw: number): Hen {
  return { x, z, yaw, mode: 'peck', t: 1 + Math.abs(Math.sin(x * 3.1 + z * 1.7)) * 3, tx: x, tz: z, inside: false, speed: 0 };
}

function turnTo(yaw: number, want: number, rate: number, dt: number): number {
  let d = want - yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const step = rate * dt;
  return yaw + Math.max(-step, Math.min(step, d));
}

/**
 * One step of a hen's day. She pecks, wanders a little way and pecks again; anything coming within
 * `scare` sends her running straight away from it, bending back toward home so she never leaves the
 * village; and when a roost is given (night, rain, Yakshas) she walks to it and goes in.
 * Returns true on the step she is first startled (the game clucks).
 */
export function henStep(h: Hen, home: [number, number], threats: { x: number; z: number }[], roost: [number, number] | null, dt: number, rnd: () => number): boolean {
  const before = h.mode;
  h.speed = 0;
  if (roost) {
    if (h.inside) return false;
    const dx = roost[0] - h.x, dz = roost[1] - h.z, d = Math.hypot(dx, dz);
    if (d < 0.5) {
      h.inside = true;
      h.x = roost[0];
      h.z = roost[1];
      return false;
    }
    h.speed = TOWN.walk * 2.4;
    h.yaw = turnTo(h.yaw, Math.atan2(dx, dz), 9, dt);
    h.x += (dx / d) * h.speed * dt;
    h.z += (dz / d) * h.speed * dt;
    h.mode = 'walk';
    h.tx = roost[0];
    h.tz = roost[1];
    return false;
  }
  if (h.inside) {
    h.inside = false;
    h.mode = 'peck';
    h.t = 0.5 + rnd() * 2;
  }
  // The nearest thing too close for comfort.
  let near = Infinity, nx = 0, nz = 0;
  for (const p of threats) {
    const d = Math.hypot(p.x - h.x, p.z - h.z);
    if (d < near) {
      near = d;
      nx = p.x;
      nz = p.z;
    }
  }
  if (near < TOWN.scare) {
    h.mode = 'flee';
    h.t = 0.9 + rnd() * 0.5;
  }
  if (h.mode === 'flee') {
    let ax = h.x - nx, az = h.z - nz;
    const an = Math.hypot(ax, az);
    if (near === Infinity || an < 1e-4) {
      ax = Math.sin(h.yaw);
      az = Math.cos(h.yaw);
    } else {
      ax /= an;
      az /= an;
    }
    // Past the edge of her ground, home pulls harder than fear.
    const hx = home[0] - h.x, hz = home[1] - h.z, hd = Math.hypot(hx, hz);
    if (hd > TOWN.range * 0.7 && hd > 1e-4) {
      const k = Math.min(1.6, (hd - TOWN.range * 0.7) / (TOWN.range * 0.3)) * 1.4;
      ax += (hx / hd) * k;
      az += (hz / hd) * k;
      const n = Math.hypot(ax, az) || 1;
      ax /= n;
      az /= n;
    }
    h.speed = TOWN.run;
    h.yaw = turnTo(h.yaw, Math.atan2(ax, az), 14, dt);
    h.x += ax * h.speed * dt;
    h.z += az * h.speed * dt;
    h.t -= dt;
    if (h.t <= 0 && near > TOWN.calm) {
      h.mode = 'peck';
      h.t = 1.5 + rnd() * 2;
    }
    return before !== 'flee';
  }
  h.t -= dt;
  if (h.mode === 'peck') {
    if (h.t <= 0) {
      const a = rnd() * Math.PI * 2, r = (0.25 + rnd() * 0.6) * TOWN.range;
      h.mode = 'walk';
      h.tx = home[0] + Math.sin(a) * r;
      h.tz = home[1] + Math.cos(a) * r;
      h.t = 6;
    }
    return false;
  }
  const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
  if (d < 0.25 || h.t <= 0) {
    h.mode = 'peck';
    h.t = 1.5 + rnd() * 3.5;
    return false;
  }
  h.speed = TOWN.walk;
  h.yaw = turnTo(h.yaw, Math.atan2(dx, dz), 6, dt);
  h.x += (dx / d) * h.speed * dt;
  h.z += (dz / d) * h.speed * dt;
  return false;
}

export interface Chaser {
  x: number;
  z: number;
  yaw: number;
  mode: 'chase' | 'rest';
  t: number;
  /** The hen being chased (index), or -1. */
  target: number;
  inside: boolean;
  speed: number;
}

export function newChaser(x: number, z: number): Chaser {
  return { x, z, yaw: 0, mode: 'rest', t: 1.5, target: -1, inside: false, speed: 0 };
}

/**
 * One step of a child chasing hens: run at the nearest hen for a while (she is quicker, so it never
 * ends), stop to catch your breath, and go again. Called home (a door) at night, in rain or danger.
 */
export function chaserStep(k: Chaser, hens: Hen[], door: [number, number] | null, dt: number, rnd: () => number): void {
  k.speed = 0;
  const go = (tx: number, tz: number, pace: number): number => {
    const dx = tx - k.x, dz = tz - k.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return 0;
    k.speed = pace;
    k.yaw = turnTo(k.yaw, Math.atan2(dx, dz), 8, dt);
    const step = Math.min(d, pace * dt);
    k.x += (dx / d) * step;
    k.z += (dz / d) * step;
    return d - step;
  };
  if (door) {
    if (k.inside) return;
    if (go(door[0], door[1], TOWN.chase) < 0.4) {
      k.inside = true;
      k.mode = 'rest';
      k.t = 1 + rnd() * 2;
      k.target = -1;
    }
    return;
  }
  if (k.inside) k.inside = false;
  k.t -= dt;
  if (k.mode === 'rest') {
    if (k.t > 0) return;
    // Pick the nearest hen that is out.
    let best = -1, bd = Infinity;
    hens.forEach((h, i) => {
      if (h.inside) return;
      const d = Math.hypot(h.x - k.x, h.z - k.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) {
      k.t = 2;
      return;
    }
    k.mode = 'chase';
    k.target = best;
    k.t = TOWN.chaseFor * (0.7 + rnd() * 0.6);
    return;
  }
  const h = hens[k.target];
  // Out of breath, or the hen has gone in. (Hens never leave their ground, so neither does the chase.)
  if (k.t <= 0 || !h || h.inside) {
    k.mode = 'rest';
    k.t = TOWN.rest * (0.7 + rnd() * 0.6);
    k.target = -1;
    return;
  }
  go(h.x, h.z, TOWN.chase);
}
