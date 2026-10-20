import * as THREE from 'three';
import { EVENT_TIMING, WORLD_EVENTS, nextEventKind, type WorldEventKind } from '../../shared/worldevents';
import { EnemyKind } from '../../shared/rules';
import type { Yaksha } from '../ai/Yaksha';

export interface WorldEventHost {
  /** Solo campaign play in the open. */
  active(): boolean;
  /** Something else is going on (missions, contests, cities, the rival). */
  busy(): boolean;
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  freeSpot(x: number, z: number): [number, number];
  spawn(kind: EnemyKind, x: number, z: number, mask?: boolean): Yaksha;
  despawn(e: Yaksha): void;
  reward(shards: number, item?: string): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  fx(at: THREE.Vector3): void;
  /** Assist (F49): events last this many times longer (not the merchant, where you hold out). */
  timerScale?(): number;
}

interface Running {
  kind: WorldEventKind;
  at: THREE.Vector3;
  t: number;
  foes: Yaksha[];
  /** The one that matters (the chieftain), if any. */
  leader: Yaksha | null;
  /** Merchant waves sent so far. */
  waves: number;
  group: THREE.Group;
}

/**
 * Dynamic world events (F38): every few minutes of open play, one event
 * begins 45–70 m away with a beam of light: a falling star to reach, a
 * hunting party's chieftain to banish, a merchant's cart to guard, or a
 * masked procession to break up before it passes.
 */
export class WorldEvents {
  readonly group = new THREE.Group();
  private timer = EVENT_TIMING.first * 60;
  private run: Running | null = null;
  private last: WorldEventKind | null = null;
  private readonly beamMat = new THREE.MeshBasicMaterial({ color: 0xf2c22e, transparent: true, opacity: 0.35, depthWrite: false });

  constructor(private readonly host: WorldEventHost) {}

  get active(): boolean {
    return this.run !== null;
  }

  update(dt: number): void {
    const r = this.run;
    if (!this.host.active()) {
      if (r) this.end(false, null);
      return;
    }
    if (!r) {
      if (this.host.busy()) return;
      this.timer -= dt;
      if (this.timer <= 0) this.begin(nextEventKind(this.last, Math.random()));
      return;
    }
    r.t -= dt;
    const p = this.host.playerPos();
    const d = Math.hypot(p.x - r.at.x, p.z - r.at.z);
    const def = WORLD_EVENTS[r.kind];
    if (d > EVENT_TIMING.leash) return this.end(false, 'You left it behind — the moment passed');
    switch (r.kind) {
      case 'star':
        if (d < 3) return this.end(true, null);
        break;
      case 'party':
        if (r.leader && !r.leader.alive) return this.end(true, null);
        break;
      case 'procession':
        if (r.foes.every((e) => !e.alive)) return this.end(true, null);
        break;
      case 'merchant': {
        // Waves at the start and halfway; you must stay by the cart.
        const elapsed = def.time - r.t;
        if (r.waves === 0 && elapsed > 3) this.wave(r);
        if (r.waves === 1 && elapsed > def.time / 2) this.wave(r);
        if (d > EVENT_TIMING.guard && elapsed > 3) return this.end(false, 'You left the cart — the merchant fled');
        if (r.t <= 0) return this.end(true, null);
        break;
      }
    }
    if (r.t <= 0) this.end(false, r.kind === 'star' ? 'The star cooled to an ordinary stone' : 'Too late — the moment passed');
  }

  /** Start an event now (also used by tests). */
  begin(kind: WorldEventKind): void {
    if (this.run) return;
    const p = this.host.playerPos();
    const a = Math.random() * Math.PI * 2;
    const dist = EVENT_TIMING.near[0] + Math.random() * (EVENT_TIMING.near[1] - EVENT_TIMING.near[0]);
    const [x, z] = this.host.freeSpot(p.x + Math.cos(a) * dist, p.z + Math.sin(a) * dist);
    const at = new THREE.Vector3(x, this.host.groundAt(x, z), z);
    const def = WORLD_EVENTS[kind];
    const group = new THREE.Group();
    group.position.copy(at);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 10, 1, true), this.beamMat);
    beam.position.y = 30;
    group.add(beam);
    const r: Running = { kind, at, t: def.time * (kind === 'merchant' ? 1 : this.host.timerScale?.() ?? 1), foes: [], leader: null, waves: 0, group };
    const ring = (n: number, rad: number, k: EnemyKind, mask = false): Yaksha[] => {
      const out: Yaksha[] = [];
      for (let i = 0; i < n; i++) {
        const b = (i / n) * Math.PI * 2;
        const [sx, sz] = this.host.freeSpot(x + Math.cos(b) * rad, z + Math.sin(b) * rad);
        out.push(this.host.spawn(k, sx, sz, mask));
      }
      return out;
    };
    switch (kind) {
      case 'star': {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), new THREE.MeshBasicMaterial({ color: 0xffd86a }));
        rock.position.y = 0.5;
        group.add(rock);
        this.host.fx(at);
        r.foes = ring(2, 6, EnemyKind.Grunt);
        break;
      }
      case 'party':
        r.foes = ring(4, 5, EnemyKind.Grunt);
        r.leader = this.host.spawn(EnemyKind.Brute, x, z, true);
        r.foes.push(r.leader);
        break;
      case 'procession':
        // In a line, as if marching.
        for (let i = 0; i < 4; i++) {
          const [sx, sz] = this.host.freeSpot(x + Math.cos(a + Math.PI / 2) * (i - 1.5) * 3, z + Math.sin(a + Math.PI / 2) * (i - 1.5) * 3);
          r.foes.push(this.host.spawn(EnemyKind.Grunt, sx, sz, true));
        }
        break;
      case 'merchant': {
        // An overturned cart: bed, one wheel off, a crate spilled.
        const wood = new THREE.MeshToonMaterial({ color: 0x7a5236 });
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 1.4), wood);
        bed.position.set(0, 0.6, 0);
        bed.rotation.z = 0.25;
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 14), wood);
        wheel.position.set(1.8, 0.1, 0.9);
        wheel.rotation.x = Math.PI / 2;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshToonMaterial({ color: 0xc8a040 }));
        crate.position.set(-1.6, 0.3, -0.6);
        group.add(bed, wheel, crate);
        break;
      }
    }
    this.group.add(group);
    this.run = r;
    this.last = kind;
    this.host.banner(def.title.toUpperCase(), def.hook);
  }

  private wave(r: Running): void {
    r.waves++;
    const [x, z] = [r.at.x, r.at.z];
    for (let i = 0; i < 3 + r.waves; i++) {
      const b = Math.random() * Math.PI * 2;
      const [sx, sz] = this.host.freeSpot(x + Math.cos(b) * 18, z + Math.sin(b) * 18);
      r.foes.push(this.host.spawn(i === 0 && r.waves === 2 ? EnemyKind.Brute : EnemyKind.Grunt, sx, sz));
    }
    this.host.toast(r.waves === 1 ? 'Yakshas close in on the cart!' : 'More of them — hold on, the wheel is nearly fixed');
  }

  private end(success: boolean, why: string | null): void {
    const r = this.run!;
    this.run = null;
    this.timer = (EVENT_TIMING.every[0] + Math.random() * (EVENT_TIMING.every[1] - EVENT_TIMING.every[0])) * 60;
    this.group.remove(r.group);
    // Stragglers wander off once it is over (the chieftain's band stays to fight if still alive).
    if (!success) for (const e of r.foes) if (e.alive) this.host.despawn(e);
    const def = WORLD_EVENTS[r.kind];
    if (success) {
      this.host.reward(def.reward.shards, def.reward.item);
      this.host.banner(`${def.title.toUpperCase()} · DONE`, `+${def.reward.shards} ◆${def.reward.item ? ' and a reward' : ''}`);
    } else if (why) this.host.toast(why);
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    const p = this.host.playerPos();
    const d = Math.round(Math.hypot(p.x - r.at.x, p.z - r.at.z));
    const def = WORLD_EVENTS[r.kind];
    const left = Math.ceil(Math.max(0, r.t));
    if (r.kind === 'procession') return `${def.objective} · ${r.foes.filter((e) => e.alive).length} left · ${left}s`;
    return `${def.objective} · ${d} m · ${left}s`;
  }

  /** Where the event is (for the map). */
  target(): [number, number] | null {
    return this.run ? [this.run.at.x, this.run.at.z] : null;
  }
}
