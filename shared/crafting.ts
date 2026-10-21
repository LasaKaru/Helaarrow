/**
 * Gear upgrades and crafting (README §22.3). Materials drop from Yakshas
 * and reactions; gear can be upgraded to +5, crafted from recipes, or
 * salvaged back into materials. Pure rules shared by the game and tests.
 */
import { ITEMS, type ItemDef, type ItemStats, type Rarity } from './items';

export const UPGRADE_MAX = 5;

export type Cost = { shards: number; mats: Record<string, number> };

const RARITY_MUL: Record<Rarity, number> = { common: 1, rare: 1.5, epic: 2.2, legendary: 3 };

/** Cost to take gear from level `to - 1` to `to` (1..5). */
export function upgradeCost(def: ItemDef, to: number): Cost {
  const k = RARITY_MUL[def.rarity];
  const mats: Record<string, number> = {};
  if (to <= 2) mats['mat-resin'] = 2 * to;
  else if (to <= 4) {
    mats['mat-resin'] = to;
    mats['mat-horn'] = to - 2;
  } else {
    mats['mat-horn'] = 3;
    mats['mat-mask'] = 1;
    mats['mat-ember'] = 1;
  }
  if (def.slot === 'charm' && to >= 2) mats['mat-petal'] = to;
  return { shards: Math.round(30 * to * k), mats };
}

/** Stat multipliers an upgrade level adds on top of the item's own. */
export function upgradeStats(def: ItemDef, level: number): ItemStats {
  if (level <= 0) return {};
  if (def.slot === 'bow') return { damage: 1 + 0.035 * level };
  if (def.slot === 'quiver') return { maxInk: 1 + 0.05 * level, inkRegen: 1 + 0.02 * level };
  if (def.slot === 'charm') {
    // Charms amplify what they already do: +12% of each bonus per level.
    const out: ItemStats = {};
    for (const [k, v] of Object.entries(def.stats ?? {}) as [keyof ItemStats, number][]) {
      if (v > 1) out[k] = 1 + (v - 1) * 0.12 * level;
    }
    return out;
  }
  return {};
}

export interface Recipe {
  id: string;
  out: string;
  qty: number;
  cost: Cost;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'r-herb', out: 'herb', qty: 2, cost: { shards: 0, mats: { 'mat-petal': 2, 'mat-resin': 1 } } },
  { id: 'r-vial', out: 'vial', qty: 2, cost: { shards: 0, mats: { 'mat-resin': 3 } } },
  { id: 'r-tea', out: 'tea', qty: 1, cost: { shards: 10, mats: { 'mat-petal': 3, 'mat-horn': 1 } } },
  { id: 'r-quiver', out: 'quiver-lacquer', qty: 1, cost: { shards: 50, mats: { 'mat-resin': 8, 'mat-petal': 4 } } },
  { id: 'r-feather', out: 'charm-feather', qty: 1, cost: { shards: 40, mats: { 'mat-petal': 6, 'mat-horn': 2 } } },
  { id: 'r-dunu', out: 'bow-dunu', qty: 1, cost: { shards: 60, mats: { 'mat-horn': 4, 'mat-resin': 6 } } },
  { id: 'r-well', out: 'quiver-well', qty: 1, cost: { shards: 120, mats: { 'mat-horn': 4, 'mat-mask': 2, 'mat-petal': 6 } } },
  { id: 'r-colossus', out: 'bow-colossus', qty: 1, cost: { shards: 150, mats: { 'mat-ember': 1, 'mat-horn': 6, 'mat-mask': 2 } } },
  { id: 'r-hunter', out: 'quiver-hunter', qty: 1, cost: { shards: 40, mats: { 'game-hide': 4, 'mat-resin': 2 } } },
  { id: 'r-antler', out: 'charm-antler', qty: 1, cost: { shards: 40, mats: { 'game-antler': 2, 'game-hide': 1 } } },
  { id: 'r-tusk', out: 'charm-tusk', qty: 1, cost: { shards: 120, mats: { 'game-tusk': 3, 'mat-horn': 2 } } },
  { id: 'r-ascendant', out: 'bow-ascendant', qty: 1, cost: { shards: 300, mats: { 'raid-sigil': 6, 'mat-ember': 2 } } },
  { id: 'r-sun', out: 'charm-sun', qty: 1, cost: { shards: 200, mats: { 'mat-ember': 2, 'mat-mask': 3 } } },
];

/** Materials returned when salvaging a piece of gear. */
export function salvageYield(def: ItemDef): Record<string, number> {
  switch (def.rarity) {
    case 'common': return { 'mat-resin': 2 };
    case 'rare': return { 'mat-resin': 3, 'mat-horn': 1 };
    case 'epic': return { 'mat-horn': 2, 'mat-mask': 1 };
    case 'legendary': return { 'mat-mask': 2, 'mat-ember': 1 };
  }
}

export function canSalvage(def: ItemDef | undefined): boolean {
  return !!def && (def.slot === 'bow' || def.slot === 'quiver' || def.slot === 'charm') && def.price > 0;
}

/** Material drops for a banish (EnemyKind: 0 Grunt, 1 Brute, 2 Thrower, 3 Warden). */
export function rollMaterials(kind: number, masked: boolean, rnd: () => number): [string, number][] {
  const out: [string, number][] = [];
  if (kind === 3) out.push(['mat-ember', 1], ['mat-horn', 2]);
  else if (kind === 1) {
    if (rnd() < 0.6) out.push(['mat-horn', 1]);
    if (rnd() < 0.5) out.push(['mat-resin', 2]);
  } else {
    if (rnd() < (kind === 2 ? 0.5 : 0.4)) out.push(['mat-resin', 1]);
    if (kind === 2 && rnd() < 0.2) out.push(['mat-petal', 1]);
  }
  if (masked && rnd() < 0.5) out.push(['mat-mask', 1]);
  return out;
}

export function costText(c: Cost): string {
  const parts = Object.entries(c.mats).map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`);
  if (c.shards) parts.unshift(`${c.shards} ◆`);
  return parts.join(' · ');
}
