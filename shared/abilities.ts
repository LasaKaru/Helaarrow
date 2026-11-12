/** Powers (README §7.5). Data shared by client and tests. */
export type AbilityId = 'rain' | 'decoy' | 'wall' | 'eagle' | 'swarm' | 'thunder' | 'step' | 'frost' | 'mend' | 'vortex';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  icon: string;
  cooldown: number;
  inkCost: number;
  description: string;
  /** Ultimate abilities charge from kills instead of a timer. */
  ultimate?: boolean;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  rain: { id: 'rain', name: 'Rain of Quills', icon: '☔', cooldown: 14, inkCost: 20, description: 'Call a storm of ink arrows onto the aimed spot.' },
  decoy: { id: 'decoy', name: 'Ink Decoy', icon: '👤', cooldown: 18, inkCost: 15, description: 'A paper double draws Yaksha attacks for 8 seconds.' },
  wall: { id: 'wall', name: 'Ink Wall', icon: '🧱', cooldown: 16, inkCost: 15, description: 'Paint a brush-stroke wall that blocks Yakshas for 9 seconds.' },
  eagle: { id: 'eagle', name: 'Eagle Eye', icon: '👁️', cooldown: 20, inkCost: 10, description: 'Mark every Yaksha nearby; marked foes take 25% more damage.' },
  swarm: { id: 'swarm', name: 'Crow Swarm', icon: '🐦', cooldown: 15, inkCost: 20, description: 'A flock of ink crows stuns and pecks foes in front of you.' },
  // New powers (W1).
  step: { id: 'step', name: 'Ink Step', icon: '💨', cooldown: 9, inkCost: 10, description: 'Vanish into a brush-stroke and reappear up to 14 metres ahead. Foes in the way are cut and staggered, and nothing can hurt you as you land.' },
  frost: { id: 'frost', name: 'Winter Brush', icon: '❄️', cooldown: 17, inkCost: 18, description: 'A fan of freezing ink: foes in front of you are frozen for 4 seconds, and the next blow shatters the ice for half as much damage again.' },
  mend: { id: 'mend', name: 'Mending Circle', icon: '🌿', cooldown: 24, inkCost: 22, description: 'Paint a circle of flowers at your feet that heals you and your friends while you stand in it, for 8 seconds.' },
  vortex: { id: 'vortex', name: 'Ink Vortex', icon: '🌀', cooldown: 18, inkCost: 20, description: 'A whirlpool of ink at the aimed spot drags foes together for 3 seconds, then bursts.' },
  thunder: { id: 'thunder', name: 'Thunder Sigil', icon: '⚡', cooldown: 0, inkCost: 0, ultimate: true, description: 'Ultimate: a lightning strike that devastates a wide area. Charges from kills.' },
};

export const DEFAULT_LOADOUT: AbilityId[] = ['rain', 'swarm', 'wall', 'thunder'];
export const ULT_KILLS = 12;

/** The new powers' numbers (W1). Reach, radius and duration grow with the Long Brush skill. */
export const POWER = {
  /** Ink Step: how far (m), how wide the cut along the path, its damage and stagger, and seconds of safety on landing. */
  step: { reach: 14, width: 1.7, damage: 45, stun: 1.2, safe: 0.7 },
  /** Winter Brush: range, half-angle of the fan (rad), freeze seconds, the frost's own damage, and the shatter multiplier. */
  frost: { range: 16, half: 0.7, freeze: 4, damage: 20, shatter: 1.5 },
  /** Mending Circle: radius, seconds, health per second. */
  mend: { radius: 6, lasts: 8, heal: 9 },
  /** Ink Vortex: radius, seconds, pull (m/s), how close it packs them, the burst's radius and damage, and casting range. */
  vortex: { radius: 10, lasts: 3, pull: 8, core: 1.4, burst: 5.5, damage: 70, range: 45 },
} as const;

/**
 * How far an Ink Step carries: march ahead in half-metre paces to `reach`, stopping before the
 * first pace that is blocked (a wall, a cliff face, deep water).
 */
export function stepReach(blocked: (d: number) => boolean, reach: number, pace = 0.5): number {
  let d = 0;
  while (d + pace <= reach + 1e-6) {
    if (blocked(d + pace)) break;
    d += pace;
  }
  return d;
}

/** Is a point within `width` of the path stepped from `a` to `b` (flat distance)? */
export function onStepPath(px: number, pz: number, ax: number, az: number, bx: number, bz: number, width: number): boolean {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  const t = len2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t)) <= width;
}

/** Is a foe inside the Winter Brush's fan (flat geometry; `yaw` is the caster's facing)? */
export function inFrostFan(px: number, pz: number, cx: number, cz: number, yaw: number, range: number, half: number = POWER.frost.half): boolean {
  const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d < 0.6) return true;
  return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d >= Math.cos(half);
}

/**
 * One step of the Ink Vortex's pull: toward the centre at `pull` m/s (weaker for the heavy),
 * never past the packed core. Returns the new flat position.
 */
export function vortexPull(px: number, pz: number, cx: number, cz: number, radius: number, pull: number, dt: number, core: number = POWER.vortex.core): [number, number] {
  const dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
  if (d > radius || d <= core) return [px, pz];
  const step = Math.min(d - core, pull * dt);
  return [px + (dx / d) * step, pz + (dz / d) * step];
}

/**
 * An effect event carries one spare number. Powers that need both a facing and a size pack them:
 * the whole part (in tens) is the size in hundredths, the rest is the facing in [0, 2π).
 */
export function packFacing(yaw: number, scale: number): number {
  const y = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.round(Math.max(0, Math.min(9, scale)) * 100) * 10 + y;
}

export function unpackFacing(c: number): { yaw: number; scale: number } {
  const n = Math.floor(c / 10);
  return { yaw: c - n * 10, scale: n / 100 };
}
