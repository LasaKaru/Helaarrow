/**
 * Dynamic world events (F38). Every few minutes of open-world play
 * something happens near you: a star falls, a Yaksha hunting party passes,
 * a merchant's cart is ambushed, or a Sanni procession crosses the land.
 * Each shows a beam of light, has a goal and a timer, and pays on success.
 */
export type WorldEventKind = 'star' | 'party' | 'merchant' | 'procession';

export interface WorldEventDef {
  kind: WorldEventKind;
  title: string;
  /** Banner subtitle when it begins. */
  hook: string;
  objective: string;
  /** Seconds to finish. */
  time: number;
  reward: { shards: number; item?: string };
}

export const WORLD_EVENTS: Record<WorldEventKind, WorldEventDef> = {
  star: { kind: 'star', title: 'A Falling Star', hook: 'Something bright fell from the sky nearby — reach it before it cools', objective: 'Reach the fallen star', time: 75, reward: { shards: 150, item: 'mat-ember' } },
  party: { kind: 'party', title: 'Hunting Party', hook: 'A band of Yakshas is out hunting, led by a masked chieftain', objective: 'Banish the hunting party’s chieftain', time: 120, reward: { shards: 220 } },
  merchant: { kind: 'merchant', title: 'Merchant Ambush', hook: 'A merchant’s cart has lost a wheel and Yakshas are closing in', objective: 'Stay by the cart until the wheel is fixed', time: 45, reward: { shards: 180, item: 'charm-feather' } },
  procession: { kind: 'procession', title: 'Sanni Procession', hook: 'Four masked Yakshas march in procession — banish them all before they pass', objective: 'Banish the masked procession', time: 100, reward: { shards: 200, item: 'mat-ember' } },
};

export const WORLD_EVENT_KINDS: readonly WorldEventKind[] = ['star', 'party', 'merchant', 'procession'];

export const EVENT_TIMING = {
  /** Minutes between events (random in range), and before the first. */
  every: [4, 7] as const,
  first: 3,
  /** How far from the player an event begins (m). */
  near: [45, 70] as const,
  /** Leaving an event this far behind lets it pass. */
  leash: 140,
  /** The merchant needs you within this range of the cart. */
  guard: 25,
} as const;

/** Pick the next event kind, avoiding a repeat of the last one. */
export function nextEventKind(last: WorldEventKind | null, r: number): WorldEventKind {
  const pool = WORLD_EVENT_KINDS.filter((k) => k !== last);
  return pool[Math.floor(r * pool.length) % pool.length];
}
