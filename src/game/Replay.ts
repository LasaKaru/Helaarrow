import * as THREE from 'three';
import type { AnimInput } from '../characters/Humanoid';
import type { Player } from '../player/Player';
import type { Yaksha } from '../ai/Yaksha';
import type { AIState } from '../ai/Yaksha';

/** One enemy's pose in a frame: id, x, y, z, yaw, vx, vz, state, stateT. */
type EnemyPose = [number, number, number, number, number, number, number, AIState, number];

interface PlayerPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimInput;
  aim: [number, number, number];
  drawing: boolean;
}

export interface ReplayFrame {
  t: number;
  player: PlayerPose;
  enemies: EnemyPose[];
}

/**
 * Kill-cam (README §16.4): a rolling buffer of the last few seconds of
 * poses, and a player that puts them back on the live models while the
 * world is frozen, then restores everything as it was.
 */
export class Replay {
  private readonly frames: ReplayFrame[] = [];
  private sampleT = 0;
  /** Playback state. */
  private play: ReplayFrame[] | null = null;
  private playT = 0;
  private saved: { enemies: Map<number, EnemyPose>; hidden: Yaksha[]; player: PlayerPose } | null = null;
  private onDone: (() => void) | null = null;
  killerId: number | null = null;
  readonly focus = new THREE.Vector3();
  readonly killerPos = new THREE.Vector3();
  readonly killerFwd = new THREE.Vector3(0, 0, 1);

  constructor(private readonly seconds = 5, private readonly hz = 30) {}

  get playing(): boolean {
    return this.play !== null;
  }

  private posePlayer(p: Player): PlayerPose {
    const s = p.pose();
    return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, anim: s.anim, aim: s.aim, drawing: s.drawing };
  }

  private poseEnemy(e: Yaksha): EnemyPose {
    return [e.id, e.pos.x, e.pos.y, e.pos.z, e.yaw, e.vel.x, e.vel.z, e.state, e.stateT];
  }

  /** Sample the world (call every frame while playing normally). */
  record(dt: number, time: number, player: Player, enemies: Iterable<Yaksha>): void {
    if (this.play) return;
    this.sampleT -= dt;
    if (this.sampleT > 0) return;
    this.sampleT = 1 / this.hz;
    const list: EnemyPose[] = [];
    for (const e of enemies) list.push(this.poseEnemy(e));
    this.frames.push({ t: time, player: this.posePlayer(player), enemies: list });
    while (this.frames.length && this.frames[0].t < time - this.seconds) this.frames.shift();
  }

  clear(): void {
    this.frames.length = 0;
  }

  /** Start playback of the buffered seconds; the killer is the enemy nearest `from` at the end. */
  start(player: Player, enemies: Map<number, Yaksha>, from: THREE.Vector3 | null, done: () => void): boolean {
    if (this.frames.length < 10) return false;
    this.play = this.frames.slice();
    this.playT = this.play[0].t;
    this.onDone = done;
    const last = this.play[this.play.length - 1];
    this.killerId = null;
    if (from) {
      let best = 9;
      for (const p of last.enemies) {
        const d = Math.hypot(p[1] - from.x, p[3] - from.z);
        if (d < best) {
          best = d;
          this.killerId = p[0];
        }
      }
    }
    const inReplay = new Set<number>();
    for (const f of this.play) for (const p of f.enemies) inReplay.add(p[0]);
    const savedEnemies = new Map<number, EnemyPose>();
    const hidden: Yaksha[] = [];
    for (const e of enemies.values()) {
      savedEnemies.set(e.id, this.poseEnemy(e));
      if (!inReplay.has(e.id)) {
        e.model.root.visible = false;
        hidden.push(e);
      }
    }
    this.saved = { enemies: savedEnemies, hidden, player: this.posePlayer(player) };
    return true;
  }

  /** Advance playback; returns false when it has finished. */
  update(dt: number, player: Player, enemies: Map<number, Yaksha>, camera: THREE.Camera): boolean {
    const frames = this.play;
    if (!frames) return false;
    this.playT += dt;
    let i = frames.findIndex((f) => f.t >= this.playT);
    if (i < 0) {
      this.finish(player, enemies, camera);
      return false;
    }
    i = Math.max(0, i);
    const f = frames[i];
    player.applyPose(f.player.x, f.player.y, f.player.z, f.player.yaw, f.player.anim, f.player.aim, f.player.drawing, dt);
    this.focus.set(f.player.x, f.player.y + 1.2, f.player.z);
    // Only the Yakshas that existed at this moment are shown.
    const present = new Set(f.enemies.map((p) => p[0]));
    for (const e of enemies.values()) e.model.root.visible = present.has(e.id);
    for (const p of f.enemies) {
      const e = enemies.get(p[0]);
      if (!e) continue;
      e.pos.set(p[1], p[2], p[3]);
      e.yaw = p[4];
      e.vel.set(p[5], 0, p[6]);
      e.state = p[7];
      e.stateT = p[8];
      e.model.root.visible = true;
      e.animate(dt, camera);
      if (p[0] === this.killerId) {
        this.killerPos.set(p[1], p[2], p[3]);
        this.killerFwd.set(Math.sin(p[4]), 0, Math.cos(p[4]));
      }
    }
    return true;
  }

  /** Skip to the end. */
  stop(player: Player, enemies: Map<number, Yaksha>, camera: THREE.Camera): void {
    if (this.play) this.finish(player, enemies, camera);
  }

  private finish(player: Player, enemies: Map<number, Yaksha>, camera: THREE.Camera): void {
    const s = this.saved;
    this.play = null;
    this.saved = null;
    if (s) {
      for (const e of s.hidden) e.model.root.visible = true;
      for (const e of enemies.values()) e.model.root.visible = true;
      for (const [id, p] of s.enemies) {
        const e = enemies.get(id);
        if (!e) continue;
        e.pos.set(p[1], p[2], p[3]);
        e.yaw = p[4];
        e.vel.set(p[5], 0, p[6]);
        e.state = p[7];
        e.stateT = p[8];
        e.animate(0, camera);
      }
      const pp = s.player;
      player.applyPose(pp.x, pp.y, pp.z, pp.yaw, pp.anim, pp.aim, pp.drawing, 0);
    }
    this.clear();
    const cb = this.onDone;
    this.onDone = null;
    cb?.();
  }
}
