/**
 * Stealth rules (README §8.6): how sentries notice you, when a silent
 * takedown is allowed, and where viewpoints and hay carts work. Pure maths,
 * shared by the game and the tests.
 */

/** A sentry sees this far in daylight (metres) inside its view cone. */
export const SIGHT_RANGE = 28;
/** Half-angle of the view cone (cos 65°). */
export const FOV_COS = Math.cos((65 * Math.PI) / 180);
/** Footsteps are heard this close behind; crouching halves it. */
export const HEAR_RADIUS = 4.5;
/** Sprinting is heard this far away. */
export const SPRINT_HEAR = 12;
/** Awareness drains this much per second once nothing is seen. */
export const ALERT_DECAY = 0.28;
/** A hunter gives up after this many seconds without seeing you. */
export const LOSE_TIME = 7;
/** A sentry that spots you shouts for every sentry this close. */
export const ALARM_RADIUS = 18;
/** Melee reach of a silent takedown. */
export const TAKEDOWN_RANGE = 2.4;
/** From behind = more than this angle from the enemy's facing (cos 110°). */
export const BEHIND_COS = Math.cos((110 * Math.PI) / 180);
/** Air assassination: fall onto a Yaksha from this height window (m). */
export const AIR_ASSASSIN = { minAbove: 0.8, maxAbove: 9, reach: 2.6, minFall: 2.5 } as const;
/** Standing this close to a viewpoint summit lets you synchronise. */
export const SYNC_REACH = { xz: 2.6, y: 1.8 } as const;
/** Landing this close to a hay cart turns any fall into a leap of faith. */
export const HAY_REACH = 1.9;

export interface Seen {
  /** Distance to the target (m). */
  dist: number;
  /** cos of the angle between the sentry's facing and the target. */
  facingCos: number;
  crouch: boolean;
  sprint: boolean;
  /** 0 = hidden (hay, crowd), 1 = in plain sight. */
  vis: number;
  /** 0 day … 1 deep night. */
  night: number;
  /** Line of sight is clear. */
  los: boolean;
  /** Weather sight limit (mist). */
  maxSight: number;
}

/** Awareness gained per second (0 = not noticed). Reaching 1 means spotted. */
export function detectRate(s: Seen): number {
  if (s.vis <= 0) return 0;
  const hear = s.sprint ? SPRINT_HEAR : HEAR_RADIUS * (s.crouch ? 0.5 : 1);
  let rate = 0;
  if (s.dist < hear) rate = 2.5 * (1 - s.dist / hear) + 0.8;
  const range = Math.min(s.maxSight, SIGHT_RANGE * (s.crouch ? 0.6 : 1) * (1 - 0.45 * s.night)) * Math.min(1, 0.35 + s.vis);
  if (s.los && s.facingCos > FOV_COS && s.dist < range) {
    // Closer and more central = faster.
    const centre = (s.facingCos - FOV_COS) / (1 - FOV_COS);
    rate = Math.max(rate, (0.4 + 2.6 * (1 - s.dist / range)) * (0.6 + 0.4 * centre) * (s.sprint ? 1.4 : 1));
  }
  return rate * Math.max(0.15, s.vis);
}

/** cos of the angle between a facing yaw and the direction from (ax, az) to (bx, bz). */
export function facingCos(yaw: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) return 1;
  return (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d;
}

/** A ground takedown: close, and either unaware of you or struck from behind. */
export function canTakedown(enemyYaw: number, ex: number, ez: number, px: number, pz: number, aware: boolean, boss: boolean): boolean {
  if (boss) return false;
  const d = Math.hypot(px - ex, pz - ez);
  if (d > TAKEDOWN_RANGE) return false;
  return !aware || facingCos(enemyYaw, ex, ez, px, pz) < BEHIND_COS;
}

/** An air assassination: falling onto a Yaksha from above. */
export function canAirAssassinate(dx: number, dz: number, above: number, fallSpeed: number, boss: boolean): boolean {
  if (boss) return false;
  return Math.hypot(dx, dz) < AIR_ASSASSIN.reach && above > AIR_ASSASSIN.minAbove && above < AIR_ASSASSIN.maxAbove && fallSpeed > AIR_ASSASSIN.minFall;
}

/** Hidden while buried in a hay cart (crouching or freshly landed in it). */
export function inHay(px: number, py: number, pz: number, hay: readonly { x: number; y: number; z: number }[]): boolean {
  return hay.some((h) => Math.hypot(px - h.x, pz - h.z) < 1.3 && py < h.y + 0.2 && py > h.y - 2.2);
}

/** A landing that ends in a hay cart (any height). */
export function hayLanding(px: number, py: number, pz: number, hay: readonly { x: number; y: number; z: number }[]): boolean {
  return hay.some((h) => Math.hypot(px - h.x, pz - h.z) < HAY_REACH && Math.abs(py - h.y) < 2.4);
}
