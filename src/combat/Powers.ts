import * as THREE from 'three';
import { ABILITIES, POWER, ULT_KILLS, inFrostFan, onStepPath, packFacing, stepReach, unpackFacing, vortexPull, type AbilityId } from '../../shared/abilities';
import type { FxKind } from '../../shared/protocol';
import { PLAY_RADIUS, terrainHeight } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import type { GameContext, TargetInfo } from '../game/context';
import type { EnemyManager } from '../ai/EnemyManager';
import type { Arrows } from './Arrows';
import type { Player } from '../player/Player';
import type { CameraRig } from '../player/CameraRig';
import { CrowModel } from '../characters/CrowModel';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput } from '../characters/Humanoid';
import { DEFAULT_LOOK } from '../../shared/protocol';
import { TAU } from '../core/math';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Two arcs of a broken ring as one geometry (the first is given up). */
function mergeArcs(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = mergeGeometries([a, b]);
  a.dispose();
  b.dispose();
  return g;
}

export interface PowerHost {
  ctx: GameContext;
  enemies: EnemyManager;
  arrows: Arrows;
  player: Player;
  cam: CameraRig;
  /** Charge (kills) toward the ultimate. */
  ultCharge: number;
  flash(amount: number): void;
  toast(text: string): void;
}

interface Decoy {
  id: string;
  model: HeroModel;
  pos: THREE.Vector3;
  until: number;
  hp: number;
}

interface WallFx {
  mesh: THREE.Mesh;
  until: number;
  born: number;
}

interface SwarmCrow {
  crow: CrowModel;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
}

interface Pending {
  at: number;
  run: () => void;
}

/** The brush-stroke an Ink Step leaves behind. */
interface Streak {
  mesh: THREE.Mesh;
  life: number;
}

/** A Mending Circle on the ground. */
interface Circle {
  at: THREE.Vector3;
  radius: number;
  born: number;
  until: number;
  mesh: THREE.Mesh;
}

/** An Ink Vortex turning. */
interface Whirl {
  at: THREE.Vector3;
  radius: number;
  born: number;
  until: number;
  by: string;
  mesh: THREE.Group;
}

const DECOY_LOOK = { ...DEFAULT_LOOK, hair: '#111111', skin: '#2a2a2a', cape: '#111111', top: '#3a3a3a', skirt: '#1a1a1a', legs: '#1a1a1a', bow: '#111111', inkReactive: false };

/**
 * Powers (README §7.5): cooldown abilities plus the kill-charged Thunder
 * Sigil. Casting is local; every effect is broadcast as an `fx` event so
 * all clients draw it, and only the authority applies damage and control.
 */
export class Powers {
  /** Hero skill cooldown multiplier (README §5.7). */
  static cooldownMul = 1;

  /** Successful casts (tutorial and stats). */
  casts = 0;
  loadout: AbilityId[] = ['rain', 'swarm', 'wall', 'thunder'];
  readonly cooldown: Record<AbilityId, number> = { rain: 0, decoy: 0, wall: 0, eagle: 0, swarm: 0, thunder: 0, step: 0, frost: 0, mend: 0, vortex: 0 };
  readonly decoys: Decoy[] = [];
  private readonly walls: WallFx[] = [];
  private readonly swarm: SwarmCrow[] = [];
  private readonly pending: Pending[] = [];
  private readonly bolts: { mesh: THREE.Mesh; life: number }[] = [];
  /** Eagle Eye marks (local): enemy id → time the mark ends. */
  readonly marks = new Map<number, number>();
  private readonly markMeshes = new Map<number, THREE.Mesh>();
  private readonly markGeo = new THREE.OctahedronGeometry(0.35, 0);
  private readonly markMat = new THREE.MeshBasicMaterial({ color: 0xe0102f, depthTest: false, transparent: true });
  private decoySeq = 0;
  private readonly group = new THREE.Group();
  /** The new powers (W1): step streaks, mending circles, vortexes, and Winter Brush's ice (enemy id → time it melts). */
  private readonly streaks: Streak[] = [];
  readonly circles: Circle[] = [];
  readonly whirls: Whirl[] = [];
  readonly frozen = new Map<number, number>();
  private readonly iceMeshes = new Map<number, THREE.Mesh>();
  private readonly iceGeo = new THREE.IcosahedronGeometry(1, 0);
  private readonly iceMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.42, depthWrite: false });

  constructor(private readonly host: PowerHost) {
    host.ctx.scene.add(this.group);
  }

  /** Attempt to cast the power in slot 0..3. */
  cast(slot: number): void {
    const id = this.loadout[slot];
    if (id) this.castId(id);
  }

  /** Cast any power by id (Brush Sigils reach powers outside the loadout for `surcharge` extra ink). Returns success. */
  cooldownLeft(id: AbilityId): number {
    return this.cooldown[id] ?? 0;
  }

  castId(id: AbilityId, surcharge = 0): boolean {
    const casts = this.casts;
    this.castInner(id, surcharge);
    return this.casts > casts;
  }

  private castInner(id: AbilityId, surcharge: number): void {
    const def = ABILITIES[id];
    const h = this.host;
    const p = h.player;
    if (p.downed || p.isCrow || p.driving) {
      h.toast('Powers need both feet on the ground');
      return;
    }
    if (def.ultimate) {
      if (h.ultCharge < ULT_KILLS) {
        h.toast(`${def.name} charging, ${ULT_KILLS - h.ultCharge} more banishments`);
        return;
      }
    } else if (this.cooldown[id] > 0) {
      return;
    }
    if (p.ink < def.inkCost + surcharge) {
      h.toast(`Not enough ink for ${def.name}`);
      return;
    }
    const fwd = h.cam.flatForward(new THREE.Vector3());
    const yaw = Math.atan2(fwd.x, fwd.z);
    // Long Brush (W1): the new powers reach further and last longer.
    const reach = p.skills.powerReach;
    // Ink Step needs somewhere to land: find how far the way ahead is clear before anything is spent.
    let stepDist = 0;
    if (id === 'step') {
      stepDist = this.clearAhead(fwd, POWER.step.reach * reach);
      if (stepDist < 1.5) {
        h.toast('No room to step');
        return;
      }
    }
    p.ink -= def.inkCost + surcharge;
    this.casts++;
    if (def.ultimate) h.ultCharge = 0;
    else this.cooldown[id] = def.cooldown * Powers.cooldownMul;
    // Slipstream (W1): a burst of speed after any cast.
    if (p.skills.castHaste > 0) p.haste(1 + p.skills.castHaste, 4);
    let at: THREE.Vector3;
    let c = yaw;
    switch (id) {
      case 'step': {
        at = p.pos.clone();
        c = packFacing(yaw, stepDist / 10);
        const tx = p.pos.x + fwd.x * stepDist, tz = p.pos.z + fwd.z * stepDist;
        p.pos.set(tx, Math.max(h.ctx.world.heightAt(tx, tz), p.pos.y), tz);
        p.iFrames = Math.max(p.iFrames, POWER.step.safe);
        break;
      }
      case 'frost':
        at = p.pos.clone();
        c = packFacing(yaw, reach);
        break;
      case 'mend':
        at = p.pos.clone();
        at.y = h.ctx.world.heightAt(at.x, at.z);
        c = reach;
        break;
      case 'vortex': {
        at = p.aimPoint(h.cam);
        const d = at.clone().sub(p.pos);
        if (d.length() > POWER.vortex.range) at = p.pos.clone().add(d.setLength(POWER.vortex.range));
        at.y = terrainHeight(at.x, at.z);
        c = reach;
        break;
      }
      case 'rain':
      case 'thunder': {
        at = p.aimPoint(h.cam);
        // Clamp to a sensible casting range.
        const d = at.clone().sub(p.pos);
        if (d.length() > 70) at = p.pos.clone().add(d.setLength(70));
        at.y = terrainHeight(at.x, at.z);
        break;
      }
      case 'wall':
        at = p.pos.clone().addScaledVector(fwd, 4);
        break;
      case 'decoy':
        at = p.pos.clone().addScaledVector(fwd, 2.5);
        break;
      default:
        at = p.pos.clone();
    }
    if (id === 'eagle') {
      this.eagleEye();
      h.ctx.audio.perfectWindow();
      return;
    }
    const kind = id as FxKind;
    this.handle(kind, at, c, h.ctx.localId);
    h.ctx.send({ k: 'fx', f: kind, p: [at.x, at.y, at.z], c });
  }

  /** How far the way ahead is clear for an Ink Step: no wall, no cliff face, no deep water, inside the land. */
  private clearAhead(fwd: THREE.Vector3, reach: number): number {
    const h = this.host, p = h.player, w = h.ctx.world;
    let ground = w.heightAt(p.pos.x, p.pos.z);
    const probe = new THREE.Vector3();
    return stepReach((d) => {
      const x = p.pos.x + fwd.x * d, z = p.pos.z + fwd.z * d;
      if (Math.hypot(x, z) > PLAY_RADIUS - 2) return true;
      const g = w.heightAt(x, z);
      if (g - ground > 1.1) return true;
      const water = w.waterAt(x, z);
      if (water !== null && water - g > 1.3) return true;
      if (w.colliders.pointInside(probe.set(x, Math.max(g, p.pos.y) + 0.9, z))) return true;
      ground = g;
      return false;
    }, reach);
  }

  /** Run an effect (local cast or received from a peer). */
  handle(kind: FxKind, at: THREE.Vector3, c: number | undefined, by: string): void {
    const h = this.host;
    const now = h.ctx.time;
    const auth = h.ctx.isAuthority;
    switch (kind) {
      case 'rain': {
        h.ctx.effects.ring(at, 7, 0x1e3bd6, 1.0);
        h.ctx.audio.tether();
        for (const d of [0.5, 0.9, 1.3]) this.pending.push({ at: now + d, run: () => h.ctx.audio.whoosh(0.3) });
        for (let i = 0; i < 46; i++) {
          this.pending.push({
            at: now + 0.45 + Math.random() * 1.4,
            run: () => {
              const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 6.5;
              const target = new THREE.Vector3(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d);
              target.y = terrainHeight(target.x, target.z);
              const origin = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 32, (Math.random() - 0.5) * 6));
              const v = target.clone().sub(origin).normalize().multiplyScalar(70);
              h.arrows.fire(origin, v, 0, 1, false, false);
            },
          });
        }
        if (auth) for (let k = 0; k < 6; k++) this.pending.push({ at: now + 0.7 + k * 0.25, run: () => h.enemies.areaDamage(at, 6.5, 24, 0, by) });
        break;
      }
      case 'thunder': {
        h.ctx.effects.ring(at, 9, 0xf2d22e, 0.6);
        this.pending.push({
          at: now + 0.45,
          run: () => {
            this.bolt(at);
            h.flash(0.8);
            h.ctx.shake(0.9);
            if (!h.ctx.audio.power('thunder')) {
              h.ctx.audio.explosion();
              h.ctx.audio.slam();
            }
            h.ctx.effects.ring(at, 12, 0x111111, 0.7);
            h.ctx.effects.inkStar(at.clone().setY(at.y + 1), 5, 0xf2d22e);
            h.ctx.effects.shardBurst(at.clone().setY(at.y + 1), 60, 14, 0x111111);
            if (auth) {
              h.enemies.areaDamage(at, 9, 260, 9, by);
              for (const e of h.enemies.enemies.values()) if (e.alive && e.pos.distanceTo(at) < 9) h.enemies.stun(e.id, 2.2);
            }
          },
        });
        break;
      }
      case 'wall':
        this.spawnWall(at, c ?? 0, now);
        break;
      case 'decoy':
        this.spawnDecoy(at, c ?? 0, now, by);
        break;
      case 'swarm':
        this.spawnSwarm(at, c ?? 0, by, auth);
        break;
      case 'step': {
        // A brush-stroke from where they stood to where they land; whoever stood in it is cut and staggered.
        const { yaw, scale } = unpackFacing(c ?? 0);
        const dist = scale * 10, dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        const to = new THREE.Vector3(at.x + dir.x * dist, 0, at.z + dir.z * dist);
        to.y = Math.max(terrainHeight(to.x, to.z), at.y);
        this.streak(at, to);
        h.ctx.effects.shardBurst(at.clone().setY(at.y + 1), 18, 5);
        h.ctx.effects.shardBurst(to.clone().setY(to.y + 1), 22, 6);
        h.ctx.effects.ring(to, 2.2, 0x111111, 0.35);
        if (!h.ctx.audio.power('step')) h.ctx.audio.transform();
        if (auth) {
          for (const e of h.enemies.enemies.values()) {
            if (!e.alive || Math.abs(e.pos.y - at.y) > 4 || !onStepPath(e.pos.x, e.pos.z, at.x, at.z, to.x, to.z, POWER.step.width + 0.3 * e.def.scale)) continue;
            h.enemies.applyDamage(e.id, POWER.step.damage, 0, false, dir, by);
            h.enemies.stun(e.id, POWER.step.stun);
          }
        }
        break;
      }
      case 'frost': {
        // A fan of freezing ink: everything in it is frozen where it stands.
        const { yaw, scale } = unpackFacing(c ?? 0);
        const k = scale || 1, range = POWER.frost.range * k, dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        for (const r of [0.4, 0.7, 1]) h.ctx.effects.slash(at, yaw, range * r, POWER.frost.half * 57.3, 0xbfe6ff, 0.5 + r * 0.6);
        for (let i = 0; i < 9; i++) {
          const a = yaw + (Math.random() - 0.5) * POWER.frost.half * 2, d = (0.25 + Math.random() * 0.75) * range;
          h.ctx.effects.shardBurst(new THREE.Vector3(at.x + Math.sin(a) * d, at.y + 0.9, at.z + Math.cos(a) * d), 7, 4, 0xd8f0ff);
        }
        if (!h.ctx.audio.power('frost')) {
          h.ctx.audio.chime(9);
          h.ctx.audio.chime(12);
        }
        for (const e of h.enemies.enemies.values()) {
          if (!e.alive || e.maskDef?.trait === 'unshakable' || Math.abs(e.pos.y - at.y) > 5 || !inFrostFan(e.pos.x, e.pos.z, at.x, at.z, yaw, range)) continue;
          const secs = POWER.frost.freeze * k * (e.kind === EnemyKind.Warden ? 0.5 : 1);
          this.frozen.set(e.id, now + secs);
          if (auth) {
            h.enemies.applyDamage(e.id, POWER.frost.damage, 0, false, dir, by);
            h.enemies.stun(e.id, POWER.frost.freeze * k);
          }
        }
        break;
      }
      case 'mend': {
        const k = c || 1, radius = POWER.mend.radius * k, lasts = POWER.mend.lasts * k;
        h.ctx.effects.flowerField(at, radius, lasts);
        h.ctx.effects.ring(at, radius, 0x5fae6a, 0.7);
        h.ctx.audio.bloom();
        const mesh = new THREE.Mesh(new THREE.RingGeometry(radius - 0.22, radius, 48), new THREE.MeshBasicMaterial({ color: 0x5fae6a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(at.x, terrainHeight(at.x, at.z) + 0.12, at.z);
        this.group.add(mesh);
        this.circles.push({ at: at.clone(), radius, born: now, until: now + lasts, mesh });
        break;
      }
      case 'vortex': {
        const k = c || 1, radius = POWER.vortex.radius * k;
        const mesh = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
        // Three broken rings of ink, each turning at its own pace.
        for (let i = 0; i < 3; i++) {
          const r = radius * (0.35 + i * 0.3);
          const inner = r - 0.28 - i * 0.06;
          const arc = new THREE.Mesh(mergeArcs(new THREE.RingGeometry(inner, r, 40, 1, i * 2.1, Math.PI * 0.78), new THREE.RingGeometry(inner, r, 40, 1, i * 2.1 + Math.PI, Math.PI * 0.78)), mat);
          arc.rotation.x = -Math.PI / 2;
          mesh.add(arc);
        }
        mesh.position.set(at.x, terrainHeight(at.x, at.z) + 0.18, at.z);
        this.group.add(mesh);
        this.whirls.push({ at: at.clone(), radius, born: now, until: now + POWER.vortex.lasts, by, mesh });
        h.ctx.effects.ring(at, radius, 0x111111, 0.6);
        if (!h.ctx.audio.power('vortex')) h.ctx.audio.tether();
        break;
      }
      default:
        break;
    }
  }

  /** The ink left hanging in the air along an Ink Step. */
  private streak(a: THREE.Vector3, b: THREE.Vector3): void {
    const len = a.distanceTo(b);
    if (len < 0.5 || !Number.isFinite(len)) return;
    const geo = new THREE.PlaneGeometry(len, 1.1, 12, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    // A ragged brush-stroke: thick where it starts, trailing to a point.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), t = x / len + 0.5;
      pos.setY(i, y * (1 - t * 0.8) + Math.sin(x * 2.3) * 0.12);
    }
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.copy(a).lerp(b, 0.5).setY((a.y + b.y) / 2 + 1);
    mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.streaks.push({ mesh, life: 0.45 });
  }

  /**
   * A blow lands on an enemy: the damage multiplier from Eagle Eye marks, and from ice. A frozen foe
   * shatters (half as much damage again, once), and the Hunter's Mark skill adds to anything stunned or frozen.
   */
  strike(enemyId: number): number {
    const h = this.host;
    let m = this.damageMul(enemyId);
    const e = h.enemies.enemies.get(enemyId);
    const frozen = (this.frozen.get(enemyId) ?? 0) > h.ctx.time;
    if (frozen) {
      m *= POWER.frost.shatter;
      this.frozen.delete(enemyId);
      if (e) {
        const mid = e.pos.clone().setY(e.pos.y + 1.2 * e.def.scale);
        h.ctx.effects.shardBurst(mid, 26, 8, 0xd8f0ff);
        h.ctx.effects.inkStar(mid, 1.1, 0xbfe6ff);
        h.ctx.audio.chime(14);
      }
    }
    if (frozen || (e && e.stun > 0)) m *= h.player.skills.controlDamage;
    return m;
  }

  private eagleEye(): void {
    const h = this.host;
    const until = h.ctx.time + 8;
    let n = 0;
    for (const e of h.enemies.enemies.values()) {
      if (!e.alive || e.pos.distanceTo(h.player.pos) > 120) continue;
      this.marks.set(e.id, until);
      n++;
    }
    h.toast(n ? `Eagle Eye: ${n} marked, they take 25% more damage` : 'Eagle Eye: no Yakshas nearby');
  }

  /** Damage multiplier for marked enemies. */
  damageMul(enemyId: number): number {
    return (this.marks.get(enemyId) ?? 0) > this.host.ctx.time ? 1.25 : 1;
  }

  bolt(at: THREE.Vector3): void {
    if (!Number.isFinite(at.x + at.y + at.z)) return;
    // A jagged column of ink lightning built from short boxes.
    const pts: THREE.Vector3[] = [];
    let p = at.clone().add(new THREE.Vector3(0, 60, 0));
    for (let i = 0; i < 12; i++) {
      pts.push(p.clone());
      p = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, -5, (Math.random() - 0.5) * 4));
    }
    pts.push(at.clone());
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 48, 0.45, 5, false);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff6c8 }));
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.bolts.push({ mesh, life: 0.35 });
  }

  private spawnWall(at: THREE.Vector3, yaw: number, now: number): void {
    const h = this.host;
    const width = 11;
    const geo = new THREE.PlaneGeometry(width, 3.6, 24, 4);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const base = terrainHeight(at.x, at.z);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      // Ragged brush top and a wobble along the stroke.
      const top = y > 1.7 ? (Math.sin(x * 3.1) * 0.35 + Math.sin(x * 7.7) * 0.2) : 0;
      pos.setXYZ(i, x, y + top, Math.sin(x * 0.9) * 0.25);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color: 0x111111, side: THREE.DoubleSide }));
    mesh.position.set(at.x, base + 1.8, at.z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.scale.y = 0.01;
    this.group.add(mesh);
    this.walls.push({ mesh, until: now + 9, born: now });
    const half = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(width / 2);
    h.enemies.walls.push({ a: at.clone().add(half), b: at.clone().sub(half), until: now + 9 });
    h.ctx.effects.shardBurst(at.clone().setY(base + 1), 24, 6);
    h.ctx.audio.slam();
  }

  private spawnDecoy(at: THREE.Vector3, yaw: number, now: number, by: string): void {
    const h = this.host;
    // Your double: your own hero's body (the ink-dark figure only if you wear none).
    const mine = h.player.model.currentLook.model;
    const model = new HeroModel(mine ? { ...DECOY_LOOK, model: mine } : DECOY_LOOK);
    model.addTo(h.ctx.scene);
    at.y = terrainHeight(at.x, at.z);
    model.root.position.copy(at);
    model.root.rotation.y = yaw;
    const id = `decoy:${by}:${this.decoySeq++}`;
    this.decoys.push({ id, model, pos: at.clone(), until: now + 8, hp: 120 });
    h.ctx.effects.shardBurst(at.clone().setY(at.y + 1), 30, 5);
    h.ctx.audio.transform();
  }

  /** Decoys appear to the AI as extra targets. */
  targets(): TargetInfo[] {
    return this.decoys.map((d) => ({ id: d.id, pos: d.pos, alive: d.hp > 0, crow: false, name: 'Decoy' }));
  }

  damageDecoy(id: string, dmg: number): boolean {
    const d = this.decoys.find((x) => x.id === id);
    if (!d) return false;
    d.hp -= dmg;
    this.host.ctx.effects.inkStar(d.pos.clone().setY(d.pos.y + 1.2), 0.8);
    return true;
  }

  private spawnSwarm(at: THREE.Vector3, yaw: number, by: string, auth: boolean): void {
    const h = this.host;
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    for (let i = 0; i < 14; i++) {
      // A swarm of fourteen little crows: the light figure built in code, not the raven model.
      const crow = new CrowModel(false);
      crow.root.scale.setScalar(0.45);
      const from = at.clone().add(new THREE.Vector3(0, 1.5, 0));
      const spread = (Math.random() - 0.5) * 1.3;
      const dir = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      const to = from.clone().addScaledVector(dir, 18 + Math.random() * 10).add(new THREE.Vector3(0, Math.random() * 3, 0));
      crow.root.position.copy(from);
      this.group.add(crow.root);
      this.swarm.push({ crow, from, to, t: -i * 0.03, dur: 0.9 + Math.random() * 0.4 });
    }
    if (!h.ctx.audio.power('swarm')) {
      h.ctx.audio.flap();
      h.ctx.audio.transform();
    }
    if (!auth) return;
    for (const e of h.enemies.enemies.values()) {
      if (!e.alive) continue;
      const d = new THREE.Vector3(e.pos.x - at.x, 0, e.pos.z - at.z);
      const dist = d.length();
      if (dist > 28 || dist < 0.1) continue;
      if (d.normalize().dot(fwd) < Math.cos(0.75)) continue;
      h.enemies.applyDamage(e.id, 35, 2, false, fwd, by);
      h.enemies.stun(e.id, 2.5);
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    const h = this.host;
    const now = h.ctx.time;
    for (const k of Object.keys(this.cooldown) as AbilityId[]) this.cooldown[k] = Math.max(0, this.cooldown[k] - dt);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].at <= now) {
        const p = this.pending[i];
        this.pending.splice(i, 1);
        p.run();
      }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.mesh.visible = Math.floor(b.life * 30) % 2 === 0;
      if (b.life <= 0) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      }
    }
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      const grow = Math.min(1, (now - w.born) / 0.3);
      const fade = Math.min(1, (w.until - now) / 0.5);
      w.mesh.scale.y = Math.max(0.01, Math.min(grow, fade));
      if (now >= w.until) {
        this.group.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.walls.splice(i, 1);
      }
    }
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      const anim = defaultAnimInput(terrainHeight);
      anim.dt = dt;
      anim.upper = 'bow';
      anim.action = 0.6 + Math.sin(now * 2) * 0.2;
      d.model.update(anim, new THREE.Vector3(Math.sin(d.model.root.rotation.y), 0, Math.cos(d.model.root.rotation.y)), true);
      if (now >= d.until || d.hp <= 0) {
        h.ctx.effects.shardBurst(d.pos.clone().setY(d.pos.y + 1), 40, 7);
        d.model.removeFrom(h.ctx.scene);
        d.model.dispose();
        this.decoys.splice(i, 1);
      }
    }
    for (let i = this.swarm.length - 1; i >= 0; i--) {
      const s = this.swarm[i];
      s.t += dt;
      const k = Math.max(0, s.t / s.dur);
      s.crow.root.position.lerpVectors(s.from, s.to, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 2, 0));
      s.crow.root.lookAt(s.to);
      s.crow.update(dt, 1, Math.sin(s.t * 9) * 0.4, 0, true);
      if (k >= 1) {
        h.ctx.effects.shardBurst(s.to, 6, 3);
        this.group.remove(s.crow.root);
        this.swarm.splice(i, 1);
      }
    }
    // Ink Step streaks fade.
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      s.life -= dt;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life / 0.45) * 0.9;
      if (s.life <= 0) {
        this.group.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.streaks.splice(i, 1);
      }
    }
    // Mending Circles heal whoever of ours stands in them (every player heals themselves, so friends are healed too).
    for (let i = this.circles.length - 1; i >= 0; i--) {
      const ci = this.circles[i];
      const p = h.player;
      if (!p.downed && Math.hypot(p.pos.x - ci.at.x, p.pos.z - ci.at.z) <= ci.radius && Math.abs(p.pos.y - ci.at.y) < 5) p.heal(POWER.mend.heal * dt);
      const fade = Math.min(1, (now - ci.born) / 0.3, (ci.until - now) / 0.6);
      (ci.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade) * (0.6 + Math.sin(now * 3) * 0.2);
      if (now >= ci.until) {
        this.group.remove(ci.mesh);
        ci.mesh.geometry.dispose();
        (ci.mesh.material as THREE.Material).dispose();
        this.circles.splice(i, 1);
      }
    }
    // Ink Vortexes drag Yakshas in (the heavy less, the unshakable not at all), then burst.
    for (let i = this.whirls.length - 1; i >= 0; i--) {
      const w = this.whirls[i];
      const life = (now - w.born) / (w.until - w.born);
      w.mesh.children.forEach((arc, j) => { arc.rotation.z += dt * (5 - j * 1.3) * (1 + life * 2); });
      w.mesh.scale.setScalar(Math.max(0.15, 1 - life * 0.75));
      if (h.ctx.isAuthority) {
        for (const e of h.enemies.enemies.values()) {
          if (!e.alive || e.maskDef?.trait === 'unshakable' || Math.abs(e.pos.y - w.at.y) > 6) continue;
          const heavy = e.kind === EnemyKind.Warden ? 0.3 : e.kind === EnemyKind.Brute ? 0.6 : 1;
          const [nx, nz] = vortexPull(e.pos.x, e.pos.z, w.at.x, w.at.z, w.radius, POWER.vortex.pull * heavy, dt);
          e.pos.x = nx;
          e.pos.z = nz;
        }
      }
      if (now >= w.until) {
        const mid = w.at.clone().setY(w.at.y + 1);
        h.ctx.effects.ring(w.at, POWER.vortex.burst, 0x111111, 0.5);
        h.ctx.effects.inkStar(mid, 3, 0x111111);
        h.ctx.effects.shardBurst(mid, 44, 11);
        h.ctx.audio.slam();
        h.ctx.shake(0.35);
        if (h.ctx.isAuthority) h.enemies.areaDamage(w.at, POWER.vortex.burst, POWER.vortex.damage, 0, w.by);
        this.group.remove(w.mesh);
        w.mesh.children.forEach((arc) => (arc as THREE.Mesh).geometry.dispose());
        ((w.mesh.children[0] as THREE.Mesh).material as THREE.Material).dispose();
        this.whirls.splice(i, 1);
      }
    }
    // Winter Brush's ice: a pale crystal round each frozen foe until it melts or is shattered.
    for (const [id, until] of this.frozen) {
      const e = h.enemies.enemies.get(id);
      let m = this.iceMeshes.get(id);
      if (!e || !e.alive || until < now) {
        this.frozen.delete(id);
        if (m) {
          this.group.remove(m);
          this.iceMeshes.delete(id);
        }
        continue;
      }
      if (!m) {
        m = new THREE.Mesh(this.iceGeo, this.iceMat);
        m.rotation.set(id * 1.3, id * 0.7, 0);
        this.group.add(m);
        this.iceMeshes.set(id, m);
      }
      const sc = e.def.scale;
      m.position.copy(e.pos).setY(e.pos.y + 1.05 * sc);
      m.scale.set(0.85 * sc, 1.35 * sc, 0.85 * sc);
    }
    for (const [id, m] of this.iceMeshes) {
      if (this.frozen.has(id)) continue;
      this.group.remove(m);
      this.iceMeshes.delete(id);
    }
    // Eagle Eye markers float above marked heads and show through walls.
    for (const [id, until] of this.marks) {
      const e = h.enemies.enemies.get(id);
      let m = this.markMeshes.get(id);
      if (!e || !e.alive || until < now) {
        this.marks.delete(id);
        if (m) {
          this.group.remove(m);
          this.markMeshes.delete(id);
        }
        continue;
      }
      if (!m) {
        m = new THREE.Mesh(this.markGeo, this.markMat);
        m.renderOrder = 10;
        this.group.add(m);
        this.markMeshes.set(id, m);
      }
      m.position.copy(e.pos).setY(e.pos.y + 2.7 * e.def.scale + Math.sin(now * 4) * 0.15);
      m.rotation.y = now * 2;
      m.scale.setScalar(Math.max(1, camera.position.distanceTo(m.position) / 25));
    }
  }

  /** HUD view: icon, key, cooldown fraction, readiness. */
  hudState(): { icon: string; name: string; cd: number; ready: boolean; ult: boolean }[] {
    return this.loadout.map((id) => {
      const def = ABILITIES[id];
      if (def.ultimate) {
        const c = Math.min(1, this.host.ultCharge / ULT_KILLS);
        return { icon: def.icon, name: def.name, cd: 1 - c, ready: c >= 1, ult: true };
      }
      return { icon: def.icon, name: def.name, cd: this.cooldown[id] / def.cooldown, ready: this.cooldown[id] <= 0, ult: false };
    });
  }

  clear(): void {
    for (const d of this.decoys) {
      d.model.removeFrom(this.host.ctx.scene);
      d.model.dispose();
    }
    this.decoys.length = 0;
    for (const w of this.walls) this.group.remove(w.mesh);
    this.walls.length = 0;
    this.pending.length = 0;
    this.marks.clear();
    for (const m of this.markMeshes.values()) this.group.remove(m);
    this.markMeshes.clear();
    for (const s of this.streaks) this.group.remove(s.mesh);
    this.streaks.length = 0;
    for (const ci of this.circles) this.group.remove(ci.mesh);
    this.circles.length = 0;
    for (const w of this.whirls) this.group.remove(w.mesh);
    this.whirls.length = 0;
    this.frozen.clear();
    for (const m of this.iceMeshes.values()) this.group.remove(m);
    this.iceMeshes.clear();
  }
}
