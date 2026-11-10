import * as THREE from 'three';
import { terrainHeight, PLAY_RADIUS, type ZoneId } from '../../shared/terrain';
import { isGearId, mountGallop, mountSpeed, mountStats, wildStats } from '../../shared/breeding';
import { HERDS, NEW_BUCK, TAME, buckStep, herdCoat, mountName, parseStable, tamedId, type Buck, type StableMount, type WildKind } from '../../shared/taming';
import { notices, windDir } from '../../shared/hunting';
import { HorseModel } from '../characters/HorseModel';
import { ElephantModel } from '../characters/ElephantModel';
import type { Vehicle } from '../vehicles/Vehicle';
import { TAU } from '../core/math';

const KEY = 'helarrow.stable.v1';

export interface TameHost {
  localId(): string;
  playerPos(): THREE.Vector3;
  /** On foot, not a crow, not swimming, not downed. */
  canAct(): boolean;
  crouched(): boolean;
  moving(): boolean;
  /** Left/right lean while riding a buck (-1..1). */
  lean(): number;
  blocked(x: number, z: number): boolean;
  clock(): number;
  wind(): { x: number; z: number };
  /** The vehicle the player is in, if any. */
  riding(): Vehicle | null;
  addMount(id: number, x: number, z: number, yaw: number): Vehicle | null;
  removeMount(id: number): void;
  ownMount(id: number, own: boolean): void;
  mount(v: Vehicle): void;
  dismount(): void;
  hurt(dmg: number, from: THREE.Vector3): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  xp(n: number): void;
  audio: { animal(kind: 'horse' | 'elephant'): void; thud(): void; chime(note: number): void };
  effects: { dust(p: THREE.Vector3, n: number, s: number): void; confettiBurst(p: THREE.Vector3, n: number, colors: number[]): void };
}

interface Wild {
  kind: WildKind;
  coat: { name: string; color: number };
  root: THREE.Group;
  model: HorseModel | ElephantModel;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  goal: THREE.Vector3;
  yaw: number;
  speed: number;
  /** 0..1 trust from soothing. */
  trust: number;
  /** Seconds left running off. */
  alarm: number;
  gone: boolean;
  seed: number;
}

/**
 * Taming mounts (G13). Wild horse herds graze the open lands and wild
 * elephants the southern jungles. Creep up crouched (they hear and scent
 * you like quarry), hold [interact] beside one to soothe it, then climb on
 * and lean against its bucking until it gives in. Tamed mounts are kept in
 * a stable of four, saved on this device; whistle and your mount comes to
 * you in any land. Herds are seeded by zone, so co-op players see the same
 * coats; a tamed mount's vehicle id carries its kind and coat, so others
 * see it ridden without any new message.
 */
export class Taming {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private wild: Wild[] = [];
  stable: StableMount[] = [];
  private breaking: { w: Wild; v: Vehicle; b: Buck } | null = null;
  /** The mount you last called or tamed, and its vehicle in this land. */
  private chosen = 0;
  private called: Vehicle | null = null;
  private soothing: Wild | null = null;

  constructor(private readonly host: TameHost) {
    try {
      this.stable = parseStable(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    } catch {
      this.stable = [];
    }
  }

  save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.stable)); } catch { /* private window */ }
  }

  load(zone: ZoneId): void {
    this.zone = zone;
    this.breaking = null;
    this.called = null;
    this.soothing = null;
    for (const w of this.wild) this.disposeWild(w);
    this.wild = [];
    (HERDS[zone] ?? []).forEach(([kind, hx, hz, count], herd) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + herd, d = 4 + (i % 3) * 5;
        const x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d;
        if (this.host.blocked(x, z)) continue;
        this.wild.push(this.makeWild(kind, herdCoat(kind, zone, herd, i), x, z, a + Math.PI / 2, herd * 100 + i));
      }
    });
  }

  get busy(): boolean {
    return this.breaking !== null;
  }

  /** The HUD line while breaking a mount in: a plain-text balance bar (thrown at either end). */
  objective(): string | null {
    const br = this.breaking;
    if (!br) return null;
    const cells = 15;
    const at = Math.round((br.b.balance + 1) / 2 * (cells - 1));
    const bar = Array.from({ length: cells }, (_, i) => (i === at ? '◆' : Math.abs(i - (cells - 1) / 2) < 3 ? '═' : '─')).join('');
    const left = Math.max(0, Math.ceil(TAME.ride[br.w.kind] - br.b.t));
    return `Hold on! ✕${bar}✕ lean against it · ${left}s`;
  }

  interact(held: boolean, pressed: boolean, key: string, dt: number): string | null {
    if (this.zone === null || this.breaking || !this.host.canAct()) {
      this.soothing = null;
      return null;
    }
    const p = this.host.playerPos();
    let near: Wild | null = null;
    let nd: number = TAME.reach;
    for (const w of this.wild) {
      if (w.gone || w.alarm > 0) continue;
      const d = Math.hypot(w.pos.x - p.x, w.pos.z - p.z);
      if (d < nd) {
        nd = d;
        near = w;
      }
    }
    if (!near) {
      this.soothing = null;
      return null;
    }
    const name = `wild ${near.kind === 'horse' ? `${near.coat.name} horse` : near.coat.name === 'white' ? 'white elephant' : 'elephant'}`;
    if (this.stable.length >= TAME.stable && near.trust < 1) return `A ${name} · your stable is full (${TAME.stable})`;
    if (near.trust >= 1) {
      if (pressed) {
        this.startBreaking(near);
        return null;
      }
      return `<b>[${key}]</b> Climb onto the ${name}`;
    }
    if (!this.host.crouched()) return `A ${name} · crouch to approach it`;
    if (held && !this.host.moving()) {
      this.soothing = near;
      near.trust = Math.min(1, near.trust + dt / TAME.soothe[near.kind]);
      near.speed = 0;
      // Turn to face you.
      near.yaw += Math.atan2(Math.sin(Math.atan2(p.x - near.pos.x, p.z - near.pos.z) - near.yaw), Math.cos(Math.atan2(p.x - near.pos.x, p.z - near.pos.z) - near.yaw)) * Math.min(1, dt * 2);
      if (near.trust >= 1) {
        this.host.audio.animal(near.kind);
        this.host.toast(`The ${name} lowers its head. It trusts you — for now.`);
      }
      return `Soothing the ${name}… ${Math.round(near.trust * 100)}%`;
    }
    this.soothing = null;
    return `<b>[hold ${key}]</b> Soothe the ${name}`;
  }

  private startBreaking(w: Wild): void {
    const id = tamedId(this.host.localId(), w.kind, w.coat.color);
    const v = this.host.addMount(id, w.pos.x, w.pos.z, w.yaw);
    if (!v) return;
    w.gone = true;
    w.root.visible = false;
    v.buck = [0, 0];
    this.host.mount(v);
    this.host.audio.animal(w.kind);
    this.breaking = { w, v, b: { ...NEW_BUCK } };
  }

  update(dt: number): void {
    if (this.zone === null) return;
    const br = this.breaking;
    if (br) this.updateBreaking(br, dt);
    const p = this.host.playerPos();
    const [wx, wz] = windDir(this.host.clock(), this.zone, this.host.wind());
    for (const w of this.wild) {
      if (w.gone) continue;
      const d = Math.hypot(w.pos.x - p.x, w.pos.z - p.z);
      w.root.visible = d < 220;
      if (!w.root.visible && w.alarm <= 0) continue;
      // Spook like quarry unless it already trusts you.
      if (this.soothing !== w && w.trust < 1 && w.alarm <= 0 && !this.host.riding()) {
        const tx = (w.pos.x - p.x) / Math.max(0.01, d), tz = (w.pos.z - p.z) / Math.max(0.01, d);
        if (notices(TAME, d, this.host.crouched(), wx * tx + wz * tz, this.host.moving())) {
          w.alarm = 4;
          w.trust = Math.max(0, w.trust - 0.5);
          const away = Math.atan2(w.pos.x - p.x, w.pos.z - p.z);
          w.goal.set(w.pos.x + Math.sin(away) * 30, 0, w.pos.z + Math.cos(away) * 30);
          if (d < 30) this.host.audio.animal(w.kind);
        }
      }
      if (w.alarm > 0) {
        w.alarm -= dt;
        w.speed = w.kind === 'horse' ? 9 : 4;
      } else if (this.soothing === w || w.trust >= 1) {
        w.speed = 0;
      } else {
        // Graze around home.
        if (Math.hypot(w.goal.x - w.pos.x, w.goal.z - w.pos.z) < 1.5 || Math.random() < dt * 0.04) {
          const a = Math.random() * TAU, r = Math.random() * 18;
          w.goal.set(w.home.x + Math.cos(a) * r, 0, w.home.z + Math.sin(a) * r);
        }
        w.speed = Math.sin(w.seed + this.host.clock() * 0.2) > 0.2 ? (w.kind === 'horse' ? 1.2 : 0.9) : 0;
      }
      if (w.speed > 0) {
        const want = Math.atan2(w.goal.x - w.pos.x, w.goal.z - w.pos.z);
        w.yaw += Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw)) * Math.min(1, dt * 3);
        const nx = w.pos.x + Math.sin(w.yaw) * w.speed * dt, nz = w.pos.z + Math.cos(w.yaw) * w.speed * dt;
        if (!this.host.blocked(nx, nz) && Math.hypot(nx, nz) < PLAY_RADIUS) {
          w.pos.x = nx;
          w.pos.z = nz;
        } else w.goal.copy(w.home);
      }
      w.pos.y = terrainHeight(w.pos.x, w.pos.z);
      w.root.position.copy(w.pos);
      w.root.rotation.y = w.yaw;
      w.model.update(dt, w.speed);
    }
  }

  private updateBreaking(br: { w: Wild; v: Vehicle; b: Buck }, dt: number): void {
    if (this.host.riding() !== br.v) {
      // Jumped off: it bolts.
      this.fail(br, false);
      return;
    }
    const step = buckStep(br.b, br.w.kind, this.host.lean(), dt, Math.random());
    br.b = step.b;
    const t = br.b.t;
    // Rear and kick: pitch rocks with the bursts, roll follows your balance.
    br.v.buck = [Math.sin(t * (br.w.kind === 'horse' ? 9 : 5)) * (br.w.kind === 'horse' ? 0.28 : 0.12) * (1 - t / TAME.ride[br.w.kind] * 0.5), br.b.balance * 0.35];
    if (Math.random() < dt * 3) this.host.effects.dust(br.v.pos.clone(), 4, 0.5);
    if (step.result === 'thrown') this.fail(br, true);
    else if (step.result === 'tamed') this.succeed(br);
  }

  private fail(br: { w: Wild; v: Vehicle; b: Buck }, thrown: boolean): void {
    this.breaking = null;
    const pos = br.v.pos.clone();
    if (this.host.riding() === br.v) this.host.dismount();
    this.host.removeMount(br.v.id);
    const w = br.w;
    w.gone = false;
    w.root.visible = true;
    w.pos.set(pos.x, terrainHeight(pos.x, pos.z), pos.z);
    w.trust = 0;
    w.alarm = 5;
    const p = this.host.playerPos();
    const away = Math.atan2(w.pos.x - p.x, w.pos.z - p.z);
    w.goal.set(w.pos.x + Math.sin(away) * 40, 0, w.pos.z + Math.cos(away) * 40);
    if (thrown) {
      this.host.hurt(12, pos);
      this.host.audio.thud();
      this.host.toast(`Thrown! The ${w.kind} gallops off. Soothe it again and lean the other way when it bucks.`);
    }
  }

  private succeed(br: { w: Wild; v: Vehicle; b: Buck }): void {
    this.breaking = null;
    br.v.buck = null;
    const w = br.w;
    const name = mountName(w.kind, w.seed + this.stable.length * 13 + Math.floor(this.host.clock()), this.stable.map((m) => m.name));
    this.stable.push({ kind: w.kind, color: w.coat.color, coat: w.coat.name, name, from: this.zone ?? 0, stats: wildStats(w.seed * 31 + (this.zone ?? 0)) });
    this.chosen = this.stable.length - 1;
    this.save();
    this.called = br.v;
    this.tune(br.v, this.stable[this.chosen]);
    this.host.ownMount(br.v.id, true);
    this.disposeWild(w);
    this.wild = this.wild.filter((x) => x !== w);
    this.host.audio.animal(w.kind);
    this.host.audio.chime(4);
    this.host.effects.confettiBurst(br.v.pos.clone().setY(br.v.pos.y + 2), 12, [0xe0102f, 0xf2c22e, 0x111111]);
    this.host.xp(w.kind === 'elephant' ? 150 : 100);
    this.host.banner('TAMED', `${name}, a ${w.coat.name} ${w.kind}, joins your stable · whistle to call`);
  }

  /** Whistle: call your mount (the last one tamed or called; whistling again with it beside you picks the next). Returns true if one came. */
  call(): boolean {
    if (this.zone === null || this.breaking || this.stable.length === 0) return false;
    const p = this.host.playerPos();
    const here = this.called;
    if (here && Math.hypot(here.pos.x - p.x, here.pos.z - p.z) < 10 && !here.driver) {
      if (this.stable.length < 2) return false;
      // Already beside you: swap to the next mount in the stable.
      this.chosen = (this.chosen + 1) % this.stable.length;
    }
    const m = this.stable[Math.min(this.chosen, this.stable.length - 1)];
    const id = tamedId(this.host.localId(), m.kind, m.color);
    if (here && here.id !== id) {
      this.host.removeMount(here.id);
      this.called = null;
    }
    // Arrive from behind you, on clear ground.
    let at: [number, number] | null = null;
    for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, -9], [-9, 0], [9, 0]]) {
      const x = p.x + dx, z = p.z + dz;
      if (!this.host.blocked(x, z)) {
        at = [x, z];
        break;
      }
    }
    if (!at) return false;
    let v = this.called && this.called.id === id ? this.called : null;
    if (v && !v.driver) {
      v.pos.set(at[0], terrainHeight(at[0], at[1]) + v.spec.rideHeight, at[1]);
      v.vel.set(0, 0, 0);
    } else if (!v) {
      v = this.host.addMount(id, at[0], at[1], Math.atan2(p.x - at[0], p.z - at[1]));
      if (!v) return false;
      this.host.ownMount(id, true);
      this.called = v;
    }
    this.tune(v, m);
    this.host.audio.animal(m.kind);
    this.host.toast(`${m.name} comes at your whistle`);
    return true;
  }

  /** A mount's traits and gear set its pace (X10). */
  tune(v: Vehicle, m: StableMount): void {
    const st = mountStats(m);
    const gear = isGearId(m.gear) ? m.gear : null;
    v.speedMul = mountSpeed(st, gear);
    v.gallopMul = mountGallop(st);
  }

  /** The stable mount you are riding, if `v` is the one you whistled (X10). */
  riding(v: Vehicle | null | undefined): StableMount | null {
    return v && this.called === v && this.stable.length ? this.stable[Math.min(this.chosen, this.stable.length - 1)] : null;
  }

  /** The mount you last whistled or tamed: the one the stables work with (X10). */
  get current(): StableMount | null {
    return this.stable.length ? this.stable[Math.min(this.chosen, this.stable.length - 1)] : null;
  }

  /** Your whistled mount, if it is out (X10: retuned after training or new gear). */
  get out(): Vehicle | null {
    return this.called;
  }

  /** The stable, for the journal/home: name, coat, kind. */
  list(): StableMount[] {
    return this.stable.slice();
  }

  private makeWild(kind: WildKind, coat: { name: string; color: number }, x: number, z: number, yaw: number, seed: number): Wild {
    const root = new THREE.Group();
    const model = kind === 'horse'
      ? new HorseModel({ coat: coat.color, mane: coat.name === 'palomino' || coat.name === 'white' ? 0xf0e8d8 : 0x1a1210, tack: 'none', tackColor: 0 })
      : new ElephantModel({ size: 2.6, skin: coat.color, tusks: seed % 2 === 0, caparison: null });
    root.add(model.root);
    const pos = new THREE.Vector3(x, terrainHeight(x, z), z);
    root.position.copy(pos);
    root.rotation.y = yaw;
    this.group.add(root);
    return { kind, coat, root, model, home: pos.clone(), pos, goal: pos.clone(), yaw, speed: 0, trust: 0, alarm: 0, gone: false, seed };
  }

  private disposeWild(w: Wild): void {
    this.group.remove(w.root);
    w.model.dispose();
  }

  dispose(): void {
    for (const w of this.wild) this.disposeWild(w);
    this.wild = [];
  }
}
