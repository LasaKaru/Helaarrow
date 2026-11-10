/**
 * Warden set pieces (D2). Every Warden fight is three acts: each phase
 * exposes a different weak point, the arena itself turns against you from
 * phase two (a closing ring of fire, a flood of ink, a gale, a fall of
 * darkness), and at the very end the Warden kneels — finish it with a
 * headshot or a blade for a cinematic kill, or it rises again. Pure rules;
 * src/ai/Boss.ts runs them and the game shows them.
 */
import { ZoneId } from './terrain';

export type WeakPoint = 'head' | 'back' | 'core';
export type ArenaEvent = 'ring' | 'flood' | 'gale' | 'dark';

export interface SetPiece {
  /** Weak point in phases one, two and three. */
  weak: [WeakPoint, WeakPoint, WeakPoint];
  /** What the arena does in phases two and three. */
  arena: [ArenaEvent, ArenaEvent];
  /** The line over the finishing blow. */
  finale: string;
}

export const SET_PIECES: Record<ZoneId, SetPiece> = {
  [ZoneId.Meadows]: { weak: ['head', 'back', 'core'], arena: ['flood', 'ring'], finale: 'The bone crown cracks, and Maha Kola falls into the ink he came from.' },
  [ZoneId.Lanka]: { weak: ['head', 'core', 'back'], arena: ['ring', 'gale'], finale: 'The Lion Gate’s fangs break. Mahasona goes down roaring.' },
  [ZoneId.Wonders]: { weak: ['back', 'head', 'core'], arena: ['ring', 'flood'], finale: 'The Ash Gladiator drops his spear, and the arena cheers for you.' },
  [ZoneId.Highlands]: { weak: ['head', 'back', 'core'], arena: ['gale', 'dark'], finale: 'The winter breaks, and the Cailleach melts into the heather.' },
  [ZoneId.Yamato]: { weak: ['head', 'core', 'back'], arena: ['gale', 'ring'], finale: 'Ō-Tengu’s wings fold. The storm goes quiet over the Field of Swords.' },
  [ZoneId.Joseon]: { weak: ['core', 'back', 'head'], arena: ['ring', 'flood'], finale: 'The iron in Bulgasari cools, and the beast lies down.' },
  [ZoneId.Anuradhapura]: { weak: ['head', 'back', 'core'], arena: ['flood', 'dark'], finale: 'The hundred faces close. Riri Yaka sinks into the red dust.' },
  [ZoneId.SilkRoad]: { weak: ['back', 'head', 'core'], arena: ['gale', 'ring'], finale: 'The fire goes out of Azhdaha, and the Singing Sands fall silent.' },
  [ZoneId.Angkor]: { weak: ['head', 'core', 'back'], arena: ['dark', 'flood'], finale: 'Kala Rahu chokes on the sun, and the light pours back.' },
  [ZoneId.Himalaya]: { weak: ['head', 'back', 'core'], arena: ['gale', 'dark'], finale: 'The Migoi slumps into the snow, and the avalanche stops.' },
  [ZoneId.Margin]: { weak: ['core', 'head', 'back'], arena: ['flood', 'ring'], finale: 'The Blot dries to nothing on the Blank Page.' },
  [ZoneId.Bagan]: { weak: ['head', 'back', 'core'], arena: ['ring', 'flood'], finale: 'Bilu Ma’s crown rolls across the temple floor.' },
  [ZoneId.Lankapura]: { weak: ['head', 'core', 'back'], arena: ['dark', 'ring'], finale: 'Nine faces fade. Only the king’s own looks back, at peace.' },
  [ZoneId.Kandy]: { weak: ['back', 'head', 'core'], arena: ['dark', 'flood'], finale: 'The stolen lanterns spill out of the Lamp-Eater, and the glade is lit again.' },
  [ZoneId.China]: { weak: ['head', 'back', 'core'], arena: ['ring', 'gale'], finale: 'The last string of firecrackers bursts, and Nian flees from the red into the old year.' },
  [ZoneId.Rus]: { weak: ['core', 'head', 'back'], arena: ['ring', 'flood'], finale: 'The needle snaps, and Koschei the Deathless crumbles into a heap of rusted armour and dry leaves.' },
  [ZoneId.Amazon]: { weak: ['head', 'back', 'core'], arena: ['flood', 'ring'], finale: 'Boiúna lets go of the stolen colours, and they run back up the river into the forest like a flood going home.' },
  [ZoneId.Rhine]: { weak: ['head', 'core', 'back'], arena: ['flood', 'ring'], finale: 'The Lorelei’s song breaks off in the middle of a note, and every colour she sang out of the land comes rushing back up the river like spring.' },
  [ZoneId.Anatolia]: { weak: ['head', 'back', 'core'], arena: ['ring', 'flood'], finale: 'Tepegöz’s great eye closes at last, and every colour he swallowed spills out of him across the plateau like spring flowers after rain.' },
  [ZoneId.Poland]: { weak: ['core', 'head', 'back'], arena: ['ring', 'dark'], finale: 'Smok Wawelski gives one last smoky cough and sinks into the meadow, and the colours he swallowed pour out of the Dragon’s Den and run down to the Vistula.' },
  [ZoneId.France]: { weak: ['head', 'back', 'core'], arena: ['dark', 'ring'], finale: 'The Beast of the Gévaudan gives one long howl that turns into the wind in the pines, and is gone — and the colours it carried off come running back down the hills like hounds called home.' },
  [ZoneId.Mexico]: { weak: ['back', 'core', 'head'], arena: ['flood', 'dark'], finale: 'Cipactli rolls over in the court with a groan like the lake draining, and from its open jaws the swallowed sun climbs up into the sky again, gold and slow and enormous.' },
  [ZoneId.Ayutthaya]: { weak: ['head', 'core', 'back'], arena: ['flood', 'gale'], finale: 'Thuồng Luồng sinks in the cove with a sound like the tide going out of the whole bay at once, and the dragon’s pearl rolls out of its coils onto the sand, glowing again, as green as the water.' },
  [ZoneId.Nile]: { weak: ['head', 'back', 'core'], arena: ['gale', 'dark'], finale: 'Ammit sinks onto the floor of the valley with a sound like a tomb door closing, and out of her open jaws the names come pouring, gold and blue, and fly back up the cliffs to the walls they were eaten from.' },
  [ZoneId.Yala]: { weak: ['head', 'core', 'back'], arena: ['flood', 'gale'], finale: 'The salt crust shatters, and the sea comes home to the shore.' },
};

export function setPieceFor(zone: number): SetPiece {
  return SET_PIECES[zone as ZoneId] ?? SET_PIECES[ZoneId.Meadows];
}

/** The fight's phase for a share of health left (matches the BossDirector). */
export function phaseOf(hp01: number): 1 | 2 | 3 {
  return hp01 < 0.33 ? 3 : hp01 < 0.66 ? 2 : 1;
}

export function weakPointFor(zone: number, phase: number): WeakPoint {
  return setPieceFor(zone).weak[Math.min(2, Math.max(0, phase - 1))];
}

/** The arena's turn in a phase (none in phase one). */
export function arenaFor(zone: number, phase: number): ArenaEvent | null {
  return phase >= 2 ? setPieceFor(zone).arena[Math.min(1, phase - 2)] : null;
}

export interface BossHit {
  head: boolean;
  /** The blow came from behind the Warden. */
  fromBehind: boolean;
  /** The Warden is spent after a big attack (its heart shows). */
  exposed: boolean;
}

/** Damage multiplier for a hit against this phase's weak point. */
export function weakMultiplier(w: WeakPoint, h: BossHit): number {
  switch (w) {
    case 'head': return h.head ? 1.6 : 0.75;
    case 'back': return h.fromBehind ? 2 : 0.65;
    case 'core': return h.exposed ? 2.5 : 0.6;
  }
}

/** Below this share of health the Warden kneels for the finishing blow. */
export const FINISH_AT = 0.06;
/** Seconds you have to land it. */
export const FINISH_WINDOW = 7;
/** If you don't, it rises with this much health back. */
export const FINISH_RECOVER = 0.12;
/** Seconds the heart shows after each big attack in the core phase. */
export const EXPOSED_TIME = 2.6;

/** What lands the finishing blow: a headshot, or a blade (melee, ink 9). */
export function finisherLands(head: boolean, ink: number): boolean {
  return head || ink === 9;
}

/** The closing ring of fire: radius over time, from the arena's edge in to a duelling circle. */
export function ringRadius(t: number): number {
  return Math.max(16, 34 - t * 1.5);
}

export const WEAK_TEXT: Record<WeakPoint, string> = {
  head: 'Weak point: its head — aim high',
  back: 'Weak point: the crack in its back — get behind it',
  core: 'Weak point: its ink heart — strike when it is spent after a big attack',
};

export const ARENA_TEXT: Record<ArenaEvent, string> = {
  ring: 'A ring of fire closes in — stay close to the Warden',
  flood: 'Ink floods the arena — keep to the dry ground',
  gale: 'A gale howls across the arena — aim into the wind',
  dark: 'Darkness falls — only its weak point glows',
};
