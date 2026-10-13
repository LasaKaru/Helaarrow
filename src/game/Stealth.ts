import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { AIR_ASSASSIN, SYNC_REACH, canAirAssassinate, canTakedown, hayLanding, inHay } from '../../shared/stealth';
import type { Yaksha } from '../ai/Yaksha';
import type { CityInfo } from '../world/City';
import type { MapMarker } from '../ui/MapView';
import type { Player } from '../player/Player';

const SYNC_KEY = 'helarrow.sync.v1';
const SYNC_TIME = 3.4;

export interface StealthHost {
  readonly player: Player;
  readonly localId: string;
  readonly time: number;
  enemies(): Iterable<Yaksha>;
  city(): CityInfo;
  cityFound(): boolean;
  /** Townsfolk around a point (crowd blending). */
  crowd(x: number, z: number, r: number): number;
  kill(e: Yaksha, dir: THREE.Vector3): void;
  reward(xp: number, shards: number): void;
  stat(key: 'assassinate' | 'sync' | 'leap', n?: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  fx(kind: 'takedown' | 'hay' | 'sync', pos: THREE.Vector3): void;
  sound(kind: 'takedown' | 'hay' | 'eagle' | 'spotted'): void;
  /** A respawn checkpoint near this point. */
  checkpoint(x: number, z: number, label: string): void;
  /** Spin the camera around the player (viewpoint sync). */
  spin(dt: number, t: number): void;
}

/**
 * Stealth and free-running feats (README §8.6): hiding in hay carts and
 * crowds, silent and air takedowns, synchronising viewpoints, and leaps of
 * faith from viewpoint summits into the hay below.
 */
export class Stealth {
  /** 0 hidden … 1 plain sight (sent to the AI through targets()). */
  vis = 1;
  /** Shown above the vitals. */
  tag: string | null = null;
  private synced = new Set<string>();
  private syncT = 0;
  /** Recently on a summit: a jump from here is a leap of faith. */
  private leapFrom: { pos: THREE.Vector3; hay: THREE.Vector3 } | null = null;
  private leapArm = 0;
  private leaping: THREE.Vector3 | null = null;
  /** Landing grace after an air assassination; hidden time after landing in hay. */
  private softT = 0;
  private hideT = 0;
  private spottedSeen = new Set<number>();
  private takedownTarget: { e: Yaksha; air: boolean } | null = null;

  constructor(private readonly host: StealthHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(SYNC_KEY) ?? '[]') as unknown;
      if (Array.isArray(raw)) for (const s of raw) if (typeof s === 'string') this.synced.add(s);
    } catch {
      /* private mode: start empty */
    }
  }

  get syncing(): boolean {
    return this.syncT > 0;
  }

  get syncedCount(): number {
    return this.synced.size;
  }

  /** A viewpoint of this zone's city has been synchronised (reveals shrines on the map). */
  get syncedHere(): boolean {
    return this.host.city().viewpoints.some((v) => this.synced.has(v.name));
  }

  isSynced(name: string): boolean {
    return this.synced.has(name);
  }

  private save(): void {
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify([...this.synced]));
    } catch {
      /* ignore */
    }
  }

  update(dt: number): void {
    const p = this.host.player;
    const city = this.host.city();
    this.softT = Math.max(0, this.softT - dt);
    this.hideT = Math.max(0, this.hideT - dt);
    if (this.syncT > 0) {
      this.syncT -= dt;
      this.host.spin(dt, 1 - this.syncT / SYNC_TIME);
    }
    // Hiding: buried in hay (crouched, or just after a leap), or walking with a crowd.
    const hay = inHay(p.pos.x, p.pos.y, p.pos.z, city.hay);
    if (hay && (p.isCrouching || this.hideT > 0) && !p.aiming) {
      this.vis = 0;
      this.tag = 'HIDDEN';
      p.model.root.position.y -= 0.85;
    } else if (p.grounded && !p.isSprinting && !p.aiming && p.speed < 3.6 && this.host.crowd(p.pos.x, p.pos.z, 3) >= 2) {
      this.vis = 0.1;
      this.tag = 'BLENDING IN';
    } else {
      this.vis = 1;
      this.tag = p.isCrouching ? 'SNEAKING' : null;
    }
    if (!hay && this.hideT > 0 && p.speed > 0.5) this.hideT = 0;
    // Leap of faith: from a summit, steer the dive into the hay cart below.
    let onSummit: { pos: THREE.Vector3; hay: THREE.Vector3 } | null = null;
    for (const v of city.viewpoints) {
      if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) < 5 && p.pos.y > v.pos.y - 1.2) onSummit = v;
    }
    if (onSummit) {
      this.leapFrom = onSummit;
      this.leapArm = 1.2;
    } else this.leapArm = Math.max(0, this.leapArm - dt);
    if (!this.leaping && this.leapFrom && this.leapArm > 0 && !p.grounded && p.vel.y < 0 && p.pos.y < this.leapFrom.pos.y - 0.6 && !p.isCrow) {
      this.leaping = this.leapFrom.hay;
    }
    p.dive = this.leaping && p.pos.y - this.leaping.y > 3.5 ? 1 : 0;
    if (this.leaping) {
      if (p.grounded || p.isCrow || p.climbing) this.leaping = null;
      else {
        const h = this.leaping;
        const drop = Math.max(0.1, p.pos.y - (h.y - 0.7));
        const vy = Math.max(0, -p.vel.y);
        const t = Math.max(dt, (-vy + Math.sqrt(vy * vy + 2 * 19 * drop)) / 19);
        const k = Math.min(1, dt / t);
        p.pos.x += (h.x - p.pos.x) * k;
        p.pos.z += (h.z - p.pos.z) * k;
        p.vel.x *= 0.5;
        p.vel.z *= 0.5;
      }
    }
    // Spotted sting the moment a sentry locks on.
    for (const e of this.host.enemies()) {
      if (!e.alive || !e.sentry) continue;
      const fresh = e.aware && this.host.time - e.spottedAt < 0.5;
      if (fresh && !this.spottedSeen.has(e.id) && e.pos.distanceTo(p.pos) < 50) {
        this.spottedSeen.add(e.id);
        this.host.sound('spotted');
      } else if (!e.aware) this.spottedSeen.delete(e.id);
    }
  }

  /** Awareness icons for the HUD. */
  alerts(): { id: number; pos: THREE.Vector3; level: number; spotted: boolean }[] {
    const p = this.host.player.pos;
    const out: { id: number; pos: THREE.Vector3; level: number; spotted: boolean }[] = [];
    for (const e of this.host.enemies()) {
      if (!e.alive || !e.sentry || e.pos.distanceToSquared(p) > 50 * 50) continue;
      const spotted = e.aware && this.host.time - e.spottedAt < 2.2;
      if (!spotted && (e.aware || e.alert < 0.03)) continue;
      out.push({ id: e.id, pos: e.pos.clone().setY(e.pos.y + 2.75 * e.def.scale), level: spotted ? 1 : e.alert, spotted });
    }
    return out;
  }

  /** Big landings: hay carts and air assassinations break the fall. */
  landing(impact: number, pos: THREE.Vector3): boolean {
    if (this.softT > 0) return true;
    if (!hayLanding(pos.x, pos.y, pos.z, this.host.city().hay)) return false;
    this.leaping = null;
    this.hideT = 3;
    this.host.fx('hay', pos.clone());
    this.host.sound('hay');
    if (impact > 17) {
      this.host.stat('leap');
      this.host.toast('Leap of faith!');
      this.host.reward(40, 0);
    }
    return true;
  }

  /**
   * Interaction prompts: silent takedowns, air assassinations and
   * viewpoints. `melee` / `interact` are this frame's presses.
   */
  interact(melee: boolean, interact: boolean, keys: { melee: string; interact: string }): string | null {
    const p = this.host.player;
    if (p.isCrow || p.downed || p.vehicle || this.syncT > 0) return null;
    // Viewpoint summit.
    for (const v of this.host.city().viewpoints) {
      if (Math.hypot(p.pos.x - v.pos.x, p.pos.z - v.pos.z) > SYNC_REACH.xz || Math.abs(p.pos.y - v.pos.y) > SYNC_REACH.y) continue;
      if (!this.synced.has(v.name)) {
        if (interact) {
          this.sync(v);
          return null;
        }
        return `<b>[${keys.interact}]</b> Synchronise — ${v.name}`;
      }
      return 'Leap of faith — jump towards the hay cart below';
    }
    // Takedowns.
    this.takedownTarget = this.findTakedown();
    const t = this.takedownTarget;
    if (!t) return null;
    if (melee) {
      this.takedown(t.e, t.air);
      return null;
    }
    return `<b>[${keys.melee}]</b> ${t.air ? 'Air assassination' : 'Silent takedown'}`;
  }

  private findTakedown(): { e: Yaksha; air: boolean } | null {
    const p = this.host.player;
    let best: { e: Yaksha; air: boolean } | null = null;
    let bd = Infinity;
    for (const e of this.host.enemies()) {
      if (!e.alive || e.removed) continue;
      const boss = e.kind === EnemyKind.Warden || e.noTakedown;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > Math.max(AIR_ASSASSIN.reach, 2.6)) continue;
      if (!p.grounded) {
        const above = p.pos.y - (e.pos.y + 2.1 * e.def.scale);
        if (canAirAssassinate(dx, dz, above, -p.vel.y, boss) && d < bd) {
          bd = d;
          best = { e, air: true };
        }
        continue;
      }
      if (Math.abs(p.pos.y - e.pos.y) > 1.6) continue;
      const aware = e.aware && e.targetId === this.host.localId;
      if (canTakedown(e.yaw, e.pos.x, e.pos.z, p.pos.x, p.pos.z, aware, boss) && d < bd) {
        bd = d;
        best = { e, air: false };
      }
    }
    return best;
  }

  private takedown(e: Yaksha, air: boolean): void {
    const p = this.host.player;
    const dir = new THREE.Vector3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z).normalize();
    p.yaw = Math.atan2(dir.x, dir.z);
    if (air) {
      // Drop onto the Yaksha.
      p.pos.x = e.pos.x - dir.x * 0.7;
      p.pos.z = e.pos.z - dir.z * 0.7;
      p.vel.set(0, Math.min(p.vel.y, -6), 0);
      this.softT = 1.2;
    }
    this.host.kill(e, dir);
    this.host.fx('takedown', e.pos.clone().setY(e.pos.y + 1.3 * e.def.scale));
    this.host.sound('takedown');
    this.host.stat('assassinate');
    this.host.reward(air ? 60 : 40, 0);
  }

  private sync(v: { name: string; pos: THREE.Vector3 }): void {
    this.synced.add(v.name);
    this.save();
    this.syncT = SYNC_TIME;
    this.host.banner('VIEWPOINT SYNCHRONISED', v.name);
    this.host.sound('eagle');
    this.host.fx('sync', v.pos.clone());
    this.host.stat('sync');
    this.host.reward(150, 60);
    const hay = this.host.city().viewpoints.find((x) => x.name === v.name)?.hay;
    if (hay) this.host.checkpoint(hay.x, hay.z, v.name);
  }

  markers(): MapMarker[] {
    if (!this.host.cityFound()) return [];
    return this.host.city().viewpoints.map((v) => ({ kind: this.synced.has(v.name) ? 'viewpoint-done' as const : 'viewpoint' as const, x: v.pos.x, z: v.pos.z, label: v.name }));
  }
}
