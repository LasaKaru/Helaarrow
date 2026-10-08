import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { CrowModel } from '../characters/CrowModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight } from '../../shared/terrain';
import { inkById } from '../../shared/inks';
import type { AvatarState, PlayerLook } from '../../shared/protocol';
import type { Vehicle } from '../vehicles/Vehicle';
import { dampAngle, wrapAngle, clamp } from '../core/math';

interface Sample {
  t: number;
  s: AvatarState;
}

/**
 * Another player's avatar. Rendered ~100 ms in the past and interpolated
 * between buffered snapshots (README §14.4) so motion stays smooth at 20 Hz.
 */
export class RemotePlayer {
  readonly model: HeroModel;
  readonly crow = new CrowModel();
  readonly pos = new THREE.Vector3();
  yaw = 0;
  health = 100;
  downed = false;
  isCrow = false;
  private readonly buffer: Sample[] = [];
  private readonly anim: AnimInput;
  private readonly label: HTMLDivElement;
  private downedT = 0;
  private readonly aimDir = new THREE.Vector3();
  private lastState: AvatarState | null = null;

  constructor(
    readonly id: string, public name: string, look: PlayerLook, private readonly scene: THREE.Scene, labelLayer: HTMLElement,
    private readonly vehicleOf: (driver: string) => Vehicle | null = () => null,
  ) {
    this.model = new HeroModel(look);
    this.model.addTo(scene);
    scene.add(this.crow.root);
    this.crow.root.visible = false;
    this.anim = defaultAnimInput(terrainHeight);
    this.label = document.createElement('div');
    this.label.className = 'nameplate';
    this.label.textContent = name;
    labelLayer.appendChild(this.label);
  }

  push(s: AvatarState): void {
    this.buffer.push({ t: performance.now(), s });
    if (this.buffer.length > 30) this.buffer.shift();
    if (!this.lastState) {
      this.pos.set(...s.p);
      this.yaw = s.y;
    }
    this.lastState = s;
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    const renderT = performance.now() - 110;
    let a: Sample | undefined;
    let b: Sample | undefined;
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      if (this.buffer[i].t <= renderT) {
        a = this.buffer[i];
        b = this.buffer[i + 1];
        break;
      }
    }
    const s = (b ?? a ?? this.buffer[this.buffer.length - 1])?.s;
    if (!s) return;
    const prev = this.pos.clone();
    if (a && b) {
      const k = clamp((renderT - a.t) / Math.max(1, b.t - a.t), 0, 1);
      this.pos.set(
        a.s.p[0] + (b.s.p[0] - a.s.p[0]) * k,
        a.s.p[1] + (b.s.p[1] - a.s.p[1]) * k,
        a.s.p[2] + (b.s.p[2] - a.s.p[2]) * k,
      );
      this.yaw = a.s.y + wrapAngle(b.s.y - a.s.y) * k;
    } else {
      this.pos.lerp(new THREE.Vector3(...s.p), Math.min(1, dt * 10));
      this.yaw = dampAngle(this.yaw, s.y, 10, dt);
    }
    const f = s.f;
    const crow = (f & 4) !== 0;
    this.downed = (f & 32) !== 0;
    this.health = s.h;
    if (crow !== this.isCrow) {
      this.isCrow = crow;
      this.model.setVisible(!crow);
      this.crow.root.visible = crow;
    }
    if (crow) {
      this.crow.root.position.copy(this.pos);
      this.crow.root.rotation.set(0, this.yaw, 0);
      this.crow.update(dt, 0.6, 0, 0, false);
    } else {
      const an = this.anim;
      an.dt = dt;
      const vel = this.pos.clone().sub(prev).divideScalar(Math.max(dt, 1e-4));
      const sp = Math.hypot(vel.x, vel.z);
      an.speed = (f & 128) !== 0 ? 0 : Math.min(sp, 12);
      if (sp > 0.2) {
        const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw);
        an.moveX = (vel.x * c + vel.z * sn) / sp;
        an.moveZ = (-vel.x * sn + vel.z * c) / sp;
      } else {
        an.moveX = 0;
        an.moveZ = 1;
      }
      an.grounded = (f & 1) !== 0;
      an.verticalVelocity = vel.y;
      an.crouch = (f & 8) !== 0 ? 1 : 0;
      an.sprint = (f & 16) !== 0;
      const aiming = (f & 2) !== 0;
      an.upper = aiming ? 'bow' : (f & 64) !== 0 ? 'glide' : 'relaxed';
      an.action = s.d;
      an.aimPitch = Math.asin(clamp(s.ap, -1, 1));
      an.roll = (f & 128) !== 0 ? ((performance.now() / 480) % 1) : -1;
      this.downedT = this.downed ? this.downedT + dt : 0;
      an.fall = this.downed ? Math.min(1, this.downedT * 2.2) : 0;
      const car = this.vehicleOf(this.id);
      if (car) {
        // Seated driver: snap to the seat and grip the bars.
        car.chassisToWorld(car.spec.seat, this.pos);
        this.yaw = car.yaw;
        an.speed = 0;
        an.upper = 'relaxed';
        an.seated = { handL: car.chassisToWorld(car.spec.handL, new THREE.Vector3()), handR: car.chassisToWorld(car.spec.handR, new THREE.Vector3()) };
      } else {
        an.seated = null;
      }
      this.model.root.position.copy(this.pos);
      this.model.root.rotation.y = this.yaw;
      const cp = Math.cos(an.aimPitch);
      this.aimDir.set(Math.sin(this.yaw) * cp, s.ap, Math.cos(this.yaw) * cp);
      this.model.update(an, this.aimDir, aiming && s.d > 0);
      const accent = new THREE.Color(s.i === 0 ? this.model.baseCapeColor : inkById(s.i).palette.accent);
      this.model.setCapeColor(accent, dt);
    }
    // Nameplate.
    const p = this.pos.clone().setY(this.pos.y + (crow ? 1.2 : 2.1)).project(camera);
    const visible = p.z < 1 && p.z > -1;
    this.label.style.display = visible ? 'block' : 'none';
    if (visible) {
      this.label.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height}px)`;
      this.label.classList.toggle('downed', this.downed);
      this.label.textContent = this.downed ? `${this.name} — DOWN (hold E)` : this.name;
    }
  }

  dispose(): void {
    this.model.removeFrom(this.scene);
    this.model.dispose();
    this.scene.remove(this.crow.root);
    this.label.remove();
  }
}
