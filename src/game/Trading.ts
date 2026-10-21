import * as THREE from 'three';
import { h } from '../ui/dom';
import { ITEMS } from '../../shared/items';
import { TRADE, canPay, changeMine, lockMine, newTrade, ready, setLine, theirLock, theirOffer, tradable, type TradeOffer, type TradeState } from '../../shared/trade';
import type { GameEvent } from '../../shared/protocol';

type TradeEvent = Extract<GameEvent, { k: 'trade' }>;

export interface TradeHost {
  localId(): string;
  playerPos(): THREE.Vector3;
  canAct(): boolean;
  /** Other players in the room: id, name and where they stand. */
  peers(): { id: string; name: string; pos: THREE.Vector3 }[];
  bag(): { id: string; qty: number }[];
  count(id: string): number;
  shards(): number;
  add(id: string, n: number): void;
  remove(id: string, n: number): void;
  addShards(n: number): void;
  send(e: GameEvent): void;
  toast(text: string): void;
  open(el: HTMLElement): void;
  close(): void;
  sound(): void;
}

/**
 * Player trading (G19). Walk up to another archer in the room and offer a
 * trade; when they accept, both get the trade window. Each side puts up
 * items and shards; both lock; the swap runs on each peer the moment both
 * locks match the latest offers. Any change unlocks both sides, and either
 * side can walk away.
 */
export class Trading {
  private state: TradeState | null = null;
  /** Invitations: from whom, and until when (seconds on our clock). */
  private invites = new Map<string, number>();
  private sent: { to: string; until: number } | null = null;
  private t = 0;

  constructor(private readonly host: TradeHost) {}

  get active(): boolean {
    return this.state !== null;
  }

  private name(id: string): string {
    return this.host.peers().find((p) => p.id === id)?.name ?? 'an archer';
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.state || !this.host.canAct()) return null;
    const me = this.host.playerPos();
    const near = this.host.peers().filter((p) => p.pos.distanceTo(me) < TRADE.reach).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0];
    if (!near) return null;
    if ((this.invites.get(near.id) ?? -1) > this.t) {
      if (pressed) {
        this.invites.delete(near.id);
        this.host.send({ k: 'trade', s: 'accept', to: near.id });
        this.begin(near.id);
        return null;
      }
      return `<b>[${key}]</b> Accept ${near.name}’s trade`;
    }
    if (this.sent && this.sent.to === near.id && this.sent.until > this.t) return `Waiting for ${near.name} to accept…`;
    if (pressed) {
      this.sent = { to: near.id, until: this.t + TRADE.inviteFor };
      this.host.send({ k: 'trade', s: 'invite', to: near.id });
      this.host.toast(`You offer ${near.name} a trade`);
      return null;
    }
    return `<b>[${key}]</b> Offer ${near.name} a trade`;
  }

  update(dt: number): void {
    this.t += dt;
    const s = this.state;
    if (!s) return;
    // Walked apart, or they left the room: the trade is off.
    const peer = this.host.peers().find((p) => p.id === s.peer);
    if (!peer || peer.pos.distanceTo(this.host.playerPos()) > TRADE.reach * 3) this.cancel(true, peer ? 'You walked too far apart' : 'They left');
  }

  /** A trade event from another peer (already validated by the protocol). */
  remote(from: string, e: TradeEvent): void {
    if (e.to !== this.host.localId()) return;
    const s = this.state;
    switch (e.s) {
      case 'invite':
        if (s) return;
        this.invites.set(from, this.t + TRADE.inviteFor);
        this.host.toast(`🤝 ${this.name(from)} offers you a trade — walk up to them and press interact`);
        return;
      case 'accept':
        if (s || this.sent?.to !== from) return;
        this.sent = null;
        this.begin(from);
        return;
      case 'offer':
        if (!s || s.peer !== from || !e.o) return;
        this.state = theirOffer(s, e.o, e.r ?? 0);
        break;
      case 'lock':
        if (!s || s.peer !== from) return;
        this.state = theirLock(s, e.r ?? -1);
        break;
      case 'cancel':
        if (!s || s.peer !== from) return;
        this.end(`${this.name(from)} called off the trade`);
        return;
    }
    this.settle();
  }

  private begin(peer: string): void {
    this.state = newTrade(peer);
    this.host.sound();
    this.render();
  }

  private change(offer: TradeOffer): void {
    const s = this.state;
    if (!s) return;
    this.state = changeMine(s, offer);
    this.host.send({ k: 'trade', s: 'offer', to: s.peer, o: this.state.mine, r: this.state.myRev });
    this.render();
  }

  private lock(): void {
    const s = this.state;
    if (!s) return;
    if (!canPay(s.mine, (id) => this.host.count(id), this.host.shards())) {
      this.host.toast('You no longer have everything you offered');
      return;
    }
    this.state = lockMine(s);
    this.host.send({ k: 'trade', s: 'lock', to: s.peer, r: this.state.theirRev });
    this.settle();
  }

  /** Both locked: swap on this side. */
  private settle(): void {
    const s = this.state;
    if (!s) return;
    if (!ready(s)) {
      this.render();
      return;
    }
    if (!canPay(s.mine, (id) => this.host.count(id), this.host.shards())) {
      this.cancel(true, 'You no longer have everything you offered');
      return;
    }
    for (const [id, n] of s.mine.items) this.host.remove(id, n);
    if (s.mine.shards) this.host.addShards(-s.mine.shards);
    for (const [id, n] of s.theirs.items) this.host.add(id, n);
    if (s.theirs.shards) this.host.addShards(s.theirs.shards);
    const got = [...s.theirs.items.map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`), s.theirs.shards ? `${s.theirs.shards} ◆` : ''].filter(Boolean).join(' · ');
    this.end(`🤝 Trade done${got ? ` · you received ${got}` : ''}`);
  }

  private cancel(tell: boolean, why: string): void {
    const s = this.state;
    if (s && tell) this.host.send({ k: 'trade', s: 'cancel', to: s.peer });
    this.end(why);
  }

  private end(text: string): void {
    this.state = null;
    this.host.toast(text);
    this.host.close();
  }

  /** The trade window: your bag with +/− on the left, their offer on the right, shards, lock and leave. */
  private render(): void {
    const s = this.state;
    if (!s) return;
    const mine = new Map(s.mine.items);
    const rows = this.host.bag()
      .filter((st) => tradable(ITEMS[st.id]))
      .map((st) => {
        const def = ITEMS[st.id];
        const n = mine.get(st.id) ?? 0;
        const minus = h('button', { class: 'btn small ghost', disabled: n <= 0 }, '−') as HTMLButtonElement;
        const plus = h('button', { class: 'btn small', disabled: n >= st.qty || (n === 0 && s.mine.items.length >= TRADE.maxLines) }, '+') as HTMLButtonElement;
        minus.addEventListener('click', () => this.change(setLine(s.mine, st.id, n - 1)));
        plus.addEventListener('click', () => this.change(setLine(s.mine, st.id, n + 1)));
        return h('div', { class: 'trade-row' }, h('span', { text: `${def.icon} ${def.name} (${st.qty})` }), minus, h('b', { text: String(n) }), plus);
      });
    const shard = (d: number): HTMLButtonElement => {
      const b = h('button', { class: 'btn small ghost', disabled: s.mine.shards + d < 0 || s.mine.shards + d > Math.min(TRADE.maxShards, this.host.shards()) }, `${d > 0 ? '+' : ''}${d} ◆`) as HTMLButtonElement;
      b.addEventListener('click', () => this.change({ items: s.mine.items, shards: s.mine.shards + d }));
      return b;
    };
    const theirs = [...s.theirs.items.map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`), s.theirs.shards ? `${s.theirs.shards} ◆` : ''].filter(Boolean);
    const lockBtn = h('button', { class: 'btn', disabled: s.myLock === s.theirRev }, s.myLock === s.theirRev ? '✓ Locked' : 'Lock my offer') as HTMLButtonElement;
    lockBtn.addEventListener('click', () => this.lock());
    const leave = h('button', { class: 'btn ghost' }, 'Call it off') as HTMLButtonElement;
    leave.addEventListener('click', () => this.cancel(true, 'You called off the trade'));
    const status = s.myLock === s.theirRev ? (s.theirLock === s.myRev ? 'Both locked…' : 'Waiting for them to lock') : s.theirLock === s.myRev ? 'They have locked — lock yours to trade' : 'Change anything and both locks fall';
    this.host.open(h('div', { class: 'panel wide journal' },
      h('h2', { text: `Trade with ${this.name(s.peer)}` }),
      h('p', { class: 'lead small', text: status }),
      h('h3', { text: `Your offer · ${s.mine.shards} ◆` }),
      h('div', { class: 'trade-row' }, h('span', { text: '' }), shard(-100), shard(-10), shard(10), shard(100)),
      ...(rows.length ? rows : [h('p', { class: 'small', text: 'Nothing in your bag can be traded.' })]),
      h('h3', { text: 'Their offer' }),
      h('p', { text: theirs.length ? theirs.join(' · ') : 'Nothing yet' }),
      h('div', { class: 'stack row-end' }, leave, lockBtn)));
  }
}
