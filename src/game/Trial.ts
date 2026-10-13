import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { trialTotal } from '../../shared/story';
import type { ActiveTrial } from './Story';

export interface TrialHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  playerDowned(): boolean;
  /** Spawn a trial Yaksha (authority only); returns its id. */
  spawn(kind: EnemyKind, x: number, z: number, masked: boolean): number | null;
  alive(id: number): boolean;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  waveStinger(): void;
  victory(): void;
}

/**
 * Arena trials (README §5.6): step into the ring and hold it against waves.
 * The host spawns each wave around the ring when the last one falls; leaving
 * the arena, going down, or running out of time fails the trial (step back in
 * to retry). Co-op clients without authority count their own banishes inside
 * the ring instead.
 */
export class TrialRunner {
  private key: string | null = null;
  private wave = -1;
  private readonly ids = new Set<number>();
  private t = 0;
  private kills = 0;
  private cooldown = 0;
  private readonly won = new Set<string>();

  constructor(private readonly host: TrialHost) {}

  get running(): boolean {
    return this.key !== null;
  }

  done(key: string): boolean {
    return this.won.has(key);
  }

  /** HUD status for the running trial. */
  status(key: string): string | null {
    if (this.key !== key) return null;
    const a = this.active;
    if (!a) return null;
    const total = a.goal.waves.length;
    const left = this.host.authority ? this.ids.size : Math.max(0, trialTotal(a.goal.waves) - this.kills);
    const time = a.goal.time ? ` · ${Math.max(0, Math.ceil(a.goal.time - this.t))}s` : '';
    return this.host.authority ? `wave ${Math.min(this.wave + 1, total)}/${total} · ${left} left${time}` : `${left} left${time}`;
  }

  private active: ActiveTrial | null = null;

  /** A local banish (clients count these toward the trial). */
  onBanish(pos: THREE.Vector3): void {
    const a = this.active;
    if (!a || this.key === null || this.host.authority) return;
    if (Math.hypot(pos.x - a.goal.x, pos.z - a.goal.z) < a.goal.radius * 1.6) this.kills++;
  }

  update(dt: number, a: ActiveTrial | null): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!a || this.won.has(a.key)) {
      if (this.key) this.stop();
      this.active = a;
      return;
    }
    this.active = a;
    const g = a.goal;
    const p = this.host.playerPos();
    const d = Math.hypot(p.x - g.x, p.z - g.z);
    if (this.key !== a.key) {
      if (this.key) this.stop();
      if (d < g.radius && this.cooldown <= 0 && !this.host.playerDowned()) this.start(a);
      return;
    }
    this.t += dt;
    if (this.host.playerDowned()) return this.fail('You fell in the arena');
    if (d > g.radius * 2.6) return this.fail('You left the arena');
    if (g.time && this.t > g.time) return this.fail('Time ran out');
    if (!this.host.authority) {
      // Clients ask the host for each wave once their own banishes have cleared the last one.
      if (this.kills < trialTotal(g.waves.slice(0, this.wave + 1))) return;
      this.wave++;
      if (this.wave >= g.waves.length) this.win(a);
      else this.spawnWave(a);
      return;
    }
    for (const id of [...this.ids]) if (!this.host.alive(id)) this.ids.delete(id);
    if (this.ids.size > 0) return;
    this.wave++;
    if (this.wave >= g.waves.length) this.win(a);
    else this.spawnWave(a);
  }

  private start(a: ActiveTrial): void {
    this.key = a.key;
    this.wave = 0;
    this.t = 0;
    this.kills = 0;
    this.ids.clear();
    this.host.banner(`TRIAL · ${a.goal.name.toUpperCase()}`, `${a.goal.waves.length} waves${a.goal.time ? ` · ${a.goal.time}s` : ''} · hold the ring`);
    this.spawnWave(a);
  }

  private spawnWave(a: ActiveTrial): void {
    const g = a.goal;
    const [grunts, throwers, brutes, masked] = g.waves[this.wave];
    const list: [EnemyKind, boolean][] = [];
    for (let i = 0; i < grunts; i++) list.push([EnemyKind.Grunt, false]);
    for (let i = 0; i < throwers; i++) list.push([EnemyKind.Thrower, false]);
    for (let i = 0; i < brutes; i++) list.push([EnemyKind.Brute, false]);
    for (let i = 0; i < masked; i++) list.push([i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt, true]);
    const base = Math.random() * Math.PI * 2;
    list.forEach(([kind, mask], i) => {
      const ang = base + (i / list.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const r = g.radius * (0.7 + Math.random() * 0.25);
      const id = this.host.spawn(kind, g.x + Math.cos(ang) * r, g.z + Math.sin(ang) * r, mask);
      if (id !== null) this.ids.add(id);
    });
    if (this.wave > 0) {
      this.host.waveStinger();
      this.host.toast(`Wave ${this.wave + 1} / ${g.waves.length}`);
    }
  }

  private win(a: ActiveTrial): void {
    this.won.add(a.key);
    this.host.banner('TRIAL COMPLETE', a.goal.name);
    this.host.victory();
    this.key = null;
  }

  private fail(why: string): void {
    this.host.toast(`${why} — trial failed. Step back into the ring to try again.`);
    this.stop();
    this.cooldown = 4;
  }

  private stop(): void {
    // Survivors stay in the world as ordinary roaming Yakshas.
    this.key = null;
    this.ids.clear();
    this.wave = -1;
  }
}
