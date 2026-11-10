/**
 * Eastern enemy families (F26). Out east the Blot does not draw Yakshas from
 * Sri Lankan masks but from each land's own folk demons: oni in Yamato,
 * dokkaebi in Joseon, ghuls on the Silk Road, naga in the Khmer jungle and
 * migoi in the Himalaya — and, since Phase 10, jiangshi in the Middle
 * Kingdom, leshy in the Birch Kingdom, curupira in the Green Sea, kobolds on
 * the Rhine, divs in Anatolia, strzygi in Poland, loups-garous in France, nahualli in the Valley of Mexico, phi pop in Ayutthaya and Hạ Long Bay and the restless ka of the Nile. Each family has its own colours and head, its own
 * names for the grunt, brute and thrower, and one trait that changes how
 * the fight goes. Wardens keep their own look.
 */
import { ZoneId } from './terrain';
import { EnemyKind } from './rules';

export type FamilyTrait = 'rage' | 'blink' | 'hunger' | 'shed' | 'frostborn' | 'stonehide' | 'undying' | 'regrow' | 'venom' | 'blastpowder' | 'colossal' | 'twinsoul' | 'pack' | 'pounce' | 'veil' | 'gilded';
export type HeadStyle = 'horns' | 'one-horn' | 'ram' | 'hood' | 'wrap' | 'qing' | 'antlers' | 'mane' | 'pointed';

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
  // Phase 10 (X5): the five newest lands get their own folk demons too.
  {
    id: 'jiangshi', name: 'Jiangshi', zone: ZoneId.China,
    names: ['Jiangshi', 'Elder Jiangshi', 'Talisman Jiangshi'],
    looks: [[0x8aa08a, 0x1e2a4a], [0x6a8a7a, 0x3a1a2a], [0xa0b09a, 0x8a2a1e]],
    head: 'qing', trait: 'undying', traitText: 'Rises once more unless finished with a headshot or fire',
    lore: 'Stiff, hopping corpses in the robes and caps of old officials, a paper talisman flapping on the brow. Knock one down and it springs back up — unless the blow takes the head or the fire takes the rest.',
  },
  {
    id: 'leshy', name: 'Leshy', zone: ZoneId.Rus,
    names: ['Leshonok', 'Leshy', 'Kikimora'],
    looks: [[0x5a6a3a, 0x4a3a22], [0x3a4a2a, 0x2a2016], [0x6a7a5a, 0x5a4a3a]],
    head: 'antlers', trait: 'regrow', traitText: 'Heals while you leave it alone — cut it down fast',
    lore: 'The masters of the birch woods, bark-skinned and crowned with antlers, and the swamp-wives who throw stones for them. Leave a wound for a breath and the forest closes it.',
  },
  {
    id: 'curupira', name: 'Curupira', zone: ZoneId.Amazon,
    names: ['Curupira', 'Elder Curupira', 'Curupira Dart-Spitter'],
    looks: [[0x3a6a3a, 0xc83a1e], [0x2a4a2a, 0xe0601e], [0x4a7a4a, 0xd8a02a]],
    head: 'mane', trait: 'venom', traitText: 'Its bite poisons: you keep losing health for a few seconds',
    lore: 'Guardians of the forest with flaming red hair and feet turned backwards, so their tracks lead the wrong way. They hate hunters, and their bite burns long after.',
  },
  {
    id: 'kobold', name: 'Kobold', zone: ZoneId.Rhine,
    names: ['Kobold', 'Mine Kobold', 'Kobold Bomber'],
    looks: [[0x8a6a4a, 0x3a3a42], [0x6a4a3a, 0x2a2a30], [0x9a7a5a, 0xa8281e]],
    head: 'pointed', trait: 'blastpowder', traitText: 'Carries blasting powder: bursts when it falls — keep back',
    lore: 'Little miners of the Black Forest in pointed caps, who steal from the silver seams and blow up whoever follows them in. They carry their powder on their belts, which is the trouble.',
  },
  {
    id: 'div', name: 'Div', zone: ZoneId.Anatolia,
    names: ['Div', 'Great Div', 'Div Boulder-Thrower'],
    looks: [[0x6a5a7a, 0x8a6a2a], [0x4a3a5a, 0x5a3a1e], [0x7a6a8a, 0xa8904a]],
    head: 'horns', trait: 'colossal', traitText: 'Colossal: 40% more health, and only heavy blows make it stagger',
    lore: 'The horned giants of the old epics, who stack boulders into towers and throw them at heroes. Ordinary arrows barely make them blink.',
  },
  {
    id: 'strzyga', name: 'Strzyga', zone: ZoneId.Poland,
    names: ['Strzyga', 'Old Strzyga', 'Strzyga Screecher'],
    looks: [[0x7a7a6a, 0x3a2a3a], [0x5a5a4a, 0x2a1a2a], [0x8a8a7a, 0x6a2a2a]],
    head: 'hood', trait: 'twinsoul', traitText: 'Two souls: when it falls, its second soul rises and fights on',
    lore: 'Born with two hearts and two sets of teeth, a strzyga lives like anyone else until it dies — and then only one of its souls goes. The other gets up and goes hunting at night with a screech like an owl’s.',
  },
  {
    id: 'loupgarou', name: 'Loup-garou', zone: ZoneId.France,
    names: ['Loup-garou', 'Great Loup-garou', 'Loup-garou Howler'],
    looks: [[0x5a5a5a, 0x3a2a1e], [0x3a3a3a, 0x2a1a12], [0x7a7a72, 0x6a2a1e]],
    head: 'pointed', trait: 'pack', traitText: 'Hunts in packs: much faster with two of its kind close by — split them up',
    lore: 'Men who wear a wolf’s skin by night, or wolves who wear a man’s face by day; the shepherds of the Gévaudan never agreed which. They never hunt alone, and they never run so fast as when the pack is close.',
  },
  {
    id: 'nahual', name: 'Nahual', zone: ZoneId.Mexico,
    names: ['Nahual', 'Jaguar Nahual', 'Nahual Sorcerer'],
    looks: [[0xc8902a, 0x2a2a1a], [0xa8701a, 0x1a1a10], [0x5a4a3a, 0x2aa8a0]],
    head: 'mane', trait: 'pounce', traitText: 'Pounces: leaps the last few metres at you like a jaguar — keep your distance',
    lore: 'Sorcerers who can step out of their own skins at night and into an animal’s — most often a jaguar’s. By day they look like anyone; by night they hunt the way cats do, slow and low until the very last moment.',
  },
  {
    id: 'phipop', name: 'Phi Pop', zone: ZoneId.Ayutthaya,
    names: ['Phi Pop', 'Mist Phi Pop', 'Phi Pop Shaman'],
    looks: [[0x6a8a7a, 0x2a3a32], [0x8aa89a, 0x3a4a42], [0x4a3a5a, 0xe8c02a]],
    head: 'pointed', trait: 'veil', traitText: 'Veiled: thins to mist for a moment after each hit — space your shots',
    lore: 'Hungry spirits of the river towns, which slip into a sleeper’s body to feed and slip out again as mist. Struck once, a phi pop thins to smoke for a heartbeat and arrows pass through it as through fog; struck again a moment later, it is solid enough to feel it.',
  },
  {
    id: 'ka', name: 'Restless Ka', zone: ZoneId.Nile,
    names: ['Restless Ka', 'Gilded Ka', 'Ka Priest'],
    looks: [[0xd8c8a0, 0xe8c02a], [0xc8b890, 0x2a5aa8], [0x8a7a5a, 0xc8461e]],
    head: 'wrap', trait: 'gilded', traitText: 'Gilded: a gold death mask turns arrows from the front — get round behind them',
    lore: 'The ka is the part of you that needs bread and beer after you die, and the Egyptians left both in every tomb. When the names on the walls are rubbed out, the ka can no longer find its way home, and it comes out into the sun in its wrappings and its gold mask, hungry and lost.',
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
  /** Jiangshi: rise once with this share of health, after lying still this long. */
  undyingHp: 0.4, undyingStill: 1.4,
  /** Leshy: heal this share of max health a second after this long unhurt. */
  regrow: 0.03, regrowAfter: 3,
  /** Curupira: the bite's poison, per tick, ticks, seconds apart. */
  venom: 5, venomTicks: 4, venomEvery: 1,
  /** Kobold: the blast's radius. */
  blast: 7,
  /** Div: extra health. */
  colossal: 1.4,
  /** Strzyga: the second soul rises with this share of a grunt's health. */
  twinHp: 0.6,
  /** Loup-garou: this many kin within this range make it this much faster. */
  packKin: 2, packRange: 9, packSpeed: 1.3,
  /** Nahual: pounces when its target is this far off, this hard, this often. */
  pounceMin: 4, pounceMax: 11, pounce: 22, pounceEvery: 4,
  /** Phi pop: share of damage that gets through while it is still mist from the last hit, and how long that lasts (s). */
  veil: 0.35, veilFor: 0.9,
  /** Restless ka: share of damage that gets past the gold death mask from the front. */
  gilded: 0.4,
} as const;
