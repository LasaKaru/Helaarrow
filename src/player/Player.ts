import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { CrowModel } from '../characters/CrowModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import type { InputLike } from '../core/Input';
import type { Vehicle } from '../vehicles/Vehicle';
import type { CameraRig } from './CameraRig';
import type { GameContext } from '../game/context';
import { clamp, damp, dampAngle, wrapAngle, approach } from '../core/math';
import { terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import { inkById, type InkId } from '../../shared/inks';
import {
  DRAW_TIME, PERFECT_WINDOW, TREMOR_AFTER, MIN_DRAW_TO_FIRE, PLAYER_MAX_HEALTH, PLAYER_MAX_INK,
  PLAYER_MAX_STAMINA, INK_REGEN,
} from '../../shared/rules';
import { encodeFlags, type AvatarState, type PlayerLook } from '../../shared/protocol';
import { EMOTES } from '../../shared/emotes';

/** Combined multipliers from hero perks and equipped gear. */
export interface PlayerStats {
  maxHealth: number;
  stamina: number;
  drawSpeed: number;
  damage: number;
  inkRegen: number;
  maxInk: number;
  crowSpeed: number;
  moveSpeed: number;
}

export const BASE_STATS: PlayerStats = { maxHealth: 1, stamina: 1, drawSpeed: 1, damage: 1, inkRegen: 1, maxInk: 1, crowSpeed: 1, moveSpeed: 1 };

export interface FireRequest {
  origin: THREE.Vector3;
  aimPoint: THREE.Vector3;
  draw: number;
  perfect: boolean;
  ink: InkId;
}

export interface PlayerEvents {
  onFire(req: FireRequest): void;
  onInkChange(ink: InkId): void;
  onBash(pos: THREE.Vector3, forward: THREE.Vector3): void;
  onCrowLanding(pos: THREE.Vector3): void;
  onDowned(): void;
  onMessage(text: string): void;
}

const GRAVITY = 19;
const WALK = 2.4;
const RUN = 5.4;
const SPRINT = 8.6;
const AIM_SPEED = 2.8;
const CROUCH_SPEED = 2.2;
const JUMP_V = 6.6;
const CROW_CRUISE = 17;
const CROW_FAST = 23;
const CROW_BOOST = 38;

/**
 * The locally controlled Sigil-Archer: movement, bow, inks, crow form,
 * health/stamina/ink resources (README §5, §7, §9).
 */
export class Player {
  readonly model: HeroModel;
  readonly crow = new CrowModel();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  stats: PlayerStats = { ...BASE_STATS };
  /** Temporary damage shield (Ceylon tea). */
  shield = 0;
  health = PLAYER_MAX_HEALTH;
  stamina = PLAYER_MAX_STAMINA;
  ink = PLAYER_MAX_INK;
  inkId: InkId = 0;
  isCrow = false;
  /** The vehicle being driven, if any. */
  vehicle: Vehicle | null = null;
  private readonly seatL = new THREE.Vector3();
  private readonly seatR = new THREE.Vector3();
  downed = false;
  downedTime = 0;
  /** Accumulated invulnerability after respawn / dodge. */
  private iFrames = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private crouching = false;
  /** On a Dream vine. */
  climbing = false;
  /** Swimming in a river. */
  swimming = false;
  /** Train car being ridden (-1 none). */
  riding = -1;
  private slideT = -1;
  private dodgeT = -1;
  private readonly dodgeDir = new THREE.Vector3();
  private gliding = false;
  private sprinting = false;
  drawing = false;
  /** Current social emote (-1 = none) and its running time. */
  emote = -1;
  private emoteT = 0;
  private drawT = 0;
  private perfectCued = false;
  private aimHeld = false;
  private bashT = -1;
  private lastHurt = 10;
  private flinch = 0;
  private stepDist = 0;
  private crowPitch = 0;
  private crowBank = 0;
  private crowBoost = false;
  private crowCooldown = 0;
  private grapple: THREE.Vector3 | null = null;
  private grappleT = 0;
  private readonly anim: AnimInput;
  private readonly aimDir = new THREE.Vector3(0, 0, 1);
  readonly spawnPoint = new THREE.Vector3();
  /** Damage direction for the HUD/post splat (screen space x,y). */
  readonly hurtDir = new THREE.Vector2();
  hurtPulse = 0;
  kills = 0;

  constructor(
    readonly id: string,
    public name: string,
    look: PlayerLook,
    private readonly ctx: GameContext,
    private readonly events: PlayerEvents,
  ) {
    this.model = new HeroModel(look);
    this.model.addTo(ctx.scene);
    ctx.scene.add(this.crow.root);
    this.crow.root.visible = false;
    this.anim = defaultAnimInput(terrainHeight);
  }

  spawn(x: number, z: number, yaw: number): void {
    this.spawnPoint.set(x, terrainHeight(x, z), z);
    this.pos.copy(this.spawnPoint);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.downed = false;
    this.iFrames = 2;
    this.setCrow(false, true);
    this.model.cape.invalidate();
  }

  get aiming(): boolean {
    return (this.drawing || this.aimHeld) && !this.isCrow && !this.downed;
  }

  get maxHealth(): number {
    return PLAYER_MAX_HEALTH * this.stats.maxHealth;
  }

  get maxStamina(): number {
    return PLAYER_MAX_STAMINA * this.stats.stamina;
  }

  get maxInk(): number {
    return PLAYER_MAX_INK * this.stats.maxInk;
  }

  private get drawTime(): number {
    return DRAW_TIME / this.stats.drawSpeed;
  }

  get drawAmount(): number {
    return this.drawing ? clamp(this.drawT / this.drawTime, 0, 1) : 0;
  }

  get inPerfectWindow(): boolean {
    return this.drawing && this.drawT >= this.drawTime && this.drawT <= this.drawTime + PERFECT_WINDOW;
  }

  get dodging(): boolean {
    return this.dodgeT >= 0;
  }

  get isSprinting(): boolean {
    return this.sprinting;
  }

  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  /** Point the camera orbits around. */
  pivot(out: THREE.Vector3): THREE.Vector3 {
    if (this.isCrow) return out.copy(this.pos);
    const crouch = this.crouching || this.slideT >= 0 ? 0.45 : 0;
    return out.set(this.pos.x, this.pos.y + 1.55 - crouch, this.pos.z);
  }

  eye(out: THREE.Vector3): THREE.Vector3 {
    this.model.rig.headWorld(out);
    out.y += 0.08;
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    return out.addScaledVector(f, 0.12);
  }

  setInk(id: InkId): void {
    if (id === this.inkId) return;
    this.inkId = id;
    this.events.onInkChange(id);
  }

  private setCrow(on: boolean, silent = false): void {
    if (on === this.isCrow) return;
    this.isCrow = on;
    this.model.setVisible(!on);
    this.crow.root.visible = on;
    this.drawing = false;
    this.ctx.audio.drawStop();
    if (on) {
      this.pos.y += 1.2;
      this.vel.y = 6;
      const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const sp = Math.max(this.speed, CROW_CRUISE * 0.7);
      this.vel.x = f.x * sp;
      this.vel.z = f.z * sp;
      this.crowPitch = 0.2;
    } else {
      this.crowCooldown = 1.2;
      this.vel.y = Math.min(this.vel.y, 0);
    }
    if (!silent) {
      this.ctx.audio.transform();
      this.ctx.effects.shardBurst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, on ? 6 : 10);
      this.ctx.send({ k: 'fx', f: 'shards', p: [this.pos.x, this.pos.y + 1, this.pos.z] });
      if (!on) this.events.onCrowLanding(this.pos.clone());
    }
  }

  takeDamage(dmg: number, from: THREE.Vector3, camYaw: number): void {
    if (this.downed || this.iFrames > 0 || dmg <= 0) return;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
    }
    this.health = Math.max(0, this.health - dmg);
    this.lastHurt = 0;
    this.flinch = 1;
    this.hurtPulse = 1;
    // Direction relative to the camera for the damage splat.
    const a = Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - camYaw;
    this.hurtDir.set(-Math.sin(a), Math.cos(a));
    this.ctx.audio.hurt();
    this.ctx.shake(0.35 + dmg * 0.01);
    if (this.isCrow) this.setCrow(false);
    if (this.health <= 0) {
      this.exitVehicle();
      this.downed = true;
      this.downedTime = 0;
      this.drawing = false;
      this.ctx.audio.drawStop();
      this.events.onDowned();
    }
  }

  revive(): void {
    if (!this.downed) return;
    this.downed = false;
    this.health = this.maxHealth * 0.5;
    this.iFrames = 2;
  }

  heal(amount: number): void {
    if (this.downed) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  addInk(amount: number): void {
    this.ink = Math.min(this.maxInk, this.ink + amount);
  }

  /** Azure grapple: pull the archer toward a surface point. */
  startGrapple(p: THREE.Vector3): void {
    if (this.isCrow || this.downed) return;
    this.grapple = p.clone();
    this.grappleT = 0;
    this.vel.y = Math.max(this.vel.y, 4);
  }

  update(dt: number, input: InputLike, cam: CameraRig, inputEnabled: boolean): void {
    this.iFrames = Math.max(0, this.iFrames - dt);
    this.lastHurt += dt;
    this.flinch = damp(this.flinch, 0, 6, dt);
    this.hurtPulse = Math.max(0, this.hurtPulse - dt * 1.6);
    this.crowCooldown = Math.max(0, this.crowCooldown - dt);

    // Resource regeneration.
    this.ink = Math.min(this.maxInk, this.ink + INK_REGEN * this.stats.inkRegen * dt);
    if (this.lastHurt > 6 && !this.downed) this.health = Math.min(this.maxHealth, this.health + 4 * dt);

    if (this.downed) {
      this.downedTime += dt;
      this.vel.set(0, 0, 0);
      cam.mode = 'downed';
      this.animate(dt, cam);
      return;
    }

    if (inputEnabled) {
      if (input.pressed('ink1')) this.setInk(0);
      if (input.pressed('ink2')) this.setInk(1);
      if (input.pressed('ink3')) this.setInk(2);
      if (input.pressed('ink4')) this.setInk(3);
      if (input.pressed('inkNext')) this.setInk(((this.inkId + 1) % 4) as InkId);
      if (input.pressed('inkPrev')) this.setInk(((this.inkId + 3) % 4) as InkId);
      if (input.pressed('crow') && !this.vehicle) {
        if (this.isCrow) this.setCrow(false);
        else if (this.crowCooldown <= 0 && this.stamina > 15) this.setCrow(true);
        else this.events.onMessage(this.stamina <= 15 ? 'Too tired to take flight' : 'The ink is still settling…');
      }
    }

    if (this.vehicle) this.updateDriving(dt, input, cam, inputEnabled);
    else if (this.isCrow) this.updateCrow(dt, input, cam, inputEnabled);
    else this.updateHuman(dt, input, cam, inputEnabled);
    this.animate(dt, cam);
  }

  private updateHuman(dt: number, input: InputLike, cam: CameraRig, on: boolean): void {
    const mv = on ? input.move() : { x: 0, y: 0 };
    const fwd = cam.flatForward(new THREE.Vector3());
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const wish = new THREE.Vector3().addScaledVector(fwd, mv.y).addScaledVector(right, mv.x);
    const wishLen = Math.min(1, wish.length());
    if (wishLen > 0.001) wish.normalize();

    // --- Bow ----------------------------------------------------------------------------------
    this.aimHeld = on && input.isDown('aim');
    cam.zoom = damp(cam.zoom, this.aimHeld ? 1 : 0, 10, dt);
    const canShoot = this.dodgeT < 0 && this.bashT < 0;
    if (on && input.pressed('draw') && canShoot && !this.drawing) {
      this.drawing = true;
      this.drawT = 0;
      this.perfectCued = false;
      this.ctx.audio.drawStart();
    }
    if (this.drawing) {
      this.drawT += dt;
      this.ctx.audio.drawUpdate(this.drawAmount);
      if (!this.perfectCued && this.drawT >= this.drawTime) {
        this.perfectCued = true;
        this.ctx.audio.perfectWindow();
      }
      // Holding too long costs stamina and adds tremor.
      if (this.drawT > this.drawTime + TREMOR_AFTER) this.stamina = Math.max(0, this.stamina - 6 * dt);
      if (!on || input.released('draw') || !input.isDown('draw')) this.release(cam);
    }

    // --- Bash ---------------------------------------------------------------------------------
    if (on && input.pressed('melee') && this.bashT < 0 && !this.drawing) {
      this.bashT = 0;
      this.ctx.audio.swing();
    }
    if (this.bashT >= 0) {
      const prev = this.bashT;
      this.bashT += dt / 0.4;
      if (prev < 0.4 && this.bashT >= 0.4) {
        const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.events.onBash(this.pos.clone(), f);
      }
      if (this.bashT >= 1) this.bashT = -1;
    }

    // --- Movement state -----------------------------------------------------------------------
    const crouchHeld = on && input.isDown('crouch');
    const wantsSprint = on && input.isDown('sprint') && wishLen > 0.1 && !this.aiming && this.stamina > 0;
    if (on && input.pressed('crouch') && this.sprinting && this.grounded && this.slideT < 0) {
      this.slideT = 0;
      const boost = Math.max(this.speed, SPRINT) * 1.15;
      const dir = this.speed > 0.5 ? new THREE.Vector3(this.vel.x, 0, this.vel.z).normalize() : wish;
      this.vel.x = dir.x * boost;
      this.vel.z = dir.z * boost;
    }
    this.crouching = crouchHeld && this.slideT < 0;
    if (on && input.pressed('dodge') && this.dodgeT < 0 && this.grounded && this.stamina >= 18) {
      this.dodgeT = 0;
      this.stamina -= 18;
      this.iFrames = Math.max(this.iFrames, 0.32);
      this.dodgeDir.copy(wishLen > 0.1 ? wish : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
      this.ctx.audio.jump();
      if (this.drawing) {
        this.drawing = false;
        this.ctx.audio.drawStop();
      }
    }
    this.sprinting = wantsSprint && this.slideT < 0 && this.dodgeT < 0 && !this.crouching;

    let maxSpeed = wishLen * (this.sprinting ? SPRINT : RUN) * this.stats.moveSpeed;
    if (!this.sprinting && wishLen < 0.6) maxSpeed = wishLen * WALK / 0.6;
    if (this.aiming) maxSpeed = Math.min(maxSpeed, AIM_SPEED);
    if (this.crouching) maxSpeed = Math.min(maxSpeed, CROUCH_SPEED);

    // Stamina.
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - 14 * dt);
    else if (!this.gliding) this.stamina = Math.min(this.maxStamina, this.stamina + 24 * dt);

    // Jump with buffer + coyote time.
    this.jumpBuffer = on && input.pressed('jump') ? 0.15 : Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.dodgeT < 0) {
      this.vel.y = JUMP_V;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.slideT = -1;
      this.ctx.audio.jump();
    }
    // Glide with the cape (hold jump while falling).
    this.gliding = !this.grounded && on && input.isDown('jump') && this.vel.y < 0 && this.stamina > 0;
    if (this.gliding) this.stamina = Math.max(0, this.stamina - 5 * dt);

    // Horizontal velocity.
    if (this.grapple) {
      this.grappleT += dt;
      const to = this.grapple.clone().sub(this.pos);
      const d = to.length();
      if (d < 1.8 || this.grappleT > 1.6) {
        this.grapple = null;
        this.vel.multiplyScalar(0.5);
      } else {
        to.normalize();
        this.vel.lerp(to.multiplyScalar(26), Math.min(1, dt * 8));
      }
    } else if (this.dodgeT >= 0) {
      this.dodgeT += dt / 0.48;
      const sp = 10 * (1 - this.dodgeT * 0.6);
      this.vel.x = this.dodgeDir.x * sp;
      this.vel.z = this.dodgeDir.z * sp;
      if (this.dodgeT >= 1) this.dodgeT = -1;
    } else if (this.slideT >= 0) {
      this.slideT += dt;
      const fr = Math.exp(-1.8 * dt);
      this.vel.x *= fr;
      this.vel.z *= fr;
      if (this.slideT > 0.9 || this.speed < 3 || !crouchHeld) this.slideT = -1;
    } else {
      const accel = this.grounded ? (wishLen > 0.01 ? 42 : 55) : 10;
      const target = wish.clone().multiplyScalar(maxSpeed);
      this.vel.x = approach(this.vel.x, target.x, accel * dt);
      this.vel.z = approach(this.vel.z, target.z, accel * dt);
    }

    // Dream vines: push forward against one to climb it.
    const vine = on && !this.grapple ? this.ctx.world.vineAt(this.pos.x, this.pos.z, this.pos.y) : null;
    this.climbing = !!vine && mv.y > 0.3;
    if (vine && this.climbing) {
      this.vel.set(-vine.nx * 1.2, 4.2, -vine.nz * 1.2);
      this.gliding = false;
      if (this.pos.y >= vine.y1 - 0.1) {
        // Over the top: step onto the prop.
        this.pos.set(this.pos.x - vine.nx * 0.9, vine.y1 + 0.05, this.pos.z - vine.nz * 0.9);
        this.vel.set(0, 0, 0);
        this.climbing = false;
      }
    }

    // Vertical.
    if (this.climbing) {
      // Held on the vine: no gravity.
    } else if (!this.grapple) {
      if (this.gliding) {
        this.vel.y = Math.max(this.vel.y - GRAVITY * 0.25 * dt, -2.6);
        // Glide keeps forward momentum.
        const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.vel.x = damp(this.vel.x, f.x * 8, 2, dt);
        this.vel.z = damp(this.vel.z, f.z * 8, 2, dt);
      } else {
        this.vel.y -= GRAVITY * dt;
      }
    }
    this.pos.addScaledVector(this.vel, dt);

    // Ground: terrain, prop tops and painted bridges.
    const ground = this.ctx.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    const wasGrounded = this.grounded;
    if (this.pos.y <= ground || (wasGrounded && this.vel.y <= 0.01 && this.pos.y - ground < 0.35)) {
      if (!wasGrounded && this.vel.y < -12) this.ctx.shake(0.15);
      if (!wasGrounded && this.vel.y < -7) {
        const feet = new THREE.Vector3(this.pos.x, ground, this.pos.z);
        this.ctx.effects.dust(feet, Math.min(18, Math.round(-this.vel.y)), 2.2);
        if (this.vel.y < -14) this.ctx.effects.ring(feet, 2.5, 0x8a8170, 0.4);
      }
      this.pos.y = ground;
      this.vel.y = Math.max(0, this.vel.y);
      this.grounded = true;
      // Riding a moving platform (train roof): it carries you.
      const plat = this.ctx.world.platformAt(this.pos.x, this.pos.z, this.pos.y);
      this.riding = plat ? plat.id : -1;
      if (plat) this.pos.addScaledVector(plat.vel, dt);
    } else {
      this.grounded = false;
      this.riding = -1;
    }

    // Water: swim at the surface, slowly.
    const water = this.ctx.world.waterAt(this.pos.x, this.pos.z);
    this.swimming = water !== null && this.pos.y < water - 1.0;
    if (this.swimming && water !== null) {
      this.pos.y = water - 1.0;
      this.vel.y = Math.max(0, this.vel.y);
      this.grounded = true;
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 3) {
        this.vel.x *= 3 / hs;
        this.vel.z *= 3 / hs;
      }
      if (Math.random() < dt * 4) this.ctx.effects.bubbleBurst(new THREE.Vector3(this.pos.x, water, this.pos.z), 2, 0.4);
    }

    // Props and world bounds.
    this.ctx.world.colliders.resolve(this.pos, 0.36, 1.7);
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > PLAY_RADIUS + 30) {
      const k = (PLAY_RADIUS + 30) / r;
      this.pos.x *= k;
      this.pos.z *= k;
      this.events.onMessage('The ink thins here. Turn back.');
    }

    // Facing.
    if (this.aiming) {
      this.yaw = dampAngle(this.yaw, cam.yaw, 20, dt);
    } else if (this.speed > 0.4 && this.dodgeT < 0) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      this.yaw = dampAngle(this.yaw, target, this.slideT >= 0 ? 4 : 12, dt);
    }

    // Footsteps.
    if (this.grounded) {
      this.stepDist += this.speed * dt;
      if (this.stepDist > (this.sprinting ? 1.6 : 1.1)) {
        this.stepDist = 0;
        this.ctx.audio.footstep();
        if (this.sprinting) this.ctx.effects.dust(new THREE.Vector3(this.pos.x, this.pos.y, this.pos.z), 3, 1.1);
      }
    }

    cam.mode = this.aiming ? 'aim' : this.sprinting ? 'sprint' : 'explore';
  }

  private release(cam: CameraRig): void {
    const draw = this.drawAmount;
    const perfect = this.inPerfectWindow;
    this.drawing = false;
    this.ctx.audio.drawStop();
    if (draw < MIN_DRAW_TO_FIRE) return;
    let ink = this.inkId;
    const cost = inkById(ink).cost;
    if (this.ink < cost) {
      this.events.onMessage(`Not enough ink for ${inkById(ink).name} — loosing a Bone arrow`);
      ink = 0;
    } else {
      this.ink -= cost;
    }
    const origin = this.model.arrowOrigin(new THREE.Vector3());
    // Spawn just in front of the bow so arrows never start inside the body.
    origin.addScaledVector(cam.forward(new THREE.Vector3()), 0.25);
    const aimPoint = this.aimPoint(cam);
    this.events.onFire({ origin, aimPoint, draw, perfect, ink });
    this.ctx.audio.release(draw, perfect);
    cam.kick(0.025 + draw * 0.02, perfect ? 6 : 3);
    if (perfect) this.ctx.shake(0.12);
  }

  /** World point under the crosshair (terrain, props), up to 300 m. */
  aimPoint(cam: CameraRig): THREE.Vector3 {
    const origin = cam.camera.position.clone();
    const dir = cam.camera.getWorldDirection(new THREE.Vector3());
    // Tremor sway after holding too long.
    if (this.drawing && this.drawT > this.drawTime + TREMOR_AFTER) {
      const k = Math.min(1, (this.drawT - this.drawTime - TREMOR_AFTER) / 2) * 0.025;
      dir.x += (Math.random() - 0.5) * k;
      dir.y += (Math.random() - 0.5) * k;
      dir.normalize();
    }
    const maxD = 300;
    let dist = this.ctx.world.raycastTerrain(origin, dir, maxD);
    if (dist < 0) dist = maxD;
    for (let s = 2; s < dist; s += 0.6) {
      const q = origin.clone().addScaledVector(dir, s);
      if (this.ctx.world.colliders.pointInside(q)) {
        dist = s;
        break;
      }
      if (s > 60) s += 1.2;
    }
    return origin.addScaledVector(dir, dist);
  }

  private updateCrow(dt: number, input: InputLike, cam: CameraRig, on: boolean): void {
    cam.mode = 'crow';
    const mv = on ? input.move() : { x: 0, y: 0 };
    this.crowBoost = on && input.isDown('sprint') && this.stamina > 0;
    if (this.crowBoost) this.stamina = Math.max(0, this.stamina - 18 * dt);
    else this.stamina = Math.min(this.maxStamina, this.stamina + 8 * dt);
    if (this.stamina <= 0 && !this.crowBoost) this.stamina = 0;

    // Steering follows the camera; pitch from camera pitch, ascend/dive keys add to it.
    let pitchTarget = clamp(cam.pitch + 0.15, -0.9, 0.7);
    if (on && input.isDown('jump')) pitchTarget = Math.max(pitchTarget, 0.45);
    if (on && input.isDown('crouch')) pitchTarget = Math.min(pitchTarget, -0.6);
    this.crowPitch = damp(this.crowPitch, pitchTarget, 4, dt);
    const prevYaw = this.yaw;
    this.yaw = dampAngle(this.yaw, cam.yaw + mv.x * -0.6, 3.2, dt);
    const turnRate = wrapAngle(this.yaw - prevYaw) / Math.max(dt, 1e-4);
    this.crowBank = damp(this.crowBank, clamp(-turnRate * 0.5, -1, 1), 5, dt);

    let speed = this.speed3();
    const target = (this.crowBoost ? CROW_BOOST : mv.y > 0.1 ? CROW_FAST : mv.y < -0.1 ? 9 : CROW_CRUISE) * this.stats.crowSpeed;
    speed = damp(speed, target, this.crowBoost ? 2.5 : 1.2, dt);
    // Energy: diving adds speed, climbing costs it.
    speed += -Math.sin(this.crowPitch) * 12 * dt;
    speed = clamp(speed, 6, 55);
    const cp = Math.cos(this.crowPitch);
    this.vel.set(Math.sin(this.yaw) * cp * speed, Math.sin(this.crowPitch) * speed, Math.cos(this.yaw) * cp * speed);
    this.pos.addScaledVector(this.vel, dt);

    const ground = terrainHeight(this.pos.x, this.pos.z);
    const maxAlt = ground + 140;
    if (this.pos.y > maxAlt) this.pos.y = maxAlt;
    if (this.pos.y < ground + 0.9) {
      this.pos.y = ground + 0.9;
      // Diving into the ground lands you.
      if (this.crowPitch < -0.35) this.setCrow(false);
    }
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > 620) {
      this.pos.x *= 620 / r;
      this.pos.z *= 620 / r;
    }
    if (Math.random() < dt * (this.crowBoost ? 6 : 2.5)) this.ctx.audio.flap();
    if (!this.isCrow) return;
    this.crow.root.position.copy(this.pos);
    this.crow.root.rotation.set(0, this.yaw, 0);
    this.crow.update(dt, this.crowBoost ? 1 : mv.y > 0.1 || this.crowPitch > 0.2 ? 0.8 : 0.25, this.crowBank, this.crowPitch, this.crowBoost);
  }

  /** Start an emote; returns false when it can't play right now. */
  playEmote(id: number): boolean {
    if (!EMOTES[id] || this.isCrow || this.vehicle || this.downed || !this.grounded) return false;
    this.emote = id;
    this.emoteT = 0;
    this.drawing = false;
    return true;
  }

  enterVehicle(v: Vehicle): void {
    if (this.isCrow) this.setCrow(false, true);
    this.vehicle = v;
    v.driver = this.id;
    this.drawing = false;
    this.ctx.audio.drawStop();
    this.model.cape.invalidate();
  }

  exitVehicle(): void {
    const v = this.vehicle;
    if (!v) return;
    this.vehicle = null;
    v.driver = null;
    // Step out on the driver's side.
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(v.spec.radius + 0.9);
    this.pos.set(v.pos.x + side.x, 0, v.pos.z + side.z);
    this.pos.y = terrainHeight(this.pos.x, this.pos.z);
    this.ctx.world.colliders.resolve(this.pos, 0.36, 1.7);
    this.vel.copy(v.vel).multiplyScalar(0.4);
    this.vel.y = 0;
    this.model.cape.invalidate();
  }

  /** Driving: input → vehicle controls; the archer sits on the seat. */
  private updateDriving(dt: number, input: InputLike, cam: CameraRig, on: boolean): void {
    const v = this.vehicle!;
    const mv = on ? input.move() : { x: 0, y: 0 };
    const boost = on && input.isDown('sprint') && this.stamina > 1;
    if (boost) this.stamina = Math.max(0, this.stamina - 12 * dt);
    else this.stamina = Math.min(this.maxStamina, this.stamina + 10 * dt);
    const impact = v.update(dt, { throttle: mv.y, steer: mv.x, handbrake: on && input.isDown('jump'), boost }, this.ctx.world.colliders);
    if (impact > 9) {
      this.ctx.shake(Math.min(0.8, impact * 0.04));
      this.ctx.audio.thud();
      if (impact > 14) this.takeDamage(Math.round((impact - 14) * 2.5), v.pos.clone().add(v.vel), cam.yaw);
    }
    v.chassisToWorld(v.spec.seat, this.pos);
    this.pos.y -= 0.02;
    this.yaw = v.yaw;
    this.vel.copy(v.vel);
    this.grounded = true;
    cam.mode = 'vehicle';
  }

  get driving(): boolean {
    return this.vehicle !== null;
  }

  private speed3(): number {
    return this.vel.length();
  }

  get crowBoosting(): boolean {
    return this.isCrow && this.crowBoost;
  }

  private animate(dt: number, cam: CameraRig): void {
    if (this.isCrow) return;
    const a = this.anim;
    a.dt = dt;
    const local = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    const sp = local.length();
    a.speed = this.dodgeT >= 0 || this.slideT >= 0 ? 0 : sp;
    if (sp > 0.05) {
      // Body-space movement direction (for strafing while aiming).
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      a.moveX = (local.x * c + local.z * s) / sp;
      a.moveZ = (-local.x * s + local.z * c) / sp;
    } else {
      a.moveX = 0;
      a.moveZ = 1;
    }
    a.grounded = this.grounded || this.isCrow;
    a.verticalVelocity = this.vel.y;
    a.crouch = this.crouching ? 1 : this.slideT >= 0 ? 0.8 : 0;
    a.sprint = this.sprinting;
    a.upper = this.aiming ? 'bow' : this.gliding || this.climbing || this.swimming ? 'glide' : this.bashT >= 0 ? 'bash' : 'relaxed';
    a.action = this.aiming ? this.drawAmount : this.bashT >= 0 ? this.bashT : 0;
    a.aimPitch = cam.pitch;
    a.lookYaw = this.aiming ? 0 : clamp(wrapAngle(cam.yaw - this.yaw), -1, 1) * 0.6;
    a.roll = this.dodgeT;
    a.fall = this.downed ? Math.min(1, this.downedTime * 2.2) : 0;
    a.flinch = this.flinch;
    if (this.emote >= 0) {
      this.emoteT += dt;
      const def = EMOTES[this.emote];
      if (sp > 0.8 || this.aiming || !this.grounded || this.downed || this.vehicle || (!def.loop && this.emoteT > def.dur)) this.emote = -1;
    }
    a.emote = this.emote;
    a.emoteT = this.emoteT;
    if (this.vehicle) {
      const v = this.vehicle;
      a.speed = 0;
      a.upper = 'relaxed';
      a.roll = -1;
      a.crouch = 0;
      a.lookYaw = clamp(-v.steer * 0.4, -0.5, 0.5);
      a.seated = { handL: v.chassisToWorld(v.spec.handL, this.seatL), handR: v.chassisToWorld(v.spec.handR, this.seatR) };
    } else {
      a.seated = null;
    }
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.set(this.vehicle ? -this.vehicle.pitch : 0, this.yaw, this.vehicle ? this.vehicle.roll : 0, 'YXZ');
    cam.forward(this.aimDir);
    this.model.update(a, this.aimDir, this.drawing);

    // Ink-reactive cape.
    const look = this.model.baseCapeColor;
    const accent = this.ctx.palette.current.colors.accent;
    this.model.setCapeColor(this.inkId === 0 ? look : accent, dt);
  }

  netState(): AvatarState {
    const q = (v: number): number => Math.round(v * 100) / 100;
    return {
      p: [q(this.pos.x), q(this.pos.y), q(this.pos.z)],
      y: q(this.yaw),
      ap: q(this.aimDir.y),
      sp: q(this.speed),
      f: encodeFlags({
        grounded: this.grounded, aiming: this.aiming, crow: this.isCrow, crouch: this.crouching || this.slideT >= 0,
        sprint: this.sprinting, dead: this.downed, glide: this.gliding, dodge: this.dodgeT >= 0,
      }),
      d: q(this.drawAmount),
      i: this.inkId,
      h: Math.round((this.health / this.maxHealth) * 100),
    };
  }

  dispose(): void {
    this.model.removeFrom(this.ctx.scene);
    this.ctx.scene.remove(this.crow.root);
  }
}
