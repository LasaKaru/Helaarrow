import * as THREE from 'three';
import { toon } from '../render/Materials';
import { h } from '../ui/dom';
import { PROJECTS, cofferIncome, parseRestore, type CityRestore, type ProjectId } from '../../shared/restoration';
import { GEAR_SETS, ITEMS } from '../../shared/items';
import type { CityInfo } from '../world/City';
import { disposeTree } from '../render/dispose';

const KEY = 'helarrow.restore.v1';

export interface RestoreHost {
  playerPos(): THREE.Vector3;
  city(): CityInfo;
  cityFound(): boolean;
  shards(): number;
  spend(n: number): boolean;
  addShards(n: number): void;
  toast(text: string): void;
  sound(kind: 'build' | 'coin' | 'click'): void;
  /** Open / close the ledger panel. */
  open(el: HTMLElement): void;
  close(): void;
  /** City gear: do you own a piece already, and hand it over once bought. */
  owns?(item: string): boolean;
  give?(item: string): void;
}

/** Which restored workshop makes each piece of a city's gear set. */
const GEAR_MAKER: ProjectId[] = ['smithy', 'apothecary', 'tailor'];

interface Pole {
  cloth: THREE.Mesh;
}

/**
 * City restoration (README §12.5): a ledger on a lectern in each secret
 * city's plaza lists six projects. Restored projects raise blue banners on
 * the plaza poles, give perks in that zone and fill a coffer with shards
 * you collect at the ledger.
 */
export class Restoration {
  readonly group = new THREE.Group();
  private data: Record<string, CityRestore> = {};
  private poles: Pole[] = [];
  private ledger: THREE.Vector3 | null = null;
  private readonly blue = toon(0x1e3bd6);
  private readonly torn = toon(0x6a1a1a);

  constructor(private readonly host: RestoreHost) {
    try {
      this.data = parseRestore(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = {};
    }
  }

  private get key(): string {
    return this.host.city().def.key;
  }

  private get rec(): CityRestore {
    return (this.data[this.key] ??= { done: [], coffer: 0, at: Date.now() });
  }

  has(id: ProjectId): boolean {
    return this.rec.done.includes(id);
  }

  get count(): number {
    return this.rec.done.length;
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  /** Shards waiting in this city's coffer right now. */
  coffer(): number {
    const r = this.rec;
    return Math.floor(cofferIncome(r.done, (Date.now() - r.at) / 60000, r.coffer));
  }

  load(city: CityInfo): void {
    // The last city's banners and book: freed, not just dropped (I4).
    disposeTree(this.group);
    this.group.clear();
    this.poles = [];
    const c = city.def;
    const wood = toon(0x4a3422), brass = toon(0xb0862a);
    // Six banner poles around the plaza.
    PROJECTS.forEach((_, i) => {
      const a = (i / PROJECTS.length) * Math.PI * 2 + 0.26;
      const x = c.x + Math.sin(a) * 11.5, z = c.z + Math.cos(a) * 11.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.2, 6), wood);
      pole.position.set(x, city.y + 2.6, z);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), brass);
      knob.position.set(x, city.y + 5.25, z);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.6), this.torn);
      cloth.position.set(x + Math.cos(a) * 0.48, city.y + 4.3, z - Math.sin(a) * 0.48);
      cloth.rotation.y = a + Math.PI / 2;
      (cloth.material as THREE.Material).side = THREE.DoubleSide;
      this.group.add(pole, knob, cloth);
      this.poles.push({ cloth });
    });
    // The ledger on a lectern.
    const lx = c.x - 4, lz = c.z + 11;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.4), wood);
    stand.position.set(lx, city.y + 0.55, lz);
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.46), toon(0xe8dcc0));
    book.position.set(lx, city.y + 1.15, lz);
    book.rotation.x = -0.3;
    this.group.add(stand, book);
    this.ledger = new THREE.Vector3(lx, city.y, lz);
    this.refresh();
  }

  private refresh(): void {
    const done = this.rec.done;
    this.poles.forEach((p, i) => {
      const restored = done.includes(PROJECTS[i].id);
      p.cloth.material = restored ? this.blue : this.torn;
      p.cloth.scale.set(1, restored ? 1 : 0.55, 1);
    });
  }

  buy(id: ProjectId): boolean {
    const def = PROJECTS.find((p) => p.id === id);
    if (!def || this.has(id)) return false;
    if (!this.host.spend(def.cost)) {
      this.host.toast('Not enough shards');
      return false;
    }
    // Bank what the coffer earned so far before the rate changes.
    const r = this.rec;
    r.coffer = this.coffer();
    r.at = Date.now();
    r.done.push(id);
    this.save();
    this.refresh();
    this.host.sound('build');
    this.host.toast(`${def.name} — done`);
    return true;
  }

  collect(): number {
    const n = this.coffer();
    const r = this.rec;
    r.coffer = 0;
    r.at = Date.now();
    this.save();
    if (n > 0) {
      this.host.addShards(n);
      this.host.sound('coin');
    }
    return n;
  }

  /** Prompt at the ledger. */
  interact(pressed: boolean, key: string): string | null {
    if (!this.ledger || !this.host.cityFound()) return null;
    if (this.ledger.distanceTo(this.host.playerPos()) > 2.4) return null;
    if (pressed) {
      this.host.open(this.panel());
      return null;
    }
    return `<b>[${key}]</b> Open the restoration ledger`;
  }

  /** The city outfitter: its gear set, each piece made by a restored workshop. */
  private outfitter(): HTMLElement[] {
    const set = GEAR_SETS[this.key];
    if (!set || !this.host.give) return [];
    const rows = set.pieces.map((id, i) => {
      const item = ITEMS[id];
      const maker = PROJECTS.find((p) => p.id === GEAR_MAKER[i])!;
      const owned = this.host.owns?.(id) ?? false;
      const ready = this.has(maker.id);
      const btn = h('button', { class: 'btn small', disabled: owned || !ready || this.host.shards() < item.price }, owned ? '✓ Owned' : ready ? `${item.price} ◆` : `Restore the ${maker.name}`) as HTMLButtonElement;
      btn.addEventListener('click', () => {
        this.host.sound('click');
        if (!this.host.spend(item.price)) return;
        this.host.give!(id);
        this.host.sound('coin');
        this.host.toast(`${item.name} — yours`);
        this.host.open(this.panel());
      });
      return h('div', { class: `quest ${owned ? 'done' : 'open'}` },
        h('div', { class: 'quest-head' }, h('span', { class: 'quest-kind', text: item.icon }), h('span', { class: 'quest-title', text: item.name })),
        h('div', { class: 'quest-detail', text: item.description }),
        h('div', { class: 'stack row-end' }, btn));
    });
    return [h('h3', { text: `Outfitter · ${set.name}` }), h('p', { class: 'lead small', text: `Wear all three: ${set.text}` }), ...rows];
  }

  /** The ledger panel: projects to buy and the coffer to collect. */
  private panel(): HTMLElement {
    const city = this.host.city().def.name;
    const coffer = this.coffer();
    const rows = PROJECTS.map((p) => {
      const done = this.has(p.id);
      const btn = h('button', { class: 'btn small', disabled: done || this.host.shards() < p.cost }, done ? '✓ Restored' : `${p.cost} ◆`) as HTMLButtonElement;
      btn.addEventListener('click', () => {
        this.host.sound('click');
        if (this.buy(p.id)) this.host.open(this.panel());
      });
      return h('div', { class: `quest ${done ? 'done' : 'open'}` },
        h('div', { class: 'quest-head' }, h('span', { class: 'quest-kind', text: p.icon }), h('span', { class: 'quest-title', text: p.name })),
        h('div', { class: 'quest-detail', text: p.perk }),
        h('div', { class: 'stack row-end' }, btn));
    });
    const take = h('button', { class: 'btn', disabled: coffer <= 0 }, `Collect ${coffer} ◆`) as HTMLButtonElement;
    take.addEventListener('click', () => {
      const n = this.collect();
      if (n > 0) this.host.toast(`+${n} ◆ from the city coffer`);
      this.host.open(this.panel());
    });
    return h('div', { class: 'panel wide journal' },
      h('h2', { text: `Restore ${city}` }),
      h('p', { class: 'lead', text: `Restored: ${this.count}/${PROJECTS.length} · Your shards: ${this.host.shards()} ◆` }),
      h('div', { class: 'stack row' }, take),
      ...rows,
      ...this.outfitter(),
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { this.host.sound('click'); this.host.close(); } }, '‹ Back')));
  }
}
