import { LORE } from './lore';
import { FAMILIES } from './families';
import { CHAMPIONS } from './champions';
/**
 * The Lore Codex (README §16.3): entries the player fills in by exploring,
 * fighting and playing. Places unlock on approach, creatures when met,
 * inks and reactions when used, weather when lived through.
 */
import { MASKS } from './masks';
import { HEROES } from './heroes';
import { INKS } from './inks';
import { REACTIONS } from './reactions';
import { WEATHER, WEATHER_KINDS } from './weather';

/** Seasons (README §8.5): each one changes the land and how you fight in it. */
const SEASON_LORE: [string, string, string][] = [
  ['spring', 'Spring', 'Cherry blossom in Yamato and petals on the wind; spring rain in the valleys. In the tropics it is the dry season, when the tanks run low and red dust blows.'],
  ['summer', 'Summer', 'Long green days and summer thunderstorms. On the Silk Road the sandstorms are at their fiercest; in Angkor the first monsoon clouds build.'],
  ['autumn', 'Autumn', 'The maples of Joseon turn red and the broadleaf woods go gold; morning mist lies in the valleys. In Lanka and Angkor the monsoon rain falls most days.'],
  ['winter', 'Winter', 'Snow lies on the meadows, the highlands and the eastern valleys, and still water freezes hard enough to walk on. Crimson fire dies quickly in falling snow.'],
];

export type CodexCategory = 'places' | 'yakshas' | 'masks' | 'inks' | 'reactions' | 'wildlife' | 'weather' | 'heroes' | 'festivals' | 'lore';

export interface CodexEntry {
  id: string;
  cat: CodexCategory;
  title: string;
  text: string;
  /** How to find it, shown while locked. */
  hint: string;
}

export const CODEX_CATEGORIES: [CodexCategory, string][] = [
  ['places', 'Places'], ['yakshas', 'Yakshas'], ['masks', 'Sanni Masks'], ['inks', 'Inks'], ['reactions', 'Reactions'],
  ['wildlife', 'Wildlife'], ['weather', 'Weather'], ['heroes', 'Heroes'], ['festivals', 'Festivals'], ['lore', 'Lore Pages'],
];

const PLACES: [string, string][] = [
  ['Ravensmoor', 'A walled town of timber and slate hidden in the meadow’s south-east, where the first scribes lodged. Its spire still rings at dusk.'],
  ['Galle Fort', 'Ramparts, arcades and a white lighthouse on the island’s southern edge — a trading city the Yakshas never found, until now.'],
  ['Kingsbridge', 'Brick terraces and a great clock tower in the Atlas’s north-west, built by scribes who missed the rain of home.'],
  ['Mesa Castle', 'A fortress the scribes drew first and finished last. Its towers still lack doors.'],
  ['Black Cathedral', 'Inked in a single stroke by a scribe who refused to lift the pen. Nobody prays here twice.'],
  ['North Colonnade', 'A line of columns that once held up the sky over the meadow.'],
  ['East Colonnade', 'Its twin. When the two are aligned at dawn, the shadows spell a word no one remembers.'],
  ['West Gate', 'A gate with no wall. The Yakshas walk around it; archers walk through it, out of respect.'],
  ['The Monolith', 'A black slab where the First Scribe tested her ink. It has never dried.'],
  ['South Cathedral', 'Half-erased by rain. The missing half still rings its bells.'],
  ['Hollow Gate', 'The arch the colour fled through when the Yakshas woke.'],
  ['Warden’s Ring', 'A circle of standing stones where the meadow’s Warden sleeps beneath a mask of fire.'],
  ['Sigiriya', 'The Lion Rock: a fifth-century fortress-palace on a sheer granite column, with water gardens at its feet and frescoes on its walls.'],
  ['Lion Gate', 'Two colossal stone paws mark the last climb to the summit. The lion’s head that once stood above them is long gone.'],
  ['Water Gardens', 'Symmetrical pools and fountains fed by underground channels, still working after fifteen centuries.'],
  ['Nine Arch Bridge', 'The “Bridge in the Sky” near Ella: nine stone arches carrying the railway across a jungle valley, built without steel.'],
  ['Tea Estate', 'Terraced hills of Ceylon tea, plucked by hand two leaves and a bud at a time.'],
  ['Village', 'Tiled roofs, a dansal by the road, and a tuk-tuk always ready to go.'],
  ['Lotus Tower', 'Colombo’s lotus-bud tower on the far horizon, the tallest point in the island’s sky.'],
  ['Colosseum', 'The great amphitheatre of Rome. In the atlas its sand still remembers every footstep.'],
  ['Taj Mahal', 'A white marble mausoleum built for love, mirrored in its long garden pools.'],
  ['El Castillo', 'The stepped pyramid of Kukulcán at Chichén Itzá. At the equinox a serpent of shadow crawls down its stairs.'],
  ['Great Wall', 'A dragon’s spine of stone across mountains and deserts, watched from its beacon towers.'],
  ['Petra', 'A city carved into rose-red cliffs, its Treasury hidden at the end of a narrow canyon.'],
  ['Machu Picchu', 'An Inca citadel on a ridge in the clouds, its terraces stitched to the mountain.'],
  ['Statue Peak', 'A giant figure with open arms watches over the atlas from the highest summit.'],
  ['Dunmarrow', 'A granite burgh of crow-stepped gables at the top of the atlas, its keep watching the loch through a year of grey mist.'],
  ['Eilean Mhor Castle', 'A castle on an island in the loch, joined to nothing. The Grey Lady keeps her court there and the mist keeps her company.'],
  ['Stones of Callan', 'A ring of standing stones older than the scribes. When the wind is right, they sing.'],
  ['Glen Viaduct', 'A curving viaduct of many arches striding across the glen, built for a train that has not yet been drawn.'],
  ['Loch Dubh', 'The Black Loch: long, deep and cold. Water-horses are said to graze its shallows at dusk.'],
  ['Ben Ardach', 'The highest ben in the north, snow on its shoulders all year round.'],
  ['Old Man of Storr', 'A crooked pinnacle of rock on a broken ridge, like a giant’s finger pointing at the sky.'],
  ['Kyōhana', 'A castle town of plaster and dark lattice, tile roofs sweeping up at the eaves, lanterns along every lane and a five-storey pagoda over the square.'],
  ['Golden Pavilion', 'A three-storey temple hall covered in gold leaf, standing on its island in the mirror of the lake. Each floor is built in a different style.'],
  ['Floating Torii', 'A great vermilion gate standing in the water. At high tide the shrine seems to float; at low tide you can walk out to touch it.'],
  ['White Heron Castle', 'A white castle of plastered gables rising in tiers above its stone walls, said to look like a heron taking flight.'],
  ['Mountain of a Thousand Torii', 'Inari’s hill, wound with tunnels of vermilion gates given by grateful merchants. The foxes who guard it carry keys in their mouths.'],
  ['Five-Storey Pagoda', 'A wooden tower of five roofs around a single central pillar that sways with earthquakes and never falls.'],
  ['Great Buddha Hall', 'Once the largest wooden building in the world, raised to shelter a bronze Buddha fifteen metres tall.'],
  ['Keyhole Tomb', 'A kofun: an emperor’s burial mound shaped like a keyhole, ringed by a moat and watched by clay haniwa figures. Older than any temple here.'],
  ['Field of Swords', 'An old battlefield where two great armies met. The grass still grows in rows, like an army waiting for the order.'],
  ['The Sacred Mountain', 'A perfect snow-capped cone on the northern horizon. Poets have climbed it for a thousand years to watch the sun rise.'],
  ['Hanyang', 'The capital of the kingdom: hanok houses of white walls and dark curved tiles, a bell pavilion on the square and a stone wall over the hills.'],
  ['Gyeongbok Palace', 'The main palace of the kingdom, its throne hall raised on a two-tier stone terrace and painted in the five colours of dancheong.'],
  ['Gate of Light', 'The great gate of the palace: three arched tunnels in a stone base under a two-tier pavilion. Only the king walked through the middle one.'],
  ['Temple of the Buddha Land', 'A mountain temple built on stone terraces, reached by the Blue Cloud and White Cloud stairs. Its twin pagodas stand in the courtyard.'],
  ['Fortress of Hwaseong', 'A fortress wall of stone and brick with watchtowers, gates and hidden sally ports, built by a king to honour his father.'],
  ['Star-Gazing Tower', 'Cheomseongdae: a bottle-shaped tower of 362 stones, one for each day of the lunar year, from which astronomers watched the sky.'],
  ['Dolmen Field', 'Great capstones balanced on standing stones: tombs raised by chieftains three thousand years before the first palace.'],
  ['The Han River', 'The wide river at the heart of the kingdom, crossed by ferries and watched by herons.'],
  ['Seorak Peaks', 'Granite peaks to the east, their cliffs turned scarlet by maples every autumn.'],
  ['Shirakawa-gō', 'A mountain village of gassho-zukuri farmhouses, their steep thatched roofs joined like hands in prayer to shed the winter snow. Silkworms are raised in the attics.'],
  ['Ōmi Lakeside', 'Fishing families and a creaking water wheel on the lake shore. They say a kappa lives in the reeds and bows to anyone who bows first.'],
  ['Tanada Hamlet', 'Farmhouses among the stepped rice terraces, where every paddy is a mirror for the sky in spring.'],
  ['Hahoe Folk Village', 'Thatched choga houses and tiled yangban homes in a bend of the river, famous for its mask dance that mocks the nobles.'],
  ['Andong Yangban Village', 'The tiled houses of scholar-gentry families, with jar terraces of soy and pepper paste glazed by the sun.'],
  ['Baekdam Hermitage', 'A small mountain hermitage under the granite peaks, where monks copy sutras by lamplight.'],
  ['Vijithapura', 'A royal city of lime-washed houses and terracotta roofs inside red-brick ramparts, with the four-storey Ratnaprasada tower over the square and moonstones at every gate.'],
  ['Ruwanweli Seya', 'The Great Stupa raised by King Dutugemunu: a bubble of white lime on a court held up by a wall of stone elephants, its spire tipped with crystal.'],
  ['Jetavana Dagoba', 'Once the tallest brick building in the world and the third tallest structure of any kind. Ninety million bricks, and grass now grows on its shoulders.'],
  ['Thuparama', 'The first dagoba in Lanka, enshrining the Buddha’s collarbone, ringed by slender stone pillars that once carried a roof of timber and tile.'],
  ['Sri Maha Bodhi', 'Grown from a cutting of the very tree under which the Buddha found enlightenment: the oldest tree in the world planted by human hand, propped on golden crutches.'],
  ['The Twin Ponds', 'Kuttam Pokuna: two stone bathing ponds for the monks, fed through filters and a five-hooded naga stone, their steps going down like a stair into the sky.'],
  ['Isurumuniya', 'A rock temple among great boulders, its face carved with elephants bathing in the pool below and, inside, a pair of lovers smiling at each other.'],
  ['Samadhi Buddha', 'A limestone Buddha seated in deep meditation. Look long enough, people say, and his face changes from sorrow to peace.'],
  ['The Brazen Palace', 'Lovamahapaya: nine storeys of chapter house for a thousand monks, roofed in bronze tiles. Only its sixteen hundred stone pillars remain.'],
  ['Field of the Elephant Kings', 'The plain where two kings once settled a war by duel on elephant-back, so their armies would not have to die. A ring of stone tuskers still watches.'],
  ['Tissa Wewa', 'A man-made lake older than any temple here, held back by a bund of earth and fed by channels that ran for days. The kings measured their glory in water.'],
  ['Mihintale', 'The mountain where the teaching first came to Lanka, a white dagoba on its summit and a thousand-step stair up its side.'],
  ['Abhayagiri', 'The great dagoba of the northern monastery, home once to five thousand monks and visitors from as far away as China.'],
  ['Wewa Gama', 'A fishing village of mud huts on the tank shore, outriggers pulled up on the bank and a Bo tree hung with prayer flags.'],
  ['Mihintale Road Village', 'Pilgrims pass through on their way to the holy hill, and every house sells lotus flowers and jasmine for the offering.'],
  ['Ritigala Forest Hamlet', 'A few huts at the edge of the forest under Ritigala, where the herbs for every medicine in the kingdom are gathered.'],
  ['Marakanda', 'An oasis city of sun-baked adobe and blue tile on the Silk Road: a bazaar under pierced-brass lanterns, a madrasa with a turquoise dome, and a minaret you can see from a day away.'],
  ['The Oasis', 'A spring-fed pool ringed with date palms and reeds, where every caravan on the road stops to water its camels. A wooden noria lifts the water into the fields.'],
  ['The Caravanserai', 'A walled inn for caravans: rooms round an arcaded court, a covered well in the middle, and a great tiled gate wide enough for a loaded camel.'],
  ['The Mud-Brick Citadel', 'A fortress of sun-dried brick on its hill, wall within wall, the governor’s keep stepping up to a turquoise dome.'],
  ['Wind-Carved Rocks', 'Yardangs: ridges of rock the wind has sanded into the shape of upturned ships, all pointing the same way, like a fleet sailing into the gale.'],
  ['The Buried City', 'A city the dunes swallowed. Every sandstorm uncovers a little more of it — columns, arches, a dome, the face of a king — and the next one buries it again.'],
  ['The Singing Sands', 'A bowl in the dunes where the sand hums when the wind blows. The bones of something enormous lie at its edge.'],
  ['The Dune Sea', 'Crescent dunes marching west to the edge of the map, each one taller than a house and never in the same place twice.'],
  ['The Heavenly Mountains', 'Snow peaks on the northern horizon. The caravans that cross them say the passes are the roof of the world.'],
  ['Tash Rabat Yurts', 'A camp of felt yurts round a fire ring and a horse-hair standard, where the herders winter their horses.'],
  ['Oasis Hamlet', 'Adobe houses by the oasis, with melon patches, grape trellises and a well sweep creaking all day long.'],
  ['Caravan Well', 'The last well before the mountains: a handful of mud houses round water more precious than silk.'],
  ['Yasodharapura', 'The royal city of the god-kings: teak houses on stilts under palm thatch, laterite walls with gates of faces, and the Tower of Faces smiling over the square.'],
  ['Angkor Temple-Mountain', 'A mountain of stone for the gods: three galleries rising inside a moat as wide as a river, crowned by five lotus-bud towers. The walls are carved with a whole world of battles and dancers.'],
  ['Bayon', 'A temple of more than two hundred enormous stone faces, calm and smiling, looking out from its towers in every direction at once.'],
  ['Ta Prohm', 'A temple the jungle has taken back. Silk-cotton and strangler fig trees grow from its roofs, their roots poured down the walls like candle wax.'],
  ['Tonlé Sap', 'The great lake that breathes with the monsoon, doubling in size when the rains come. Its floating village lives on stilts above the flood.'],
  ['Terrace of the Elephants', 'A long royal terrace from which the king watched parades, its face carved with elephants marching trunk to tail.'],
  ['Phnom Bakheng', 'A stepped temple-pyramid on the only hill for miles, where everyone climbs to watch the sun set over the jungle.'],
  ['The Churning Field', 'Gods and demons pull a great naga back and forth to churn the ocean of milk and win the elixir of life. Here, their stone rows ring an empty field.'],
  ['The Gate of Faces', 'A gate tower with four great faces looking north, south, east and west, and a causeway lined with gods holding a serpent.'],
  ['Kulen Hills', 'The sacred hills where the river runs over a thousand carved lingas, and the quarries that gave the temples their stone.'],
  ['Srah Srang Village', 'Stilt houses by the royal bathing pool, with paddies and duck pens and a spirit house that is always fed.'],
  ['Banteay Hamlet', 'A few stilt houses in the jungle round a great tamarind and the neak ta, the village spirit, in its tiny house on a pole.'],
  ['Kulen Foothill Village', 'Woodcutters and charcoal burners at the foot of the hills, where tigers still come down at night.'],
  ['Arimaddana', 'The old royal city of Pagan: teak halls under tiered pyatthat roofs, brick walls with lion-guarded gates, gilded spires over the market, and tea shops on every corner.'],
  ['Ananda Temple', 'A white temple shaped like a cross, with a golden spire and four standing Buddhas, one facing each way, lit through hidden windows so they seem to glow.'],
  ['Shwezigon Pagoda', 'A great golden bell of a stupa on three terraces, gilded over and over by pilgrims until it shines like a second sun.'],
  ['Dhammayangyi', 'The largest temple on the plain, a pyramid of brick so finely laid that no needle fits between them. Parts of it were bricked up long ago, and no one knows why.'],
  ['Thatbyinnyu', 'The tallest temple in Bagan, white and terraced, its name meaning omniscience. From its upper terraces you can count temples until you give up.'],
  ['Bupaya', 'A gourd-shaped golden stupa on the river bank, said to be the oldest on the plain, where boatmen bow as they pass.'],
  ['Mount Popa', 'An old volcano rising out of the plain, with the monastery of Taung Kalat on its plug like a crown, home of the thirty-seven nats and a great many monkeys.'],
  ['The Irrawaddy', 'The great river of the kingdom, wide and brown and slow, carrying teak rafts, ferries and the evening light.'],
  ['The Ogress’s Court', 'A sandy temple court in the north of the plain, ringed with ruined stupas, where the Warden of the plain holds court.'],
  ['Minnanthu', 'A village of bamboo houses on stilts among toddy palms, with sesame fields, goats and a monastery school.'],
  ['Myinkaba', 'The lacquer village, where bowls and boxes dry on racks in the shade and every family has a secret recipe for red.'],
  ['Nyaung-U', 'The river village at the north of the plain, where the boats land, the elephants bathe and the toddy tappers climb the palms at dawn.'],
  ['Alakamandawa', 'The capital of the Hela king in the old stories: white halls trimmed with gold, red lacquered timber, gilded peacocks on the gate pavilions, and the Peacock Tower over the square.'],
  ['Ravana Falls', 'A long white fall pouring off the escarpment into a deep pool. The story says the king hid a princess in the caves behind it, and that she bathed in the pool at its foot.'],
  ['Ravana Cave', 'A cavern dug into the foot of the cliff, with a stone seat at the back and paintings on the walls of a king with his fiddle, his books of medicine and his peacock chariot.'],
  ['Trikuta Palace', 'The king’s palace on the levelled top of Mount Trikuta: a hall of lion-footed pillars, an empty throne under a golden parasol, and a white-and-gold tower of ten tiers — one for each of his faces.'],
  ['Ashok Vatika', 'A grove of ashoka trees that flower red, round a little shrine and a lotus pond. In the story a captive queen waited here, and the trees took her sorrow into their blossom.'],
  ['Weragantota', 'Its name means the place where the aircraft landed: a great paved circle inlaid with gold, watched by four peacocks on pillars, where the Dandu Monara comes down to rest.'],
  ['Kanniya Hot Wells', 'Seven square wells side by side, each at its own heat. The king struck the ground with his sword, they say, and hot water rose to answer.'],
  ['Ussangoda', 'A bare plain of red earth up on the highlands where almost nothing grows. Some say a great fire fell here; others that the Dandu Monara landed here and scorched the ground.'],
  ['The Court of Ten Faces', 'A paved court in the north ringed with ten pillars, each crowned with one of the king’s stolen faces, dripping red ink. The Shadow that stole them holds court here.'],
  ['Ravana Ella Village', 'Wattle-and-daub houses below the falls, rice paddies and buffalo, and a little shrine where the villagers still leave a lamp burning for the old king.'],
  ['Sita Kotuwa', 'A spice village among cinnamon gardens and pepper vines, where the bark is peeled into quills and dried in the sun.'],
  ['Dowa', 'A village in the northern hills by a cave temple with a great standing figure carved half-finished into the rock.'],
  ['Dzongkhar', 'A walled city of whitewashed stone under the snow peaks: timber top floors with carved windows, a maroon band round every temple, and the golden-roofed Utse Tower over the square.'],
  ['Tiger’s Nest', 'A monastery clinging to a cliff nine hundred metres above the valley, where a saint is said to have flown in on the back of a tigress to meditate in a cave.'],
  ['The White Dzong', 'A fortress-monastery above the gorge: battered white walls round a courtyard, monks and soldiers under one roof, and a great central tower with a golden crown.'],
  ['The Great Chorten', 'A white dome as big as a hill, crowned by a gilded tower with the Buddha’s eyes painted on all four sides, watching the valley with endless patience.'],
  ['Turquoise Lake', 'A high lake the colour of the stone it is named after, so still you can see the peaks upside down in it.'],
  ['The Rope Bridges', 'Planks hung on ropes over the gorge, swinging in the wind and draped with prayer flags so every crossing is a prayer.'],
  ['The Windhorse Plateau', 'A high plateau ringed with cairns and flags. The lungta, the windhorse, carries the prayers printed on them to every corner of the world.'],
  ['The Glacier', 'A river of ice pouring down from the snowfields, groaning as it moves, scored with blue crevasses that have no bottom anyone has found.'],
  ['Mani Wall', 'A long wall of stones carved with prayers, left by pilgrims over hundreds of years. Always walk past it keeping it on your right.'],
  ['The Snow Peaks', 'The highest mountains in the world, so high that no bird flies over them and the snow on their summits never melts.'],
  ['Shingkhar', 'Whitewashed farmhouses with timber top floors and firewood stacked on the roofs, above terraced barley fields.'],
  ['Lingshi', 'A remote village of stone houses below a ruined fort, where the weavers dye yak wool in five colours.'],
  ['Drokpa Camp', 'The black yak-hair tents of the nomads, pitched wherever the grass is best this season.'],
  ['The Catacombs of the Bone Saints', 'A vault dug beneath the meadow where the bone saints were laid to rest. The red ink found it first: it pools on the floor and glows in the dark.'],
  ['Dambulla Cave Temple', 'Caves under a great rock, painted from floor to ceiling with Buddhas, where kings hid from invaders and gave thanks with gold. A reclining Buddha fourteen metres long sleeps inside.'],
  ['The Crystal Caves', 'A cavern inside a hollow mountain, grown with crystals of ice and quartz. They sleep in the dark — but loose an Azure arrow, and they wake glowing blue.'],
  ['Temple of the Stone Garden', 'A dry garden of raked white gravel and fifteen stones in five groups. Sit on the abbot’s veranda: from wherever you sit, one stone is always hidden.'],
  ['Kumo-no-yu Hot Springs', 'An inn in the northern foothills with rock pools steaming in the cold air. Wade in to heal; in winter the snow monkeys come down to share the water.'],
  ['The Bamboo Path', 'A packed-earth path between brushwood fences through a forest of bamboo so tall it hides the sky, ending at a little shrine with a torii of unbarked black wood.'],
  ['Hidden Village of Iga', 'A dark timber dojo behind a palisade of stakes, a watchtower and a course of posts the shinobi leap without touching the ground. It is on no map, of course.'],
  ['Teahouse of the Moon', 'A thatched room so small you crawl in through the door — so that lord and farmer bow alike. A dewy path of stepping stones leads past a stone basin to it.'],
  ['The Sumo Ring', 'A square of clay with a ring of straw bales under a roof hung like a shrine’s, its four tassels the colours of the four directions. Wrestlers throw salt before they fight.'],
  ['Hanok Guesthouse', 'Three wings of a wooden house round a swept courtyard, paper doors and upswept tile eaves. Fires under the floor (ondol) keep every room warm through the winter.'],
  ['Kimjang Yard', 'A terrace of dark onggi jars for soy, bean paste and chilli paste, cabbages salting in tubs and chilli drying on mats. Before the frost the whole valley makes kimchi together.'],
  ['Royal Tomb of Geonwon', 'A king’s grass mound in a carved stone screen, watched by stone officials, rams, tigers and horses. A spirit path runs from the red arrow gate to the T-shaped shrine.'],
  ['Hahoe Mask-Dance Yard', 'A dancing ground of bare earth near Hahoe, where villagers in wooden masks mock the nobles and monks — and everyone laughs, the nobles too.'],
  ['Ssireum Ring', 'A sand ring under a great zelkova tree. Two wrestlers grip each other’s cloth belts; the first to touch the sand with anything above the knee loses. The champion wins a bull.'],
  ['Shrine of the Four Winds', 'A hilltop shrine with four bronze bells, one for each wind. Touch the tablet to hear the song they once sang, and answer it bell by bell with your arrows.'],
  ['Shrine of the Five Directions', 'Pillars banded in the colours of the directions, each thirsting for the ink of its colour. Joseon painters called these colours obangsaek.'],
  ['Shrine of the Sacred Fire', 'Five lamps for the five precepts, which burn only a little while. All five must burn together before the shrine will open.'],
  ['Shrine of the Singing Bowls', 'Bronze bowls that sang a mantra a thousand years ago. Listen at the stone, then strike them in the same order.'],
  ['Marginalia', 'A town only half drawn: paper houses outlined in ink, some not even filled in yet, and the Inkwell Tower with a quill leaning against it.'],
  ['The Last Inked Page', 'The last island where the colour still clings: a garden round an unrolled scroll, and a pot of the first blue ink.'],
  ['The Floating Library', 'Shelves of books in a ring on an island in the sky. The ones that have been read float off and drift about on the air.'],
  ['The Open Book', 'An island that is a book, open in the middle, its pages wide enough to walk across. The text runs out halfway down.'],
  ['Isle of Lost Letters', 'Letters blown loose from every story end up here, standing about like stones and waiting for a word to belong to.'],
  ['The Quill Spire', 'A quill thirty metres tall, planted nib-first into the island, as if the writer had simply put it down and walked away.'],
  ['Candle Lighthouse', 'A great white candle that never burns down, lighting the way for anything lost in the margin.'],
  ['The Torn Corner', 'Here the page was torn, and the paper curls up into the sky. A bridge was started across the gap and never finished.'],
  ['The Unwritten Tower', 'A tower drawn only in outline, never filled in. You can climb its floating steps to the top and see the whole margin.'],
  ['Inkstone Reef', 'Black rocks round pools of ink, where the scribes once ground the ink for the whole scroll.'],
  ['The Paper Crane Roost', 'Folded cranes as big as houses perch round this island. Every wish written on paper ends up here, folded.'],
  ['The Scribe’s Desk', 'On the blank page below the islands: a sheet of writing, a giant inkwell, a quill and a ruler — and the red blot where the trouble began.'],
  ['The Blank Page', 'An empty circle ruled with faint pencil lines. Someone meant to draw something here. The Blot got here first.'],
  ['The Ink Tower', 'A ring brushed on the paper below the Unwritten Tower. Wet your brush at the ink stone and the Scribe draws floor after floor of Yakshas. The curses change every week; so does the tower.'],
];

const YAKSHAS: [string, string, string][] = [
  ['grunt', 'Yakka', 'The common Yaksha: a scrawl of red ink with teeth. Alone it is a nuisance; in a crowd, a flood.'],
  ['brute', 'Club Brute', 'A heavy Yaksha that drags a stone club. Watch the club rise; dodge when it falls.'],
  ['thrower', 'Stone Thrower', 'Keeps its distance and lobs rocks. Their shadows land before they do.'],
  ['warden', 'Zone Warden', 'Each zone has one: an ancient Yaksha bound to its land, wearing a mask of power. Break the mask, break the hold.'],
];

const WILDLIFE: [string, string, string][] = [
  ['elephant', 'Sri Lankan Elephant', 'The largest Asian elephant. Gentle unless provoked, and the Yakshas know better than to provoke them.'],
  ['peacock', 'Indian Peafowl', 'The peacock’s fan is a hundred painted eyes. It screams before the rain.'],
  ['monkey', 'Toque Macaque', 'Found only in Sri Lanka, with a cap of hair like a parted crown. Will steal your tea.'],
  ['leopard', 'Sri Lankan Leopard', 'The island’s top predator, rarely seen and never heard.'],
  ['camel', 'Dromedary', 'The desert’s patient traveller, crossing the atlas between wonders.'],
  ['deer', 'Spotted Deer', 'Herds graze the meadow edges and bolt at the first creak of a bowstring.'],
  ['egret', 'Cattle Egret', 'White birds that follow the herds, and now the Yakshas, for the insects they stir.'],
  ['eagle', 'Serpent Eagle', 'Circles high above every zone. The crow form envies it.'],
  ['yak', 'Himalayan Yak', 'Shaggy, patient and unbothered by a blizzard. The herders get milk, butter, wool and warmth from it, and it asks for little but grass.'],
];

const FESTIVALS: [string, string, string][] = [
  ['vesak', 'Vesak', 'The full-moon festival of light: paper lanterns (koodu), lit pandals, and free food at roadside dansals for every traveller.'],
  ['perahera', 'Esala Perahera', 'The great procession of Kandy: caparisoned tuskers, fire-dancers, whip-crackers and the deep beat of the Geta Bera drum.'],
  ['obon', 'Obon', 'In summer the ancestors come home, and Yamato dances for them round the yagura drum tower under strings of lanterns. At the end the lanterns float away on the lake.'],
  ['tanabata', 'Tanabata', 'The Weaver and the Herdsman, two stars on either side of the River of Heaven, meet on a bridge of magpies once a year. People hang wishes on bamboo.'],
  ['chuseok', 'Chuseok', 'The autumn harvest festival of Joseon: the harvest brought in, ancestors honoured, half-moon songpyeon steamed on pine needles, and women dancing the ganggangsullae under the full moon.'],
  ['yeondeung', 'Lotus Lantern Festival', 'For the Buddha’s birthday in spring, Hanyang fills with lotus lanterns, carried in a parade behind a great white elephant — the one Queen Maya dreamed of.'],
];

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const CODEX: readonly CodexEntry[] = [
  ...PLACES.map(([name, text]): CodexEntry => ({ id: `place-${slug(name)}`, cat: 'places', title: name, text, hint: 'Travel close to discover this place.' })),
  ...YAKSHAS.map(([id, title, text]): CodexEntry => ({ id: `yaksha-${id}`, cat: 'yakshas', title, text, hint: 'Banish one to learn more.' })),
  ...FAMILIES.map((f): CodexEntry => ({ id: `family-${f.id}`, cat: 'yakshas', title: `${f.name} (${f.names.join(', ')})`, text: `${f.lore} Trait: ${f.traitText}.`, hint: 'An eastern family. Banish one to learn more.' })),
  { id: 'rival-akane', cat: 'yakshas', title: 'Akane, the Vermilion Arrow', text: 'The Scribe’s other apprentice, who took the Red Quill’s side when he chose you. She hunts you across every zone, falls back when hurt and returns at a higher rank, ready for whatever beat her last.', hint: 'Someone is hunting you. Survive her ambush to learn more.' },
  ...LORE.map((p): CodexEntry => ({ id: `lore-${p.id}`, cat: 'lore', title: p.title, text: p.text, hint: 'A loose page of the Scribe’s notebooks, glowing near a landmark. Look for a faint shimmer of light.' })),
  ...CHAMPIONS.map((c): CodexEntry => ({ id: `champion-${c.id}`, cat: 'yakshas', title: `${c.name}, ${c.title}`, text: c.lore, hint: 'A bounty champion. Banish it to learn more.' })),
  ...MASKS.map((m): CodexEntry => ({ id: `mask-${m.key}`, cat: 'masks', title: m.name, text: `${m.lore} ${m.traitText}.`, hint: 'Shatter this mask to learn more.' })),
  ...INKS.map((k): CodexEntry => ({ id: `ink-${k.key}`, cat: 'inks', title: `${k.name} ink`, text: k.description, hint: 'Loose an arrow of this ink.' })),
  ...REACTIONS.map((r): CodexEntry => ({ id: `react-${r.key}`, cat: 'reactions', title: r.name, text: r.text, hint: 'Set off this ink reaction.' })),
  ...WILDLIFE.map(([id, title, text]): CodexEntry => ({ id: `animal-${id}`, cat: 'wildlife', title, text, hint: 'Get close to one in the wild.' })),
  ...WEATHER_KINDS.map((k): CodexEntry => ({ id: `weather-${k}`, cat: 'weather', title: WEATHER[k].name, text: WEATHER[k].effects, hint: 'Live through this weather.' })),
  ...SEASON_LORE.map(([id, title, text]): CodexEntry => ({ id: `season-${id}`, cat: 'weather', title, text, hint: 'Live through this season.' })),
  ...HEROES.map((h): CodexEntry => ({ id: `hero-${h.id}`, cat: 'heroes', title: `${h.name}, ${h.title}`, text: h.bio, hint: 'Play as this hero.' })),
  ...FESTIVALS.map(([id, title, text]): CodexEntry => ({ id: `fest-${id}`, cat: 'festivals', title, text, hint: 'Take part in this festival.' })),
];

export const CODEX_IDS = new Set(CODEX.map((c) => c.id));

export function placeId(name: string): string {
  return `place-${slug(name)}`;
}
