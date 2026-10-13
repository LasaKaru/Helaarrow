/**
 * Game rules and tuning values. Data-only so designers (and tests) can reason
 * about balance without touching rendering code.
 */
import { inkById } from './inks';

export const ARROW_GRAVITY = 9.81 * 0.55;
export const ARROW_MIN_SPEED = 38;
export const ARROW_MAX_SPEED = 92;
export const DRAW_TIME = 0.45; // seconds to full draw
export const PERFECT_WINDOW = 0.35; // seconds after full draw
export const TREMOR_AFTER = 2.2; // seconds after full draw before strong sway
export const MIN_DRAW_TO_FIRE = 0.18;

export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_STAMINA = 100;
export const PLAYER_MAX_INK = 100;
export const INK_REGEN = 3.5; // per second

export enum EnemyKind {
  Grunt = 0,
  Brute = 1,
  Thrower = 2,
  Warden = 3,
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  scale: number;
  walkSpeed: number;
  runSpeed: number;
  reach: number;
  damage: number;
  windup: number;
  strike: number;
  recover: number;
  /** Shows a permanent health bar (elites). */
  elite: boolean;
  /** Loot cubes dropped on death. */
  loot: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  [EnemyKind.Grunt]: {
    kind: EnemyKind.Grunt, name: 'Yakka', hp: 100, scale: 1.0, walkSpeed: 2.6, runSpeed: 4.6,
    reach: 2.5, damage: 14, windup: 0.62, strike: 0.22, recover: 0.75, elite: false, loot: 4,
  },
  [EnemyKind.Brute]: {
    kind: EnemyKind.Brute, name: 'Club Brute', hp: 520, scale: 1.55, walkSpeed: 2.2, runSpeed: 3.6,
    reach: 3.8, damage: 26, windup: 0.95, strike: 0.3, recover: 1.1, elite: true, loot: 10,
  },
  [EnemyKind.Thrower]: {
    kind: EnemyKind.Thrower, name: 'Stone Thrower', hp: 80, scale: 0.95, walkSpeed: 2.8, runSpeed: 4.2,
    reach: 30, damage: 12, windup: 0.9, strike: 0.2, recover: 1.4, elite: false, loot: 5,
  },
  [EnemyKind.Warden]: {
    kind: EnemyKind.Warden, name: 'Maha Kola, Zone Warden', hp: 3800, scale: 2.6, walkSpeed: 2.0, runSpeed: 3.4,
    reach: 6.5, damage: 34, windup: 1.1, strike: 0.35, recover: 1.0, elite: true, loot: 40,
  },
};

export interface DamageInput {
  ink: number;
  draw: number; // 0..1
  perfect: boolean;
  head: boolean;
  /** Critical hit (rolled by the shooter, see BASE_CRIT). */
  crit?: boolean;
}

/** Damage multipliers (tuned so a full-draw body shot takes half a grunt and a headshot banishes it). */
export const HEADSHOT_MUL = 2.5;
export const PERFECT_MUL = 1.75;
export const CRIT_MUL = 1.8;
/** Chance any hit is critical before skills and gear. */
export const BASE_CRIT = 0.1;
/** Largest single hit the host accepts from another player (matches the protocol cap). */
export const MAX_HIT = 3000;

/** Damage for a direct arrow hit. */
export function arrowDamage(d: DamageInput): number {
  const base = inkById(d.ink).baseDamage;
  const draw = 0.5 + 0.5 * Math.min(1, Math.max(0, d.draw));
  const zone = d.head ? HEADSHOT_MUL : 1.0;
  const perfect = d.perfect ? PERFECT_MUL : 1.0;
  const crit = d.crit ? CRIT_MUL : 1.0;
  return Math.round(base * draw * zone * perfect * crit);
}

export function arrowSpeed(draw: number): number {
  const t = Math.min(1, Math.max(0, draw));
  return ARROW_MIN_SPEED + (ARROW_MAX_SPEED - ARROW_MIN_SPEED) * t * t;
}

/**
 * Solve the low-arc launch angle needed to hit a target `dx` metres away
 * horizontally and `dy` metres higher, at `speed` with gravity `g`.
 * Returns the elevation angle in radians, or null when out of range.
 */
export function solveLaunchAngle(dx: number, dy: number, speed: number, g = ARROW_GRAVITY): number | null {
  const v2 = speed * speed;
  const disc = v2 * v2 - g * (g * dx * dx + 2 * dy * v2);
  if (disc < 0 || dx <= 1e-6) return null;
  return Math.atan2(v2 - Math.sqrt(disc), g * dx);
}

export interface WavePlan {
  grunts: number;
  throwers: number;
  brutes: number;
}

/** Wave composition for a banner siege, scaled for co-op party size. */
export function wavePlan(wave: number, players: number, siteIndex = 0): WavePlan {
  const scale = 1 + 0.6 * Math.max(0, players - 1);
  const base = 3 + wave * 2 + siteIndex;
  return {
    grunts: Math.round(base * scale),
    throwers: wave >= 1 ? Math.round((wave + siteIndex * 0.5) * scale) : 0,
    brutes: wave >= 2 ? Math.max(1, Math.round((siteIndex >= 1 ? 1.5 : 1) * scale - 0.2)) : 0,
  };
}

export const WAVES_PER_SITE = 3;
