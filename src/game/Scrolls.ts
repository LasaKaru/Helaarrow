import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import { RULE_TEXT, SCROLLS, SCROLL_RADIUS, STAR_REWARDS, scrollStars, type ScrollLevel } from '../../shared/scrolls';
import { ITEMS } from '../../shared/items';
import type { MapMarker } from '../ui/MapView';

export interface ScrollHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  health(): number;
  maxHealth(): number;
  isCrow(): boolean;
  downed(): boolean;
  spawn(kind: EnemyKind, x: number, z: number, masked: boolean): number;
  alive(id: number): boolean;
  despawn(id: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  audio: { victory(): void; hurt(): void; pickup(): void };
}

const KEY = 'helarrow.scrolls.v1';

/**
 * Challenge scrolls (F22): a scroll on a stone stand opens a short arena
 * level — three waves with a twist — rated by stars. Leaving the ring,
 * going down or breaking the rule ends the run.
 */
export class Scrolls {
  readonly group = new THREE.Group();
  private levels: ScrollLevel[] = [];
  private best: Record<string, number> = {};
  private run: { lv: ScrollLevel; wave: number; ids: number[]; t: number; start: number; lost: number; lastHp: number } | null = null;
  private ring: THREE.Mesh | null = null;

  constructor(private readonly host: ScrollHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
      for (const [k, v] of Object.entries(raw)) if (typeof v === 'number' && v >= 1 && v <= 3) this.best[k] = Math.floor(v);
    } catch {
      this.best = {};
    }
  }

  stars(id: string): number {
    return this.best[id] ?? 0;
  }

  totalStars(): number {
    return Object.values(this.best).reduce((a, b) => a + b, 0);
  }

  get active(): boolean {
    return this.run !== null;
  }

  load(zone: ZoneId): void {
    this.stop(null);
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    this.levels = SCROLLS.filter((s) => s.zone === zone);
    for (const lv of this.levels) {
      const [x, z] = lv.at, g = terrainHeight(x, z);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1, 8), new THREE.MeshToonMaterial({ color: 0x8e8a82 }));
      stand.position.set(x, g + 0.5, z);
      const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 10), new THREE.MeshBasicMaterial({ color: 0xf2c22e }));
      scroll.rotation.z = Math.PI / 2;
      scroll.position.set(x, g + 1.2, z);
      scroll.name = 'scroll';
      this.group.add(stand, scroll);
    }
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.run) return null;
    const p = this.host.playerPos();
    const lv = this.levels.find((l) => Math.hypot(l.at[0] - p.x, l.at[1] - p.z) < 2.5);
    if (!lv) return null;
    const s = this.stars(lv.id);
    if (pressed) {
      this.start(lv);
      return null;
    }
    return `<b>[${key}]</b> Challenge: ${lv.name} ${'★'.repeat(s)}${'☆'.repeat(3 - s)} · ${RULE_TEXT[lv.rule]} · ★★ under ${lv.par[0]}s, ★★★ under ${lv.par[1]}s and clean`;
  }

  private start(lv: ScrollLevel): void {
    const g = terrainHeight(lv.at[0], lv.at[1]);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(SCROLL_RADIUS, 0.15, 6, 64), new THREE.MeshBasicMaterial({ color: 0xf2c22e, transparent: true, opacity: 0.7 }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.set(lv.at[0], g + 0.2, lv.at[1]);
    this.group.add(this.ring);
    this.run = { lv, wave: -1, ids: [], t: 0, start: 2, lost: 0, lastHp: this.host.health() };
    this.host.banner(lv.name.toUpperCase(), RULE_TEXT[lv.rule]);
  }

  private spawnWave(): void {
    const r = this.run!;
    r.wave++;
    r.ids = [];
    if (!this.host.authority) return;
    r.lv.waves[r.wave].forEach((kind, i, all) => {
      const a = (i / all.length) * Math.PI * 2 + r.wave;
      r.ids.push(this.host.spawn(kind, r.lv.at[0] + Math.cos(a) * (SCROLL_RADIUS - 4), r.lv.at[1] + Math.sin(a) * (SCROLL_RADIUS - 4), r.lv.rule === 'masked'));
    });
    this.host.toast(`Wave ${r.wave + 1} of ${r.lv.waves.length}`);
  }

  update(dt: number): void {
    const r = this.run;
    if (!r) return;
    const p = this.host.playerPos();
    if (r.start > 0) {
      r.start -= dt;
      if (r.start <= 0) this.spawnWave();
      return;
    }
    r.t += dt;
    const hp = this.host.health();
    if (hp < r.lastHp) r.lost += r.lastHp - hp;
    r.lastHp = hp;
    if (Math.hypot(p.x - r.lv.at[0], p.z - r.lv.at[1]) > SCROLL_RADIUS + 2) return this.stop('You left the ring — the run is void');
    if (this.host.downed()) return this.stop('Banished — the run is void');
    if (r.lv.rule === 'grounded' && this.host.isCrow()) return this.stop('You took wing — the run is void');
    if (r.lv.rule === 'untouched' && r.lost > this.host.maxHealth() * 0.5) return this.stop('Too many wounds — the run is void');
    if (this.ring) this.ring.rotation.z += dt * 0.2;
    if (r.ids.every((id) => !this.host.alive(id))) {
      if (r.wave + 1 < r.lv.waves.length) this.spawnWave();
      else this.finish();
    }
  }

  private finish(): void {
    const r = this.run!;
    const stars = scrollStars(r.lv, r.t, r.lost);
    const before = this.totalStars();
    const prev = this.stars(r.lv.id);
    if (stars > prev) {
      this.best[r.lv.id] = stars;
      try { localStorage.setItem(KEY, JSON.stringify(this.best)); } catch { /* private */ }
    }
    const after = this.totalStars();
    this.host.reward(stars > prev ? 60 * (stars - prev) + 40 : 20);
    for (const [need, item] of STAR_REWARDS) if (before < need && after >= need) {
      this.host.reward(0, item);
      this.host.toast(`${after} stars! ${ITEMS[item].icon} ${ITEMS[item].name}`);
    }
    this.host.audio.victory();
    this.host.banner(`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, `${r.lv.name} · ${Math.round(r.t)}s · lost ${Math.round(r.lost)} health${stars > prev ? ' · new best!' : ''}`);
    this.stop(null);
  }

  private stop(why: string | null): void {
    const r = this.run;
    if (r) for (const id of r.ids) if (this.host.alive(id)) this.host.despawn(id);
    if (this.ring) this.group.remove(this.ring);
    this.ring = null;
    this.run = null;
    if (why) {
      this.host.toast(why);
      this.host.audio.hurt();
    }
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    if (r.start > 0) return `${r.lv.name} · get ready…`;
    const left = r.ids.filter((id) => this.host.alive(id)).length;
    return `${r.lv.name} · wave ${r.wave + 1}/${r.lv.waves.length} · ${left} left · ${Math.floor(r.t)}s (★★ ${r.lv.par[0]}s · ★★★ ${r.lv.par[1]}s)`;
  }

  mapMarkers(): MapMarker[] {
    return this.levels.map((l) => ({ kind: 'giver', x: l.at[0], z: l.at[1], label: `${l.name} ${'★'.repeat(this.stars(l.id))}` }));
  }
}
