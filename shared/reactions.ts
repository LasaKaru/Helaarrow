/**
 * Ink combo reactions (README §7.5). Inks leave marks on a Yaksha:
 * Crimson sets it Burning, Azure leaves it Soaked, Dream plants a Seed.
 * Hitting a marked Yaksha with a different ink sets off a reaction and
 * consumes the mark. Bone (plain ink) cashes in any mark on one target.
 * Rain soaks every Yaksha, so Crimson turns to steam in a downpour.
 */
export type Mark = 'burn' | 'soak' | 'seed';

export interface ReactionDef {
  id: number;
  key: string;
  name: string;
  color: number;
  /** HUD colour (CSS). */
  css: string;
  text: string;
}

export const REACTIONS: readonly ReactionDef[] = [
  { id: 0, key: 'steam', name: 'Steam Burst', color: 0xdfe6ea, css: '#7a8f9c', text: 'Fire meets water: a scalding cloud stuns everything nearby' },
  { id: 1, key: 'wildfire', name: 'Wildfire', color: 0xf06a1c, css: '#e0501a', text: 'Fire takes the seeds: flames leap to every Yaksha close by' },
  { id: 2, key: 'overgrowth', name: 'Overgrowth', color: 0x3f8a3a, css: '#2f7a3a', text: 'Water feeds the seeds: vines burst up and hold a crowd' },
  { id: 3, key: 'shatter', name: 'Shatter', color: 0x111111, css: '#111111', text: 'Bone through a burning Yaksha: double damage' },
  { id: 4, key: 'pinned', name: 'Pinned', color: 0x1e3bd6, css: '#1e3bd6', text: 'Bone through a soaked Yaksha: nailed to the spot' },
  { id: 5, key: 'thorns', name: 'Thornburst', color: 0xf2c22e, css: '#b58a12', text: 'Bone splits a seed: thorns burst outward' },
];

/** Ink ids (shared/inks.ts): 0 Bone, 1 Crimson, 2 Azure, 3 Dream. */
export function markFor(ink: number): Mark | null {
  return ink === 1 ? 'burn' : ink === 2 ? 'soak' : ink === 3 ? 'seed' : null;
}

export interface Marks {
  burn: boolean;
  soak: boolean;
  seed: boolean;
}

/**
 * Which reaction an ink hit sets off on a marked target, and which mark it
 * consumes. Null when nothing reacts (the hit just applies its own mark).
 */
export function react(ink: number, m: Marks): { reaction: ReactionDef; consumes: Mark } | null {
  const r = (key: string, consumes: Mark): { reaction: ReactionDef; consumes: Mark } => ({ reaction: REACTIONS.find((x) => x.key === key)!, consumes });
  switch (ink) {
    case 0:
      if (m.burn) return r('shatter', 'burn');
      if (m.seed) return r('thorns', 'seed');
      if (m.soak) return r('pinned', 'soak');
      return null;
    case 1:
      if (m.soak) return r('steam', 'soak');
      if (m.seed) return r('wildfire', 'seed');
      return null;
    case 2:
      if (m.burn) return r('steam', 'burn');
      if (m.seed) return r('overgrowth', 'seed');
      return null;
    case 3:
      if (m.burn) return r('wildfire', 'burn');
      if (m.soak) return r('overgrowth', 'soak');
      return null;
    default:
      return null;
  }
}

/** Seconds an ink mark lasts. */
export const MARK_TIME = 6;
/** Reactions chained within this window build the combo. */
export const COMBO_WINDOW = 4;
