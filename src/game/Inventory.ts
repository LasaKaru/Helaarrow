import { ITEMS, setBonus, type ItemDef, type ItemStats } from '../../shared/items';
import { RECIPES, UPGRADE_MAX, canSalvage, salvageYield, upgradeCost, upgradeStats, type Cost } from '../../shared/crafting';

export interface Stack {
  id: string;
  qty: number;
}

export interface Equipped {
  bow: string;
  quiver: string;
  charm: string | null;
}

export interface UseEffect {
  heal?: number;
  ink?: number;
  stamina?: number;
  shield?: number;
}

const KEY = 'helarrow.inventory.v1';
export const BAG_SLOTS = 30;

/**
 * Inventory, equipment and currency (README §22). Pure logic + local
 * persistence; the UI and the player read from it. Stats from equipped
 * gear multiply into the player's stat block.
 */
export class Inventory {
  bag: Stack[] = [];
  equipped: Equipped = { bow: 'bow-yew', quiver: 'quiver-leather', charm: null };
  shards = 0;
  /** Upgrade level (0..5) per gear item id (README §22.3). */
  upgrades: Record<string, number> = {};
  /** Gameplay hook (stats refresh) and UI hook (panel re-render). */
  onChange: () => void = () => undefined;
  onUi: () => void = () => undefined;
  /** A craft or upgrade succeeded (challenges). */
  onCraft: () => void = () => undefined;

  constructor(load = true) {
    if (load) this.load();
    if (this.bag.length === 0 && this.shards === 0) {
      // Starter kit.
      this.add('herb', 3);
      this.add('vial', 3);
      this.shards = 60;
    }
  }

  static def(id: string): ItemDef | undefined {
    return ITEMS[id];
  }

  count(id: string): number {
    return this.bag.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0);
  }

  /** Add items; returns how many did not fit. */
  add(id: string, qty = 1): number {
    const def = ITEMS[id];
    if (!def) return qty;
    const max = def.stack ?? 1;
    let left = qty;
    for (const s of this.bag) {
      if (left <= 0) break;
      if (s.id !== id || s.qty >= max) continue;
      const take = Math.min(left, max - s.qty);
      s.qty += take;
      left -= take;
    }
    while (left > 0 && this.bag.length < BAG_SLOTS) {
      const take = Math.min(left, max);
      this.bag.push({ id, qty: take });
      left -= take;
    }
    this.changed();
    return left;
  }

  remove(id: string, qty = 1): boolean {
    if (this.count(id) < qty) return false;
    let left = qty;
    for (let i = this.bag.length - 1; i >= 0 && left > 0; i--) {
      const s = this.bag[i];
      if (s.id !== id) continue;
      const take = Math.min(left, s.qty);
      s.qty -= take;
      left -= take;
      if (s.qty <= 0) this.bag.splice(i, 1);
    }
    this.changed();
    return true;
  }

  /** Equip a bow, quiver or charm from the bag (the old one returns to the bag). */
  equip(id: string): boolean {
    const def = ITEMS[id];
    if (!def || (def.slot !== 'bow' && def.slot !== 'quiver' && def.slot !== 'charm')) return false;
    if (!this.remove(id, 1)) return false;
    const prev = this.equipped[def.slot];
    this.equipped = { ...this.equipped, [def.slot]: id };
    if (prev) this.add(prev, 1);
    this.changed();
    return true;
  }

  unequipCharm(): void {
    if (!this.equipped.charm) return;
    if (this.add(this.equipped.charm, 1) > 0) return;
    this.equipped = { ...this.equipped, charm: null };
    this.changed();
  }

  /** Consume one of an item; returns its effect, or null. */
  use(id: string): UseEffect | null {
    const def = ITEMS[id];
    if (!def?.use || !this.remove(id, 1)) return null;
    return def.use;
  }

  /** Market prices (F37): set by the game's economy; half price / list price otherwise. */
  sellPriceOf: (id: string) => number = (id) => Math.max(1, Math.floor((ITEMS[id]?.price ?? 0) / 2));
  buyPriceOf: (id: string) => number = (id) => ITEMS[id]?.price ?? 0;
  onSold: (id: string) => void = () => undefined;

  sell(id: string): boolean {
    const def = ITEMS[id];
    if (!def) return false;
    const price = this.sellPriceOf(id);
    if (!this.remove(id, 1)) return false;
    this.shards += price;
    this.onSold(id);
    this.changed();
    return true;
  }

  buy(id: string): boolean {
    const def = ITEMS[id];
    const price = this.buyPriceOf(id);
    if (!def || this.shards < price) return false;
    if (this.add(id, 1) > 0) return false;
    this.shards -= price;
    this.changed();
    return true;
  }

  addShards(n: number): void {
    this.shards += n;
    this.changed();
  }

  level(id: string): number {
    return this.upgrades[id] ?? 0;
  }

  canAfford(c: Cost): boolean {
    return this.shards >= c.shards && Object.entries(c.mats).every(([id, n]) => this.count(id) >= n);
  }

  private pay(c: Cost): void {
    this.shards -= c.shards;
    for (const [id, n] of Object.entries(c.mats)) this.remove(id, n);
  }

  /** Upgrade a piece of gear one level; returns the reason if it can't. */
  upgrade(id: string): string | null {
    const def = ITEMS[id];
    if (!def || (def.slot !== 'bow' && def.slot !== 'quiver' && def.slot !== 'charm')) return 'Only gear can be upgraded';
    const to = this.level(id) + 1;
    if (to > UPGRADE_MAX) return 'Already at +5';
    const c = upgradeCost(def, to);
    if (!this.canAfford(c)) return 'Not enough materials';
    this.pay(c);
    this.upgrades[id] = to;
    this.changed();
    this.onCraft();
    return null;
  }

  craft(recipeId: string): string | null {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r) return 'Unknown recipe';
    if (!this.canAfford(r.cost)) return 'Not enough materials';
    const free = BAG_SLOTS - this.bag.length;
    if (free <= 0 && !this.bag.some((s) => s.id === r.out && s.qty < (ITEMS[r.out].stack ?? 1))) return 'Bag full';
    this.pay(r.cost);
    this.add(r.out, r.qty);
    this.onCraft();
    return null;
  }

  /** Break a spare piece of gear down into materials. */
  salvage(id: string): boolean {
    const def = ITEMS[id];
    if (!canSalvage(def) || !this.remove(id, 1)) return false;
    for (const [m, n] of Object.entries(salvageYield(def!))) this.add(m, n);
    return true;
  }

  /** Product of equipped stat multipliers. */
  stats(): Required<ItemStats> {
    const out: Required<ItemStats> = { damage: 1, drawSpeed: 1, maxHealth: 1, stamina: 1, inkRegen: 1, maxInk: 1, moveSpeed: 1, crowSpeed: 1 };
    for (const id of [this.equipped.bow, this.equipped.quiver, this.equipped.charm]) {
      const def = id ? ITEMS[id] : undefined;
      if (!def) continue;
      for (const st of [def.stats ?? {}, upgradeStats(def, this.level(def.id))]) {
        for (const k of Object.keys(st) as (keyof ItemStats)[]) out[k] *= st[k] ?? 1;
      }
    }
    // Wearing a whole city gear set adds its bonus.
    const bonus = setBonus([this.equipped.bow, this.equipped.quiver, this.equipped.charm]).stats;
    for (const k of Object.keys(bonus) as (keyof ItemStats)[]) out[k] *= bonus[k] ?? 1;
    return out;
  }

  private changed(): void {
    this.save();
    this.onChange();
    this.onUi();
  }

  toJSON(): { bag: Stack[]; equipped: Equipped; shards: number; upgrades: Record<string, number> } {
    return { bag: this.bag.map((s) => ({ ...s })), equipped: { ...this.equipped }, shards: this.shards, upgrades: { ...this.upgrades } };
  }

  /** Replace the contents (save-slot load); invalid entries are dropped. */
  fromJSON(raw: unknown): void {
    this.bag = [];
    this.shards = 0;
    this.upgrades = {};
    this.equipped = { bow: 'bow-yew', quiver: 'quiver-leather', charm: null };
    this.apply(raw);
    if (this.bag.length === 0 && this.shards === 0) {
      this.add('herb', 3);
      this.add('vial', 3);
      this.shards = 60;
    }
    this.changed();
  }

  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.toJSON()));
    } catch {
      // Storage unavailable: inventory lasts for this session only.
    }
  }

  load(): void {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      raw = null;
    }
    this.apply(raw);
  }

  private apply(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const r = raw as { bag?: unknown; equipped?: Partial<Equipped>; shards?: unknown; upgrades?: unknown };
    this.upgrades = {};
    if (r.upgrades && typeof r.upgrades === 'object') {
      for (const [id, v] of Object.entries(r.upgrades as Record<string, unknown>)) {
        if (ITEMS[id] && typeof v === 'number' && Number.isFinite(v) && v > 0) this.upgrades[id] = Math.min(UPGRADE_MAX, Math.floor(v));
      }
    }
    if (Array.isArray(r.bag)) {
      this.bag = r.bag
        .filter((s): s is Stack => !!s && typeof s.id === 'string' && ITEMS[s.id] !== undefined && typeof s.qty === 'number' && s.qty > 0)
        .slice(0, BAG_SLOTS)
        .map((s) => ({ id: s.id, qty: Math.min(Math.floor(s.qty), ITEMS[s.id].stack ?? 1) }));
    }
    const e = r.equipped ?? {};
    const valid = (id: unknown, slot: string): id is string => typeof id === 'string' && ITEMS[id]?.slot === slot;
    this.equipped = {
      bow: valid(e.bow, 'bow') ? e.bow : 'bow-yew',
      quiver: valid(e.quiver, 'quiver') ? e.quiver : 'quiver-leather',
      charm: valid(e.charm, 'charm') ? e.charm : null,
    };
    this.shards = typeof r.shards === 'number' && Number.isFinite(r.shards) ? Math.max(0, Math.floor(r.shards)) : 0;
  }
}
