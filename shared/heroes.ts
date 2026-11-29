import { DEFAULT_LOOK, type PlayerLook } from './protocol';

/** Passive perks that make each hero play differently. Multipliers default to 1. */
export interface HeroPerks {
  maxHealth: number;
  stamina: number;
  drawSpeed: number;
  damage: number;
  inkRegen: number;
  crowSpeed: number;
  moveSpeed: number;
  /** How quickly sentries notice you (README §8.6): lower is stealthier. */
  stealth: number;
}

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  bio: string;
  perkText: string;
  look: PlayerLook;
  perks: Partial<HeroPerks>;
}

export const DEFAULT_PERKS: HeroPerks = {
  maxHealth: 1, stamina: 1, drawSpeed: 1, damage: 1, inkRegen: 1, crowSpeed: 1, moveSpeed: 1, stealth: 1,
};

const base = {
  height: 1, build: 1, skin: '#f3c9a8', inkReactive: true,
} as const;

/** The playable roster (README §5, §15.1). Every look stays fully customisable. */
export const HEROES: HeroDef[] = [
  {
    // A full 3D model (public/models/ranger.glb), worn over the game's skeleton: the default hero.
    id: 'ranger', name: 'Kumara', title: 'The Forest Ranger',
    bio: 'Kumara grew up in the forest villages below the Knuckles range, where his grandfather taught him to track a leopard by the bent grass and to loose an arrow between two heartbeats. He wears the hunters’ green, keeps a spare bow on his back, and goes where the lanterns have gone out.',
    perkText: 'Balanced. +5% draw speed, +5% stealth.',
    look: { ...DEFAULT_LOOK, skin: '#c98e62', hair: '#1b1712', cape: '#2f5a3a', top: '#2f5a3a', skirt: '#4a3a26', legs: '#5a4a32', bow: '#5a3a22', hairStyle: 'bun', outfit: 'tunic', capeStyle: 'none', headgear: 'none', model: 'ranger' },
    perks: { drawSpeed: 1.05, stealth: 0.95 },
  },
  {
    id: 'nila', name: 'Nila', title: 'The Sigil-Archer',
    bio: 'A scribe’s apprentice who learned to draw on reality with a bowstring. Her red cape is the last banner of Bone Meadows.',
    perkText: 'Balanced. Perfect-draw window is easier to hit.',
    look: { ...DEFAULT_LOOK, ears: 'pointed' },
    perks: { drawSpeed: 1.05 },
  },
  {
    id: 'kavi', name: 'Kavi', title: 'Azure Warden',
    bio: 'A tea-estate watchman from the Ella hills who walks the night roads with a longbow and a lantern.',
    perkText: '+20% health, +10% damage, slower draw.',
    look: { ...base, height: 1.06, build: 1.15, skin: '#c98e62', hair: '#1b1b2a', cape: '#1e3bd6', top: '#f0f0f0', skirt: '#2a2a3a', legs: '#3a3a4a', bow: '#e0102f', hairStyle: 'short', outfit: 'pants', capeStyle: 'short', headgear: 'hood' },
    perks: { maxHealth: 1.2, damage: 1.1, drawSpeed: 0.9 },
  },
  {
    id: 'sanda', name: 'Sanda', title: 'Saffron Pilgrim',
    bio: 'A wandering archer-pilgrim who reads the wind on Sigiriya’s summit. Calm, patient, deadly at range.',
    perkText: '+40% ink regeneration, +15% stamina.',
    look: { ...base, skin: '#b9784f', hair: '#2a1a12', cape: '#f2a01e', top: '#e8d8b0', skirt: '#a8401a', legs: '#6a3a1a', bow: '#3a2a1a', hairStyle: 'bun', outfit: 'robe', capeStyle: 'scarf', headgear: 'circlet' },
    perks: { inkRegen: 1.4, stamina: 1.15 },
  },
  {
    id: 'rani', name: 'Rani', title: 'Dream Walker',
    bio: 'She dreams in pencil and wakes in ink. The star-flowers bloom wherever she steps.',
    perkText: '+25% crow speed, +10% move speed, -10% health.',
    look: { ...base, height: 0.96, build: 0.92, hair: '#e0179a', cape: '#5a3fd6', top: '#f1ead8', skirt: '#2b2a33', legs: '#8f6bff', bow: '#2b2a33', hairStyle: 'twin', outfit: 'skirt', capeStyle: 'long', headgear: 'circlet' },
    perks: { crowSpeed: 1.25, moveSpeed: 1.1, maxHealth: 0.9 },
  },
  {
    id: 'dara', name: 'Dara', title: 'Crimson Raider',
    bio: 'Wears a captured Raksha mask to walk unseen among the Yakshas. Hits hard, heals slowly.',
    perkText: '+20% damage, -15% ink regeneration.',
    look: { ...base, skin: '#e0ac86', hair: '#111111', cape: '#7a0f1c', top: '#3a3a42', skirt: '#1a1a20', legs: '#b30d22', bow: '#111111', hairStyle: 'long', outfit: 'pants', capeStyle: 'short', headgear: 'mask' },
    perks: { damage: 1.2, inkRegen: 0.85 },
  },
  {
    id: 'ashan', name: 'Ashan', title: 'Highland Ranger',
    bio: 'A guide who knows every tunnel of the Nine Arch line. Never runs out of breath.',
    perkText: '+35% stamina, +5% move speed.',
    look: { ...base, height: 1.04, build: 1.08, skin: '#a96f45', hair: '#2a1a12', cape: '#2f6b34', top: '#d8c8a0', skirt: '#5a4a32', legs: '#3a3a2a', bow: '#5a3a2a', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'scarf', headgear: 'hat' },
    perks: { stamina: 1.35, moveSpeed: 1.05 },
  },
  {
    // A full 3D model (public/models/mei.glb). Her clothes are from another age: she came out of the Margin.
    id: 'mei', name: 'Mei', title: 'Girl from the Margin',
    bio: 'Mei woke up on the blank page at the edge of the world, in clothes nobody in any land has ever seen, with no memory of where she came from. The Inkwell Tower gave her a bow and a question: if the ink can draw her in, can it draw her home? She has decided to find out the hard way.',
    perkText: '+10% move speed, +8% critical chance.',
    look: { ...base, skin: '#f1d6c0', hair: '#141218', cape: '#1a1a1a', top: '#1a1a1a', skirt: '#8a1420', legs: '#8a1420', bow: '#1a1a1a', hairStyle: 'long', outfit: 'pants', capeStyle: 'none', headgear: 'none', model: 'mei' },
    perks: { moveSpeed: 1.1 },
  },
  {
    // A full 3D model (public/models/elowen.glb), worn over the game's skeleton.
    id: 'elowen', name: 'Elowen', title: 'Elf of the Silver Wood',
    bio: 'Elowen has watched the silver wood for longer than the oldest temple has stood. She left it when the ink began to bleed into the rivers, with a circlet of leaves, a gown that never seems to dirty, and a bow that sings when she draws it.',
    perkText: '+15% ink regeneration, +10% crow speed.',
    look: { ...base, skin: '#f1d6c0', hair: '#d8a640', cape: '#f4f0e6', top: '#d8b04a', skirt: '#f4f0e6', legs: '#f1d6c0', bow: '#d8b04a', hairStyle: 'long', outfit: 'robe', capeStyle: 'none', headgear: 'circlet', ears: 'pointed', model: 'elowen' },
    perks: { inkRegen: 1.15, crowSpeed: 1.1 },
  },
  {
    // A full 3D model (public/models/arun.glb) worn over the game's skeleton, not built in code.
    id: 'arun', name: 'Arun', title: 'The Red Wanderer',
    bio: 'A swordsman’s son from the southern coast who traded the blade for a longbow after the Yakshas burned his village. He walks the old pilgrim roads in a red cape and a headband his sister tied, and he has not taken either off since.',
    perkText: '+6% move speed, +8% stamina.',
    look: { ...base, skin: '#e8b896', hair: '#1b1d2e', cape: '#b81c24', top: '#b81c24', skirt: '#2c4a8a', legs: '#a89a86', bow: '#5a3a22', hairStyle: 'short', outfit: 'tunic', capeStyle: 'long', headgear: 'none', model: 'arun' },
    perks: { moveSpeed: 1.06, stamina: 1.08 },
  },
  // The secret cities (README §12.5): heroes met in Act V.
  {
    id: 'edmund', name: 'Edmund', title: 'Ravensmoor Longbowman',
    bio: 'The last yeoman of Ravensmoor’s watch, who kept the spire bell ringing through the long siege. Slow to speak, never misses.',
    perkText: '+18% damage, +10% draw speed, −10% move speed.',
    look: { ...base, height: 1.07, build: 1.12, skin: '#e8b996', hair: '#6b4a2a', cape: '#3a5a2a', top: '#5a6a3a', skirt: '#4a3a2a', legs: '#3a2a1a', bow: '#5a3a1a', hairStyle: 'short', outfit: 'pants', capeStyle: 'short', headgear: 'hood' },
    perks: { damage: 1.18, drawSpeed: 1.1, moveSpeed: 0.9 },
  },
  {
    id: 'leela', name: 'Leela', title: 'Galle Navigator',
    bio: 'A harbour pilot of Galle Fort who reads the monsoon like a map. She climbed the lighthouse to warn the city, and never came down the stairs.',
    perkText: '+8% move speed, crow form flies 25% faster.',
    look: { ...base, height: 0.98, build: 0.95, skin: '#b9784f', hair: '#1b1b1b', cape: '#2a8a7a', top: '#f4f0e6', skirt: '#2a4a8a', legs: '#e8e0d0', bow: '#8a2a4a', hairStyle: 'long', outfit: 'skirt', capeStyle: 'scarf', headgear: 'none' },
    perks: { moveSpeed: 1.08, crowSpeed: 1.25 },
  },
  {
    id: 'ada', name: 'Ada', title: 'Kingsbridge Detective',
    bio: 'Inspector Ada Crane of the Kingsbridge watch. Follows the ink trail where no one else will look, and is never where you expect her.',
    perkText: 'Sentries notice you 30% slower, +15% ink regeneration.',
    look: { ...base, height: 1.02, skin: '#f1c9a5', hair: '#3a2a1a', cape: '#1a1a24', top: '#4a4a5a', skirt: '#2a2a32', legs: '#1a1a1a', bow: '#5a1a2a', hairStyle: 'bun', outfit: 'robe', capeStyle: 'long', headgear: 'hat' },
    perks: { stealth: 0.7, inkRegen: 1.15 },
  },
  {
    id: 'isla', name: 'Isla', title: 'Dunmarrow Ghillie',
    bio: 'Isla MacRae tracks deer over the bens and pipes the lament at every burial on the loch. She has watched the Grey Lady’s mist creep down from the castle for a year.',
    perkText: '+12% max health, +12% stamina.',
    look: { ...base, height: 1.0, build: 1.0, skin: '#f1d0b5', hair: '#b0502a', cape: '#1e4a2a', top: '#e8e0d0', skirt: '#8a1a1a', legs: '#3a3a3a', bow: '#4a3a2a', hairStyle: 'ponytail', outfit: 'skirt', capeStyle: 'long', headgear: 'none' },
    perks: { maxHealth: 1.12, stamina: 1.12 },
  },
  {
    id: 'tomoe', name: 'Tomoe', title: 'Onna-Musha of Kyōhana',
    bio: 'Tomoe draws the great asymmetric yumi from horseback, and her arrows are said to split falling petals. She keeps the castle town’s gates while its lord is away at war.',
    perkText: '+12% damage, +6% draw speed.',
    look: { ...base, height: 1.01, build: 1.0, skin: '#f1d0b5', hair: '#111111', cape: '#c8321e', top: '#f4f0e6', skirt: '#1e2a5a', legs: '#2a2a2a', bow: '#1e1a18', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'scarf', headgear: 'circlet' },
    perks: { damage: 1.12, drawSpeed: 1.06 },
  },
  {
    id: 'seoyeon', name: 'Seo-yeon', title: 'Royal Archer of Hanyang',
    bio: 'Seo-yeon won the king’s archery contest with a horn bow no longer than her arm, and has guarded the palace gate ever since. She can loose five darts before the first lands.',
    perkText: '+14% draw speed, +10% ink regeneration.',
    look: { ...base, height: 0.99, build: 0.95, skin: '#f1d0b5', hair: '#111111', cape: '#2a5aa8', top: '#7ab8a0', skirt: '#c8321e', legs: '#f4f0e6', bow: '#6a3a1e', hairStyle: 'long', outfit: 'skirt', capeStyle: 'long', headgear: 'hat' },
    perks: { drawSpeed: 1.14, inkRegen: 1.1 },
  },
  {
    id: 'chenda', name: 'Chenda', title: 'Apsara of the Temple Walls',
    bio: 'Chenda dances the stories carved on Angkor’s galleries, and learned the bow from the same reliefs: every step of the dance is a step of the hunt. She moves like water and never stands where a club comes down.',
    perkText: '+12% move speed, +10% stamina.',
    look: { ...base, height: 0.98, build: 0.92, skin: '#c98e62', hair: '#1b1b1b', cape: '#8a2a5a', top: '#f2c22e', skirt: '#8a2a5a', legs: '#c98e62', bow: '#c8a040', hairStyle: 'bun', outfit: 'skirt', capeStyle: 'scarf', headgear: 'circlet' },
    perks: { moveSpeed: 1.12, stamina: 1.1 },
  },
  {
    id: 'aigerim', name: 'Aigerim', title: 'Falconer of the Steppe',
    bio: 'Aigerim rides out of the yurt camps of the high steppe with a golden eagle on her fist and a horn bow across her saddle. The eagle finds the Yakshas; she finds the range.',
    perkText: '+20% crow speed, +8% draw speed.',
    look: { ...base, height: 1.0, build: 1.0, skin: '#e0ac86', hair: '#1b1b1b', cape: '#a8323a', top: '#a8323a', skirt: '#2a3a2a', legs: '#3a2a1a', bow: '#6a3a1e', hairStyle: 'twin', outfit: 'pants', capeStyle: 'short', headgear: 'hat' },
    perks: { crowSpeed: 1.2, drawSpeed: 1.08 },
  },
  {
    id: 'karma', name: 'Karma', title: 'Monk of the Great Chorten',
    bio: 'Lama Karma has kept the butter lamps of the Great Chorten for thirty winters. He holds that a quiet mind draws a steady bow, and he has not missed since the year the snow lion came down.',
    perkText: '+12% max health, +14% ink regeneration.',
    look: { ...base, height: 1.02, build: 1.08, skin: '#b9784f', hair: '#1b1b1b', cape: '#e8902a', top: '#7a1a1a', skirt: '#7a1a1a', legs: '#b9784f', bow: '#3a2a1a', hairStyle: 'short', outfit: 'robe', capeStyle: 'scarf', headgear: 'none' },
    perks: { maxHealth: 1.12, inkRegen: 1.14 },
  },
  // Phase 10 (X6): a hero from each of the five newest lands.
  {
    id: 'lanying', name: 'Lan Ying', title: 'Crossbow of the River Watch',
    bio: 'Lan Ying kept the night watch over the river towns with the repeating crossbow her grandfather built from a temple bell’s timbers. When the karsts began to fade she took it down from the wall and went to find out why.',
    perkText: '+12% damage, draws 8% slower.',
    look: { ...base, height: 0.98, build: 0.96, skin: '#f1d0b0', hair: '#1b1b1b', cape: '#b8281e', top: '#2a3a5a', skirt: '#1e2a3a', legs: '#2a2a2a', bow: '#3a2a1a', hairStyle: 'bun', outfit: 'robe', capeStyle: 'short', headgear: 'hat' },
    perks: { damage: 1.12, drawSpeed: 0.92 },
  },
  {
    id: 'vasilisa', name: 'Vasilisa', title: 'Huntress of the Birch Woods',
    bio: 'Vasilisa grew up on the edge of the birch woods with a doll in her apron that tells her which path is safe. She hunts wolves for the villages and has been to Baba Yaga’s fence and back. Twice.',
    perkText: 'Sentries notice you 20% slower, +5% move speed.',
    look: { ...base, height: 1.0, build: 0.95, skin: '#f3d0b8', hair: '#c8903a', cape: '#8a1a1a', top: '#f2eee4', skirt: '#8a1a1a', legs: '#3a2a1e', bow: '#5a3a22', hairStyle: 'long', outfit: 'skirt', capeStyle: 'long', headgear: 'hood' },
    perks: { stealth: 0.8, moveSpeed: 1.05 },
  },
  {
    id: 'jaci', name: 'Jaci', title: 'Blowgun Hunter of the Rio Negro',
    bio: 'Jaci can hold her breath under the black water longer than anyone in the village, and she can put a dart through a moth’s wing at thirty paces. She took up the bow because the Yakshas are bigger than moths.',
    perkText: '+10% ink regeneration, sentries notice you 15% slower.',
    look: { ...base, height: 0.96, build: 0.92, skin: '#a96f45', hair: '#111111', cape: '#2a6a3a', top: '#c83a1e', skirt: '#2a6a3a', legs: '#a96f45', bow: '#3a2a1a', hairStyle: 'long', outfit: 'skirt', capeStyle: 'scarf', headgear: 'circlet' },
    perks: { inkRegen: 1.1, stealth: 0.85 },
  },
  {
    id: 'ulrich', name: 'Ulrich', title: 'Crossbowman of the Black Forest',
    bio: 'Ulrich is a woodcutter’s son who won the shooting match at Triberg four years running and was asked, politely, to stop entering. He carries a crossbow, a hand-axe and a slice of Black Forest cake wrapped in a cloth.',
    perkText: '+10% max health, +8% damage.',
    look: { ...base, height: 1.06, build: 1.12, skin: '#f1c9a5', hair: '#6b4a2a', cape: '#2a4a2a', top: '#c8281e', skirt: '#3a2a1e', legs: '#2a2a2a', bow: '#4a3222', hairStyle: 'short', outfit: 'pants', capeStyle: 'short', headgear: 'hat' },
    perks: { maxHealth: 1.1, damage: 1.08 },
  },
  {
    id: 'kaya', name: 'Kaya', title: 'Horse Archer of the Steppe',
    bio: 'Kaya learned to ride before she could walk and to shoot before she could read. She can loose three arrows before the first one lands, and she has never once looked back, except to shoot.',
    perkText: '+8% move speed, +6% draw speed.',
    look: { ...base, height: 1.0, build: 1.0, skin: '#e0ac86', hair: '#1b1b1b', cape: '#2a4a8a', top: '#e8d8b0', skirt: '#2a4a8a', legs: '#4a3a2a', bow: '#8a5a2a', hairStyle: 'twin', outfit: 'pants', capeStyle: 'short', headgear: 'hat' },
    perks: { moveSpeed: 1.08, drawSpeed: 1.06 },
  },
  {
    id: 'janosik', name: 'Janosik', title: 'Highwayman of the Tatras',
    bio: 'Janosik took up the bow the day a lord’s steward drove off his mother’s sheep, and has been taking things back ever since, from lords, for shepherds. He wears a wide belt with brass buckles, a shepherd’s axe on his shoulder and a feather in his hat, and the highlanders swear that no bullet, arrow or bailiff can touch him.',
    perkText: '+8% damage, +6% max health.',
    look: { ...base, height: 1.08, build: 1.08, skin: '#f0c8a8', hair: '#3a2a1a', cape: '#3a2a1e', top: '#f4f0e6', skirt: '#f2ede0', legs: '#f2ede0', bow: '#5a3a22', hairStyle: 'long', outfit: 'pants', capeStyle: 'short', headgear: 'hat' },
    perks: { damage: 1.08, maxHealth: 1.06 },
  },
  {
    id: 'aurore', name: 'Aurore', title: 'Poacher of the King’s Forest',
    bio: 'Aurore grew up on the edge of the king’s forest at Chambord, where a peasant who takes a deer can hang for it, and she has taken a great many deer. She moves through the bracken without a sound, never wastes an arrow, and leaves a sprig of lavender wherever she has been, so the gamekeepers know exactly whom they did not catch.',
    perkText: '+8% move speed, +6% max stamina.',
    look: { ...base, height: 1.0, build: 0.96, skin: '#f0d0b0', hair: '#8a4a2a', cape: '#3a4a2a', top: '#6a5a3a', skirt: '#3a3a2a', legs: '#2a2a2a', bow: '#5a3a22', hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'long', headgear: 'hood' },
    perks: { moveSpeed: 1.08, stamina: 1.06 },
  },
  {
    id: 'citlali', name: 'Citlali', title: 'Archer of the Northern Desert',
    bio: 'Citlali comes from the Chichimeca of the dry north, whom the lake cities called wild and quietly paid to guard their borders, because nobody could outshoot them. She walked south to see the island city everyone talked about, and stayed because it had better food. Her name means star, and she can hit one.',
    perkText: '+8% damage, +6% draw speed.',
    look: { ...base, height: 1.02, build: 1.0, skin: '#a8724a', hair: '#1b1b1b', cape: '#c8902a', top: '#e8d8b0', skirt: '#8a5a3a', legs: '#a8724a', bow: '#5a3a22', hairStyle: 'long', outfit: 'skirt', capeStyle: 'short', headgear: 'circlet' },
    perks: { damage: 1.08, drawSpeed: 1.06 },
  },
  {
    id: 'mai', name: 'Mai', title: 'Daughter of the Dragon Bay',
    bio: 'Mai grew up on a fishing junk in Hạ Long Bay, among the stone islands her grandmother says the dragons spat into the sea to wreck an invading fleet. She learned to shoot on a rolling deck, where nothing holds still, which is why she never misses anything that does. She came up the coast to Ayutthaya to sell pearls, and stayed to see the temples.',
    perkText: '+8% draw speed, +6% move speed.',
    look: { ...base, height: 0.98, build: 0.95, skin: '#d8a880', hair: '#1b1b1b', cape: '#c8281e', top: '#f4f0e6', skirt: '#2a5a3a', legs: '#2a2a2a', bow: '#6a4a2a', hairStyle: 'long', outfit: 'pants', capeStyle: 'scarf', headgear: 'hat' },
    perks: { drawSpeed: 1.08, moveSpeed: 1.06 },
  },
  {
    id: 'kiya', name: 'Kiya', title: 'Archer of Ta-Seti',
    bio: 'Kiya comes from Ta-Seti, the Land of the Bow, upriver past the cataracts, where the pharaohs hired their archers because nobody in Egypt could draw a bow like a Nubian. She came down the river with a cargo of ebony and ostrich feathers and stayed, because Thebes has the best stories painted on its walls and she means to end up in one.',
    perkText: '+8% damage, +6% max stamina.',
    look: { ...base, height: 1.04, build: 1.0, skin: '#5a3a28', hair: '#1b1b1b', cape: '#e8c02a', top: '#f4f0e6', skirt: '#c8281e', legs: '#5a3a28', bow: '#6a4a2a', hairStyle: 'short', outfit: 'skirt', capeStyle: 'short', headgear: 'circlet' },
    perks: { damage: 1.08, stamina: 1.06 },
  },
];

/**
 * The heroes you can pick and play: the ones with a full 3D model (Kumara, Elowen, Arun). The others stay
 * in the world as allies, rivals and story characters.
 */
export const PLAYABLE: HeroDef[] = HEROES.filter((h) => h.look.model);

export function isPlayable(id: string): boolean {
  return PLAYABLE.some((h) => h.id === id);
}

export function heroById(id: string): HeroDef {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}

export function perksFor(id: string): HeroPerks {
  return { ...DEFAULT_PERKS, ...heroById(id).perks };
}
