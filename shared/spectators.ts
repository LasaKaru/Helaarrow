/**
 * Crowd reactions (G5). People gather to watch: an arc of onlookers behind
 * the shooting line at archery contests, a ring at a safe distance round a
 * fight near a town or village. They cheer hits and kills (hopping with
 * their arms up), gasp when you are hurt, scatter when a Yaksha comes at
 * them, and drift home when it is over. When a city is saved its people
 * turn to cheer you, and the nearest come up to thank you with a bow.
 */
export const SPECTATE = {
  /** Most onlookers at once. */
  pool: 36,
  /** Onlookers at a fight and at an archery round (density 1, high quality). */
  fight: 14,
  archery: 18,
  /** A fight ring keeps this far from the archer (m). */
  ring: [20, 28] as [number, number],
  /** Archery onlookers stand this far behind the line. */
  arc: [6, 11] as [number, number],
  /** Onlookers walk in from this far away, and leave to it. */
  approach: 16,
  walk: 1.6,
  run: 4.4,
  /** How long a cheer, a gasp and a bow last (s). */
  cheer: 2.2,
  gasp: 1.2,
  bow: 2.6,
  /** Run from a Yaksha this close, this far. */
  panic: 12,
  flee: 14,
  /** A fight is on while a live Yaksha is this close to the archer; it is over after `calm` seconds without one. */
  fightRange: 32,
  calm: 5,
  /** Fights only draw a crowd this close to a city or village edge. */
  town: 35,
  /** Saving a city: everyone within `celebrate` m cheers, and this many come to thank you. */
  celebrate: 45,
  thankers: 5,
  thankAt: 2.6,
} as const;

export type Reaction = 'cheer' | 'gasp' | 'thank';

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A ring of places round a point, staggered in depth so nobody stands in a neat circle. */
export function ringSpots(cx: number, cz: number, n: number, r0: number, r1: number, seed = 0): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (hash(seed + i) - 0.5) * (Math.PI / n);
    const r = r0 + hash(seed + i * 7 + 3) * (r1 - r0);
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    out.push({ x, z, yaw: Math.atan2(cx - x, cz - z) });
  }
  return out;
}

/**
 * An arc of places behind a shooting line: `facing` is the way the archer
 * shoots; onlookers stand behind and to the sides (never in front), all
 * looking down the range.
 */
export function arcSpots(cx: number, cz: number, facing: number, n: number, r0: number, r1: number, seed = 0): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < n; i++) {
    // From 100° left of the shot round behind to 100° right.
    const k = n > 1 ? i / (n - 1) : 0.5;
    const a = facing + Math.PI + (k - 0.5) * (Math.PI * 2 * (160 / 360)) + (hash(seed + i) - 0.5) * 0.12;
    const r = r0 + hash(seed + i * 5 + 1) * (r1 - r0);
    out.push({ x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, yaw: facing + (hash(seed + i * 3) - 0.5) * 0.5 });
  }
  return out;
}

/** Hop height (m) and arm angle (radians, raised is negative) `t` seconds into a cheer. */
export function cheerPose(t: number, phase = 0): { hop: number; arms: number } {
  if (t < 0 || t > SPECTATE.cheer) return { hop: 0, arms: 0 };
  const fade = Math.min(1, (SPECTATE.cheer - t) / 0.4, t / 0.15);
  const bounce = Math.abs(Math.sin((t + phase) * 7.5));
  return { hop: bounce * 0.22 * fade, arms: -(2.3 + bounce * 0.5) * fade };
}

/** Bow depth (radians) `t` seconds into a thank-you. */
export function bowPose(t: number): number {
  if (t < 0 || t > SPECTATE.bow) return 0;
  const up = Math.min(1, t / 0.5), down = Math.min(1, (SPECTATE.bow - t) / 0.6);
  return 0.75 * Math.min(up, down);
}
