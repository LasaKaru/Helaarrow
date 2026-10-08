import * as THREE from 'three';
import { YakshaModel } from '../characters/YakshaModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import { EnemyKind } from '../../shared/rules';
import { segmentSphere, dampAngle } from '../core/math';
import type { GameContext } from './context';
import type { Hazards } from '../ai/Boss';

/** Arrow target ids for the seals (kept clear of enemy ids). */
export const SEAL_ID = 100000;
const SCALE = 20;
const SEAL_HP = 320;
const WALK = 2.2;

export type ColossusPhase = 'idle' | 'walking' | 'kneeling' | 'felled' | 'gone';

export interface ColossusHost {
  readonly ctx: GameContext;
  readonly hazards: Hazards;
  spawn(kind: EnemyKind, x: number, z: number): void;
  banner(title: string, sub: string): void;
  focus(pos: THREE.Vector3): void;
  reward(): void;
}

/**
 * The colossus incursion (README §11.5): a horizon giant walks into the
 * zone. Its footfalls throw shockwaves; two ink seals on its knees bring it
 * kneeling, which exposes the crown seal; breaking all three fells it. If
 * it reaches the heart of the zone it strides away again. The authority
 * simulates it; clients mirror the state it broadcasts.
 */
export class ColossusEvent {
  phase: ColossusPhase = 'idle';
  private model: YakshaModel | null = null;
  private readonly anim: AnimInput = defaultAnimInput(terrainHeight);
  readonly pos = new THREE.Vector3();
  private yaw = 0;
  private readonly seals: { mesh: THREE.Mesh; hp: number; bone: THREE.Object3D }[] = [];
  private stepT = 0;
  private slamT = 6;
  private addsT = 14;
  private t = 0;
  private sendT = 0;
  private kneel = 0;
  private readonly target = new THREE.Vector3();
  private readonly netPos = new THREE.Vector3();
  private netYaw = 0;
  private slamAt: THREE.Vector3 | null = null;
  private slamWait = 0;

  constructor(private readonly host: ColossusHost) {}

  get active(): boolean {
    return this.phase === 'walking' || this.phase === 'kneeling';
  }

  /** Begin the incursion from the zone edge facing `toward` (authority). */
  start(toward: THREE.Vector3): void {
    if (this.phase !== 'idle' && this.phase !== 'gone' && this.phase !== 'felled') return;
    const a = Math.atan2(toward.x, toward.z) + (Math.random() - 0.5) * 0.8;
    this.pos.set(Math.sin(a) * (PLAY_RADIUS - 10), 0, Math.cos(a) * (PLAY_RADIUS - 10));
    this.pos.y = terrainHeight(this.pos.x, this.pos.z);
    this.target.set(toward.x * 0.3, 0, toward.z * 0.3);
    this.yaw = Math.atan2(this.target.x - this.pos.x, this.target.z - this.pos.z);
    this.build();
    this.phase = 'walking';
    this.t = 0;
    this.host.banner('THE COLOSSUS WAKES', 'Shoot the glowing seals on its knees');
    this.host.focus(this.pos.clone().setY(this.pos.y + 25));
    this.host.ctx.audio.horn();
    this.host.ctx.shake(0.6);
  }

  private build(): void {
    this.dispose();
    const model = new YakshaModel({ scale: SCALE, body: 0x8a1020, armor: 0x2e2e36, weapon: 'club', crownSpikes: 12 });
    this.model = model;
    this.host.ctx.scene.add(model.root);
    const r = model.rig;
    const make = (bone: THREE.Object3D, y: number, z: number): void => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff2a3a }));
      mesh.position.set(0, y, z);
      bone.add(mesh);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.12, 24), new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide }));
      mesh.add(halo);
      this.seals.push({ mesh, hp: SEAL_HP, bone });
    };
    make(r.shinL, -0.03, 0.06);
    make(r.shinR, -0.03, 0.06);
    make(r.head, 0.22, 0.04);
  }

  /** Arrow test against live seals; the crown seal only counts while kneeling. */
  raycast(p0: THREE.Vector3, p1: THREE.Vector3): { id: number; t: number; head: boolean; root: THREE.Object3D } | null {
    if (!this.active || !this.model) return null;
    let best: { id: number; t: number; head: boolean; root: THREE.Object3D } | null = null;
    const c = new THREE.Vector3();
    this.seals.forEach((s, i) => {
      if (s.hp <= 0 || (i === 2 && this.phase !== 'kneeling')) return;
      s.mesh.getWorldPosition(c);
      const t = segmentSphere(p0, p1, c, 0.075 * SCALE * 1.3);
      if (t >= 0 && (!best || t < best.t)) best = { id: SEAL_ID + i, t, head: true, root: s.mesh };
    });
    return best;
  }

  /** Damage a seal (authority). */
  damage(id: number, dmg: number): void {
    const s = this.seals[id - SEAL_ID];
    if (!s || s.hp <= 0 || !this.active) return;
    if (id - SEAL_ID === 2 && this.phase !== 'kneeling') return;
    s.hp -= dmg;
    const p = s.mesh.getWorldPosition(new THREE.Vector3());
    this.host.ctx.effects.inkStar(p, 3, 0xff2a3a);
    if (s.hp <= 0) this.breakSeal(id - SEAL_ID, p);
  }

  private breakSeal(i: number, p: THREE.Vector3): void {
    const ctx = this.host.ctx;
    this.seals[i].mesh.visible = false;
    ctx.effects.shardBurst(p, 40, 14, 0xff2a3a);
    ctx.effects.confettiBurst(p, 30, [0xe0102f, 0x111111, 0xf2d22e], 12);
    ctx.audio.explosion();
    ctx.shake(0.6);
    if (i < 2 && this.seals[0].hp <= 0 && this.seals[1].hp <= 0 && this.phase === 'walking') {
      this.phase = 'kneeling';
      this.host.banner('IT KNEELS', 'The crown seal is exposed. Strike now!');
      ctx.audio.slam();
    }
    if (this.seals.every((s) => s.hp <= 0)) this.fell();
  }

  private fell(): void {
    this.phase = 'felled';
    this.t = 0;
    this.host.banner('COLOSSUS FELLED', 'The giant dissolves into ink');
    this.host.ctx.audio.victory();
    this.host.reward();
  }

  update(dt: number, camera: THREE.Camera): void {
    if (!this.model || this.phase === 'idle') return;
    const ctx = this.host.ctx;
    this.t += dt;
    if (ctx.isAuthority) this.simulate(dt);
    if (!this.model) return;
    if (!ctx.isAuthority) {
      this.pos.lerp(this.netPos, Math.min(1, dt * 5));
      this.yaw = dampAngle(this.yaw, this.netYaw, 5, dt);
    }
    // Animate.
    const a = this.anim;
    this.kneel += ((this.phase === 'kneeling' ? 1 : 0) - this.kneel) * Math.min(1, dt * 2);
    a.dt = dt;
    a.speed = this.phase === 'walking' ? WALK : 0;
    a.crouch = this.kneel;
    a.upper = 'club';
    a.actionStage = this.slamAt ? 1 : 0;
    a.action = this.slamAt ? Math.min(1, 1 - this.slamWait / 1.4) : 0;
    const root = this.model.root;
    root.position.copy(this.pos);
    root.position.y -= this.kneel * SCALE * 0.35;
    if (this.phase === 'felled') {
      const k = Math.min(1, this.t / 4);
      root.position.y -= k * SCALE * 1.2;
      root.scale.setScalar(SCALE * (1 - k * 0.6));
      if (Math.random() < dt * 30) ctx.effects.bubbleBurst(this.pos.clone().setY(this.pos.y + Math.random() * 30), 6, 4);
      if (k >= 1) {
        this.end('felled');
        return;
      }
    }
    root.rotation.y = this.yaw;
    this.model.update(a, false);
    for (const s of this.seals) {
      s.mesh.scale.setScalar(1 + Math.sin(this.t * 6) * 0.15);
      (s.mesh.children[0] as THREE.Mesh).lookAt(camera.position);
    }
    // The crown seal glows only when it can be hit.
    (this.seals[2].mesh.material as THREE.MeshBasicMaterial).color.set(this.phase === 'kneeling' ? 0xff2a3a : 0x553033);
  }

  private simulate(dt: number): void {
    const ctx = this.host.ctx;
    const targets = ctx.targets().filter((t) => t.alive);
    if (this.phase === 'walking') {
      const to = new THREE.Vector3(this.target.x - this.pos.x, 0, this.target.z - this.pos.z);
      if (to.length() < 8 || this.t > 240) {
        this.host.banner('THE COLOSSUS STRIDES AWAY', 'Its seals held. It will return.');
        this.end('gone');
        return;
      }
      this.yaw = dampAngle(this.yaw, Math.atan2(to.x, to.z), 0.4, dt);
      this.pos.x += Math.sin(this.yaw) * WALK * dt;
      this.pos.z += Math.cos(this.yaw) * WALK * dt;
      this.pos.y = terrainHeight(this.pos.x, this.pos.z);
      // Footfalls: a shockwave ring each stride.
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 2.4;
        const side = Math.random() < 0.5 ? 1 : -1;
        const foot = this.pos.clone().add(new THREE.Vector3(Math.cos(this.yaw) * side * 3, 0, -Math.sin(this.yaw) * side * 3));
        this.host.hazards.add('bwave', foot, 16, true);
        ctx.send({ k: 'fx', f: 'bwave', p: [foot.x, foot.y, foot.z], c: 16 });
        ctx.audio.slam();
        ctx.shake(0.35);
      }
    } else if (this.phase === 'kneeling') {
      // Hand slams at the nearest player, telegraphed by a filling disc.
      if (!this.slamAt) {
        this.slamT -= dt;
        const t = targets.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0];
        if (this.slamT <= 0 && t && t.pos.distanceTo(this.pos) < 60) {
          this.slamAt = t.pos.clone();
          this.slamWait = 1.4;
          this.host.hazards.add('bleap', this.slamAt, 1.4, true);
          ctx.send({ k: 'fx', f: 'bleap', p: [this.slamAt.x, this.slamAt.y, this.slamAt.z], c: 1.4 });
          ctx.audio.telegraph(1.4);
        }
      } else {
        this.slamWait -= dt;
        if (this.slamWait <= 0) {
          for (const t of targets) if (Math.hypot(t.pos.x - this.slamAt.x, t.pos.z - this.slamAt.z) < 6) ctx.damagePlayer(t.id, 30, this.slamAt);
          ctx.effects.ring(this.slamAt, 6, 0x111111, 0.5);
          ctx.effects.shardBurst(this.slamAt.clone().setY(this.slamAt.y + 0.5), 24, 9);
          ctx.audio.slam();
          ctx.shake(0.7);
          this.slamAt = null;
          this.slamT = 4.5;
        }
      }
      this.addsT -= dt;
      if (this.addsT <= 0 && targets.length) {
        this.addsT = 20;
        const t = targets[0];
        for (let i = 0; i < 3; i++) this.host.spawn(EnemyKind.Grunt, t.pos.x + (Math.random() - 0.5) * 24, t.pos.z + (Math.random() - 0.5) * 24);
      }
    }
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = 0.25;
      ctx.send({ k: 'colossus', v: this.state() });
    }
  }

  /** Network state: [phase, x, z, yaw, seal0, seal1, seal2]. */
  state(): number[] {
    const ph = ['idle', 'walking', 'kneeling', 'felled', 'gone'].indexOf(this.phase);
    return [ph, this.pos.x, this.pos.z, this.yaw, ...this.seals.map((s) => Math.max(0, s.hp))];
  }

  /** Mirror the authority's state (clients). */
  applyState(v: number[]): void {
    const phases: ColossusPhase[] = ['idle', 'walking', 'kneeling', 'felled', 'gone'];
    const ph = phases[v[0]] ?? 'idle';
    if (!this.model && (ph === 'walking' || ph === 'kneeling')) {
      this.pos.set(v[1], terrainHeight(v[1], v[2]), v[2]);
      this.yaw = v[3];
      this.build();
      this.host.banner('THE COLOSSUS WAKES', 'Shoot the glowing seals on its knees');
    }
    this.netPos.set(v[1], terrainHeight(v[1], v[2]), v[2]);
    this.netYaw = v[3];
    this.seals.forEach((s, i) => {
      const hp = v[4 + i] ?? s.hp;
      if (s.hp > 0 && hp <= 0) {
        s.mesh.visible = false;
        this.host.ctx.effects.shardBurst(s.mesh.getWorldPosition(new THREE.Vector3()), 40, 14, 0xff2a3a);
      }
      s.hp = hp;
    });
    if (ph === 'felled' && this.phase !== 'felled') {
      this.phase = 'felled';
      this.t = 0;
      this.host.banner('COLOSSUS FELLED', 'The giant dissolves into ink');
      this.host.reward();
    } else if (ph === 'gone' && this.model) this.end('gone');
    else if (ph === 'walking' || ph === 'kneeling') this.phase = ph;
  }

  private end(phase: ColossusPhase): void {
    if (this.host.ctx.isAuthority) this.host.ctx.send({ k: 'colossus', v: [phase === 'felled' ? 3 : 4, this.pos.x, this.pos.z, this.yaw, 0, 0, 0] });
    this.phase = phase;
    this.dispose();
  }

  dispose(): void {
    if (this.model) {
      this.host.ctx.scene.remove(this.model.root);
      this.model.dispose();
      this.model = null;
    }
    for (const s of this.seals) {
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    }
    this.seals.length = 0;
  }

  /** Reset for a new zone / session. */
  reset(): void {
    this.dispose();
    this.phase = 'idle';
    this.slamAt = null;
  }
}
