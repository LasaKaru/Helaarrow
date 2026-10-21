import * as THREE from 'three';
import { toon } from '../render/Materials';
import { FEAST, LOOKOUT_RANGE, NEW_VILLAGE, VPROJECTS, parseVillages, readyToday, shortfall, sitePos, type VProjectDef, type VProjectId, type VillageState } from '../../shared/villagebuild';
import { civilianLook } from '../../shared/civilians';
import type { CityStyle } from '../../shared/terrain';
import { ITEMS } from '../../shared/items';
import { Figures, lowerShape } from './Figures';
import type { VillageInfo } from '../world/Village';
import type { MapMarker } from '../ui/MapView';
import type { Collider } from '../world/Colliders';

const KEY = 'helarrow.villages.v1';
const STYLE: Record<string, CityStyle> = { gassho: 'edo', minka: 'edo', choga: 'hanok', giwa: 'hanok', gama: 'sinhala', yurt: 'oasis', adobe: 'oasis', stilt: 'khmer', stone: 'dzong', tent: 'dzong', bagan: 'burmese' };

export interface RebuildHost {
  playerPos(): THREE.Vector3;
  /** On foot, not a crow, not downed. */
  canAct(): boolean;
  villages(): VillageInfo[];
  groundAt(x: number, z: number): number;
  /** Houses, walls and water: where a site cannot go. */
  blocked(x: number, z: number): boolean;
  addCollider(c: Collider): void;
  removeCollider(c: Collider): void;
  day(): number;
  shards(): number;
  spend(n: number): boolean;
  addShards(n: number): void;
  count(id: string): number;
  add(id: string, n: number): void;
  remove(id: string, n: number): void;
  heal(): void;
  refill(): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  xp(n: number): void;
  sound(kind: 'build' | 'coin' | 'click'): void;
}

interface Site {
  village: VillageInfo;
  def: VProjectDef;
  x: number;
  z: number;
  y: number;
  yaw: number;
  /** Construction stakes (unbuilt) and the finished building. */
  ruin: THREE.Group;
  built: THREE.Group;
  /** Solid parts of the finished building, added once it stands. */
  colliders: Collider[];
  solid: boolean;
}

interface Worker {
  site: Site;
  slot: number;
  /** Role in the little scene at the site. */
  role: 'pull' | 'chat' | 'carry' | 'guard' | 'pray';
  phase: number;
  lower: 0 | 1 | 2;
}

/**
 * Village rebuilding (G15). Four sites in every village — well, granary,
 * watchtower, shrine — stand as stakes and rubble until you pay their
 * shards and materials; then the building goes up, villagers come back to
 * work at it, and it gives something (water, a daily meal, a lookout that
 * marks nearby Yakshas, a daily prayer that refills ink and powers). All
 * four rebuilt and the village holds a feast for you. Saved per village on
 * this device.
 */
export class Rebuilding {
  readonly group = new THREE.Group();
  private data: Record<string, VillageState> = {};
  private sites: Site[] = [];
  private workers: Worker[] = [];
  private figs: Figures | null = null;
  private inside: string | null = null;
  private t = 0;

  constructor(private readonly host: RebuildHost) {
    try {
      this.data = parseVillages(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = {};
    }
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ }
  }

  private state(key: string): VillageState {
    return (this.data[key] ??= { ...NEW_VILLAGE, done: [], used: {} });
  }

  /** Rebuilt projects in a village (0..4). */
  progress(key: string): number {
    return this.data[key]?.done.length ?? 0;
  }

  load(): void {
    this.clear();
    for (const v of this.host.villages()) {
      VPROJECTS.forEach((def, i) => {
        const p = this.clearSpot(v, i);
        const y = this.host.groundAt(p.x, p.z);
        const ruin = this.buildRuin(def.id);
        const built = this.buildDone(def.id);
        for (const g of [ruin, built]) {
          g.position.set(p.x, y, p.z);
          g.rotation.y = p.yaw;
          this.group.add(g);
        }
        this.sites.push({ village: v, def, x: p.x, z: p.z, y, yaw: p.yaw, ruin, built, colliders: this.solids(def.id, p.x, p.z, y, p.yaw), solid: false });
      });
    }
    // Everyone who could come back, in one batch; the ones whose building is not up yet stay hidden.
    for (const s of this.sites) {
      const roles: Worker['role'][] = s.def.id === 'well' ? ['pull', 'chat'] : s.def.id === 'granary' ? ['carry', 'carry', 'chat'] : s.def.id === 'tower' ? ['guard'] : ['pray', 'pray'];
      roles.slice(0, s.def.people).forEach((role, k) => this.workers.push({ site: s, slot: this.workers.length, role, phase: k * 1.7 + s.x * 0.01, lower: 0 }));
    }
    if (this.workers.length) {
      this.figs = new Figures(this.group, this.workers.length);
      this.workers.forEach((w, i) => {
        const look = civilianLook(STYLE[w.site.village.def.style] ?? 'edo', Math.round(w.site.x * 13 + w.site.z * 7) + i).look;
        w.lower = lowerShape(look);
        this.figs!.setLook(i, look);
      });
      this.figs.commitColors();
    }
    this.refresh();
  }

  private clear(): void {
    this.figs?.dispose();
    this.figs = null;
    for (const s of this.sites) {
      for (const g of [s.ruin, s.built]) g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      if (s.solid) for (const c of s.colliders) this.host.removeCollider(c);
    }
    this.group.clear();
    this.sites = [];
    this.workers = [];
    this.inside = null;
  }

  private refresh(): void {
    for (const s of this.sites) {
      const done = this.state(s.village.def.key).done.includes(s.def.id);
      s.ruin.visible = !done;
      s.built.visible = done;
      if (done && !s.solid) for (const c of s.colliders) this.host.addCollider(c);
      s.solid = done;
    }
  }

  /** The site's spot, swung round the village ring until it clears houses, walls and water. */
  private clearSpot(v: VillageInfo, i: number): { x: number; z: number; yaw: number } {
    const base = sitePos(v.def, i);
    const a0 = Math.atan2(base.x - v.def.x, base.z - v.def.z);
    const d = Math.hypot(base.x - v.def.x, base.z - v.def.z);
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      for (const dd of [d, d * 1.25, d * 0.8]) {
        const a = a0 + k * 0.2;
        const x = v.def.x + Math.sin(a) * dd, z = v.def.z + Math.cos(a) * dd;
        const clear = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2.1, 2.1], [-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1]].every(([ox, oz]) => !this.host.blocked(x + ox, z + oz));
        if (clear) return { x, z, yaw: a + Math.PI };
      }
    }
    return base;
  }

  /** Colliders for a finished building. */
  private solids(id: VProjectId, x: number, z: number, y: number, yaw: number): Collider[] {
    if (id === 'tower') {
      // Four legs: you can walk in under the platform.
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]].map(([lx, lz]) => ({ kind: 'cyl' as const, x: x + lx * c + lz * s, z: z - lx * s + lz * c, r: 0.18, y0: y - 1, y1: y + 7 }));
    }
    const r = id === 'well' ? 1.05 : id === 'granary' ? 1.7 : 1.1;
    const h = id === 'well' ? 0.9 : id === 'granary' ? 4.2 : 2.6;
    return [{ kind: 'cyl', x, z, r, y0: y - 1, y1: y + h }];
  }

  interact(pressed: boolean, key: string): string | null {
    if (!this.host.canAct()) return null;
    const p = this.host.playerPos();
    let site: Site | null = null;
    let best = 3.2;
    for (const s of this.sites) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < best) {
        best = d;
        site = s;
      }
    }
    if (!site) return null;
    const st = this.state(site.village.def.key);
    const def = site.def;
    const vname = site.village.def.name;
    if (!st.done.includes(def.id)) {
      const cost = [`${def.cost.shards} ◆`, ...Object.entries(def.cost.mats).map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`)].join(' · ');
      const short = shortfall(def, this.host.shards(), (id) => this.host.count(id));
      if (short) {
        const need = [short.shards ? `${short.shards} ◆` : '', ...Object.entries(short.mats).map(([id, n]) => `${n} ${ITEMS[id]?.name ?? id}`)].filter(Boolean).join(', ');
        return `${def.icon} ${def.name} (${vname}) · ${cost} · still need ${need}`;
      }
      if (pressed) {
        if (!this.host.spend(def.cost.shards)) return null;
        for (const [id, n] of Object.entries(def.cost.mats)) this.host.remove(id, n);
        st.done.push(def.id);
        this.host.sound('build');
        this.host.xp(80);
        this.host.toast(`${def.icon} ${vname}: ${def.name.toLowerCase()} — done! ${def.perk}.`);
        if (st.done.length === VPROJECTS.length && !st.feast) {
          st.feast = true;
          this.host.addShards(FEAST.shards);
          this.host.add(FEAST.item, 1);
          this.host.banner('VILLAGE REBUILT', `${vname} holds a feast in your honour · ${FEAST.shards} ◆ and a gift`);
        }
        this.save();
        this.refresh();
        return null;
      }
      return `<b>[${key}]</b> ${def.icon} ${def.name} · ${cost}`;
    }
    // Rebuilt: use it.
    const day = this.host.day();
    if (def.id === 'well') {
      if (pressed) {
        this.host.heal();
        this.host.sound('click');
        this.host.toast('🪣 Cold, clear water. You feel restored.');
        return null;
      }
      return `<b>[${key}]</b> 🪣 ${def.verb}`;
    }
    if (def.id === 'tower') return `🗼 ${vname} watchtower · the lookout marks Yakshas within ${LOOKOUT_RANGE} m on your map`;
    if (!readyToday(st, def.id, day)) return `${def.icon} ${def.id === 'granary' ? 'Your share is taken for today' : 'You have prayed here today'} · come back tomorrow`;
    if (pressed) {
      st.used[def.id] = day;
      if (def.id === 'granary') {
        const dish = st.done.length === VPROJECTS.length ? 'dish-venison' : 'dish-skewer';
        this.host.add(dish, 1);
        this.host.toast(`🌾 The villagers hand you ${ITEMS[dish].name}`);
      } else {
        this.host.refill();
        this.host.toast('⛩ The shrine’s old ink fills you: ink and powers restored');
      }
      this.host.sound('coin');
      this.save();
      return null;
    }
    return `<b>[${key}]</b> ${def.icon} ${def.verb}`;
  }

  update(dt: number): void {
    this.t += dt;
    // Entering a village tells you how far it has come back.
    const p = this.host.playerPos();
    const v = this.host.villages().find((x) => Math.hypot(p.x - x.def.x, p.z - x.def.z) < x.def.r + 6);
    const key = v?.def.key ?? null;
    if (key !== this.inside) {
      this.inside = key;
      if (v) {
        const n = this.progress(v.def.key);
        this.host.toast(n === VPROJECTS.length ? `🏘 ${v.def.name} · rebuilt and thriving` : `🏘 ${v.def.name} · ${n}/${VPROJECTS.length} rebuilt — look for the stakes`);
      }
    }
    const f = this.figs;
    if (!f) return;
    for (const w of this.workers) {
      const s = w.site;
      if (!s.built.visible || Math.hypot(p.x - s.x, p.z - s.z) > 120) {
        f.hide(w.slot);
        continue;
      }
      const t = this.t + w.phase;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      const sx = Math.cos(s.yaw), sz = -Math.sin(s.yaw);
      let x = s.x, z = s.z, y = s.y, yaw = s.yaw + Math.PI, swing = 0, bend = 0, arms: [number, number] | undefined, wave = false;
      switch (w.role) {
        case 'pull':
          // Hauling the bucket up, hand over hand.
          x += fx * 1.4; z += fz * 1.4;
          arms = [-1.6 - Math.sin(t * 2.4) * 0.5, -1.6 + Math.sin(t * 2.4) * 0.5];
          bend = 0.25;
          break;
        case 'chat':
          x += fx * 1.6 + sx * 1.6; z += fz * 1.6 + sz * 1.6;
          yaw = s.yaw + Math.PI * 0.75;
          wave = Math.sin(t * 0.7) > 0.4;
          break;
        case 'carry': {
          // Sacks from the granary door to a cart and back.
          const k = (Math.sin(t * 0.5) + 1) / 2;
          const side = w.slot % 2 ? 1 : -1;
          x += fx * (2 + k * 4) + sx * side * 1.2; z += fz * (2 + k * 4) + sz * side * 1.2;
          yaw = s.yaw + (Math.cos(t * 0.5) > 0 ? 0 : Math.PI);
          swing = Math.sin(t * 6) * 0.4;
          arms = [-2.6, -2.6];
          break;
        }
        case 'guard':
          // On the platform, turning slowly to scan the fields.
          y += 5.6;
          yaw = s.yaw + Math.sin(t * 0.25) * 2.2;
          break;
        case 'pray':
          x += fx * (2.2 + (w.slot % 2) * 0.2) + sx * ((w.slot % 2) ? 0.8 : -0.8); z += fz * (2.2 + (w.slot % 2) * 0.2) + sz * ((w.slot % 2) ? 0.8 : -0.8);
          bend = 0.5 + Math.sin(t * 0.6) * 0.15;
          arms = [-1.2, -1.2];
          break;
      }
      f.pose(w.slot, { x, y: w.role === 'guard' ? y : this.host.groundAt(x, z), z, yaw, scale: 1, lower: w.lower, swing, bend, arms, wave, t });
    }
    f.commit();
  }

  /** Yakshas a rebuilt watchtower's lookout can see, for the map. */
  lookout(enemies: { x: number; z: number }[]): MapMarker[] {
    const towers = this.sites.filter((s) => s.def.id === 'tower' && s.built.visible);
    if (!towers.length) return [];
    return enemies.filter((e) => towers.some((t) => Math.hypot(e.x - t.x, e.z - t.z) < LOOKOUT_RANGE)).map((e) => ({ kind: 'enemy', x: e.x, z: e.z }));
  }

  /** Project ids rebuilt in a village (for tests and the map). */
  doneIn(key: string): VProjectId[] {
    return this.data[key]?.done.slice() ?? [];
  }

  // --- Visuals -------------------------------------------------------------------------------
  private buildRuin(id: VProjectId): THREE.Group {
    const g = new THREE.Group();
    const stake = toon(0x6a5034), rope = toon(0xd8c890), plank = toon(0x8a6a44), stone = toon(0x8a8680);
    // Four stakes with a rope around the plot, a pile of planks and rubble.
    for (const [x, z] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 5), stake);
      m.position.set(x, 0.55, z);
      g.add(m);
    }
    for (const [x, z, ry] of [[0, -2, 0], [2, 0, Math.PI / 2], [0, 2, 0], [-2, 0, Math.PI / 2]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(4, 0.03, 0.03), rope);
      r.position.set(x, 0.9, z);
      r.rotation.y = ry;
      g.add(r);
    }
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.25), plank);
      p.position.set(-0.6, 0.06 + i * 0.09, -0.6 + (i % 2) * 0.1);
      p.rotation.y = i * 0.2;
      g.add(p);
    }
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 3) * 0.08), stone);
      r.position.set(0.8 + (i % 2) * 0.4, 0.15, 0.4 + i * 0.25);
      g.add(r);
    }
    // A sign with the project's colour so you can tell sites apart.
    const color = { well: 0x2a6ab0, granary: 0xc8a030, tower: 0x6a4a2a, shrine: 0xc0302a }[id];
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), stake);
    post.position.set(-1.6, 0.7, 1.6);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.05), toon(color));
    sign.position.set(-1.6, 1.3, 1.6);
    g.add(post, sign);
    return g;
  }

  private buildDone(id: VProjectId): THREE.Group {
    const g = new THREE.Group();
    const wood = toon(0x6a4a2e), stone = toon(0x9a968e), thatch = toon(0xb89a5a), red = toon(0xb5121b), white = toon(0xe8e2d4);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
      return o;
    };
    if (id === 'well') {
      add(new THREE.CylinderGeometry(0.9, 1, 0.8, 14, 1, true), stone, 0, 0.4, 0).material = toon(0x9a968e, { side: THREE.DoubleSide });
      add(new THREE.CircleGeometry(0.85, 14), toon(0x1a3a5a), 0, 0.3, 0).rotation.x = -Math.PI / 2;
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.06, 2, 6), wood, s * 0.9, 1, 0);
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), wood, 0, 1.7, 0).rotation.z = Math.PI / 2;
      add(new THREE.ConeGeometry(1.3, 0.8, 4), thatch, 0, 2.3, 0).rotation.y = Math.PI / 4;
      add(new THREE.CylinderGeometry(0.16, 0.13, 0.25, 8), wood, 0.2, 1.1, 0);
    } else if (id === 'granary') {
      // A thatched store on stilts, safe from damp and rats.
      for (const [x, z] of [[-1.2, -1], [1.2, -1], [1.2, 1], [-1.2, 1]]) add(new THREE.CylinderGeometry(0.1, 0.12, 1, 6), wood, x, 0.5, z);
      add(new THREE.BoxGeometry(2.8, 1.8, 2.4), toon(0xc8a878), 0, 1.9, 0);
      add(new THREE.ConeGeometry(2.3, 1.6, 4), thatch, 0, 3.6, 0).rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(0.7, 1.1, 0.05), wood, 0, 1.75, 1.22);
      for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.28, 8, 6), toon(0xd8c8a0), 1.6 + i * 0.3, 0.25, 1.4 - i * 0.2).scale.set(1, 0.8, 1);
    } else if (id === 'tower') {
      // A tall timber lookout with a railed platform and a little roof.
      for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) add(new THREE.CylinderGeometry(0.1, 0.13, 7, 6), wood, x, 3.5, z);
      for (const y of [1.8, 3.6]) for (const r of [0, Math.PI / 2]) add(new THREE.BoxGeometry(2.4, 0.08, 0.08), wood, 0, y, 0).rotation.set(0, r, 0.7);
      add(new THREE.BoxGeometry(2.4, 0.15, 2.4), wood, 0, 5.5, 0);
      for (const [x, z, ry] of [[0, -1.15, 0], [0, 1.15, 0], [1.15, 0, Math.PI / 2], [-1.15, 0, Math.PI / 2]]) add(new THREE.BoxGeometry(2.3, 0.08, 0.06), wood, x, 6.3, z).rotation.y = ry;
      add(new THREE.ConeGeometry(1.8, 1.1, 4), thatch, 0, 7.6, 0).rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(0.06, 0.8, 0.5), red, 1.2, 6.9, 0);
    } else {
      // A small painted shrine with prayer flags.
      add(new THREE.BoxGeometry(2, 0.4, 1.6), stone, 0, 0.2, 0);
      add(new THREE.BoxGeometry(1.3, 1.3, 1), white, 0, 1.05, 0);
      add(new THREE.ConeGeometry(1.2, 0.9, 4), red, 0, 2.1, 0).rotation.y = Math.PI / 4;
      add(new THREE.SphereGeometry(0.12, 8, 6), toon(0xd8a830), 0, 2.65, 0);
      const flags = [0xe0102f, 0xf2c22e, 0x2f8a4a, 0x1e5ad6, 0xf4f2ec];
      for (let i = 0; i < 5; i++) add(new THREE.PlaneGeometry(0.3, 0.4), toon(flags[i], { side: THREE.DoubleSide }), -1 + i * 0.5, 2.3 - Math.abs(i - 2) * 0.12, 1.2);
      add(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 5), wood, -1.3, 1.25, 1.2);
      add(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 5), wood, 1.3, 1.25, 1.2);
    }
    return g;
  }
}
