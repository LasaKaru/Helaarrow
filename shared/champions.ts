/**
 * Bounty champions (F18): one named elite Yaksha roams the wilds of each
 * of these zones. It wears a fixed Sanni mask (its trait) and has a gift of
 * its own — summoning or regenerating — and comes back every week.
 */
import { ZoneId } from './terrain';

export interface ChampionDef {
  id: string;
  zone: ZoneId;
  name: string;
  title: string;
  lore: string;
  /** Sanni mask (shared/masks.ts) it always wears. */
  mask: number;
  extra: 'summoner' | 'regen';
  home: [number, number];
  /** Health multiplier on a brute. */
  hp: number;
  reward: { shards: number; item: string };
}

export const CHAMPIONS: ChampionDef[] = [
  { id: 'shuten', zone: ZoneId.Yamato, name: 'Shuten-dōji', title: 'the Sake-Drinking Oni', lore: 'An oni who drinks a barrel a night and heals as fast as he drinks. Break his mask, then do not let him catch his breath.', mask: 2, extra: 'regen', home: [240, 80], hp: 4, reward: { shards: 450, item: 'charm-sun' } },
  { id: 'bulgae', zone: ZoneId.Joseon, name: 'Bulgae', title: 'the Fire-Dog of the Dark', lore: 'The hound that chases the sun and moon. Crimson ink cannot burn it, and it howls up dokkaebi from the ground.', mask: 1, extra: 'summoner', home: [0, 320], hp: 3.5, reward: { shards: 450, item: 'charm-sun' } },
  { id: 'kumbha', zone: ZoneId.Anuradhapura, name: 'Kumbhakarna’s Heir', title: 'the Sleeping Giant', lore: 'A giant who sleeps half the year and cannot be stunned the other half. While he rests between blows, he heals.', mask: 3, extra: 'regen', home: [-240, -320], hp: 4.5, reward: { shards: 450, item: 'charm-sun' } },
  { id: 'sandkhan', zone: ZoneId.SilkRoad, name: 'The Sand Khan', title: 'Rider of the Dunes', lore: 'Swift as a sandstorm, the Khan calls riders out of the dunes to fight for him. Strike the riders down, or be surrounded.', mask: 0, extra: 'summoner', home: [-200, -160], hp: 3.5, reward: { shards: 450, item: 'charm-sun' } },
  { id: 'rahu', zone: ZoneId.Angkor, name: 'Rahu’s Shadow', title: 'Who Swallows the Moon', lore: 'A headless shadow that heals in the dark and bursts like an eclipse when it dies. Step back when it falls.', mask: 4, extra: 'regen', home: [-360, -40], hp: 4, reward: { shards: 450, item: 'charm-sun' } },
  { id: 'nathaga', zone: ZoneId.Bagan, name: 'The Gilded Bilu', title: 'Who Ate the Gold Leaf', lore: 'An ogre so greedy it chewed the gold leaf off a hundred stupas and now shines like one. Gold makes it hard — and every hit it lands feeds it.', mask: 1, extra: 'regen', home: [380, -300], hp: 4.5, reward: { shards: 470, item: 'charm-sun' } },
  { id: 'kumbhakara', zone: ZoneId.Lankapura, name: 'The Sleepless Watchman', title: 'Who Guards the Empty Throne', lore: 'A huge Yaksha that set itself to guard the palace road and has not slept in a thousand years. Its red eyes never close — and every few blows it calls the hill Yakshas to its side.', mask: 2, extra: 'summoner', home: [-360, -40], hp: 4.5, reward: { shards: 480, item: 'charm-sun' } },
  { id: 'stonelion', zone: ZoneId.China, name: 'The Stone Lion', title: 'Who Left the Palace Gate', lore: 'One of the pair of stone lions that guarded the gate of a Tang palace, gone wild after a thousand years of standing still. Its granite hide turns most arrows — and every few blows it roars, and the clay soldiers in the hills answer.', mask: 2, extra: 'summoner', home: [380, -60], hp: 4.9, reward: { shards: 520, item: 'charm-sun' } },
  { id: 'leshy', zone: ZoneId.Rus, name: 'The Leshy', title: 'Who Walks the Trees', lore: 'The lord of the forest, as tall as the pines when he walks among them and as small as a mushroom when he hides. He leads travellers in circles until they forget the way home — and every few blows he calls the trees, and roots burst out of the ground to hold you.', mask: 1, extra: 'summoner', home: [-380, -60], hp: 5.0, reward: { shards: 540, item: 'charm-sun' } },
  { id: 'mapinguari', zone: ZoneId.Amazon, name: 'The Mapinguari', title: 'Who Smells of the Forest Floor', lore: 'A shaggy giant of the deep forest with one eye and a mouth in its belly, whose roar sends the howler monkeys silent. Arrows bury themselves in its matted hide — and every few blows it bellows, and the forest floor heaves and throws you off your feet.', mask: 3, extra: 'summoner', home: [380, -60], hp: 5.1, reward: { shards: 560, item: 'charm-sun' } },
  { id: 'erlking', zone: ZoneId.Rhine, name: 'The Erlking', title: 'Who Rides the Night Wind', lore: 'The king of the alders, crowned and cloaked in mist, who rides through the Black Forest at night and calls to travellers in a voice like their own mother’s. Arrows pass through his cloak as if it were fog — and every few blows he whispers, and the trees lean in to hide him.', mask: 2, extra: 'summoner', home: [380, 120], hp: 5.3, reward: { shards: 580, item: 'charm-sun' } },
  { id: 'sahmaran', zone: ZoneId.Anatolia, name: 'Şahmaran', title: 'Queen of Serpents', lore: 'Half woman, half serpent, the wise queen of the snakes who lives under the earth and knows the cure for every sickness. She will not be hurried, and she will not be lied to. Arrows slide off her scales — and every few blows she calls, and her serpents rise out of the ground around her.', mask: 4, extra: 'summoner', home: [380, 100], hp: 5.5, reward: { shards: 600, item: 'charm-sun' } },
  { id: 'poludnica', zone: ZoneId.Poland, name: 'Południca', title: 'The Lady of Midday', lore: 'A tall woman in white who walks the rye fields at noon with a sickle, and stops anyone working in the heat to ask them riddles. Answer wrongly and she takes your head; answer well and she lets you rest in the shade. Arrows turn in the shimmering heat around her — and every few blows she calls, and the field wraiths rise out of the rye.', mask: 3, extra: 'summoner', home: [380, 40], hp: 5.7, reward: { shards: 620, item: 'charm-sun' } },
  { id: 'tarasque', zone: ZoneId.France, name: 'The Tarasque', title: 'Terror of the Rhône', lore: 'A dragon with a lion’s head, a turtle’s shell, six bear’s legs and a scorpion’s tail, which drowned travellers in the Rhône until a saint led it away on a ribbon. Arrows rattle off its shell — and every few blows it draws in under it and the shell knits back together.', mask: 5, extra: 'regen', home: [380, 40], hp: 5.9, reward: { shards: 640, item: 'charm-sun' } },
  { id: 'ahuizotl', zone: ZoneId.Mexico, name: 'The Ahuizotl', title: 'Who Waits Under the Canal', lore: 'A small dog-like thing with sleek black fur, monkey’s hands and a hand at the end of its tail, which waits in the canals and pulls down whoever leans over the water. Its wet fur sheds arrows — and every few blows it cries like a child, and the lake creatures crawl out to help it.', mask: 2, extra: 'summoner', home: [380, 40], hp: 6.1, reward: { shards: 660, item: 'charm-sun' } },
  { id: 'krahang', zone: ZoneId.Ayutthaya, name: 'The Krahang', title: 'Who Flies on Rice Baskets', lore: 'A night spirit of the rice country that flies with a winnowing basket under each arm for wings and a rice pestle for a tail, and steals into the granaries to eat the harvest from the inside. It is ridiculous to look at and very hard to hit, because it never flies in a straight line — and every few blows it beats its baskets and the field spirits rise to help it.', mask: 2, extra: 'summoner', home: [40, 60], hp: 6.2, reward: { shards: 680, item: 'charm-lotus' } },
  { id: 'sha', zone: ZoneId.Nile, name: 'The Sha', title: 'Beast of the Storm God', lore: 'The animal of Set, the god of storms and the red desert: something like a jackal and something like a greyhound, with square-tipped ears and a forked tail held straight up, and nobody has ever agreed what it really is. It comes out of the desert ahead of the sandstorms — and every few blows it throws back its head, and the dust devils rise up round it to fight.', mask: 2, extra: 'summoner', home: [60, 150], hp: 6.3, reward: { shards: 700, item: 'charm-sun' } },
  { id: 'searaksha', zone: ZoneId.Yala, name: 'The Surf Raksha', title: 'Who Walks Out of the Breakers', lore: 'A Yaksha of drift-wood and kelp that wades out of the surf at low tide, dragging a net of salt. When the waves break over it, it rises a little stronger.', mask: 5, extra: 'regen', home: [150, -340], hp: 4.8, reward: { shards: 510, item: 'charm-lotus' } },
  { id: 'mistraksha', zone: ZoneId.Kandy, name: 'The Mist Raksha', title: 'Who Walks the Tea at Dawn', lore: 'A tall grey Yaksha made of hill mist that drifts between the tea rows before sunrise. Arrows pass through the thinnest of it, and wherever it lingers it mends.', mask: 4, extra: 'regen', home: [380, -60], hp: 4.5, reward: { shards: 490, item: 'charm-sun' } },
  { id: 'oldyeti', zone: ZoneId.Himalaya, name: 'The Old Yeti', title: 'Grandfather of the Snows', lore: 'The eldest of the migoi, hard as glacier ice, followed everywhere by a brood of his grandchildren.', mask: 2, extra: 'summoner', home: [-400, 80], hp: 4.5, reward: { shards: 450, item: 'charm-sun' } },
];

export function championIn(zone: ZoneId): ChampionDef | null {
  return CHAMPIONS.find((c) => c.zone === zone) ?? null;
}
