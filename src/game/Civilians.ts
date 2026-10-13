import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { toon } from '../render/Materials';
import { EnemyKind } from '../../shared/rules';
import type { BarkKey, VoiceKind } from '../../shared/barks';
import {
  CIVILIANS_PER_CITY, COWER_RADIUS, CROWD_DRAW, FLEE_RADIUS, RAID, RAID_SHARDS, RAID_XP, RUN_SPEED, WALK_SPEED,
  adjacency, cageNodes, civilianLook, fleeNode, nearestNode, rng, wanderNode,
} from '../../shared/civilians';
import type { CityInfo } from '../world/City';
import type { GameEvent } from '../../shared/protocol';
import type { MapMarker } from '../ui/MapView';
import { dampAngle } from '../core/math';
import { EMOTES, POSE } from '../../shared/emotes';

export interface CivilianHost {
  readonly authority: boolean;
  /** Raids run only in the solo / host campaign. */
  active(): boolean;
  playerPos(): THREE.Vector3;
  playerYaw(): number;
  groundAt(x: number, z: number): number;
  /** Live Yaksha positions near a point. */
  threats(x: number, z: number, r: number): THREE.Vector3[];
  spawn(kind: EnemyKind, x: number, z: number): number | null;
  alive(id: number): boolean;
  bark(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority?: number, cooldown?: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(xp: number, shards: number): void;
  /** Townsfolk freed (lifetime stat). */
  saved(n: number): void;
  /** A raid began, was won or was lost (audio). */
  raidCue(kind: 'start' | 'won' | 'lost' | 'freed'): void;
  cityFound(): boolean;
  /** Co-op: tell the room about raid starts, freed cages and the end. */
  send(e: GameEvent): void;
  /** Mended walls make raids rarer (multiplies the wait between raids). */
  raidDelayMul?(): number;
}

type CivState = 'walk' | 'idle' | 'flee' | 'cower' | 'hide' | 'caged' | 'merchant' | 'escort';

interface Civ {
  id: number;
  model: HeroModel;
  anim: AnimInput;
  voice: VoiceKind;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  walk: number;
  /** Keep-left lane offset (m) so two-way traffic passes instead of colliding. */
  lane: number;
  node: number;
  prev: number;
  target: number;
  /** Walking to a spot (bench, stall) instead of a node. */
  spot: { x: number; z: number; yaw: number; bench?: boolean } | null;
  state: CivState;
  t: number;
  greetAt: number;
  /** Door to hide behind while hiding. */
  door: { x: number; z: number } | null;
  cage: Cage | null;
  /** Pose while idle (sit, chat, look out, arms crossed). */
  pose: number;
  /** Merchants go back to their stall. */
  home: { x: number; z: number; yaw: number } | null;
}

interface Cage {
  node: number;
  x: number;
  z: number;
  group: THREE.Group;
  door: THREE.Object3D;
  beam: THREE.Mesh;
  captives: Civ[];
  guards: number[];
  freed: boolean;
  hold: number;
}

const _v = new THREE.Vector3();

/**
 * Townsfolk of the secret cities (README §12.6). A crowd walks the street
 * graph, browses the stalls, greets you and panics when Yakshas come near.
 * Rescue raids lock townsfolk in iron cages around the ring street with a
 * Yaksha guard: break every cage before the raiders carry them off.
 *
 * The crowd is local to each player (purely cosmetic); raids run on the
 * solo / host campaign only, like the outer-ring camps.
 */
export class Civilians {
  readonly group = new THREE.Group();
  private civs: Civ[] = [];
  private city: CityInfo | null = null;
  private adj: number[][] = [];
  private rand = rng(1);
  private time = 0;
  private cages: Cage[] = [];
  /** Seconds left in the current raid (0 = none). */
  raidT = 0;
  /** Seconds until a raid may start on the next visit. */
  private raidCool: number = RAID.firstDelay;
  private readonly cageMat = toon(0x2a2a30);
  private readonly cageFloor = toon(0x5a4a3a);
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0xf2c22e, transparent: true, opacity: 0.35, depthWrite: false });

  constructor(private readonly host: CivilianHost) {}

  load(city: CityInfo, seed: number): void {
    this.clear();
    this.city = city;
    this.rand = rng(seed);
    this.adj = adjacency(city.nodes.length, city.edges);
    const stalls = city.spots.filter((s) => s.kind === 'stall');
    for (let i = 0; i < CIVILIANS_PER_CITY; i++) {
      const { look, voice } = civilianLook(city.def.style, seed * 31 + i);
      const model = new HeroModel(look);
      model.freeze();
      model.rig.socketL.visible = false; // townsfolk carry no bow
      model.addTo(this.group);
      const merchant = i < Math.min(2, stalls.length);
      const node = Math.floor(this.rand() * city.nodes.length);
      const [x, z] = merchant ? [stalls[i].x, stalls[i].z] : city.nodes[node];
      const c: Civ = {
        id: i, model, anim: defaultAnimInput(this.host.groundAt), voice, x: x + (this.rand() - 0.5) * 2, z: z + (this.rand() - 0.5) * 2,
        yaw: merchant ? stalls[i].yaw + Math.PI : this.rand() * Math.PI * 2, speed: 0,
        walk: WALK_SPEED[0] + this.rand() * (WALK_SPEED[1] - WALK_SPEED[0]), lane: 0.6 + this.rand() * 1.3, node, prev: -1, target: node, spot: null,
        state: merchant ? 'merchant' : 'walk', t: this.rand() * 5, greetAt: -99, door: null, cage: null,
        home: merchant ? { x: stalls[i].x, z: stalls[i].z, yaw: stalls[i].yaw + Math.PI } : null, pose: merchant ? POSE.lean : -1,
      };
      model.setVisible(false);
      this.place(c);
      this.civs.push(c);
    }
  }

  clear(): void {
    this.endRaid(false, true);
    for (const c of this.civs) {
      c.model.removeFrom(this.group);
      c.model.dispose();
    }
    this.civs = [];
    this.city = null;
  }

  /** How many townsfolk are out on the streets (tests and the HUD). */
  get count(): number {
    return this.civs.filter((c) => c.state !== 'hide' && c.state !== 'caged').length;
  }

  /** Townsfolk walking or standing within r metres (crowd blending, README §8.6). */
  crowdNear(x: number, z: number, r: number): number {
    let n = 0;
    for (const c of this.civs) if ((c.state === 'walk' || c.state === 'idle' || c.state === 'merchant' || c.state === 'escort') && Math.hypot(c.x - x, c.z - z) < r) n++;
    return n;
  }

  get raiding(): boolean {
    return this.raidT > 0;
  }

  get cagesLeft(): number {
    return this.cages.filter((c) => !c.freed).length;
  }

  private place(c: Civ): void {
    const y = this.host.groundAt(c.x, c.z);
    c.model.root.position.set(c.x, y, c.z);
    c.model.root.rotation.y = c.yaw;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const city = this.city;
    if (!city) return;
    this.time += dt;
    const p = this.host.playerPos();
    const dCity = Math.hypot(p.x - city.def.x, p.z - city.def.z);
    const inside = dCity < city.def.r - 6;
    // Raids find you while you are inside a discovered city, every few minutes.
    if (!this.raiding && this.host.cityFound() && this.host.active()) {
      this.raidCool -= dt;
      if (inside && this.raidCool <= 0 && this.host.authority) this.startRaid();
    }
    this.updateRaid(dt, p);
    // The crowd only lives while you are around the city.
    const near = dCity < city.def.r + CROWD_DRAW;
    for (const c of this.civs) {
      const dCam = Math.hypot(c.x - camera.x, c.z - camera.z);
      const show = near && c.state !== 'hide' && dCam < CROWD_DRAW;
      if (c.model.rig.root.visible !== show) c.model.setVisible(show);
      if (!near) continue;
      this.think(c, dt, p);
      this.separate(c, p);
      if (!show) continue;
      this.place(c);
      const a = c.anim;
      a.dt = dt;
      a.speed = c.speed;
      a.moveX = 0;
      a.moveZ = 1;
      a.sprint = c.speed > 3;
      a.crouch = 0;
      a.lookYaw = 0;
      // Poses: cowering, sitting on benches, chatting, leaning; greetings play once.
      const want = c.state === 'cower' || c.state === 'caged' ? POSE.cower : c.state === 'idle' || c.state === 'merchant' ? c.pose : -1;
      if (a.emote >= 0 && !EMOTES[a.emote]?.loop) {
        a.emoteT += dt;
        if (a.emoteT > 2.6) a.emote = -1;
      } else if (a.emote !== want) {
        a.emote = want;
        a.emoteT = 0;
      } else a.emoteT += dt;
      c.model.update(a, _v.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)), false);
    }
    for (const cage of this.cages) cage.door.rotation.y = THREE.MathUtils.lerp(cage.door.rotation.y, cage.freed ? -1.9 : 0, 1 - Math.exp(-4 * dt));
  }

  private think(c: Civ, dt: number, p: THREE.Vector3): void {
    const city = this.city!;
    c.t -= dt;
    if (c.state === 'caged') {
      c.speed = 0;
      if (c.cage && Math.hypot(p.x - c.x, p.z - c.z) < 14 && this.rand() < dt * 0.25) this.say(c, 'rescue', 2, 9);
      return;
    }
    if (c.state === 'hide') {
      if (c.t <= 0 && !this.raiding) this.reappear(c);
      return;
    }
    // Danger first: the nearest Yaksha decides everything.
    const threats = this.host.threats(c.x, c.z, FLEE_RADIUS);
    let tx = 0, tz = 0, td = Infinity;
    for (const t of threats) {
      const d = Math.hypot(t.x - c.x, t.z - c.z);
      if (d < td) {
        td = d;
        tx = t.x;
        tz = t.z;
      }
    }
    if (this.raiding && c.state !== 'flee' && c.door === null) this.hideNear(c);
    if (c.state === 'escort') {
      // Hired company: walk in a little knot around the player until paid time runs out.
      if (c.t <= 0 || td < FLEE_RADIUS * 0.6) {
        c.state = 'walk';
        c.node = nearestNode(this.city!.nodes, c.x, c.z);
        c.target = c.node;
      } else {
        const slot = this.civs.filter((o) => o.state === 'escort').indexOf(c);
        const pp = this.host.playerPos();
        const a = this.host.playerYaw() + Math.PI + (slot - 1) * 0.9;
        const gx = pp.x + Math.sin(a) * 1.5, gz = pp.z + Math.cos(a) * 1.5;
        const d = Math.hypot(gx - c.x, gz - c.z);
        if (d > 0.5) this.moveTo(c, gx, gz, Math.min(RUN_SPEED, Math.max(c.walk, d * 1.6)), dt);
        else {
          c.speed = 0;
          c.yaw = dampAngle(c.yaw, this.host.playerYaw(), 4, dt);
        }
        return;
      }
    }
    if (td < COWER_RADIUS && c.state !== 'cower') {
      c.state = 'cower';
      c.t = 2.5 + this.rand() * 2;
      this.say(c, 'cower', 1, 8);
    } else if (td < FLEE_RADIUS && c.state !== 'flee' && c.state !== 'cower') {
      c.state = 'flee';
      c.t = 6;
      c.spot = null;
      c.node = nearestNode(city.nodes, c.x, c.z);
      c.target = fleeNode(city.nodes, this.adj, c.node, tx, tz);
      this.say(c, 'panic', 2, 7);
    }
    switch (c.state) {
      case 'cower':
        c.speed = 0;
        if (td < Infinity) c.yaw = dampAngle(c.yaw, Math.atan2(tx - c.x, tz - c.z), 6, dt);
        if (c.t <= 0) {
          c.state = 'flee';
          c.t = 6;
          c.node = nearestNode(city.nodes, c.x, c.z);
          c.target = td < Infinity ? fleeNode(city.nodes, this.adj, c.node, tx, tz) : c.node;
        }
        return;
      case 'flee': {
        if (c.door) {
          if (this.moveTo(c, c.door.x, c.door.z, RUN_SPEED, dt)) {
            c.state = 'hide';
            c.t = 20 + this.rand() * 20;
            c.door = null;
          }
          return;
        }
        if (this.moveTo(c, city.nodes[c.target][0], city.nodes[c.target][1], RUN_SPEED, dt, c.lane * 0.5)) {
          c.prev = c.node;
          c.node = c.target;
          c.target = td < Infinity ? fleeNode(city.nodes, this.adj, c.node, tx, tz) : wanderNode(this.adj, c.node, c.prev, this.rand);
        }
        if (c.t <= 0 && td === Infinity) {
          c.state = 'walk';
          c.t = 2;
        }
        return;
      }
      case 'merchant': {
        c.speed = 0;
        const d = Math.hypot(p.x - c.x, p.z - c.z);
        if (d < 12 && c.t <= 0) {
          c.t = 10 + this.rand() * 8;
          this.say(c, 'merchant', 1, 14);
          c.pose = POSE.talk;
        } else if (c.t < 6) c.pose = POSE.lean;
        if (d < 8) c.yaw = dampAngle(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 3, dt);
        return;
      }
      case 'idle': {
        c.speed = 0;
        if (c.spot) c.yaw = dampAngle(c.yaw, c.spot.yaw, 3, dt);
        this.maybeGreet(c, p, dt);
        if (c.t <= 0) {
          c.state = 'walk';
          c.spot = null;
          c.node = nearestNode(city.nodes, c.x, c.z);
          c.target = wanderNode(this.adj, c.node, c.prev, this.rand);
        }
        return;
      }
      case 'walk': {
        this.maybeGreet(c, p, dt);
        if (c.spot) {
          if (this.moveTo(c, c.spot.x, c.spot.z, c.walk, dt)) {
            c.state = 'idle';
            c.t = 6 + this.rand() * 10;
            c.pose = c.spot.bench ? POSE.sit : [POSE.talk, POSE.lookout, POSE.lean][Math.floor(this.rand() * 3)];
            if (c.spot.bench) c.yaw = c.spot.yaw;
            if (this.rand() < 0.2) {
              c.pose = POSE.talk;
              this.say(c, 'gossip', 1, 30);
            }
          }
          return;
        }
        const [nx, nz] = city.nodes[c.target];
        if (this.moveTo(c, nx, nz, c.walk, dt, c.lane)) {
          c.prev = c.node;
          c.node = c.target;
          const r = this.rand();
          if (r < 0.18) {
            // Wander over to a bench, stall or doorstep close by.
            const near = city.spots.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) < 16);
            if (near.length) {
              const s = near[Math.floor(this.rand() * near.length)];
              c.spot = { x: s.x, z: s.z, yaw: s.kind === 'bench' ? s.yaw : s.yaw + Math.PI, bench: s.kind === 'bench' };
              return;
            }
          } else if (r < 0.28) {
            c.state = 'idle';
            c.t = 2 + this.rand() * 4;
            c.pose = this.rand() < 0.5 ? POSE.lookout : -1;
            return;
          }
          c.target = wanderNode(this.adj, c.node, c.prev, this.rand);
        }
        return;
      }
    }
  }

  /** Personal space: step apart from other townsfolk and out of the player's way. */
  private separate(c: Civ, p: THREE.Vector3): void {
    if (c.state === 'caged' || c.state === 'hide' || c.state === 'merchant' || c.pose === POSE.sit && c.state === 'idle') return;
    for (const o of this.civs) {
      if (o === c || o.state === 'hide' || o.state === 'caged') continue;
      const dx = c.x - o.x, dz = c.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 0.75) {
        const k = (0.75 - d) * 0.5;
        c.x += (dx / d) * k;
        c.z += (dz / d) * k;
      }
    }
    const dx = c.x - p.x, dz = c.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 0.8) {
      c.x += (dx / d) * (0.8 - d);
      c.z += (dz / d) * (0.8 - d);
    }
  }

  /** Step towards (x, z); true when there. */
  private moveTo(c: Civ, x: number, z: number, speed: number, dt: number, lane = 0): boolean {
    let dx = x - c.x, dz = z - c.z;
    let d = Math.hypot(dx, dz);
    if (lane && d > 2) {
      // Keep to the left of the street centre line, as in England, so two-way traffic passes.
      const ox = (dz / d) * lane, oz = (-dx / d) * lane;
      dx += ox * Math.min(1, (d - 2) / 4);
      dz += oz * Math.min(1, (d - 2) / 4);
      d = Math.hypot(dx, dz);
    }
    if (d < (lane ? 0.9 : 0.4)) {
      c.speed = 0;
      return true;
    }
    const step = Math.min(d, speed * dt);
    c.x += (dx / d) * step;
    c.z += (dz / d) * step;
    c.speed = speed;
    c.yaw = dampAngle(c.yaw, Math.atan2(dx, dz), 8, dt);
    return false;
  }

  private maybeGreet(c: Civ, p: THREE.Vector3, dt: number): void {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < 6) c.yaw = dampAngle(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 2, dt);
    if (d < 3.6 && this.time - c.greetAt > 45) {
      c.greetAt = this.time;
      c.anim.emote = this.rand() < 0.5 ? 0 : 1;
      c.anim.emoteT = 0;
      this.say(c, 'greet', 1, 30);
    }
  }

  private say(c: Civ, key: BarkKey, priority: number, cooldown: number): void {
    this.host.bark(key, new THREE.Vector3(c.x, this.host.groundAt(c.x, c.z) + 2.1, c.z), c.voice, `civ-${c.id}`, priority, cooldown);
  }

  /** Run for the nearest doorway and stay indoors until it is safe. */
  private hideNear(c: Civ): void {
    const doors = this.city!.doors;
    if (!doors.length) return;
    let best = doors[0], bd = Infinity;
    for (const d of doors) {
      const dd = Math.hypot(d.x - c.x, d.z - c.z);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    c.state = 'flee';
    c.spot = null;
    c.door = { x: best.x, z: best.z };
    c.t = 30;
  }

  private reappear(c: Civ): void {
    if (c.home) {
      c.x = c.home.x;
      c.z = c.home.z;
      c.yaw = c.home.yaw;
      c.state = 'merchant';
      c.door = null;
      return;
    }
    const doors = this.city!.doors;
    const d = doors.length ? doors[Math.floor(this.rand() * doors.length)] : null;
    if (d) {
      c.x = d.x + Math.sin(d.yaw) * 2.5;
      c.z = d.z + Math.cos(d.yaw) * 2.5;
    }
    c.state = 'walk';
    c.door = null;
    c.node = nearestNode(this.city!.nodes, c.x, c.z);
    c.target = c.node;
    c.anim.emote = -1;
  }

  // --- Rescue raids ----------------------------------------------------------------------------

  /** Make the next raid come within `s` seconds (story steps). */
  hurryRaid(s: number): void {
    if (!this.raiding) this.raidCool = Math.min(this.raidCool, s);
  }

  /** Hire `n` townsfolk near the player to walk with them for `seconds` (crowd blending anywhere). Returns how many came. */
  hire(n: number, seconds: number): number {
    const p = this.host.playerPos();
    const pool = this.civs.filter((c) => !c.home && (c.state === 'walk' || c.state === 'idle')).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, n);
    for (const c of pool) {
      c.state = 'escort';
      c.t = seconds;
      c.spot = null;
      c.pose = -1;
    }
    if (pool[0]) this.say(pool[0], 'greet', 2, 5);
    return pool.length;
  }

  get escorts(): number {
    return this.civs.filter((c) => c.state === 'escort').length;
  }

  /** Begin a raid (also used by the story). Returns false when one cannot start. */
  startRaid(): boolean {
    const city = this.city;
    if (!city || this.raiding || !this.host.authority) return false;
    const RR = Math.round(city.def.r * 0.58);
    const nodes = cageNodes(city.nodes, city.def.x, city.def.z, RR, RAID.cages, this.rand);
    if (!this.buildRaid(nodes, true)) {
      this.raidCool = 60;
      return false;
    }
    this.host.send({ k: 'raid', s: 'start', n: nodes });
    return true;
  }

  /** Cages (and, on the host, their guards) at these street nodes. */
  private buildRaid(nodes: number[], guards: boolean): boolean {
    const city = this.city!;
    const free = this.civs.filter((c) => !c.home && c.state !== 'caged');
    for (const n of nodes) {
      const [x, z] = city.nodes[n];
      const cage = this.buildCage(n, x, z);
      const k = this.rand() < 0.5 ? 1 : 2;
      for (let i = 0; i < k && free.length; i++) {
        const c = free.splice(Math.floor(this.rand() * free.length), 1)[0];
        c.state = 'caged';
        c.cage = cage;
        c.door = null;
        c.spot = null;
        c.x = x + (i - (k - 1) / 2) * 0.8;
        c.z = z;
        c.yaw = this.rand() * Math.PI * 2;
        cage.captives.push(c);
      }
      for (let g = 0; guards && g < RAID.guards; g++) {
        const a = this.rand() * Math.PI * 2;
        const id = this.host.spawn(g === 0 && this.rand() < 0.35 ? EnemyKind.Brute : EnemyKind.Grunt, x + Math.sin(a) * 4.5, z + Math.cos(a) * 4.5);
        if (id !== null) cage.guards.push(id);
      }
      this.cages.push(cage);
    }
    if (!this.cages.length) return false;
    this.raidT = RAID.time;
    this.host.banner('THE CITY IS UNDER ATTACK', `Break the cages in ${city.def.name} before the raiders carry the townsfolk off`);
    this.host.raidCue('start');
    return true;
  }

  private buildCage(node: number, x: number, z: number): Cage {
    const y = this.host.groundAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const W = 2.4, H = 2.3;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.18, W + 0.2), this.cageFloor);
    floor.position.y = 0.09;
    const top = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.14, W + 0.2), this.cageMat);
    top.position.y = H;
    g.add(floor, top);
    const bar = new THREE.CylinderGeometry(0.04, 0.04, H, 5);
    const n = 7;
    for (let side = 0; side < 3; side++) {
      for (let i = 0; i <= n; i++) {
        const t = -W / 2 + (i / n) * W;
        const b = new THREE.Mesh(bar, this.cageMat);
        b.position.set(side === 0 ? t : side === 1 ? -W / 2 : W / 2, H / 2, side === 0 ? -W / 2 : t);
        g.add(b);
      }
    }
    // Hinged front door (swings open when freed).
    const door = new THREE.Group();
    door.position.set(-W / 2, 0, W / 2);
    for (let i = 0; i <= n; i++) {
      const b = new THREE.Mesh(bar, this.cageMat);
      b.position.set((i / n) * W, H / 2, 0);
      door.add(b);
    }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.12), toon(0xb08a2a));
    lock.position.set(W - 0.1, H * 0.5, 0.06);
    door.add(lock);
    g.add(door);
    // A pale gold column so cages read from across the city.
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 30, 10, 1, true), this.glow);
    beam.position.y = 15;
    g.add(beam);
    this.group.add(g);
    return { node, x, z, group: g, door, beam, captives: [], guards: [], freed: false, hold: 0 };
  }

  private updateRaid(dt: number, p: THREE.Vector3): void {
    if (!this.raiding) return;
    this.raidT -= dt;
    for (const cage of this.cages) {
      cage.beam.visible = !cage.freed;
      if (!cage.freed && Math.hypot(p.x - cage.x, p.z - cage.z) > RAID.reach + 0.5) cage.hold = Math.max(0, cage.hold - dt * 2);
    }
    if (this.cagesLeft === 0) this.endRaid(true);
    // Partners wait for the host's verdict (with a little grace if it never comes).
    else if (this.raidT <= (this.host.authority ? 0 : -5)) this.endRaid(false);
  }

  /** Hold E at a cage to break the lock. Returns a HUD prompt or null. */
  interact(dt: number, holding: boolean, key: string): string | null {
    if (!this.raiding) return null;
    const p = this.host.playerPos();
    const cage = this.cages.find((c) => !c.freed && Math.hypot(p.x - c.x, p.z - c.z) < RAID.reach);
    if (!cage) return null;
    if (holding) cage.hold += dt;
    else cage.hold = Math.max(0, cage.hold - dt * 2);
    const pct = Math.min(100, Math.round((cage.hold / RAID.hold) * 100));
    if (cage.hold >= RAID.hold) {
      this.free(cage);
      return null;
    }
    return `<b>[${key}]</b> Hold to break the cage lock${holding ? ` — ${pct}%` : ''}`;
  }

  private free(cage: Cage, remote = false): void {
    if (cage.freed) return;
    cage.freed = true;
    const n = cage.captives.length;
    this.host.raidCue('freed');
    if (!remote) {
      // Whoever broke the lock gets the credit.
      this.host.reward(RAID_XP.perCaptive * n, RAID_SHARDS.perCaptive * n);
      this.host.saved(n);
      this.host.toast(n === 1 ? 'Townsperson freed' : `${n} townsfolk freed`);
      this.host.send({ k: 'raid', s: 'free', i: this.cages.indexOf(cage) });
    }
    cage.captives.forEach((c, i) => {
      c.cage = null;
      if (i === 0) this.say(c, 'thanks', 3, 5);
      c.anim.emote = 1;
      c.anim.emoteT = 0;
      this.hideNear(c);
    });
  }

  private endRaid(won: boolean, silent = false): void {
    if (!this.raiding && !this.cages.length) return;
    if (!silent && this.host.authority) this.host.send({ k: 'raid', s: 'end', won });
    const city = this.city;
    if (!silent && city) {
      if (won) {
        this.host.banner('THE CITY IS SAVED', `Every captive in ${city.def.name} is free`);
        this.host.reward(RAID_XP.finish, RAID_SHARDS.finish);
        this.host.raidCue('won');
      } else {
        this.host.banner('THE RAIDERS ESCAPED', 'The townsfolk will return to the streets in time');
        this.host.raidCue('lost');
      }
    }
    for (const cage of this.cages) {
      for (const c of cage.captives) {
        if (c.state === 'caged') {
          // Carried off: they turn up again later.
          c.state = 'hide';
          c.t = won ? 5 : 90;
          c.cage = null;
        }
      }
      this.group.remove(cage.group);
    }
    this.cages = [];
    this.raidT = 0;
    this.raidCool = RAID.cooldown * (this.host.raidDelayMul?.() ?? 1);
  }

  /** Co-op: a raid event from another player. */
  remote(e: Extract<GameEvent, { k: 'raid' }>): void {
    if (!this.city) return;
    if (e.s === 'start') {
      if (this.raiding) return;
      if (this.buildRaid(e.n.filter((n) => n < this.city!.nodes.length), false)) this.raidCool = RAID.cooldown * (this.host.raidDelayMul?.() ?? 1);
    } else if (e.s === 'free') {
      const cage = this.cages[e.i];
      if (cage) this.free(cage, true);
    } else if (this.raiding) this.endRaid(e.won);
  }

  /** Objective line while a raid runs. */
  objective(): { text: string; target: [number, number] | null } | null {
    if (!this.raiding) return null;
    const p = this.host.playerPos();
    let best: Cage | null = null, bd = Infinity;
    for (const c of this.cages) {
      if (c.freed) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    const m = Math.floor(this.raidT / 60), s = Math.floor(this.raidT % 60);
    return { text: `Free the captives (${this.cages.length - this.cagesLeft}/${this.cages.length}) · ${m}:${String(s).padStart(2, '0')}`, target: best ? [best.x, best.z] : null };
  }

  markers(): MapMarker[] {
    return this.cages.filter((c) => !c.freed).map((c) => ({ kind: 'target' as const, x: c.x, z: c.z, label: 'Captives' }));
  }
}
