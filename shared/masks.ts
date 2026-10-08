/**
 * Sanni masks (README §11.2): Yaksha variants inspired by Sri Lankan Sanni
 * Yakuma masks, the eighteen demons of illness in the traditional healing
 * ritual. Each mask gives its wearer a trait; shooting the mask (headshots)
 * breaks it, staggering the Yaksha, removing the trait and leaving it
 * exposed to +50% damage.
 */
export type MaskTrait = 'swift' | 'fireproof' | 'tough' | 'unshakable' | 'deathburst' | 'healer';

export interface MaskDef {
  id: number;
  key: string;
  name: string;
  /** What the Sanni stands for in the ritual (lore). */
  lore: string;
  trait: MaskTrait;
  traitText: string;
  face: number;
  crown: number;
  accent: number;
}

export const MASKS: readonly MaskDef[] = [
  { id: 0, key: 'naga', name: 'Naga Sanni', lore: 'The cobra demon, crowned with a spread hood.', trait: 'swift', traitText: 'Moves 30% faster', face: 0x2f7a4a, crown: 0x1e4a30, accent: 0xf2c22e },
  { id: 1, key: 'gini', name: 'Gini Jala Sanni', lore: 'The demon of burning fever, wreathed in flame.', trait: 'fireproof', traitText: 'Crimson ink cannot burn it', face: 0xe0501a, crown: 0xf2a01e, accent: 0x7a0a0a },
  { id: 2, key: 'kora', name: 'Kora Sanni', lore: 'The demon of the lame, heavy-browed and slow to fall.', trait: 'tough', traitText: '60% more health', face: 0x8a5a3a, crown: 0x4a3020, accent: 0xe8e2d0 },
  { id: 3, key: 'bihiri', name: 'Bihiri Sanni', lore: 'The demon of deafness, ears sealed shut.', trait: 'unshakable', traitText: 'Cannot be stunned while masked', face: 0x3a5aa8, crown: 0x1e2e6a, accent: 0xe8e2d0 },
  { id: 4, key: 'maru', name: 'Maru Sanni', lore: 'The demon of death, pale as old bone.', trait: 'deathburst', traitText: 'Bursts into a shockwave when banished', face: 0xe8e2d0, crown: 0x111111, accent: 0xb5121b },
  { id: 5, key: 'deva', name: 'Deva Sanni', lore: 'The demon sent by the gods, gilded and serene.', trait: 'healer', traitText: 'Heals nearby Yakshas while masked', face: 0xe2a72e, crown: 0xf4e3a0, accent: 0xb5121b },
];

/** Mask hit points (headshot damage needed to break it), by enemy scale. */
export function maskHp(scale: number): number {
  return Math.round(45 * scale);
}

/** Pack mask state for snapshots: -1 none, else id * 2 + broken. */
export function packMask(id: number, broken: boolean): number {
  return id < 0 ? -1 : id * 2 + (broken ? 1 : 0);
}

export function unpackMask(v: number): { id: number; broken: boolean } {
  return v < 0 || !Number.isFinite(v) ? { id: -1, broken: false } : { id: Math.floor(v / 2) % MASKS.length, broken: v % 2 === 1 };
}
