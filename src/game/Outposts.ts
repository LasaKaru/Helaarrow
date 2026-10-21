import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import { Banner } from '../world/Banner';
import { toon } from '../render/Materials';
import { EnemyKind } from '../../shared/rules';
import { CAMP_TRIGGER, SHRINE_RADIUS, SHRINE_SET_REWARD, campsFor, shrinesFor, type CampDef, type ShrineDef } from '../../shared/outposts';
import type { ZoneId } from '../../shared/terrain';
import type { MapMarker } from '../ui/MapView';

export interface OutpostHost {
  readonly authority: boolean;
  /** Camps run only in the solo / host campaign. */
  active(): boolean;
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  /** Is this spot blocked (inside a building or under water)? */
  blocked(x: number, z: number): boolean;
  spawn(kind: EnemyKind, x: number, z: number, masked: boolean): number | null;
  alive(id: number): boolean;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string, xp?: number): void;
  pickup(pos: THREE.Vector3): void;
  save(): void;
}

interface Camp {
  def: CampDef;
  cleared: boolean;
  ids: Set<number>;
  started: boolean;
  group: THREE.Group;
  banner: Banner;
  fire: THREE.Mesh;
}

interface Shrine {
  def: ShrineDef;
  x: number;
  z: number;
  got: boolean;
  group: THREE.Group;
  drop: THREE.Mesh;
}

/**
 * Yaksha camps and ink shrines in the outer ring (README §12.4). Camps raise
 * their garrison when you come close; banish every one to free the camp for
 * good (loot, XP, a blue banner and a fast-travel point). Shrines are found
 * by walking up to them; the full set in a zone pays a bonus.
 */
export class Outposts {
  readonly group = new THREE.Group();
  private camps: Camp[] = [];
  private shrines: Shrine[] = [];
  private time = 0;

  constructor(private readonly host: OutpostHost) {}

  load(zone: ZoneId, done: { camps: string[]; shrines: string[] }): void {
    this.clear();
    for (const def of campsFor(zone)) this.camps.push(this.buildCamp(def, done.camps.includes(def.id)));
    for (const def of shrinesFor(zone)) {
      // Nudge shrines off buildings and out of water.
      let { x, z } = def;
      for (let k = 0; k < 12 && this.host.blocked(x, z); k++) {
        const d = Math.hypot(x, z) || 1;
        x -= (x / d) * 9;
        z -= (z / d) * 9;
      }
      this.shrines.push(this.buildShrine(def, x, z, done.shrines.includes(def.id)));
    }
  }

  clear(): void {
    for (const o of [...this.camps, ...this.shrines]) {
      this.group.remove(o.group);
      disposeTree(o.group);
    }
    this.camps = [];
    this.shrines = [];
  }

  /** Saved state for the slot. */
  state(): { camps: string[]; shrines: string[] } {
    return { camps: this.camps.filter((c) => c.cleared).map((c) => c.def.id), shrines: this.shrines.filter((s) => s.got).map((s) => s.def.id) };
  }

  get shrineCount(): { got: number; total: number } {
    return { got: this.shrines.filter((s) => s.got).length, total: this.shrines.length };
  }

  get campCount(): { cleared: number; total: number } {
    return { cleared: this.camps.filter((c) => c.cleared).length, total: this.camps.length };
  }

  update(dt: number, wind: number): void {
    this.time += dt;
    const p = this.host.playerPos();
    for (const c of this.camps) {
      c.banner.update(this.time, wind);
      c.fire.visible = !c.cleared;
      if (!c.cleared) c.fire.scale.y = 1 + Math.sin(this.time * 9 + c.def.x) * 0.15;
      if (c.cleared || !this.host.active()) continue;
      const d = Math.hypot(p.x - c.def.x, p.z - c.def.z);
      if (!c.started) {
        if (d < CAMP_TRIGGER && this.host.authority) this.raise(c);
        continue;
      }
      for (const id of [...c.ids]) if (!this.host.alive(id)) c.ids.delete(id);
      if (c.ids.size === 0) this.free(c);
      else if (d > CAMP_TRIGGER * 3) {
        // Walked away: the garrison stays out in the world; the camp re-arms next visit.
        c.started = false;
        c.ids.clear();
      }
    }
    for (const s of this.shrines) {
      if (s.got) continue;
      s.drop.position.y = 1.9 + Math.sin(this.time * 2 + s.x) * 0.18;
      s.drop.rotation.y += dt * 1.5;
      if (Math.hypot(p.x - s.x, p.z - s.z) < SHRINE_RADIUS && Math.abs(p.y - this.host.groundAt(s.x, s.z)) < 4) this.collect(s);
    }
  }

  private raise(c: Camp): void {
    c.started = true;
    const [grunts, throwers, brutes, masked] = c.def.garrison;
    const kinds: [EnemyKind, boolean][] = [];
    for (let i = 0; i < grunts; i++) kinds.push([EnemyKind.Grunt, false]);
    for (let i = 0; i < throwers; i++) kinds.push([EnemyKind.Thrower, false]);
    for (let i = 0; i < brutes; i++) kinds.push([EnemyKind.Brute, false]);
    for (let i = 0; i < masked; i++) kinds.push([EnemyKind.Grunt, true]);
    kinds.forEach(([k, m], i) => {
      const a = (i / kinds.length) * Math.PI * 2;
      const r = 5 + (i % 3) * 3;
      const id = this.host.spawn(k, c.def.x + Math.cos(a) * r, c.def.z + Math.sin(a) * r, m);
      if (id !== null) c.ids.add(id);
    });
    this.host.toast(`⛺ ${c.def.name}: the garrison is up!`);
  }

  private free(c: Camp): void {
    c.cleared = true;
    c.started = false;
    c.banner.setTeam('blue');
    const n = this.campCount;
    this.host.banner('CAMP FREED', `${c.def.name} · ${n.cleared}/${n.total} · now a fast-travel point`);
    this.host.reward(c.def.reward.shards, c.def.reward.item, 120);
    this.host.save();
  }

  private collect(s: Shrine): void {
    s.got = true;
    s.drop.visible = false;
    const n = this.shrineCount;
    this.host.pickup(new THREE.Vector3(s.x, this.host.groundAt(s.x, s.z) + 1.5, s.z));
    this.host.toast(`🜄 Ink shrine ${n.got}/${n.total}`);
    this.host.reward(40, undefined, 40);
    if (n.got === n.total) {
      this.host.banner('EVERY SHRINE FOUND', 'The zone’s old ink answers you');
      this.host.reward(SHRINE_SET_REWARD.shards, SHRINE_SET_REWARD.item, 300);
    }
    this.host.save();
  }

  markers(): MapMarker[] {
    const out: MapMarker[] = [];
    for (const c of this.camps) out.push({ kind: c.cleared ? 'camp-blue' : 'camp-red', x: c.def.x, z: c.def.z, label: c.def.name });
    for (const s of this.shrines) if (!s.got) out.push({ kind: 'shrine', x: s.x, z: s.z });
    return out;
  }

  /** Freed camp ids in this land. */
  clearedIds(): string[] {
    return this.camps.filter((c) => c.cleared).map((c) => c.def.id);
  }

  /** A freed camp falls back to the Yakshas (G14): red banner, fire relit, garrison back next visit. */
  lose(id: string): boolean {
    const c = this.camps.find((x) => x.def.id === id);
    if (!c || !c.cleared) return false;
    c.cleared = false;
    c.started = false;
    c.ids.clear();
    c.banner.setTeam('red');
    this.host.save();
    return true;
  }

  /** Fast-travel points unlocked by freed camps. */
  travelPoints(): { label: string; x: number; z: number }[] {
    return this.camps.filter((c) => c.cleared).map((c) => ({ label: `⛺ ${c.def.name}`, x: c.def.x + 6, z: c.def.z + 6 }));
  }

  /** Nearest unfreed camp (HUD hints). */
  nearestCamp(p: THREE.Vector3): CampDef | null {
    let best: CampDef | null = null, bd = Infinity;
    for (const c of this.camps) {
      if (c.cleared) continue;
      const d = Math.hypot(p.x - c.def.x, p.z - c.def.z);
      if (d < bd) { bd = d; best = c.def; }
    }
    return best;
  }

  // --- Visuals ----------------------------------------------------------------------------------
  private buildCamp(def: CampDef, cleared: boolean): Camp {
    const g = new THREE.Group();
    const y = this.host.groundAt(def.x, def.z);
    g.position.set(def.x, y, def.z);
    const stake = toon(0x3a2a1e), cloth = toon(0xb5121b), dark = toon(0x2a2420);
    const stakeGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.6, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      if (i % 9 === 4) continue; // two gaps for gates
      const sx = Math.cos(a) * 13, sz = Math.sin(a) * 13;
      const m = new THREE.Mesh(stakeGeo, stake);
      m.position.set(sx, this.host.groundAt(def.x + sx, def.z + sz) - y + 1.1, sz);
      m.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      m.castShadow = true;
      g.add(m);
    }
    const tentGeo = new THREE.ConeGeometry(2.6, 3.2, 4);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const tx = Math.cos(a) * 7, tz = Math.sin(a) * 7;
      const t = new THREE.Mesh(tentGeo, i === 1 ? dark : cloth);
      t.position.set(tx, this.host.groundAt(def.x + tx, def.z + tz) - y + 1.5, tz);
      t.rotation.y = a;
      t.castShadow = true;
      g.add(t);
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2, 7), new THREE.MeshBasicMaterial({ color: 0xf28a1e }));
    fire.position.y = 1;
    g.add(fire);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.25, 5, 10), toon(0x5a5a5a));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    g.add(ring);
    const banner = new Banner({ poleHeight: 7, width: 1.4, height: 2.4, team: cleared ? 'blue' : 'red' });
    banner.group.position.set(0, 0, -3);
    g.add(banner.group);
    this.group.add(g);
    return { def, cleared, ids: new Set(), started: false, group: g, banner, fire };
  }

  private buildShrine(def: ShrineDef, x: number, z: number, got: boolean): Shrine {
    const g = new THREE.Group();
    g.position.set(x, this.host.groundAt(x, z), z);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.1, 8), toon(0xd8d6d0));
    plinth.position.y = 0.5;
    plinth.castShadow = true;
    g.add(plinth);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.3, 10), toon(0x2a2a2a));
    bowl.position.y = 1.2;
    g.add(bowl);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0x5a3fd6 }));
    drop.scale.set(1, 1.35, 1);
    drop.position.y = 1.9;
    drop.visible = !got;
    g.add(drop);
    this.group.add(g);
    return { def, x, z, got, group: g, drop };
  }
}
