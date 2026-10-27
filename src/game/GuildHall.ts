import * as THREE from 'three';
import { toon } from '../render/Materials';
import { h } from '../ui/dom';
import { ITEMS } from '../../shared/items';
import { tradable } from '../../shared/trade';
import type { CityInfo } from '../world/City';
import type { Clans } from './Clans';
import { disposeTree } from '../render/dispose';

export interface HallHost {
  playerPos(): THREE.Vector3;
  canAct(): boolean;
  blocked(x: number, z: number): boolean;
  clans: Clans;
  bag(): { id: string; qty: number }[];
  add(id: string, n: number): void;
  remove(id: string, n: number): boolean;
  toast(text: string): void;
  open(el: HTMLElement): void;
  close(): void;
  sound(): void;
}

/**
 * The guild hall (G19): a corner of every city's plaza where your clan's
 * banner flies over a notice board and a shared stash chest. The board
 * lists the members and this week's points; the stash holds anything that
 * can be traded, and the clan server confirms every deposit and withdrawal
 * before anything leaves or enters your bag.
 */
export class GuildHall {
  readonly group = new THREE.Group();
  private at: THREE.Vector3 | null = null;
  private cloth: THREE.Mesh | null = null;
  private busy = false;

  constructor(private readonly host: HallHost) {}

  load(city: CityInfo): void {
    disposeTree(this.group);
    this.group.clear();
    const c = city.def;
    // Opposite side of the plaza from the ledger, on clear ground.
    let x = c.x - 11, z = c.z - 6;
    search: for (const r of [12, 14, 10, 16]) {
      for (let k = 0; k < 16; k++) {
        const a = Math.PI + 0.6 + (k / 16) * Math.PI * 2;
        const px = c.x + Math.sin(a) * r, pz = c.z + Math.cos(a) * r;
        if ([[0, 0], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]].every(([ox, oz]) => !this.host.blocked(px + ox, pz + oz))) {
          x = px;
          z = pz;
          break search;
        }
      }
    }
    const y = city.y;
    const wood = toon(0x5a3a22), dark = toon(0x2a1e14), gold = toon(0xc8a040), paper = toon(0xeee4cc);
    const dais = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 3.2), toon(0x8a8478));
    dais.position.set(x, y + 0.15, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.4, 6), wood);
    pole.position.set(x - 1.8, y + 2.85, z - 1.2);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.9), new THREE.MeshToonMaterial({ color: 0x888888, side: THREE.DoubleSide }));
    cloth.position.set(x - 1.15, y + 4.4, z - 1.2);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 0.1), wood);
    board.position.set(x + 0.6, y + 1.6, z - 1.3);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), paper);
    sheet.position.set(x + 0.6, y + 1.6, z - 1.24);
    for (const s of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), wood);
      leg.position.set(x + 0.6 + s, y + 0.75, z - 1.3);
      this.group.add(leg);
    }
    // The stash chest.
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.8), dark);
    chest.position.set(x + 0.4, y + 0.67, z + 0.6);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 12, 1, false, 0, Math.PI), dark);
    lid.rotation.z = Math.PI / 2;
    lid.position.set(x + 0.4, y + 1.04, z + 0.6);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), gold);
    lock.position.set(x + 0.4, y + 0.85, z + 1.02);
    this.group.add(dais, pole, cloth, board, sheet, chest, lid, lock);
    this.cloth = cloth;
    this.at = new THREE.Vector3(x, y, z);
    this.recolor();
  }

  /** The banner takes your clan's colour (grey and torn if you have none). */
  private recolor(): void {
    const mine = this.host.clans.mine;
    if (this.cloth) (this.cloth.material as THREE.MeshToonMaterial).color.set(mine?.color ?? '#7a7672');
  }

  interact(pressed: boolean, key: string): string | null {
    if (!this.at || !this.host.canAct()) return null;
    const p = this.host.playerPos();
    if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > 3) return null;
    const mine = this.host.clans.mine;
    if (!mine) return 'Clan hall · found or join a clan from the menu to use it';
    if (pressed) {
      this.recolor();
      this.host.open(this.panel());
      void this.host.clans.refresh().then(() => { this.recolor(); if (!this.busy) this.host.open(this.panel()); });
      return null;
    }
    return `<b>[${key}]</b> [${mine.tag}] ${mine.name} · clan hall and stash`;
  }

  private async move(kind: 'deposit' | 'withdraw', id: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.host.sound();
    let err: string | null;
    if (kind === 'deposit') {
      // Take it out of the bag first; give it back if the hall refuses.
      if (!this.host.remove(id, 1)) {
        this.busy = false;
        return;
      }
      err = await this.host.clans.deposit(id, 1);
      if (err) this.host.add(id, 1);
    } else {
      err = await this.host.clans.withdraw(id, 1);
      if (!err) this.host.add(id, 1);
    }
    this.busy = false;
    if (err) this.host.toast(err);
    this.host.open(this.panel());
  }

  private panel(): HTMLElement {
    const mine = this.host.clans.mine!;
    const members = [...mine.members].sort((a, b) => (mine.memberWeek[b] ?? 0) - (mine.memberWeek[a] ?? 0))
      .map((m) => h('div', { class: 'trade-row' }, h('span', { text: m }), h('b', { text: `${mine.memberWeek[m] ?? 0} pts` })));
    const stash = Object.entries(mine.stash ?? {}).map(([id, n]) => {
      const take = h('button', { class: 'btn small', disabled: this.busy }, 'Take 1') as HTMLButtonElement;
      take.addEventListener('click', () => void this.move('withdraw', id));
      return h('div', { class: 'trade-row' }, h('span', { text: `${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id} × ${n}` }), take);
    });
    const bag = this.host.bag().filter((st) => tradable(ITEMS[st.id])).map((st) => {
      const put = h('button', { class: 'btn small ghost', disabled: this.busy }, 'Leave 1') as HTMLButtonElement;
      put.addEventListener('click', () => void this.move('deposit', st.id));
      return h('div', { class: 'trade-row' }, h('span', { text: `${ITEMS[st.id].icon} ${ITEMS[st.id].name} (${st.qty})` }), put);
    });
    return h('div', { class: 'panel wide journal' },
      h('h2', { text: `[${mine.tag}] ${mine.name}` }),
      h('p', { class: 'lead', text: `${mine.members.length} members · ${mine.points} points this week` }),
      h('h3', { text: 'Members this week' }), ...members,
      h('h3', { text: 'Clan stash' }), ...(stash.length ? stash : [h('p', { class: 'small', text: 'Empty. Leave something for your clanmates.' })]),
      h('h3', { text: 'Your bag' }), ...(bag.length ? bag : [h('p', { class: 'small', text: 'Nothing you carry can be shared.' })]),
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { this.host.sound(); this.host.close(); } }, '‹ Back')));
  }
}
