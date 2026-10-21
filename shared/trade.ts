/**
 * Player trading (G19). Two archers in the same room walk up to each other
 * and open a trade: each puts up items and shards, both lock, and the swap
 * happens only when each has locked against the other's latest offer — any
 * change unlocks both sides. There is no host in the middle: both peers
 * run the same small state machine and apply the same swap. Pure rules
 * shared by the game, the protocol check and tests.
 */
import { ITEMS, type ItemDef } from './items';

export const TRADE = {
  /** Metres to start a trade, and seconds an invitation lasts. */
  reach: 4,
  inviteFor: 20,
  /** Most item lines in one offer, items per line and shards. */
  maxLines: 8,
  maxQty: 99,
  maxShards: 100000,
} as const;

export interface TradeOffer {
  items: [string, number][];
  shards: number;
}

export const EMPTY_OFFER: TradeOffer = { items: [], shards: 0 };

/** Can this item change hands? Starter and bound gear (no price) cannot. */
export function tradable(def: ItemDef | undefined): boolean {
  return !!def && def.price > 0;
}

/** A trade offer from the wire, cleaned, or null if malformed. */
export function sanitizeOffer(raw: unknown): TradeOffer | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.items) || o.items.length > TRADE.maxLines) return null;
  if (typeof o.shards !== 'number' || !Number.isInteger(o.shards) || o.shards < 0 || o.shards > TRADE.maxShards) return null;
  const items: [string, number][] = [];
  for (const line of o.items) {
    if (!Array.isArray(line) || line.length !== 2) return null;
    const [id, n] = line as unknown[];
    if (typeof id !== 'string' || !tradable(ITEMS[id]) || typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > TRADE.maxQty) return null;
    if (items.some(([x]) => x === id)) return null;
    items.push([id, n]);
  }
  return { items, shards: o.shards };
}

/** Do you still have everything you are offering? */
export function canPay(offer: TradeOffer, have: (id: string) => number, shards: number): boolean {
  return shards >= offer.shards && offer.items.every(([id, n]) => have(id) >= n);
}

/** Put a quantity of an item into an offer (0 removes the line). */
export function setLine(offer: TradeOffer, id: string, n: number): TradeOffer {
  const items = offer.items.filter(([x]) => x !== id);
  const q = Math.max(0, Math.min(TRADE.maxQty, Math.floor(n)));
  if (q > 0 && items.length < TRADE.maxLines) items.push([id, q]);
  return { items, shards: offer.shards };
}

export interface TradeState {
  peer: string;
  mine: TradeOffer;
  theirs: TradeOffer;
  /** Revision of each side's offer: bumped on every change. */
  myRev: number;
  theirRev: number;
  /** The revision of the other side's offer each side locked against (null: unlocked). */
  myLock: number | null;
  theirLock: number | null;
}

export function newTrade(peer: string): TradeState {
  return { peer, mine: EMPTY_OFFER, theirs: EMPTY_OFFER, myRev: 0, theirRev: 0, myLock: null, theirLock: null };
}

/** You changed your offer: a new revision, and both locks fall. */
export function changeMine(s: TradeState, offer: TradeOffer): TradeState {
  return { ...s, mine: offer, myRev: s.myRev + 1, myLock: null, theirLock: null };
}

/** Their new offer arrived: both locks fall. */
export function theirOffer(s: TradeState, offer: TradeOffer, rev: number): TradeState {
  if (rev <= s.theirRev && rev !== 0) return s;
  return { ...s, theirs: offer, theirRev: rev, myLock: null, theirLock: null };
}

/** You lock against their current offer. */
export function lockMine(s: TradeState): TradeState {
  return { ...s, myLock: s.theirRev };
}

/** They locked against revision `rev` of your offer (stale locks are ignored). */
export function theirLock(s: TradeState, rev: number): TradeState {
  return rev === s.myRev ? { ...s, theirLock: rev } : s;
}

/** Both sides locked against each other's latest offer, and the trade is not empty. */
export function ready(s: TradeState): boolean {
  const empty = !s.mine.items.length && !s.mine.shards && !s.theirs.items.length && !s.theirs.shards;
  return !empty && s.myLock === s.theirRev && s.theirLock === s.myRev;
}
