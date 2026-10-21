/**
 * Eastern enemy families (F26). Out east the Blot does not draw Yakshas from
 * Sri Lankan masks but from each land's own folk demons: oni in Yamato,
 * dokkaebi in Joseon, ghuls on the Silk Road, naga in the Khmer jungle and
 * migoi in the Himalaya. Each family has its own colours and head, its own
 * names for the grunt, brute and thrower, and one trait that changes how
 * the fight goes. Wardens keep their own look.
 */
import { ZoneId } from './terrain';
import { EnemyKind } from './rules';

export type FamilyTrait = 'rage' | 'blink' | 'hunger' | 'shed' | 'frostborn' | 'stonehide';
export type HeadStyle = 'horns' | 'one-horn' | 'ram' | 'hood' | 'wrap';

export interface FamilyDef {
  id: string;
  name: string;
  zone: ZoneId;
  /** Names for grunt, brute and thrower. */
  names: [string, string, string];
  /** Body and armour colours for grunt, brute and thrower. */
  looks: [[number, number], [number, number], [number, number]];
  head: HeadStyle;
  trait: FamilyTrait;
  traitText: string;
  lore: string;
}

export const FAMILIES: readonly FamilyDef[] = [
  {
    id: 'oni', name: 'Oni', zone: ZoneId.Yamato,
    names: ['Ao-oni', 'Aka-oni', 'Ki-oni'],
    looks: [[0x2a5fb0, 0xe0a82e], [0xc8201e, 0x2e2e33], [0xe2b23a, 0x6a4a2a]],
    head: 'horns', trait: 'rage', traitText: 'Enrages when badly hurt: 35% faster',
    lore: 'Blue, red and yellow ogres of the mountain passes, in tiger-skin and iron. Wound one and it only gets angrier.',
  },
  {
    id: 'dokkaebi', name: 'Dokkaebi', zone: ZoneId.Joseon,
    names: ['Dokkaebi', 'Cham Dokkaebi', 'Gaebi'],
    looks: [[0x6a8a3a, 0x8a5a2a], [0x4a6a2a, 0x3a2a1e], [0x8aa04a, 0xc8b070]],
    head: 'one-horn', trait: 'blink', traitText: 'Vanishes and reappears closer',
    lore: 'One-horned goblins with magic clubs. They love wrestling, hate horse blood, and never stay where you last saw them.',
  },
  {
    id: 'ghul', name: 'Ghul', zone: ZoneId.SilkRoad,
    names: ['Ghul', 'Great Ghul', 'Dune Ghul'],
    looks: [[0xa08a6a, 0x5a3a2a], [0x7a6450, 0x3a2a20], [0xc0a880, 0x7a2a1e]],
    head: 'wrap', trait: 'hunger', traitText: 'Heals itself when it hits you',
    lore: 'Hungry shapes of the deep desert, wrapped against the sand. Every blow they land feeds them.',
  },
  {
    id: 'naga', name: 'Naga', zone: ZoneId.Angkor,
    names: ['Naga', 'Naga Raja', 'Naga Spitter'],
    looks: [[0x2f7a4a, 0xc8a02e], [0x1e5a3a, 0x8a6a1e], [0x4a9a5a, 0xe0c060]],
    head: 'hood', trait: 'shed', traitText: 'Sheds its skin once to heal',
    lore: 'Serpent folk of the temple moats, hooded like cobras. Bring one low and it slips its skin and comes back.',
  },
  {
    id: 'bilu', name: 'Bilu', zone: ZoneId.Bagan,
    names: ['Bilu', 'Bilu Gyi', 'Bilu Spitter'],
    looks: [[0x2a6a5a, 0xc8a040], [0x8a2a2a, 0xe8c02a], [0x3a3a7a, 0xd8b050]],
    head: 'horns', trait: 'stonehide', traitText: 'Stone-fed hide: body shots do 25% less — aim for the head',
    lore: 'The ogres of the old stories, with fangs, bulging eyes and gilded crowns, who eat anything — even stone. The temple guardians at every gate were set there against them.',
  },
  {
    id: 'migoi', name: 'Migoi', zone: ZoneId.Himalaya,
    names: ['Migoi', 'Elder Migoi', 'Snow Migoi'],
    looks: [[0xe8e4dc, 0x6a7a8a], [0xd0ccc4, 0x3a4a5a], [0xf2f0ea, 0x8a9aaa]],
    head: 'ram', trait: 'frostborn', traitText: 'Shrugs off roots; burns fade twice as fast',
    lore: 'The wild men of the snows, white-furred and ram-horned. Fire barely catches in that coat.',
  },
];

/** The enemy family drawn in a zone (null: the Sanni Yakshas of Lanka and the Margin). */
export function familyFor(zone: ZoneId): FamilyDef | null {
  return FAMILIES.find((f) => f.zone === zone) ?? null;
}

/** Display name of a family member, or null for Wardens. */
export function familyName(f: FamilyDef, kind: EnemyKind): string | null {
  return kind === EnemyKind.Warden ? null : f.names[kind] ?? null;
}

/** Tuning for the traits. */
export const FAMILY_TUNING = {
  /** Oni rage: below this share of health, move faster. */
  rageAt: 0.4, rageSpeed: 1.35,
  /** Dokkaebi blink: further than `blinkMin`, jump `blinkDist` toward the target every `blinkEvery` s. */
  blinkMin: 9, blinkDist: 6, blinkEvery: 6,
  /** Ghul hunger: share of max health restored per hit landed. */
  hunger: 0.2,
  /** Naga shed: once below `shedAt`, heal back to `shedTo`. */
  shedAt: 0.3, shedTo: 0.6,
  /** Migoi: burns decay this much faster. */
  frostBurn: 2,
  /** Bilu stonehide: share of damage body shots still do. */
  stonehide: 0.75,
} as const;
