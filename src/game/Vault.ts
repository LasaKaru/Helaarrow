import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import { toon } from '../render/Materials';
import { EnemyKind } from '../../shared/rules';
import { CURSES } from '../../shared/modifiers';
import { ITEMS } from '../../shared/items';
import { VAULT, cursedWave, parseVaultSave, vaultFor, vaultReward, type VaultDay, type VaultSave } from '../../shared/vault';
import type { ZoneId } from '../../shared/terrain';
import type { Collider } from '../world/Colliders';

const KEY = 'helarrow.vault.v1';

export interface VaultHost {
  /** Solo campaign only: the vault is a sealed room for one. */
  allowed(): boolean;
  today(): number;
  playerPos(): THREE.Vector3;
  canAct(): boolean;
  groundAt(x: number, z: number): number;
  /** Walls and water: where the portal cannot stand. */
  blocked(x: number, z: number): boolean;
  /** Put the player somewhere (standing, still). */
  teleport(x: number, y: number, z: number): void;
  spawn(kind: EnemyKind, x: number, y: number, z: number, masked: boolean, hpMul: number): number | null;
  alive(id: number): boolean;
  despawn(id: number): void;
  addCollider(c: Collider): void;
  removeCollider(c: Collider): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  reward(shards: number, items: [string, number][], xp: number): void;
}

type Phase = 'enter' | 'wave' | 'rest' | 'champion' | 'chest' | 'done';

/**
 * Daily Ink Vaults (G17). A swirling portal beside one landmark in each
 * land (moved every day) lifts you into a sealed chamber in the sky: three
 * waves and a masked champion under the day's curse, then a reliquary chest
 * (a relic, an ember and masks on the first clear of the day). Fall off or
 * fall in battle and the vault casts you out.
 */
export class Vault {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private today: VaultDay | null = null;
  private portal: THREE.Group | null = null;
  private arena: THREE.Group | null = null;
  private colliders: Collider[] = [];
  private save: VaultSave = { day: -1, cleared: [] };
  private run: { phase: Phase; wave: number; t: number; foes: Set<number> } | null = null;
  private time = 0;

  constructor(private readonly host: VaultHost) {}

  /** The curse in force inside a vault run. */
  get curses(): string[] {
    return this.run && this.today ? [this.today.curse] : [];
  }

  get active(): boolean {
    return this.run !== null;
  }

  private loadSave(): void {
    try {
      this.save = parseVaultSave(JSON.parse(localStorage.getItem(KEY) ?? 'null'), this.host.today());
    } catch {
      this.save = { day: this.host.today(), cleared: [] };
    }
  }

  private store(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* private window */ }
  }

  load(zone: ZoneId): void {
    this.leave(false);
    this.zone = zone;
    this.loadSave();
    if (this.portal) {
      this.group.remove(this.portal);
      disposeTree(this.portal);
    }
    this.portal = null;
    const day = vaultFor(zone, this.host.today());
    // Step out from the landmark until the portal has clear ground around it.
    const [lx, lz] = [day.x, day.z];
    search: for (const r of [0, 6, 12, 18, 26, 34]) {
      for (let k = 0; k < (r ? 12 : 1); k++) {
        const a = (k / 12) * Math.PI * 2;
        const x = lx + Math.sin(a) * r, z = lz + Math.cos(a) * r;
        if ([[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([ox, oz]) => !this.host.blocked(x + ox, z + oz))) {
          day.x = x;
          day.z = z;
          break search;
        }
      }
    }
    this.today = day;
    const v = this.today;
    // The portal: a standing ring of stone around a turning disc of ink.
    const g = new THREE.Group();
    const stone = toon(0x2a2630), gold = toon(0xc8a040);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.28, 8, 24), stone);
    ring.position.y = 2.1;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0x3a1a6a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    disc.position.y = 2.1;
    disc.name = 'disc';
    const swirl = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.3, 24, 1, 0, Math.PI * 1.4), new THREE.MeshBasicMaterial({ color: 0xe0102f, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
    swirl.position.set(0, 2.1, 0.02);
    swirl.name = 'swirl';
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 1.2), stone);
    base.position.y = 0.15;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.6), stone);
      post.position.set(s * 1.75, 1.1, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), gold);
      knob.position.set(s * 1.75, 2.35, 0);
      g.add(post, knob);
    }
    g.add(ring, disc, swirl, base);
    g.position.set(v.x, this.host.groundAt(v.x, v.z), v.z);
    g.rotation.y = Math.atan2(-v.x, -v.z);
    this.group.add(g);
    this.portal = g;
  }

  private get clearedToday(): boolean {
    return this.zone !== null && this.save.day === this.host.today() && this.save.cleared.includes(this.zone);
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    const curse = CURSES.find((c) => c.id === this.today?.curse);
    const tag = curse ? ` · ${curse.icon} ${curse.name}` : '';
    if (r.phase === 'enter' || r.phase === 'rest') return `Ink Vault · wave ${r.wave + 1} of 3 in ${Math.ceil(r.t)}s${tag}`;
    if (r.phase === 'wave') return `Ink Vault · wave ${r.wave + 1} of 3 · ${r.foes.size} Yakshas left${tag}`;
    if (r.phase === 'champion') return `Ink Vault · the champion${tag}`;
    if (r.phase === 'chest') return 'Ink Vault · open the reliquary';
    return 'Ink Vault · step into the portal to return';
  }

  interact(pressed: boolean, key: string): string | null {
    if (!this.today || !this.host.canAct()) return null;
    const p = this.host.playerPos();
    if (this.run) {
      const c = this.centre();
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (this.run.phase === 'chest' && d < 3) {
        if (pressed) this.openChest();
        return pressed ? null : `<b>[${key}]</b> Open the reliquary`;
      }
      if (this.run.phase === 'done' && d < 3) {
        if (pressed) this.leave(true);
        return pressed ? null : `<b>[${key}]</b> Return to ${this.today.landmark}`;
      }
      return null;
    }
    const v = this.today;
    if (Math.hypot(p.x - v.x, p.z - v.z) > 3.2) return null;
    if (!this.host.allowed()) return 'Ink Vault · a sealed room for one — open it in a solo campaign';
    const curse = CURSES.find((c) => c.id === v.curse);
    if (pressed) {
      this.enter();
      return null;
    }
    const prize = this.clearedToday ? 'cleared today' : `today’s relic: ${ITEMS[v.relic]?.name ?? v.relic}`;
    return `<b>[${key}]</b> Enter today’s Ink Vault · ${curse ? `${curse.icon} ${curse.name}` : ''} · ${prize}`;
  }

  private centre(): THREE.Vector3 {
    return new THREE.Vector3(0, VAULT.floorY, 0);
  }

  private enter(): void {
    this.buildArena();
    const c = this.centre();
    for (const col of this.colliders) this.host.addCollider(col);
    this.arena!.visible = true;
    this.host.teleport(c.x, c.y + 0.05, c.z + VAULT.radius - 4);
    this.run = { phase: 'enter', wave: 0, t: 3, foes: new Set() };
    const curse = CURSES.find((x) => x.id === this.today!.curse);
    this.host.banner('THE INK VAULT', `${this.today!.landmark} · ${curse ? `${curse.icon} ${curse.name}: ${curse.text}` : ''}`);
  }

  /** Leave the vault: back beside the portal, or (failed) wherever the respawn put you. */
  private leave(home: boolean): void {
    const r = this.run;
    if (!r) return;
    for (const id of r.foes) this.host.despawn(id);
    this.run = null;
    for (const col of this.colliders) this.host.removeCollider(col);
    if (this.arena) this.arena.visible = false;
    if (home && this.today) {
      const v = this.today;
      this.host.teleport(v.x + 2.5, this.host.groundAt(v.x + 2.5, v.z + 2.5), v.z + 2.5);
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.portal) {
      const disc = this.portal.getObjectByName('swirl');
      if (disc) disc.rotation.z -= dt * 1.6;
    }
    const r = this.run;
    if (!r) return;
    const p = this.host.playerPos();
    const c = this.centre();
    // Fell off, or fell in battle and woke up somewhere below.
    if (p.y < c.y - VAULT.fallOut || Math.hypot(p.x - c.x, p.z - c.z) > VAULT.radius + 30) {
      const fell = p.y > -1e5 && Math.hypot(p.x - c.x, p.z - c.z) <= VAULT.radius + 30;
      this.leave(fell);
      this.host.toast('The vault casts you out. Try again — it stays open all day.');
      return;
    }
    for (const id of [...r.foes]) if (!this.host.alive(id)) r.foes.delete(id);
    const v = this.today!;
    switch (r.phase) {
      case 'enter':
      case 'rest':
        r.t -= dt;
        if (r.t <= 0) this.spawnWave(cursedWave(v.waves[r.wave], v.curse));
        break;
      case 'wave':
        if (r.foes.size === 0) {
          r.wave++;
          if (r.wave < v.waves.length) {
            r.phase = 'rest';
            r.t = VAULT.rest;
            this.host.toast(`Wave ${r.wave} of ${v.waves.length} cleared`);
          } else {
            r.phase = 'champion';
            const a = Math.random() * Math.PI * 2;
            const id = this.host.spawn(EnemyKind.Brute, c.x + Math.sin(a) * 10, c.y, c.z + Math.cos(a) * 10, true, 3);
            if (id !== null) r.foes.add(id);
            this.host.banner('THE CHAMPION', 'A masked brute guards the reliquary');
          }
        }
        break;
      case 'champion':
        if (r.foes.size === 0) {
          r.phase = 'chest';
          this.showChest(true);
          this.host.toast('The reliquary opens in the middle of the floor');
        }
        break;
    }
  }

  private spawnWave([g, t, b]: [number, number, number]): void {
    const r = this.run!;
    const c = this.centre();
    const kinds: EnemyKind[] = [...Array(g).fill(EnemyKind.Grunt), ...Array(t).fill(EnemyKind.Thrower), ...Array(b).fill(EnemyKind.Brute)];
    kinds.forEach((k, i) => {
      // From the far side of the chamber, fanned out.
      const a = Math.PI + (i / kinds.length - 0.5) * 2.2;
      const id = this.host.spawn(k, c.x + Math.sin(a) * (VAULT.radius - 3), c.y, c.z + Math.cos(a) * (VAULT.radius - 3), false, 1);
      if (id !== null) r.foes.add(id);
    });
    r.phase = 'wave';
  }

  private openChest(): void {
    const r = this.run!;
    const first = !this.clearedToday;
    const rw = vaultReward(first, this.today!.relic);
    this.host.reward(rw.shards, rw.items, first ? 300 : 80);
    if (first && this.zone !== null) {
      this.save = { day: this.host.today(), cleared: [...this.save.cleared, this.zone] };
      this.store();
    }
    const list = rw.items.map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`).join(' · ');
    this.host.banner(first ? 'VAULT CLEARED' : 'VAULT CLEARED AGAIN', `${rw.shards} ◆ · ${list}`);
    this.showChest(false);
    r.phase = 'done';
  }

  private showChest(on: boolean): void {
    const chest = this.arena?.getObjectByName('chest');
    if (chest) chest.visible = on;
    const exit = this.arena?.getObjectByName('exit');
    if (exit) exit.visible = !on && this.run?.phase !== 'wave';
  }

  /** The chamber: a round paper floor ringed by a low wall and lantern pillars, built once and kept hidden until used. */
  private buildArena(): void {
    if (this.arena) return;
    const g = new THREE.Group();
    const c = this.centre();
    const R = VAULT.radius;
    const paper = toon(0xe8e0cc), ink = toon(0x1a1820), red = toon(0xb5121b), gold = toon(0xc8a040);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.5, R + 0.5, 1.2, 48), paper);
    floor.position.set(c.x, c.y - 0.6, c.z);
    floor.receiveShadow = true;
    const circle = new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R * 0.6, 48), new THREE.MeshBasicMaterial({ color: 0xb5121b, side: THREE.DoubleSide }));
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(c.x, c.y + 0.02, c.z);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.6, R + 1.6, 2.4, 48, 1, true), toon(0x2a2630, { side: THREE.DoubleSide }));
    wall.position.set(c.x, c.y + 1.2, c.z);
    g.add(floor, circle, wall);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 6, 8), ink);
      pillar.position.set(c.x + Math.sin(a) * (R + 1.2), c.y + 3, c.z + Math.cos(a) * (R + 1.2));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf2a22e }));
      lamp.position.set(pillar.position.x, c.y + 6.4, pillar.position.z);
      g.add(pillar, lamp);
    }
    // The reliquary chest, and the way home.
    const chest = new THREE.Group();
    chest.name = 'chest';
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), red);
    box.position.y = 0.4;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 12, 1, false, 0, Math.PI), red);
    lid.rotation.z = Math.PI / 2;
    lid.position.y = 0.8;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 0.95), gold);
    band.position.y = 0.62;
    chest.add(box, lid, band);
    chest.position.copy(c);
    chest.visible = false;
    const exit = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.2, 8, 24), new THREE.MeshBasicMaterial({ color: 0x8f6bff }));
    exit.name = 'exit';
    exit.position.set(c.x, c.y + 1.8, c.z);
    exit.visible = false;
    g.add(chest, exit);
    g.visible = false;
    this.group.add(g);
    this.arena = g;
    // Colliders: the floor to stand on and a ring of posts you cannot slip between.
    this.colliders = [{ kind: 'cyl', x: c.x, z: c.z, r: R + 1, y0: c.y - 1.2, y1: c.y }];
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      this.colliders.push({ kind: 'cyl', x: c.x + Math.sin(a) * (R + 2.2), z: c.z + Math.cos(a) * (R + 2.2), r: 1.8, y0: c.y - 1, y1: c.y + 5 });
    }
  }
}
