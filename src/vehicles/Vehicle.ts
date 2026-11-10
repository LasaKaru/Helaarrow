import * as THREE from 'three';
import { buildVehicle, floats, SPECS, type VehicleKind, type VehicleRig, type VehicleSpec } from './VehicleModels';
import { terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import type { ColliderGrid } from '../world/Colliders';
import { clamp, damp, wrapAngle } from '../core/math';

export interface VehicleControls {
  throttle: number; // -1..1 (negative = brake / reverse)
  steer: number; // -1..1 (positive = right)
  handbrake: boolean;
  boost: boolean;
}

/** Compact network pose: [x, y, z, yaw, pitch, roll, steer, speed]. */
export type VehiclePose = [number, number, number, number, number, number, number, number];

const GRAVITY = 20;

/**
 * Arcade raycast-suspension car (README §10.2). Each wheel samples the
 * analytic terrain; the chassis rides on critically damped springs toward
 * the contact plane, so bumps, crests and jumps fall out naturally. Tyre
 * grip is split into longitudinal drive and lateral slip; the handbrake
 * drops rear grip for drifts.
 */
export class Vehicle {
  /** Water surface at a point (null on land); set per zone by the game. */
  static waterAt: (x: number, z: number) => number | null = () => null;
  /** Balloon burner on (visual + lift). */
  burning = false;
  /** A bred and trained mount's traits (X10): top pace, and how much the gallop adds (1 = as wild). */
  speedMul = 1;
  gallopMul = 1;
  /** A wild mount being broken in (G13): it stands its ground whatever the rider asks, and its body pitches and rolls by this much. */
  buck: [number, number] | null = null;

  readonly spec: VehicleSpec;
  readonly rig: VehicleRig;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  vy = 0;
  steer = 0;
  airborne = false;
  /** Player id driving it, or null. */
  driver: string | null = null;
  /** Remote-driven vehicles interpolate toward this pose. */
  private remote: VehiclePose | null = null;
  private wheelSpin = 0;
  drifting = false;
  readonly spawn = new THREE.Vector3();
  readonly spawnYaw: number;

  constructor(readonly id: number, kind: VehicleKind, x: number, z: number, yaw: number, color?: number) {
    this.spec = SPECS[kind];
    this.rig = buildVehicle(kind, color);
    this.pos.set(x, (floats(kind) ? Vehicle.waterAt(x, z) ?? terrainHeight(x, z) : terrainHeight(x, z)) + this.spec.rideHeight, z);
    this.spawn.copy(this.pos);
    this.yaw = yaw;
    this.spawnYaw = yaw;
    this.syncRig(0);
  }

  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  /** Signed forward speed. */
  get forwardSpeed(): number {
    return this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
  }

  private readonly _w = new THREE.Vector3();

  private wheelGround(i: number): number {
    const [lx, , lz] = this.spec.wheels[i];
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // Chassis local → world (rotation about Y).
    const wx = this.pos.x + lx * c + lz * s;
    const wz = this.pos.z - lx * s + lz * c;
    this._w.set(wx, 0, wz);
    if (floats(this.spec.kind)) return Vehicle.waterAt(wx, wz) ?? terrainHeight(wx, wz);
    return terrainHeight(wx, wz);
  }

  /**
   * Simulate one step. Returns the impact speed if the car hit something.
   */
  update(dt: number, controls: VehicleControls | null, colliders: ColliderGrid): number {
    if (this.remote) {
      this.applyRemote(dt);
      return 0;
    }
    const c = controls && !this.buck ? controls : { throttle: 0, steer: 0, handbrake: true, boost: false };
    const sp = this.spec;
    if (sp.kind === 'balloon') return this.updateBalloon(dt, controls, colliders);
    if (sp.kind === 'monara') return this.updateMonara(dt, controls, colliders);
    let impact = 0;
    const steps = 2;
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      let vf = this.vel.x * fx + this.vel.z * fz;
      let vs = this.vel.x * rx + this.vel.z * rz;
      this.steer = damp(this.steer, c.steer, 8, h);
      if (!this.airborne) {
        const top = sp.maxSpeed * this.speedMul * (c.boost ? 1 + 0.35 * this.gallopMul : 1);
        if (c.throttle > 0.01) {
          vf += c.throttle * sp.accel * (c.boost ? 1.5 : 1) * Math.max(0, 1 - vf / top) * h;
        } else if (c.throttle < -0.01) {
          if (vf > 0.5) vf = Math.max(0, vf + c.throttle * sp.brake * h);
          else vf = Math.max(-sp.maxSpeed * 0.35, vf + c.throttle * sp.accel * 0.6 * h);
        } else {
          // Engine braking and rolling resistance.
          vf -= Math.sign(vf) * Math.min(Math.abs(vf), 2.5 * h);
        }
        if (c.handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 6 * h);
        vf -= vf * 0.04 * h;
        // Lateral grip: the handbrake lets the rear slide out.
        const grip = c.handbrake ? sp.grip * 0.22 : sp.grip;
        vs *= Math.exp(-grip * h);
        this.drifting = Math.abs(vs) > 2.5;
        // Bicycle-model yaw rate; steering eases off at speed.
        const steerAngle = this.steer * sp.maxSteer * (1 - Math.min(0.55, Math.abs(vf) / sp.maxSpeed * 0.55));
        let yawRate = (-vf * Math.tan(steerAngle)) / sp.wheelbase;
        if (c.handbrake && Math.abs(vf) > 4) yawRate *= 1.45;
        this.yaw = wrapAngle(this.yaw + yawRate * h);
      }
      const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
      const nrx = -Math.cos(this.yaw), nrz = Math.sin(this.yaw);
      this.vel.x = nfx * vf + nrx * vs;
      this.vel.z = nfz * vf + nrz * vs;

      // Suspension: chassis rides toward the plane through the wheel contacts.
      let sum = 0, front = 0, rear = 0, left = 0, right = 0, nf = 0, nr = 0, nl = 0, nrt = 0;
      sp.wheels.forEach(([lx, , lz], i) => {
        const g = this.wheelGround(i);
        sum += g;
        if (lz > 0) { front += g; nf++; } else { rear += g; nr++; }
        if (lx > 0.1) { left += g; nl++; } else if (lx < -0.1) { right += g; nrt++; }
      });
      const avg = sum / sp.wheels.length;
      const targetY = avg + sp.rideHeight;
      const targetPitch = Math.atan2(front / Math.max(1, nf) - rear / Math.max(1, nr), sp.wheelbase);
      const targetRoll = nl && nrt ? Math.atan2(left / nl - right / nrt, 1.4) : 0;
      if (this.pos.y > targetY + 0.25) {
        this.airborne = true;
        this.vy -= GRAVITY * h;
      } else {
        if (this.airborne && this.vy < -6) impact = Math.max(impact, -this.vy * 0.3);
        this.airborne = false;
        // Critically damped spring toward the ride height (bumps, crests).
        this.vy += ((targetY - this.pos.y) * 95 - this.vy * 16) * h;
        // Crest launch: keep upward momentum when the ground drops away fast.
      }
      this.pos.y += this.vy * h;
      if (this.pos.y < targetY - 0.35) {
        this.pos.y = targetY - 0.35;
        this.vy = Math.max(this.vy, 0);
      }
      this.pitch = damp(this.pitch, this.airborne ? this.pitch * 0.98 : targetPitch, 10, h);
      // Bikes lean into turns; boats rock gently.
      const lean = sp.kind === 'bike' ? -this.steer * clamp(Math.abs(vf) / 14, 0, 1) * 0.5 : floats(sp.kind) ? Math.sin(performance.now() * 0.0012) * 0.05 : 0;
      this.roll = damp(this.roll, this.airborne ? 0 : targetRoll + lean + clamp(vs * 0.02, -0.15, 0.15), 10, h);

      // Move and collide.
      const px = this.pos.x, pz = this.pos.z;
      this.pos.x += this.vel.x * h;
      this.pos.z += this.vel.z * h;
      // Canoes stay on the water: the shore stops them.
      if (floats(sp.kind) && Vehicle.waterAt(this.pos.x, this.pos.z) === null) {
        impact = Math.max(impact, Math.min(4, this.speed * 0.5));
        this.pos.x = px;
        this.pos.z = pz;
        this.vel.multiplyScalar(-0.2);
      }
      const foot = new THREE.Vector3(this.pos.x, this.pos.y - sp.rideHeight, this.pos.z);
      if (colliders.resolve(foot, sp.radius, 1.8)) {
        const n = new THREE.Vector3(foot.x - this.pos.x, 0, foot.z - this.pos.z);
        const pushed = n.length();
        if (pushed > 1e-4) {
          n.divideScalar(pushed);
          const into = -(this.vel.x * n.x + this.vel.z * n.z);
          if (into > 0) {
            impact = Math.max(impact, into);
            this.vel.x += n.x * into * 1.3;
            this.vel.z += n.z * into * 1.3;
            this.vel.multiplyScalar(0.7);
          }
        }
        this.pos.x = foot.x;
        this.pos.z = foot.z;
      }
      const r = Math.hypot(this.pos.x, this.pos.z);
      if (r > PLAY_RADIUS + 25) {
        this.pos.x *= (PLAY_RADIUS + 25) / r;
        this.pos.z *= (PLAY_RADIUS + 25) / r;
        this.vel.multiplyScalar(0.5);
      }
      this.wheelSpin += (vf * h) / sp.wheelRadius;
    }
    this.syncRig(dt);
    return impact;
  }

  /** Balloon flight: burner (jump) lifts, gravity sinks, WASD drifts and turns. */
  private updateBalloon(dt: number, controls: VehicleControls | null, colliders: ColliderGrid): number {
    const sp = this.spec;
    const c = controls;
    this.burning = !!c?.handbrake;
    const ground = terrainHeight(this.pos.x, this.pos.z) + sp.rideHeight;
    const lift = this.burning ? 3.2 : c ? -1.0 : -2.5;
    this.vy = damp(this.vy, lift, 0.8, dt);
    this.pos.y += this.vy * dt;
    const maxY = ground + 130;
    if (this.pos.y > maxY) {
      this.pos.y = maxY;
      this.vy = Math.min(0, this.vy);
    }
    const onGround = this.pos.y <= ground;
    if (onGround) {
      this.pos.y = ground;
      this.vy = Math.max(0, this.vy);
    }
    this.airborne = !onGround;
    // Steering turns the basket; throttle drifts forward (slowly, like catching a breeze).
    if (c && this.airborne) {
      this.yaw = wrapAngle(this.yaw - c.steer * 0.6 * dt);
      const want = c.throttle * sp.maxSpeed * (c.boost ? 1.4 : 1);
      const f = this.forwardSpeed;
      const nf = damp(f, want, 0.6, dt);
      this.vel.x = Math.sin(this.yaw) * nf;
      this.vel.z = Math.cos(this.yaw) * nf;
    } else {
      this.vel.multiplyScalar(Math.exp(-(onGround ? 4 : 0.3) * dt));
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > PLAY_RADIUS + 25) {
      this.pos.x *= (PLAY_RADIUS + 25) / r;
      this.pos.z *= (PLAY_RADIUS + 25) / r;
    }
    if (onGround) {
      const foot = new THREE.Vector3(this.pos.x, this.pos.y - sp.rideHeight, this.pos.z);
      if (colliders.resolve(foot, sp.radius, 1.8)) {
        this.pos.x = foot.x;
        this.pos.z = foot.z;
      }
    }
    this.pitch = damp(this.pitch, 0, 2, dt);
    this.roll = damp(this.roll, Math.sin(performance.now() * 0.0008) * 0.03, 2, dt);
    const flame = this.rig.body.getObjectByName('flame');
    if (flame) {
      flame.visible = this.burning;
      flame.scale.setScalar(0.8 + Math.random() * 0.4);
    }
    this.syncRig(dt);
    return 0;
  }

  /** Wing-beat phase of the Dandu Monara. */
  private flap = 0;

  /**
   * Dandu Monara flight (Act X): forward builds speed, jump climbs, and with
   * speed it glides, sinking only slowly; let it slow down and it sinks, and
   * it settles on the ground wherever it touches. It turns in a bank in the
   * air and on the spot on the ground.
   */
  private updateMonara(dt: number, controls: VehicleControls | null, colliders: ColliderGrid): number {
    const sp = this.spec;
    const c = controls;
    const ground = terrainHeight(this.pos.x, this.pos.z) + sp.rideHeight;
    const flying = this.pos.y > ground + 0.3;
    let f = this.forwardSpeed;
    if (c) {
      const top = sp.maxSpeed * (c.boost ? 1.4 : 1);
      if (c.throttle > 0.01) f += c.throttle * sp.accel * (c.boost ? 1.5 : 1) * Math.max(0, 1 - f / top) * dt;
      else if (c.throttle < -0.01) f = Math.max(flying ? 0 : -4, f + c.throttle * sp.brake * dt);
      else f -= Math.sign(f) * Math.min(Math.abs(f), (flying ? 1.5 : 6) * dt);
      this.yaw = wrapAngle(this.yaw - c.steer * (flying ? 0.9 : 1.6) * dt);
    } else f -= Math.sign(f) * Math.min(Math.abs(f), 6 * dt);
    this.steer = damp(this.steer, c?.steer ?? 0, 6, dt);
    // Lift: the jump key climbs; speed holds the height, slowness lets it sink.
    const glide = Math.min(1, Math.abs(f) / 14);
    const want = c?.handbrake ? 7 : flying ? -0.6 - 4.4 * (1 - glide) : -3;
    this.vy = damp(this.vy, want, 2.5, dt);
    this.pos.y += this.vy * dt;
    const maxY = ground + 160;
    if (this.pos.y > maxY) {
      this.pos.y = maxY;
      this.vy = Math.min(0, this.vy);
    }
    let impact = 0;
    if (this.pos.y <= ground) {
      if (this.vy < -6) impact = -this.vy * 0.5;
      this.pos.y = ground;
      this.vy = Math.max(0, this.vy);
    }
    this.airborne = this.pos.y > ground + 0.3;
    this.vel.x = Math.sin(this.yaw) * f;
    this.vel.z = Math.cos(this.yaw) * f;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > PLAY_RADIUS + 25) {
      this.pos.x *= (PLAY_RADIUS + 25) / r;
      this.pos.z *= (PLAY_RADIUS + 25) / r;
    }
    // Walls, towers and trees stop it at any height they reach.
    const foot = new THREE.Vector3(this.pos.x, this.pos.y - sp.rideHeight, this.pos.z);
    if (colliders.resolve(foot, sp.radius, 2.6)) {
      const into = Math.hypot(foot.x - this.pos.x, foot.z - this.pos.z) > 1e-4 ? Math.abs(f) : 0;
      impact = Math.max(impact, into * 0.6);
      this.pos.x = foot.x;
      this.pos.z = foot.z;
      this.vel.multiplyScalar(0.5);
    }
    this.pitch = damp(this.pitch, clamp(this.vy * 0.05, -0.35, 0.35), 3, dt);
    this.roll = damp(this.roll, this.airborne ? -this.steer * 0.55 * glide : 0, 3, dt);
    // Wings beat hard to climb, slowly to cruise, and fold on the ground; the tail fans open when it lands.
    const beat = !this.airborne ? (c && Math.abs(c.throttle) > 0.01 ? 4 : 0) : c?.handbrake ? 9 : 4 + glide * 2;
    this.flap += beat * dt;
    const body = this.rig.body;
    const amp = this.airborne ? (c?.handbrake ? 0.75 : 0.45) : beat > 0 ? 0.25 : 0;
    const lw = body.getObjectByName('wingL'), rw = body.getObjectByName('wingR'), tail = body.getObjectByName('tail');
    // On the ground the wings sweep back along the body; in the air they spread and beat.
    const fold = this.airborne ? 0 : 1.35, lift = this.airborne ? 0 : 0.15;
    if (lw) {
      lw.rotation.y = damp(lw.rotation.y, fold, 4, dt);
      lw.rotation.z = damp(lw.rotation.z, lift + Math.sin(this.flap) * amp, 10, dt);
    }
    if (rw) {
      rw.rotation.y = damp(rw.rotation.y, -fold, 4, dt);
      rw.rotation.z = damp(rw.rotation.z, -lift - Math.sin(this.flap) * amp, 10, dt);
    }
    if (tail) {
      tail.rotation.x = damp(tail.rotation.x, this.airborne ? -1.35 : -0.25, 3, dt);
      tail.scale.x = damp(tail.scale.x, this.airborne ? 0.35 : 1, 3, dt);
    }
    this.syncRig(dt);
    return impact;
  }

  /** Remote drivers send poses; we interpolate toward them. */
  setRemotePose(p: VehiclePose | null): void {
    this.remote = p;
  }

  pose(): VehiclePose {
    const q = (v: number): number => Math.round(v * 100) / 100;
    return [q(this.pos.x), q(this.pos.y), q(this.pos.z), q(this.yaw), q(this.pitch), q(this.roll), q(this.steer), q(this.forwardSpeed)];
  }

  private applyRemote(dt: number): void {
    const p = this.remote!;
    const k = Math.min(1, dt * 12);
    this.pos.x += (p[0] - this.pos.x) * k;
    this.pos.y += (p[1] - this.pos.y) * k;
    this.pos.z += (p[2] - this.pos.z) * k;
    this.yaw += wrapAngle(p[3] - this.yaw) * k;
    this.pitch += (p[4] - this.pitch) * k;
    this.roll += (p[5] - this.roll) * k;
    this.steer = p[6];
    this.vel.set(Math.sin(this.yaw) * p[7], 0, Math.cos(this.yaw) * p[7]);
    this.wheelSpin += (p[7] * dt) / this.spec.wheelRadius;
    this.syncRig(dt);
  }

  private syncRig(dt: number): void {
    const r = this.rig;
    r.root.position.copy(this.pos).setY(this.pos.y - this.spec.rideHeight);
    r.root.rotation.y = this.yaw;
    r.body.rotation.set(-this.pitch - (this.buck?.[0] ?? 0), 0, this.roll + (this.buck?.[1] ?? 0));
    for (const w of r.wheels) w.rotation.x = this.wheelSpin;
    for (const a of r.animals) a.update(dt, Math.abs(this.forwardSpeed));
    const steerAngle = -this.steer * this.spec.maxSteer;
    for (const s of r.steer) s.rotation.y = steerAngle;
    if (r.handlebar) {
      if (this.spec.kind === 'tuktuk') r.handlebar.rotation.y = steerAngle;
      else r.handlebar.rotation.z = -steerAngle * 2.5;
    }
    void dt;
  }

  /** World transform helpers for the seated driver. */
  chassisToWorld(local: [number, number, number], out: THREE.Vector3): THREE.Vector3 {
    this.rig.body.updateMatrixWorld(true);
    return this.rig.body.localToWorld(out.set(...local));
  }

  reset(): void {
    this.pos.copy(this.spawn);
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.yaw = this.spawnYaw;
    this.driver = null;
    this.remote = null;
    this.syncRig(0);
  }

  dispose(): void {
    this.rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    for (const m of this.rig.materials) m.dispose();
    for (const a of this.rig.animals) a.dispose();
  }
}
