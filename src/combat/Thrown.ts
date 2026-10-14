import * as THREE from 'three';
import { buildProjectile } from '../characters/WeaponModels';
import { ARROW_GRAVITY } from '../../shared/rules';
import type { WeaponDef } from '../../shared/weapons';
import type { Yaksha } from '../ai/Yaksha';

export interface ThrownHost {
  groundAt(x: number, z: number): number;
  /** Live enemies to test against. */
  enemies(): Iterable<Yaksha>;
  /** Where a returning chakram flies back to (null when the owner left). */
  ownerPos(owner: string): THREE.Vector3 | null;
  onHit(t: ThrownInfo, e: Yaksha, pos: THREE.Vector3, dir: THREE.Vector3): void;
  /** A local throw finished (caught or landed): the hand is free again. */
  onDone(t: ThrownInfo): void;
  /** Remote throws test the local player (Banner War). */
  pvp: ((t: ThrownInfo, p0: THREE.Vector3, p1: THREE.Vector3) => boolean) | null;
  thud(pos: THREE.Vector3): void;
}

export interface ThrownInfo {
  def: WeaponDef;
  heavy: boolean;
  local: boolean;
  owner: string;
}

interface Projectile extends ThrownInfo {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  start: THREE.Vector3;
  returning: boolean;
  hit: Set<number>;
  pierced: number;
  stuck: number;
  life: number;
  pvpDone: boolean;
}

/**
 * Thrown weapons (README §7.4): the chakram flies flat, cuts through a line of
 * Yakshas and boomerangs home; the vel flies as a heavy ballistic javelin and
 * sticks in the ground. Every client simulates every throw for visuals; only
 * the thrower deals damage, exactly like arrows.
 */
export class Thrown {
  readonly group = new THREE.Group();
  private readonly list: Projectile[] = [];

  constructor(private readonly host: ThrownHost) {}

  throw(def: WeaponDef, origin: THREE.Vector3, vel: THREE.Vector3, heavy: boolean, local: boolean, owner: string): void {
    const mesh = buildProjectile(def.id);
    mesh.position.copy(origin);
    this.group.add(mesh);
    this.list.push({
      def, heavy, local, owner, mesh, pos: origin.clone(), vel: vel.clone(), start: origin.clone(),
      returning: false, hit: new Set(), pierced: 0, stuck: -1, life: 0, pvpDone: false,
    });
  }

  /** Launch velocity toward an aim point: flat for the chakram, arced for the vel. */
  static velocity(def: WeaponDef, origin: THREE.Vector3, aim: THREE.Vector3, heavy: boolean): THREE.Vector3 {
    const speed = (def.throwSpeed ?? 30) * (heavy ? 1.2 : 1);
    const d = new THREE.Vector3().subVectors(aim, origin);
    if (def.id === 'chakram' || def.flat) return d.normalize().multiplyScalar(speed);
    // Lob a little to counter gravity over the distance.
    const horiz = Math.hypot(d.x, d.z);
    const tFlight = horiz / speed;
    d.normalize().multiplyScalar(speed);
    d.y += 0.5 * ARROW_GRAVITY * 0.8 * tFlight;
    return d;
  }

  clear(): void {
    for (const p of this.list) this.group.remove(p.mesh);
    this.list.length = 0;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (p.stuck >= 0) {
        p.stuck += dt;
        if (p.stuck > 0.9) this.finish(i);
        continue;
      }
      const prev = p.pos.clone();
      if (p.def.id === 'chakram') this.stepChakram(p, dt);
      else {
        p.vel.y -= ARROW_GRAVITY * (p.def.flat ? 0.15 : 0.8) * dt;
        p.pos.addScaledVector(p.vel, dt);
        // Point along the flight path (stars spin flat as they fly).
        if (p.def.flat) p.mesh.rotation.set(Math.PI / 2, 0, p.life * 40);
        else p.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.vel.clone().normalize());
      }
      p.mesh.position.copy(p.pos);
      this.collide(p, prev);
      const ground = this.host.groundAt(p.pos.x, p.pos.z);
      if (p.def.id !== 'chakram' && p.pos.y <= ground + 0.05) {
        p.pos.y = ground + 0.05;
        p.mesh.position.copy(p.pos);
        p.stuck = 0;
        this.host.thud(p.pos);
      }
      if (p.life > 6 || (p.def.id === 'chakram' && p.returning && p.life > 0.3 && this.closeToOwner(p))) this.finish(i);
    }
  }

  private stepChakram(p: Projectile, dt: number): void {
    const range = (p.def.range ?? 28) * (p.heavy ? 1.3 : 1);
    if (!p.returning && (p.pos.distanceTo(p.start) > range || p.pierced >= (p.def.pierce ?? 5) || p.pos.y < this.host.groundAt(p.pos.x, p.pos.z) + 0.2)) {
      p.returning = true;
      p.hit.clear();
    }
    if (p.returning) {
      const home = this.host.ownerPos(p.owner);
      if (!home) {
        p.life = 99;
        return;
      }
      const to = home.clone().setY(home.y + 1.3).sub(p.pos);
      const speed = Math.max(24, p.vel.length());
      p.vel.lerp(to.normalize().multiplyScalar(speed), Math.min(1, dt * 6));
    }
    p.pos.addScaledVector(p.vel, dt);
    p.mesh.rotation.set(Math.PI / 2, 0, p.life * 28);
  }

  private closeToOwner(p: Projectile): boolean {
    const home = this.host.ownerPos(p.owner);
    return !home || p.pos.distanceTo(home.clone().setY(home.y + 1.3)) < 1.4;
  }

  private collide(p: Projectile, prev: THREE.Vector3): void {
    const seg = new THREE.Vector3().subVectors(p.pos, prev);
    const len2 = Math.max(1e-6, seg.lengthSq());
    for (const e of this.host.enemies()) {
      if (!e.alive || p.hit.has(e.id)) continue;
      const r = 0.55 * e.def.scale + (p.def.id === 'chakram' ? 0.25 : 0.1);
      const c = new THREE.Vector3(e.pos.x, e.pos.y + 1.1 * e.def.scale, e.pos.z);
      const t = Math.max(0, Math.min(1, new THREE.Vector3().subVectors(c, prev).dot(seg) / len2));
      const closest = prev.clone().addScaledVector(seg, t);
      const dy = Math.abs(closest.y - c.y);
      if (Math.hypot(closest.x - c.x, closest.z - c.z) > r || dy > 1.1 * e.def.scale) continue;
      p.hit.add(e.id);
      p.pierced++;
      if (p.local) this.host.onHit(p, e, closest, seg.clone().normalize());
      if (p.def.id !== 'chakram' && p.pierced >= (p.def.pierce ?? 3)) {
        p.stuck = 0;
        break;
      }
    }
    if (!p.local && !p.pvpDone && this.host.pvp?.(p, prev, p.pos)) p.pvpDone = true;
  }

  private finish(i: number): void {
    const p = this.list[i];
    this.group.remove(p.mesh);
    this.list.splice(i, 1);
    if (p.local) this.host.onDone(p);
  }
}
