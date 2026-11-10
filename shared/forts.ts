import { ZoneId } from './terrain';
import { FACTIONS, MERC_COMPANIES, type FactionId, type HumanRole } from './factions';
import { rng } from './civilians';
import type { WeaponId } from './weapons';

/**
 * Forts and warlords (Phase 10, X4). Every land but the Margin has one fort
 * of a human faction beside a road far from the city: a palisade with a gate,
 * two watchtowers with archers, an alarm bell and a garrison led by a named
 * warlord. Take it quietly (over the wall, or through a burnt gate before
 * anyone rings the bell) or loudly; beat the warlord and the garrison and the
 * fort is yours for good — a fast-travel point flying your colours.
 * Pure data and numbers so they can be tested.
 */

export interface WarlordDef {
  name: string;
  title: string;
  faction: FactionId;
  weapon: WeaponId;
  lore: string;
}

export const WARLORDS: Partial<Record<ZoneId, WarlordDef>> = {
  [ZoneId.Meadows]: { name: 'Black Rowan', title: 'Captain of the Grey Company', faction: 'mercs', weapon: 'katana', lore: 'A soldier who has sold her sword to every side of every war in the meadows, and has never once been on the losing one. She means to keep it that way.' },
  [ZoneId.Lanka]: { name: 'Kalu Banda', title: 'The Hill Wolf', faction: 'bandits', weapon: 'kastane', lore: 'He robs the tea carts on the switchbacks and calls it a toll. The pickers say he was a fair man once, before the Yakshas burned his estate.' },
  [ZoneId.Wonders]: { name: 'Marshal Vortigern', title: 'Of the Many Flags', faction: 'mercs', weapon: 'gada', lore: 'He flies a different flag each morning, whichever pays best that day, and keeps the old ones as trophies.' },
  [ZoneId.Highlands]: { name: 'Red Morag', title: 'Queen of the Glen Raiders', faction: 'bandits', weapon: 'woldo', lore: 'Cattle, whisky, brides: Morag has stolen all three and given none of them back. Her raiders sing as they ride.' },
  [ZoneId.Yamato]: { name: 'Kuroda', title: 'The Broken Fan', faction: 'mercs', weapon: 'katana', lore: 'A disgraced swordsman whose lord was eaten by an oni. He leads masterless men now, and his fan has one rib missing for every duel he lost. It has one.' },
  [ZoneId.Joseon]: { name: 'Baek the Tiger-Killer', title: 'Master of the Hunt', faction: 'mercs', weapon: 'woldo', lore: 'He killed a tiger with a spear at fourteen and has hunted anything that pays since: tigers, dokkaebi, archers.' },
  [ZoneId.Anuradhapura]: { name: 'Chief Abhaya', title: 'Warden of the Tanks', faction: 'mercs', weapon: 'vel', lore: 'He was paid to guard the great tanks and now charges the farmers for every drop. The water has never tasted so bitter.' },
  [ZoneId.SilkRoad]: { name: 'Qara Böri', title: 'Khan of the Caravan Swords', faction: 'bandits', weapon: 'kastane', lore: 'The Black Wolf of the dunes takes one camel in ten from every caravan, and the caravan, if you argue.' },
  [ZoneId.Angkor]: { name: 'Sok the Ivory-Taker', title: 'King of the Poachers', faction: 'poachers', weapon: 'kastane', lore: 'He sells tusks to the temple-robbers and captives to anyone. The elephants of the jungle know his smell and run.' },
  [ZoneId.Himalaya]: { name: 'Tsering', title: 'The Snow Leopard', faction: 'poachers', weapon: 'woldo', lore: 'She traps snow leopards for their pelts and pilgrims for their purses, and nobody has ever followed her tracks back to her lair. Until now.' },
  [ZoneId.Bagan]: { name: 'Min Gyi', title: 'Lord of the Gilded Fifty', faction: 'mercs', weapon: 'gada', lore: 'Fifty men in gilded armour, and Min Gyi the most gilded of all. He scrapes the gold leaf off the pagodas to pay them.' },
  [ZoneId.Lankapura]: { name: 'Viruupa', title: 'Of the Ten-Headed Guard', faction: 'redquill', weapon: 'gada', lore: 'He served the demon king and now serves the Red Quill, and wears a mask with ten faces so you never know which one is watching.' },
  [ZoneId.Kandy]: { name: 'Disawa Pilima', title: 'The Turncoat', faction: 'redquill', weapon: 'kastane', lore: 'A provincial chief who sold the hill passes to the Red Quill for a promise of the king’s chair. He has not yet noticed that the cult keeps no promises.' },
  [ZoneId.Yala]: { name: 'Salt-Captain Dias', title: 'Master of the Saltpans', faction: 'poachers', weapon: 'kastane', lore: 'He runs the saltpans with a whip and the reef with nets, and both leave the shore poorer every year.' },
  [ZoneId.China]: { name: 'Zhao Tie', title: 'General of the Iron Crossbows', faction: 'mercs', weapon: 'woldo', lore: 'A general without an emperor, who drills his crossbowmen until they loose as one. He says ten thousand bolts are a kind of poem.' },
  [ZoneId.Rus]: { name: 'Yaropolk', title: 'The Black Boyar', faction: 'mercs', weapon: 'gada', lore: 'A lord who sold his village to Koschei for a coat of black mail that cannot be cut. The coat is real. So is the price.' },
  [ZoneId.Amazon]: { name: 'Captain Jacaré', title: 'Of the Black Fork', faction: 'bandits', weapon: 'kastane', lore: 'A river pirate who takes his name from the caiman and his manners from it too. He collects a toll in açaí, rubber and fingers.' },
  [ZoneId.Rhine]: { name: 'Götz Red-Banner', title: 'Hauptmann of the Landsknechts', faction: 'mercs', weapon: 'katana', lore: 'He lost a hand at the siege of the toll castle and had an iron one made, with which he signs every ransom note.' },
  [ZoneId.Anatolia]: { name: 'Kılıç Bey', title: 'Raider of the Steppe', faction: 'mercs', weapon: 'woldo', lore: 'A horse lord who rides down from the plateau each spring and takes whatever the floods have left. He can loose an arrow backwards at a gallop.' },
  [ZoneId.Poland]: { name: 'Komtur Ulrich', title: 'The Black Cross', faction: 'mercs', weapon: 'gada', lore: 'A knight of a fallen order who still keeps his commandery as if the order had never ended, and taxes every cart on the amber road. His white mantle is spotless; his ledger is not.' },
  [ZoneId.France]: { name: 'Sire Gaston', title: 'The Routier Captain', faction: 'mercs', weapon: 'woldo', lore: 'A captain of the free companies who was paid to leave the war and never did. He sells every village its own safety, and the price goes up each spring.' },
  [ZoneId.Mexico]: { name: 'Ocelotl', title: 'The Tribute Taker', faction: 'mercs', weapon: 'gada', lore: 'A tribute collector who kept collecting after the empire that sent him had stopped asking. He weighs every village’s cacao on scales of his own, and his scales are never wrong in the village’s favour.' },
  [ZoneId.Ayutthaya]: { name: 'Hắc Long', title: 'The Pirate of the Black Junk', faction: 'mercs', weapon: 'woldo', lore: 'A pirate of the Gulf who sails a black-sailed junk among the limestone islands, where no navy can follow him, and takes a tenth of every pearl, every sack of rice and every bolt of silk that goes up the coast. He has written himself a royal charter, and he has read it so often that he believes it.' },
  [ZoneId.Nile]: { name: 'Sennefer', title: 'The Tomb-Breaker', faction: 'mercs', weapon: 'vel', lore: 'A foreman of the tomb-builders who decided that the kings would not miss a little of their gold, and then a little more, and then the kings themselves. He knows every false passage and every hidden door in the Valley, because he cut half of them.' },
};

export const FORT = {
  /** Palisade radius (m), stakes, and the gate's width. */
  radius: 15, stakes: 240, gate: 5,
  /** The palisade's height and its collider segments. */
  wall: 3.2, segments: 28,
  /** Garrison before co-op scaling (plus the warlord and the two tower archers). */
  garrison: 7, perPlayer: 2,
  /** Seconds after the alarm before reinforcements march in, and how many. */
  reinforce: 10, reinforcements: 4,
  /** The gate: fire ink burns it down in this long; a heavy shot breaks it outright. */
  burn: 4,
  /** The warlord: health against a captain's, phases at these shares of health. */
  warlordHp: 7, phases: [0.66, 0.33] as const,
  /** Phase three: faster and harder. */
  rage: { speed: 1.35, damage: 1.4 },
  /** Guards the warlord calls in at phase two. */
  calls: 3,
  /** Brought out within this distance of a player, put away beyond that (when nobody is hunting). */
  near: 140, far: 220,
  reward: { xp: 400, shards: 500 },
  /** Watchtowers: offset across the yard and the platform height. */
  tower: 10, towerTop: 4.2,
} as const;

/** Which phase the warlord fights in at a share of health. */
export function warlordPhase(hp01: number): 0 | 1 | 2 {
  return hp01 <= FORT.phases[1] ? 2 : hp01 <= FORT.phases[0] ? 1 : 0;
}

/** The garrison's roles: the faction's fighters, more of them in co-op (towers and warlord not counted). */
export function fortGarrison(f: FactionId, seed: number, players = 1): HumanRole[] {
  const r = rng(seed * 97 + 13);
  const n = FORT.garrison + Math.max(0, players - 1) * FORT.perPlayer;
  const entries = (Object.entries(FACTIONS[f].roles) as [HumanRole, number][]).filter(([role]) => role !== 'captain');
  const total = entries.reduce((s, [, w]) => s + w, 0);
  const out: HumanRole[] = ['captain'];
  while (out.length < n) {
    let k = r() * total;
    for (const [role, w] of entries) {
      k -= w;
      if (k <= 0) { out.push(role); break; }
    }
  }
  // Riders have no room to ride inside the walls: they fight on foot with a spear.
  return out.map((role) => (role === 'rider' ? 'spear' : role));
}

/** The fort's name on the map. */
export function fortName(zone: ZoneId): string {
  const w = WARLORDS[zone];
  return w ? `${w.name}’s Stockade` : '';
}

/** The id a taken fort is saved under (with the land's freed camps). */
export function fortId(zone: ZoneId): string {
  return `fort-${zone}`;
}

/** The colours a fort flies before it is taken. */
export function fortColour(zone: ZoneId): string {
  const w = WARLORDS[zone];
  if (!w) return '#5a4a3a';
  return w.faction === 'mercs' ? MERC_COMPANIES[zone].colours[0] : w.faction === 'redquill' ? '#b00d1e' : w.faction === 'poachers' ? '#4a5a2a' : w.faction === 'guild' ? '#1e1e1e' : '#5a4a3a';
}

/** Text the forts show (translated with the content). */
export const FORT_TEXT = [
  'The fort sounds the alarm!', 'Reinforcements march in', 'The gate burns', 'The gate gives way',
  'calls the guard!', 'is enraged!', 'Fort taken', 'The fort flies your colours now',
] as const;
