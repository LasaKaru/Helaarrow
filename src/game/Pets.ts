import * as THREE from 'three';
import { PetModel, type PetPose } from '../characters/PetModel';
import { PETS, PET_CATCHUP, followGoal, type PetId } from '../../shared/pets';
import { dampAngle } from '../core/math';

export interface PetOwner {
  pos: THREE.Vector3;
  yaw: number;
  /** Horizontal speed (m/s). */
  speed: number;
  /** In a vehicle, crow form or spectating: the pet waits and catches up later. */
  away: boolean;
}

export interface PetHost {
  groundAt(x: number, z: number, y: number): number;
  /** Push out of buildings. */
  resolve(pos: THREE.Vector3): void;
  /** Live Yaksha positions with ids. */
  threats(): Iterable<{ id: number; pos: THREE.Vector3; alive: boolean }>;
  sound(id: PetId, pos: THREE.Vector3): void;
  hearts(pos: THREE.Vector3): void;
}

class Pet {
  readonly model: PetModel;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  idle = 0;
  pose: PetPose = 'stand';
  happyT = 0;
  alertT = 0;
  readonly look = new THREE.Vector3();
  senseT = Math.random();
  readonly side = Math.random() < 0.5 ? -1 : 1;

  constructor(readonly id: PetId, group: THREE.Group, at: THREE.Vector3) {
    this.model = new PetModel(id);
    group.add(this.model.root);
    this.pos.copy(at);
  }
}

/**
 * Companion pets (README §15.4): yours and your co-op partners'. They trot
 * after their owner, sit when you stop, sniff out Yakshas (growling, and
 * marking them on your minimap) and can be patted.
 */
export class Pets {
  readonly group = new THREE.Group();
  private local: Pet | null = null;
  private readonly remote = new Map<string, Pet>();
  /** Yakshas your pet has sniffed out: id → seconds left on the minimap. */
  readonly sensed = new Map<number, number>();
  private readonly growled = new Map<number, number>();

  constructor(private readonly host: PetHost) {}

  /** Your companion (none removes it). */
  setLocal(id: PetId, at: THREE.Vector3): void {
    if (this.local?.id === id) return;
    this.drop(this.local);
    this.local = id === 'none' ? null : new Pet(id, this.group, this.near(at));
  }

  get localPet(): PetId {
    return this.local?.id ?? 'none';
  }

  private drop(p: Pet | null): void {
    if (!p) return;
    this.group.remove(p.model.root);
    p.model.dispose();
  }

  private near(at: THREE.Vector3): THREE.Vector3 {
    const v = at.clone().add(new THREE.Vector3(1.2, 0, -1.2));
    v.y = this.host.groundAt(v.x, v.z, at.y + 1);
    return v;
  }

  /** Warp your pet next to you (fast travel, respawn, zone change). */
  snap(at: THREE.Vector3): void {
    if (this.local) this.local.pos.copy(this.near(at));
  }

  /** Is your pet close enough to pat? */
  canPat(p: THREE.Vector3): boolean {
    return !!this.local && this.local.pos.distanceTo(p) < 1.8;
  }

  pat(): void {
    const pet = this.local;
    if (!pet) return;
    pet.happyT = 2.5;
    this.host.sound(pet.id, pet.pos);
    this.host.hearts(pet.pos.clone().setY(pet.pos.y + 0.9));
  }

  /** A fight was won nearby: tails wag, the peacock fans out. */
  cheer(): void {
    if (this.local) this.local.happyT = Math.max(this.local.happyT, 2);
    for (const p of this.remote.values()) p.happyT = Math.max(p.happyT, 2);
  }

  update(dt: number, owner: PetOwner, remotes: Iterable<{ id: string; pet: PetId; owner: PetOwner }>): void {
    if (this.local) this.step(this.local, owner, dt, true);
    const seen = new Set<string>();
    for (const r of remotes) {
      if (r.pet === 'none') continue;
      seen.add(r.id);
      let p = this.remote.get(r.id);
      if (!p) this.remote.set(r.id, (p = new Pet(r.pet, this.group, this.near(r.owner.pos))));
      this.step(p, r.owner, dt, false);
    }
    for (const [id, p] of this.remote) {
      if (seen.has(id)) continue;
      this.drop(p);
      this.remote.delete(id);
    }
    for (const [id, t] of this.sensed) {
      if (t - dt <= 0) this.sensed.delete(id);
      else this.sensed.set(id, t - dt);
    }
  }

  private step(p: Pet, o: PetOwner, dt: number, mine: boolean): void {
    const def = PETS[p.id];
    p.happyT = Math.max(0, p.happyT - dt);
    p.alertT = Math.max(0, p.alertT - dt);
    const dOwner = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (dOwner > PET_CATCHUP && !o.away) {
      p.pos.copy(this.near(o.pos));
      p.speed = 0;
    }
    // Sniff for Yakshas.
    p.senseT -= dt;
    if (mine && def.sense > 0 && p.senseT <= 0) {
      p.senseT = 0.8;
      let best: { id: number; pos: THREE.Vector3 } | null = null;
      let bd = def.sense;
      for (const e of this.host.threats()) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(p.pos);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      if (best) {
        this.sensed.set(best.id, 10);
        if ((this.growled.get(best.id) ?? -1) < performance.now() / 1000) {
          this.growled.set(best.id, performance.now() / 1000 + 12);
          p.alertT = 1.8;
          p.look.copy(best.pos);
          this.host.sound(p.id, p.pos);
        }
      }
    }
    const g = followGoal(o.pos.x, o.pos.z, o.yaw, p.pos.x, p.pos.z, def.follow, p.side);
    let want = 0;
    if (p.alertT > 0) {
      p.yaw = dampAngle(p.yaw, Math.atan2(p.look.x - p.pos.x, p.look.z - p.pos.z), 8, dt);
    } else if (g.dist > 0.6 && !(o.away && dOwner < 6)) {
      want = g.run ? def.speed : Math.min(def.speed, Math.max(1.2, o.speed + g.dist * 0.8));
      p.yaw = dampAngle(p.yaw, Math.atan2(g.x - p.pos.x, g.z - p.pos.z), 10, dt);
    } else if (dOwner < 4) {
      p.yaw = dampAngle(p.yaw, Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z), 2, dt);
    }
    p.speed += (want - p.speed) * (1 - Math.exp(-8 * dt));
    const step = Math.min(p.speed * dt, Math.max(0, g.dist));
    p.pos.x += Math.sin(p.yaw) * step;
    p.pos.z += Math.cos(p.yaw) * step;
    this.host.resolve(p.pos);
    p.pos.y = this.host.groundAt(p.pos.x, p.pos.z, Math.min(o.pos.y, p.pos.y + 0.6) + 0.4);
    p.idle = p.speed < 0.2 ? p.idle + dt : 0;
    p.pose = p.happyT > 0 ? 'happy' : p.alertT > 0 ? 'alert' : p.speed > def.speed * 0.6 ? 'run' : p.speed > 0.2 ? 'walk' : p.idle > 2.5 ? 'sit' : 'stand';
    p.model.root.position.copy(p.pos);
    p.model.root.rotation.y = p.yaw;
    p.model.update(dt, p.speed, p.pose);
  }

  clear(): void {
    for (const p of this.remote.values()) this.drop(p);
    this.remote.clear();
    this.sensed.clear();
  }
}
