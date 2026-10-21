import { describe, expect, it } from 'vitest';
import { TRADE, canPay, changeMine, lockMine, newTrade, ready, sanitizeOffer, setLine, theirLock, theirOffer, tradable } from '../shared/trade';
import { isGameEvent } from '../shared/protocol';
import { ClanStore, CLAN_STASH } from '../shared/clans';
import { ITEMS } from '../shared/items';

describe('player trading (G19)', () => {
  it('only lets priced items change hands', () => {
    expect(tradable(ITEMS['herb'])).toBe(true);
    expect(tradable(ITEMS['bow-yew'])).toBe(false);
    expect(tradable(ITEMS['bow-ascendant'])).toBe(false);
    expect(tradable(undefined)).toBe(false);
  });

  it('cleans offers from the wire', () => {
    expect(sanitizeOffer({ items: [['herb', 2]], shards: 50 })).toEqual({ items: [['herb', 2]], shards: 50 });
    expect(sanitizeOffer({ items: [['bow-yew', 1]], shards: 0 })).toBeNull();
    expect(sanitizeOffer({ items: [['herb', 0]], shards: 0 })).toBeNull();
    expect(sanitizeOffer({ items: [['herb', 1], ['herb', 2]], shards: 0 })).toBeNull();
    expect(sanitizeOffer({ items: [], shards: -1 })).toBeNull();
    expect(sanitizeOffer({ items: [], shards: TRADE.maxShards + 1 })).toBeNull();
  });

  it('builds offers line by line', () => {
    let o = setLine({ items: [], shards: 0 }, 'herb', 3);
    o = setLine(o, 'vial', 1);
    expect(o.items).toEqual([['herb', 3], ['vial', 1]]);
    expect(setLine(o, 'herb', 0).items).toEqual([['vial', 1]]);
    expect(canPay(o, (id) => (id === 'herb' ? 3 : 1), 0)).toBe(true);
    expect(canPay(o, () => 0, 0)).toBe(false);
  });

  it('swaps only when both lock against each other’s latest offer', () => {
    // Two peers, A and B, running the same machine.
    let a = newTrade('B'), b = newTrade('A');
    a = changeMine(a, { items: [['herb', 2]], shards: 0 });
    b = theirOffer(b, a.mine, a.myRev);
    b = changeMine(b, { items: [], shards: 40 });
    a = theirOffer(a, b.mine, b.myRev);
    // A locks, B locks: both ready.
    a = lockMine(a); b = theirLock(b, a.myLock === a.theirRev ? b.myRev : -1);
    b = lockMine(b); a = theirLock(a, a.myRev);
    expect(ready(a)).toBe(true);
    expect(ready(b)).toBe(true);
    // B changes its mind after A locked: every lock falls.
    b = changeMine(b, { items: [], shards: 10 });
    a = theirOffer(a, b.mine, b.myRev);
    expect(ready(a)).toBe(false);
    expect(a.myLock).toBeNull();
    // A stale lock (against an old revision) does nothing.
    expect(theirLock(a, a.myRev - 1).theirLock).toBeNull();
    // An empty trade is never ready.
    let e = newTrade('X');
    e = lockMine(e);
    e = theirLock(e, 0);
    expect(ready(e)).toBe(false);
  });

  it('validates trade events in the protocol', () => {
    expect(isGameEvent({ k: 'trade', s: 'invite', to: 'p2' })).toBe(true);
    expect(isGameEvent({ k: 'trade', s: 'offer', to: 'p2', o: { items: [['herb', 1]], shards: 5 }, r: 3 })).toBe(true);
    expect(isGameEvent({ k: 'trade', s: 'offer', to: 'p2', o: { items: [['bow-yew', 1]], shards: 0 }, r: 3 })).toBe(false);
    expect(isGameEvent({ k: 'trade', s: 'lock', to: 'p2' })).toBe(false);
    expect(isGameEvent({ k: 'trade', s: 'steal', to: 'p2' })).toBe(false);
  });
});

describe('guild hall stash (G19)', () => {
  it('holds tradable items for the clan', () => {
    const s = new ClanStore();
    expect(s.create('INK', 'Ink Guard', '#e0102f', 'ana').ok).toBe(true);
    s.join('INK', 'bo');
    expect(s.deposit('ana', 'herb', 3).ok).toBe(true);
    expect(s.deposit('ana', 'bow-yew', 1).ok).toBe(false);
    expect(s.deposit('zed', 'herb', 1).ok).toBe(false);
    expect(s.withdraw('bo', 'herb', 2).ok).toBe(true);
    expect(s.withdraw('bo', 'herb', 2).ok).toBe(false);
    expect(s.clans.get('INK')!.stash).toEqual({ herb: 1 });
    expect(s.deposit('ana', 'herb', CLAN_STASH.perMove + 1).ok).toBe(false);
    // It survives a save and load.
    const t = new ClanStore();
    t.load(JSON.parse(JSON.stringify(s.save())));
    expect(t.clans.get('INK')!.stash).toEqual({ herb: 1 });
  });
});
