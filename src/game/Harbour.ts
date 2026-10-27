import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { buildVehicle, type VehicleRig } from '../vehicles/VehicleModels';
import { toon } from '../render/Materials';
import { HARBOUR, boatHp, waterHeading, waveSize } from '../../shared/harbour';
import { GUARD_LOOKS } from '../../shared/villains';
import type { Vehicle } from '../vehicles/Vehicle';
import type { MapMarker } from '../ui/MapView';
import { disposeGeometries } from '../render/dispose';

export interface HarbourHost {
  /** Battles run in the Lanka solo / host campaign only. */
  active(): boolean;
  playerPos(): THREE.Vector3;
  vehicle(): Vehicle | null;
  /** Camera forward (cannon aim). */
  aim(): THREE.Vector3;
  waterAt(x: number, z: number): number | null;
  groundAt(x: number, z: number): number;
  hurt(dmg: number, from: THREE.Vector3): void;
  reward(xp: number, shards: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  sound(kind: 'bell' | 'cannon' | 'splash' | 'boom' | 'sink' | 'won' | 'lost'): void;
  burst(at: THREE.Vector3, big: boolean): void;
  shake(n: number): void;
  /** Lifetime stats: boats sunk and battles won. */
  stat(kind: 'sink' | 'harbour'): void;
}

interface Boat {
  rig: VehicleRig;
  crew: HeroModel;
  anim: AnimInput;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  max: number;
  cool: number;
  /** Seconds since sunk (sinking animation), or -1 while afloat. */
  sunk: number;
  bar: THREE.Mesh;
}

interface Shot {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  /** Player cannonball, or a smuggler's firepot. */
  mine: boolean;
}

/**
 * Galle harbour battles (README §12.7). A bell on the jetty below the fort
 * calls the Red Quill smugglers: three waves of boats row up the river and
 * hurl firepots. Sail the sloop and sink them with the bow ink cannon
 * (draw / fire while aboard).
 */
export class Harbour {
  readonly group = new THREE.Group();
  private boats: Boat[] = [];
  private shots: Shot[] = [];
  private wave = -1;
  private ashore = 0;
  private cool = 0;
  private fireCool = 0;
  private built = false;
  private bellMesh: THREE.Mesh | null = null;
  private readonly ballGeo = new THREE.SphereGeometry(0.2, 10, 8);
  private readonly ballMat = toon(0x111118);
  private readonly potMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e });
  private readonly barGeo = new THREE.PlaneGeometry(1.6, 0.14);
  private readonly barMat = new THREE.MeshBasicMaterial({ color: 0xd8102a, depthTest: false });

  constructor(private readonly host: HarbourHost) {}

  /** Build the jetty and bell (Lanka only). */
  load(lanka: boolean): void {
    this.clear();
    this.built = lanka;
    if (!lanka) return;
    const wood = toon(0x5a3a22), dark = toon(0x3a2616), bronze = toon(0xb0862a);
    const { x, z0, z1 } = HARBOUR.jetty;
    const deckY = (this.host.waterAt(x, z1) ?? this.host.groundAt(x, z1)) + 0.7;
    const len = z1 - z0;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, len), wood);
    deck.position.set(x, deckY, (z0 + z1) / 2);
    this.group.add(deck);
    for (let z = z0 + 1; z <= z1; z += 3) {
      for (const sx of [-1.1, 1.1]) {
        const g = this.host.groundAt(x + sx, z);
        const h = deckY - g + 0.4;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, h, 6), dark);
        post.position.set(x + sx, g + h / 2 - 0.2, z);
        this.group.add(post);
      }
    }
    // The harbour bell on a gallows post at the land end.
    const [bx, bz] = HARBOUR.bell;
    const by = this.host.groundAt(bx, bz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), dark);
    post.position.set(bx + 1.4, by + 1.6, bz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.16), dark);
    arm.position.set(bx + 0.9, by + 3.1, bz);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.46, 12, 1, true), bronze);
    bell.position.set(bx + 0.5, by + 2.75, bz);
    (bell.material as THREE.Material).side = THREE.DoubleSide;
    this.group.add(post, arm, bell);
    this.bellMesh = bell;
  }

  clear(): void {
    this.endBattle(null);
    disposeGeometries(this.group);
    this.group.clear();
    this.built = false;
    this.bellMesh = null;
  }

  get battling(): boolean {
    return this.wave >= 0;
  }

  get boatsLeft(): number {
    return this.boats.filter((b) => b.sunk < 0).length;
  }

  get waveIndex(): number {
    return this.wave;
  }

  /** Start a battle (bell, tests). */
  start(): boolean {
    if (!this.built || this.battling || this.cool > 0 || !this.host.active()) return false;
    this.wave = 0;
    this.ashore = 0;
    this.host.sound('bell');
    this.host.banner('HARBOUR RAID', 'Red Quill smugglers on the river — take the sloop!');
    this.spawnWave();
    return true;
  }

  private spawnWave(): void {
    const n = waveSize(this.wave);
    for (let i = 0; i < n; i++) {
      const [sx, sz] = HARBOUR.spawns[i % HARBOUR.spawns.length];
      const rig = buildVehicle('oruwa', 0x5a0a10);
      this.group.add(rig.root);
      const g = GUARD_LOOKS.cultist;
      const crew = new HeroModel(g.look);
      crew.rig.cullable = true;
      crew.freeze();
      crew.rig.socketL.visible = false;
      crew.root.position.set(0, 0.35, 0.4);
      crew.root.scale.setScalar(0.95);
      rig.body.add(crew.root);
      const bar = new THREE.Mesh(this.barGeo, this.barMat);
      bar.renderOrder = 10;
      this.group.add(bar);
      const hp = boatHp(this.wave);
      this.boats.push({ rig, crew, anim: defaultAnimInput(() => 0), x: sx + (i >= HARBOUR.spawns.length ? 6 : 0), z: sz, yaw: 0, hp, max: hp, cool: 1 + i * 0.7, sunk: -1, bar });
    }
    if (this.wave > 0) this.host.banner(`WAVE ${this.wave + 1}/${HARBOUR.waves}`, `${n} smuggler boats`);
  }

  private endBattle(won: boolean | null): void {
    for (const b of this.boats) {
      this.group.remove(b.rig.root, b.bar);
      b.crew.dispose();
      b.rig.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    for (const s of this.shots) this.group.remove(s.mesh);
    this.boats = [];
    this.shots = [];
    if (this.wave < 0) return;
    this.wave = -1;
    this.cool = HARBOUR.cooldown;
    if (won === true) {
      this.host.sound('won');
      this.host.reward(HARBOUR.reward.xp, HARBOUR.reward.shards);
      this.host.banner('HARBOUR DEFENDED', `+${HARBOUR.reward.shards} ◆ · Galle’s river is safe`);
      this.host.stat('harbour');
    } else if (won === false) {
      this.host.sound('lost');
      this.host.banner('THE SMUGGLERS GOT THROUGH', 'Ring the harbour bell to try again');
    }
  }

  private onSloop(): Vehicle | null {
    const v = this.host.vehicle();
    return v && v.spec.kind === 'sloop' ? v : null;
  }

  /** Bow cannon: fire along the camera aim while sailing the sloop. */
  fire(): boolean {
    const v = this.onSloop();
    if (!v || this.fireCool > 0) return false;
    this.fireCool = HARBOUR.cannon.cooldown;
    const from = v.chassisToWorld([0, 1.3, 2.3], new THREE.Vector3());
    const dir = this.host.aim().clone();
    dir.y = Math.max(dir.y, -0.05) + 0.1;
    dir.normalize();
    // The gunner sets the elevation: lob at the boat nearest your aim (within ~15°).
    const aimYaw = Math.atan2(dir.x, dir.z);
    let best: Boat | null = null, bestA = 0.27;
    for (const b of this.boats) {
      if (b.sunk >= 0 || Math.hypot(b.x - from.x, b.z - from.z) > 70) continue;
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(b.x - from.x, b.z - from.z) - aimYaw), Math.cos(Math.atan2(b.x - from.x, b.z - from.z) - aimYaw)));
      if (da < bestA) {
        bestA = da;
        best = b;
      }
    }
    if (best) {
      const sp = HARBOUR.cannon.speed;
      const d0 = Math.hypot(best.x - from.x, best.z - from.z);
      const t = d0 / sp;
      // Lead the boat and correct for our own speed, then pick the low arc.
      const tx = best.x + Math.sin(best.yaw) * HARBOUR.boatSpeed * t - v.vel.x * t;
      const tz = best.z + Math.cos(best.yaw) * HARBOUR.boatSpeed * t - v.vel.z * t;
      const d = Math.hypot(tx - from.x, tz - from.z);
      const dy = (this.host.waterAt(tx, tz) ?? from.y) + 0.8 - from.y;
      const g = 18, v2 = sp * sp;
      const disc = v2 * v2 - g * (g * d * d + 2 * dy * v2);
      const theta = disc >= 0 ? Math.atan2(v2 - Math.sqrt(disc), g * d) : Math.PI / 4;
      const yaw = Math.atan2(tx - from.x, tz - from.z);
      dir.set(Math.sin(yaw) * Math.cos(theta), Math.sin(theta), Math.cos(yaw) * Math.cos(theta));
    }
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.position.copy(from);
    this.group.add(mesh);
    this.shots.push({ mesh, vel: dir.multiplyScalar(HARBOUR.cannon.speed).add(v.vel.clone().setY(0)), mine: true });
    this.host.sound('cannon');
    this.host.shake(0.12);
    this.host.burst(from, false);
    // Swing the swivel toward the aim.
    const c = v.rig.body.getObjectByName('cannon');
    if (c) c.rotation.y = Math.atan2(dir.x, dir.z) - v.yaw;
    return true;
  }

  update(dt: number): void {
    this.cool = Math.max(0, this.cool - dt);
    this.fireCool = Math.max(0, this.fireCool - dt);
    if (this.bellMesh) this.bellMesh.rotation.z = this.battling ? Math.sin(performance.now() / 160) * 0.25 : 0;
    if (!this.battling) return;
    if (!this.host.active()) {
      this.endBattle(null);
      return;
    }
    const p = this.host.playerPos();
    const sloop = this.onSloop();
    // Wander off and the smugglers slip past.
    this.ashore = sloop ? 0 : this.ashore + dt;
    if (this.ashore > HARBOUR.ashore) {
      this.endBattle(false);
      return;
    }
    const wet = (x: number, z: number): boolean => this.host.waterAt(x, z) !== null;
    for (const b of this.boats) {
      const wy = this.host.waterAt(b.x, b.z) ?? this.host.groundAt(b.x, b.z);
      if (b.sunk >= 0) {
        b.sunk += dt;
        b.rig.root.position.set(b.x, wy - b.sunk * 0.9, b.z);
        b.rig.body.rotation.z = Math.min(1.2, b.sunk * 0.8);
        b.bar.visible = false;
        continue;
      }
      // Row toward the player but keep a throwing distance; circle when close.
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      const gx = d > 16 ? p.x : b.x + (b.x - p.x) * 0.2 + Math.cos(b.yaw) * 6;
      const gz = d > 16 ? p.z : b.z + (b.z - p.z) * 0.2 - Math.sin(b.yaw) * 6;
      const head = waterHeading(b.x, b.z, gx, gz, 4, wet);
      if (head !== null) {
        b.yaw += Math.atan2(Math.sin(head - b.yaw), Math.cos(head - b.yaw)) * Math.min(1, dt * 2);
        const nx = b.x + Math.sin(b.yaw) * HARBOUR.boatSpeed * dt, nz = b.z + Math.cos(b.yaw) * HARBOUR.boatSpeed * dt;
        if (wet(nx, nz)) {
          b.x = nx;
          b.z = nz;
        }
      }
      b.rig.root.position.set(b.x, wy, b.z);
      b.rig.root.rotation.y = b.yaw;
      b.rig.body.rotation.z = Math.sin(performance.now() / 700 + b.x) * 0.05;
      b.bar.position.set(b.x, wy + 3, b.z);
      b.bar.scale.x = Math.max(0.02, b.hp / b.max);
      b.bar.quaternion.copy(this.cameraQuat);
      // Firepots when in range.
      b.cool -= dt;
      if (d < HARBOUR.pot.range && b.cool <= 0) {
        b.cool = HARBOUR.pot.cooldown * (0.8 + Math.random() * 0.4);
        this.throwPot(b, p);
      }
      b.anim.dt = dt;
      b.anim.speed = 0;
      b.anim.emote = -1;
      b.crew.update(b.anim, new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), false);
    }
    this.updateShots(dt, p);
    // Wave over?
    if (this.boats.every((b) => b.sunk > 2.5)) {
      if (this.wave + 1 >= HARBOUR.waves) this.endBattle(true);
      else {
        for (const b of this.boats) {
          this.group.remove(b.rig.root, b.bar);
          b.crew.dispose();
        }
        this.boats = [];
        this.wave++;
        this.spawnWave();
      }
    }
  }

  /** Billboard health bars face the camera; set by the game each frame. */
  cameraQuat = new THREE.Quaternion();

  private throwPot(b: Boat, p: THREE.Vector3): void {
    const from = new THREE.Vector3(b.x, (this.host.waterAt(b.x, b.z) ?? 0) + 1.8, b.z);
    const T = HARBOUR.pot.flight;
    // Lead the target a little and lob it so it lands in T seconds.
    const v = this.host.vehicle();
    const tx = p.x + (v ? v.vel.x * T * 0.6 : 0), tz = p.z + (v ? v.vel.z * T * 0.6 : 0);
    const ty = this.host.waterAt(tx, tz) ?? p.y;
    const vel = new THREE.Vector3((tx - from.x) / T, (ty - from.y) / T + 0.5 * 18 * T, (tz - from.z) / T);
    const mesh = new THREE.Mesh(this.ballGeo, this.potMat);
    mesh.scale.setScalar(1.2);
    mesh.position.copy(from);
    this.group.add(mesh);
    this.shots.push({ mesh, vel, mine: false });
  }

  private updateShots(dt: number, p: THREE.Vector3): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      const at = s.mesh.position;
      const surface = this.host.waterAt(at.x, at.z) ?? this.host.groundAt(at.x, at.z);
      let hit = at.y <= surface;
      if (s.mine) {
        for (const b of this.boats) {
          if (b.sunk >= 0) continue;
          const by = (this.host.waterAt(b.x, b.z) ?? 0) + 0.8;
          if (Math.hypot(at.x - b.x, at.z - b.z) < 1.9 && Math.abs(at.y - by) < 1.6) {
            hit = true;
            this.damageBoat(b, HARBOUR.cannon.damage);
          }
        }
      } else if (Math.hypot(at.x - p.x, at.z - p.z) < 1.4 && Math.abs(at.y - p.y - 1) < 1.4) hit = true;
      if (!hit) continue;
      this.group.remove(s.mesh);
      this.shots.splice(i, 1);
      if (s.mine) {
        this.host.sound(at.y <= surface + 0.1 ? 'splash' : 'boom');
        this.host.burst(at, true);
        for (const b of this.boats) if (b.sunk < 0 && Math.hypot(at.x - b.x, at.z - b.z) < HARBOUR.cannon.splash) this.damageBoat(b, HARBOUR.cannon.splashDamage);
      } else {
        this.host.sound('boom');
        this.host.burst(at, true);
        if (Math.hypot(at.x - p.x, at.z - p.z) < HARBOUR.pot.splash) this.host.hurt(HARBOUR.pot.damage, at.clone());
      }
    }
  }

  private damageBoat(b: Boat, n: number): void {
    if (b.sunk >= 0) return;
    b.hp -= n;
    if (b.hp > 0) return;
    b.sunk = 0;
    this.host.sound('sink');
    this.host.reward(60, HARBOUR.reward.perBoat);
    this.host.stat('sink');
    this.host.shake(0.2);
  }

  /** Sink every boat in the current wave (tests). */
  sinkAll(): void {
    for (const b of this.boats) this.damageBoat(b, 9999);
  }

  /** Bell prompt on the jetty. */
  interact(pressed: boolean, key: string): string | null {
    if (!this.built || this.battling || this.host.vehicle()) return null;
    const p = this.host.playerPos();
    const [bx, bz] = HARBOUR.bell;
    if (Math.hypot(p.x - bx, p.z - bz) > 2.6) return null;
    if (this.cool > 0) return `The harbour is quiet · ${Math.ceil(this.cool)} s`;
    if (pressed) {
      this.start();
      return null;
    }
    return `<b>[${key}]</b> Ring the harbour bell (smuggler raid)`;
  }

  objective(): { text: string; target: [number, number] | null } | null {
    if (!this.battling) return null;
    if (!this.onSloop()) return { text: `Board the harbour sloop! · ${Math.ceil(HARBOUR.ashore - this.ashore)} s`, target: [HARBOUR.jetty.x + 3, HARBOUR.jetty.z1 + 6] };
    const left = this.boatsLeft;
    const near = this.boats.find((b) => b.sunk < 0);
    return { text: `Defend Galle harbour · wave ${this.wave + 1}/${HARBOUR.waves} · boats left: ${left}`, target: near ? [near.x, near.z] : null };
  }

  markers(): MapMarker[] {
    const out: MapMarker[] = this.boats.filter((b) => b.sunk < 0).map((b) => ({ kind: 'target' as const, x: b.x, z: b.z, label: 'Smugglers' }));
    if (this.built && !this.battling) out.push({ kind: 'giver', x: HARBOUR.bell[0], z: HARBOUR.bell[1], label: 'Harbour bell' });
    return out;
  }
}
