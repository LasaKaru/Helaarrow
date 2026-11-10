import * as THREE from 'three';
import type { Action, InputLike } from '../core/Input';
import { CameraRig } from '../player/CameraRig';
import type { Player } from '../player/Player';
import type { EnemyManager } from '../ai/EnemyManager';
import type { Yaksha } from '../ai/Yaksha';
import type { World } from '../world/World';
import type { ZoneDef } from '../../shared/zones';
import { EnemyKind } from '../../shared/rules';
import { ZoneId, terrainHeight } from '../../shared/terrain';
import { clamp, dampAngle } from '../core/math';

/** Synthetic input a script or bot can press, hold and steer. */
export class BotInput implements InputLike {
  mx = 0;
  my = 0;
  private readonly held = new Set<Action>();
  private readonly down = new Set<Action>();
  private readonly up = new Set<Action>();

  hold(a: Action, on: boolean): void {
    if (on && !this.held.has(a)) {
      this.held.add(a);
      this.down.add(a);
    } else if (!on && this.held.has(a)) {
      this.held.delete(a);
      this.up.add(a);
    }
  }

  tap(a: Action): void {
    this.down.add(a);
  }

  releaseAll(): void {
    for (const a of [...this.held]) this.hold(a, false);
    this.mx = this.my = 0;
  }

  isDown(a: Action): boolean {
    return this.held.has(a);
  }

  pressed(a: Action): boolean {
    return this.down.has(a);
  }

  released(a: Action): boolean {
    return this.up.has(a);
  }

  move(): { x: number; y: number } {
    return { x: this.mx, y: this.my };
  }

  endFrame(): void {
    this.down.clear();
    this.up.clear();
  }
}

export interface AttractHost {
  readonly player: Player;
  readonly enemies: EnemyManager;
  readonly world: World;
  readonly zone: ZoneDef;
  spawn(kind: EnemyKind, x: number, z: number): void;
}

/** 'fight': the bot plays; 'idle': stands still (wardrobe); 'puppet': a script drives the input. */
export type AttractMode = 'off' | 'fight' | 'idle' | 'puppet';

type ShotKind = 'hero' | 'low' | 'ots' | 'vista' | 'villain';

/** Landmarks the establishing shots frame behind the hero: [x, z, height above ground]. */
const VISTAS: Record<ZoneId, [number, number, number][]> = {
  [ZoneId.Meadows]: [[-40, 470, 45], [-10, 218, 8], [60, -470, 40]],
  [ZoneId.Lanka]: [[0, 205, 45], [-470, 380, 120], [-100, -140, 6]],
  [ZoneId.Wonders]: [[0, 150, 12], [-150, -20, 18], [140, -40, 14]],
  [ZoneId.Highlands]: [[-60, -61, 14], [150, 165, 6], [-250, 140, 12]],
  [ZoneId.Yamato]: [[-128, 52, 8], [150, 120, 34], [40, -40, 22], [0, 640, 160]],
  [ZoneId.Joseon]: [[10, 170, 14], [-240, -40, 16], [210, -150, 10], [110, 30, 8]],
  [ZoneId.Anuradhapura]: [[40, 110, 30], [210, -20, 34], [-80, 120, 10], [-210, 40, 4]],
  [ZoneId.SilkRoad]: [[90, -40, 10], [200, 160, 26], [-60, 40, 4], [-230, -130, 10]],
  [ZoneId.Angkor]: [[40, 140, 30], [-170, -30, 18], [230, -60, 4], [-40, 300, 22]],
  [ZoneId.Himalaya]: [[-220, 115, 44], [160, 90, 30], [40, -120, 20], [-60, -53, 2]],
  [ZoneId.Margin]: [[0, 40, 40], [-140, 120, 64], [150, 150, 56], [300, 260, 114]],
  [ZoneId.Bagan]: [[40, 70, 36], [-80, 190, 30], [190, -50, 24], [300, 250, 66]],
  [ZoneId.Lankapura]: [[-190, 30, 30], [10, 150, 46], [150, -110, 10], [200, 120, 14]],
  [ZoneId.Kandy]: [[40, 88, 14], [-130, 250, 130], [40, 20, 8], [230, -60, 30]],
  [ZoneId.China]: [[250, 230, 70], [-170, -40, 32], [40, 40, 14], [-230, 100, 22]],
  [ZoneId.Rus]: [[-262, 176, 30], [180, 320, 44], [210, 70, 10], [-90, 300, 24]],
  [ZoneId.Amazon]: [[180, 340, 80], [-220, -130, 30], [-120, 120, 6], [210, 172, 8]],
  [ZoneId.Rhine]: [[-105, 150, 40], [230, 330, 64], [-177, -60, 20], [110, 90, 10]],
  [ZoneId.Anatolia]: [[100, 120, 50], [210, 330, 80], [150, -60, 30], [-205, 140, 14]],
  [ZoneId.Poland]: [[30, 300, 50], [-110, 350, 80], [190, 110, 30], [-60, 215, 24]],
  [ZoneId.France]: [[-205, 80, 40], [160, 150, 40], [60, -60, 30], [60, 290, 30]],
  [ZoneId.Mexico]: [[-110, 200, 50], [260, -250, 60], [120, -110, 30], [40, 260, 30]],
  [ZoneId.Ayutthaya]: [[-200, -60, 60], [-70, 140, 40], [300, 30, 60], [250, 250, 30]],
  [ZoneId.Nile]: [[130, -40, 60], [-150, 270, 60], [-100, -60, 30], [-255, 30, 30]],
  [ZoneId.Yala]: [[228, 255, 44], [-200, 60, 42], [60, -110, 12], [180, -150, 6]],
};

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Attract mode: the title screen is a live match. A bot plays the heroine
 * against a trickle of Yakshas while a virtual director cuts between
 * hero close-ups, over-the-shoulder shots, villain shots and wide vistas
 * of the zone's landmarks.
 */
export class Attract {
  readonly input = new BotInput();
  /** The bot's own aim camera (never rendered; Player aims through it). */
  readonly rig = new CameraRig(16 / 9);
  mode: AttractMode = 'off';
  /** Horizontal framing shift so menus on the left don't cover the action. */
  frameShift = 0.42;

  private time = 0;
  private spawnT = 1.5;
  private drawHold = 0;
  private fireCooldown = 0;
  private inkT = 4;
  private dodgeT = 0;
  private wanderYaw = 0;
  private stuckT = 0;
  private readonly lastPos = new THREE.Vector3();
  private anchor = new THREE.Vector3();
  private target: Yaksha | null = null;

  private shot: ShotKind = 'vista';
  private shotT = 0;
  private shotDur = 6;
  private shotSeed = 0;
  private vista: [number, number, number] = [0, 0, 0];
  private cut = true;
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();

  constructor(private readonly host: AttractHost) {}

  start(mode: AttractMode = 'fight'): void {
    const z = this.host.zone;
    const p = this.host.player;
    this.mode = mode;
    this.input.releaseAll();
    // Fight near the first banner site (scenic, and clear of the vehicles parked at spawn).
    const [sx, sz] = z.sites[0];
    const d = Math.hypot(z.spawn[0] - sx, z.spawn[1] - sz) || 1;
    this.anchor.set(sx + ((z.spawn[0] - sx) / d) * 10, 0, sz + ((z.spawn[1] - sz) / d) * 10);
    this.anchor.y = terrainHeight(this.anchor.x, this.anchor.z);
    if (mode === 'fight') p.spawn(this.anchor.x, this.anchor.z, Math.atan2(sx - this.anchor.x, sz - this.anchor.z));
    this.rig.yaw = p.yaw;
    this.rig.pitch = -0.05;
    this.wanderYaw = p.yaw;
    this.spawnT = 1.2;
    this.target = null;
    this.nextShot('vista');
  }

  /** Fight on the spot, against the enemies already here (the intro's battle shot): no waves of its own. */
  brawl(): void {
    const p = this.host.player;
    this.mode = 'fight';
    this.input.releaseAll();
    this.anchor.copy(p.pos);
    this.rig.yaw = p.yaw;
    this.rig.pitch = -0.05;
    this.wanderYaw = p.yaw;
    this.spawnT = 1e9;
    this.target = null;
  }

  stop(): void {
    this.mode = 'off';
    this.input.releaseAll();
    this.input.endFrame();
    this.target = null;
  }

  get active(): boolean {
    return this.mode !== 'off';
  }

  setIdle(idle: boolean): void {
    if (this.mode === 'off' || this.mode === 'puppet') return;
    const next: AttractMode = idle ? 'idle' : 'fight';
    if (next === this.mode) return;
    this.mode = next;
    this.input.releaseAll();
    if (idle) this.host.enemies.clear();
    else this.spawnT = 0.8;
  }

  // --- Bot -----------------------------------------------------------------------------------
  /** Decide this frame's input. Call before Player.update. */
  think(dt: number): void {
    if (this.mode === 'off' || this.mode === 'puppet') return;
    this.time += dt;
    const inp = this.input;
    const p = this.host.player;
    if (p.downed || p.isCrow || p.vehicle) {
      inp.releaseAll();
      return;
    }
    // Never let the demo heroine fall.
    if (p.health < p.maxHealth * 0.45) p.heal(p.maxHealth);
    if (this.mode === 'idle') {
      inp.releaseAll();
      return;
    }

    this.maintainEnemies(dt);
    this.target = this.pickTarget();
    inp.mx = 0;
    inp.my = 0;
    inp.hold('sprint', false);

    const fromAnchor = Math.hypot(p.pos.x - this.anchor.x, p.pos.z - this.anchor.z);
    const t = this.target;
    let yawGoal = this.wanderYaw;
    let pitchGoal = -0.05;
    if (t && fromAnchor < 30) {
      const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z;
      const dist = Math.hypot(dx, dz);
      yawGoal = Math.atan2(dx, dz);
      const chest = t.pos.y + 1.15 * t.def.scale;
      const cam = this.rig.camera.position;
      const horiz = Math.max(1, Math.hypot(t.pos.x - cam.x, t.pos.z - cam.z));
      pitchGoal = Math.atan2(chest - cam.y, horiz);
      if (dist > 24) {
        inp.my = 1;
        inp.hold('sprint', true);
        this.releaseDraw();
      } else if (dist > 7.5) {
        this.shoot(dt);
        inp.mx = Math.sin(this.time * 0.6 + this.shotSeed) * 0.55;
      } else {
        this.releaseDraw();
        this.dodgeT -= dt;
        if (dist < 2.8 && this.dodgeT < 0) {
          inp.tap('melee');
          this.dodgeT = 1.1;
        } else if (this.dodgeT < 0 && Math.random() < dt * 1.2) {
          inp.my = -1;
          inp.tap('dodge');
          this.dodgeT = 1.4;
        } else {
          inp.my = -1;
          inp.mx = Math.sin(this.time * 0.9) > 0 ? 0.6 : -0.6;
        }
      }
    } else {
      // Patrol back toward the anchor, or wander while the next wave arrives.
      this.releaseDraw();
      if (fromAnchor > 8) yawGoal = Math.atan2(this.anchor.x - p.pos.x, this.anchor.z - p.pos.z);
      else if (Math.random() < dt * 0.3) this.wanderYaw += (Math.random() - 0.5) * 2;
      inp.my = fromAnchor > 8 ? 1 : 0.35;
    }

    // Unstick: if pushing against a wall, step sideways for a moment.
    const moved = this.lastPos.distanceTo(p.pos);
    this.lastPos.copy(p.pos);
    if ((inp.my !== 0 || inp.mx !== 0) && moved < dt * 0.6) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 0.6) {
      inp.mx = 1;
      inp.my = 0;
      if (this.stuckT > 0.9) inp.tap('jump');
      if (this.stuckT > 1.6) {
        this.stuckT = 0;
        this.wanderYaw += Math.PI * 0.7;
      }
    }

    // Swap inks now and then for colour.
    this.inkT -= dt;
    if (this.inkT < 0) {
      this.inkT = 10 + Math.random() * 8;
      const r = Math.random();
      inp.tap(r < 0.5 ? 'ink1' : r < 0.7 ? 'ink2' : r < 0.9 ? 'ink3' : 'ink4');
    }

    this.rig.yaw = dampAngle(this.rig.yaw, yawGoal, 7, dt);
    this.rig.pitch += (clamp(pitchGoal, -0.6, 0.6) - this.rig.pitch) * Math.min(1, dt * 8);
  }

  private shoot(dt: number): void {
    const inp = this.input;
    const p = this.host.player;
    this.fireCooldown -= dt;
    inp.hold('aim', true);
    if (!p.drawing) {
      if (this.fireCooldown < 0) {
        inp.hold('draw', false);
        inp.hold('draw', true);
        this.drawHold = 0;
      }
      return;
    }
    this.drawHold += dt;
    if (p.inPerfectWindow || this.drawHold > 2.2) {
      inp.hold('draw', false);
      this.fireCooldown = 0.35 + Math.random() * 0.5;
    }
  }

  private releaseDraw(): void {
    this.input.hold('draw', false);
    this.input.hold('aim', false);
  }

  private pickTarget(): Yaksha | null {
    const p = this.host.player.pos;
    let best: Yaksha | null = null;
    let bd = 45;
    for (const e of this.host.enemies.enemies.values()) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(p) + (e === this.target ? -4 : 0);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private maintainEnemies(dt: number): void {
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 2.5 + Math.random() * 2;
    if (this.host.enemies.aliveCount >= 4) return;
    const p = this.host.player.pos;
    const colliders = this.host.world.colliders;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * 8;
      const x = this.anchor.x + Math.sin(a) * r, z = this.anchor.z + Math.cos(a) * r;
      if (Math.hypot(x - p.x, z - p.z) < 14) continue;
      const probe = this.tmp.set(x, terrainHeight(x, z) + 1, z);
      if (colliders.pointInside(probe)) continue;
      const roll = Math.random();
      this.host.spawn(roll < 0.62 ? EnemyKind.Grunt : roll < 0.85 ? EnemyKind.Thrower : EnemyKind.Brute, x, z);
      return;
    }
  }

  // --- Director --------------------------------------------------------------------------------
  private nextShot(force?: ShotKind): void {
    const options: ShotKind[] = ['hero', 'ots', 'villain', 'low', 'vista', 'ots', 'hero'];
    let next = force ?? options[Math.floor(Math.random() * options.length)];
    if (!force && next === this.shot) next = next === 'ots' ? 'hero' : 'ots';
    if (next === 'villain' && !this.target) next = 'low';
    this.shot = next;
    this.shotT = 0;
    this.shotDur = next === 'vista' ? 7 : 4.5 + Math.random() * 2.5;
    this.shotSeed = Math.random() * 10;
    const vistas = VISTAS[this.host.zone.id];
    this.vista = vistas[Math.floor(Math.random() * vistas.length)];
    this.cut = true;
  }

  /** Place the render camera for this frame. */
  direct(dt: number, camera: THREE.PerspectiveCamera, closeUp: boolean): void {
    const p = this.host.player;
    this.shotT += dt;
    if (closeUp) {
      if (this.shot !== 'hero') this.nextShot('hero');
      this.shotT = Math.min(this.shotT, 1);
    } else if (this.shotT > this.shotDur) this.nextShot();
    if (this.shot === 'villain' && (!this.target || !this.target.alive)) this.nextShot('ots');

    const k = clamp(this.shotT / this.shotDur, 0, 1);
    const P = p.pos;
    const yaw = p.yaw;
    const fwd = this.tmp.set(Math.sin(yaw), 0, Math.cos(yaw));
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    let fov = 50;
    let shift = this.frameShift;
    const T = this.target;
    const toT = T ? this.tmp2.copy(T.pos).sub(P).setY(0).normalize() : this.tmp2.copy(fwd);
    switch (this.shot) {
      case 'hero': {
        const a = yaw + (closeUp ? 0.25 : 0.75) + Math.sin(this.time * 0.15 + this.shotSeed) * 0.25 + k * 0.2;
        const r = closeUp ? 3.0 : 4.4;
        pos.set(P.x + Math.sin(a) * r, P.y + (closeUp ? 1.25 : 1.45), P.z + Math.cos(a) * r);
        look.set(P.x, P.y + (closeUp ? 1.05 : 1.3), P.z);
        fov = closeUp ? 42 : 46;
        if (closeUp) shift = 0;
        break;
      }
      case 'low': {
        const side = new THREE.Vector3(-toT.z, 0, toT.x);
        const r = 3.8 - k * 1.0;
        pos.copy(P).addScaledVector(toT, r * 0.8).addScaledVector(side, r * 0.6);
        pos.y = P.y + 0.35;
        look.set(P.x, P.y + 1.7, P.z);
        fov = 56;
        break;
      }
      case 'ots': {
        const right = new THREE.Vector3(toT.z, 0, -toT.x);
        pos.copy(P).addScaledVector(toT, -3.1 - k * 0.6).addScaledVector(right, -1.05);
        pos.y = P.y + 1.75;
        if (T) look.copy(T.pos).setY(T.pos.y + 1.1 * T.def.scale);
        else look.copy(P).addScaledVector(toT, 15).setY(P.y + 1.4);
        fov = 48;
        shift *= 0.5;
        break;
      }
      case 'villain': {
        const E = T!.pos;
        const away = new THREE.Vector3(E.x - P.x, 0, E.z - P.z).normalize();
        const right = new THREE.Vector3(away.z, 0, -away.x);
        const s = T!.def.scale;
        pos.copy(E).addScaledVector(away, 2.4 * s).addScaledVector(right, 1.2 * s);
        pos.y = E.y + 1.5 * s;
        look.set(P.x, P.y + 1.2, P.z);
        fov = 44;
        break;
      }
      case 'vista': {
        const [lx, lz, lh] = this.vista;
        const L = new THREE.Vector3(lx, terrainHeight(lx, lz) + lh, lz);
        const dir = new THREE.Vector3(lx - P.x, 0, lz - P.z).normalize();
        const side = new THREE.Vector3(-dir.z, 0, dir.x);
        pos.copy(P).addScaledVector(dir, -11 - k * 3).addScaledVector(side, 4);
        pos.y = P.y + 3.2 + k * 2.5;
        look.copy(P).setY(P.y + 1.5).lerp(L, 0.12);
        fov = 52;
        break;
      }
    }
    pos.y = Math.max(pos.y, terrainHeight(pos.x, pos.z) + 0.3);
    if (!closeUp && this.shotT > 0.05 && this.host.world.colliders.pointInside(pos)) this.nextShot(this.shot === 'ots' ? 'hero' : 'ots');
    // Shift the look point left so the subject sits right of the menu column.
    const right = this.tmp.set(look.x - pos.x, 0, look.z - pos.z);
    const dist = right.length();
    right.set(-right.z, 0, right.x).normalize();
    const halfWidth = dist * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * camera.aspect;
    look.addScaledVector(right, -halfWidth * shift);

    const snap = this.cut;
    if (this.cut) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
      this.cut = false;
    } else {
      const s = 1 - Math.exp(-dt * 5);
      this.camPos.lerp(pos, s);
      this.camLook.lerp(look, s);
    }
    camera.position.copy(this.camPos);
    camera.up.copy(UP);
    camera.lookAt(this.camLook);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = snap ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }
}
