import { ITEMS } from '../../shared/items';
import { GOODS, GOODS_NAMES, buyPrice, goodsOf, marketReport, recover, sellPrice, type Goods } from '../../shared/economy';
import { dayIndex } from '../../shared/challenges';
import { ZoneId } from '../../shared/terrain';

const KEY = 'helarrow.market.v1';

/**
 * The living economy (F37): remembers what you have sold where (so a glut
 * sags the price and recovers with time) and prices everything for the
 * zone you are in and today's market.
 */
export class Economy {
  /** Recent sales per zone and goods, and when they were last updated (ms). */
  private recent: Record<number, Partial<Record<Goods, number>>> = {};
  private stamp = Date.now();

  constructor(private readonly zone: () => ZoneId, private readonly clock: () => number = () => Date.now()) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { recent?: Record<string, Record<string, number>>; t?: number } | null;
      if (raw?.recent) for (const [z, m] of Object.entries(raw.recent)) {
        const zi = Number(z);
        if (!Number.isInteger(zi) || ZoneId[zi] === undefined) continue;
        for (const g of GOODS) if (typeof m[g] === 'number' && m[g] > 0) (this.recent[zi] ??= {})[g] = m[g];
      }
      if (typeof raw?.t === 'number') this.stamp = raw.t;
    } catch {
      /* fresh market */
    }
    this.decay();
  }

  private get day(): number {
    return dayIndex(this.clock());
  }

  /** Let recent sales fade with the minutes that have passed. */
  private decay(): void {
    const now = this.clock();
    const min = Math.max(0, (now - this.stamp) / 60000);
    if (min < 0.05) return;
    for (const m of Object.values(this.recent)) for (const g of GOODS) if (m[g]) {
      m[g] = recover(m[g]!, min);
      if (m[g]! < 0.05) delete m[g];
    }
    this.stamp = now;
  }

  sellPrice(id: string): number {
    this.decay();
    const def = ITEMS[id];
    const g = def ? goodsOf(def) : null;
    const z = this.zone();
    return sellPrice(id, z, this.day, g ? this.recent[z]?.[g] ?? 0 : 0);
  }

  buyPrice(id: string): number {
    return buyPrice(id, this.zone(), this.day);
  }

  /** An item was sold here: the glut grows. */
  sold(id: string): void {
    const def = ITEMS[id];
    const g = def ? goodsOf(def) : null;
    if (!g) return;
    const z = this.zone();
    const m = (this.recent[z] ??= {});
    m[g] = (m[g] ?? 0) + 1;
    try {
      localStorage.setItem(KEY, JSON.stringify({ recent: this.recent, t: this.stamp }));
    } catch {
      /* private mode */
    }
  }

  /** One line for the merchant: what sells well here today, and what does not. */
  report(): string {
    this.decay();
    const r = marketReport(this.zone(), this.day, this.recent[this.zone()] ?? {});
    const best = r.slice(0, 2).map((x) => `${GOODS_NAMES[x.goods]} ×${x.mult.toFixed(2)}`).join(', ');
    const worst = r[r.length - 1];
    return `Selling well here today: ${best} · poorly: ${GOODS_NAMES[worst.goods]} ×${worst.mult.toFixed(2)}`;
  }

  /** Price multiplier for an item here now (UI hints). */
  hint(id: string): number {
    const def = ITEMS[id];
    if (!def) return 1;
    return this.sellPrice(id) / Math.max(1, Math.floor(def.price / 2));
  }
}
