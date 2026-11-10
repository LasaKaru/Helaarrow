/**
 * Lore pages (F35): loose pages of the Scribe's notebooks, blown across every
 * zone. Three per zone lie near a landmark, glowing faintly on the ground.
 * Each one found joins the codex; every page in a zone pays a bonus, and all
 * thirty-three tell the story of how the scroll was written.
 */
import { BAGAN, LANKAPURA, KANDY, YALA, CHINA, RUS, AMAZON, RHINE, ANATOLIA, POLAND, FRANCE, MEXICO, AYUTTHAYA, NILE, CITIES, HIGHLANDS, JOSEON, LANKA, MARGIN, SILK, ANGKOR, ANURADHA, HIMAL, WONDERS, YAMATO, ZoneId } from './terrain';

export interface LorePage {
  id: string;
  zone: ZoneId;
  title: string;
  text: string;
  /** The landmark it lies near (a clear spot is found around it). */
  near: readonly [number, number];
}

const C = (z: ZoneId): [number, number] => [CITIES[z].x, CITIES[z].z];

export const LORE: readonly LorePage[] = [
  // Bone Meadows
  { id: 'meadow-1', zone: ZoneId.Meadows, near: [40, -40], title: 'First Light', text: 'I drew the meadow first because grass is forgiving. If a line goes wrong, call it wind.' },
  { id: 'meadow-2', zone: ZoneId.Meadows, near: C(ZoneId.Meadows), title: 'The Watch Roll', text: 'Forty bows for Ravensmoor. I wrote their names myself, and never told them they were written.' },
  { id: 'meadow-3', zone: ZoneId.Meadows, near: [-170, -230], title: 'Below the Meadow', text: 'Every page has a back. I put the catacombs there, so the meadow would have something to stand on.' },
  // Lanka
  { id: 'lanka-1', zone: ZoneId.Lanka, near: LANKA.sigiriya, title: 'The Lion Rock', text: 'A king built a palace on a rock and painted women on its face. I only had to copy him.' },
  { id: 'lanka-2', zone: ZoneId.Lanka, near: C(ZoneId.Lanka), title: 'Sea Charts', text: 'I gave the island a pilot’s family because islands need someone who knows the way off them.' },
  { id: 'lanka-3', zone: ZoneId.Lanka, near: [LANKA.bridgeX, LANKA.valleyZ], title: 'Nine Arches', text: 'A bridge with nine arches and no iron in it. Engineers said it would fall. It is still standing; so am I.' },
  // World Wonders
  { id: 'wonders-1', zone: ZoneId.Wonders, near: WONDERS.colosseum, title: 'Arena Sand', text: 'I drew the Colosseum empty. Crowds are the hardest thing to draw — every face wants its own story.' },
  { id: 'wonders-2', zone: ZoneId.Wonders, near: WONDERS.taj, title: 'A Tomb for Love', text: 'Marble that changes colour with the hour. I spent a year on the reflection and a day on the building.' },
  { id: 'wonders-3', zone: ZoneId.Wonders, near: WONDERS.pyramid, title: 'Nine Steps', text: 'Every step of the pyramid is a year I could not write. Akane counted them with me once.' },
  // Northern Highlands
  { id: 'north-1', zone: ZoneId.Highlands, near: HIGHLANDS.stones, title: 'Singing Stones', text: 'The stones sang because I had no music of my own. Isla’s pipes learned the tune before I did.' },
  { id: 'north-2', zone: ZoneId.Highlands, near: HIGHLANDS.castle, title: 'The Grey Lady', text: 'Morwen asked me for an ending. I gave her mist instead. She has been angry about it ever since.' },
  { id: 'north-3', zone: ZoneId.Highlands, near: HIGHLANDS.viaduct, title: 'The Viaduct', text: 'Twenty-one arches over a glen nobody lived in. I drew it so the trains would have somewhere beautiful to go.' },
  // Yamato
  { id: 'yamato-1', zone: ZoneId.Yamato, near: YAMATO.pavilion, title: 'Gold Leaf', text: 'I gilded the pavilion so it would never need a reflection. The lake gave it one anyway.' },
  { id: 'yamato-2', zone: ZoneId.Yamato, near: YAMATO.inari, title: 'A Thousand Gates', text: 'One gate for every promise. I stopped counting at a thousand, and the fox went on counting for me.' },
  { id: 'yamato-3', zone: ZoneId.Yamato, near: YAMATO.zen, title: 'Fifteen Stones', text: 'From anywhere in the garden you can see only fourteen. I hid the fifteenth on purpose, as I hid myself.' },
  // Joseon
  { id: 'joseon-1', zone: ZoneId.Joseon, near: JOSEON.palace, title: 'The Gate of Light', text: 'I gave the palace a gate made of light, then forgot to write who keeps the key.' },
  { id: 'joseon-2', zone: ZoneId.Joseon, near: JOSEON.observatory, title: 'Star Tower', text: 'The astronomers counted the stars and found one too many. That one was my lamp, left burning.' },
  { id: 'joseon-3', zone: ZoneId.Joseon, near: JOSEON.fortress, title: 'Iron Teeth', text: 'Bulgasari was a bedtime story. I should never have written down a story I could not finish.' },
  // Anuradhapura
  { id: 'anura-1', zone: ZoneId.Anuradhapura, near: ANURADHA.ruwanweli, title: 'The White Dome', text: 'My first city. I drew the great stupa as round as I could, because I wanted it to have no corners to hide in.' },
  { id: 'anura-2', zone: ZoneId.Anuradhapura, near: ANURADHA.bodhi, title: 'The Old Tree', text: 'The Bo tree was already old when I drew it. I do not know who drew it first. I hope they forgive me.' },
  { id: 'anura-3', zone: ZoneId.Anuradhapura, near: ANURADHA.samadhi, title: 'Two Apprentices', text: 'Two children sat under the stone Buddha and copied my letters. One copied them perfectly. One made them her own.' },
  // Silk Road
  { id: 'silk-1', zone: ZoneId.SilkRoad, near: SILK.caravanserai, title: 'Mulberry Bark', text: 'The paper makers of Marakanda taught me to make pages. I never paid them. I owe the whole road a debt.' },
  { id: 'silk-2', zone: ZoneId.SilkRoad, near: SILK.oasis, title: 'The Noria', text: 'A wheel that lifts water and sings. I wrote it to drown out an argument I was losing.' },
  { id: 'silk-3', zone: ZoneId.SilkRoad, near: SILK.buried, title: 'The Buried City', text: 'Akane left on the morning I chose. I buried a city to forget her face. Sandstorms keep digging it up.' },
  // Angkor
  { id: 'angkor-1', zone: ZoneId.Angkor, near: ANGKOR.wat, title: 'Five Towers', text: 'I carved the churning of the sea into the galleries. Gods and demons pulling the same rope. I knew which side I was on.' },
  { id: 'angkor-2', zone: ZoneId.Angkor, near: ANGKOR.bayon, title: 'Four Faces', text: 'Every tower smiles in four directions so that nobody can sneak away unseen. Except me.' },
  { id: 'angkor-3', zone: ZoneId.Angkor, near: ANGKOR.taprohm, title: 'The Roots', text: 'I let the jungle take the temple. Some stories end best when you stop holding them up.' },
  // Himalaya
  { id: 'himal-1', zone: ZoneId.Himalaya, near: HIMAL.chorten, title: 'Sunwise', text: 'Walk around the chorten with the sun, and the prayers wind up tight. Walk against it, and they come undone.' },
  { id: 'himal-2', zone: ZoneId.Himalaya, near: HIMAL.dzong, title: 'The Sealed Scroll', text: 'I left a confession with the lamp-keepers and told them to give it only to the one I chose. I was a coward to the end.' },
  { id: 'himal-3', zone: ZoneId.Himalaya, near: HIMAL.crystal, title: 'Thin Air', text: 'Up here the air is too thin for arguments. I came to stop arguing with myself. It did not work.' },
  // Bagan
  { id: 'bagan-1', zone: ZoneId.Bagan, near: BAGAN.ananda, title: 'A Thousand Temples', text: 'A king here built a temple for every sin he wished to undo. They ran out of plain before he ran out of sins. I understood him too well.' },
  { id: 'bagan-2', zone: ZoneId.Bagan, near: BAGAN.dhamma, title: 'The Needle', text: 'He swore no needle should pass between his bricks. I made my pages the same way — not one gap for the truth to slip through.' },
  { id: 'bagan-3', zone: ZoneId.Bagan, near: BAGAN.popa, title: 'The Mountain of Spirits', text: 'They say the thirty-seven nats were all people once, who died badly and would not lie still. I think I would make a fine thirty-eighth.' },
  // Ravana's Kingdom
  { id: 'lankapura-1', zone: ZoneId.Lankapura, near: LANKAPURA.falls, title: 'Ten Faces', text: 'They gave the king ten faces because one was not enough to hold all he knew — medicine, music, the stars, the sky. I gave myself one face and still could not fill it.' },
  { id: 'lankapura-2', zone: ZoneId.Lankapura, near: LANKAPURA.weragantota, title: 'The Peacock Chariot', text: 'A king who built a chariot shaped like a peacock and taught it to fly. I only ever taught ink to run downhill. I envied him that.' },
  { id: 'lankapura-3', zone: ZoneId.Lankapura, near: LANKAPURA.vatika, title: 'Every Side of the Story', text: 'In one telling he is the villain; in another, the island’s greatest king. I copied out both and left the reader to choose. That is the only honest thing a scribe can do.' },
  // The Hill Country
  { id: 'kandy-1', zone: ZoneId.Kandy, near: KANDY.temple, title: 'The Procession', text: 'Once a year the whole city walks behind one golden casket, drumming and dancing for ten nights. I never wrote anything people would walk behind. Perhaps that was the trouble.' },
  { id: 'kandy-2', zone: ZoneId.Kandy, near: KANDY.peak, title: 'The Footprint', text: 'Every faith on the island climbs the same mountain to the same footprint and gives it a different name. Nobody quarrels on the steps. I have seen less peace in libraries.' },
  { id: 'kandy-3', zone: ZoneId.Kandy, near: KANDY.garden, title: 'Shade', text: 'Someone planted these palms knowing they would never sit under them. I have never planted anything for someone else to finish. I mean to start.' },
  // The Southern Shore
  { id: 'yala-1', zone: ZoneId.Yala, near: YALA.leopardRocks, title: 'Spots', text: 'No two leopards wear the same spots, and none of them asked me to draw them. I tried once to give one stripes. It looked at me until I rubbed them out.' },
  { id: 'yala-2', zone: ZoneId.Yala, near: YALA.reef, title: 'Under the Page', text: 'Below the waterline the colours do not need my ink at all. They were here before I learned to write, and they will be here when I have stopped.' },
  { id: 'yala-3', zone: ZoneId.Yala, near: YALA.field, title: 'Salt', text: 'Salt keeps a thing from rotting and stops anything new from growing. I spent years salting my own pages. They kept. Nothing grew.' },
  // The Middle Kingdom
  { id: 'china-1', zone: ZoneId.China, near: CHINA.buddha, title: 'The Patient One', text: 'They spent ninety years carving him out of the cliff so the river would grow calm. I have never had ninety years for anything. He looks as if he would wait ninety more.' },
  { id: 'china-2', zone: ZoneId.China, near: CHINA.pits, title: 'Eight Thousand Faces', text: 'The Emperor wanted an army for the next world, and every soldier was given a face of his own. Someone looked at each of those men long enough to remember him in clay. That is all a portrait is.' },
  { id: 'china-3', zone: ZoneId.China, near: CHINA.huangshan, title: 'The Sea of Cloud', text: 'On the Yellow Mountain the painters leave half the paper empty and call it cloud. I used to think that was cheating. Now I think it is the bravest stroke there is.' },
  // The Birch Kingdom
  { id: 'rus-1', zone: ZoneId.Rus, near: RUS.kizhi, title: 'No Nails', text: 'They built twenty-two domes without one nail, every log notched to hold the next. My grandfather said the master threw his axe in the lake when it was done, so no one could ever build another. I think he just wanted to sit down.' },
  { id: 'rus-2', zone: ZoneId.Rus, near: RUS.hut, title: 'Hen’s Legs', text: 'Every story here has the same old woman in it — sometimes she eats you, sometimes she gives you a ball of thread to find your way home. I asked Marfa which. She said it depends whether you were polite at the door.' },
  { id: 'rus-3', zone: ZoneId.Rus, near: RUS.oak, title: 'A Needle in an Egg', text: 'A man who hides his own death in a needle in an egg in a duck in a hare in a chest up a tree on an island is not afraid of dying. He is afraid of being found out. That is a different thing altogether.' },
  // The Green Sea
  { id: 'amazon-1', zone: ZoneId.Amazon, near: AMAZON.meeting, title: 'Two Rivers', text: 'The black river is black from the leaves it carries, and the brown is brown from the mountains it has worn away. They run side by side for miles without mixing. I think they are each waiting for the other to give in first.' },
  { id: 'amazon-2', zone: ZoneId.Amazon, near: AMAZON.kapok, title: 'The Oldest Tree', text: 'Iracema says the kapok was old when her grandmother’s grandmother was a girl, and that the dead climb it to reach the sky. I climbed it too. I did not reach the sky, but I could see the river all the way to the edge of the page.' },
  { id: 'amazon-3', zone: ZoneId.Amazon, near: AMAZON.tepui, title: 'The Lost World', text: 'On top of the tepui there are frogs that cannot swim and flowers that grow nowhere else. They have been up here alone so long that they have forgotten there is anything below. I envy them a little.' },
  // The Rhineland
  { id: 'rhine-1', zone: ZoneId.Rhine, near: RHINE.lorelei, title: 'Do Not Look Up', text: 'Every boatman says the same thing: keep your eyes on the water at the Lorelei. Not one of them can tell me what the song sounds like. They all say they never heard it. They all say it a little too quickly.' },
  { id: 'rhine-2', zone: ZoneId.Rhine, near: RHINE.witch, title: 'Pebbles and Breadcrumbs', text: 'Gretel says pebbles are better than breadcrumbs, because the birds do not eat them. She has carried one in her pocket every day for seventy years. I asked her if she was ever lost again. She said only once, and on purpose.' },
  { id: 'rhine-3', zone: ZoneId.Rhine, near: RHINE.castle, title: 'Six Hundred Years', text: 'They started building Cologne Cathedral, stopped for four hundred years with a crane still standing on the half-built tower, and then finished it. I like a city that is not in a hurry. The page will wait for me too.' },
  // Anatolia
  { id: 'anatolia-1', zone: ZoneId.Anatolia, near: ANATOLIA.valley, title: 'Houses in the Rock', text: 'In Göreme they do not build a house, they carve one. If the family grows, they carve another room. Elif says her kitchen was a church once, and before that a pigeon house. The pigeons still come back to visit.' },
  { id: 'anatolia-2', zone: ZoneId.Anatolia, near: ANATOLIA.gobekli, title: 'Before Everything', text: 'Halil says the circles were here before the farms, before the towns, before anyone wrote a single word. Somebody carved a fox into a stone so long ago that nobody remembers what a fox meant to them. It still looks like a fox.' },
  { id: 'anatolia-3', zone: ZoneId.Anatolia, near: ANATOLIA.nemrut, title: 'Facing the Sun', text: 'The king made the gods sit beside him on top of his own mountain, so that he would never have to look at the sunrise alone. The earthquakes knocked all their heads off. I find that I like them better this way.' },
  // Poland
  { id: 'poland-1', zone: ZoneId.Poland, near: POLAND.mine, title: 'Down in the Salt', text: 'The miners of Wieliczka carved a whole cathedral out of salt, three hundred feet underground — the floor, the chandeliers, the saints, all salt. Lick the wall, they tell visitors. Everybody does. Nobody admits it afterwards.' },
  { id: 'poland-2', zone: ZoneId.Poland, near: POLAND.wawel, title: 'The Shoemaker’s Sheep', text: 'They say a shoemaker named Skuba stuffed a sheepskin with sulphur and left it at the Dragon’s Den. The dragon ate it, drank half the Vistula to put out the fire, and burst. The shoemaker married the princess. The sheep was not asked.' },
  { id: 'poland-3', zone: ZoneId.Poland, near: C(ZoneId.Poland), title: 'The Broken Note', text: 'Every hour a trumpeter plays the hejnał from the tall tower of St Mary’s, and every hour he stops in the middle of a note — for the trumpeter who was shot through the throat warning the city of raiders seven hundred years ago. The city has never let him finish.' },
  // France
  { id: 'france-1', zone: ZoneId.France, near: FRANCE.mont, title: 'Faster Than a Galloping Horse', text: 'The tide in the bay comes in faster than a horse can gallop, the monks say, and pilgrims who misjudge it are never seen again. The monks have been saying it for a thousand years. They have also been charging for the boat for a thousand years.' },
  { id: 'france-2', zone: ZoneId.France, near: FRANCE.carnac, title: 'The Soldiers Turned to Stone', text: 'At Carnac they will tell you the stones were an army of soldiers chasing a saint, and he turned round and turned them all to stone. Three thousand of them, in rows. Nobody has explained why the soldiers lined up so neatly first.' },
  { id: 'france-3', zone: ZoneId.France, near: FRANCE.field, title: 'The Beast', text: 'For three years something killed in the Gévaudan, and the king sent hunters, and the hunters sent back wolves, and still it killed. In the end a farmer shot it. Nobody agreed what it was. The old women of the hills say it was never caught at all — only tired.' },
  // The Valley of Mexico
  { id: 'mexico-1', zone: ZoneId.Mexico, near: [260, -250] as const, title: 'The Eagle on the Cactus', text: 'The wanderers were told to build their city where they saw an eagle on a cactus, eating a snake. They found it on a swampy island in a lake. Any sensible people would have kept looking. They built the greatest city in the world there instead.' },
  { id: 'mexico-2', zone: ZoneId.Mexico, near: MEXICO.sun, title: 'The City Where Gods Were Made', text: 'When the people of Tenochtitlan found Teotihuacan it was already a ruin a thousand years old. They did not know who had built it, so they decided it must have been the gods, and that this was where the sun was born. Nobody has been able to prove them wrong.' },
  { id: 'mexico-3', zone: ZoneId.Mexico, near: MEXICO.field, title: 'The Rubber Ball', text: 'The ball is solid rubber and as heavy as a newborn child, and you may not touch it with your hands or feet — only hips, knees and elbows. Get it through the stone ring high on the wall and the game is won at once. In a whole lifetime, Xochitl says, she has seen it happen twice.' },
  // Ayutthaya and Hạ Long Bay
  { id: 'ayutthaya-1', zone: ZoneId.Ayutthaya, near: [-200, -60] as const, title: 'The City of Three Rivers', text: 'Ayutthaya was built on an island where three rivers meet, and for four hundred years every ship that came up from the sea had to bow to it. Visitors wrote home that it was bigger than London and had more gold on its roofs than any city they had seen. Most of them were exaggerating. Not by much.' },
  { id: 'ayutthaya-2', zone: ZoneId.Ayutthaya, near: AYUTTHAYA.buddha, title: 'The Head in the Roots', text: 'When the city fell, a stone Buddha’s head rolled into the roots of a young fig tree, and nobody came back for it. The tree grew up round it. Now the roots hold it gently at the height of a kneeling man, and everyone who passes kneels, so as not to stand taller than the Buddha.' },
  { id: 'ayutthaya-3', zone: ZoneId.Ayutthaya, near: [300, -40] as const, title: 'Where the Dragon Came Down', text: 'When an emperor from the north sent his fleet to take the bay, the mother dragon came down from the sky with her children and spat jewels into the sea, and the jewels became islands, and the fleet broke itself on them. The dragons liked the bay so much they stayed. The fishermen say they are still there, under the water, and that is why the sea is so green.' },
  // The Nile
  { id: 'nile-1', zone: ZoneId.Nile, near: [130, -40] as const, title: 'The City of a Hundred Gates', text: 'Thebes had so many temple gates that the Greeks, who saw it long after its best days, still called it the city of a hundred gates. The Egyptians just called it the City. There did not seem to be any need to say which.' },
  { id: 'nile-2', zone: ZoneId.Nile, near: [NILE.pyramids[0][0], NILE.pyramids[0][1]] as const, title: 'Names in Red Paint', text: 'The pyramid builders were not slaves, whatever the stories say. They were farmers who worked the season of the flood for bread and beer, and they formed themselves into gangs with names like the Friends of Khufu and the Drunkards of Menkaure, and painted those names in red inside the stones, where only the gods would read them.' },
  { id: 'nile-3', zone: ZoneId.Nile, near: NILE.field, title: 'The Weighing of the Heart', text: 'When you die, the Egyptians said, your heart is weighed on a scale against a feather. If it is lighter, you go on to the Field of Reeds, which is like Egypt but with no flies. If it is heavier, Ammit eats it, and that is the end of you. Everyone was buried with a scarab over the heart, telling it to keep quiet.' },
  // The Margin
  { id: 'margin-1', zone: ZoneId.Margin, near: MARGIN.desk, title: 'The Red Ink', text: 'I wanted a world with no ending, so I mixed an ink that would never dry. It never did. It spread.' },
  { id: 'margin-2', zone: ZoneId.Margin, near: MARGIN.field, title: 'The Blank Page', text: 'I left one page blank so there would always be room. The Blot found it before anyone else did.' },
  { id: 'margin-3', zone: ZoneId.Margin, near: C(ZoneId.Margin), title: 'To Whoever Holds the Brush', text: 'If you are reading this, you found the last of my pages. The rest of the story is yours. Write it in black.' },
];

export const LORE_PER_ZONE = 3;
/** Shards for finding every page in a zone. */
export const LORE_ZONE_BONUS = 300;

export function loreFor(zone: ZoneId): LorePage[] {
  return LORE.filter((p) => p.zone === zone);
}

/** Deterministic offset from the landmark (18–26 m), so every player finds the page in the same place. */
export function loreSpot(p: LorePage): [number, number] {
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = (h % 360) * (Math.PI / 180);
  const r = 18 + (h % 9);
  return [p.near[0] + Math.cos(a) * r, p.near[1] + Math.sin(a) * r];
}
