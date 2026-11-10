/**
 * The living economy (F37). What a merchant pays depends on where you are
 * (each land wants different goods), on the day (a market swing everyone
 * shares, seeded by the date) and on you: sell a pile of the same goods in
 * one place and the price sags, recovering over the next few minutes.
 */
import { ITEMS, type ItemDef } from './items';
import { ZoneId } from './terrain';

export type Goods = 'fish' | 'pottery' | 'dishes' | 'materials' | 'gear' | 'herbs';

export const GOODS: readonly Goods[] = ['fish', 'pottery', 'dishes', 'materials', 'gear', 'herbs'];

export const GOODS_NAMES: Record<Goods, string> = {
  fish: 'Fish', pottery: 'Pottery', dishes: 'Cooked dishes', materials: 'Crafting materials', gear: 'Bows, quivers and charms', herbs: 'Herbs and vials',
};

/** Which kind of goods an item is (null: not traded, e.g. quest relics). */
export function goodsOf(def: ItemDef): Goods | null {
  if (def.id.startsWith('fish-')) return 'fish';
  if (def.id.startsWith('pot-')) return 'pottery';
  if (def.id.startsWith('dish-')) return 'dishes';
  if (def.slot === 'material') return 'materials';
  if (def.slot === 'bow' || def.slot === 'quiver' || def.slot === 'charm') return 'gear';
  if (def.slot === 'consumable') return 'herbs';
  return null;
}

/** What each land wants: above 1 pays more, below 1 less. */
export const DEMAND: Record<ZoneId, Partial<Record<Goods, number>>> = {
  [ZoneId.Meadows]: { fish: 1.1, gear: 0.9 },
  [ZoneId.Lanka]: { fish: 0.7, pottery: 1.2, herbs: 0.85 },
  [ZoneId.Wonders]: { pottery: 1.3, dishes: 1.2, materials: 0.9 },
  [ZoneId.Highlands]: { dishes: 1.3, fish: 0.85, gear: 1.1 },
  [ZoneId.Yamato]: { pottery: 1.4, fish: 0.85, gear: 1.15 },
  [ZoneId.Joseon]: { pottery: 1.3, herbs: 1.2, dishes: 0.9 },
  [ZoneId.Anuradhapura]: { fish: 1.15, dishes: 1.2, pottery: 0.85 },
  [ZoneId.SilkRoad]: { fish: 1.5, materials: 1.2, pottery: 1.15, gear: 0.9 },
  [ZoneId.Angkor]: { fish: 0.75, materials: 1.15, dishes: 1.1 },
  [ZoneId.Himalaya]: { fish: 1.4, dishes: 1.35, herbs: 1.2, materials: 0.85 },
  [ZoneId.Margin]: { materials: 1.4, gear: 1.2, fish: 0.8 },
  [ZoneId.Bagan]: { pottery: 1.3, fish: 1.15, dishes: 1.1, gear: 0.9 },
  [ZoneId.Lankapura]: { herbs: 1.35, dishes: 1.15, fish: 1.1, gear: 0.95 },
  [ZoneId.Kandy]: { fish: 1.3, pottery: 1.15, dishes: 1.1, herbs: 0.9 },
  [ZoneId.China]: { pottery: 0.8, herbs: 1.2, fish: 1.1, dishes: 1.15 },
  [ZoneId.Rus]: { herbs: 1.15, fish: 1.1, gear: 1.1, pottery: 0.9 },
  [ZoneId.Amazon]: { fish: 0.8, herbs: 1.25, pottery: 1.1, dishes: 1.1 },
  [ZoneId.Rhine]: { gear: 0.9, herbs: 1.1, fish: 1.05, dishes: 1.15 },
  [ZoneId.Anatolia]: { pottery: 0.85, dishes: 1.1, herbs: 1.15, gear: 1.05 },
  [ZoneId.Poland]: { dishes: 0.9, herbs: 1.1, pottery: 1.1, gear: 1.0 },
  [ZoneId.France]: { dishes: 0.85, herbs: 0.95, pottery: 1.05, gear: 1.1 },
  [ZoneId.Mexico]: { dishes: 0.9, herbs: 0.85, pottery: 0.9, gear: 1.15 },
  [ZoneId.Ayutthaya]: { fish: 0.7, dishes: 0.85, pottery: 0.9, gear: 1.15 },
  [ZoneId.Nile]: { fish: 0.8, dishes: 0.9, pottery: 0.85, gear: 1.15 },
  [ZoneId.Yala]: { fish: 0.75, pottery: 1.2, herbs: 1.15, gear: 1.1 },
};

export const ECONOMY = {
  /** Daily swing amplitude (±). */
  swing: 0.25,
  /** Each recent sale of the same goods in a zone knocks this much off (compounding). */
  glut: 0.06,
  /** Recent sales fade by this share per minute. */
  recovery: 0.25,
  /** Never below / above these multiples of the base sell price. */
  floor: 0.35,
  cap: 2.2,
} as const;

function hash(n: number): number {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Today's swing for goods in a zone: the same for every player on the same day. */
export function dailySwing(day: number, zone: ZoneId, g: Goods): number {
  return 1 + (hash(day * 131 + zone * 17 + GOODS.indexOf(g) * 7 + 3) * 2 - 1) * ECONOMY.swing;
}

/** The whole price multiplier for selling goods here today, after `recent` recent sales. */
export function marketMultiplier(zone: ZoneId, g: Goods, day: number, recent = 0): number {
  const m = (DEMAND[zone][g] ?? 1) * dailySwing(day, zone, g) * Math.pow(1 - ECONOMY.glut, recent);
  return Math.max(ECONOMY.floor, Math.min(ECONOMY.cap, m));
}

/** Shards a merchant pays for one of an item. */
export function sellPrice(id: string, zone: ZoneId, day: number, recent = 0): number {
  const def = ITEMS[id];
  if (!def) return 0;
  const g = goodsOf(def);
  const base = def.price / 2;
  return Math.max(1, Math.floor(g ? base * marketMultiplier(zone, g, day, recent) : base));
}

/** Shards a merchant asks for one of an item (the daily swing, gently). */
export function buyPrice(id: string, zone: ZoneId, day: number): number {
  const def = ITEMS[id];
  if (!def) return 0;
  const g = goodsOf(def);
  const k = g ? 1 + (dailySwing(day, zone, g) - 1) * 0.5 : 1;
  return Math.max(1, Math.round(def.price * k));
}

/** Recent sales after `minutes` of rest. */
export function recover(recent: number, minutes: number): number {
  return recent * Math.pow(1 - ECONOMY.recovery, minutes);
}

/** The best and worst goods to sell here today (for the market report). */
export function marketReport(zone: ZoneId, day: number, recent: Partial<Record<Goods, number>> = {}): { goods: Goods; mult: number }[] {
  return GOODS.map((g) => ({ goods: g, mult: marketMultiplier(zone, g, day, recent[g] ?? 0) })).sort((a, b) => b.mult - a.mult);
}
