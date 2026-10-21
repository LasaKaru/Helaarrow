/**
 * Fishing, cooking and pottery (F19). Pure tables shared by the game and
 * tests: what bites where, what you can cook from it, and where the potters'
 * wheels stand.
 */
import { CITIES, VILLAGES, ZoneId } from './terrain';

/** Catch table per zone: [fish item, weight, night only?]. */
const BASE: [string, number, boolean?][] = [['fish-carp', 80], ['fish-moon', 2, true]];
export const FISH: Partial<Record<ZoneId, [string, number, boolean?][]>> = {
  [ZoneId.Yamato]: [['fish-carp', 60], ['fish-koi', 25], ['fish-moon', 3, true]],
  [ZoneId.Joseon]: [['fish-carp', 55], ['fish-mandarin', 30], ['fish-moon', 3, true]],
  [ZoneId.Anuradhapura]: [['fish-lula', 65], ['fish-carp', 20], ['fish-moon', 3, true]],
  [ZoneId.Angkor]: [['fish-catfish', 55], ['fish-lula', 30], ['fish-moon', 3, true]],
  [ZoneId.Himalaya]: [['fish-trout', 80], ['fish-moon', 3, true]],
  [ZoneId.Highlands]: [['fish-trout', 60], ['fish-carp', 25], ['fish-moon', 2, true]],
  [ZoneId.Lanka]: [['fish-lula', 50], ['fish-carp', 30], ['fish-moon', 2, true]],
};

export const FISH_IDS = ['fish-carp', 'fish-koi', 'fish-mandarin', 'fish-lula', 'fish-catfish', 'fish-trout', 'fish-moon'] as const;

/** What bites, for a roll in [0, 1). */
export function catchFor(zone: ZoneId, night: boolean, roll: number): string {
  const table = (FISH[zone] ?? BASE).filter(([, , n]) => !n || night);
  const total = table.reduce((a, [, w]) => a + w, 0);
  let r = roll * total;
  for (const [id, w] of table) {
    if (r < w) return id;
    r -= w;
  }
  return table[0][0];
}

/** Seconds until a bite, and how long you have to strike. */
export const BITE = { min: 3, max: 9, window: 1.1 } as const;

export interface Dish {
  id: string;
  /** Ingredients; 'fish' means any fish. */
  needs: Record<string, number>;
}

/** Best dishes first: cooking picks the first one you have ingredients for. */
export const DISHES: Dish[] = [
  { id: 'dish-feast', needs: { 'fish-moon': 1, 'fish-koi': 1 } },
  { id: 'dish-maeuntang', needs: { fish: 2, 'mat-resin': 1 } },
  { id: 'dish-ambul', needs: { fish: 2, 'mat-petal': 1 } },
  { id: 'dish-venison', needs: { 'game-meat': 2, 'mat-petal': 1 } },
  { id: 'dish-grilled', needs: { fish: 1 } },
  { id: 'dish-skewer', needs: { 'game-meat': 1 } },
];

/** Can `have` (item → count) pay for a dish? Returns the exact items to spend, or null. */
export function dishCost(d: Dish, have: (id: string) => number): Record<string, number> | null {
  const spend: Record<string, number> = {};
  const left = (id: string): number => have(id) - (spend[id] ?? 0);
  for (const [k, n] of Object.entries(d.needs)) {
    if (k === 'fish') continue;
    if (left(k) < n) return null;
    spend[k] = (spend[k] ?? 0) + n;
  }
  let need = d.needs.fish ?? 0;
  // Spend the commonest fish first; keep the rare ones for feasts.
  for (const f of ['fish-carp', 'fish-lula', 'fish-trout', 'fish-catfish', 'fish-mandarin', 'fish-koi', 'fish-moon']) {
    const take = Math.min(need, left(f));
    if (take > 0) {
      spend[f] = (spend[f] ?? 0) + take;
      need -= take;
    }
  }
  return need > 0 ? null : spend;
}

/** Potter's wheels: in the city, beside a pile of riverbank clay. */
export const WHEELS: Partial<Record<ZoneId, { name: string; at: [number, number] }>> = {
  [ZoneId.Yamato]: { name: 'Raku Kiln', at: [CITIES[ZoneId.Yamato].x + 13, CITIES[ZoneId.Yamato].z + 13] },
  [ZoneId.Joseon]: { name: 'Celadon Kiln', at: [CITIES[ZoneId.Joseon].x + 13, CITIES[ZoneId.Joseon].z + 13] },
  [ZoneId.Anuradhapura]: { name: 'Potters’ Yard', at: [CITIES[ZoneId.Anuradhapura].x + 13, CITIES[ZoneId.Anuradhapura].z + 13] },
};

/** Pottery quality from three timed presses (each 0..1, 1 = dead centre of the sweet spot). */
export function potQuality(scores: number[]): 'pot-master' | 'pot-fine' | 'pot-crude' {
  const avg = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  return avg > 0.82 ? 'pot-master' : avg > 0.45 ? 'pot-fine' : 'pot-crude';
}

/** Cooking fires: one in every village and one on the city square. */
export function cookSpots(zone: ZoneId): [number, number][] {
  const c = CITIES[zone];
  return [...VILLAGES[zone].map((v): [number, number] => [v.x + 7, v.z - 9]), [c.x - 8, c.z - 14]];
}

/** The clay pile beside a wheel. */
export function clayPile(at: [number, number]): [number, number] {
  return [at[0] + 3, at[1]];
}
