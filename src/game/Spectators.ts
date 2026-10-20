import * as THREE from 'three';
import { Figures, lowerShape } from './Figures';
import { civilianLook, rng } from '../../shared/civilians';
import { SPECTATE, bowPose, cheerPose, type Reaction } from '../../shared/spectators';
import type { CityStyle } from '../../shared/terrain';
import type { PlayerLook } from '../../shared/protocol';

export interface SpectatorHost {
  groundAt(x: number, z: number): number;
  /** Live Yaksha positions near a point. */
  threats(x: number, z: number, r: number): THREE.Vector3[];
}

type State = 'arrive' | 'watch' | 'flee' | 'leave' | 'free';

interface Onlooker {
  state: State;
  group: string;
  look: PlayerLook;
  scale: number;
  lower: 0 | 1 | 2;
  /** Place relative to the group's focus (fights follow the archer) and the way to face there. */
  ox: number;
  oz: number;
  face: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  phase: number;
  /** Where they came from and leave to (relative to the focus). */
  fromX: number;
  fromZ: number;
  /** Current reaction and how long it has run. */
  react: Reaction | null;
  reactT: number;
  /** Fleeing: where to run to. */
  fleeX: number;
  fleeZ: number;
}

interface Group {
  id: string;
  focus: THREE.Vector3;
  /** Face the focus (a fight) or keep a fixed heading (looking down a range). */
  faceFocus: boolean;
}

/**
 * Onlookers (G5): a small pool of batched figures that gather to watch an
 * archery round or a fight near a town, cheer and gasp on cue, scatter from
 * Yakshas and come back, and wander off when it is over.
 */
export class Spectators {
  readonly group = new THREE.Group();
  private list: Onlooker[] = [];
  private groups = new Map<string, Group>();
  private figs: Figures;
  private rand = rng(5);
  private time = 0;
  private threatT = 0;
  private threats: THREE.Vector3[] = [];
  private style: CityStyle = 'tudor';
  private seed = 0;

  constructor(private readonly host: SpectatorHost) {
    this.figs = new Figures(this.group, SPECTATE.pool);
  }

  /** Dress onlookers for this land. */
  setStyle(style: CityStyle): void {
    this.style = style;
    this.clear();
  }

  /** Onlookers watching (not leaving) per group, or all of them (tests). */
  watching(id?: string): number {
    return this.list.filter((o) => (id === undefined || o.group === id) && (o.state === 'watch' || o.state === 'arrive')).length;
  }

  /** Everyone's state (tests). */
  states(): { group: string; state: State; react: Reaction | null; x: number; z: number }[] {
    return this.list.map((o) => ({ group: o.group, state: o.state, react: o.react, x: o.x, z: o.z }));
  }

  /** Onlookers within r of a point, and how many are cheering (crowd sound, G7). */
  near(x: number, z: number, r: number): { n: number; cheering: number } {
    let n = 0, cheering = 0;
    for (const o of this.list) {
      if (Math.hypot(o.x - x, o.z - z) >= r) continue;
      n++;
      if (o.react === 'cheer' && o.reactT >= 0) cheering++;
    }
    return { n, cheering };
  }

  has(id: string): boolean {
    return this.groups.has(id);
  }

  /**
   * Gather onlookers at places round a focus. `spots` are world positions;
   * they are kept relative to the focus, so moving the focus (a fight that
   * shifts) moves the ring with it.
   */
  gather(id: string, focus: THREE.Vector3, spots: { x: number; z: number; yaw: number }[], faceFocus: boolean): void {
    if (this.groups.has(id)) this.disperse(id);
    this.groups.set(id, { id, focus: focus.clone(), faceFocus });
    for (const s of spots) {
      if (this.list.length >= SPECTATE.pool) break;
      const { look } = civilianLook(this.style, this.seed++ * 31 + 900);
      const ox = s.x - focus.x, oz = s.z - focus.z;
      const d = Math.hypot(ox, oz) || 1;
      // Walk in from further out along the same bearing.
      const fromX = ox + (ox / d) * SPECTATE.approach, fromZ = oz + (oz / d) * SPECTATE.approach;
      this.list.push({
        state: 'arrive', group: id, look, scale: look.height, lower: lowerShape(look), ox, oz, face: s.yaw,
        x: focus.x + fromX, z: focus.z + fromZ, yaw: Math.atan2(-ox, -oz), speed: 0, phase: this.rand() * 6.28,
        fromX, fromZ, react: null, reactT: 0, fleeX: 0, fleeZ: 0,
      });
    }
    this.restyle();
  }

  /** Move a group's focus (the ring round a fight follows the archer). */
  follow(id: string, focus: THREE.Vector3): void {
    this.groups.get(id)?.focus.copy(focus);
  }

  /** Everyone in a group (or everyone) reacts; `share` of them, picked at random. */
  react(kind: Reaction, id?: string, share = 1): void {
    for (const o of this.list) {
      if ((id !== undefined && o.group !== id) || o.state !== 'watch') continue;
      if (this.rand() > share) continue;
      o.react = kind;
      // A ripple, not a drill: everyone starts a beat apart.
      o.reactT = -this.rand() * 0.35;
    }
  }

  /** The show is over: everyone walks off. */
  disperse(id: string): void {
    for (const o of this.list) if (o.group === id && o.state !== 'free') o.state = 'leave';
    this.groups.delete(id);
  }

  clear(): void {
    this.list = [];
    this.groups.clear();
    for (let i = 0; i < SPECTATE.pool; i++) this.figs.hide(i);
    this.figs.commit();
  }

  /** Re-tint the batch after the roster changed. */
  private restyle(): void {
    this.list.forEach((o, i) => this.figs.setLook(i, o.look));
    this.figs.commitColors();
  }

  update(dt: number, camera: THREE.Vector3): void {
    if (!this.list.length) return;
    this.time += dt;
    this.threatT -= dt;
    if (this.threatT <= 0) {
      this.threatT = 0.3;
      const c = this.list[0];
      this.threats = this.host.threats(c.x, c.z, 80);
    }
    for (const o of this.list) {
      const g = this.groups.get(o.group);
      const fx = g ? g.focus.x : o.x - o.ox, fz = g ? g.focus.z : o.z - o.oz;
      // A Yaksha coming at them: run, then come back once it is gone.
      if (o.state === 'watch' || o.state === 'arrive') {
        for (const t of this.threats) {
          const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz);
          if (d < SPECTATE.panic) {
            o.state = 'flee';
            o.react = null;
            o.fleeX = o.x + (dx / (d || 1)) * SPECTATE.flee;
            o.fleeZ = o.z + (dz / (d || 1)) * SPECTATE.flee;
            break;
          }
        }
      }
      let tx = fx + o.ox, tz = fz + o.oz, pace: number = SPECTATE.walk;
      if (o.state === 'flee') { tx = o.fleeX; tz = o.fleeZ; pace = SPECTATE.run; }
      if (o.state === 'leave') { tx = fx + o.fromX; tz = fz + o.fromZ; }
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      if (o.state !== 'watch' && d > 0.3) {
        const step = Math.min(d, pace * dt);
        o.x += (dx / d) * step;
        o.z += (dz / d) * step;
        o.yaw = Math.atan2(dx, dz);
        o.speed = pace;
      } else {
        o.speed = 0;
        if (o.state === 'arrive') o.state = 'watch';
        else if (o.state === 'flee') o.state = this.threats.some((t) => Math.hypot(t.x - o.x, t.z - o.z) < SPECTATE.panic * 1.5) ? 'flee' : 'arrive';
        else if (o.state === 'leave') o.state = 'free';
        if (o.state === 'watch') {
          // A fight ring keeps facing the archer even as they move; slipping back to place if the ring shifted.
          const want = g?.faceFocus ? Math.atan2(fx - o.x, fz - o.z) : o.face;
          let dy = want - o.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          o.yaw += dy * Math.min(1, dt * 4);
          if (d > 1.5) o.state = 'arrive';
        }
      }
      if (o.react) {
        o.reactT += dt;
        const len = o.react === 'cheer' ? SPECTATE.cheer : o.react === 'gasp' ? SPECTATE.gasp : SPECTATE.bow;
        if (o.reactT > len) o.react = null;
      }
    }
    // Drop everyone who has gone.
    if (this.list.some((o) => o.state === 'free')) {
      this.list = this.list.filter((o) => o.state !== 'free');
      for (let i = this.list.length; i < SPECTATE.pool; i++) this.figs.hide(i);
      this.restyle();
    }
    this.list.forEach((o, i) => this.draw(i, o, camera));
    this.figs.commit();
  }

  private draw(i: number, o: Onlooker, camera: THREE.Vector3): void {
    if (Math.hypot(o.x - camera.x, o.z - camera.z) > 120) {
      this.figs.hide(i);
      return;
    }
    const y = this.host.groundAt(o.x, o.z);
    const t = this.time + o.phase;
    const swing = o.speed > 0.3 ? Math.sin(t * (o.speed > 3 ? 9 : 5.5)) * (o.speed > 3 ? 0.9 : 0.5) : 0;
    let hop = 0, arms: [number, number] | undefined, bend = 0;
    if (o.react === 'cheer' && o.reactT >= 0) {
      const c = cheerPose(o.reactT, o.phase);
      hop = c.hop;
      arms = [c.arms, c.arms];
    } else if (o.react === 'gasp' && o.reactT >= 0) {
      // Hands to the face, leaning back.
      arms = [-2.6, -2.6];
      bend = -0.15;
    } else if (o.react === 'thank' && o.reactT >= 0) {
      bend = bowPose(o.reactT);
      arms = [-0.4, -0.4];
    } else if (o.speed < 0.3) {
      // Watching: arms folded or hands on hips, a little sway.
      arms = [-0.5 + Math.sin(t * 0.7) * 0.05, -0.5];
    }
    this.figs.pose(i, { x: o.x, y: y + hop, z: o.z, yaw: o.yaw, scale: o.scale, lower: o.lower, swing, arms, bend });
  }
}
