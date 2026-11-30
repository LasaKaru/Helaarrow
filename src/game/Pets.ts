import * as THREE from 'three';
import { PetModel, type PetPose } from '../characters/PetModel';
import { PETS, PET_CATCHUP, PET_FIGHT, PET_GO, followGoal, type PetCommand, type PetId, type PetOutfit } from '../../shared/pets';
import { dampAngle } from '../core/math';
import { BITE } from '../../shared/breeding';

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
  /** Sentries near a spot come to investigate a bark; returns how many. */
  distract?(at: THREE.Vector3, radius: number): number;
  /** Short status line (command feedback). */
  say?(text: string): void;
  /** Your hunting dog's name and traits when your companion is the dog (X10), or null for plain Bandit. */
  hound?(): { name: string; sense: number; speed: number; bite: number } | null;
  /** A hunting dog sent at a spot bites the nearest Yaksha there (X10). */
  bite?(id: number, dmg: number): void;
  /** A fighting companion's blow: damage and a short flinch (not the hunting dog's long pin). */
  strike?(id: number, dmg: number): void;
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
  cmd: PetCommand = 'follow';
  readonly spot = new THREE.Vector3();
  barked = false;
  linger = 0;
  /** The enemy it is fighting (PET_FIGHT), and the time to its next blow. */
  prey: number | null = null;
  strikeT = 0;
  lungeT = 0;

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
  setLocal(id: PetId, at: THREE.Vector3, outfit: PetOutfit = 'none'): void {
    if (this.local?.id === id) {
      this.local.model.setOutfit(outfit);
      return;
    }
    this.drop(this.local);
    this.local = id === 'none' ? null : new Pet(id, this.group, this.near(at));
    this.local?.model.setOutfit(outfit);
  }

  /** Where your pet is, if you have one out. */
  get localPos(): THREE.Vector3 | null {
    return this.local ? this.local.pos : null;
  }

  get localOutfit(): PetOutfit {
    return this.local?.model.outfitId ?? 'none';
  }

  get command(): PetCommand {
    return this.local?.cmd ?? 'follow';
  }

  private goCool = 0;

  /** The local dog's hunting-dog traits, if it is one (X10). */
  private hound(p: Pet): { name: string; sense: number; speed: number; bite: number } | null {
    return p === this.local && p.id === 'lion' ? this.host.hound?.() ?? null : null;
  }

  private nameOf(p: Pet): string {
    return this.hound(p)?.name ?? PETS[p.id].name.split(' ')[0];
  }

  /** Send your pet to a spot: it runs there, sniffs out Yakshas and barks to draw sentries away. */
  send(at: THREE.Vector3): boolean {
    const p = this.local;
    if (!p || this.goCool > 0) return false;
    this.goCool = PET_GO.cooldown;
    p.cmd = 'go';
    p.spot.copy(at);
    p.barked = false;
    p.linger = PET_GO.linger;
    this.host.say?.(`${this.nameOf(p)}: go!`);
    return true;
  }

  /** Stay here and keep watch / come back to heel. */
  toggleStay(): void {
    const p = this.local;
    if (!p) return;
    if (p.cmd === 'stay') {
      p.cmd = 'follow';
      this.host.say?.(`${this.nameOf(p)}: heel`);
    } else {
      p.cmd = 'stay';
      p.spot.copy(p.pos);
      this.host.say?.(`${this.nameOf(p)}: stay and keep watch`);
    }
  }

  recall(): void {
    if (this.local) this.local.cmd = 'follow';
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

  update(dt: number, owner: PetOwner, remotes: Iterable<{ id: string; pet: PetId; outfit?: PetOutfit; owner: PetOwner }>): void {
    this.goCool = Math.max(0, this.goCool - dt);
    if (this.local) this.step(this.local, owner, dt, true);
    const seen = new Set<string>();
    for (const r of remotes) {
      if (r.pet === 'none') continue;
      seen.add(r.id);
      let p = this.remote.get(r.id);
      if (!p || p.id !== r.pet) {
        this.drop(p ?? null);
        this.remote.set(r.id, (p = new Pet(r.pet, this.group, this.near(r.owner.pos))));
      }
      p.model.setOutfit(r.outfit ?? 'none');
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
    const base = PETS[p.id];
    const hd = this.hound(p);
    const def = hd ? { ...base, sense: hd.sense, speed: hd.speed } : base;
    p.happyT = Math.max(0, p.happyT - dt);
    p.alertT = Math.max(0, p.alertT - dt);
    const dOwner = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
    if (p.cmd === 'stay' && dOwner > PET_CATCHUP * 2) p.cmd = 'follow';
    if (dOwner > PET_CATCHUP && !o.away && p.cmd === 'follow') {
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
    let g = followGoal(o.pos.x, o.pos.z, o.yaw, p.pos.x, p.pos.z, def.follow, p.side);
    // A fighting companion goes for enemies near you (or near the spot it guards) and strikes them.
    const fight = mine && base.attack && !o.away && p.cmd !== 'go' ? this.fightTarget(p, o) : null;
    p.strikeT = Math.max(0, p.strikeT - dt);
    p.lungeT = Math.max(0, p.lungeT - dt);
    if (fight && base.attack) {
      const d = Math.hypot(fight.pos.x - p.pos.x, fight.pos.z - p.pos.z);
      g = { x: fight.pos.x, z: fight.pos.z, run: true, dist: Math.max(0, d - PET_FIGHT.reach * 0.8) };
      if (d < PET_FIGHT.reach && p.strikeT <= 0) {
        p.strikeT = base.attack.every;
        p.lungeT = 0.35;
        p.alertT = 0.8;
        p.look.copy(fight.pos);
        this.host.strike?.(fight.id, base.attack.dmg);
        this.host.sound(p.id, p.pos);
      }
    } else if (p.cmd !== 'follow') {
      const dist = Math.hypot(p.spot.x - p.pos.x, p.spot.z - p.pos.z);
      g = { x: p.spot.x, z: p.spot.z, run: p.cmd === 'go', dist };
      if (p.cmd === 'go' && dist < 1.2) {
        if (!p.barked) this.arrive(p);
        p.linger -= dt;
        if (p.linger <= 0) p.cmd = 'follow';
      }
    }
    let want = 0;
    // A growl at a Yaksha it smells turns its head; a companion in a fight keeps going (it froze on every growl).
    if (p.alertT > 0 && !fight && !(p.cmd === 'go' && !p.barked)) {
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
    if (p.lungeT > 0) p.pose = 'run';
    p.model.root.position.copy(p.pos);
    // A blow: a short lunge forward and back.
    if (p.lungeT > 0) {
      const k = Math.sin((1 - p.lungeT / 0.35) * Math.PI) * 0.45;
      p.model.root.position.x += Math.sin(p.yaw) * k;
      p.model.root.position.z += Math.cos(p.yaw) * k;
    }
    p.model.root.rotation.y = p.yaw;
    p.model.update(dt, p.speed, p.pose);
  }

  /**
   * The enemy a fighting companion should be on: the one it is already fighting while it lives and stays near,
   * else the nearest within PET_FIGHT.range of you (or of the spot it guards); none once you are too far away.
   */
  private fightTarget(p: Pet, o: PetOwner): { id: number; pos: THREE.Vector3 } | null {
    const home = p.cmd === 'stay' ? p.spot : o.pos;
    if (Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) > PET_FIGHT.leash) {
      p.prey = null;
      return null;
    }
    let best: { id: number; pos: THREE.Vector3 } | null = null;
    let bd: number = PET_FIGHT.range;
    for (const e of this.host.threats()) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - home.x, e.pos.z - home.z);
      if (e.id === p.prey && d < PET_FIGHT.range * 1.3) return e;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    p.prey = best?.id ?? null;
    return best;
  }

  /** A sent pet reaches its spot: bark (lure sentries) and mark every Yaksha it can smell. */
  private arrive(p: Pet): void {
    p.barked = true;
    p.alertT = 1.6;
    p.look.set(p.spot.x + Math.sin(p.yaw), p.spot.y, p.spot.z + Math.cos(p.yaw));
    this.host.sound(p.id, p.pos);
    const lured = PETS[p.id].id === 'peacock' || PETS[p.id].id === 'cat' ? 0 : this.host.distract?.(p.spot.clone(), PET_GO.bark) ?? 0;
    let found = 0;
    let prey: { id: number; d: number } | null = null;
    for (const e of this.host.threats()) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(p.spot);
      if (d > PET_GO.sniff) continue;
      this.sensed.set(e.id, 14);
      found++;
      if (d < BITE.reach && (!prey || d < prey.d)) prey = { id: e.id, d };
    }
    const name = this.nameOf(p);
    // A hunting dog goes for the nearest Yaksha at the spot (X10).
    const hd = this.hound(p);
    if (hd && prey) {
      this.host.bite?.(prey.id, hd.bite);
      p.happyT = 0;
    }
    this.host.say?.(found ? `${name} sniffed out ${found} Yaksha${found === 1 ? '' : 's'}${lured ? ` · ${lured} coming to look` : ''}${hd && prey ? ' · 🦷' : ''}` : `${name} found nothing`);
  }

  clear(): void {
    for (const p of this.remote.values()) this.drop(p);
    this.remote.clear();
    this.sensed.clear();
  }
}
