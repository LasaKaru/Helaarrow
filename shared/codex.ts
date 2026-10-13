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

export type CodexCategory = 'places' | 'yakshas' | 'masks' | 'inks' | 'reactions' | 'wildlife' | 'weather' | 'heroes' | 'festivals';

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
  ['wildlife', 'Wildlife'], ['weather', 'Weather'], ['heroes', 'Heroes'], ['festivals', 'Festivals'],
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
];

const FESTIVALS: [string, string, string][] = [
  ['vesak', 'Vesak', 'The full-moon festival of light: paper lanterns (koodu), lit pandals, and free food at roadside dansals for every traveller.'],
  ['perahera', 'Esala Perahera', 'The great procession of Kandy: caparisoned tuskers, fire-dancers, whip-crackers and the deep beat of the Geta Bera drum.'],
];

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const CODEX: readonly CodexEntry[] = [
  ...PLACES.map(([name, text]): CodexEntry => ({ id: `place-${slug(name)}`, cat: 'places', title: name, text, hint: 'Travel close to discover this place.' })),
  ...YAKSHAS.map(([id, title, text]): CodexEntry => ({ id: `yaksha-${id}`, cat: 'yakshas', title, text, hint: 'Banish one to learn more.' })),
  ...MASKS.map((m): CodexEntry => ({ id: `mask-${m.key}`, cat: 'masks', title: m.name, text: `${m.lore} ${m.traitText}.`, hint: 'Shatter this mask to learn more.' })),
  ...INKS.map((k): CodexEntry => ({ id: `ink-${k.key}`, cat: 'inks', title: `${k.name} ink`, text: k.description, hint: 'Loose an arrow of this ink.' })),
  ...REACTIONS.map((r): CodexEntry => ({ id: `react-${r.key}`, cat: 'reactions', title: r.name, text: r.text, hint: 'Set off this ink reaction.' })),
  ...WILDLIFE.map(([id, title, text]): CodexEntry => ({ id: `animal-${id}`, cat: 'wildlife', title, text, hint: 'Get close to one in the wild.' })),
  ...WEATHER_KINDS.map((k): CodexEntry => ({ id: `weather-${k}`, cat: 'weather', title: WEATHER[k].name, text: WEATHER[k].effects, hint: 'Live through this weather.' })),
  ...HEROES.map((h): CodexEntry => ({ id: `hero-${h.id}`, cat: 'heroes', title: `${h.name}, ${h.title}`, text: h.bio, hint: 'Play as this hero.' })),
  ...FESTIVALS.map(([id, title, text]): CodexEntry => ({ id: `fest-${id}`, cat: 'festivals', title, text, hint: 'Take part in this festival.' })),
];

export const CODEX_IDS = new Set(CODEX.map((c) => c.id));

export function placeId(name: string): string {
  return `place-${slug(name)}`;
}
