import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { ROLE_DEFS, type FactionId, type HumanRole } from '../../shared/factions';
import { FORT, WARLORDS, fortColour, fortGarrison, fortId, fortName, warlordPhase, type WarlordDef } from '../../shared/forts';
import type { ZoneId } from '../../shared/terrain';
import { rallyPoint } from '../../shared/command';
import { AIState, type Yaksha } from '../ai/Yaksha';
import type { Collider } from '../world/Colliders';
import type { MapMarker } from '../ui/MapView';
import { disposeTree } from '../render/dispose';
import { toon } from '../render/Materials';

export interface FortHost {
  readonly authority: boolean;
  /** Free roaming in the campaign (no scene, siege, Warden fight or tutorial). */
  active(): boolean;
  playerPositions(): THREE.Vector3[];
  players(): number;
  /** A sentry (must notice you before it hunts). */
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  dress(e: Yaksha, f: FactionId, role: HumanRole): void;
  despawn(e: Yaksha): void;
  addCollider(c: Collider): void;
  removeCollider(c: Collider): void;
  groundAt(x: number, z: number): number;
  /** The fort was taken (saved with the land's freed camps). */
  taken(id: string): void;
  reward(xp: number, shards: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  sound(kind: 'bell' | 'horn' | 'burn' | 'break' | 'won' | 'roar'): void;
  bark(e: Yaksha, key: 'taunt' | 'squad' | 'alarm'): void;
}

const STAKE_GEO = new THREE.CylinderGeometry(0.17, 0.2, 1, 6);
const TIP_GEO = new THREE.ConeGeometry(0.2, 0.45, 6);
const DOOR_GEO = new THREE.BoxGeometry(FORT.gate / 2, FORT.wall, 0.25);
const POST_GEO = new THREE.CylinderGeometry(0.12, 0.14, 1, 6);
const DECK_GEO = new THREE.CylinderGeometry(1.7, 1.7, 0.22, 8);
const ROOF_GEO = new THREE.ConeGeometry(2.1, 1.3, 8);
const HALL_GEO = new THREE.BoxGeometry(6, 3, 4.5);
const HALL_ROOF_GEO = new THREE.ConeGeometry(4.6, 2, 4);
const BELL_GEO = new THREE.CylinderGeometry(0.25, 0.42, 0.55, 10, 1, true);
const FLAG_GEO = new THREE.PlaneGeometry(1.4, 0.9);
const FIRE_GEO = new THREE.ConeGeometry(0.6, 1.6, 7);
const HORN_GEO = new THREE.ConeGeometry(0.12, 0.7, 8, 1, true);

/**
 * Forts (Phase 10, X4): one per land, beside a road far from the city. A
 * palisade with a gate, two watchtowers with archers who hold their posts,
 * an alarm bell, a garrison and a named warlord. Fire ink burns the gate, a
 * heavy shot breaks it, and the wall can be climbed. If anyone raises the
 * alarm the bell rings and reinforcements march in. The warlord fights in
 * three phases: steady, calling the guard, then enraged. Beat it and its
 * garrison (kneeling and fled count) and the fort is yours for good.
 */
export class Forts {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private def: WarlordDef | null = null;
  private at = new THREE.Vector3();
  private gateYaw = 0;
  private isTaken = false;
  private colliders: Collider[] = [];
  private gateCollider: Collider | null = null;
  private doors: THREE.Mesh[] = [];
  private flag: THREE.Mesh | null = null;
  private fire: THREE.Mesh | null = null;
  private burning = -1;
  /** How far a militia's battering has got with the gate (X10), 0..1. */
  private battered = 0;
  private garrison: Yaksha[] = [];
  private lord: Yaksha | null = null;
  /** Who is left (put away and brought back out keeps the same people). */
  private roles: HumanRole[] = [];
  private lordHp = 1;
  private lordPhase = 0;
  private alarmT = -1;
  private reinforced = false;
  /** A co-op raid's plan (X10): how wary the garrison is. */
  private watch = 1;
  private introduced = false;
  private time = 0;
  private readonly flagMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });

  constructor(private readonly host: FortHost) {}

  /** The fort's id (saved when taken). */
  get id(): string | null {
    return this.zone === null || !this.def ? null : fortId(this.zone);
  }

  get taken(): boolean {
    return this.isTaken;
  }

  get warlord(): Yaksha | null {
    return this.lord;
  }

  get members(): Yaksha[] {
    return this.garrison.filter((e) => e.alive);
  }

  get gateOpen(): boolean {
    return this.gateCollider === null;
  }

  /** The bell has rung (X10: a silent plan is blown). */
  get alarmed(): boolean {
    return this.alarmT >= 0;
  }

  /** A loud plan (X10): the powder charge blows the gate and the whole garrison is roused. */
  blowGate(): void {
    if (!this.def || this.isTaken) return;
    if (!this.gateOpen) this.openGate(true);
    for (const e of [...this.garrison, ...(this.lord ? [this.lord] : [])]) {
      if (!e.alive) continue;
      e.aware = true;
      e.alert = 1;
    }
  }

  /** A loud plan cuts the road behind the fort: no reinforcements this time (X10). */
  cutRoad(): void {
    this.reinforced = true;
  }

  /** A silent plan at the change of the watch: the garrison notices more slowly (1 = as usual). */
  setWatch(mul: number): void {
    this.watch = mul;
  }

  /** The rally point and its war horn, outside the gate of a fort still held (X10). */
  get rally(): { x: number; z: number; yaw: number } | null {
    return this.def && !this.isTaken ? rallyPoint(this.at.x, this.at.z, this.gateYaw) : null;
  }

  /** Just outside the gate while it still stands (where a militia batters it). */
  get gateSpot(): THREE.Vector3 | null {
    if (!this.def || this.isTaken || this.gateOpen) return null;
    const r = FORT.radius + 1;
    return new THREE.Vector3(this.at.x + Math.sin(this.gateYaw) * r, this.at.y, this.at.z + Math.cos(this.gateYaw) * r);
  }

  /** A militia heaves at the gate (X10): it gives way once the share reaches one. */
  batter(share: number): void {
    if (!this.gateSpot) return;
    if (this.battered === 0) this.host.toast('The militia batters the gate');
    this.battered += share;
    if (this.battered >= 1) {
      this.openGate(false);
      this.host.sound('break');
      this.host.toast('The militia breaks the gate');
    }
  }

  /** Where it stands (null in a land without a fort). */
  get position(): THREE.Vector3 | null {
    return this.def ? this.at : null;
  }

  /** Load the land's fort where the world sited it (X4). */
  load(zone: ZoneId, taken: boolean, spot: { x: number; z: number; yaw: number } | null): void {
    this.clear();
    this.zone = zone;
    const def = WARLORDS[zone];
    if (!spot) return;
    if (!def || !spot) return;
    this.def = def;
    this.at.set(spot.x, this.host.groundAt(spot.x, spot.z), spot.z);
    // The gate faces back toward the road it was set back from.
    this.gateYaw = Math.atan2(-Math.cos(spot.yaw), Math.sin(spot.yaw));
    this.isTaken = taken;
    this.build();
    if (taken) this.openGate(false);
  }

  clear(): void {
    for (const e of this.garrison) if (e.alive) this.host.despawn(e);
    this.garrison = [];
    this.lord = null;
    for (const c of this.colliders) this.host.removeCollider(c);
    this.colliders = [];
    this.gateCollider = null;
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    this.doors = [];
    this.flag = this.fire = null;
    this.def = null;
    this.zone = null;
    this.roles = [];
    this.lordHp = 1;
    this.lordPhase = 0;
    this.alarmT = -1;
    this.reinforced = this.introduced = false;
    this.burning = -1;
    this.battered = 0;
  }

  private build(): void {
    const g = new THREE.Group();
    g.position.copy(this.at);
    const wood = toon(0x6a4a2a), dark = toon(0x4a3222);
    // The palisade: a ring of sharpened stakes, one draw call, with a gap for the gate.
    const gateHalf = Math.asin(FORT.gate / 2 / FORT.radius);
    const stakes = new THREE.InstancedMesh(STAKE_GEO, wood, FORT.stakes);
    const tips = new THREE.InstancedMesh(TIP_GEO, dark, FORT.stakes);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < FORT.stakes; i++) {
      const a = (i / FORT.stakes) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - this.gateYaw), Math.cos(a - this.gateYaw))) < gateHalf + 0.02) continue;
      const x = Math.sin(a) * FORT.radius, z = Math.cos(a) * FORT.radius;
      const y0 = this.host.groundAt(this.at.x + x, this.at.z + z) - this.at.y;
      const h = FORT.wall * (0.9 + ((i * 7919) % 13) / 60);
      m.compose(p.set(x, y0 + h / 2 - 0.3, z), q.identity(), sc.set(1, h + 0.6, 1));
      stakes.setMatrixAt(n, m);
      m.compose(p.set(x, y0 + h + 0.5, z), q.identity(), sc.set(1, 1, 1));
      tips.setMatrixAt(n, m);
      n++;
    }
    stakes.count = tips.count = n;
    stakes.castShadow = true;
    g.add(stakes, tips);
    // The wall's colliders: straight segments round the ring, none across the gate.
    for (let i = 0; i < FORT.segments; i++) {
      const a = ((i + 0.5) / FORT.segments) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - this.gateYaw), Math.cos(a - this.gateYaw))) < gateHalf + Math.PI / FORT.segments) continue;
      const half = Math.sin(Math.PI / FORT.segments) * FORT.radius;
      const c: Collider = { kind: 'box', x: this.at.x + Math.sin(a) * FORT.radius, z: this.at.z + Math.cos(a) * FORT.radius, hx: half + 0.15, hz: 0.3, yaw: a, y0: this.at.y - 3, y1: this.at.y + FORT.wall };
      this.addCollider(c);
    }
    // The gate: two doors across the gap.
    const gx = Math.sin(this.gateYaw) * FORT.radius, gz = Math.cos(this.gateYaw) * FORT.radius;
    for (const side of [-1, 1]) {
      const d = new THREE.Mesh(DOOR_GEO, wood);
      const rx = Math.cos(this.gateYaw) * side * FORT.gate / 4, rz = -Math.sin(this.gateYaw) * side * FORT.gate / 4;
      d.position.set(gx + rx, FORT.wall / 2, gz + rz);
      d.rotation.y = this.gateYaw;
      d.castShadow = true;
      g.add(d);
      this.doors.push(d);
    }
    this.gateCollider = { kind: 'box', x: this.at.x + gx, z: this.at.z + gz, hx: FORT.gate / 2 + 0.3, hz: 0.35, yaw: this.gateYaw, y0: this.at.y - 3, y1: this.at.y + FORT.wall };
    this.addCollider(this.gateCollider);
    this.fire = new THREE.Mesh(FIRE_GEO, new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85 }));
    this.fire.position.set(gx, 1, gz);
    this.fire.visible = false;
    g.add(this.fire);
    // Two watchtowers either side of the yard, and the warlord's hall at the back.
    for (const side of [-1, 1]) {
      const tx = Math.cos(this.gateYaw) * side * FORT.tower, tz = -Math.sin(this.gateYaw) * side * FORT.tower;
      for (const [ox, oz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) {
        const post = new THREE.Mesh(POST_GEO, wood);
        post.scale.y = FORT.towerTop + 1.6;
        post.position.set(tx + ox, (FORT.towerTop + 1.6) / 2, tz + oz);
        g.add(post);
      }
      const deck = new THREE.Mesh(DECK_GEO, dark);
      deck.position.set(tx, FORT.towerTop - 0.11, tz);
      g.add(deck);
      const roof = new THREE.Mesh(ROOF_GEO, dark);
      roof.position.set(tx, FORT.towerTop + 2.3, tz);
      g.add(roof);
      this.addCollider({ kind: 'cyl', x: this.at.x + tx, z: this.at.z + tz, r: 1.7, y0: this.at.y - 2, y1: this.at.y + FORT.towerTop });
    }
    const hx = -Math.sin(this.gateYaw) * (FORT.radius - 5), hz = -Math.cos(this.gateYaw) * (FORT.radius - 5);
    const hall = new THREE.Mesh(HALL_GEO, toon(0x8a6a44));
    hall.position.set(hx, 1.5, hz);
    hall.rotation.y = this.gateYaw;
    hall.castShadow = true;
    const hroof = new THREE.Mesh(HALL_ROOF_GEO, dark);
    hroof.position.set(hx, 4, hz);
    hroof.rotation.y = this.gateYaw + Math.PI / 4;
    hroof.scale.set(1, 1, 0.75);
    g.add(hall, hroof);
    this.addCollider({ kind: 'box', x: this.at.x + hx, z: this.at.z + hz, hx: 3, hz: 2.25, yaw: this.gateYaw, y0: this.at.y - 2, y1: this.at.y + 3 });
    // The alarm bell on a post in the yard, and the flag over the hall.
    const bellPost = new THREE.Mesh(POST_GEO, wood);
    bellPost.scale.y = 3;
    bellPost.position.set(0, 1.5, 0);
    const bell = new THREE.Mesh(BELL_GEO, toon(0xb08a3a));
    bell.position.set(0, 2.7, 0);
    const pole = new THREE.Mesh(POST_GEO, wood);
    pole.scale.y = 3.2;
    pole.position.set(hx, 6.4, hz);
    this.flagMat.color.set(this.isTaken ? '#2a4aa8' : fortColour(this.zone!));
    this.flag = new THREE.Mesh(FLAG_GEO, this.flagMat);
    this.flag.position.set(hx + 0.7, 7.5, hz);
    g.add(bellPost, bell, pole, this.flag);
    this.group.add(g);
    // The war horn on its post at the rally point, while the fort is held against you (X10).
    const r = this.rally;
    if (r) {
      const post = new THREE.Mesh(POST_GEO, dark);
      post.scale.set(1, 1.6, 1);
      post.position.set(r.x, this.host.groundAt(r.x, r.z) + 0.8, r.z);
      const horn = new THREE.Mesh(HORN_GEO, toon(0xd8c8a0));
      horn.position.set(r.x, post.position.y + 0.9, r.z);
      horn.rotation.set(0, r.yaw, Math.PI / 2.4);
      const cord = new THREE.Mesh(POST_GEO, toon(0xa8201e));
      cord.scale.set(0.3, 0.5, 0.3);
      cord.position.set(r.x, post.position.y + 0.55, r.z);
      this.group.add(post, horn, cord);
    }
  }

  private addCollider(c: Collider): void {
    this.host.addCollider(c);
    this.colliders.push(c);
  }

  private openGate(fx: boolean): void {
    if (this.gateCollider) {
      this.host.removeCollider(this.gateCollider);
      this.colliders = this.colliders.filter((c) => c !== this.gateCollider);
      this.gateCollider = null;
    }
    for (const d of this.doors) d.visible = false;
    if (this.fire) this.fire.visible = false;
    if (fx) {
      this.host.sound('break');
      this.host.toast('The gate gives way');
    }
  }

  /** An arrow struck near the gate (the host decides): fire ink burns it, a heavy shot breaks it. */
  onImpact(pos: THREE.Vector3, ink: number): void {
    if (!this.def || this.gateOpen || this.isTaken) return;
    const gx = this.at.x + Math.sin(this.gateYaw) * FORT.radius, gz = this.at.z + Math.cos(this.gateYaw) * FORT.radius;
    if (Math.hypot(pos.x - gx, pos.z - gz) > FORT.gate / 2 + 1.2) return;
    if (ink === 9) this.openGate(true);
    else if (ink === 1 && this.burning < 0) {
      this.burning = 0;
      if (this.fire) this.fire.visible = true;
      this.host.sound('burn');
      this.host.toast('The gate burns');
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (!this.def) return;
    if (this.flag) this.flag.rotation.y = Math.sin(this.time * 1.7) * 0.25;
    if (this.burning >= 0) {
      this.burning += dt;
      if (this.fire) this.fire.scale.set(1, 0.8 + Math.sin(this.time * 12) * 0.2, 1);
      if (this.burning >= FORT.burn) {
        this.burning = -1;
        this.openGate(true);
      }
    }
    if (!this.host.authority || this.isTaken) return;
    const players = this.host.playerPositions();
    const near = Math.min(...players.map((p) => Math.hypot(p.x - this.at.x, p.z - this.at.z)));
    if (!this.garrison.length && !this.lord) {
      if (this.host.active() && near < FORT.near) this.bringOut();
      return;
    }
    // The fallen, the kneeling and the fled are beaten; anyone something else took away comes back later.
    const beaten = (e: Yaksha): boolean => !e.alive || e.routed || e.state === AIState.Yield;
    const lord = this.lord;
    for (const e of this.garrison) e.watchMul = this.watch;
    if (lord) lord.watchMul = this.watch;
    if (lord && !beaten(lord)) this.lordFight(lord, dt);
    const anyAware = this.garrison.some((e) => e.alive && e.aware) || (lord?.alive && lord.aware);
    // Someone raised the alarm: the bell, then reinforcements.
    if (anyAware && this.alarmT < 0) {
      this.alarmT = 0;
      this.host.sound('bell');
      this.host.banner(fortName(this.zone!), 'The fort sounds the alarm!');
      if (this.lord) this.host.bark(this.lord, 'alarm');
    }
    if (this.alarmT >= 0 && !this.reinforced) {
      this.alarmT += dt;
      if (this.alarmT >= FORT.reinforce) {
        this.reinforced = true;
        this.host.sound('horn');
        this.host.toast('Reinforcements march in');
        const gx = this.at.x + Math.sin(this.gateYaw) * (FORT.radius + 6), gz = this.at.z + Math.cos(this.gateYaw) * (FORT.radius + 6);
        for (let i = 0; i < FORT.reinforcements; i++) this.addMember(i % 2 ? 'spear' : 'shield', gx + (i - 1.5) * 1.6, gz, true);
      }
    }
    const lordDone = !lord || beaten(lord) || lord.removed;
    if (lordDone && this.garrison.every((e) => beaten(e) || e.removed)) {
      if (lord?.removed && lord.alive && !lord.fled) return this.putAway();
      this.win();
      return;
    }
    if (near > FORT.far && !anyAware) this.putAway();
  }

  private bringOut(): void {
    if (!this.def) return;
    if (!this.roles.length) this.roles = fortGarrison(this.def.faction, (this.zone ?? 0) * 31 + 7, this.host.players());
    const yard = FORT.radius - 4;
    this.roles.forEach((role, i) => {
      const a = (i / this.roles.length) * Math.PI * 2 + 0.4;
      this.addMember(role, this.at.x + Math.sin(a) * yard * (0.45 + (i % 3) * 0.2), this.at.z + Math.cos(a) * yard * (0.45 + (i % 3) * 0.2), false);
    });
    // An archer on each watchtower, holding the post.
    for (const side of [-1, 1]) {
      const tx = this.at.x + Math.cos(this.gateYaw) * side * FORT.tower, tz = this.at.z - Math.sin(this.gateYaw) * side * FORT.tower;
      const e = this.addMember(this.def.faction === 'mercs' ? 'crossbow' : 'archer', tx, tz, false);
      if (e) {
        e.pos.y = this.at.y + FORT.towerTop;
        e.speedMul = 0;
        e.yaw = this.gateYaw;
      }
    }
    // The warlord, by the hall.
    if (this.lordHp > 0) {
      const hx = this.at.x - Math.sin(this.gateYaw) * (FORT.radius - 9), hz = this.at.z - Math.cos(this.gateYaw) * (FORT.radius - 9);
      const e = this.host.spawn(EnemyKind.Brute, hx, hz);
      if (e) {
        this.host.dress(e, this.def.faction, 'captain');
        e.maxHp *= FORT.warlordHp;
        e.hp = e.maxHp * this.lordHp;
        e.warlord = true;
        e.noTakedown = true;
        e.yaw = this.gateYaw;
        this.lord = e;
        this.lordPhase = warlordPhase(this.lordHp);
        if (this.lordPhase >= 2) this.enrage(e);
      }
    }
  }

  private addMember(role: HumanRole, x: number, z: number, aware: boolean): Yaksha | null {
    const e = this.host.spawn(ROLE_DEFS[role].kind, x, z);
    if (!e) return null;
    this.host.dress(e, this.def!.faction, role);
    if (aware) {
      e.aware = true;
      e.alert = 1;
    }
    this.garrison.push(e);
    return e;
  }

  private lordFight(lord: Yaksha, dt: number): void {
    void dt;
    this.lordHp = lord.hp01;
    if (lord.aware && !this.introduced) {
      this.introduced = true;
      this.host.banner(this.def!.name, this.def!.title);
      this.host.bark(lord, 'taunt');
    }
    const ph = warlordPhase(lord.hp01);
    if (ph <= this.lordPhase) return;
    this.lordPhase = ph;
    if (ph === 1) {
      // Phase two: it calls the guard.
      this.host.toast(`${this.def!.name} · calls the guard!`);
      this.host.sound('horn');
      this.host.bark(lord, 'squad');
      for (let i = 0; i < FORT.calls; i++) {
        const a = (i / FORT.calls) * Math.PI * 2;
        this.addMember(i === 0 ? 'shield' : 'blade', lord.pos.x + Math.sin(a) * 4, lord.pos.z + Math.cos(a) * 4, true);
      }
    } else {
      this.enrage(lord);
      this.host.toast(`${this.def!.name} · is enraged!`);
      this.host.sound('roar');
    }
  }

  private enrage(lord: Yaksha): void {
    lord.speedMul *= FORT.rage.speed;
    lord.dmgMul = FORT.rage.damage;
  }

  private putAway(): void {
    this.roles = this.garrison.filter((e) => e.alive && !e.removed && !e.routed && e.state !== AIState.Yield && e.speedMul > 0).map((e) => roleFromCode(e.humanCode));
    for (const e of this.garrison) if (e.alive && !e.removed) this.host.despawn(e);
    if (this.lord?.alive && !this.lord.removed) this.host.despawn(this.lord);
    this.garrison = [];
    this.lord = null;
    this.alarmT = -1;
    this.reinforced = false;
  }

  private win(): void {
    this.isTaken = true;
    this.garrison = [];
    this.lord = null;
    this.openGate(false);
    this.flagMat.color.set('#2a4aa8');
    this.host.reward(FORT.reward.xp, FORT.reward.shards);
    this.host.banner('Fort taken', `${fortName(this.zone!)} · The fort flies your colours now · +${FORT.reward.shards} ◆`);
    this.host.sound('won');
    this.host.taken(this.id!);
  }

  /** On the map: the fort under its warlord's name, blue once taken. */
  markers(): MapMarker[] {
    if (!this.def || this.zone === null) return [];
    return [{ kind: this.isTaken ? 'camp-blue' : 'camp-red', x: this.at.x, z: this.at.z, label: fortName(this.zone) }];
  }

  /** A taken fort is a place to fast-travel to. */
  travelPoints(): { label: string; x: number; z: number }[] {
    if (!this.def || !this.isTaken || this.zone === null) return [];
    return [{ label: `🏰 ${fortName(this.zone)}`, x: this.at.x, z: this.at.z }];
  }
}

function roleFromCode(code: number): HumanRole {
  const roles = Object.keys(ROLE_DEFS) as HumanRole[];
  return roles[(code - 1) % 16] ?? 'blade';
}
