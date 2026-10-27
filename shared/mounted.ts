/**
 * Mounted combat (F27). From a horse or an elephant the rider can loose
 * arrows and strike with a blade or mace on whichever side the camera faces.
 * Arrows loosed at a gallop gain momentum damage; blade and mace strikes
 * swing wide and hit harder the faster the mount is moving.
 */
import type { Swing } from './weapons';

export const MOUNTED = {
  /** Mount speed (m/s) above which arrows count as loosed at a gallop. */
  gallop: 6,
  /** Arrow damage multiplier at a gallop. */
  arrowMomentum: 1.2,
  /** Seconds between mounted melee strikes. */
  cooldown: 0.7,
  /** Draw speed multiplier from the saddle (a little slower than on foot). */
  drawSlow: 0.85,
} as const;

/** The mounted melee strike: a wide sweep at the side of the mount. */
export const MOUNTED_SWING: Swing = {
  style: 'slash', dur: 0.45, hitAt: 0.5, reach: 3.2, arc: 70, mul: 1.1, lunge: 0, knock: 9, stun: 0.3, stamina: 8,
};

/** Can the rider of this mount fight from it? (A carriage driver has the reins in both hands; the Dandu Monara flies on a word.) */
export function canFightFrom(kind: string): boolean {
  return kind === 'horse' || kind === 'elephant' || kind === 'monara';
}

/** Damage multiplier for a mounted melee strike at `speed` m/s (up to +60%). */
export function chargeBonus(speed: number): number {
  return 1 + Math.min(0.6, Math.max(0, speed) / 20);
}
