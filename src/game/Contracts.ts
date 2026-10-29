import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import type { ActiveContract } from './Story';
import type { Yaksha } from '../ai/Yaksha';
import type { MapMarker } from '../ui/MapView';
import { GUARD_LOOKS, RED_RAIN, VILLAINS, bossPhase, phasesFor } from '../../shared/villains';
import type { BarkKey } from '../../shared/barks';
import type { GameEvent } from '../../shared/protocol';

export interface ContractHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  /** Spawn a sentry (patrols, must notice you). */
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(xp: number, shards: number): void;
  sound(kind: 'appear' | 'done' | 'escape' | 'phase' | 'rain'): void;
  /** Spawn a Yaksha that hunts at once (boss summons). */
  summon(kind: EnemyKind, x: number, z: number): Yaksha | null;
  despawn(e: Yaksha): void;
  /** Exits a fleeing target runs for (city gates). */
  exits(): THREE.Vector3[];
  damagePlayer(dmg: number, from: THREE.Vector3): void;
  ring(pos: THREE.Vector3, radius: number, color: number): void;
  bark(key: BarkKey, pos: THREE.Vector3, speaker: string): void;
  /** Co-op: tell partners about the target. */
  send(e: GameEvent): void;
  /** Co-op: find an enemy by id (partners mirror the host's target). */
  enemy(id: number): Yaksha | undefined;
  /** A Red Quill duel begins (J5): the villain's entrance. */
  villain?(name: string, title: string, line: string, e: Yaksha): void;
  /** A villain calls out a new phase's line mid-fight (V1: spoken when it has a take). */
  taunt?(name: string, line: string): void;
}

interface Rain {
  pos: THREE.Vector3;
  t: number;
  mesh: THREE.Mesh;
}

/** Targets appear when you come this close to their post. */
const APPEAR = 120;

/**
 * Assassination contracts (README §5.6, Act V): a named target — a Red
 * Quill lieutenant wearing a Sanni mask — patrols its post with a guard of
 * sentries. A red marker floats over the target; strike it down (unseen for
 * a bonus) to finish the story step.
 */
export class Contracts {
  readonly group = new THREE.Group();
  private key: string | null = null;
  private name = '';
  private target: Yaksha | null = null;
  private guards: Yaksha[] = [];
  private readonly done = new Set<string>();
  private readonly marker: THREE.Mesh;
  private t = 0;
  private boss = false;
  private phase = 0;
  private summons: Yaksha[] = [];
  private rainT = 0;
  private rains: Rain[] = [];
  private respawnT = 0;
  private readonly rainGeo = new THREE.RingGeometry(0.85, 1, 40);
  /** Partners: the host's target (enemy id + name) and targets already eliminated. */
  private remoteTarget: { id: number; name: string } | null = null;
  private readonly remoteDone = new Set<string>();
  private readonly rainMat = new THREE.MeshBasicMaterial({ color: 0xe0102f, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });

  constructor(private readonly host: ContractHost) {
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 4), new THREE.MeshBasicMaterial({ color: 0xe0102f, depthTest: false, transparent: true }));
    this.marker.rotation.x = Math.PI;
    this.marker.renderOrder = 5;
    this.marker.visible = false;
    this.group.add(this.marker);
  }

  isDone(key: string): boolean {
    return this.done.has(key);
  }

  /** Where the live target is. */
  pos(key: string): [number, number] | null {
    return this.key === key && this.target?.alive ? [this.target.pos.x, this.target.pos.z] : null;
  }

  update(dt: number, active: ActiveContract | null): void {
    this.t += dt;
    if (!this.host.authority) {
      this.clientUpdate(dt, active);
      return;
    }
    if (!active || this.done.has(active.key)) {
      this.marker.visible = false;
      if (!active) this.reset();
      return;
    }
    if (this.key !== active.key) {
      this.reset();
      this.key = active.key;
      this.name = active.goal.name;
    }
    const g = active.goal;
    const p = this.host.playerPos();
    this.respawnT -= dt;
    if (!this.target || this.target.removed) {
      if (this.host.authority && this.respawnT <= 0 && Math.hypot(p.x - g.x, p.z - g.z) < APPEAR) this.spawn(active);
      this.marker.visible = false;
      return;
    }
    const e = this.target;
    if (!e.alive) {
      this.done.add(active.key);
      this.marker.visible = false;
      const unseen = !e.aware && !this.boss;
      this.host.banner('TARGET ELIMINATED', unseen ? `${this.name} — unseen` : this.name);
      this.host.reward(unseen ? 400 : this.boss ? 800 : 250, unseen ? 150 : this.boss ? 400 : 80);
      this.host.sound('done');
      this.host.send({ k: 'contract', s: 'done', e: e.id, n: this.name });
      this.clearRain();
      for (const s of this.summons) if (s.alive) this.host.despawn(s);
      this.summons = [];
      this.target = null;
      return;
    }
    if (this.boss) this.bossUpdate(dt, e, p);
    else if (e.aware && !e.fleeTo && e.alive) {
      // Spotted: the lieutenant runs for the nearest gate.
      let best: THREE.Vector3 | null = null, bd = Infinity;
      for (const x of this.host.exits()) {
        const d = x.distanceTo(e.pos);
        if (d < bd) {
          bd = d;
          best = x;
        }
      }
      if (best) {
        e.fleeTo = best.clone();
        this.host.bark('flee', e.pos.clone().setY(e.pos.y + 2.3), `contract-${this.name}`);
        this.host.toast(`${this.name} is fleeing — stop them before they reach the gate!`);
      }
    }
    if (e.escaped) {
      this.host.send({ k: 'contract', s: 'escape', e: e.id, n: this.name });
      this.host.despawn(e);
      this.target = null;
      this.marker.visible = false;
      this.respawnT = 25;
      this.host.banner('TARGET ESCAPED', `${this.name} will return to their post`);
      this.host.sound('escape');
      return;
    }
    this.marker.visible = true;
    this.marker.position.set(e.pos.x, e.pos.y + (e.isHuman ? 2.9 : 3.4 * e.def.scale) + Math.sin(this.t * 3) * 0.15, e.pos.z);
    this.marker.rotation.y += dt * 2;
  }

  private spawn(c: ActiveContract): void {
    const g = c.goal;
    const t = this.host.spawn(EnemyKind.Brute, g.x, g.z);
    if (!t) return;
    t.maxHp *= g.hp;
    t.hp = t.maxHp;
    t.noTakedown = !!g.boss;
    const v = VILLAINS[g.name];
    if (v) t.setHuman(v.look, v.weapon, v.scale);
    this.target = t;
    this.boss = !!g.boss;
    this.phase = 0;
    this.summons = [];
    if (this.boss) {
      // The final duel: Ashgrave hunts you from the start.
      t.aware = true;
      t.alert = 1;
      const first = phasesFor(this.name)[0];
      this.host.banner(first.title, first.line);
      this.host.villain?.(this.name, first.title, first.line, t);
    }
    this.guards = [];
    for (let i = 0; i < g.guards; i++) {
      const a = (i / g.guards) * Math.PI * 2;
      const r = 5 + (i % 2) * 3;
      const kind = i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
      const e = this.host.spawn(kind, g.x + Math.sin(a) * r, g.z + Math.cos(a) * r);
      if (e) {
        // The Red Quill's own: masked cultists with blades, and corrupted watchmen with slings.
        const gl = GUARD_LOOKS[kind === EnemyKind.Thrower ? 'watch' : 'cultist'];
        if (!this.boss) e.setHuman(gl.look, gl.weapon, gl.scale);
        this.guards.push(e);
      }
    }
    this.host.toast(`${this.name} is near — strike unseen for a bonus`);
    this.host.sound('appear');
    this.host.send({ k: 'contract', s: 'spawn', e: t.id, n: this.name });
  }

  /** Co-op: a contract event from the host. */
  remote(e: Extract<GameEvent, { k: 'contract' }>): void {
    if (e.s === 'spawn') {
      this.remoteTarget = { id: e.e, name: e.n };
      this.host.toast(`${e.n} is near — strike unseen for a bonus`);
    } else {
      this.remoteTarget = null;
      this.marker.visible = false;
      if (e.s === 'done') {
        this.remoteDone.add(e.n);
        this.host.banner('TARGET ELIMINATED', e.n);
        this.host.reward(250, 80);
        this.host.sound('done');
      } else {
        this.host.banner('TARGET ESCAPED', `${e.n} will return to their post`);
      }
    }
  }

  /** Partners: dress the host's target, float the marker, and finish matching story steps. */
  private clientUpdate(dt: number, active: ActiveContract | null): void {
    if (active && this.remoteDone.has(active.goal.name)) this.done.add(active.key);
    const r = this.remoteTarget;
    const e = r ? this.host.enemy(r.id) : undefined;
    if (!r || !e || !e.alive) {
      this.marker.visible = false;
      return;
    }
    const v = VILLAINS[r.name];
    if (v && !e.isHuman) e.setHuman(v.look, v.weapon, v.scale);
    this.marker.visible = true;
    this.marker.position.set(e.pos.x, e.pos.y + (e.isHuman ? 2.9 : 3.4 * e.def.scale) + Math.sin(this.t * 3) * 0.15, e.pos.z);
    this.marker.rotation.y += dt * 2;
  }

  /** Lord Ashgrave's phases: summons with a shield, then red rain. */
  private bossUpdate(dt: number, e: Yaksha, p: THREE.Vector3): void {
    const ph = bossPhase(e.hp01, phasesFor(this.name));
    if (ph > this.phase) {
      this.phase = ph;
      const def = phasesFor(this.name)[ph];
      this.host.banner(def.title, def.line);
      this.host.taunt?.(this.name, def.line);
      this.host.sound('phase');
      for (let i = 0; i < def.summons; i++) {
        const a = (i / def.summons) * Math.PI * 2;
        const s = this.host.summon(i % 2 ? EnemyKind.Grunt : EnemyKind.Thrower, e.pos.x + Math.sin(a) * 7, e.pos.z + Math.cos(a) * 7);
        if (s) this.summons.push(s);
      }
      this.rainT = 2;
    }
    const def = phasesFor(this.name)[this.phase];
    // Shielded while his summons stand.
    this.summons = this.summons.filter((s) => s.alive && !s.removed);
    e.invuln = this.summons.length > 0;
    e.speedMul = def.speed;
    if (e.invuln && Math.random() < dt * 3) this.host.ring(e.pos, 2.4 * e.def.scale, 0xe0102f);
    // Red rain on the player.
    if (def.rain > 0) {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        this.rainT = def.rain;
        const at = p.clone();
        const mesh = new THREE.Mesh(this.rainGeo, this.rainMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(at.x, at.y + 0.1, at.z);
        mesh.scale.setScalar(RED_RAIN.radius);
        this.group.add(mesh);
        this.rains.push({ pos: at, t: RED_RAIN.warn, mesh });
        this.host.sound('rain');
      }
    }
    for (let i = this.rains.length - 1; i >= 0; i--) {
      const r = this.rains[i];
      r.t -= dt;
      r.mesh.scale.setScalar(RED_RAIN.radius * (0.4 + 0.6 * (1 - r.t / RED_RAIN.warn)));
      if (r.t > 0) continue;
      this.host.ring(r.pos, RED_RAIN.radius, 0xb00d1e);
      if (Math.hypot(p.x - r.pos.x, p.z - r.pos.z) < RED_RAIN.radius) this.host.damagePlayer(RED_RAIN.dmg, r.pos.clone().setY(r.pos.y + 6));
      this.group.remove(r.mesh);
      this.rains.splice(i, 1);
    }
  }

  private clearRain(): void {
    for (const r of this.rains) this.group.remove(r.mesh);
    this.rains = [];
  }

  /** Boss bar for Ashgrave. */
  bossBar(): { name: string; hp: number } | null {
    return this.boss && this.target?.alive ? { name: this.name.toUpperCase(), hp: this.target.hp01 } : null;
  }

  private reset(): void {
    this.clearRain();
    this.respawnT = 0;
    this.boss = false;
    this.summons = [];
    this.key = null;
    this.target = null;
    this.guards = [];
    this.marker.visible = false;
  }

  markers(): MapMarker[] {
    const r = this.remoteTarget;
    const re = r ? this.host.enemy(r.id) : undefined;
    if (r && re?.alive) return [{ kind: 'boss', x: re.pos.x, z: re.pos.z, label: r.name }];
    const e = this.target;
    return e?.alive ? [{ kind: 'boss', x: e.pos.x, z: e.pos.z, label: this.name }] : [];
  }
}
