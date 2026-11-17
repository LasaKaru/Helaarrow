import * as THREE from 'three';
import { deathStyle } from '../../shared/feel';
import { SCRIBES_TEST, UNBOUND_ECHOES, phaseFor, remixSpawn, spawnSeed } from '../../shared/remix';
import { BossDirector, Hazards } from './Boss';
import { MARK_TIME, react, type ReactionDef } from '../../shared/reactions';
import { curseEffects } from '../../shared/modifiers';
import { MASKS, packMask, unpackMask } from '../../shared/masks';
import { FAMILY_TUNING as FT, familyFor } from '../../shared/families';
import { Yaksha, AIState } from './Yaksha';
import { EnemyKind, ENEMIES } from '../../shared/rules';
import { MORALE, MORALE_BASE, QUESTION, TORCH, broken, moraleAfter, moraleRally, torchLit, yields } from '../../shared/morale';
import { ROLE_DEFS, ROLE_TUNING as RT, fromFront, humanLook, packHuman, roleWeapon, unpackHuman, type FactionId, type HumanRole } from '../../shared/factions';
import { terrainHeight, PLAY_RADIUS, ZoneId } from '../../shared/terrain';
import type { EnemyRow } from '../../shared/protocol';
import type { GameContext, TargetInfo } from '../game/context';
import { segmentCapsule, segmentSphere, clamp, damp } from '../core/math';
import { ALARM_RADIUS, ALERT_DECAY, LOSE_TIME, SIGHT_RANGE, SPRINT_HEAR, detectRate, facingCos } from '../../shared/stealth';
import { toon } from '../render/Materials';
import { hypot } from '../../shared/fastmath';
import { phaseOf, weakPointFor } from '../../shared/setpiece';
import { PACK_READY, REGROUP_HEAL, RETREAT_TIME, assignSlots, coverScore, doctrineFor, factionDoctrine, flankSlots, leadAim, shouldRetreat, type Doctrine } from '../../shared/squad';

export interface DeathInfo {
  enemy: Yaksha;
  by: string;
}

interface Rock {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  authoritative: boolean;
  /** Landing-zone marker on the ground. */
  marker: THREE.Mesh | null;
  /** A rival's arrow (F31): flies flat and fast, points along its path, hits for this much. */
  arrow?: number;
  flight: number;
  age: number;
  /** A fire pot (X2): bursts into burning ground. */
  fire?: boolean;
  /** W4: a grenadier's bomb or a cannonball, bursting where it lands. */
  blast?: 'bomb' | 'shell';
}

/** Burning ground from a fire pot (X2). */
interface Fire {
  pos: THREE.Vector3;
  t: number;
  tick: number;
  mesh: THREE.Mesh;
  authoritative: boolean;
}

/** Temporary ink wall segment that blocks Yakshas. */
export interface InkWall {
  a: THREE.Vector3;
  b: THREE.Vector3;
  until: number;
}

export interface FlowerZone {
  pos: THREE.Vector3;
  radius: number;
  until: number;
}

const MAX_ATTACKERS = 2;
const ZERO = new THREE.Vector3();

/**
 * Owns every Yaksha. On the authority it runs the AI (README §11.2): target
 * selection, crowd separation, attack tokens so only a couple of enemies
 * swing at one player at a time, melee arcs, brute slams, thrower lobs,
 * burning, rooting, tethers and death. On other clients it mirrors
 * snapshots with interpolation.
 */
export class EnemyManager {
  readonly enemies = new Map<number, Yaksha>();
  private nextId = 1;
  private readonly tokens = new Map<string, Set<number>>();
  private readonly rocks: Rock[] = [];
  private readonly markerGeo = new THREE.RingGeometry(0.55, 1, 32).rotateX(-Math.PI / 2);
  private readonly markerMat = new THREE.MeshBasicMaterial({ color: 0xe0102f, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  private readonly rockGeo = new THREE.DodecahedronGeometry(0.22, 0);
  private readonly rockMat = toon(0x9a9890);
  private readonly arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5).rotateX(Math.PI / 2);
  private readonly arrowMat = toon(0xb5121b);
  private readonly potMat = toon(0x8a4a2a);
  /** W4: a powder bomb and a cannonball. */
  private readonly bombMat = toon(0x1a1a1e);
  private readonly camAt = new THREE.Vector3();
  private readonly fires: Fire[] = [];
  private hornAt = -99;
  /** Poison ticking on players from curupira bites (X5). */
  private readonly poison: { id: string; left: number; t: number; from: THREE.Vector3 }[] = [];
  private readonly fireGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  private readonly fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  readonly zones: FlowerZone[] = [];
  /** Weather modifiers (README §8.4): burn decay rate and mist sight radius. */
  static weather = { burnDecay: 1, sight: Infinity, wet: false };
  /** Assist (F49): detection builds this many times slower. */
  static stealthLeniency = 1;
  /** Host hero skill bonuses on marks and reactions (README §5.7). */
  static skill = { markTime: 0, reactionDamage: 1 };
  /** Endless Siege curse effects (README §6.4), set by the game from the siege. */
  static curse = curseEffects([]);
  /** New Game+ cycle of the campaign being played (F21). */
  static ngPlus = 0;
  /** Ascension (G16): health, Warden health, speed and extra mask chance. */
  static asc = { hp: 1, wardenHp: 1, speed: 1, mask: 0 };
  /** The Scribe's Test (L2): Yakshas have more health. */
  static scribe = false;
  /** New Game+ remix (L2): spawns seen at each spot this cycle (keeps the remix the same on a retry). */
  private readonly remixSeen = new Map<string, number>();
  private remixing = false;
  readonly walls: InkWall[] = [];
  onDeath: (d: DeathInfo) => void = () => undefined;
  onRemoved: (e: Yaksha) => void = () => undefined;

  constructor(private readonly ctx: GameContext) {
    this.hazards = new Hazards(ctx);
  }

  readonly hazards: Hazards;
  private frame = 0;
  /** Warden brain (authority only, while a Warden lives). */
  boss: BossDirector | null = null;
  zoneId: ZoneId = ZoneId.Meadows;
  /** Whose Warden moves the next boss uses (the Warden Gauntlet redraws other zones' Wardens). */
  bossZone: ZoneId | null = null;
  /** Chance a new grunt/brute/thrower wears a Sanni mask. */
  maskChance = 0.22;
  /** Called when a mask shatters (for HUD feedback). */
  onMaskBreak: (e: Yaksha) => void = () => undefined;
  /** An ink reaction went off (authority): visuals, network and the combo meter. */
  onReaction: (r: ReactionDef, at: THREE.Vector3, by: string) => void = () => undefined;
  onBossPhase: (phase: number, boss: Yaksha) => void = () => undefined;
  /** The Warden kneels for the finishing blow, rises again, or is finished (D2). */
  onBossEvent: (kind: 'kneel' | 'rise' | 'finale', boss: Yaksha) => void = () => undefined;

  private makeBoss(e: Yaksha): void {
    this.boss = new BossDirector(this.ctx, this.hazards, this.bossZone ?? this.zoneId, (p, b) => this.onBossPhase(p, b), EnemyManager.ngPlus);
    this.boss.onEvent = (k, b) => this.onBossEvent(k, b);
    this.boss.phase = phaseFor(e.hp01, EnemyManager.ngPlus);
    // Ink Unbound (L2): the fourth phase spills two ink echoes of the Warden.
    this.boss.onUnbound = (b) => {
      for (let i = 0; i < UNBOUND_ECHOES; i++) {
        const a = (i / UNBOUND_ECHOES) * Math.PI * 2 + 0.6;
        const echo = this.spawn(EnemyKind.Brute, b.pos.x + Math.sin(a) * 6, b.pos.z + Math.cos(a) * 6, b.siteId);
        echo.maxHp *= 0.6;
        echo.hp = echo.maxHp;
      }
    };
  }

  spawn(kind: EnemyKind, x: number, z: number, siteId = -1, mask?: number): Yaksha {
    // New Game+ remix (L2): a different kind, from a nearby spot, sometimes with an escort.
    let escorts: { kind: EnemyKind; dx: number; dz: number }[] = [];
    if (this.ctx.isAuthority && EnemyManager.ngPlus > 0 && kind !== EnemyKind.Warden && !this.remixing) {
      const key = `${Math.round(x / 4)},${Math.round(z / 4)}`;
      const n = this.remixSeen.get(key) ?? 0;
      this.remixSeen.set(key, n + 1);
      if (this.remixSeen.size > 4000) this.remixSeen.clear();
      const r = remixSpawn(kind, EnemyManager.ngPlus, spawnSeed(EnemyManager.ngPlus, x, z, n));
      kind = r.kind;
      escorts = r.escorts;
      const nx = x + r.dx, nz = z + r.dz;
      // Only onto ground fit to stand on: not up a cliff, into a wall or under water.
      const ok = Math.abs(terrainHeight(nx, nz) - terrainHeight(x, z)) < 2.5 && !this.ctx.world.colliders.pointInside(new THREE.Vector3(nx, terrainHeight(nx, nz) + 1, nz));
      if (ok) {
        x = nx;
        z = nz;
      }
    }
    const e = new Yaksha(this.nextId++, kind, this.ctx.scene, familyFor(this.zoneId));
    e.pos.set(x, terrainHeight(x, z), z);
    e.siteId = siteId;
    e.yaw = Math.random() * Math.PI * 2;
    e.setState(AIState.Spawn);
    this.enemies.set(e.id, e);
    if (kind === EnemyKind.Warden && this.ctx.isAuthority) this.makeBoss(e);
    // Divs are giants: more of them to cut through (X5).
    if (e.family?.trait === 'colossal' && kind !== EnemyKind.Warden) {
      e.maxHp *= FT.colossal;
      e.hp = e.maxHp;
    }
    else if (mask !== undefined) e.setMask(mask);
    // Eastern families (F26) are their own demons: no Sanni masks unless a curse or a champion says so.
    else if (this.ctx.isAuthority && (EnemyManager.curse.allMasked || (!e.family && Math.random() < this.maskChance + EnemyManager.asc.mask))) e.setMask(Math.floor(Math.random() * MASKS.length));
    // New Game+ (F21): every cycle adds health (a little less for the Wardens, whose fights are long already).
    if (this.ctx.isAuthority && EnemyManager.ngPlus > 0) {
      e.maxHp *= 1 + (kind === EnemyKind.Warden ? 0.35 : 0.5) * EnemyManager.ngPlus;
      e.hp = e.maxHp;
    }
    if (this.ctx.isAuthority && EnemyManager.scribe && EnemyManager.ngPlus > 0) {
      e.maxHp *= SCRIBES_TEST.enemyHp;
      e.hp = e.maxHp;
    }
    if (escorts.length) {
      this.remixing = true;
      try {
        for (const es of escorts) this.spawn(es.kind, e.pos.x + es.dx, e.pos.z + es.dz, siteId);
      } finally {
        this.remixing = false;
      }
    }
    if (this.ctx.isAuthority && (EnemyManager.asc.hp !== 1 || EnemyManager.asc.wardenHp !== 1)) {
      e.maxHp *= kind === EnemyKind.Warden ? EnemyManager.asc.wardenHp : EnemyManager.asc.hp;
      e.hp = e.maxHp;
      e.speedMul *= EnemyManager.asc.speed;
    }
    if (this.ctx.isAuthority && kind !== EnemyKind.Warden && EnemyManager.curse.hp !== 1) {
      e.maxHp *= EnemyManager.curse.hp;
      e.hp = e.maxHp;
    }
    return e;
  }

  /**
   * Dress an enemy as a member of a faction (X1): a human body in the faction's clothes for this land,
   * the role's health, pace and weapon, flat arrows for archers and crossbowmen. People wear no Sanni
   * masks and have none of a land's Yaksha family powers.
   */
  makeHuman(e: Yaksha, faction: FactionId, role: HumanRole): void {
    this.dressHuman(e, packHuman(faction, role));
    const rd = ROLE_DEFS[role];
    e.maxHp *= rd.hp;
    e.hp = e.maxHp;
    e.speedMul *= rd.speed;
    if (rd.shot && role !== 'fire') e.archer = { damage: rd.shot };
    if (role === 'shield') e.shieldHp = RT.shield.hp;
    if (role === 'brute') {
      e.shieldHp = RT.brute.shieldHp;
      e.dmgMul = RT.brute.hits;
    }
    if (role === 'crossbow') e.paviseHp = RT.crossbow.paviseHp;
    e.morale = e.moraleBase = MORALE_BASE[faction];
    e.dodgeT = Math.random() * RT.archer.dodgeEvery;
    e.callT = RT.captain.callEvery * Math.random();
  }

  /** The body only (clients mirroring the host draw it from the code). */
  private dressHuman(e: Yaksha, code: number): void {
    const h = unpackHuman(code);
    if (!h || e.isHuman) return;
    e.humanCode = code;
    e.family = null;
    e.role = h.role;
    // A scout's hound is a dog, not a person (X2).
    if (h.role === 'hound') {
      e.setBeast();
      return;
    }
    const look = humanLook(h.faction, h.role, this.zoneId, e.id);
    e.setHuman(look, roleWeapon(h.role), 1.02);
    if (h.role === 'shield') e.addShield(look.cape, RT.shield.hp);
    if (h.role === 'crossbow') e.addPavise(RT.crossbow.paviseHp);
    if (h.role === 'gunner') e.carryGun();
    if (h.role === 'brute') e.addShield(look.cape, RT.brute.shieldHp);
    if (h.role === 'grenadier' || h.role === 'drummer' || h.role === 'brute' || h.role === 'cannoneer') e.carry(h.role);
    if (h.role === 'rider') e.mount([0x6a4024, 0x2a1a12, 0x8a6a4a, 0x3a2418, 0xd8c8b0][e.id % 5]);
  }

  /** Is a living captain of the same faction close enough to steady this one (X2)? */
  private rallied(e: Yaksha): boolean {
    if (!e.humanCode || e.role === 'captain') return false;
    const f = Math.floor((e.humanCode - 1) / 16);
    for (const o of this.enemies.values()) {
      if (o.role !== 'captain' || !o.alive || Math.floor((o.humanCode - 1) / 16) !== f) continue;
      if (o.pos.distanceToSquared(e.pos) < RT.captain.rally * RT.captain.rally) return true;
    }
    return false;
  }

  /** Remove an enemy without a death (escaped targets). */
  despawn(id: number): void {
    const e = this.enemies.get(id);
    if (!e) return;
    this.releaseToken(e);
    e.dispose(this.ctx.scene);
    this.enemies.delete(id);
  }

  /** A guard that patrols its post and must see you before it hunts (camps, raids, story). */
  makeSentry(e: Yaksha): void {
    e.sentry = true;
    e.aware = false;
    e.alert = 0;
    e.home.copy(e.pos);
    e.patrol.copy(e.pos);
    e.pauseT = Math.random() * 3;
  }

  /** A sentry raised the alarm (alarm bells listen for this). */
  onAlarm: (e: Yaksha) => void = () => undefined;

  /** A noise at `at` (whistle, thrown stone): unaware sentries in range come to look. Returns how many. */
  distract(at: THREE.Vector3, radius: number): number {
    let n = 0;
    for (const e of this.enemies.values()) {
      if (!e.alive || !e.sentry || e.aware || e.pos.distanceTo(at) > radius) continue;
      e.alert = Math.max(e.alert, 0.5);
      e.lastSeen.copy(at);
      e.searchT = 8;
      if (!e.suspicious) this.voiceOf(e, 'lure', 1);
      e.suspicious = true;
      n++;
    }
    return n;
  }

  /** A sentry found something (an ink stain): it searches the spot, on edge. */
  alertAt(e: Yaksha, at: THREE.Vector3): void {
    if (!e.alive || e.aware) return;
    e.alert = Math.max(e.alert, 0.9);
    e.lastSeen.copy(at);
    e.searchT = 12;
    e.suspicious = true;
    this.voiceOf(e, 'body', 2);
  }

  /** Spotted: hunt, and shout for the guards nearby. */
  alarm(e: Yaksha): void {
    if (e.aware && e.alert >= 1) return;
    e.aware = true;
    e.alert = 1;
    e.searchT = 0;
    e.spottedAt = this.ctx.time;
    this.onAlarm(e);
    let others = 0;
    for (const o of this.enemies.values()) {
      if (o === e || !o.alive || !o.sentry || o.aware || o.pos.distanceToSquared(e.pos) > ALARM_RADIUS * ALARM_RADIUS) continue;
      o.aware = true;
      o.alert = 1;
      o.spottedAt = this.ctx.time;
      o.lastSeen.copy(e.lastSeen);
      others++;
    }
    if (others > 0) setTimeout(() => { if (e.alive) this.voiceOf(e, 'alarm', 2); }, 900);
    // A band of people blows a war horn (X3).
    if (e.humanCode && others > 0 && this.ctx.time - this.hornAt > 8) {
      this.hornAt = this.ctx.time;
      this.ctx.audio.horn();
    }
  }

  /** Clear sight from a Yaksha's eyes to a point (sampled against building colliders). */
  private lineOfSight(e: Yaksha, to: THREE.Vector3): boolean {
    const eyeY = e.pos.y + 1.7 * e.def.scale;
    const dx = to.x - e.pos.x, dy = to.y + 1.2 - eyeY, dz = to.z - e.pos.z;
    const d = hypot(dx, dz);
    const n = Math.min(30, Math.floor(d / 1.4));
    const p = new THREE.Vector3();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      p.set(e.pos.x + dx * t, eyeY + dy * t, e.pos.z + dz * t);
      if (this.ctx.world.colliders.pointInside(p)) return false;
    }
    return true;
  }

  /** An unaware sentry: patrol around its post, or creep towards something it half-noticed. */
  private sentryIdle(e: Yaksha, want: THREE.Vector3, dt: number): void {
    const d = e.def;
    let goal: THREE.Vector3 | null = null;
    let speed = d.walkSpeed * 0.45;
    if (e.alert > 0.3 || e.searchT > 0) {
      goal = e.lastSeen;
      speed = e.alert > 0.55 || e.searchT > 0 ? d.walkSpeed * 0.7 : 0;
      if (e.searchT > 0) {
        e.searchT -= dt;
        if (e.searchT <= 0) {
          this.voiceOf(e, 'lost', 1);
          e.patrol.copy(e.home);
        }
      }
    } else if (e.route?.length) {
      // Walk the beat, pausing briefly at each waypoint.
      const wp = e.route[e.routeI % e.route.length];
      if (e.pauseT > 0) e.pauseT -= dt;
      else if (hypot(wp.x - e.pos.x, wp.z - e.pos.z) < 1.2) {
        e.routeI++;
        e.pauseT = 0.8 + Math.random() * 1.6;
      } else {
        goal = wp;
        speed = d.walkSpeed * 0.75;
      }
    } else {
      if (e.pauseT > 0) e.pauseT -= dt;
      else if (hypot(e.patrol.x - e.pos.x, e.patrol.z - e.pos.z) < 0.8) {
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
        e.patrol.set(e.home.x + Math.sin(a) * r, e.home.y, e.home.z + Math.cos(a) * r);
        e.pauseT = 2 + Math.random() * 4;
      } else goal = e.patrol;
    }
    if (!goal) return;
    const dx = goal.x - e.pos.x, dz = goal.z - e.pos.z;
    const dist = hypot(dx, dz);
    e.faceToward(goal.x, goal.z, dt, 3);
    if (dist > 1 && speed > 0) want.set((dx / dist) * speed, 0, (dz / dist) * speed);
  }

  get aliveCount(): number {
    let n = 0;
    for (const e of this.enemies.values()) if (e.alive) n++;
    return n;
  }

  aliveForSite(siteId: number): number {
    let n = 0;
    for (const e of this.enemies.values()) if (e.alive && e.siteId === siteId) n++;
    return n;
  }

  // --- Hit tests -----------------------------------------------------------------------------
  raycast(p0: THREE.Vector3, p1: THREE.Vector3, ignore: Set<number>): { id: number; t: number; head: boolean; root: THREE.Object3D } | null {
    let best: { id: number; t: number; head: boolean; root: THREE.Object3D } | null = null;
    for (const e of this.enemies.values()) {
      if (!e.alive || ignore.has(e.id) || e.state === AIState.Spawn && e.stateT < 0.5) continue;
      const th = segmentSphere(p0, p1, e.headCenter(), e.headRadius);
      if (th >= 0 && (!best || th < best.t)) best = { id: e.id, t: th, head: true, root: e.model.root };
      const c = e.capsule();
      const tb = segmentCapsule(p0, p1, c.x, c.z, c.y0, c.y1, c.r);
      if (tb >= 0 && (!best || tb < best.t - 0.02)) best = { id: e.id, t: tb, head: false, root: e.model.root };
    }
    return best;
  }

  /** Enemies within a cone in front of `pos` (bow bash). */
  inFront(pos: THREE.Vector3, fwd: THREE.Vector3, range: number, cosAngle: number): Yaksha[] {
    const out: Yaksha[] = [];
    for (const e of this.enemies.values()) {
      if (!e.alive) continue;
      const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z;
      const d = hypot(dx, dz);
      if (d > range + 0.3 * e.def.scale || d < 1e-3) continue;
      if ((dx * fwd.x + dz * fwd.z) / d < cosAngle) continue;
      out.push(e);
    }
    return out;
  }

  // --- Authority: damage ---------------------------------------------------------------------
  applyDamage(id: number, dmg: number, ink: number, head: boolean, dir: THREE.Vector3, by: string): void {
    const e = this.enemies.get(id);
    if (!e || !e.alive) return;
    if (e.invuln) {
      e.hitShowT = 3;
      this.ctx.effects.ring(e.pos, 2.2 * e.def.scale, 0xe0102f, 0.3);
      return;
    }
    if (e.kind === EnemyKind.Warden && this.boss) {
      // Set pieces (D2): this phase's weak point, and the kneel for the finishing blow.
      const fwd = Math.sin(e.yaw) * dir.x + Math.cos(e.yaw) * dir.z;
      const flat = Math.hypot(dir.x, dir.z) || 1;
      const r = this.boss.hit(e, dmg, { head, fromBehind: fwd / flat > 0.35, ink });
      if (r.dmg <= 0) {
        e.hitShowT = 3;
        this.ctx.effects.ring(e.pos, 3, 0xe0102f, 0.25);
        return;
      }
      dmg = r.dmg;
      if (r.finale) {
        e.hp = 0;
        this.kill(e, by);
        return;
      }
    }
    // A warded rival shrugs off part of every arrow (F31).
    if (e.warded && ink <= 3) dmg *= 0.7;
    // Shields and pavises turn blows from the front (X2): fire ink burns them, a heavy shot smashes them.
    if (e.role && !head && fromFront(e.yaw, dir)) {
      const guard = e.hasShield ? 'shield' : e.paviseUp ? 'pavise' : null;
      if (guard) {
        const soak = dmg * (1 - (guard === 'shield' ? RT.shield.front : RT.crossbow.pavise));
        const left = (guard === 'shield' ? e.shieldHp : e.paviseHp) - (ink === 1 ? soak * 3 : ink === 9 ? 999 : soak);
        if (guard === 'shield') e.shieldHp = left;
        else e.paviseHp = left;
        dmg -= soak;
        this.ctx.effects.ring(e.pos.clone().addScaledVector(dir, -0.6).setY(e.pos.y + 1.2), 0.6, 0xd8c8a8, 0.25);
        this.ctx.audio.thud();
        if (left <= 0) {
          if (guard === 'shield') e.breakShield();
          else e.breakPavise();
          this.ctx.effects.inkStar(e.pos.clone().setY(e.pos.y + 1.1), 0.9, 0x6a4a2a);
        }
      }
    }
    // An armoured brute's plate turns part of every body shot (W4); aim for the head.
    if (e.role === 'brute' && !head && ink !== 9) dmg *= RT.brute.armour;
    // A captain nearby steadies the band (X2).
    if (e.humanCode && this.rallied(e)) dmg *= RT.captain.guard;
    // Bilu hide, hardened on the stone they eat, turns body shots (F26, Act IX).
    if (e.family?.trait === 'stonehide' && !head && ink <= 3) dmg *= FT.stonehide;
    // A phi pop struck a moment ago is still half mist, and the next arrow mostly passes through (Act XXI).
    if (e.family?.trait === 'veil' && this.ctx.time - e.hurtAt < FT.veilFor) dmg *= FT.veil;
    // A restless ka's gold death mask turns arrows from the front; a heavy shot still cracks it (Act XXII).
    if (e.family?.trait === 'gilded' && ink !== 9 && fromFront(e.yaw, dir)) dmg *= FT.gilded;
    // Sanni masks soak headshots until they shatter; unmasked Yakshas take extra damage.
    if (e.mask >= 0) {
      if (!e.maskBroken && head) {
        e.maskHp -= dmg;
        dmg *= 0.5;
        if (e.maskHp <= 0) this.shatterMask(e);
      } else if (e.maskBroken) {
        dmg *= 1.5;
      }
    }
    // Ink combo reactions (README §7.5): a different ink on a marked Yaksha.
    let reacted: ReactionDef | null = null;
    if (ink <= 3 && e.reactCool <= 0) {
      const res = react(ink, { burn: e.burning > 0, soak: e.soak > 0 || (ink === 1 && EnemyManager.weather.wet), seed: e.seed > 0 });
      if (res) {
        reacted = res.reaction;
        if (res.consumes === 'burn') e.burning = 0;
        else if (res.consumes === 'soak') e.soak = 0;
        else e.seed = 0;
        e.reactCool = 0.8;
        if (reacted.key === 'shatter') dmg *= 2.2;
      }
    }
    e.hp -= dmg;
    e.hurtAt = this.ctx.time;
    // Badly hurt, a person's nerve goes (X3); hit while kneeling, it gets up and runs.
    if (e.humanCode && e.hp > 0) {
      if (e.state === AIState.Yield) {
        this.rout(e);
        return;
      }
      if (!e.hurtNoted && e.hp01 < MORALE.hurtAt) {
        e.hurtNoted = true;
        e.morale = moraleAfter(e.morale, 'hurt');
        this.checkBreak(e);
        if (e.routed || (e.state as AIState) === AIState.Yield) return;
      }
    }
    // A wounded sentry knows you are here.
    if (e.sentry && e.hp > 0 && !e.aware) {
      e.lastSeen.copy(e.pos).addScaledVector(dir, -8);
      this.alarm(e);
    }
    if (e.hp > 0 && Math.random() < 0.12) this.voiceOf(e, 'hurt', 1);
    e.lastHitBy = by;
    e.flinchNow();
    const heavy = head || dmg >= 100 || ink === 9;
    e.hitReact(dir, head ? 0.5 : heavy ? 0.4 : 0.22);
    if (ink === 1 && !reacted && e.maskDef?.trait !== 'fireproof') e.burning = Math.max(e.burning, 4);
    // Naga shed their skin once when brought low (F26).
    if (e.family?.trait === 'shed' && !e.shed && e.hp > 0 && e.hp < e.maxHp * FT.shedAt) {
      e.shed = true;
      e.hp = e.maxHp * FT.shedTo;
      e.burning = 0;
      e.soak = 0;
      this.ctx.effects.ring(e.pos, 2.4 * e.def.scale, 0x2f7a4a, 0.5);
      this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + e.def.scale), 12, 0.6 * e.def.scale);
    }
    if (ink === 2 && !reacted) e.soak = MARK_TIME + EnemyManager.skill.markTime;
    if (ink === 3 && !reacted) e.seed = MARK_TIME + EnemyManager.skill.markTime;
    if (reacted) this.reaction(reacted, e, by);
    if (ink === 2) {
      // Azure tether: yank toward the shooter (opposite the arrow).
      e.impulse.addScaledVector(dir, -9 / Math.max(1, e.def.scale * 0.8));
      if (e.kind !== EnemyKind.Warden) e.setState(AIState.Stagger);
    }
    if (ink === 9) e.impulse.addScaledVector(dir, 7 / e.def.scale);
    // A jiangshi gets up once more unless the head or fire finishes it (X5).
    if (e.hp <= 0 && e.family?.trait === 'undying' && !e.risen && !head && ink !== 1 && e.burning <= 0) {
      e.risen = true;
      e.hp = e.maxHp * FT.undyingHp;
      this.releaseToken(e);
      e.setState(AIState.Stagger);
      e.stun = FT.undyingStill;
      this.ctx.effects.ring(e.pos, 1.6 * e.def.scale, 0xf2d64a, 0.5);
      this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + e.def.scale), 10, 0.5 * e.def.scale);
      return;
    }
    if (e.hp <= 0) {
      // How it dies (P2): a headshot snaps the head back, an overkill or blast launches it.
      e.deathKind = deathStyle({ head, power: ink === 9 || -e.hp > e.maxHp ? 0.9 : 0.3, seed: (e.id * 0.618034) % 1, pinned: e.pinned });
      // Fall away from the killing blow, with a little slide.
      if (dir.lengthSq() > 0.01 && e.kind !== EnemyKind.Warden) {
        e.yaw = Math.atan2(-dir.x, -dir.z);
        e.impulse.addScaledVector(new THREE.Vector3(dir.x, 0, dir.z).normalize(), (head ? 6 : 4) / e.def.scale);
      }
      this.kill(e, by);
      return;
    }
    // A div only staggers under a truly heavy blow (X5).
    const shrugs = e.family?.trait === 'colossal' && ink !== 9 && dmg < 100;
    if (heavy && !shrugs && e.kind !== EnemyKind.Warden && e.state !== AIState.Strike && e.state !== AIState.Stagger) {
      this.releaseToken(e);
      e.setState(AIState.Stagger);
    }
  }

  /** Set off a reaction around a Yaksha (reaction damage uses ink 8: no marks, no chains). */
  private reaction(r: ReactionDef, e: Yaksha, by: string): void {
    const at = e.pos.clone();
    const near = (radius: number): Yaksha[] => [...this.enemies.values()].filter((o) => o.alive && o.pos.distanceTo(at) < radius + 0.3 * o.def.scale);
    switch (r.key) {
      case 'steam':
        for (const o of near(4.5)) this.stun(o.id, 1.8);
        this.areaDamage(at, 4.5, 36 * EnemyManager.skill.reactionDamage, 8, by);
        break;
      case 'wildfire':
        for (const o of near(6.5)) if (o.maskDef?.trait !== 'fireproof') o.burning = Math.max(o.burning, 5);
        this.areaDamage(at, 6.5, 26 * EnemyManager.skill.reactionDamage, 8, by);
        break;
      case 'overgrowth':
        for (const o of near(7)) this.stun(o.id, 3);
        this.zones.push({ pos: at.clone(), radius: 7, until: this.ctx.time + 3 });
        break;
      case 'pinned':
        this.stun(e.id, 2.6);
        break;
      case 'thorns':
        this.areaDamage(at, 4.5, 60 * EnemyManager.skill.reactionDamage, 8, by);
        break;
      default:
        break;
    }
    this.onReaction(r, at, by);
  }

  /** Freeze an enemy in place (bosses resist: half duration). */
  stun(id: number, seconds: number): void {
    const e = this.enemies.get(id);
    if (!e || !e.alive) return;
    if (e.maskDef?.trait === 'unshakable') {
      this.ctx.effects.ring(e.pos, 1.6, 0x3a5aa8, 0.3);
      return;
    }
    this.releaseToken(e);
    e.stun = Math.max(e.stun, e.kind === EnemyKind.Warden ? seconds * 0.5 : seconds);
    e.setState(AIState.Stagger);
  }

  areaDamage(center: THREE.Vector3, radius: number, dmg: number, ink: number, by: string): void {
    for (const e of this.enemies.values()) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(center);
      if (d > radius + 0.3 * e.def.scale) continue;
      const k = 1 - clamp(d / (radius + 0.3), 0, 1) * 0.6;
      const dir = new THREE.Vector3().subVectors(e.pos, center).setY(0).normalize();
      e.impulse.addScaledVector(dir, 5 * k / e.def.scale);
      this.applyDamage(e.id, Math.round(dmg * k), ink, false, dir.negate(), by);
    }
  }

  /** The mask breaks: shards, a long stagger, and the trait is gone. */
  private shatterMask(e: Yaksha): void {
    const def = MASKS[e.mask];
    e.breakMask();
    const head = e.headCenter();
    this.ctx.effects.shardBurst(head, 22, 7, def.face);
    this.ctx.effects.inkStar(head, 1.2, def.accent);
    this.ctx.audio.explosion();
    this.ctx.hitStop(0.08);
    this.releaseToken(e);
    e.setState(AIState.Stagger);
    e.stateT = -1.4;
    if (def.trait === 'tough') e.hp = Math.min(e.hp, e.def.hp);
    this.onMaskBreak(e);
  }

  /** Bark in this Yaksha's voice. */
  voiceOf(e: Yaksha, key: Parameters<GameContext['bark']>[0], priority = 1): void {
    if (e.role === 'hound') return;
    const voice = e.humanCode ? 'man' : e.kind === EnemyKind.Warden ? 'warden' : e.kind === EnemyKind.Brute ? 'brute' : 'yaksha';
    this.ctx.bark(key, e.pos.clone().setY(e.pos.y + 2.2 * e.def.scale), voice, `y${e.id}`, priority);
  }

  private kill(e: Yaksha, by: string): void {
    // Kills that skip a blow (takedowns, reactions, hazards) still vary how the body goes down (P2).
    e.deathKind ??= deathStyle({ head: false, power: 0.3, seed: (e.id * 0.618034) % 1, pinned: e.pinned });
    if (Math.random() < 0.3) this.voiceOf(e, 'death', 1);
    if ((e.maskDef?.trait === 'deathburst' || e.family?.trait === 'blastpowder' || (EnemyManager.curse.volatile && e.kind !== EnemyKind.Warden)) && this.ctx.isAuthority) {
      const r = e.family?.trait === 'blastpowder' ? FT.blast : 10;
      this.hazards.add('bwave', e.pos, r, true);
      this.ctx.send({ k: 'fx', f: 'bwave', p: [e.pos.x, e.pos.y, e.pos.z], c: r });
    }
    e.hp = 0;
    this.releaseToken(e);
    e.setState(AIState.Dead);
    e.burning = 0;
    this.onDeath({ enemy: e, by });
    if (e.humanCode) this.shaken(e);
    // A strzyga's second soul gets up where it fell and fights on (X9).
    if (e.family?.trait === 'twinsoul' && !e.risen && !e.humanCode && e.kind !== EnemyKind.Warden && this.ctx.isAuthority) {
      const soul = this.spawn(EnemyKind.Grunt, e.pos.x + 0.8, e.pos.z + 0.8, e.siteId);
      soul.risen = true;
      soul.hp = soul.maxHp * FT.twinHp;
    }
  }

  /** Living Yakshas of the same family within `range` (not counting `e`). */
  private kinNear(e: Yaksha, range: number): number {
    let n = 0;
    for (const o of this.enemies.values()) if (o !== e && o.alive && o.family === e.family && o.pos.distanceToSquared(e.pos) < range * range) n++;
    return n;
  }

  private releaseToken(e: Yaksha): void {
    if (e.hasToken && e.targetId) this.tokens.get(e.targetId)?.delete(e.id);
    e.hasToken = false;
  }

  private requestToken(e: Yaksha, targetId: string): boolean {
    let set = this.tokens.get(targetId);
    if (!set) this.tokens.set(targetId, (set = new Set()));
    if (set.has(e.id)) return true;
    const limit = e.kind === EnemyKind.Warden ? 99 : this.packReady.has(targetId) ? PACK_READY + 1 : this.doctrine(e).attackers || MAX_ATTACKERS;
    if (set.size >= limit) return false;
    set.add(e.id);
    e.hasToken = true;
    return true;
  }

  // --- Authority: AI -------------------------------------------------------------------------
  update(dt: number, camera: THREE.Camera): void {
    const now = this.ctx.time;
    this.camAt.copy(camera.position);
    for (let i = this.zones.length - 1; i >= 0; i--) if (this.zones[i].until < now) this.zones.splice(i, 1);
    for (let i = this.walls.length - 1; i >= 0; i--) if (this.walls[i].until < now) this.walls.splice(i, 1);
    this.hazards.update(dt);
    if (this.boss && ![...this.enemies.values()].some((e) => e.kind === EnemyKind.Warden && e.alive)) {
      this.boss = null;
      // The arena calms when the Warden falls: the fire ring and floods go out (D2).
      this.hazards.clear();
    }
    if (this.ctx.isAuthority) {
      const targets = this.ctx.targets();
      this.trackTargets(dt, targets);
      this.squadT -= dt;
      if (this.squadT <= 0) {
        this.squadT = 0.4;
        this.planSquads(targets);
      }
      for (const e of this.enemies.values()) this.think(e, dt, targets);
    } else {
      for (const e of this.enemies.values()) e.interpolate(dt);
    }
    this.frame++;
    const cam = camera.position;
    for (const e of this.enemies.values()) {
      // Far enemies animate at a third of the rate (their rigs are the costliest CPU work).
      const far = e.pos.distanceToSquared(cam) > 75 * 75 && e.state !== AIState.Dead;
      if (far && (this.frame + e.id) % 3 !== 0) continue;
      e.animate(far ? dt * 3 : dt, camera);
      // The weak point glows on the Warden (D2): brightest while its heart shows.
      if (e.kind === EnemyKind.Warden && e.alive) e.showWeakPoint(this.boss ? this.boss.weakPoint : weakPointFor(this.bossZone ?? this.zoneId, phaseOf(e.hp01)), this.boss ? (this.boss.exposed || this.boss.finishT > 0 ? 1 : 0.55) : 0.7, dt);
      // Ink marks: Azure drips, Dream petals.
      if (e.soak > 0 && Math.random() < dt * 10) this.ctx.effects.confetti.spawn(e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (1 + Math.random()) * e.def.scale, (Math.random() - 0.5) * 0.7)), new THREE.Vector3(0, -1, 0), 0.07, 0.6, 0x1e3bd6, 0);
      if (e.seed > 0 && Math.random() < dt * 8) this.ctx.effects.confetti.spawn(e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (0.6 + Math.random() * 1.4) * e.def.scale, (Math.random() - 0.5) * 0.8)), new THREE.Vector3(0, 0.6, 0), 0.09, 0.9, 0xf2c22e, 4);
      if (e.burning > 0 && Math.random() < dt * 25) {
        this.ctx.effects.ember(e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 1.8 * e.def.scale, (Math.random() - 0.5) * 0.6)));
      }
    }
    // Remove dissolved bodies.
    for (const [id, e] of this.enemies) {
      if (e.state === AIState.Dead && e.stateT > 2.2) {
        this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + 0.3), 18 * e.def.scale, 0.8 * e.def.scale);
        this.onRemoved(e);
        e.dispose(this.ctx.scene);
        this.enemies.delete(id);
      }
    }
    // People who broke and ran are gone once they get away (X3).
    if (this.ctx.isAuthority) {
      for (const e of [...this.enemies.values()]) {
        if (!e.routed || !e.alive) continue;
        // Gone once it reaches its exit, gets well clear of everyone, or has run long enough (walls can trap a runner).
        const far = this.ctx.targets().every((t) => hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) > 55);
        if (!e.escaped && !far && this.ctx.time - e.routedAt < 25) continue;
        e.fled = true;
        this.onFled(e);
        this.despawn(e.id);
      }
    }
    Yaksha.night = this.ctx.palette.night;
    // Curupira poison ticks (X5).
    for (let i = this.poison.length - 1; i >= 0; i--) {
      const p = this.poison[i];
      p.t -= dt;
      if (p.t > 0) continue;
      p.t = FT.venomEvery;
      p.left--;
      if (this.ctx.isAuthority) this.ctx.damagePlayer(p.id, FT.venom, p.from);
      if (p.left <= 0) this.poison.splice(i, 1);
    }
    this.updateRocks(dt);
    this.updateFires(dt);
  }

  // --- Squad tactics (D1) -------------------------------------------------------------------
  private squadT = 0;
  private readonly targetVel = new Map<string, THREE.Vector3>();
  private readonly targetPrev = new Map<string, THREE.Vector3>();
  /** Targets a pack has ringed: everyone in the ring may pounce. */
  private readonly packReady = new Set<string>();
  private readonly squadCalled = new Map<string, number>();

  /** A Yaksha's fighting doctrine: its family's, or the Sanni warband's. */
  /** A fighter yielded (X3): the game tells the player they can question it. */
  onYield: (e: Yaksha) => void = () => undefined;
  /** A broken fighter got away (X3). */
  onFled: (e: Yaksha) => void = () => undefined;

  private factionOf(e: Yaksha): FactionId | null {
    return unpackHuman(e.humanCode)?.faction ?? null;
  }

  /** Friends of the same faction feel a death near them; a captain's most of all (X3). */
  private shaken(dead: Yaksha): void {
    const f = this.factionOf(dead);
    if (!f || !this.ctx.isAuthority) return;
    for (const o of this.enemies.values()) {
      if (o === dead || !o.alive || o.routed || o.state === AIState.Yield || this.factionOf(o) !== f) continue;
      const d = o.pos.distanceTo(dead.pos);
      if (dead.role === 'captain' && d < MORALE.captainRadius) o.morale = moraleAfter(o.morale, 'captain-down');
      else if (d < MORALE.allyRadius) o.morale = moraleAfter(o.morale, 'ally-down');
      else continue;
      this.checkBreak(o);
    }
  }

  /** Something frightening happened near a person (a volley landing round it, X10): its nerve drops and it may break. */
  shake(e: Yaksha, amount: number): void {
    if (!e.humanCode || !e.alive || e.routed || e.state === AIState.Yield) return;
    e.morale = Math.max(0, e.morale - amount);
    this.checkBreak(e);
  }

  private checkBreak(e: Yaksha): void {
    const f = this.factionOf(e);
    if (!f || !e.role || !broken(e.morale, e.role)) return;
    if (yields(f, Math.random())) this.yieldUp(e);
    else this.rout(e);
  }

  /** Throws down its weapon and kneels (X3). */
  yieldUp(e: Yaksha): void {
    if (!e.alive || e.state === AIState.Yield) return;
    this.releaseToken(e);
    // A runner who stops and kneels is no longer running: let it go and it runs afresh.
    e.routed = false;
    e.fleeTo = null;
    e.targetId = null;
    e.squadSlot = null;
    e.setState(AIState.Yield);
    this.voiceOf(e, 'cower', 2);
    this.onYield(e);
  }

  /** Breaks and runs for it, away from the nearest player; gone once far enough (X3). */
  rout(e: Yaksha): void {
    if (!e.alive || e.routed) return;
    this.releaseToken(e);
    e.routed = true;
    let ax = 0, az = 1, best = Infinity;
    for (const t of this.ctx.targets()) {
      const d = hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z);
      if (d < best) {
        best = d;
        ax = e.pos.x - t.pos.x;
        az = e.pos.z - t.pos.z;
      }
    }
    e.routedAt = this.ctx.time;
    const al = hypot(ax, az) || 1;
    const k = Math.min(1, (PLAY_RADIUS - 10) / Math.max(1, hypot(e.pos.x + (ax / al) * MORALE.fleeDist, e.pos.z + (az / al) * MORALE.fleeDist)));
    e.fleeTo = new THREE.Vector3((e.pos.x + (ax / al) * MORALE.fleeDist) * k, 0, (e.pos.z + (az / al) * MORALE.fleeDist) * k);
    if (e.state === AIState.Yield) e.setState(AIState.Chase);
    this.voiceOf(e, 'flee', 2);
  }

  /** An arrow lands near an unaware person: they look the way it came from (X3). */
  nearMiss(at: THREE.Vector3, from: THREE.Vector3): number {
    let n = 0;
    for (const e of this.enemies.values()) {
      if (!e.alive || !e.sentry || e.aware || !e.humanCode || e.pos.distanceTo(at) > 5) continue;
      e.alert = Math.max(e.alert, 0.6);
      e.lastSeen.copy(e.pos).lerp(from, 0.5);
      e.searchT = 10;
      if (!e.suspicious) this.voiceOf(e, 'lure', 1);
      e.suspicious = true;
      n++;
    }
    return n;
  }

  /** How far its blow reaches: spears further (X2). */
  private reachOf(e: Yaksha): number {
    return e.def.reach + (e.role === 'spear' ? RT.spear.reach : 0);
  }

  private doctrine(e: Yaksha): Doctrine {
    if (e.humanCode) {
      const h = unpackHuman(e.humanCode);
      if (h) return factionDoctrine(h.faction);
    }
    return doctrineFor(e.family?.id ?? null);
  }

  /** How fast each target is moving, smoothed (throwers lead their shots with it). */
  private trackTargets(dt: number, targets: TargetInfo[]): void {
    if (dt <= 0) return;
    for (const t of targets) {
      const prev = this.targetPrev.get(t.id);
      let v = this.targetVel.get(t.id);
      if (!v) this.targetVel.set(t.id, (v = new THREE.Vector3()));
      if (prev) {
        const k = Math.min(1, dt * 6);
        const jump = prev.distanceToSquared(t.pos) > 400;
        if (jump) v.set(0, 0, 0);
        else {
          v.x += ((t.pos.x - prev.x) / dt - v.x) * k;
          v.y += ((t.pos.y - prev.y) / dt - v.y) * k;
          v.z += ((t.pos.z - prev.z) / dt - v.z) * k;
        }
        prev.copy(t.pos);
      } else this.targetPrev.set(t.id, t.pos.clone());
    }
  }

  /**
   * Group the Yakshas fighting each target into a squad: the token holders
   * press in, the rest take flanking (or ring, or line) slots by doctrine.
   */
  private planSquads(targets: TargetInfo[]): void {
    const squads = new Map<string, Yaksha[]>();
    for (const e of this.enemies.values()) {
      e.squadSlot = null;
      if (!e.alive || !e.targetId || e.kind === EnemyKind.Warden || e.kind === EnemyKind.Thrower || e.fleeTo || e.retreatT > 0 || (e.sentry && !e.aware) || e.stun > 0) continue;
      let list = squads.get(e.targetId);
      if (!list) squads.set(e.targetId, (list = []));
      list.push(e);
    }
    this.packReady.clear();
    for (const [id, members] of squads) {
      const t = targets.find((x) => x.id === id);
      if (!t || members.length < 2) continue;
      const doc = this.doctrine(members[0]);
      let cx = 0, cz = 0;
      for (const m of members) {
        cx += m.pos.x;
        cz += m.pos.z;
      }
      const front = Math.atan2(cx / members.length - t.pos.x, cz / members.length - t.pos.z);
      const free = members.filter((m) => !m.hasToken && m.backoffT <= 0);
      const n = doc.advance === 'line' ? free.length : Math.round(free.length * doc.flank);
      if (n <= 0) continue;
      // The ones furthest round the side already go first.
      const bearing = (m: Yaksha): number => Math.atan2(m.pos.x - t.pos.x, m.pos.z - t.pos.z) - front;
      const chosen = free.sort((a, b) => Math.abs(Math.sin(bearing(b))) - Math.abs(Math.sin(bearing(a)))).slice(0, n);
      const slots = flankSlots(chosen.length, doc);
      const pick = assignSlots(chosen.map(bearing), slots);
      let ready = 0;
      chosen.forEach((m, i) => {
        const a = front + slots[pick[i]];
        const r = m.def.reach + (doc.advance === 'pack' ? 5 : doc.advance === 'line' ? 1.5 : 2.4);
        m.squadSlot = new THREE.Vector3(t.pos.x + Math.sin(a) * r, t.pos.y, t.pos.z + Math.cos(a) * r);
        if (hypot(m.pos.x - m.squadSlot.x, m.pos.z - m.squadSlot.z) < 2.5) ready++;
      });
      if (doc.advance === 'pack' && ready >= Math.min(PACK_READY, chosen.length)) this.packReady.add(id);
      // Someone calls the move, now and then.
      if (chosen.length >= 2 && this.ctx.time - (this.squadCalled.get(id) ?? -99) > 14) {
        this.squadCalled.set(id, this.ctx.time);
        this.voiceOf(chosen[0], 'squad', 2);
      }
    }
  }

  /** Line of sight from a spot (at chest height) to a target. */
  private clearShot(from: THREE.Vector3, eye: number, to: THREE.Vector3): boolean {
    const eyeY = from.y + eye;
    const dx = to.x - from.x, dy = to.y + 1.2 - eyeY, dz = to.z - from.z;
    const n = Math.min(24, Math.floor(hypot(dx, dz) / 1.4));
    const p = this._probe;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      p.set(from.x + dx * k, eyeY + dy * k, from.z + dz * k);
      if (this.ctx.world.colliders.pointInside(p)) return false;
    }
    return true;
  }
  private readonly _probe = new THREE.Vector3();

  /** A thrower looks for somewhere to hide from its target, at throwing range. */
  private findCover(e: Yaksha, tp: THREE.Vector3): void {
    let best: THREE.Vector3 | null = null, bs = -Infinity;
    const eye = 1.4 * e.def.scale;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4, r = 4 + (i % 2) * 5;
      const x = e.pos.x + Math.sin(a) * r, z = e.pos.z + Math.cos(a) * r;
      const p = new THREE.Vector3(x, this.ctx.world.groundAt(x, z, e.pos.y + 2), z);
      if (this.ctx.world.colliders.pointInside(p.clone().setY(p.y + 0.8))) continue;
      const score = coverScore(hypot(x - tp.x, z - tp.z), !this.clearShot(p, eye, tp), r);
      if (score > bs) {
        bs = score;
        best = p;
      }
    }
    e.coverAt = best;
  }

  private readonly _want = new THREE.Vector3();
  private readonly _to = new THREE.Vector3();
  private readonly _toN = new THREE.Vector3();
  private readonly _tan = new THREE.Vector3();

  private think(e: Yaksha, dt: number, targets: TargetInfo[]): void {
    const d = e.def;
    // Yakshas (and their bodies) ride train roofs too.
    const plat = this.ctx.world.platformAt(e.pos.x, e.pos.z, e.pos.y);
    if (plat) {
      e.pos.addScaledVector(plat.vel, dt);
      e.pos.y = plat.top;
    }
    e.stateT += dt;
    e.cooldown = Math.max(0, e.cooldown - dt);
    e.braceT = Math.max(0, e.braceT - dt);
    if (e.state === AIState.Dead) {
      e.vel.multiplyScalar(0.9);
      return;
    }
    if (e.stun > 0) {
      e.stun -= dt;
      e.vel.multiplyScalar(0.8);
      if (e.stun <= 0 && e.alive) e.setState(AIState.Chase);
      return;
    }
    // Status effects.
    e.soak = Math.max(0, e.soak - dt);
    e.seed = Math.max(0, e.seed - dt);
    e.reactCool = Math.max(0, e.reactCool - dt);
    // Leshy: the forest closes a wound left alone (X5).
    if (e.family?.trait === 'regrow' && e.alive && e.hp < e.maxHp && this.ctx.time - e.hurtAt > FT.regrowAfter) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * FT.regrow * dt);
      if (Math.random() < dt * 2) this.ctx.effects.ring(e.pos, 1.2 * e.def.scale, 0x5a8a3a, 0.3);
    }
    if (EnemyManager.curse.regen > 0 && e.alive) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * EnemyManager.curse.regen * dt);
    if (e.burning > 0) {
      e.burning -= dt * EnemyManager.weather.burnDecay * (e.family?.trait === 'frostborn' ? FT.frostBurn : 1);
      e.hp -= 11 * dt;
      if (e.hp <= 0) {
        this.kill(e, e.lastHitBy);
        return;
      }
    }
    e.rooted = 0;
    if (e.family?.trait !== 'frostborn') {
      for (const z of this.zones) {
        if (e.pos.distanceTo(z.pos) < z.radius) e.rooted = 1;
      }
    }
    const rage = e.family?.trait === 'rage' && e.hp < e.maxHp * FT.rageAt;
    if (rage && Math.random() < dt * 3) this.ctx.effects.ring(e.pos, 1.4 * e.def.scale, 0xc8201e, 0.3);
    // A loup-garou runs faster with its pack about it (X9).
    const pack = e.family?.trait === 'pack' && this.kinNear(e, FT.packRange) >= FT.packKin;
    const slow = (e.rooted ? 0.35 : 1) * (e.maskDef?.trait === 'swift' ? 1.3 : 1) * (rage ? FT.rageSpeed : 1) * (pack ? FT.packSpeed : 1) * EnemyManager.curse.speed * e.speedMul * (e.beatT > 0 ? RT.drummer.speed : 1);
    // Deva masks mend nearby Yakshas.
    if (e.maskDef?.trait === 'healer') {
      for (const o of this.enemies.values()) {
        if (o !== e && o.alive && o.hp < o.maxHp && o.pos.distanceToSquared(e.pos) < 64) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.03 * dt);
      }
      if (Math.random() < dt * 4) this.ctx.effects.ring(e.pos, 8, 0xe2a72e, 0.6);
    }
    // Wardens: scripted signature moves and phase roars take over when active.
    if (e.kind === EnemyKind.Warden && this.boss && e.alive && this.boss.control(e, dt, targets)) return;

    // Kneeling (X3): still and quiet until questioned; after a while it gets up and runs.
    if (e.state === AIState.Yield) {
      e.vel.multiplyScalar(0.8);
      if (e.stateT > MORALE.yieldTime) this.rout(e);
      return;
    }
    // A captain near steadies a shaken fighter (X3).
    if (e.humanCode && e.morale < e.moraleBase && this.rallied(e)) e.morale = moraleRally(e.morale, dt, e.moraleBase);
    // A fleeing target ignores everyone and runs for its exit.
    if (e.fleeTo) {
      const dx = e.fleeTo.x - e.pos.x, dz = e.fleeTo.z - e.pos.z;
      const dd = hypot(dx, dz);
      if (dd < 2.5) e.escaped = true;
      if (e.state !== AIState.Chase) e.setState(AIState.Chase);
      e.faceToward(e.fleeTo.x, e.fleeTo.z, dt, 8);
      const sp = d.runSpeed * 1.05 * slow;
      e.vel.x = damp(e.vel.x, (dx / Math.max(dd, 0.01)) * sp, 6, dt);
      e.vel.z = damp(e.vel.z, (dz / Math.max(dd, 0.01)) * sp, 6, dt);
      e.pos.x += (e.vel.x + e.impulse.x) * dt;
      e.pos.z += (e.vel.z + e.impulse.z) * dt;
      e.impulse.multiplyScalar(Math.exp(-5 * dt));
      this.ctx.world.colliders.resolve(e.pos, 0.4 * d.scale, 2 * d.scale);
      e.pos.y = this.ctx.world.groundAt(e.pos.x, e.pos.z, e.pos.y);
      return;
    }
    // Stealth: an unaware sentry has to notice someone first.
    if (e.sentry && !e.aware) this.perceive(e, dt, targets);
    // Target: nearest living player (crows high in the sky are ignored by melee).
    let target: TargetInfo | null = null;
    let best = Infinity;
    for (const t of (e.sentry && !e.aware ? [] : targets)) {
      if (!t.alive) continue;
      const alt = t.pos.y - terrainHeight(t.pos.x, t.pos.z);
      if (t.crow && alt > 4 && e.kind !== EnemyKind.Thrower) continue;
      const dd = hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z);
      // Mist: a Yaksha only picks up a new target it can see. Siege attackers always know where the
      // banner's defenders are (playtest: after a respawn in mist, a wave's last Yaksha idled out of
      // sight and the wave could never end).
      if (dd > EnemyManager.weather.sight && e.targetId !== t.id && e.siteId < 0) continue;
      if (dd < best) {
        best = dd;
        target = t;
      }
    }
    // It watches whoever it is after (P1: the head turns toward them).
    if (target && best < 30 * 30) e.lookAt.set(target.pos.x, target.pos.y + 1.5, target.pos.z), (e.looking = true);
    else e.looking = false;
    // A hunting sentry loses you when you hide or get far away.
    if (e.sentry && e.aware && target) {
      if ((target.vis ?? 1) <= 0) e.lostT = LOSE_TIME;
      else if (best > 50) e.lostT += dt;
      else {
        e.lostT = 0;
        e.lastSeen.copy(target.pos);
      }
      if (e.lostT >= LOSE_TIME) {
        e.lostT = 0;
        e.aware = false;
        e.alert = 0.6;
        e.searchT = 9;
        target = null;
        best = Infinity;
        this.voiceOf(e, 'search', 2);
      }
    }
    if (target?.id !== e.targetId) {
      this.releaseToken(e);
      // A Yaksha that just noticed someone shouts about it.
      if (target && e.targetId === null && best < 40) this.voiceOf(e, e.kind === EnemyKind.Brute && Math.random() < 0.5 ? 'taunt' : 'spot', 2);
      e.targetId = target?.id ?? null;
    }
    // A wary rival leaps clear when you close in (F31).
    if (e.wary && target && best < 6) {
      e.evadeT -= dt;
      if (e.evadeT <= 0) {
        e.evadeT = 4;
        const ax = e.pos.x - target.pos.x, az = e.pos.z - target.pos.z, al = hypot(ax, az) || 1;
        this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + 1), 10, 0.5);
        e.pos.x += (ax / al) * 9;
        e.pos.z += (az / al) * 9;
        this.ctx.world.colliders.resolve(e.pos, 0.4 * d.scale, 2 * d.scale);
        e.pos.y = this.ctx.world.groundAt(e.pos.x, e.pos.z, e.pos.y);
        best = hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
      }
    }
    // Archers who see you draw on them step aside (X2).
    if ((e.role === 'archer' || e.role === 'crossbow') && target?.aiming && best < RT.archer.dodgeRange && e.alive) {
      e.dodgeT -= dt;
      if (e.dodgeT <= 0 && e.state !== AIState.Strike) {
        e.dodgeT = RT.archer.dodgeEvery * (0.8 + Math.random() * 0.5);
        const ax = target.pos.x - e.pos.x, az = target.pos.z - e.pos.z, al = hypot(ax, az) || 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        e.impulse.x += (-az / al) * side * RT.archer.dodge * 2.2;
        e.impulse.z += (ax / al) * side * RT.archer.dodge * 2.2;
      }
    }
    // The war drum's lift wears off (W4).
    if (e.beatT > 0) e.beatT = Math.max(0, e.beatT - dt);
    // A captain calls the band on (X2).
    if (e.role === 'captain' && target && e.aware) {
      e.callT -= dt;
      if (e.callT <= 0) {
        e.callT = RT.captain.callEvery * (0.8 + Math.random() * 0.4);
        this.voiceOf(e, 'squad', 2);
      }
    }
    // Dokkaebi vanish and reappear closer (F26).
    if (e.family?.trait === 'blink' && target && e.state === AIState.Chase) {
      e.blinkT -= dt;
      if (e.blinkT <= 0 && best > FT.blinkMin) {
        e.blinkT = FT.blinkEvery * (0.8 + Math.random() * 0.4);
        const k = FT.blinkDist / best;
        this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + e.def.scale), 10, 0.5 * e.def.scale);
        e.pos.x += (target.pos.x - e.pos.x) * k;
        e.pos.z += (target.pos.z - e.pos.z) * k;
        this.ctx.world.colliders.resolve(e.pos, 0.4 * d.scale, 2 * d.scale);
        e.pos.y = this.ctx.world.groundAt(e.pos.x, e.pos.z, e.pos.y);
        this.ctx.effects.ring(e.pos, 1.8 * e.def.scale, 0x6a8a3a, 0.4);
        best = hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
      }
    }
    // Nahualli pounce like jaguars over the last few metres (X9).
    if (e.family?.trait === 'pounce' && target && e.state === AIState.Chase) {
      e.blinkT -= dt;
      if (e.blinkT <= 0 && best > FT.pounceMin && best < FT.pounceMax) {
        e.blinkT = FT.pounceEvery * (0.8 + Math.random() * 0.4);
        const ax = target.pos.x - e.pos.x, az = target.pos.z - e.pos.z, al = hypot(ax, az) || 1;
        e.impulse.x += (ax / al) * FT.pounce;
        e.impulse.z += (az / al) * FT.pounce;
        this.ctx.effects.ring(e.pos, 1.2 * e.def.scale, 0xc8902a, 0.3);
        this.voiceOf(e, 'attack', 1);
      }
    }
    // Scratch vectors, not new ones per Yaksha per frame (K5).
    const want = this._want.set(0, 0, 0);
    const tp = target?.pos;
    const dist = best;
    const doc = this.doctrine(e);
    // Badly hurt: fall back to regroup, bind wounds, then return (D1).
    if (tp && e.kind !== EnemyKind.Warden && shouldRetreat(e.hp01, doc, e.kind === EnemyKind.Brute, e.retreated) && (e.state === AIState.Chase || e.state === AIState.Circle)) {
      e.retreated = true;
      e.retreatT = RETREAT_TIME;
      this.releaseToken(e);
      this.voiceOf(e, 'retreat', 2);
    }
    e.backoffT = Math.max(0, e.backoffT - dt);
    if (tp && (e.retreatT > 0 || e.backoffT > 0) && (e.state === AIState.Chase || e.state === AIState.Circle)) {
      const away = this._to.set(e.pos.x - tp.x, 0, e.pos.z - tp.z).normalize();
      // Toward a healthy friend if there is one nearby, else straight away.
      if (e.retreatT > 0) {
        e.retreatT -= dt;
        e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * REGROUP_HEAL / RETREAT_TIME) * dt);
        if (Math.random() < dt * 2) this.ctx.effects.ring(e.pos, 0.9 * d.scale, 0x8a8a92, 0.3);
      }
      want.copy(away).multiplyScalar(d.runSpeed * (dist > 22 ? 0.2 : 1));
      e.state = AIState.Chase;
      e.faceToward(e.pos.x + away.x, e.pos.z + away.z, dt, 6);
      if (e.retreatT <= 0 && e.backoffT <= 0) e.circleDir = -e.circleDir;
      this.steer(e, want, dt, slow);
      return;
    }

    switch (e.state) {
      case AIState.Spawn:
        if (e.stateT > 1.0) e.setState(AIState.Chase);
        break;
      case AIState.Idle:
      case AIState.Chase:
      case AIState.Circle: {
        if (!tp || !target) {
          if (e.state !== AIState.Idle) e.setState(AIState.Idle);
          if (e.sentry) this.sentryIdle(e, want, dt);
          break;
        }
        const to = this._to.set(tp.x - e.pos.x, 0, tp.z - e.pos.z);
        const toN = this._toN.copy(to).normalize();
        if (e.kind === EnemyKind.Thrower) {
          // Line of sight, a few times a second.
          e.shotT -= dt;
          if (e.shotT <= 0) {
            e.shotT = 0.3;
            e.shotClear = this.clearShot(e.pos, 1.4 * d.scale, tp);
          }
          // Between throws a covering doctrine ducks out of sight; to throw it steps out again (D1).
          const hide = doc.cover && !e.archer && e.cooldown > 0.5;
          if (doc.cover && !e.archer) {
            e.coverT -= dt;
            if (e.coverT <= 0) {
              e.coverT = 2.5 + Math.random();
              this.findCover(e, tp);
            }
          }
          const cover = e.coverAt;
          if (hide && cover && hypot(cover.x - e.pos.x, cover.z - e.pos.z) > 1) {
            want.set(cover.x - e.pos.x, 0, cover.z - e.pos.z).normalize().multiplyScalar(d.runSpeed);
          } else if (!hide && !e.shotClear && dist < 34) {
            // Peek: edge sideways and in until the target is in view.
            want.set(-toN.z * e.circleDir, 0, toN.x * e.circleDir).multiplyScalar(d.walkSpeed).addScaledVector(toN, d.walkSpeed * 0.6);
          } else if (dist < 13) want.copy(toN).multiplyScalar(-d.walkSpeed);
          else if (dist > 26) want.copy(toN).multiplyScalar(d.runSpeed);
          else if (!hide) want.set(-toN.z, 0, toN.x).multiplyScalar(d.walkSpeed * 0.5 * e.circleDir);
          if (dist < (e.role === 'cannoneer' ? RT.cannon.range : 34) && e.cooldown <= 0 && e.stateT > 0.6 && (e.shotClear || e.role === 'cannoneer' || e.role === 'drummer')) {
            e.setState(AIState.Windup);
            this.ctx.audio.telegraph(0.6);
          }
          e.faceToward(tp.x, tp.z, dt);
          break;
        }
        const reach = this.reachOf(e);
        // A spear braces against someone charging in: a quick, heavy thrust (X2).
        if (e.role === 'spear' && e.braceT <= 0 && dist < reach + 3) {
          const tv = this.targetVel.get(target.id);
          const closing = tv ? -(tv.x * toN.x + tv.z * toN.z) : 0;
          if (closing > RT.spear.closing && this.requestToken(e, target.id)) {
            e.bracing = true;
            e.braceT = 4;
            e.setState(AIState.Windup);
            this.ctx.audio.telegraph(RT.spear.windup);
            break;
          }
        }
        // A flanker heads for its slot round the side, and closes in when an attack frees up (D1).
        const slot = e.squadSlot;
        if (slot && !e.hasToken) {
          const sx = slot.x - e.pos.x, sz = slot.z - e.pos.z, sd = hypot(sx, sz);
          if (sd > 1.2) want.set(sx / sd, 0, sz / sd).multiplyScalar(sd > 6 ? d.runSpeed : d.walkSpeed * 1.1);
          // Dokkaebi blink straight to their slot.
          if (e.family?.trait === 'blink' && sd > 6 && e.blinkT <= 0) {
            e.blinkT = FT.blinkEvery;
            this.ctx.effects.bubbleBurst(e.pos.clone().setY(e.pos.y + d.scale), 10, 0.5 * d.scale);
            e.pos.x = slot.x;
            e.pos.z = slot.z;
            this.ctx.effects.ring(e.pos, 1.8 * d.scale, 0x6a8a3a, 0.4);
          }
          const pounce = doc.advance !== 'pack' || this.packReady.has(target.id);
          if (pounce && sd < 3 && this.requestToken(e, target.id)) e.state = AIState.Chase;
          e.faceToward(tp.x, tp.z, dt, 6);
          break;
        }
        if (dist < reach * 0.95) {
          if (this.requestToken(e, target.id)) {
            e.setState(AIState.Windup);
            this.ctx.audio.growl(1 / Math.sqrt(d.scale));
            if (e.kind === EnemyKind.Brute || e.kind === EnemyKind.Warden) this.ctx.audio.telegraph(d.windup);
            break;
          }
          e.state = AIState.Circle;
        } else if (e.state === AIState.Circle && dist > reach + 4) {
          e.state = AIState.Chase;
        }
        if (e.state === AIState.Circle) {
          // Orbit at a respectful distance until a token frees up.
          const tangent = this._tan.set(-toN.z, 0, toN.x).multiplyScalar(e.circleDir);
          const radial = dist < reach + 2 ? -1 : 0.4;
          want.copy(tangent).multiplyScalar(d.walkSpeed * 0.8).addScaledVector(toN, radial * d.walkSpeed);
          if (this.requestToken(e, target.id)) e.state = AIState.Chase;
        } else {
          // A shield wall walks; berserkers always run (D1).
          const pace = doc.advance === 'rush' ? d.runSpeed : doc.advance === 'line' && dist < 30 ? d.walkSpeed : dist > 12 ? d.runSpeed : d.walkSpeed * 1.2;
          const speed = pace * (e.kind === EnemyKind.Warden && this.boss ? this.boss.rage : 1);
          want.copy(toN).multiplyScalar(speed);
        }
        e.faceToward(tp.x, tp.z, dt, 6);
        break;
      }
      case AIState.Windup:
        if (tp) e.faceToward(tp.x, tp.z, dt, 10);
        if (e.stateT >= (e.bracing ? RT.spear.windup : d.windup)) {
          if (Math.random() < 0.18) this.voiceOf(e, 'attack', 1);
          e.setState(AIState.Strike);
          if (e.kind !== EnemyKind.Thrower) this.ctx.audio.swing();
        }
        break;
      case AIState.Strike:
        if (!e.struck && e.stateT >= d.strike * 0.6) {
          e.struck = true;
          if (e.kind === EnemyKind.Thrower) this.throwRock(e, target);
          else this.meleeHit(e, targets);
        }
        if (e.stateT >= d.strike) e.setState(AIState.Recover);
        break;
      case AIState.Recover:
        if (e.stateT >= d.recover) {
          this.releaseToken(e);
          e.cooldown = e.role === 'cannoneer' ? RT.cannon.reload + Math.random() * 1.5 : e.role === 'grenadier' ? RT.grenadier.reload + Math.random() * 0.8
            : e.role === 'drummer' ? RT.drummer.every + Math.random() * 0.5 : e.role === 'gunner' ? RT.gunner.reload + Math.random() * 0.8 : e.role === 'crossbow' ? RT.crossbow.reload + Math.random() * 0.6 : e.role === 'fire' ? RT.fire.reload + Math.random()
            : e.archer ? RT.archer.reload + Math.random() * 0.6 : e.kind === EnemyKind.Thrower ? 2.4 + Math.random() * 1.5 : 0.4;
          // A rider strikes in passing and wheels away to come round again (X2).
          if (e.mounted) e.backoffT = RT.rider.passAway;
          // Hit and run: melt back after a blow (D1).
          if (doc.advance === 'harass' && e.kind === EnemyKind.Grunt) e.backoffT = 2.2;
          e.setState(AIState.Chase);
          e.circleDir = Math.random() < 0.5 ? 1 : -1;
        }
        break;
      case AIState.Stagger:
        if (e.stateT > 0.55) e.setState(AIState.Chase);
        break;
    }

    let moving = e.state === AIState.Chase || e.state === AIState.Circle || e.state === AIState.Idle;
    // A mounted rider rides on through its swing (X2).
    if (e.mounted && tp && (e.state === AIState.Windup || e.state === AIState.Strike)) {
      want.set(tp.x - e.pos.x, 0, tp.z - e.pos.z).normalize().multiplyScalar(d.runSpeed);
      moving = true;
    }
    if (!moving) want.set(0, 0, 0);
    this.steer(e, want, dt, slow);
  }

  /** Crowd separation, movement, walls and ground for one Yaksha. */
  private steer(e: Yaksha, want: THREE.Vector3, dt: number, slow: number): void {
    const d = e.def;
    // Separation from neighbours (crowd steering).
    for (const o of this.enemies.values()) {
      if (o === e || !o.alive) continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
      const dd = hypot(dx, dz);
      const min = 0.9 * (e.def.scale + o.def.scale);
      if (dd < min && dd > 1e-4) {
        const push = (min - dd) / min * 4;
        want.x += (dx / dd) * push;
        want.z += (dz / dd) * push;
      }
    }

    want.multiplyScalar(slow);
    e.vel.x = damp(e.vel.x, want.x, 6, dt);
    e.vel.z = damp(e.vel.z, want.z, 6, dt);
    e.pos.x += (e.vel.x + e.impulse.x) * dt;
    e.pos.z += (e.vel.z + e.impulse.z) * dt;
    e.impulse.multiplyScalar(Math.exp(-5 * dt));
    this.ctx.world.colliders.resolve(e.pos, 0.4 * d.scale, 2 * d.scale);
    // Ink walls: push back out of any wall segment.
    for (const w of this.walls) {
      const r = 0.5 + 0.4 * d.scale;
      const abx = w.b.x - w.a.x, abz = w.b.z - w.a.z;
      const t = Math.max(0, Math.min(1, ((e.pos.x - w.a.x) * abx + (e.pos.z - w.a.z) * abz) / (abx * abx + abz * abz)));
      const cx = w.a.x + abx * t, cz = w.a.z + abz * t;
      const dx = e.pos.x - cx, dz = e.pos.z - cz;
      const dist = hypot(dx, dz);
      if (dist < r) {
        const nx = dist > 1e-4 ? dx / dist : -abz, nz = dist > 1e-4 ? dz / dist : abx;
        const nl = hypot(nx, nz) || 1;
        e.pos.x = cx + (nx / nl) * r;
        e.pos.z = cz + (nz / nl) * r;
      }
    }
    const r = hypot(e.pos.x, e.pos.z);
    if (r > PLAY_RADIUS + 25) {
      e.pos.x *= (PLAY_RADIUS + 25) / r;
      e.pos.z *= (PLAY_RADIUS + 25) / r;
    }
    e.pos.y = this.ctx.world.groundAt(e.pos.x, e.pos.z, e.pos.y);
  }

  /** Sight and hearing for an unaware sentry (README §8.6). */
  private perceive(e: Yaksha, dt: number, targets: TargetInfo[]): void {
    let gain = 0;
    let seen: TargetInfo | null = null;
    e.losT -= dt;
    for (const t of targets) {
      if (!t.alive) continue;
      const alt = t.pos.y - terrainHeight(t.pos.x, t.pos.z);
      if (t.crow && alt > 4) continue;
      const dd = hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z);
      if (dd > Math.max(SIGHT_RANGE, SPRINT_HEAR) + 2) continue;
      const fc = facingCos(e.yaw, e.pos.x, e.pos.z, t.pos.x, t.pos.z);
      if (e.losT <= 0) {
        e.losOk = this.lineOfSight(e, t.pos);
        e.losT = 0.25;
      }
      const rate = detectRate({ dist: dd, facingCos: fc, crouch: !!t.crouch, sprint: !!t.sprint, vis: t.vis ?? 1, night: this.ctx.palette.night, los: e.losOk, maxSight: EnemyManager.weather.sight })
        * (e.role === 'scout' || e.role === 'hound' ? RT.scout.detect : 1)
        // A torch after dark lights the way (X3); someone in your own faction's cloak blends in further off.
        * (e.role && torchLit(this.ctx.palette.night, e.role) ? TORCH.sight : 1)
        * (t.disguise && t.disguise === this.factionOf(e) && dd > QUESTION.near ? QUESTION.blend : 1);
      if (rate > gain) {
        gain = rate;
        seen = t;
      }
    }
    if (seen && gain > 0) {
      e.alert = Math.min(1, e.alert + gain * e.watchMul * dt / EnemyManager.stealthLeniency);
      e.lastSeen.copy(seen.pos);
      if (e.alert > 0.35 && !e.suspicious) {
        e.suspicious = true;
        this.voiceOf(e, 'search', 1);
      }
      if (e.alert >= 1) this.alarm(e);
    } else {
      e.alert = Math.max(0, e.alert - ALERT_DECAY * dt);
      if (e.alert < 0.3 && e.suspicious) {
        e.suspicious = false;
        if (e.searchT <= 0) e.searchT = 4;
      }
    }
  }

  private meleeHit(e: Yaksha, targets: TargetInfo[]): void {
    const d = e.def;
    const fwd = new THREE.Vector3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    const slam = e.kind === EnemyKind.Brute || e.kind === EnemyKind.Warden;
    const reach = this.reachOf(e);
    const dmg = d.damage * e.dmgMul * (e.bracing ? RT.spear.damage : 1) * (e.beatT > 0 ? RT.drummer.damage : 1);
    e.bracing = false;
    const center = e.pos.clone().addScaledVector(fwd, reach * 0.55);
    if (slam) {
      this.ctx.send({ k: 'fx', f: 'slam', p: [center.x, center.y, center.z], c: d.reach });
      this.slamFx(center, d.reach);
    }
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z;
      const dist = hypot(dx, dz);
      const alt = t.pos.y - terrainHeight(t.pos.x, t.pos.z);
      if (alt > 2.2) continue;
      let landed = false;
      if (slam) {
        if (t.pos.distanceTo(center) < d.reach * 0.85) landed = true;
      } else if (dist < reach + 0.3 && (dx * fwd.x + dz * fwd.z) / Math.max(dist, 1e-3) > 0.35) {
        landed = true;
      }
      if (!landed) continue;
      this.ctx.damagePlayer(t.id, dmg, e.pos);
      // A curupira's bite poisons (X5).
      if (e.family?.trait === 'venom') this.poison.push({ id: t.id, left: FT.venomTicks, t: FT.venomEvery, from: e.pos.clone() });
      // Ghuls feed on the blows they land (F26).
      if (e.family?.trait === 'hunger' && e.alive) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * FT.hunger);
        this.ctx.effects.ring(e.pos, 1.6 * e.def.scale, 0xa08a6a, 0.4);
      }
    }
  }

  slamFx(center: THREE.Vector3, radius: number): void {
    this.ctx.effects.ring(center, radius, 0x111111, 0.5);
    this.ctx.effects.inkStar(center.clone().setY(center.y + 0.4), radius * 0.4);
    this.ctx.audio.slam();
    this.ctx.shake(0.3);
  }

  private throwRock(e: Yaksha, target: TargetInfo | null): void {
    if (!target) return;
    const hand = e.model.rig.handWorld(false, new THREE.Vector3());
    const aim = target.pos.clone().setY(target.pos.y + 1.0);
    if (e.archer) {
      // A rival archer looses a fast, nearly flat arrow; a musket ball flies faster still.
      const from = e.pos.clone().setY(e.pos.y + 1.5 * e.def.scale);
      const gun = e.role === 'gunner';
      const shotSpeed = gun ? RT.gunner.speed : 42;
      const vel = this.targetVel.get(target.id);
      if (vel) {
        const lead = leadAim(from, aim, vel, (dd) => clamp(dd / shotSpeed, 0.1, 1.2), 0.9);
        aim.set(lead.x, lead.y, lead.z);
      }
      const T = clamp(from.distanceTo(aim) / shotSpeed, 0.1, 1.2);
      const v = new THREE.Vector3((aim.x - from.x) / T, (aim.y - from.y + 0.5 * 9.81 * T * T) / T, (aim.z - from.z) / T);
      this.spawnRock(from, v, true, e.archer.damage);
      if (gun) {
        // The bang, and powder smoke hanging at the muzzle.
        this.ctx.audio.thud();
        this.ctx.effects.dust(from.clone().addScaledVector(v.clone().normalize(), 1.1), 7, 0.7);
      } else this.ctx.audio.release(1, false);
      return;
    }
    // W4: the drum beats instead of throwing; a cannoneer fires his gun.
    if (e.role === 'drummer') {
      this.beat(e);
      return;
    }
    if (e.role === 'cannoneer') {
      const from = e.cannonMuzzle(new THREE.Vector3());
      const T = clamp(from.distanceTo(aim) / 24, RT.cannon.flight[0], RT.cannon.flight[1]);
      const v = new THREE.Vector3((aim.x - from.x) / T, (target.pos.y - from.y + 0.5 * 9.81 * T * T) / T, (aim.z - from.z) / T);
      e.fireCannon();
      this.spawnRock(from, v, true, undefined, false, 'shell');
      this.ctx.send({ k: 'rock', o: [from.x, from.y, from.z], v: [v.x, v.y, v.z], f: 3 });
      this.ctx.audio.cannon(this.near(from));
      this.ctx.effects.dust(from, 12, 1.4);
      return;
    }
    const fire = e.role === 'fire';
    const bomb = e.role === 'grenadier';
    // Lead the target: aim where it will be when the rock lands (D1); throwers miss a little on purpose.
    const flight = (dd: number): number => clamp(dd / 16, 0.6, 1.8);
    const lead = leadAim(hand, aim, this.targetVel.get(target.id) ?? ZERO, flight, 0.75 + Math.random() * 0.25);
    aim.set(lead.x, lead.y, lead.z);
    const dist = hand.distanceTo(aim);
    const T = flight(dist);
    const g = 9.81;
    const v = new THREE.Vector3((aim.x - hand.x) / T, (aim.y - hand.y + 0.5 * g * T * T) / T, (aim.z - hand.z) / T);
    this.spawnRock(hand, v, true, undefined, fire, bomb ? 'bomb' : undefined);
    this.ctx.send(fire ? { k: 'rock', o: [hand.x, hand.y, hand.z], v: [v.x, v.y, v.z], f: 1 } : bomb ? { k: 'rock', o: [hand.x, hand.y, hand.z], v: [v.x, v.y, v.z], f: 2 } : { k: 'rock', o: [hand.x, hand.y, hand.z], v: [v.x, v.y, v.z] });
  }

  /** How close a sound is to the listener (0..1). */
  private near(p: THREE.Vector3): number {
    return 1 - Math.min(1, p.distanceTo(this.camAt) / 120);
  }

  /** The war drum (W4): everyone of the band within reach fights faster and harder for a while. */
  private beat(e: Yaksha): void {
    const f = Math.floor((e.humanCode - 1) / 16);
    let lifted = 0;
    for (const o of this.enemies.values()) {
      if (!o.alive || !o.humanCode || Math.floor((o.humanCode - 1) / 16) !== f) continue;
      if (o.pos.distanceToSquared(e.pos) > RT.drummer.radius * RT.drummer.radius) continue;
      o.beatT = RT.drummer.lasts;
      lifted++;
    }
    this.ctx.audio.drum(this.near(e.pos));
    this.ctx.effects.ring(e.pos.clone().setY(e.pos.y + 0.15), RT.drummer.radius * 0.5, 0xa0161e, 0.6);
    if (lifted > 1) this.voiceOf(e, 'squad', 1);
  }

  /** A bomb or cannonball bursting (W4): hurts every player in reach, less toward the edge. */
  private burst(p: THREE.Vector3, kind: 'bomb' | 'shell', authoritative: boolean): void {
    const R = kind === 'shell' ? RT.cannon.radius : RT.grenadier.radius;
    const dmg = kind === 'shell' ? RT.cannon.damage : RT.grenadier.damage;
    const at = p.clone().setY(Math.max(p.y, terrainHeight(p.x, p.z)) + 0.2);
    this.ctx.effects.inkStar(at, R * 0.7, 0xe0601e);
    this.ctx.effects.ring(at, R, 0x1a1a1a, 0.5);
    this.ctx.effects.dust(at, kind === 'shell' ? 18 : 10, kind === 'shell' ? 3 : 2);
    for (let k = 0; k < (kind === 'shell' ? 12 : 7); k++) this.ctx.effects.ember(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * R, Math.random(), (Math.random() - 0.5) * R)));
    this.ctx.audio.explosion();
    const d = at.distanceTo(this.camAt);
    if (d < 30) this.ctx.shake((kind === 'shell' ? 0.45 : 0.28) * (1 - d / 30));
    if (!authoritative || !this.ctx.isAuthority) return;
    for (const t of this.ctx.targets()) {
      if (!t.alive) continue;
      const dd = t.pos.distanceTo(at);
      if (dd < R) this.ctx.damagePlayer(t.id, dmg * (1 - 0.6 * dd / R), at);
    }
  }

  spawnRock(o: THREE.Vector3, v: THREE.Vector3, authoritative: boolean, arrow?: number, fire = false, blast?: 'bomb' | 'shell'): void {
    const mesh = new THREE.Mesh(arrow ? this.arrowGeo : this.rockGeo, arrow ? this.arrowMat : fire ? this.potMat : blast ? this.bombMat : this.rockMat);
    if (blast === 'shell') mesh.scale.setScalar(1.25);
    mesh.castShadow = true;
    mesh.position.copy(o);
    this.ctx.scene.add(mesh);
    if (arrow) {
      this.rocks.push({ mesh, pos: o.clone(), vel: v.clone(), life: 3, authoritative, marker: null, flight: 1, age: 0, arrow });
      return;
    }
    // Predict the landing point and paint a target there until the rock arrives.
    const p = o.clone(), vel = v.clone();
    let flight = 0;
    for (; flight < 4; flight += 1 / 30) {
      vel.y -= 9.81 / 30;
      p.addScaledVector(vel, 1 / 30);
      if (p.y < terrainHeight(p.x, p.z)) break;
    }
    const marker = new THREE.Mesh(this.markerGeo, this.markerMat);
    marker.position.set(p.x, terrainHeight(p.x, p.z) + 0.12, p.z);
    marker.scale.setScalar(0.3);
    marker.renderOrder = 3;
    this.ctx.scene.add(marker);
    if (blast) marker.scale.multiplyScalar(blast === 'shell' ? 2.2 : 1.6);
    this.rocks.push({ mesh, pos: o.clone(), vel: v.clone(), life: 5, authoritative, marker, flight: Math.max(0.2, flight), age: 0, fire, blast });
  }

  /** Burning ground where a fire pot burst (X2): hurts players standing in it. */
  private addFire(at: THREE.Vector3, authoritative: boolean): void {
    const mesh = new THREE.Mesh(this.fireGeo, this.fireMat);
    mesh.position.copy(at).setY(at.y + 0.08);
    mesh.scale.setScalar(RT.fire.radius);
    mesh.renderOrder = 3;
    this.ctx.scene.add(mesh);
    this.fires.push({ pos: at.clone(), t: 0, tick: 0, mesh, authoritative });
    this.ctx.audio.explosion?.();
  }

  private updateFires(dt: number): void {
    if (!this.fires.length) return;
    const targets = this.ctx.isAuthority ? this.ctx.targets() : [];
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t += dt;
      f.tick -= dt;
      const k = 1 - f.t / RT.fire.burn;
      f.mesh.scale.setScalar(RT.fire.radius * (0.7 + 0.3 * Math.min(1, f.t * 4)));
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55;
      if (Math.random() < dt * 14) this.ctx.effects.ember(f.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * RT.fire.radius * 1.6, 0.2, (Math.random() - 0.5) * RT.fire.radius * 1.6)));
      if (f.authoritative && this.ctx.isAuthority && f.tick <= 0) {
        f.tick = 0.5;
        for (const t of targets) {
          if (!t.alive || t.crow) continue;
          if (hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < RT.fire.radius && Math.abs(t.pos.y - f.pos.y) < 2) this.ctx.damagePlayer(t.id, RT.fire.dps * 0.5, f.pos);
        }
      }
      if (k <= 0) {
        this.ctx.scene.remove(f.mesh);
        this.fires.splice(i, 1);
      }
    }
  }

  private readonly _rockPrev = new THREE.Vector3();
  private readonly _rockHit = new THREE.Vector3();
  private readonly _rockSeg = new THREE.Line3();

  private updateRocks(dt: number): void {
    const targets = this.rocks.length > 0 && this.ctx.isAuthority ? this.ctx.targets() : [];
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i];
      r.life -= dt;
      r.age += dt;
      if (r.marker) r.marker.scale.setScalar(0.3 + 1.1 * Math.min(1, r.age / r.flight));
      // Where it flew from this frame: a fast shot is tested along its whole path (V6), not just where it ends up.
      const prev = this._rockPrev.copy(r.pos);
      // Half a step at the old velocity, half at the new: the same arc at any frame rate (release QA).
      r.pos.addScaledVector(r.vel, dt * 0.5);
      r.vel.y -= 9.81 * dt;
      r.pos.addScaledVector(r.vel, dt * 0.5);
      r.mesh.position.copy(r.pos);
      if (r.arrow) r.mesh.lookAt(this._to.copy(r.pos).add(r.vel));
      else {
        r.mesh.rotation.x += dt * 8;
        r.mesh.rotation.z += dt * 5;
      }
      let done = r.life <= 0;
      if (r.authoritative && this.ctx.isAuthority) {
        for (const t of targets) {
          if (!t.alive) continue;
          const c = t.pos.clone().setY(t.pos.y + (t.crow ? 0 : 1));
          if (this._rockSeg.set(prev, r.pos).closestPointToPoint(c, true, this._rockHit).distanceTo(c) < (t.crow ? 1.2 : 0.9)) {
            if (!r.blast) this.ctx.damagePlayer(t.id, r.arrow ?? ENEMIES[EnemyKind.Thrower].damage, r.pos);
            done = true;
          }
        }
      }
      if (r.pos.y < terrainHeight(r.pos.x, r.pos.z)) {
        done = true;
        this.ctx.effects.inkStar(r.pos.clone().setY(r.pos.y + 0.2), 0.5, r.fire ? 0xe0601e : 0x6a6a6a);
        this.ctx.audio.thud();
      }
      // A fire pot bursts into a patch of burning ground wherever it lands, on someone or on the ground (X2).
      if (done && r.fire && r.life > 0) this.addFire(r.pos.clone().setY(terrainHeight(r.pos.x, r.pos.z)), r.authoritative);
      if (done && r.blast) this.burst(r.pos, r.blast, r.authoritative);
      if (done) {
        if (r.marker) this.ctx.scene.remove(r.marker);
        this.ctx.scene.remove(r.mesh);
        this.rocks.splice(i, 1);
      }
    }
  }

  // --- Networking ----------------------------------------------------------------------------
  snapshot(): EnemyRow[] {
    const rows: EnemyRow[] = [];
    const q = (v: number): number => Math.round(v * 100) / 100;
    for (const e of this.enemies.values()) {
      rows.push([e.id, e.kind, q(e.pos.x), q(e.pos.y), q(e.pos.z), q(e.yaw), q(e.hp01), e.state, (e.burning > 0 ? 1 : 0) | (e.soak > 0 ? 2 : 0) | (e.seed > 0 ? 4 : 0), e.siteId, packMask(e.mask, e.maskBroken), e.humanCode]);
    }
    return rows;
  }

  applySnapshot(rows: EnemyRow[]): void {
    const seen = new Set<number>();
    for (const row of rows) {
      const [id, kind, x, y, z, yaw, hp01, state, burning, siteId, maskV = -1, human = 0] = row;
      const mask = unpackMask(maskV);
      seen.add(id);
      let e = this.enemies.get(id);
      if (!e) {
        e = new Yaksha(id, kind as EnemyKind, this.ctx.scene, familyFor(this.zoneId));
        e.pos.set(x, y, z);
        e.netFrom.set(x, y, z);
        e.netTo.set(x, y, z);
        e.yaw = e.netFromYaw = e.netToYaw = yaw;
        e.state = state as AIState;
        e.stateT = state === AIState.Spawn ? 0 : 5;
        e.siteId = siteId;
        this.enemies.set(id, e);
        this.nextId = Math.max(this.nextId, id + 1);
        if (mask.id >= 0) e.setMask(mask.id);
      }
      if (human && !e.isHuman) this.dressHuman(e, human);
      if (mask.broken && !e.maskBroken && e.mask >= 0) {
        e.breakMask();
        this.ctx.effects.shardBurst(e.headCenter(), 22, 7, MASKS[e.mask].face);
      }
      e.netFrom.copy(e.pos);
      e.netTo.set(x, y, z);
      e.netFromYaw = e.yaw;
      e.netToYaw = yaw;
      e.netT = 0;
      const wasAlive = e.alive;
      if (e.state !== state) {
        e.state = state as AIState;
        e.stateT = 0;
      }
      if (hp01 < e.netHp01 - 0.001) e.flinchNow();
      e.netHp01 = hp01;
      e.hp = hp01 * e.maxHp;
      e.burning = burning & 1 ? 0.3 : 0;
      e.soak = burning & 2 ? 0.3 : 0;
      e.seed = burning & 4 ? 0.3 : 0;
      if (wasAlive && !e.alive) this.onDeath({ enemy: e, by: e.lastHitBy });
    }
    // Enemies missing from the snapshot were removed by the host.
    for (const [id, e] of this.enemies) {
      if (!seen.has(id) && e.state !== AIState.Dead) {
        this.onRemoved(e);
        e.dispose(this.ctx.scene);
        this.enemies.delete(id);
      }
    }
  }

  /** Host migration: start simulating mirrored enemies locally. */
  promoteToAuthority(): void {
    for (const e of this.enemies.values()) {
      e.pos.copy(e.netTo);
      e.yaw = e.netToYaw;
      if (e.alive) e.setState(AIState.Chase);
      if (e.alive && e.kind === EnemyKind.Warden) this.makeBoss(e);
    }
  }

  clear(): void {
    this.hazards.clear();
    this.boss = null;
    for (const e of this.enemies.values()) e.dispose(this.ctx.scene);
    this.enemies.clear();
    this.tokens.clear();
    for (const r of this.rocks) {
      this.ctx.scene.remove(r.mesh);
      if (r.marker) this.ctx.scene.remove(r.marker);
    }
    this.rocks.length = 0;
    for (const f of this.fires) this.ctx.scene.remove(f.mesh);
    this.fires.length = 0;
    this.zones.length = 0;
  }
}
