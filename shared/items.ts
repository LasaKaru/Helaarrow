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
}

export const ITEMS: Record<string, ItemDef> = {
  // Bows.
  'bow-yew': { id: 'bow-yew', name: 'Yew Recurve', slot: 'bow', rarity: 'common', icon: '🏹', description: 'A reliable starter recurve.', stats: {}, price: 0 },
  'bow-dunu': { id: 'bow-dunu', name: 'Lanka Dunu', slot: 'bow', rarity: 'rare', icon: '🏹', description: 'Traditional Sri Lankan longbow. Heavy draw, heavy hit.', stats: { damage: 1.18, drawSpeed: 0.92 }, price: 160 },
  'bow-swift': { id: 'bow-swift', name: 'Swallow Bow', slot: 'bow', rarity: 'rare', icon: '🏹', description: 'Light and quick to draw.', stats: { drawSpeed: 1.2, damage: 0.95 }, price: 150 },
  'bow-colossus': { id: 'bow-colossus', name: 'Colossus Spine', slot: 'bow', rarity: 'epic', icon: '🏹', description: 'Carved from a fallen titan. Arrows bite deep.', stats: { damage: 1.3, drawSpeed: 1.0 }, price: 420 },
  'bow-scribe': { id: 'bow-scribe', name: 'First Scribe’s Quill', slot: 'bow', rarity: 'legendary', icon: '🖋️', description: 'The pen that drew the world, strung.', stats: { damage: 1.35, drawSpeed: 1.15, inkRegen: 1.2 }, price: 900 },
  // Quivers.
  'quiver-leather': { id: 'quiver-leather', name: 'Leather Quiver', slot: 'quiver', rarity: 'common', icon: '🎒', description: 'Holds ink vials close.', stats: { maxInk: 1.0 }, price: 0 },
  'quiver-lacquer': { id: 'quiver-lacquer', name: 'Lacquered Quiver', slot: 'quiver', rarity: 'rare', icon: '🎒', description: 'Kandyan lacquer work. +25% ink capacity.', stats: { maxInk: 1.25 }, price: 140 },
  'quiver-well': { id: 'quiver-well', name: 'Inkwell Quiver', slot: 'quiver', rarity: 'epic', icon: '🎒', description: 'Never quite runs dry.', stats: { maxInk: 1.4, inkRegen: 1.25 }, price: 380 },
  // Charms.
  'charm-lotus': { id: 'charm-lotus', name: 'Lotus Charm', slot: 'charm', rarity: 'rare', icon: '🪷', description: '+15% health.', stats: { maxHealth: 1.15 }, price: 120 },
  'charm-feather': { id: 'charm-feather', name: 'Crow Feather', slot: 'charm', rarity: 'rare', icon: '🪶', description: '+20% crow speed, +10% stamina.', stats: { crowSpeed: 1.2, stamina: 1.1 }, price: 130 },
  'charm-elephant': { id: 'charm-elephant', name: 'Elephant Pearl', slot: 'charm', rarity: 'epic', icon: '🐘', description: '+25% health, +20% stamina.', stats: { maxHealth: 1.25, stamina: 1.2 }, price: 360 },
  'charm-sun': { id: 'charm-sun', name: 'Red Sun Seal', slot: 'charm', rarity: 'legendary', icon: '🔴', description: '+15% damage, +10% move speed.', stats: { damage: 1.15, moveSpeed: 1.1 }, price: 800 },
  // Consumables.
  'herb': { id: 'herb', name: 'Kothala Herb', slot: 'consumable', rarity: 'common', icon: '🌿', description: 'Restores 45 health.', use: { heal: 45 }, price: 25, stack: 10 },
  'vial': { id: 'vial', name: 'Ink Vial', slot: 'consumable', rarity: 'common', icon: '🧪', description: 'Restores 50 ink.', use: { ink: 50 }, price: 25, stack: 10 },
  'tea': { id: 'tea', name: 'Ceylon Tea', slot: 'consumable', rarity: 'rare', icon: '🍵', description: 'Full stamina and a 30-point shield.', use: { stamina: 100, shield: 30 }, price: 60, stack: 5 },
  // Crafting materials (README §22.3).
  'mat-resin': { id: 'mat-resin', name: 'Ink Resin', slot: 'material', rarity: 'common', icon: '🟤', description: 'Sticky black resin left where a Yaksha is banished.', price: 6, stack: 99 },
  'mat-petal': { id: 'mat-petal', name: 'Star Petal', slot: 'material', rarity: 'common', icon: '🌼', description: 'A petal from a Dream bloom, still glowing.', price: 6, stack: 99 },
  'mat-horn': { id: 'mat-horn', name: 'Yaksha Horn', slot: 'material', rarity: 'rare', icon: '🦴', description: 'Snapped from a brute. Hard as stone, light as reed.', price: 18, stack: 99 },
  'mat-mask': { id: 'mat-mask', name: 'Sanni Mask Shard', slot: 'material', rarity: 'epic', icon: '🎭', description: 'A painted shard of a broken demon mask.', price: 40, stack: 99 },
  'mat-ember': { id: 'mat-ember', name: 'Warden Ember', slot: 'material', rarity: 'legendary', icon: '🔥', description: 'The last coal of a Zone Warden. It never cools.', price: 120, stack: 99 },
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
