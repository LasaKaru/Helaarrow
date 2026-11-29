/**
 * Companion pets (README §15.4). A pet follows its owner, sits when you
 * stop, plays with townsfolk, growls at Yakshas it can smell (marking them
 * on the minimap) and can be patted. The lion and the warhorse fight beside
 * you (PET_FIGHT); synced to co-op partners through the player look.
 */

export type PetId = 'none' | 'lion' | 'horse' | 'dog' | 'cat' | 'mongoose' | 'peacock' | 'calf';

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
  /** Fights your enemies: damage per blow and seconds between blows. */
  attack?: { dmg: number; every: number; verb: string };
}

export const PETS: Record<PetId, PetDef> = {
  none: { id: 'none', name: 'No companion', icon: '-', text: 'Travel alone.', unlock: null, follow: 0, speed: 0, sense: 0 },
  // The companions now (rigged models, src/characters/QuadBody.ts). The lion is also the hunting companion you raise.
  lion: { id: 'lion', name: 'Rakta the demon lion', icon: '🦁', text: 'A silver demon lion with a mane of red fire. Roars at hidden Yakshas and marks them on your map, and mauls the enemies that come near you.', unlock: null, follow: 3.0, speed: 11, sense: 35, attack: { dmg: 24, every: 1.2, verb: 'mauls' } },
  horse: { id: 'horse', name: 'Kalu the warhorse', icon: '🐎', text: 'A black warhorse in gilded barding who will not leave your side. Snorts when Yakshas are near and kicks the ones that come close.', unlock: null, follow: 3.6, speed: 13, sense: 22, attack: { dmg: 18, every: 1.5, verb: 'kicks' } },
  // The old companions, retired (no longer offered; a save that had one wakes with the lion).
  dog: { id: 'dog', name: 'Bandit the dog', icon: '🐕', text: 'A loyal street dog. Growls at hidden Yakshas and marks them on your map.', unlock: null, follow: 2.4, speed: 9.5, sense: 30 },
  cat: { id: 'cat', name: 'Saffron the cat', icon: '🐈', text: 'Sits on walls, judges everyone. Quietly spots Yakshas close by.', unlock: null, follow: 2.0, speed: 8.5, sense: 16 },
  mongoose: { id: 'mongoose', name: 'Kiri the mongoose', icon: '🦦', text: 'Fearless and fast. Senses Yakshas from far away.', unlock: { stat: 'saved', goal: 10, text: 'Save 10 townsfolk' }, follow: 1.8, speed: 10, sense: 40 },
  peacock: { id: 'peacock', name: 'Mayura the peacock', icon: '🦚', text: 'Struts behind you and fans its tail when you win a fight.', unlock: { stat: 'sync', goal: 2, text: 'Synchronise 2 viewpoints' }, follow: 2.4, speed: 7.5, sense: 0 },
  calf: { id: 'calf', name: 'Pochi the elephant calf', icon: '🐘', text: 'A baby tusker who trumpets at danger. Big ears, bigger heart.', unlock: { stat: 'chapter', goal: 12, text: 'Reach chapter 12 of the story' }, follow: 3.2, speed: 7, sense: 24 },
};

/** The companions on offer. */
export const PET_IDS: PetId[] = ['none', 'lion', 'horse'];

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

/**
 * A fighting companion goes for an enemy within `range` m of you (or of a spot it guards), strikes from
 * `reach` m, and breaks off to come back when you are more than `leash` m away.
 */
export const PET_FIGHT = { range: 14, reach: 2.2, leash: 24 } as const;

// --- Commands and outfits (README §15.4) --------------------------------------------------------

/** follow: trot after you; stay: guard this spot and growl at Yakshas; go: run to a spot, sniff and bark. */
export type PetCommand = 'follow' | 'stay' | 'go';

/** Sent pets run this far at most; their bark draws sentries within `bark` metres; they sniff `sniff` metres around the spot. */
export const PET_GO = { range: 30, bark: 11, sniff: 18, linger: 4, cooldown: 6 } as const;

export type PetOutfit = 'none' | 'bandana' | 'bell' | 'tartan' | 'garland' | 'bonnet' | 'crown';

export interface OutfitDef {
  id: PetOutfit;
  name: string;
  /** Neck pieces sit on the collar; head pieces on top of the head. */
  slot: 'neck' | 'head' | 'none';
  color: number;
  unlock: { stat: 'saved' | 'sync' | 'assassinate' | 'warden' | 'city' | 'festival'; goal: number; text: string } | null;
}

export const PET_OUTFITS: Record<PetOutfit, OutfitDef> = {
  none: { id: 'none', name: 'No outfit', slot: 'none', color: 0, unlock: null },
  bandana: { id: 'bandana', name: 'Red bandana', slot: 'neck', color: 0xb5121b, unlock: null },
  bell: { id: 'bell', name: 'Collar and bell', slot: 'neck', color: 0x1e3bd6, unlock: null },
  tartan: { id: 'tartan', name: 'Tartan scarf', slot: 'neck', color: 0x8a1a1a, unlock: { stat: 'city', goal: 4, text: 'Find all four secret cities' } },
  garland: { id: 'garland', name: 'Marigold garland', slot: 'neck', color: 0xf2a01e, unlock: { stat: 'festival', goal: 1, text: 'Join a festival' } },
  bonnet: { id: 'bonnet', name: 'Highland bonnet', slot: 'head', color: 0x1e4a2a, unlock: { stat: 'saved', goal: 25, text: 'Save 25 townsfolk' } },
  crown: { id: 'crown', name: 'Little gold crown', slot: 'head', color: 0xe2a72e, unlock: { stat: 'warden', goal: 4, text: 'Defeat all four Zone Wardens' } },
};

export const OUTFIT_IDS = Object.keys(PET_OUTFITS) as PetOutfit[];

export function isPetOutfit(v: unknown): v is PetOutfit {
  return typeof v === 'string' && (OUTFIT_IDS as string[]).includes(v);
}

export function outfitUnlocked(id: PetOutfit, stats: Partial<Record<string, number>>): boolean {
  const u = PET_OUTFITS[id].unlock;
  return !u || (stats[u.stat] ?? 0) >= u.goal;
}
