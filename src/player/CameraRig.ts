import * as THREE from 'three';
import { clamp, damp, SpringVec3 } from '../core/math';
import type { World } from '../world/World';

export type CameraMode = 'explore' | 'sprint' | 'aim' | 'crow' | 'downed' | 'vehicle';

interface ModeParams {
  offset: THREE.Vector3; // right, up, back
  fov: number;
}

const MODES: Record<CameraMode, ModeParams> = {
  explore: { offset: new THREE.Vector3(0.0, 0.25, 3.6), fov: 0 },
  sprint: { offset: new THREE.Vector3(0.0, 0.05, 4.3), fov: 8 },
  aim: { offset: new THREE.Vector3(0.78, 0.18, 2.25), fov: -10 },
  crow: { offset: new THREE.Vector3(0.0, 0.8, 5.2), fov: 8 },
  downed: { offset: new THREE.Vector3(0.0, 1.5, 4.5), fov: 0 },
  vehicle: { offset: new THREE.Vector3(0.0, 1.3, 7.0), fov: 6 },
};

/**
 * Third/first-person camera (README §6): spring-damped follow, shoulder
 * swap, aim zoom, collision pull-in against terrain and props, recoil,
 * trauma-based shake and FOV punches.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = -0.08;
  mode: CameraMode = 'explore';
  firstPerson = false;
  shoulder = 1;
  baseFov = 62;
  shakeEnabled = true;
  headBob = true;
  private readonly spring = new SpringVec3(140);
  private readonly offset = new THREE.Vector3().copy(MODES.explore.offset);
  private fovOffset = 0;
  private fovPunch = 0;
  private trauma = 0;
  private recoil = 0;
  /** Sideways kick (P2): knocked away from a blow, pulled along a slash. */
  private recoilYaw = 0;
  private distance = 3.6;
  private readonly pivot = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private time = 0;
  zoom = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 2000);
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -1.35, 1.25);
  }

  addShake(amount: number): void {
    if (this.shakeEnabled) this.trauma = Math.min(1, this.trauma + amount);
  }

  kick(amount: number, fov = 0, yaw = 0): void {
    this.recoil += amount;
    this.fovPunch += fov;
    this.recoilYaw += yaw;
  }

  /** Camera forward from yaw/pitch. */
  forward(out: THREE.Vector3): THREE.Vector3 {
    const cp = Math.cos(this.pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
  }

  /** Horizontal forward (for movement). */
  flatForward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  snapTo(target: THREE.Vector3): void {
    this.pivot.copy(target);
    this.spring.snap(target);
  }

  /**
   * @param target pivot (head height) in world space
   * @param fpEye eye position for first-person
   */
  update(dt: number, target: THREE.Vector3, fpEye: THREE.Vector3, world: World, speed: number): void {
    this.time += dt;
    const p = MODES[this.mode];
    const fp = this.firstPerson && this.mode !== 'crow' && this.mode !== 'downed' && this.mode !== 'vehicle';
    this.offset.x = damp(this.offset.x, p.offset.x * this.shoulder, 10, dt);
    this.offset.y = damp(this.offset.y, p.offset.y, 10, dt);
    this.offset.z = damp(this.offset.z, p.offset.z * (1 - this.zoom * 0.35), 8, dt);
    this.fovOffset = damp(this.fovOffset, p.fov - this.zoom * 14, 8, dt);
    this.fovPunch = damp(this.fovPunch, 0, 6, dt);
    this.recoil = damp(this.recoil, 0, 9, dt);
    this.recoilYaw = damp(this.recoilYaw, 0, 10, dt);

    const pv = this.spring.update(target, dt);
    this.pivot.copy(pv);

    const cam = this.camera;
    // Aim breathing: a slow figure-eight sway while zoomed in.
    const breath = this.zoom * (this.mode === 'aim' ? 1 : 0.4);
    const pitch = this.pitch + this.recoil + Math.sin(this.time * 1.7) * 0.0022 * breath;
    const yaw = this.yaw + this.recoilYaw + Math.sin(this.time * 0.85) * 0.003 * breath;
    this.forward(this.dir);
    if (pitch !== this.pitch || yaw !== this.yaw) {
      const cp = Math.cos(pitch);
      this.dir.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
    }

    if (fp) {
      cam.position.copy(fpEye);
      if (this.headBob) cam.position.y += Math.sin(this.time * 9) * 0.015 * Math.min(1, speed / 5);
    } else {
      // Desired position: pivot + right*x + up*y - forward*z.
      const right = this.tmp.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const desired = new THREE.Vector3().copy(this.pivot)
        .addScaledVector(right, this.offset.x)
        .addScaledVector(new THREE.Vector3(0, 1, 0), this.offset.y)
        .addScaledVector(this.dir, -this.offset.z);
      // Collision: pull in toward the pivot if terrain or a prop is in the way.
      const toCam = desired.clone().sub(this.pivot);
      const len = toCam.length();
      toCam.normalize();
      let allowed = len;
      const hitT = world.raycastTerrain(this.pivot, toCam, len + 0.4);
      if (hitT >= 0) allowed = Math.min(allowed, Math.max(0.4, hitT - 0.4));
      for (let s = 0.4; s < allowed; s += 0.35) {
        const q = this.pivot.clone().addScaledVector(toCam, s);
        if (world.colliders.pointInside(q)) {
          allowed = Math.max(0.4, s - 0.3);
          break;
        }
      }
      // Pull in fast, ease out slowly.
      this.distance = allowed < this.distance ? allowed : damp(this.distance, allowed, 4, dt);
      cam.position.copy(this.pivot).addScaledVector(toCam, this.distance);
      const ground = world.heightAt(cam.position.x, cam.position.z) + 0.3;
      if (cam.position.y < ground) cam.position.y = ground;
    }
    cam.lookAt(this.tmp.copy(cam.position).add(this.dir));

    // Trauma shake (squared for nicer falloff).
    if (this.trauma > 0) {
      const t = this.trauma * this.trauma;
      cam.rotateZ((Math.random() - 0.5) * 0.06 * t);
      cam.rotateX((Math.random() - 0.5) * 0.05 * t);
      cam.rotateY((Math.random() - 0.5) * 0.05 * t);
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
    }

    const fov = clamp(this.baseFov + this.fovOffset + this.fovPunch + (fp ? 10 : 0) + (this.mode === 'vehicle' ? Math.min(16, speed * 0.5) : 0), 30, 120);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
