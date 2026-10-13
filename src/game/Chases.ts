import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { DEFAULT_LOOK } from '../../shared/protocol';
import { adjacency, fleeNode, nearestNode } from '../../shared/civilians';
import { POSE } from '../../shared/emotes';
import { dampAngle } from '../core/math';
import type { CityInfo } from '../world/City';
import type { MapMarker } from '../ui/MapView';
import type { BarkKey } from '../../shared/barks';

/** Thieves: how fast they run (you sprint at 8.6), how long a chase lasts, how far they get before escaping. */
export const THIEF = { speed: 7.2, time: 45, escape: 70, steal: 30, cooldown: 300, firstDelay: 150, reach: 2.2 } as const;

export interface ChaseHost {
  active(): boolean;
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  shards(): number;
  addShards(n: number): void;
  reward(xp: number): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  bark(key: BarkKey, pos: THREE.Vector3, speaker: string): void;
  sound(kind: 'steal' | 'catch' | 'lost'): void;
}

/**
 * Street chases (README §8.6): now and then a pickpocket snatches shards in
 * a secret city and runs through the streets. Sprint after them and press
 * interact to tackle them before they get away.
 */
export class Chases {
  readonly group = new THREE.Group();
  private city: CityInfo | null = null;
  private adj: number[][] = [];
  private cool: number = THIEF.firstDelay;
  private thief: { model: HeroModel; anim: AnimInput; x: number; z: number; yaw: number; node: number; target: number; t: number; stolen: number; caught: number } | null = null;

  constructor(private readonly host: ChaseHost) {}

  load(city: CityInfo): void {
    this.clear();
    this.city = city;
    this.adj = adjacency(city.nodes.length, city.edges);
  }

  clear(): void {
    this.drop();
    this.city = null;
  }

  private drop(): void {
    if (!this.thief) return;
    this.thief.model.removeFrom(this.group);
    this.thief.model.dispose();
    this.thief = null;
  }

  get chasing(): boolean {
    return !!this.thief && this.thief.caught <= 0;
  }

  /** Start a chase right away (tests, story). */
  start(): boolean {
    const city = this.city;
    if (!city || this.thief) return false;
    const p = this.host.playerPos();
    const stolen = Math.min(THIEF.steal, this.host.shards());
    if (stolen <= 0) return false;
    this.host.addShards(-stolen);
    const look = { ...DEFAULT_LOOK, inkReactive: false, top: '#2a2a2a', skirt: '#3a2a1a', legs: '#2a2a2a', cape: '#3a3a3a', capeStyle: 'scarf' as const, hairStyle: 'short' as const, outfit: 'pants' as const, headgear: 'hood' as const, skin: '#c98e62', hair: '#1a1a1a', height: 0.96 };
    const model = new HeroModel(look);
    model.freeze();
    model.rig.socketL.visible = false;
    model.addTo(this.group);
    const node = nearestNode(city.nodes, p.x, p.z);
    this.thief = { model, anim: defaultAnimInput(this.host.groundAt), x: p.x + 1.2, z: p.z + 1.2, yaw: 0, node, target: fleeNode(city.nodes, this.adj, node, p.x, p.z), t: THIEF.time, stolen, caught: 0 };
    this.host.sound('steal');
    this.host.banner('THIEF!', `${stolen} ◆ snatched — chase them down!`);
    return true;
  }

  update(dt: number): void {
    const city = this.city;
    if (!city) return;
    const p = this.host.playerPos();
    const inCity = Math.hypot(p.x - city.def.x, p.z - city.def.z) < city.def.r - 8;
    if (!this.thief) {
      if (inCity && this.host.active()) {
        this.cool -= dt;
        if (this.cool <= 0) {
          this.cool = THIEF.cooldown;
          this.start();
        }
      }
      return;
    }
    const th = this.thief;
    const d = Math.hypot(p.x - th.x, p.z - th.z);
    let speed = 0;
    if (th.caught > 0) {
      th.caught -= dt;
      if (th.caught <= 0) this.drop();
      else this.pose(dt, 0, POSE.cower);
      return;
    }
    th.t -= dt;
    if (th.t <= 0 || d > THIEF.escape) {
      this.host.sound('lost');
      this.host.toast('The thief got away');
      this.drop();
      return;
    }
    // Run node to node, always away from the player; ease off when far ahead.
    const [nx, nz] = city.nodes[th.target];
    const dx = nx - th.x, dz = nz - th.z;
    const dn = Math.hypot(dx, dz);
    speed = d > 30 ? THIEF.speed * 0.8 : THIEF.speed;
    if (dn < 0.8) {
      th.node = th.target;
      th.target = fleeNode(city.nodes, this.adj, th.node, p.x, p.z);
    } else {
      th.x += (dx / dn) * speed * dt;
      th.z += (dz / dn) * speed * dt;
      th.yaw = dampAngle(th.yaw, Math.atan2(dx, dz), 10, dt);
    }
    if (Math.random() < dt * 0.3) this.host.bark('flee', new THREE.Vector3(th.x, this.host.groundAt(th.x, th.z) + 2, th.z), 'thief');
    this.pose(dt, speed, -1);
  }

  private pose(dt: number, speed: number, emote: number): void {
    const th = this.thief!;
    th.model.root.position.set(th.x, this.host.groundAt(th.x, th.z), th.z);
    th.model.root.rotation.y = th.yaw;
    const a = th.anim;
    a.dt = dt;
    a.speed = speed;
    a.sprint = speed > 6;
    a.emote = emote;
    a.emoteT += dt;
    th.model.update(a, new THREE.Vector3(Math.sin(th.yaw), 0, Math.cos(th.yaw)), false);
  }

  /** Tackle prompt when close enough. */
  interact(pressed: boolean, key: string): string | null {
    const th = this.thief;
    if (!th || th.caught > 0) return null;
    const p = this.host.playerPos();
    if (Math.hypot(p.x - th.x, p.z - th.z) > THIEF.reach) return null;
    if (pressed) {
      th.caught = 3;
      const back = Math.round(th.stolen * 1.5);
      this.host.addShards(back);
      this.host.reward(50);
      this.host.sound('catch');
      this.host.banner('THIEF CAUGHT', `+${back} ◆ recovered`);
      return null;
    }
    return `<b>[${key}]</b> Tackle the thief`;
  }

  objective(): { text: string; target: [number, number] } | null {
    const th = this.thief;
    if (!th || th.caught > 0) return null;
    return { text: `Catch the thief! · ${Math.ceil(th.t)} s`, target: [th.x, th.z] };
  }

  markers(): MapMarker[] {
    const th = this.thief;
    return th && th.caught <= 0 ? [{ kind: 'target', x: th.x, z: th.z, label: 'Thief' }] : [];
  }
}
