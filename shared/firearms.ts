/**
 * A gun for the hero (W3). In the bow's place you can carry a musket or a
 * pistol. Hold to shoulder it (far quicker than drawing a bow), release to
 * fire a lead ball that flies fast and flat, carries your ink like an arrow
 * and hits harder. Then it is empty: press reload, or press fire again, and
 * the ramrod goes down the barrel before you can shoot again.
 *
 * Pure rules shared by the game and tests.
 */
export type GunId = 'musket' | 'pistol';
export type RangedWeapon = 'bow' | GunId;

export interface GunDef {
  id: GunId;
  name: string;
  icon: string;
  /** Shots before a reload. */
  rounds: number;
  /** Seconds to shoulder (the "draw"), and to reload from empty. */
  ready: number;
  reload: number;
  /** Muzzle speed (m/s; an arrow at full draw flies about 42). */
  speed: number;
  /** Damage against an arrow at full draw with the same ink. */
  damage: number;
  /** Camera kick and shake, and puffs of powder smoke. */
  kick: number;
  shake: number;
  smoke: number;
  /** The gun's length against a musket's (the pistol is short). */
  length: number;
}

export const GUNS: Record<GunId, GunDef> = {
  musket: { id: 'musket', name: 'Musket', icon: '🔫', rounds: 1, ready: 0.35, reload: 2.6, speed: 95, damage: 1.9, kick: 0.09, shake: 0.2, smoke: 10, length: 1 },
  pistol: { id: 'pistol', name: 'Pistol', icon: '🔫', rounds: 2, ready: 0.18, reload: 1.7, speed: 78, damage: 1.25, kick: 0.05, shake: 0.1, smoke: 6, length: 0.45 },
};

export const RANGED: RangedWeapon[] = ['bow', 'musket', 'pistol'];

export function isRanged(v: unknown): v is RangedWeapon {
  return typeof v === 'string' && (RANGED as string[]).includes(v);
}

export function isGunTag(tag: string): tag is GunId {
  return tag === 'musket' || tag === 'pistol';
}

/**
 * The ball's launch velocity: straight at the aim point at the gun's speed, lifted just enough
 * that gravity brings it down onto the point (a near-flat line, unlike an arrow's arc).
 */
export function gunVelocity(o: { x: number; y: number; z: number }, aim: { x: number; y: number; z: number }, speed: number, gravity: number): [number, number, number] {
  const dx = aim.x - o.x, dy = aim.y - o.y, dz = aim.z - o.z;
  const d = Math.max(0.01, Math.hypot(dx, dy, dz));
  const t = d / speed;
  return [(dx / d) * speed, (dy / d) * speed + 0.5 * gravity * t, (dz / d) * speed];
}

/** Text the guns show (translated with the content). */
export const GUN_TEXT = [
  'Musket', 'Pistol', 'Ranged weapon', 'Ink bow', 'Reload the gun', 'Reloading…', 'Empty — reload!',
] as const;
