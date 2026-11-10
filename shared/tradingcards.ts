/**
 * Steam Trading Cards (W6): the set Steam asks for, rendered from the game by
 * `node scripts/trading-cards.mjs` into desktop/steam/cards/.
 *
 *  - Cards: a hero at full draw before a landmark of their land (key art,
 *    like the store capsules), with their name and title on the paper strip.
 *  - Profile backgrounds: wide landscapes of the lands, no title.
 *  - Emoticons: the game's own symbols on an ink-ringed paper disc.
 *  - Badges: the Blue Banner seal, one ring more per level, and a gold foil.
 *
 * Sizes and counts follow Steamworks › Community › Trading Cards.
 */
import { ANGKOR, CITIES, HIMAL, JOSEON, LANKA, SILK, YAMATO, KANDY, ZoneId } from './terrain';
import type { HeroShot, StoreShot } from './storeassets';

/** What Steam asks for. */
export const CARD_SPEC = {
  /** Every card needs a large and a small picture. */
  cardLarge: { w: 1920, h: 1080 },
  cardSmall: { w: 206, h: 184 },
  background: { w: 1920, h: 1080 },
  emoticonLarge: 54,
  emoticonSmall: 18,
  badge: 80,
  cards: { min: 5, max: 15 },
  backgrounds: { min: 3, max: 10 },
  emoticons: { min: 5, max: 10 },
  /** Five levels and one foil. */
  badgeLevels: 5,
} as const;

export interface TradingCard {
  id: string;
  /** The hero (shared/heroes.ts) shown, with the name and title printed on the card. */
  hero: string;
  name: string;
  title: string;
  shot: HeroShot;
}

/**
 * A card is a picture of the whole hero, not an over-the-shoulder shot: the camera stands well back, so the archer
 * fits head to foot in the right third of the frame, clear of the name strip at the bottom left. `side` only sets
 * how far round the camera swings (its sign is ignored).
 */
const pose = (zone: ZoneId, subject: readonly [number, number], h: number, yaw: number, stand: number, side = 1.9): HeroShot =>
  ({ zone, subject: [subject[0], subject[1]], h, yaw, stand, back: 4.2, side: -Math.abs(side) * 1.2, up: 1.2, look: 0.7 });

export const TRADING_CARDS: readonly TradingCard[] = [
  { id: 'card_nila', hero: 'nila', name: 'Nila', title: 'The Sigil-Archer', shot: pose(ZoneId.Lanka, LANKA.sigiriya, 26, 2.5, 132) },
  { id: 'card_tomoe', hero: 'tomoe', name: 'Tomoe', title: 'Onna-Musha of Kyōhana', shot: pose(ZoneId.Yamato, YAMATO.castle, 12, 0.8, 90, 1.8) },
  { id: 'card_seoyeon', hero: 'seoyeon', name: 'Seo-yeon', title: 'Royal Archer of Hanyang', shot: pose(ZoneId.Joseon, JOSEON.palace, 8, 3.0, 85) },
  { id: 'card_chenda', hero: 'chenda', name: 'Chenda', title: 'Apsara of the Temple Walls', shot: pose(ZoneId.Angkor, ANGKOR.bayon, 12, 1.2, 70, 1.6) },
  { id: 'card_aigerim', hero: 'aigerim', name: 'Aigerim', title: 'Falconer of the Steppe', shot: pose(ZoneId.SilkRoad, SILK.citadel, 10, 2.2, 90) },
  { id: 'card_karma', hero: 'karma', name: 'Karma', title: 'Monk of the Great Chorten', shot: pose(ZoneId.Himalaya, HIMAL.chorten, 12, 0.4, 80, 1.7) },
  { id: 'card_kavi', hero: 'kavi', name: 'Kavi', title: 'Azure Warden', shot: pose(ZoneId.Kandy, KANDY.temple, 10, 3.3, 105) },
  { id: 'card_edmund', hero: 'edmund', name: 'Edmund', title: 'Ravensmoor Longbowman', shot: pose(ZoneId.Meadows, [CITIES[ZoneId.Meadows].x, CITIES[ZoneId.Meadows].z], 14, -Math.PI / 2, 230, 1.8) },
];

export interface ProfileBackground { id: string; name: string; shot: StoreShot }

export const PROFILE_BACKGROUNDS: readonly ProfileBackground[] = [
  { id: 'bg_sigiriya', name: 'The Lion Rock', shot: { zone: ZoneId.Lanka, target: [LANKA.sigiriya[0], LANKA.sigiriya[1]], h: 20, yaw: 2.6, dist: 230, up: 50 } },
  { id: 'bg_kyohana', name: 'Kyōhana at Dusk', shot: { zone: ZoneId.Yamato, target: [YAMATO.castle[0], YAMATO.castle[1]], h: 8, yaw: 0.8, dist: 160, up: 50 } },
  { id: 'bg_bayon', name: 'The Faces of the Bayon', shot: { zone: ZoneId.Angkor, target: [ANGKOR.bayon[0], ANGKOR.bayon[1]], h: 10, yaw: 1.2, dist: 90, up: 18 } },
  { id: 'bg_chorten', name: 'The Great Chorten', shot: { zone: ZoneId.Himalaya, target: [HIMAL.chorten[0], HIMAL.chorten[1]], h: 10, yaw: 0.4, dist: 150, up: 40 } },
];

export interface Emoticon { id: string; emoji: string; name: string }

/** Steam emoticon names are typed between colons in chat, so short and unique. */
export const EMOTICONS: readonly Emoticon[] = [
  { id: 'helabow', emoji: '🏹', name: 'Bow' },
  { id: 'helabanner', emoji: '🚩', name: 'Blue Banner' },
  { id: 'helalotus', emoji: '🪷', name: 'Lotus' },
  { id: 'helabrush', emoji: '🖌️', name: 'Brush' },
  { id: 'helaelephant', emoji: '🐘', name: 'Elephant' },
  { id: 'helamask', emoji: '👺', name: 'Yaksha mask' },
];

export interface Badge { level: number | 'foil'; name: string; rings: number; emoji: string }

export const BADGES: readonly Badge[] = [
  { level: 1, name: 'Ink-Stained', rings: 1, emoji: '🖌️' },
  { level: 2, name: 'Bowstring', rings: 2, emoji: '🏹' },
  { level: 3, name: 'Banner-Bearer', rings: 3, emoji: '🚩' },
  { level: 4, name: 'Warden-Breaker', rings: 4, emoji: '👺' },
  { level: 5, name: 'Scribe of Hela', rings: 5, emoji: '🪷' },
  { level: 'foil', name: 'The Unwritten Archer', rings: 5, emoji: '☀️' },
];

/** File name Steam's uploader expects for each piece (any name works; these keep the set sorted). */
export function cardFiles(c: TradingCard): { large: string; small: string } {
  return { large: `${c.id}_large.jpg`, small: `${c.id}_small.png` };
}
