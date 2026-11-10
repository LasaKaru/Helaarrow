/**
 * Companion side stories (F33). Every recruited ally has a three-chapter
 * story of their own, unlocked as your bond grows (bond 2, 3 and 4). Talk
 * to them while they follow you to begin a chapter. Goals work wherever you
 * are or send you somewhere that matters to them; finishing the last chapter
 * makes their ability come round faster and pays a keepsake.
 */
import { CITIES, HIGHLANDS, JOSEON, LANKA, SILK, ANGKOR, HIMAL, MARGIN, WONDERS, YAMATO, CHINA, RUS, AMAZON, RHINE, ANATOLIA, POLAND, FRANCE, MEXICO, AYUTTHAYA, NILE, ZoneId } from './terrain';

export type SideGoal =
  | { kind: 'banish'; count: number }
  | { kind: 'count'; stat: 'headshot' | 'reaction' | 'perfect' | 'mask'; count: number }
  | { kind: 'zone'; zone: ZoneId }
  | { kind: 'reach'; zone: ZoneId; x: number; z: number; radius: number; place: string }
  | { kind: 'warden'; zone: ZoneId };

export interface SideChapter {
  title: string;
  /** What they tell you when the chapter begins. */
  intro: string[];
  objective: string;
  goal: SideGoal;
  /** What they say when it is done. */
  outro: string;
}

export interface SideStory {
  ally: string;
  title: string;
  chapters: [SideChapter, SideChapter, SideChapter];
  /** Keepsake for the last chapter. */
  reward: { shards: number; item?: string };
}

/** Bond level that unlocks each chapter. */
export const SIDE_BOND = [2, 3, 4] as const;
/** The ability cooldown multiplier once an ally's story is finished. */
export const SIDE_ABILITY_BONUS = 0.75;

const city = (z: ZoneId, place: string, r = 14): SideGoal => ({ kind: 'reach', zone: z, x: CITIES[z].x, z: CITIES[z].z, radius: r, place });
const at = (z: ZoneId, p: readonly [number, number], place: string, r = 16): SideGoal => ({ kind: 'reach', zone: z, x: p[0], z: p[1], radius: r, place });

export const SIDE_STORIES: readonly SideStory[] = [
  {
    ally: 'edmund', title: 'The Last Yeoman', reward: { shards: 600, item: 'charm-sun' },
    chapters: [
      { title: 'A Watchman’s Count', intro: ['Ravensmoor’s watch was forty bows once. I am what is left.', 'Help me keep the count — one Yaksha for every name on the watch roll.'], objective: 'Banish Yakshas beside Edmund', goal: { kind: 'banish', count: 40 }, outro: 'Forty. Every name on the roll has had its arrow.' },
      { title: 'Clothyard Shafts', intro: ['My father could split a willow wand at a hundred paces. I never could.', 'Show me how you do it — clean shots to the head.'], objective: 'Land headshots with Edmund at your side', goal: { kind: 'count', stat: 'headshot', count: 15 }, outro: 'You aim like he did. Like you already know where the arrow is going.' },
      { title: 'The Bell Tower', intro: ['There is one thing I have not done since the watch fell. I have not rung the bell.', 'Come with me to Ravensmoor. I want to ring it with someone beside me.'], objective: 'Return with Edmund to the heart of Ravensmoor', goal: city(ZoneId.Meadows, 'Ravensmoor'), outro: 'Hear that? Forty years of quiet, and the bell still knows the tune.' },
    ],
  },
  {
    ally: 'leela', title: 'Charts of the Monsoon', reward: { shards: 600, item: 'charm-lotus' },
    chapters: [
      { title: 'Dead Reckoning', intro: ['A pilot learns to read the sea by counting. Waves, stars, gulls.', 'Count with me — the ink tides answer to reactions. Make them sing.'], objective: 'Set off ink reactions with Leela', goal: { kind: 'count', stat: 'reaction', count: 12 }, outro: 'You have a pilot’s hands. Every reaction lands where you meant it.' },
      { title: 'The Lion Rock', intro: ['My mother charted the coast from the top of Sigiriya. Said you could see the monsoon coming a day away.', 'I have never been up. Will you come?'], objective: 'Climb to Sigiriya with Leela', goal: at(ZoneId.Lanka, LANKA.sigiriya, 'Sigiriya', 30), outro: 'There — the grey line on the sea. She was right. You can see it coming.' },
      { title: 'Safe Harbour', intro: ['Galle has kept me all my life. Today I want to bring something back to it.', 'Clear the Yakshas from the coast road and walk home with me.'], objective: 'Walk home into Galle with Leela', goal: city(ZoneId.Lanka, 'Galle'), outro: 'Home. And for once, nobody needs piloting out.' },
    ],
  },
  {
    ally: 'ada', title: 'The Case of the Missing Ink', reward: { shards: 600, item: 'charm-han' },
    chapters: [
      { title: 'Observation', intro: ['Every Yaksha that wears a mask is hiding something. I mean to know what.', 'Break their masks and let me look underneath.'], objective: 'Shatter Sanni masks with Ada', goal: { kind: 'count', stat: 'mask', count: 6 }, outro: 'Under every mask the same red ink. The same hand. Interesting.' },
      { title: 'The Colosseum Ledger', intro: ['The red ink was bought, not made, before Morwen ground her own. Bought in Kingsbridge.', 'The ledger is hidden at the Colosseum. Shall we?'], objective: 'Search the Colosseum with Ada', goal: at(ZoneId.Wonders, WONDERS.colosseum, 'the Colosseum', 30), outro: 'A ledger page, and one name on it in every column. The Scribe’s own seal.' },
      { title: 'Elementary', intro: ['The Scribe bought the first red ink himself. Then he hid the receipt in the Margin, of all places.', 'Take me to his desk. I want to close this case where it opened.'], objective: 'Bring Ada to the Scribe’s Desk in the Margin', goal: at(ZoneId.Margin, MARGIN.desk, 'the Scribe’s Desk', 26), outro: 'Case closed. Not a villain after all — just a man who made one mistake and kept writing to escape it.' },
    ],
  },
  {
    ally: 'isla', title: 'The Piper’s Lament', reward: { shards: 600, item: 'mat-ember' },
    chapters: [
      { title: 'The Long Shot', intro: ['A ghillie earns her name with one shot at the end of a long stalk.', 'Make me a perfect draw. Then another.'], objective: 'Loose perfect shots with Isla beside you', goal: { kind: 'count', stat: 'perfect', count: 12 }, outro: 'Clean. Quiet. You would make a fine stalker on the bens.' },
      { title: 'The Stones of Callan', intro: ['The singing stones gave the pipes their tune. They have been silent since the mist came.', 'Walk the circle with me.'], objective: 'Walk the Stones of Callan with Isla', goal: at(ZoneId.Highlands, HIGHLANDS.stones, 'the Stones of Callan', 22), outro: 'Hear that? Faint, but they are humming again.' },
      { title: 'For the Fallen', intro: ['I play the lament at every burial. I never played it for the watch on the castle wall.', 'Stand with me at the castle while I play.'], objective: 'Stand with Isla below the Grey Lady’s castle', goal: at(ZoneId.Highlands, HIGHLANDS.castle, 'the castle', 24), outro: 'There. They have their tune at last. Thank you for listening.' },
    ],
  },
  {
    ally: 'tomoe', title: 'The Way of the Bow', reward: { shards: 600, item: 'charm-kyo' },
    chapters: [
      { title: 'One Hundred Petals', intro: ['My teacher made me shoot until I had split a hundred falling petals.', 'We will not wait for petals. Yakshas will do.'], objective: 'Banish Yakshas beside Tomoe', goal: { kind: 'banish', count: 50 }, outro: 'A hundred petals. My teacher would have grumbled and said nothing — his highest praise.' },
      { title: 'A Thousand Gates', intro: ['I was given my bow at the shrine of a thousand gates. I owe the fox there a visit.', 'Come and bow with me.'], objective: 'Walk the torii hill with Tomoe', goal: at(ZoneId.Yamato, YAMATO.inari, 'the Thousand Gates', 24), outro: 'The foxes are quiet tonight. I think they approve of you.' },
      { title: 'The Storm Returns', intro: ['Ō-Tengu taught swordsmen once. I want him to see what an archer can do.', 'Face him again with me.'], objective: 'Defeat Ō-Tengu with Tomoe', goal: { kind: 'warden', zone: ZoneId.Yamato }, outro: 'Even the storm bows. Thank you, friend. My bow is yours wherever the road goes.' },
    ],
  },
  {
    ally: 'seoyeon', title: 'Five Darts', reward: { shards: 600, item: 'charm-han' },
    chapters: [
      { title: 'The King’s Contest', intro: ['I won the king’s contest with five darts in the time others loosed one.', 'Show me speed — and let the ink do the rest.'], objective: 'Set off ink reactions with Seo-yeon', goal: { kind: 'count', stat: 'reaction', count: 15 }, outro: 'Fast enough to make the court archers jealous.' },
      { title: 'Hwaseong Walls', intro: ['The fortress walls still have the marks of Bulgasari’s teeth.', 'Walk them with me. I want to remember what we stood against.'], objective: 'Walk the walls of Hwaseong with Seo-yeon', goal: at(ZoneId.Joseon, JOSEON.fortress, 'Hwaseong', 30), outro: 'Teeth marks in stone. And we are still standing.' },
      { title: 'The Gate of Light', intro: ['The palace gate is open now, every day. I want to stand guard there one more time — with you.'], objective: 'Return to Hanyang with Seo-yeon', goal: city(ZoneId.Joseon, 'Hanyang'), outro: 'Open gates, black ink, and a friend at my side. That is enough for one archer.' },
    ],
  },
  {
    ally: 'chenda', title: 'The Dance of the Reliefs', reward: { shards: 600, item: 'charm-lotus' },
    chapters: [
      { title: 'Steps of the Hunt', intro: ['Every step of the apsara dance is a step of the hunt. Let me teach you.', 'Banish with me, and keep moving.'], objective: 'Banish Yakshas beside Chenda', goal: { kind: 'banish', count: 40 }, outro: 'You dance badly and shoot beautifully. We will work on the dancing.' },
      { title: 'Roots of Ta Prohm', intro: ['My grandmother danced at Ta Prohm before the roots took it.', 'I want to dance there once. Watch the treeline for me.'], objective: 'Go to Ta Prohm with Chenda', goal: at(ZoneId.Angkor, ANGKOR.taprohm, 'Ta Prohm', 26), outro: 'The roots held still while I danced. I think the old temple remembered.' },
      { title: 'The Four Faces', intro: ['The faces of the Bayon smile in all four directions. They say they saw everything the Scribe carved.', 'Ask them with me.'], objective: 'Stand among the faces of the Bayon with Chenda', goal: at(ZoneId.Angkor, ANGKOR.bayon, 'the Bayon', 26), outro: 'They smile because they know how the story ends. So do I, now.' },
    ],
  },
  {
    ally: 'aigerim', title: 'Wings over the Steppe', reward: { shards: 600, item: 'charm-sun' },
    chapters: [
      { title: 'The Eagle’s Eye', intro: ['My eagle never misses the head. Neither should we.', 'Show her what you can do.'], objective: 'Land headshots with Aigerim at your side', goal: { kind: 'count', stat: 'headshot', count: 15 }, outro: 'She screamed twice. That means she likes you.' },
      { title: 'The Caravanserai', intro: ['My father traded horses at the caravanserai. They still keep his stall.', 'Ride with me — no, walk, the horses would gossip.'], objective: 'Visit the caravanserai with Aigerim', goal: at(ZoneId.SilkRoad, SILK.caravanserai, 'the caravanserai', 26), outro: 'His stall, his bell, his terrible tea. Thank you for coming.' },
      { title: 'The Dune Warden', intro: ['Azhdaha took my father’s last caravan. My eagle has found its lair again.', 'Help me finish it.'], objective: 'Defeat Azhdaha with Aigerim', goal: { kind: 'warden', zone: ZoneId.SilkRoad }, outro: 'The dunes are quiet. My eagle and I will fly wherever you walk.' },
    ],
  },
  {
    ally: 'karma', title: 'The Butter-Lamp Sutra', reward: { shards: 600, item: 'mat-ember' },
    chapters: [
      { title: 'A Quiet Mind', intro: ['A quiet mind draws a steady bow. A loud one draws Yakshas.', 'Let us practise. Perfect draws only.'], objective: 'Loose perfect shots with Karma beside you', goal: { kind: 'count', stat: 'perfect', count: 12 }, outro: 'Steady. The lamps would not have flickered once.' },
      { title: 'The Singing Crystal', intro: ['High on the mountain there is a crystal that sings the sutras by itself.', 'Climb with me. It is good for the breath.'], objective: 'Climb to the singing crystal with Karma', goal: at(ZoneId.Himalaya, HIMAL.crystal, 'the singing crystal', 26), outro: 'Hear it? Om… it never stops. Neither should we.' },
      { title: 'Against the Sun', intro: ['The Migoi walked around the chorten against the sun, and the prayers unravelled.', 'Help me set them turning the right way again.'], objective: 'Defeat the Migoi with Karma', goal: { kind: 'warden', zone: ZoneId.Himalaya }, outro: 'The wheels turn sunwise. My lamp will burn for you, archer, wherever you go.' },
    ],
  },
  // Phase 10 (X6): the companions of the five newest lands.
  {
    ally: 'lanying', title: 'The Bell and the Bolt', reward: { shards: 600, item: 'charm-sun' },
    chapters: [
      { title: 'Grandfather’s Crossbow', intro: ['My grandfather built this crossbow from the timbers of a temple bell.', 'He said it would only shoot straight for someone who never wastes a bolt. Let us find out if I am that someone.'], objective: 'Land perfect draws with Lan Ying at your side', goal: { kind: 'count', stat: 'perfect', count: 20 }, outro: 'Twenty, and not one wasted. He would have grumbled anyway. That was his way of being proud.' },
      { title: 'The Fading Peaks', intro: ['The painters say the karsts are the oldest picture in the world.', 'I want to stand where they stood and see them with my own eyes before anything else fades.'], objective: 'Stand among the karsts of the Li River', goal: at(ZoneId.China, [CHINA.karsts[0][0] + 30, CHINA.karsts[0][1] + 30], 'the Li River karsts', 30), outro: 'They are still there. A little greyer, perhaps. We will put the colour back.' },
      { title: 'The Watch Is Never Over', intro: ['A watch officer does not go home until the dawn bell.', 'The Middle Kingdom’s Warden is still out there. Until it falls, my watch is not over.'], objective: 'Defeat the Warden of the Middle Kingdom with Lan Ying beside you', goal: { kind: 'warden', zone: ZoneId.China }, outro: 'Dawn bell. My watch is over — and I would like to start another, beside you.' },
    ],
  },
  {
    ally: 'vasilisa', title: 'What the Doll Said', reward: { shards: 600, item: 'charm-feather' },
    chapters: [
      { title: 'Wolves at the Edge', intro: ['The doll says there are more wolves this winter than last, and that they are not really wolves.', 'Help me thin them before they reach the villages.'], objective: 'Banish Yakshas beside Vasilisa', goal: { kind: 'banish', count: 40 }, outro: 'Forty. The doll says that is enough for now. She also says thank you, which she rarely does.' },
      { title: 'The Island Church', intro: ['My mother was married in the wooden church on the island, under the twenty-two domes.', 'I would like to see it again, with someone who will keep watch while I look.'], objective: 'Visit the wooden church on the island', goal: at(ZoneId.Rus, [RUS.kizhi[0], RUS.kizhi[1]], 'the island church', 22), outro: 'Not one nail in it, you know. Just wood and patience. Like a good bow.' },
      { title: 'Koschei’s Needle', intro: ['Every story my grandmother told ended with the Deathless one.', 'The doll says that if we beat the Birch Kingdom’s Warden, the story finally ends properly.'], objective: 'Defeat the Warden of the Birch Kingdom with Vasilisa beside you', goal: { kind: 'warden', zone: ZoneId.Rus }, outro: 'The end. A proper one. Now the doll wants a new story — and she says it should be about you.' },
    ],
  },
  {
    ally: 'jaci', title: 'The Black Water', reward: { shards: 600, item: 'charm-lotus' },
    chapters: [
      { title: 'Moth Wings', intro: ['In the village we learn on moths: a dart through the wing, never the body.', 'Show me you can be that careful with an arrow.'], objective: 'Land headshots with Jaci at your side', goal: { kind: 'count', stat: 'headshot', count: 15 }, outro: 'Careful as a moth-hunter. My grandmother would let you into the longhouse for that.' },
      { title: 'Where the Rivers Meet', intro: ['The black river and the brown river run side by side for miles and never mix.', 'I want to show you the place. It is where I go to think.'], objective: 'Reach the Meeting of the Waters', goal: at(ZoneId.Amazon, [AMAZON.meeting[0], AMAZON.meeting[1]], 'the Meeting of the Waters', 26), outro: 'Two waters, one river. Like us, I think — different, going the same way.' },
      { title: 'The Great Serpent', intro: ['Boiúna sleeps in the deep water and wakes when the forest is sick.', 'The Green Sea’s Warden keeps her angry. Let us take its anger away.'], objective: 'Defeat the Warden of the Green Sea with Jaci beside you', goal: { kind: 'warden', zone: ZoneId.Amazon }, outro: 'The river is quiet. I will come with you wherever you go next — but I will always come back here.' },
    ],
  },
  {
    ally: 'ulrich', title: 'The Champion of Triberg', reward: { shards: 600, item: 'charm-elephant' },
    chapters: [
      { title: 'Five Years Running', intro: ['They asked me to stop entering the shooting match. Very politely.', 'So let us have a match of our own: a reaction for every ring I ever won.'], objective: 'Set off ink reactions with Ulrich at your side', goal: { kind: 'count', stat: 'reaction', count: 20 }, outro: 'You win. I think. I lost count somewhere around the cake.' },
      { title: 'The Cuckoo Clock', intro: ['My uncle carved the great cuckoo clock in Triberg, every last leaf.', 'Walk me there? I promised him I would check it still keeps time.'], objective: 'Visit Triberg’s great cuckoo clock', goal: at(ZoneId.Rhine, [RHINE.witch[0] + 40, RHINE.witch[1] + 60], 'the Black Forest', 34), outro: 'Still keeping time, and still a minute fast. He would be furious. I will not tell him.' },
      { title: 'The Siren’s Song', intro: ['The boatmen will not sing on the Rhine any more. Something is singing for them.', 'Let us go and make it stop, so they can start again.'], objective: 'Defeat the Warden of the Rhineland with Ulrich beside you', goal: { kind: 'warden', zone: ZoneId.Rhine }, outro: 'Listen — someone is singing on the water. Badly. That is how you know it is a boatman.' },
    ],
  },
  {
    ally: 'kaya', title: 'Never Look Back', reward: { shards: 600, item: 'charm-sun' },
    chapters: [
      { title: 'Three Before the First', intro: ['My mother could loose three arrows before the first one landed. I can do two and a half.', 'Help me practise — every Yaksha is a target.'], objective: 'Banish Yakshas beside Kaya', goal: { kind: 'banish', count: 40 }, outro: 'Three. I did three. Did you see? Do not tell me if you did not see.' },
      { title: 'The White Terraces', intro: ['The white terraces of Pamukkale look like snow in summer.', 'I have ridden past them a hundred times and never once stopped. Stop with me.'], objective: 'Stand on the white terraces of Pamukkale', goal: at(ZoneId.Anatolia, [ANATOLIA.pamukkale[0], ANATOLIA.pamukkale[1]], 'the terraces of Pamukkale', 28), outro: 'Warm water, white stone, and no horse to hold. I could get used to stopping.' },
      { title: 'The One Eye', intro: ['Tepegöz has one eye, and it is always hungry.', 'Anatolia’s Warden must fall before it eats another morning.'], objective: 'Defeat the Warden of Anatolia with Kaya beside you', goal: { kind: 'warden', zone: ZoneId.Anatolia }, outro: 'The sun came up pink, then gold. Where next? I will race you.' },
    ],
  },
  {
    ally: 'janosik', title: 'The Highwayman’s Ballad', reward: { shards: 620, item: 'charm-sun' },
    chapters: [
      { title: 'A Toll on Yakshas', intro: ['The highlanders sing that I took from the rich and gave to the poor.', 'Today we take from the Yakshas and give to nobody. Keep count for me.'], objective: 'Banish Yakshas beside Janosik', goal: { kind: 'banish', count: 40 }, outro: 'Forty! The ballad will need a new verse, and the fiddlers hate learning new verses.' },
      { title: 'The Sleeping Knights', intro: ['Under Giewont there is a cave, they say, full of knights asleep on their horses until Poland needs them.', 'Walk with me to Morskie Oko. I want to see if they have woken up yet.'], objective: 'Stand on the shore of Morskie Oko', goal: at(ZoneId.Poland, [POLAND.lake[0] - POLAND.lakeR - 6, POLAND.lake[1]], 'Morskie Oko', 12), outro: 'Still asleep. Good. It means we are doing all right without them.' },
      { title: 'The Dragon of Wawel', intro: ['A shoemaker beat that dragon once with a sheep full of sulphur.', 'I have no sheep, but I have you. Poland’s Warden falls today.'], objective: 'Defeat the Warden of Poland with Janosik beside you', goal: { kind: 'warden', zone: ZoneId.Poland }, outro: 'Down he goes, and not a sheep harmed! Come — the shepherds are lighting the fires on every ridge from here to Slovakia.' },
    ],
  },
  {
    ally: 'aurore', title: 'The Poacher’s Sprig', reward: { shards: 640, item: 'charm-sun' },
    chapters: [
      { title: 'Out of Season', intro: ['The gamekeepers say I take what is not mine.', 'Yakshas are nobody’s. Let us take as many as we like.'], objective: 'Banish Yakshas beside Aurore', goal: { kind: 'banish', count: 40 }, outro: 'Forty, and not a gamekeeper in sight. I shall leave a sprig of lavender on every one.' },
      { title: 'The Double Stair', intro: ['At Chambord there is a staircase where two people can climb and never meet.', 'I have always wanted to go up one side while a gamekeeper goes up the other. Walk me there.'], objective: 'Stand before the château of Chambord', goal: at(ZoneId.France, [FRANCE.chambord[0], FRANCE.chambord[1] - 34], 'Chambord', 12), outro: 'No gamekeepers today. A pity — I had such a good joke ready.' },
      { title: 'The Beast in the Pines', intro: ['The king’s hunters never caught the Beast of the Gévaudan.', 'They were hunters. I am a poacher. France’s Warden falls today.'], objective: 'Defeat the Warden of France with Aurore beside you', goal: { kind: 'warden', zone: ZoneId.France }, outro: 'There. The Beast is tired at last, and so am I. Wake me in the next land — and save me the best deer.' },
    ],
  },
  {
    ally: 'citlali', title: 'The Star Who Came South', reward: { shards: 660, item: 'charm-sun' },
    chapters: [
      { title: 'Wild Archers', intro: ['The lake people call my people wild because we hunt with bows instead of spears.', 'Let us show them how the wild shoot. Count with me.'], objective: 'Banish Yakshas beside Citlali', goal: { kind: 'banish', count: 40 }, outro: 'Forty. In the north we would call that a quiet afternoon. Down here they will write songs.' },
      { title: 'Where the Sun Was Born', intro: ['They say the sun was born on top of the great pyramid at Teotihuacan.', 'I have never stood anywhere a sun was born. Walk with me to its foot.'], objective: 'Stand before the Pyramid of the Sun', goal: at(ZoneId.Mexico, [MEXICO.sun[0], MEXICO.sun[1] - MEXICO.sunHalf - 10], 'the Pyramid of the Sun', 12), outro: 'It is warm, even the stone. Perhaps they were right about the sun.' },
      { title: 'The Crocodile', intro: ['Cipactli is the crocodile the gods tore apart to make the earth. It seems it wants to be whole again.', 'The valley’s Warden falls today — one arrow at a time.'], objective: 'Defeat the Warden of the Valley of Mexico with Citlali beside you', goal: { kind: 'warden', zone: ZoneId.Mexico }, outro: 'The sun is climbing again. Where now? Somewhere with a desert, I hope. I miss being thirsty.' },
    ],
  },
  {
    ally: 'mai', title: 'The Pearl Diver’s Daughter', reward: { shards: 680, item: 'charm-lotus' },
    chapters: [
      { title: 'Sea Legs', intro: ['On the junk, my grandmother made me shoot gulls off the mast while the boat rolled.', 'Dry land is easy. Count with me.'], objective: 'Banish Yakshas beside Mai', goal: { kind: 'banish', count: 40 }, outro: 'Forty! And not one of them was moving with the waves. That is almost cheating.' },
      { title: 'The Head in the Roots', intro: ['In the rice country there is a Buddha whose head a tree has held for four hundred years.', 'My grandmother told me to kneel to it if I ever came this way. Walk with me?'], objective: 'Kneel before the Buddha in the banyan', goal: at(ZoneId.Ayutthaya, [AYUTTHAYA.buddha[0], AYUTTHAYA.buddha[1] - 8], 'the Buddha in the banyan', 10), outro: 'The roots are so gentle with it. I did not know a tree could be gentle.' },
      { title: 'The Serpent', intro: ['Thuồng Luồng wants to be a dragon. My grandmother says a serpent with a pearl is still a serpent.', 'The bay’s Warden falls today — one arrow at a time.'], objective: 'Defeat the Warden of Ayutthaya and Hạ Long Bay with Mai beside you', goal: { kind: 'warden', zone: ZoneId.Ayutthaya }, outro: 'The islands are green to the top. Where next? Somewhere dry, please. I have had enough water to last me until lunch.' },
    ],
  },
  {
    ally: 'kiya', title: 'The Bow of Ta-Seti', reward: { shards: 700, item: 'charm-sun' },
    chapters: [
      { title: 'The Land of the Bow', intro: ['In Egypt they paint us on their walls with our bows, so everyone knows who to hire.', 'Let us give them something new to paint. Count with me.'], objective: 'Banish Yakshas beside Kiya', goal: { kind: 'banish', count: 40 }, outro: 'Forty. Somewhere a scribe is already mixing the paint.' },
      { title: 'The Singing Giant', intro: ['They say one of the two stone giants on the west bank sings at dawn.', 'I have never heard a stone sing. Walk with me to their feet?'], objective: 'Stand before the Colossi of Memnon', goal: at(ZoneId.Nile, [NILE.colossi[0] + 12, NILE.colossi[1]], 'the Colossi of Memnon', 12), outro: 'Nothing. Perhaps it only sings for kings. Or perhaps it is shy.' },
      { title: 'The Devourer', intro: ['Ammit eats the names of the dead. I would like to keep mine, thank you.', 'The Nile’s Warden falls today — one arrow at a time.'], objective: 'Defeat the Warden of the Nile with Kiya beside you', goal: { kind: 'warden', zone: ZoneId.Nile }, outro: 'The names are back on the walls. And mine? I shall have to earn a wall first. Where next?' },
    ],
  },
];

export interface SideProgress {
  /** Chapters finished (0–3). */
  done: number;
  /** The chapter in progress, if any, and its count. */
  active: boolean;
  count: number;
}

export function sideStory(ally: string): SideStory | null {
  return SIDE_STORIES.find((s) => s.ally === ally) ?? null;
}

/** The next chapter this ally can tell at a bond level (null if none yet, or all done). */
export function nextChapter(ally: string, p: SideProgress, bond: number): SideChapter | null {
  const s = sideStory(ally);
  if (!s || p.done >= s.chapters.length || bond < SIDE_BOND[p.done]) return null;
  return s.chapters[p.done];
}

export function parseSide(raw: unknown): Record<string, SideProgress> {
  const out: Record<string, SideProgress> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!sideStory(k) || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const done = typeof o.done === 'number' ? Math.max(0, Math.min(3, Math.floor(o.done))) : 0;
    out[k] = { done, active: o.active === true && done < 3, count: typeof o.count === 'number' && o.count > 0 ? Math.floor(o.count) : 0 };
  }
  return out;
}
