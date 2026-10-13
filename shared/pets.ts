/**
 * Companion pets (README §15.4). A pet follows its owner, sits when you
 * stop, plays with townsfolk, growls at Yakshas it can smell (marking them
 * on the minimap) and can be patted. Purely cosmetic in combat; synced to
 * co-op partners through the player look.
 */

export type PetId = 'none' | 'dog' | 'cat' | 'mongoose' | 'peacock' | 'calf';

export interface PetDef {
  id: PetId;
  name: string;
  icon: string;
  text: string;
  /** Unlock rule shown in the wardrobe; null = free. */
  unlock: { stat: 'saved' | 'sync' | 'assassinate' | 'level' | 'chapter'; goal: number; text: string } | null;
  /** Follow distance and top speed (m, m/s). */
  follow: number;
  speed: number;
  /** Sniffs out Yakshas within this many metres (0 = no). */
  sense: number;
}

export const PETS: Record<PetId, PetDef> = {
  none: { id: 'none', name: 'No companion', icon: '—', text: 'Travel alone.', unlock: null, follow: 0, speed: 0, sense: 0 },
  dog: { id: 'dog', name: 'Bandit the dog', icon: '🐕', text: 'A loyal street dog. Growls at hidden Yakshas and marks them on your map.', unlock: null, follow: 2.4, speed: 9.5, sense: 30 },
  cat: { id: 'cat', name: 'Saffron the cat', icon: '🐈', text: 'Sits on walls, judges everyone. Quietly spots Yakshas close by.', unlock: null, follow: 2.0, speed: 8.5, sense: 16 },
  mongoose: { id: 'mongoose', name: 'Kiri the mongoose', icon: '🦦', text: 'Fearless and fast. Senses Yakshas from far away.', unlock: { stat: 'saved', goal: 10, text: 'Save 10 townsfolk' }, follow: 1.8, speed: 10, sense: 40 },
  peacock: { id: 'peacock', name: 'Mayura the peacock', icon: '🦚', text: 'Struts behind you and fans its tail when you win a fight.', unlock: { stat: 'sync', goal: 2, text: 'Synchronise 2 viewpoints' }, follow: 2.4, speed: 7.5, sense: 0 },
  calf: { id: 'calf', name: 'Pochi the elephant calf', icon: '🐘', text: 'A baby tusker who trumpets at danger. Big ears, bigger heart.', unlock: { stat: 'chapter', goal: 12, text: 'Reach chapter 12 of the story' }, follow: 3.2, speed: 7, sense: 24 },
};

export const PET_IDS = Object.keys(PETS) as PetId[];

export function isPetId(v: unknown): v is PetId {
  return typeof v === 'string' && (PET_IDS as string[]).includes(v);
}

/** Is a pet unlocked for these lifetime stats? */
export function petUnlocked(id: PetId, stats: Partial<Record<string, number>>): boolean {
  const u = PETS[id].unlock;
  return !u || (stats[u.stat] ?? 0) >= u.goal;
}

/**
 * Where a following pet wants to be: behind and to the side of its owner.
 * Returns the goal point and whether it should run.
 */
export function followGoal(ownerX: number, ownerZ: number, ownerYaw: number, petX: number, petZ: number, follow: number, side: number): { x: number; z: number; run: boolean; dist: number } {
  const bx = ownerX - Math.sin(ownerYaw) * follow + Math.cos(ownerYaw) * side * 0.9;
  const bz = ownerZ - Math.cos(ownerYaw) * follow - Math.sin(ownerYaw) * side * 0.9;
  const dist = Math.hypot(bx - petX, bz - petZ);
  return { x: bx, z: bz, run: dist > follow * 2.2, dist };
}

/** A pet this far behind teleports to its owner (fast travel, vehicles). */
export const PET_CATCHUP = 45;
