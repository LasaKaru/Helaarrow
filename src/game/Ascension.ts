import * as THREE from 'three';
import { toon } from '../render/Materials';
import { h } from '../ui/dom';
import { ASCENSION_MAX, NO_ASCENSION, RULES, afterWarden, choose, mods, parseAscension, type AscensionMods, type AscensionState } from '../../shared/ascension';
import type { CityInfo } from '../world/City';
import { disposeGeometries } from '../render/dispose';

const KEY = 'helarrow.ascension.v1';

export interface AscensionHost {
  playerPos(): THREE.Vector3;
  /** Save slot in play (null: no slot, so no ascension). */
  slot(): number | null;
  /** The slot's story is finished, or it is in New Game+. */
  eligible(): boolean;
  campaign(): boolean;
  city(): CityInfo;
  /** Walls, stalls and water: where the stele cannot stand. */
  blocked(x: number, z: number): boolean;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  open(el: HTMLElement): void;
  close(): void;
  /** Rules changed: refresh stats and enemy scaling. */
  changed(): void;
  sound(): void;
}

/**
 * Ascension (G16). A black stele in every city plaza: once the slot's
 * story is done, pick a level from 0 up to the highest unlocked. Each level
 * adds a rule and 10% to shard and XP rewards; beating a Warden at your
 * highest level unlocks the next. Kept per save slot on this device.
 */
export class Ascension {
  readonly group = new THREE.Group();
  private data: Record<string, AscensionState> = {};
  private stele: THREE.Vector3 | null = null;
  private glow: THREE.Mesh | null = null;
  private t = 0;

  constructor(private readonly host: AscensionHost) {
    try {
      this.data = parseAscension(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = {};
    }
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ }
  }

  private get rec(): AscensionState {
    const s = this.host.slot();
    if (s === null) return NO_ASCENSION;
    return this.data[String(s)] ?? NO_ASCENSION;
  }

  /** The level in force right now (0 outside a finished slot's campaign). */
  get level(): number {
    return this.host.campaign() && this.host.slot() !== null && this.host.eligible() ? this.rec.level : 0;
  }

  /** The rules in force right now. */
  mods(): AscensionMods {
    return mods(this.level);
  }

  load(city: CityInfo): void {
    // The last city's monument: freed, not just dropped (I4).
    disposeGeometries(this.group);
    this.group.clear();
    const c = city.def;
    // Somewhere open at the plaza's edge, clear of stalls, poles and the ledger.
    let x = c.x + 4, z = c.z + 11;
    search: for (const r of [11, 13, 9, 15, 7]) {
      for (let k = 0; k < 16; k++) {
        const a = 0.35 + (k / 16) * Math.PI * 2;
        const px = c.x + Math.sin(a) * r, pz = c.z + Math.cos(a) * r;
        if (Math.hypot(px - (c.x - 4), pz - (c.z + 11)) < 5) continue;
        if ([[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.1, 1.1], [-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1]].every(([ox, oz]) => !this.host.blocked(px + ox, pz + oz))) {
          x = px;
          z = pz;
          break search;
        }
      }
    }
    const stone = toon(0x1a1a1e), gold = toon(0xc8a040);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.9), toon(0x6a6660));
    base.position.set(x, city.y + 0.17, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.3), stone);
    slab.position.set(x, city.y + 1.55, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 4), stone);
    cap.position.set(x, city.y + 2.97, z);
    cap.rotation.y = Math.PI / 4;
    // Ten notches up its face, lit for each unlocked level.
    for (let i = 0; i < ASCENSION_MAX; i++) {
      const n = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.04), gold);
      n.position.set(x, city.y + 0.55 + i * 0.2, z + 0.17);
      n.name = `notch${i}`;
      this.group.add(n);
    }
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe0102f }));
    glow.position.set(x, city.y + 3.35, z);
    this.group.add(base, slab, cap, glow);
    this.glow = glow;
    this.stele = new THREE.Vector3(x, city.y, z);
    this.refresh();
  }

  private refresh(): void {
    const r = this.rec;
    for (let i = 0; i < ASCENSION_MAX; i++) {
      const n = this.group.getObjectByName(`notch${i}`);
      if (n) n.visible = i < r.max;
    }
    if (this.glow) this.glow.visible = this.host.eligible() && this.host.slot() !== null;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.glow) this.glow.position.y = (this.stele?.y ?? 0) + 3.35 + Math.sin(this.t * 2) * 0.08;
  }

  interact(pressed: boolean, key: string): string | null {
    if (!this.stele) return null;
    const p = this.host.playerPos();
    if (Math.hypot(p.x - this.stele.x, p.z - this.stele.z) > 2.6) return null;
    if (this.host.slot() === null || !this.host.campaign()) return 'Ascension stele · play a saved campaign to ascend';
    if (!this.host.eligible()) return 'Ascension stele · finish the story to wake it';
    if (pressed) {
      this.host.open(this.panel());
      return null;
    }
    return `<b>[${key}]</b> Ascension · level ${this.rec.level}/${this.rec.max}`;
  }

  /** A Warden fell: at your highest level, the next one unlocks. */
  onWarden(): void {
    const s = this.host.slot();
    if (s === null || !this.host.campaign() || !this.host.eligible()) return;
    const before = this.rec;
    const after = afterWarden(before);
    if (after.max === before.max) return;
    this.data[String(s)] = after;
    this.save();
    this.refresh();
    this.host.banner(`ASCENSION ${after.max} UNLOCKED`, `${RULES[after.max - 1].name}: ${RULES[after.max - 1].text} · choose it at a city’s stele`);
  }

  /** Pick a level (from the panel, or tests). */
  set(level: number): void {
    const s = this.host.slot();
    if (s === null) return;
    this.data[String(s)] = choose(this.rec, level);
    this.save();
    this.refresh();
    this.host.changed();
  }

  /** Unlock up to a level directly (debug and tests). */
  unlock(max: number): void {
    const s = this.host.slot();
    if (s === null) return;
    this.data[String(s)] = { level: this.rec.level, max: Math.max(this.rec.max, Math.min(ASCENSION_MAX, max)) };
    this.save();
    this.refresh();
  }

  private panel(): HTMLElement {
    const r = this.rec;
    const rows = [0, ...RULES.map((x) => x.level)].map((lv) => {
      const locked = lv > r.max;
      const on = lv === r.level;
      const rule = RULES[lv - 1];
      const btn = h('button', { class: 'btn small', disabled: locked || on }, on ? '✓ Chosen' : locked ? '🔒 Locked' : 'Choose') as HTMLButtonElement;
      btn.addEventListener('click', () => {
        this.host.sound();
        this.set(lv);
        this.host.toast(lv === 0 ? 'Ascension off' : `Ascension ${lv} · rewards ×${mods(lv).reward.toFixed(1)}`);
        this.host.open(this.panel());
      });
      return h('div', { class: `quest ${on ? 'done' : 'open'}` },
        h('div', { class: 'quest-head' }, h('span', { class: 'quest-kind', text: lv === 0 ? '○' : String(lv) }), h('span', { class: 'quest-title', text: lv === 0 ? 'No ascension' : rule.name })),
        h('div', { class: 'quest-detail', text: lv === 0 ? 'The world as you first met it.' : `${rule.text} · plus every earlier rule · rewards ×${mods(lv).reward.toFixed(1)}` }),
        h('div', { class: 'stack row-end' }, btn));
    });
    return h('div', { class: 'panel wide journal' },
      h('h2', { text: 'Ascension' }),
      h('p', { class: 'lead', text: `Unlocked: ${r.max}/${ASCENSION_MAX} · Beat a Warden at your highest level to unlock the next.` }),
      ...rows,
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { this.host.sound(); this.host.close(); } }, '‹ Back')));
  }
}
