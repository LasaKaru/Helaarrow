/**
 * Item database (README §22). Pure data shared by client, server and tests.
 */
export type ItemSlot = 'bow' | 'quiver' | 'charm' | 'consumable' | 'relic' | 'material';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ItemStats {
  damage?: number; // multiplier, e.g. 1.1
  drawSpeed?: number;
  maxHealth?: number;
  stamina?: number;
  inkRegen?: number;
  maxInk?: number;
  moveSpeed?: number;
  crowSpeed?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: ItemSlot;
  rarity: Rarity;
  icon: string;
  description: string;
  stats?: ItemStats;
  /** Consumables: effect on use. */
  use?: { heal?: number; ink?: number; stamina?: number; shield?: number };
  price: number;
  stack?: number;
  /** City gear set this piece belongs to (README §12.5). */
  set?: string;
}

export const ITEMS: Record<string, ItemDef> = {
  // Bows.
  'bow-yew': { id: 'bow-yew', name: 'Yew Recurve', slot: 'bow', rarity: 'common', icon: '🏹', description: 'A reliable starter recurve.', stats: {}, price: 0 },
  'bow-dunu': { id: 'bow-dunu', name: 'Lanka Dunu', slot: 'bow', rarity: 'rare', icon: '🏹', description: 'Traditional Sri Lankan longbow. Heavy draw, heavy hit.', stats: { damage: 1.18, drawSpeed: 0.92 }, price: 160 },
  'bow-swift': { id: 'bow-swift', name: 'Swallow Bow', slot: 'bow', rarity: 'rare', icon: '🏹', description: 'Light and quick to draw.', stats: { drawSpeed: 1.2, damage: 0.95 }, price: 150 },
  'bow-colossus': { id: 'bow-colossus', name: 'Colossus Spine', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Carved from a fallen titan. Arrows bite deep.', stats: { damage: 1.3, drawSpeed: 1.0 }, price: 420 },
  'bow-ascendant': { id: 'bow-ascendant', name: 'Ascendant’s Longbow', slot: 'bow', rarity: 'legendary', icon: '🏹', description: 'Strung from six Ascendants’ sigils. Hits like a falling Warden.', stats: { damage: 1.32, drawSpeed: 1.08, maxHealth: 1.08 }, price: 0 },
  'bow-scribe': { id: 'bow-scribe', name: 'First Scribe’s Quill', slot: 'bow', rarity: 'legendary', icon: '🖋️', description: 'The pen that drew the world, strung.', stats: { damage: 1.35, drawSpeed: 1.15, inkRegen: 1.2 }, price: 900 },
  // Quivers.
  'quiver-leather': { id: 'quiver-leather', name: 'Leather Quiver', slot: 'quiver', rarity: 'common', icon: '🎒', description: 'Holds ink vials close.', stats: { maxInk: 1.0 }, price: 0 },
  'quiver-lacquer': { id: 'quiver-lacquer', name: 'Lacquered Quiver', slot: 'quiver', rarity: 'rare', icon: '🎒', description: 'Kandyan lacquer work. +25% ink capacity.', stats: { maxInk: 1.25 }, price: 140 },
  'quiver-well': { id: 'quiver-well', name: 'Inkwell Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Never quite runs dry.', stats: { maxInk: 1.4, inkRegen: 1.25 }, price: 380 },
  'quiver-hunter': { id: 'quiver-hunter', name: 'Hunter’s Quiver', slot: 'quiver', rarity: 'rare', icon: '🎒', description: 'Stitched from hides you took yourself. +20% ink capacity, +10% draw speed.', stats: { maxInk: 1.2, drawSpeed: 1.1 }, price: 150 },
  // Charms.
  'charm-lotus': { id: 'charm-lotus', name: 'Lotus Charm', slot: 'charm', rarity: 'rare', icon: '🪷', description: '+15% health.', stats: { maxHealth: 1.15 }, price: 120 },
  'charm-feather': { id: 'charm-feather', name: 'Crow Feather', slot: 'charm', rarity: 'rare', icon: '🪶', description: '+20% crow speed, +10% stamina.', stats: { crowSpeed: 1.2, stamina: 1.1 }, price: 130 },
  'charm-elephant': { id: 'charm-elephant', name: 'Elephant Pearl', slot: 'charm', rarity: 'epic', icon: '🐘', description: '+25% health, +20% stamina.', stats: { maxHealth: 1.25, stamina: 1.2 }, price: 360 },
  'charm-sun': { id: 'charm-sun', name: 'Red Sun Seal', slot: 'charm', rarity: 'legendary', icon: '🔴', description: '+15% damage, +10% move speed.', stats: { damage: 1.15, moveSpeed: 1.1 }, price: 800 },
  'charm-antler': { id: 'charm-antler', name: 'Antler Talisman', slot: 'charm', rarity: 'rare', icon: '🦌', description: '+12% move speed, +10% stamina.', stats: { moveSpeed: 1.12, stamina: 1.1 }, price: 140 },
  'charm-tusk': { id: 'charm-tusk', name: 'Tusk Amulet', slot: 'charm', rarity: 'epic', icon: '🦷', description: '+10% damage, +15% health.', stats: { damage: 1.1, maxHealth: 1.15 }, price: 340 },
  // Consumables.
  'herb': { id: 'herb', name: 'Kothala Herb', slot: 'consumable', rarity: 'common', icon: '🌿', description: 'Restores 45 health.', use: { heal: 45 }, price: 25, stack: 10 },
  'vial': { id: 'vial', name: 'Ink Vial', slot: 'consumable', rarity: 'common', icon: '🧪', description: 'Restores 50 ink.', use: { ink: 50 }, price: 25, stack: 10 },
  'dish-grilled': { id: 'dish-grilled', name: 'Grilled Fish Skewer', slot: 'consumable', rarity: 'common', icon: '🍢', description: 'Salted and charred over the fire. Restores 70 health.', use: { heal: 70 }, price: 20, stack: 10 },
  'dish-ambul': { id: 'dish-ambul', name: 'Ambul Thiyal', slot: 'consumable', rarity: 'rare', icon: '🍛', description: 'Sour Sri Lankan fish curry with goraka. Restores 60 health and 40 ink.', use: { heal: 60, ink: 40 }, price: 45, stack: 10 },
  'dish-maeuntang': { id: 'dish-maeuntang', name: 'Maeuntang', slot: 'consumable', rarity: 'rare', icon: '🍲', description: 'Spicy Korean fish stew. Restores 50 health, full stamina and a 20-point shield.', use: { heal: 50, stamina: 100, shield: 20 }, price: 45, stack: 10 },
  'dish-feast': { id: 'dish-feast', name: 'Moon Feast', slot: 'consumable', rarity: 'legendary', icon: '🍱', description: 'Koi and moonfish, as the old kings ate. Restores 200 health and a 60-point shield.', use: { heal: 200, shield: 60 }, price: 220, stack: 5 },
  'dish-skewer': { id: 'dish-skewer', name: 'Hunter’s Skewer', slot: 'consumable', rarity: 'common', icon: '🍖', description: 'Game meat charred on a green stick. Restores 80 health.', use: { heal: 80 }, price: 22, stack: 10 },
  'dish-venison': { id: 'dish-venison', name: 'Venison Stew', slot: 'consumable', rarity: 'rare', icon: '🥘', description: 'Slow-cooked with wild herbs. Restores 110 health and full stamina.', use: { heal: 110, stamina: 100 }, price: 55, stack: 10 },
  'pot-crude': { id: 'pot-crude', name: 'Lopsided Pot', slot: 'relic', rarity: 'common', icon: '🏺', description: 'It holds water. Mostly.', price: 25 },
  'pot-fine': { id: 'pot-fine', name: 'Fine Vase', slot: 'relic', rarity: 'rare', icon: '🏺', description: 'Thin-walled and true. A merchant would pay well for it.', price: 80 },
  'pot-master': { id: 'pot-master', name: 'Masterwork Vase', slot: 'relic', rarity: 'epic', icon: '🏺', description: 'The glaze crackles like ice on a pond. The kiln masters would sign their names to it.', price: 240 },
  'tea': { id: 'tea', name: 'Ceylon Tea', slot: 'consumable', rarity: 'rare', icon: '🍵', description: 'Full stamina and a 30-point shield.', use: { stamina: 100, shield: 30 }, price: 60, stack: 5 },
  // Crafting materials (README §22.3).
  'mat-resin': { id: 'mat-resin', name: 'Ink Resin', slot: 'material', rarity: 'common', icon: '🟤', description: 'Sticky black resin left where a Yaksha is banished.', price: 6, stack: 99 },
  'mat-petal': { id: 'mat-petal', name: 'Star Petal', slot: 'material', rarity: 'common', icon: '🌼', description: 'A petal from a Dream bloom, still glowing.', price: 6, stack: 99 },
  'mat-horn': { id: 'mat-horn', name: 'Yaksha Horn', slot: 'material', rarity: 'rare', icon: '🦴', description: 'Snapped from a brute. Hard as stone, light as reed.', price: 18, stack: 99 },
  'mat-mask': { id: 'mat-mask', name: 'Sanni Mask Shard', slot: 'material', rarity: 'epic', icon: '🎭', description: 'A painted shard of a broken demon mask.', price: 40, stack: 99 },
  'mat-clay': { id: 'mat-clay', name: 'Riverbank Clay', slot: 'material', rarity: 'common', icon: '🟫', description: 'Soft grey clay for the potter’s wheel.', price: 3, stack: 99 },
  'raid-sigil': { id: 'raid-sigil', name: 'Ascendant’s Sigil', slot: 'material', rarity: 'epic', icon: '🔱', description: 'Taken from the week’s featured raid boss. Six forge the Ascendant’s Longbow.', price: 0, stack: 99 },
  'game-meat': { id: 'game-meat', name: 'Game Meat', slot: 'material', rarity: 'common', icon: '🥩', description: 'Fresh from the hunt. Cook it at any village fire.', price: 10, stack: 99 },
  'game-hide': { id: 'game-hide', name: 'Hide', slot: 'material', rarity: 'common', icon: '🟤', description: 'A cured hide for quivers and bracers.', price: 14, stack: 99 },
  'game-antler': { id: 'game-antler', name: 'Antler', slot: 'material', rarity: 'rare', icon: '🦌', description: 'A clean tine of antler or horn, only taken from a clean kill.', price: 30, stack: 99 },
  'game-tusk': { id: 'game-tusk', name: 'Boar Tusk', slot: 'material', rarity: 'rare', icon: '🦷', description: 'A curved tusk, only taken from a clean kill.', price: 34, stack: 99 },
  'fish-carp': { id: 'fish-carp', name: 'Carp', slot: 'material', rarity: 'common', icon: '🐟', description: 'A fat lake carp. Good grilled.', price: 8, stack: 99 },
  'fish-koi': { id: 'fish-koi', name: 'Golden Koi', slot: 'material', rarity: 'rare', icon: '🎏', description: 'Orange and white, and said to climb waterfalls to become a dragon.', price: 30, stack: 99 },
  'fish-mandarin': { id: 'fish-mandarin', name: 'Mandarin Fish', slot: 'material', rarity: 'rare', icon: '🐠', description: 'The spotted river fish of Joseon’s clear streams.', price: 20, stack: 99 },
  'fish-lula': { id: 'fish-lula', name: 'Lula (Snakehead)', slot: 'material', rarity: 'common', icon: '🐟', description: 'The snakehead of the tanks and paddies — the village fishermen’s favourite.', price: 8, stack: 99 },
  'fish-catfish': { id: 'fish-catfish', name: 'Mekong Catfish', slot: 'material', rarity: 'common', icon: '🐡', description: 'Whiskered and heavy, from the Tonlé Sap.', price: 10, stack: 99 },
  'fish-trout': { id: 'fish-trout', name: 'Snow Trout', slot: 'material', rarity: 'common', icon: '🐟', description: 'From ice-cold mountain water.', price: 10, stack: 99 },
  'fish-moon': { id: 'fish-moon', name: 'Moonfish', slot: 'material', rarity: 'legendary', icon: '🌕', description: 'A silver fish that only rises to the bait on moonlit nights.', price: 150, stack: 99 },
  'mat-ember': { id: 'mat-ember', name: 'Warden Ember', slot: 'material', rarity: 'legendary', icon: '🔥', description: 'The last coal of a Zone Warden. It never cools.', price: 120, stack: 99 },
  // City gear sets (README §12.5): sold at each secret city's restoration ledger.
  'bow-ravens': { id: 'bow-ravens', name: 'Ravensmoor Longbow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Yew from the spire yard, strung for the watch walls.', stats: { damage: 1.24, drawSpeed: 0.96 }, price: 360, set: 'ravensmoor' },
  'quiver-ravens': { id: 'quiver-ravens', name: 'Watchman’s Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Russet leather, the raven crest burned off.', stats: { maxInk: 1.3, stamina: 1.05 }, price: 300, set: 'ravensmoor' },
  'charm-ravens': { id: 'charm-ravens', name: 'Spire Bell Token', slot: 'charm', rarity: 'epic', icon: '🔔', description: 'A bronze chip of St. Corvin’s bell.', stats: { maxHealth: 1.15, stamina: 1.1 }, price: 280, set: 'ravensmoor' },
  'bow-galle': { id: 'bow-galle', name: 'Pilot’s Recurve', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Light enough to draw on a pitching deck.', stats: { drawSpeed: 1.16, damage: 1.08, moveSpeed: 1.04 }, price: 360, set: 'galle' },
  'quiver-galle': { id: 'quiver-galle', name: 'Spice-Chest Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Smells of cinnamon. Holds a monsoon of ink.', stats: { maxInk: 1.25, inkRegen: 1.15 }, price: 300, set: 'galle' },
  'charm-galle': { id: 'charm-galle', name: 'Lighthouse Lens', slot: 'charm', rarity: 'epic', icon: '🔆', description: 'A prism from Galle’s lamp. The crow flies by it.', stats: { crowSpeed: 1.25, moveSpeed: 1.05 }, price: 280, set: 'galle' },
  'bow-kings': { id: 'bow-kings', name: 'Clockwork Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Brass gears wind the string between shots.', stats: { damage: 1.18, drawSpeed: 1.1 }, price: 360, set: 'kingsbridge' },
  'quiver-kings': { id: 'quiver-kings', name: 'Gaslight Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A copper tube with a lamp-glass window.', stats: { maxInk: 1.3, inkRegen: 1.1 }, price: 300, set: 'kingsbridge' },
  'charm-kings': { id: 'charm-kings', name: 'Inspector’s Monocle', slot: 'charm', rarity: 'epic', icon: '🧐', description: 'Ada Crane’s spare. Sees through fog and lies.', stats: { damage: 1.08, inkRegen: 1.1 }, price: 280, set: 'kingsbridge' },
  'bow-dun': { id: 'bow-dun', name: 'Ghillie’s Deer Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Ash and horn, made for long shots across a glen.', stats: { damage: 1.22, drawSpeed: 1.04 }, price: 360, set: 'dunmarrow' },
  'quiver-dun': { id: 'quiver-dun', name: 'Sporran Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Tartan and badger fur. Surprisingly roomy.', stats: { maxInk: 1.3, maxHealth: 1.05 }, price: 300, set: 'dunmarrow' },
  'charm-dun': { id: 'charm-dun', name: 'Thistle Brooch', slot: 'charm', rarity: 'epic', icon: '🌸', description: 'Silver thistle: who touches it, regrets it.', stats: { maxHealth: 1.18, stamina: 1.15 }, price: 280, set: 'dunmarrow' },
  'bow-kyo': { id: 'bow-kyo', name: 'Daikyū of the Heron Castle', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A tall laminated longbow, gripped below the middle as the masters do.', stats: { damage: 1.26, drawSpeed: 0.98 }, price: 380, set: 'kyohana' },
  'quiver-kyo': { id: 'quiver-kyo', name: 'Lacquered Ebira', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Black lacquer and gold crests. The arrows sit like a fan.', stats: { maxInk: 1.28, inkRegen: 1.12 }, price: 310, set: 'kyohana' },
  'charm-kyo': { id: 'charm-kyo', name: 'Fox Shrine Omamori', slot: 'charm', rarity: 'epic', icon: '🦊', description: 'A silk charm from Inari’s hill. Foxes nod at whoever carries it.', stats: { moveSpeed: 1.06, crowSpeed: 1.15 }, price: 290, set: 'kyohana' },
  'bow-han': { id: 'bow-han', name: 'Gakgung Horn Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A short reflex bow of water-buffalo horn and bamboo. It shoots farther than it has any right to.', stats: { damage: 1.18, drawSpeed: 1.12 }, price: 380, set: 'hanyang' },
  'quiver-han': { id: 'quiver-han', name: 'Tongdo Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A brocade quiver with a tube for the short pyeonjeon darts.', stats: { maxInk: 1.3, stamina: 1.08 }, price: 310, set: 'hanyang' },
  'charm-han': { id: 'charm-han', name: 'Celadon Crane Token', slot: 'charm', rarity: 'epic', icon: '🏺', description: 'A shard of jade-green celadon with a crane inlaid in white.', stats: { maxHealth: 1.14, inkRegen: 1.12 }, price: 290, set: 'hanyang' },
  'bow-vij': { id: 'bow-vij', name: 'Royal Dunu of Vijithapura', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A recurved bow of ebony and buffalo horn, its grip bound in gold thread like the king’s own.', stats: { damage: 1.22, drawSpeed: 1.06 }, price: 380, set: 'vijithapura' },
  'quiver-vij': { id: 'quiver-vij', name: 'Ivory Lotus Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Carved with a lotus at the mouth and elephants round the rim, after the moonstones of the old capital.', stats: { maxInk: 1.24, inkRegen: 1.14 }, price: 310, set: 'vijithapura' },
  'charm-vij': { id: 'charm-vij', name: 'Moonstone Amulet', slot: 'charm', rarity: 'epic', icon: '🌙', description: 'A half-moon of polished stone ringed with elephants, horses, lions and bulls — the four rings of life.', stats: { maxHealth: 1.1, moveSpeed: 1.05 }, price: 290, set: 'vijithapura' },
  'bow-mar': { id: 'bow-mar', name: 'Composite Bow of the Steppe', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Horn, sinew and mulberry wood, glued and lacquered over a winter. Short enough for the saddle, strong enough for anything.', stats: { damage: 1.2, drawSpeed: 1.1 }, price: 380, set: 'marakanda' },
  'quiver-mar': { id: 'quiver-mar', name: 'Gilded Saadak', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A leather bow-case and quiver tooled with gold vines, the kind the caravan guards wore to the bazaar.', stats: { maxInk: 1.26, stamina: 1.1 }, price: 310, set: 'marakanda' },
  'charm-mar': { id: 'charm-mar', name: 'Lapis Eye Bead', slot: 'charm', rarity: 'epic', icon: '🧿', description: 'A bead of lapis from the mountain mines, ringed in white. Traders say it turns the sandstorm aside.', stats: { moveSpeed: 1.06, inkRegen: 1.12 }, price: 290, set: 'marakanda' },
  'bow-yas': { id: 'bow-yas', name: 'Apsara Longbow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A long bow of dark tamarind wood, its tips carved as dancing apsaras with upswept fingers.', stats: { damage: 1.24, drawSpeed: 1.04 }, price: 380, set: 'yasodharapura' },
  'quiver-yas': { id: 'quiver-yas', name: 'Naga Scale Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Lacquered rattan scaled like the seven-headed naga that guards the causeways.', stats: { maxInk: 1.28, inkRegen: 1.1 }, price: 310, set: 'yasodharapura' },
  'charm-yas': { id: 'charm-yas', name: 'Smiling Face Amulet', slot: 'charm', rarity: 'epic', icon: '🙂', description: 'A tiny sandstone face from a fallen tower, calm and smiling. Nothing seems quite so frightening with it in your pocket.', stats: { maxHealth: 1.12, stamina: 1.08 }, price: 290, set: 'yasodharapura' },
  'bow-dzo': { id: 'bow-dzo', name: 'Bamboo Bow of the Archery Field', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A tall bow of mountain bamboo, the kind the villages shoot at festival targets a hundred and forty metres away — while the other team sings to put them off.', stats: { damage: 1.2, drawSpeed: 1.08 }, price: 380, set: 'dzongkhar' },
  'quiver-dzo': { id: 'quiver-dzo', name: 'Yak-Leather Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Stitched yak leather with a felt lining and a string of prayer flags tied to the strap.', stats: { maxInk: 1.24, stamina: 1.12 }, price: 310, set: 'dzongkhar' },
  'charm-dzo': { id: 'charm-dzo', name: 'Turquoise Gau', slot: 'charm', rarity: 'epic', icon: '🧿', description: 'A silver amulet box set with turquoise and coral, holding a tiny prayer folded small enough to carry over any pass.', stats: { maxHealth: 1.12, moveSpeed: 1.05 }, price: 290, set: 'dzongkhar' },
  'bow-ari': { id: 'bow-ari', name: 'Lacquered Bow of Pagan', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Bamboo laminated and lacquered red and black in Myinkaba, with gold-leaf vines that catch the sunset over the temples.', stats: { damage: 1.24, drawSpeed: 1.06 }, price: 400, set: 'arimaddana' },
  'quiver-ari': { id: 'quiver-ari', name: 'Chinthe Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A rattan quiver capped with a little gilded chinthe, the lion that guards every temple gate on the plain.', stats: { maxInk: 1.26, inkRegen: 1.1 }, price: 320, set: 'arimaddana' },
  'charm-ari': { id: 'charm-ari', name: 'Thanaka Stone', slot: 'charm', rarity: 'epic', icon: '🪨', description: 'A flat stone for grinding thanaka bark into cool paste. Whoever carries it never feels the full heat of the day.', stats: { maxHealth: 1.12, stamina: 1.1 }, price: 300, set: 'arimaddana' },
  'bow-ala': { id: 'bow-ala', name: 'Bow of the Ten Strings', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Strung like the king’s ravanahatha with ten fine strings; it hums a different note for every arrow it looses.', stats: { damage: 1.25, drawSpeed: 1.06 }, price: 410, set: 'alakamandawa' },
  'quiver-ala': { id: 'quiver-ala', name: 'Peacock Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Blue lacquer with a fan of real peacock feathers over the mouth. Each eye seems to watch for the next target.', stats: { maxInk: 1.28, inkRegen: 1.1 }, price: 330, set: 'alakamandawa' },
  'charm-ala': { id: 'charm-ala', name: 'Physician’s Gem', slot: 'charm', rarity: 'epic', icon: '💎', description: 'A blue sapphire from the river gravels, set by a physician who swore by the king’s own books that it cools a fever.', stats: { maxHealth: 1.14, stamina: 1.08 }, price: 310, set: 'alakamandawa' },
  'bow-sen': { id: 'bow-sen', name: 'Perahera Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Wrapped in red and white like a procession flag, with tiny brass bells at the tips that ring in time with the geta bera.', stats: { damage: 1.26, drawSpeed: 1.07 }, price: 420, set: 'senkadagala' },
  'quiver-sen': { id: 'quiver-sen', name: 'Pilgrim’s Lantern Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver with a little paper lantern hung from the strap, the kind pilgrims carry up Sri Pada. It has never gone out.', stats: { maxInk: 1.28, stamina: 1.1 }, price: 340, set: 'senkadagala' },
  'charm-sen': { id: 'charm-sen', name: 'Ves Dancer’s Silver', slot: 'charm', rarity: 'epic', icon: '🪙', description: 'A silver breastplate charm from a Kandyan dancer’s costume. Whoever wears it never misses a beat.', stats: { maxHealth: 1.12, moveSpeed: 1.06 }, price: 320, set: 'senkadagala' },
  'bow-ruh': { id: 'bow-ruh', name: 'Tracker’s Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Dark ebony from the dry forest, wrapped in leopard-spotted cord. It makes no more sound than a pugmark in the dust.', stats: { damage: 1.28, drawSpeed: 1.08 }, price: 440, set: 'mahagama' },
  'quiver-ruh': { id: 'quiver-ruh', name: 'Pearl Diver’s Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Woven from palm fibre that never rots in salt water, with a pearl sewn into the lid for every dive its owner came back from.', stats: { maxInk: 1.3, stamina: 1.12 }, price: 350, set: 'mahagama' },
  'bow-tang': { id: 'bow-tang', name: 'Composite Bow of Chang’an', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Horn, wood and sinew glued in layers and lacquered red, the bow of the imperial guard. It bends like a crescent moon and throws an arrow twice as far as it should.', stats: { damage: 1.3, drawSpeed: 1.06 }, price: 450, set: 'changan' },
  'quiver-tang': { id: 'quiver-tang', name: 'Silk Road Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Leather stitched with silk from Hongcun and coins from every land the caravans crossed. It never seems to run out.', stats: { maxInk: 1.32, stamina: 1.1 }, price: 360, set: 'changan' },
  'charm-tang': { id: 'charm-tang', name: 'Red Paper Knot', slot: 'charm', rarity: 'epic', icon: '🧧', description: 'A knot of red paper from a New Year door. Nian would not come near it — and neither, it seems, will bad luck.', stats: { maxHealth: 1.15, moveSpeed: 1.05 }, price: 340, set: 'changan' },
  'bow-rus': { id: 'bow-rus', name: 'Bow of the Bogatyr', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A great horn bow from the armoury of the Novgorod kremlin, the kind the bogatyrs of the old songs drew to shoot a nightingale-robber out of his oak. It takes a strong arm and gives back twice as much.', stats: { damage: 1.32, drawSpeed: 1.04 }, price: 460, set: 'novgorod' },
  'quiver-rus': { id: 'quiver-rus', name: 'Birch-Bark Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Woven from strips of birch bark like the letters of Novgorod, light as a whisper and warm to the touch even in the snow.', stats: { maxInk: 1.3, stamina: 1.12 }, price: 360, set: 'novgorod' },
  'charm-rus': { id: 'charm-rus', name: 'Firebird Feather', slot: 'charm', rarity: 'epic', icon: '🪶', description: 'A feather that glows like a coal and never burns the hand that holds it. Whoever carries it is never quite lost in the dark.', stats: { maxHealth: 1.14, moveSpeed: 1.06 }, price: 350, set: 'novgorod' },
  'bow-am': { id: 'bow-am', name: 'Palm-Wood Bow of the Rio Negro', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A long bow of black palm wood strung with tucum fibre, the kind the river people use to shoot fish from a canoe without a sound. It is light, fast, and never misses twice.', stats: { damage: 1.3, drawSpeed: 1.08 }, price: 470, set: 'manaus' },
  'quiver-am': { id: 'quiver-am', name: 'Woven Tucum Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Woven from tucum palm fibre and dyed with urucum red, it keeps the arrows dry through any rain the forest can throw at it.', stats: { maxInk: 1.32, stamina: 1.12 }, price: 370, set: 'manaus' },
  'charm-am': { id: 'charm-am', name: 'Muiraquitã', slot: 'charm', rarity: 'epic', icon: '🐸', description: 'A little green stone frog, the luck-charm the river women gave to those they loved. Whoever wears it always finds the way back to the water.', stats: { maxHealth: 1.15, moveSpeed: 1.06 }, price: 360, set: 'manaus' },
  'bow-rh': { id: 'bow-rh', name: 'Yew Bow of the Black Forest', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A tall bow of dark Black Forest yew, carved along the grip with oak leaves by a clockmaker who wanted something that would never need winding. It draws smooth as clockwork and strikes as hard.', stats: { damage: 1.32, drawSpeed: 1.08 }, price: 480, set: 'cologne' },
  'quiver-rh': { id: 'quiver-rh', name: 'Cuckoo-Carved Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Carved in Triberg with pine cones, leaves and a little bird at the top that seems about to call. It holds more arrows than it looks as if it should.', stats: { maxInk: 1.33, stamina: 1.12 }, price: 380, set: 'cologne' },
  'charm-rh': { id: 'charm-rh', name: 'A Thread of Rhinegold', slot: 'charm', rarity: 'epic', icon: '✨', description: 'A single golden hair from the Lorelei’s comb, wound into a ring. It hums faintly near water, and steadies the hand of whoever wears it.', stats: { maxHealth: 1.15, moveSpeed: 1.06 }, price: 370, set: 'cologne' },
  'bow-an': { id: 'bow-an', name: 'Horn Bow of the Steppe', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A short recurved bow of horn, wood and sinew, glued and bound and left to cure for a year, of the kind the archers of Anatolia used to shoot farther than anyone in the world. It is small enough to draw from horseback and strong enough to reach the horizon.', stats: { damage: 1.34, drawSpeed: 1.1 }, price: 490, set: 'istanbul' },
  'quiver-an': { id: 'quiver-an', name: 'Embroidered Tirkeş', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver of red leather stitched with gold thread in tulips and carnations, the kind the Sultan’s archers carried on parade. It hangs at the hip so the arrows come to hand without a look.', stats: { maxInk: 1.34, stamina: 1.12 }, price: 390, set: 'istanbul' },
  'charm-an': { id: 'charm-an', name: 'Nazar', slot: 'charm', rarity: 'epic', icon: '🧿', description: 'A blue glass eye to turn away envy and bad luck, hung over every door in Anatolia. If it cracks, it has done its job.', stats: { maxHealth: 1.16, moveSpeed: 1.06 }, price: 380, set: 'istanbul' },
  'bow-pl': { id: 'bow-pl', name: 'Hussar’s Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A strong recurved bow of the kind the winged hussars carried beside their lances, its grip bound in red leather and its tips capped with horn. The feathers on a hussar’s back rattled in the charge; this bow makes no sound at all.', stats: { damage: 1.36, drawSpeed: 1.1 }, price: 500, set: 'krakow' },
  'quiver-pl': { id: 'quiver-pl', name: 'Highlander’s Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver of tooled leather stamped with the parzenica heart-knot of the Tatra highlanders, the same pattern their mothers stitch on their trousers. It holds its arrows in the worst mountain wind.', stats: { maxInk: 1.36, stamina: 1.12 }, price: 400, set: 'krakow' },
  'charm-pl': { id: 'charm-pl', name: 'Amber of the Baltic', slot: 'charm', rarity: 'epic', icon: '🟠', description: 'A drop of Baltic amber with a tiny gnat caught inside it forty million years ago. Rub it and it warms in your hand; grandmothers swear it keeps away colds, the evil eye and bad decisions.', stats: { maxHealth: 1.17, moveSpeed: 1.06 }, price: 390, set: 'krakow' },
  'bow-fr': { id: 'bow-fr', name: 'Longbow of the Loire', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A tall bow of yew from the forest of Chambord, its grip wound with blue silk stitched with golden lilies. The king’s foresters carried bows like it when they rode out with the hunt, and missed nothing they did not mean to.', stats: { damage: 1.38, drawSpeed: 1.1 }, price: 510, set: 'paris' },
  'quiver-fr': { id: 'quiver-fr', name: 'Musketeer’s Baldric Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver hung from a broad baldric of tooled leather with a silver buckle, of the kind a musketeer would wear with a flourish. It swings behind the hip so the arrows come up over the shoulder at a reach.', stats: { maxInk: 1.38, stamina: 1.12 }, price: 410, set: 'paris' },
  'charm-fr': { id: 'charm-fr', name: 'Sprig of Lavender', slot: 'charm', rarity: 'epic', icon: '💜', description: 'A sprig of Provençal lavender tied with a ribbon, still smelling of the hot plateau. Tuck it in a pocket and you sleep well, fight calmly and never lose your temper with a goat.', stats: { maxHealth: 1.18, moveSpeed: 1.06 }, price: 400, set: 'paris' },
  'bow-mx': { id: 'bow-mx', name: 'Bow of the Chichimeca', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A strong desert bow of mesquite backed with deer sinew, the kind the Chichimeca of the north carried — the people the cities called wild, and feared, because nobody in the valley could shoot as far. Its grip is bound with a strip of jaguar hide.', stats: { damage: 1.4, drawSpeed: 1.1 }, price: 520, set: 'tenochtitlan' },
  'quiver-mx': { id: 'quiver-mx', name: 'Feathered Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver of jaguar-spotted leather fringed with green quetzal and red macaw feathers, sewn by the featherworkers of Amantlan. The feathers flutter when the wind changes, which is useful, and when you are nervous, which is not.', stats: { maxInk: 1.4, stamina: 1.13 }, price: 420, set: 'tenochtitlan' },
  'charm-mx': { id: 'charm-mx', name: 'Jade Bead', slot: 'charm', rarity: 'epic', icon: '🟢', description: 'A bead of green jade, worth more than gold in the valley, the colour of growing maize and still water. They put one in the mouths of the honoured dead so they would not go hungry on the long road; wear it and you will not either.', stats: { maxHealth: 1.18, moveSpeed: 1.07 }, price: 410, set: 'tenochtitlan' },
  'bow-ay': { id: 'bow-ay', name: 'Bow of the Golden Turtle', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A bow with a claw of the Golden Turtle set in its grip, after the magic crossbow of the old kings of Cổ Loa, which loosed a thousand arrows at a single draw. This one looses one at a time, which you will find is plenty.', stats: { damage: 1.42, drawSpeed: 1.1 }, price: 530, set: 'ayutthaya' },
  'quiver-ay': { id: 'quiver-ay', name: 'Lacquered Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A quiver of black lacquer inlaid with mother-of-pearl in a pattern of cranes and waves, made in a village of the Red River delta where they have lacquered the same pattern for six hundred years. It is the most beautiful thing you own, and it holds arrows.', stats: { maxInk: 1.42, stamina: 1.14 }, price: 430, set: 'ayutthaya' },
  'charm-ay': { id: 'charm-ay', name: 'Gold-Leaf Amulet', slot: 'charm', rarity: 'epic', icon: '🟡', description: 'A tiny Buddha pressed in clay and covered with a single leaf of gold, the kind pilgrims buy at the gate of every wat in Ayutthaya and press onto the statues for luck. This one you kept. The luck seems to have stayed with it.', stats: { maxHealth: 1.19, moveSpeed: 1.07 }, price: 420, set: 'ayutthaya' },
  'bow-eg': { id: 'bow-eg', name: 'Bow of Ta-Seti', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A long Nubian self-bow of acacia, taller than its archer, of the kind the pharaohs hired by the thousand because nobody in Egypt could draw one. The string is twisted gut, the grip is wound with gold wire, and it has never once missed a crocodile.', stats: { damage: 1.44, drawSpeed: 1.1 }, price: 540, set: 'thebes' },
  'quiver-eg': { id: 'quiver-eg', name: 'Quiver of the Two Lands', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A tall quiver of painted leather, red for the desert and black for the river mud, the two lands of Egypt, with a falcon of blue faience on its lid. It holds more arrows than looks possible, which the scribes say is magic and the leatherworker says is good stitching.', stats: { maxInk: 1.44, stamina: 1.14 }, price: 440, set: 'thebes' },
  'charm-eg': { id: 'charm-eg', name: 'Heart Scarab', slot: 'charm', rarity: 'epic', icon: '🪲', description: 'A green stone scarab with a spell carved on its belly, laid over the heart of the dead so the heart would not speak against them at the weighing. Worn by the living, it seems to make the heart braver, which may be the same thing.', stats: { maxHealth: 1.2, moveSpeed: 1.07 }, price: 430, set: 'thebes' },
  'charm-ruh': { id: 'charm-ruh', name: 'Kirinda Shell', slot: 'charm', rarity: 'epic', icon: '🐚', description: 'A cowrie from the beach where the sea gave back a princess. Hold it to your ear and you hear the surf even in the middle of the park.', stats: { maxHealth: 1.14, moveSpeed: 1.05 }, price: 330, set: 'mahagama' },
  'bow-mrg': { id: 'bow-mrg', name: 'Half-Drawn Bow', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'A bow sketched in a single pencil line and only inked where the hand holds it. The arrows it looses fill themselves in mid-flight.', stats: { damage: 1.22, drawSpeed: 1.06 }, price: 400, set: 'marginalia' },
  'quiver-mrg': { id: 'quiver-mrg', name: 'Inkwell Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'A rolled sheet of blank paper. Reach in and there is always another arrow — someone keeps drawing them.', stats: { maxInk: 1.32, inkRegen: 1.08 }, price: 330, set: 'marginalia' },
  'charm-mrg': { id: 'charm-mrg', name: 'Folded Crane', slot: 'charm', rarity: 'epic', icon: '🕊️', description: 'A paper crane from the roost, with a wish written inside that you are not allowed to read.', stats: { maxHealth: 1.1, moveSpeed: 1.06 }, price: 300, set: 'marginalia' },
  // Relics (mission collectibles; sellable).
  'relic-shard': { id: 'relic-shard', name: 'Scribe Relic Shard', slot: 'relic', rarity: 'epic', icon: '💠', description: 'A fragment of the First Scribe’s inkstone.', price: 75, stack: 99 },
};

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#6a6a6a', rare: '#1e3bd6', epic: '#8f3fd6', legendary: '#e2a72e',
};

/** Weighted loot table for enemy drops (by enemy tier 0..3). */
export function rollLoot(tier: number, rnd: () => number): string | null {
  const chance = [0.08, 0.3, 0.12, 1][tier] ?? 0.08;
  if (rnd() > chance) return null;
  const pool: [string, number][] = [
    ['herb', 30], ['vial', 30], ['tea', 10],
    ['bow-dunu', 4 + tier * 2], ['bow-swift', 4 + tier * 2], ['quiver-lacquer', 4 + tier * 2],
    ['charm-lotus', 4 + tier * 2], ['charm-feather', 4 + tier * 2],
    ['bow-colossus', tier * 2], ['quiver-well', tier * 2], ['charm-elephant', tier * 2],
    ['bow-scribe', tier >= 3 ? 3 : 0], ['charm-sun', tier >= 3 ? 3 : 0],
  ];
  const total = pool.reduce((s, [, w]) => s + w, 0);
  let x = rnd() * total;
  for (const [id, w] of pool) {
    x -= w;
    if (x <= 0) return id;
  }
  return 'herb';
}

/** A secret city's gear set: three pieces and the bonus for wearing all of them. */
export interface GearSet {
  key: string;
  name: string;
  pieces: [bow: string, quiver: string, charm: string];
  bonus: ItemStats;
  text: string;
}

export const GEAR_SETS: Record<string, GearSet> = {
  ravensmoor: { key: 'ravensmoor', name: 'Yeoman of the Watch', pieces: ['bow-ravens', 'quiver-ravens', 'charm-ravens'], bonus: { damage: 1.08, drawSpeed: 1.08 }, text: '+8% damage and draw speed' },
  galle: { key: 'galle', name: 'Harbour Pilot', pieces: ['bow-galle', 'quiver-galle', 'charm-galle'], bonus: { moveSpeed: 1.08, inkRegen: 1.15 }, text: '+8% move speed, +15% ink regeneration' },
  kingsbridge: { key: 'kingsbridge', name: 'Fog Detective', pieces: ['bow-kings', 'quiver-kings', 'charm-kings'], bonus: { damage: 1.06, maxInk: 1.15 }, text: '+6% damage, +15% ink capacity' },
  dunmarrow: { key: 'dunmarrow', name: 'Ghillie of the Glen', pieces: ['bow-dun', 'quiver-dun', 'charm-dun'], bonus: { maxHealth: 1.1, stamina: 1.15, damage: 1.05 }, text: '+10% health, +15% stamina, +5% damage' },
  kyohana: { key: 'kyohana', name: 'Way of the Bow', pieces: ['bow-kyo', 'quiver-kyo', 'charm-kyo'], bonus: { damage: 1.1, drawSpeed: 1.05 }, text: '+10% damage, +5% draw speed' },
  hanyang: { key: 'hanyang', name: 'Royal Archer of Joseon', pieces: ['bow-han', 'quiver-han', 'charm-han'], bonus: { drawSpeed: 1.1, maxInk: 1.1, moveSpeed: 1.04 }, text: '+10% draw speed and ink capacity, +4% move speed' },
  vijithapura: { key: 'vijithapura', name: 'Guard of the Moonstone', pieces: ['bow-vij', 'quiver-vij', 'charm-vij'], bonus: { maxHealth: 1.08, damage: 1.06, inkRegen: 1.08 }, text: '+8% health, +6% damage, +8% ink regeneration' },
  marakanda: { key: 'marakanda', name: 'Caravan Guard', pieces: ['bow-mar', 'quiver-mar', 'charm-mar'], bonus: { drawSpeed: 1.08, stamina: 1.12, moveSpeed: 1.04 }, text: '+8% draw speed, +12% stamina, +4% move speed' },
  yasodharapura: { key: 'yasodharapura', name: 'Temple Guardian', pieces: ['bow-yas', 'quiver-yas', 'charm-yas'], bonus: { damage: 1.08, maxHealth: 1.08, maxInk: 1.08 }, text: '+8% damage, health and ink capacity' },
  dzongkhar: { key: 'dzongkhar', name: 'Archer of the High Passes', pieces: ['bow-dzo', 'quiver-dzo', 'charm-dzo'], bonus: { stamina: 1.15, maxHealth: 1.06, drawSpeed: 1.06 }, text: '+15% stamina, +6% health and draw speed' },
  arimaddana: { key: 'arimaddana', name: 'Guardian of the Thousand Temples', pieces: ['bow-ari', 'quiver-ari', 'charm-ari'], bonus: { damage: 1.08, stamina: 1.1, inkRegen: 1.06 }, text: '+8% damage, +10% stamina, +6% ink regeneration' },
  alakamandawa: { key: 'alakamandawa', name: 'Guardian of the Hela King', pieces: ['bow-ala', 'quiver-ala', 'charm-ala'], bonus: { damage: 1.08, maxInk: 1.08, maxHealth: 1.06 }, text: '+8% damage and ink capacity, +6% health' },
  senkadagala: { key: 'senkadagala', name: 'Pilgrim of the Lantern Road', pieces: ['bow-sen', 'quiver-sen', 'charm-sen'], bonus: { stamina: 1.14, damage: 1.06, moveSpeed: 1.04 }, text: '+14% stamina, +6% damage, +4% move speed' },
  changan: { key: 'changan', name: 'Guard of Chang’an', pieces: ['bow-tang', 'quiver-tang', 'charm-tang'], bonus: { damage: 1.1, stamina: 1.12, maxHealth: 1.05 }, text: '+10% damage, +12% stamina, +5% health' },
  novgorod: { key: 'novgorod', name: 'Guard of Novgorod', pieces: ['bow-rus', 'quiver-rus', 'charm-rus'], bonus: { damage: 1.1, stamina: 1.1, maxHealth: 1.08 }, text: '+10% damage, +10% stamina, +8% health' },
  manaus: { key: 'manaus', name: 'Guard of Manaus', pieces: ['bow-am', 'quiver-am', 'charm-am'], bonus: { damage: 1.1, stamina: 1.12, maxHealth: 1.06 }, text: '+10% damage, +12% stamina, +6% health' },
  cologne: { key: 'cologne', name: 'Guard of Cologne', pieces: ['bow-rh', 'quiver-rh', 'charm-rh'], bonus: { damage: 1.1, stamina: 1.12, maxHealth: 1.07 }, text: '+10% damage, +12% stamina, +7% health' },
  istanbul: { key: 'istanbul', name: 'Guard of Istanbul', pieces: ['bow-an', 'quiver-an', 'charm-an'], bonus: { damage: 1.11, stamina: 1.12, maxHealth: 1.07 }, text: '+11% damage, +12% stamina, +7% health' },
  krakow: { key: 'krakow', name: 'Guard of Kraków', pieces: ['bow-pl', 'quiver-pl', 'charm-pl'], bonus: { damage: 1.12, stamina: 1.12, maxHealth: 1.07 }, text: '+12% damage, +12% stamina, +7% health' },
  paris: { key: 'paris', name: 'Guard of Paris', pieces: ['bow-fr', 'quiver-fr', 'charm-fr'], bonus: { damage: 1.12, stamina: 1.13, maxHealth: 1.08 }, text: '+12% damage, +13% stamina, +8% health' },
  tenochtitlan: { key: 'tenochtitlan', name: 'Guard of Tenochtitlan', pieces: ['bow-mx', 'quiver-mx', 'charm-mx'], bonus: { damage: 1.13, stamina: 1.13, maxHealth: 1.08 }, text: '+13% damage, +13% stamina, +8% health' },
  ayutthaya: { key: 'ayutthaya', name: 'Guard of Ayutthaya', pieces: ['bow-ay', 'quiver-ay', 'charm-ay'], bonus: { damage: 1.14, stamina: 1.13, maxHealth: 1.09 }, text: '+14% damage, +13% stamina, +9% health' },
  thebes: { key: 'thebes', name: 'Guard of Thebes', pieces: ['bow-eg', 'quiver-eg', 'charm-eg'], bonus: { damage: 1.15, stamina: 1.13, maxHealth: 1.09 }, text: '+15% damage, +13% stamina, +9% health' },
  mahagama: { key: 'mahagama', name: 'Shore of Ruhuna', pieces: ['bow-ruh', 'quiver-ruh', 'charm-ruh'], bonus: { stamina: 1.16, damage: 1.07, moveSpeed: 1.04 }, text: '+16% stamina, +7% damage, +4% move speed' },
  marginalia: { key: 'marginalia', name: 'Scribe of the Margin', pieces: ['bow-mrg', 'quiver-mrg', 'charm-mrg'], bonus: { maxInk: 1.12, inkRegen: 1.1, damage: 1.05 }, text: '+12% ink capacity, +10% ink regen, +5% damage' },
};

/** Set bonuses earned by what you are wearing (all three pieces of a set). */
export function setBonus(equipped: readonly (string | null)[]): { sets: GearSet[]; stats: ItemStats } {
  const sets = Object.values(GEAR_SETS).filter((g) => g.pieces.every((p) => equipped.includes(p)));
  const stats: ItemStats = {};
  for (const g of sets) for (const k of Object.keys(g.bonus) as (keyof ItemStats)[]) stats[k] = (stats[k] ?? 1) * (g.bonus[k] ?? 1);
  return { sets, stats };
}

/** How many pieces of each set are worn (for the inventory). */
export function setProgress(equipped: readonly (string | null)[]): { set: GearSet; worn: number }[] {
  return Object.values(GEAR_SETS).map((set) => ({ set, worn: set.pieces.filter((p) => equipped.includes(p)).length })).filter((x) => x.worn > 0);
}
