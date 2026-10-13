import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import type { ActiveContract } from './Story';
import type { Yaksha } from '../ai/Yaksha';
import type { MapMarker } from '../ui/MapView';

export interface ContractHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  /** Spawn a sentry (patrols, must notice you). */
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(xp: number, shards: number): void;
  sound(kind: 'appear' | 'done'): void;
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
    if (!this.target || this.target.removed) {
      if (this.host.authority && Math.hypot(p.x - g.x, p.z - g.z) < APPEAR) this.spawn(active);
      this.marker.visible = false;
      return;
    }
    const e = this.target;
    if (!e.alive) {
      this.done.add(active.key);
      this.marker.visible = false;
      const unseen = !e.aware;
      this.host.banner('TARGET ELIMINATED', unseen ? `${this.name} — unseen` : this.name);
      this.host.reward(unseen ? 400 : 250, unseen ? 150 : 80);
      this.host.sound('done');
      this.target = null;
      return;
    }
    this.marker.visible = true;
    this.marker.position.set(e.pos.x, e.pos.y + 3.4 * e.def.scale + Math.sin(this.t * 3) * 0.15, e.pos.z);
    this.marker.rotation.y += dt * 2;
  }

  private spawn(c: ActiveContract): void {
    const g = c.goal;
    const t = this.host.spawn(EnemyKind.Brute, g.x, g.z);
    if (!t) return;
    t.maxHp *= g.hp;
    t.hp = t.maxHp;
    t.noTakedown = !!g.boss;
    this.target = t;
    this.guards = [];
    for (let i = 0; i < g.guards; i++) {
      const a = (i / g.guards) * Math.PI * 2;
      const r = 5 + (i % 2) * 3;
      const kind = i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
      const e = this.host.spawn(kind, g.x + Math.sin(a) * r, g.z + Math.cos(a) * r);
      if (e) this.guards.push(e);
    }
    this.host.toast(`${this.name} is near — strike unseen for a bonus`);
    this.host.sound('appear');
  }

  private reset(): void {
    this.key = null;
    this.target = null;
    this.guards = [];
    this.marker.visible = false;
  }

  markers(): MapMarker[] {
    const e = this.target;
    return e?.alive ? [{ kind: 'boss', x: e.pos.x, z: e.pos.z, label: this.name }] : [];
  }
}
