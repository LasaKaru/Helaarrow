/**
 * Combat feel (P2): how each weapon lands. A short freeze on the hit (longer
 * for heavy blows, kills and headshots), a camera kick, a shake and a
 * controller rumble shaped to the weapon: the bow's sharp snap, the gada's
 * deep thud, the chakram's buzz. Also which way the camera is knocked when
 * the player is hit, how a Yaksha dies, and how a stuck arrow quivers.
 */
import type { WeaponId } from './weapons';

/** A rumble: motor strengths (0..1) and length, repeated `pulses` times with `gap` ms between. */
export interface RumblePattern {
  strong: number;
  weak: number;
  ms: number;
  pulses?: number;
  gap?: number;
}

export interface WeaponFeel {
  /** Freeze on a normal hit, a heavy hit, and extra on a kill (seconds). */
  stop: number;
  heavyStop: number;
  killStop: number;
  /** Camera kick (radians of pitch) and shake (trauma) on a hit. */
  kick: number;
  shake: number;
  rumble: RumblePattern;
  heavyRumble: RumblePattern;
}

export const FEEL: Record<WeaponId, WeaponFeel> = {
  // Sharp and light: the string's snap, a crisp tick on the hit.
  bow: { stop: 0.03, heavyStop: 0.06, killStop: 0.04, kick: 0.006, shake: 0.04, rumble: { strong: 0.15, weak: 0.55, ms: 45 }, heavyRumble: { strong: 0.5, weak: 0.8, ms: 70 } },
  // Kastane sabre: quick cuts, a bright double tap.
  kastane: { stop: 0.035, heavyStop: 0.08, killStop: 0.05, kick: 0.01, shake: 0.08, rumble: { strong: 0.25, weak: 0.6, ms: 40, pulses: 2, gap: 30 }, heavyRumble: { strong: 0.6, weak: 0.7, ms: 90 } },
  // Katana: a clean, slightly longer bite.
  katana: { stop: 0.045, heavyStop: 0.1, killStop: 0.06, kick: 0.012, shake: 0.08, rumble: { strong: 0.3, weak: 0.7, ms: 55 }, heavyRumble: { strong: 0.65, weak: 0.8, ms: 110 } },
  // Vel spear: a thrust that drives in, felt deep.
  vel: { stop: 0.05, heavyStop: 0.1, killStop: 0.05, kick: 0.016, shake: 0.12, rumble: { strong: 0.55, weak: 0.35, ms: 70 }, heavyRumble: { strong: 0.85, weak: 0.4, ms: 130 } },
  // Woldo glaive: a heavy sweep.
  woldo: { stop: 0.055, heavyStop: 0.11, killStop: 0.06, kick: 0.018, shake: 0.14, rumble: { strong: 0.6, weak: 0.4, ms: 80 }, heavyRumble: { strong: 0.9, weak: 0.45, ms: 150 } },
  // Gada mace: the heaviest thud in the game.
  gada: { stop: 0.07, heavyStop: 0.14, killStop: 0.07, kick: 0.028, shake: 0.22, rumble: { strong: 0.85, weak: 0.25, ms: 110 }, heavyRumble: { strong: 1, weak: 0.3, ms: 200 } },
  // Chakram: a spinning blade that buzzes through.
  chakram: { stop: 0.025, heavyStop: 0.05, killStop: 0.03, kick: 0.006, shake: 0.05, rumble: { strong: 0.1, weak: 0.5, ms: 25, pulses: 4, gap: 18 }, heavyRumble: { strong: 0.3, weak: 0.7, ms: 30, pulses: 5, gap: 18 } },
  // Shuriken: tiny, rapid ticks.
  shuriken: { stop: 0.02, heavyStop: 0.04, killStop: 0.03, kick: 0.004, shake: 0.03, rumble: { strong: 0.05, weak: 0.45, ms: 25, pulses: 2, gap: 20 }, heavyRumble: { strong: 0.2, weak: 0.6, ms: 35, pulses: 3, gap: 20 } },
};

export interface HitFeel {
  stop: number;
  kick: number;
  shake: number;
  rumble: RumblePattern;
}

/** How a hit with `weapon` should feel. Kills and headshots hold the freeze a beat longer. */
export function hitFeel(weapon: WeaponId, o: { heavy?: boolean; kill?: boolean; head?: boolean; perfect?: boolean }): HitFeel {
  const f = FEEL[weapon] ?? FEEL.bow;
  const big = !!(o.heavy || o.perfect);
  let stop = big ? f.heavyStop : f.stop;
  if (o.kill) stop += f.killStop;
  if (o.head) stop += 0.02;
  const r = big || o.kill ? f.heavyRumble : f.rumble;
  return {
    stop: Math.min(0.2, stop),
    kick: f.kick * (big ? 1.6 : 1) * (o.kill ? 1.3 : 1),
    shake: f.shake * (big ? 1.5 : 1) + (o.kill ? 0.05 : 0),
    rumble: o.kill ? { ...r, strong: Math.min(1, r.strong * 1.2) } : r,
  };
}

/**
 * The camera is knocked away from a blow: `side` is where it came from
 * relative to the view (−1 left … 1 right), `front` 1 straight ahead … −1
 * behind. Returns pitch and yaw kicks in radians.
 */
export function hurtKick(side: number, front: number, damage01: number): { pitch: number; yaw: number } {
  const k = 0.02 + Math.min(1, Math.max(0, damage01)) * 0.05;
  return { pitch: k * (0.4 + Math.max(0, front) * 0.6), yaw: -side * k * 1.2 };
}

export type DeathStyle = 'clip' | 'topple' | 'crumple' | 'snap' | 'launch';

/**
 * How a Yaksha dies: a headshot snaps the head back, a heavy blow launches
 * the body, and the rest vary by the body's own seed between an authored
 * death, a topple and a crumple to the knees.
 */
export function deathStyle(o: { head: boolean; power: number; seed: number; pinned?: boolean }): DeathStyle {
  if (o.pinned) return 'topple';
  if (o.head) return 'snap';
  if (o.power >= 0.75) return 'launch';
  const r = ((o.seed % 1) + 1) % 1;
  return r < 0.5 ? 'clip' : r < 0.75 ? 'crumple' : 'topple';
}

/** A stuck arrow's quiver: a fast, quickly fading swing (radians) `t` seconds after it hits. */
export function wobble(t: number, strength = 1): number {
  if (t < 0 || t > 0.8) return 0;
  return Math.sin(t * 52) * Math.exp(-t * 7) * 0.12 * strength;
}

/** Play a rumble pattern: calls `pulse` for each pulse at its offset (ms). */
export function rumbleSchedule(p: RumblePattern): { at: number; strong: number; weak: number; ms: number }[] {
  const n = Math.max(1, p.pulses ?? 1);
  const out: { at: number; strong: number; weak: number; ms: number }[] = [];
  for (let i = 0; i < n; i++) out.push({ at: i * (p.ms + (p.gap ?? 0)), strong: p.strong * (1 - i * 0.12), weak: p.weak, ms: p.ms });
  return out;
}

/** The camera follows a swing a little: slashes pull sideways, overheads and slams dip it. */
export function swingKick(style: string, heavy: boolean): { pitch: number; yaw: number } {
  const k = heavy ? 1.6 : 1;
  switch (style) {
    case 'slash': return { pitch: 0, yaw: 0.012 * k };
    case 'backslash': return { pitch: 0, yaw: -0.012 * k };
    case 'overhead': return { pitch: -0.018 * k, yaw: 0 };
    case 'slam': return { pitch: -0.03 * k, yaw: 0 };
    case 'thrust': return { pitch: 0.006 * k, yaw: 0 };
    case 'spin': return { pitch: 0, yaw: 0.02 * k };
    default: return { pitch: 0, yaw: 0 };
  }
}
