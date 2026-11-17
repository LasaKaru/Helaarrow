import { GUNS, type GunDef, type GunId, type RangedWeapon, RANGED } from '../../shared/firearms';
import { MOUNTED, MOUNTED_SWING, canFightFrom } from '../../shared/mounted';
import * as THREE from 'three';
import { weaponById, nextCombo, WEAPON_ORDER, type WeaponDef, type WeaponId, type Swing } from '../../shared/weapons';
import { HeroModel } from '../characters/HeroModel';
import { hurtKick, swingKick } from '../../shared/feel';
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
import { BASE_EFFECTS, type SkillEffects } from '../../shared/skills';
import { hypot } from '../../shared/fastmath';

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
  /** Fired from a gun (W3), not the bow. */
  gun?: GunId;
}

export interface PlayerEvents {
  onFire(req: FireRequest): void;
  onInkChange(ink: InkId): void;
  onBash(pos: THREE.Vector3, forward: THREE.Vector3): void;
  /** A melee swing lands (Game finds the targets). */
  onSwing(weapon: WeaponDef, swing: Swing, heavy: boolean, pos: THREE.Vector3, forward: THREE.Vector3): void;
  /** A thrown weapon leaves the hand. */
  onThrow(weapon: WeaponDef, swing: Swing, heavy: boolean, origin: THREE.Vector3, aimPoint: THREE.Vector3): void;
  onWeaponChange(id: WeaponId): void;
  onCrowLanding(pos: THREE.Vector3): void;
  /** A big landing; return true to soften it (hay carts, air assassinations). */
  onLanding?(impact: number, pos: THREE.Vector3): boolean;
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
/** Diving (I14): seconds of breath, swim speed under the water, and the depth it takes to dive. */
const BREATH_SECONDS = 40;
const DIVE_SPEED = 3.2;
const DIVE_DEPTH = 2.4;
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
  /** Ink mastery (F25): cost multiplier per ink. */
  inkCostMul: number[] = [1, 1, 1, 1];
  /** Fraction (0..1) along a segment where it first meets a Yaksha, if it does (set by the game). */
  aimHit: ((a: THREE.Vector3, b: THREE.Vector3) => number | null) | null = null;
  isCrow = false;
  /** The vehicle being driven, if any. */
  vehicle: Vehicle | null = null;
  /** Something nearby worth a glance (P1: set by the game each frame), or null. */
  lookTarget: THREE.Vector3 | null = null;
  private readonly seatL = new THREE.Vector3();
  private readonly seatR = new THREE.Vector3();
  downed = false;
  downedTime = 0;
  /** Accumulated invulnerability after respawn / dodge. */
  iFrames = 0;
  /** A burst of speed: seconds left and how much faster. */
  hasteT = 0;
  private hasteMul = 1;
  private coyote = 0;
  private jumpBuffer = 0;
  private crouching = false;
  /** On a Dream vine. */
  climbing = false;
  /** Swan-dive pose 0..1 (leap of faith, set by the stealth system). */
  dive = 0;
  /** Hanging from a zipline (set by the zipline system). */
  hanging = false;
  /** Hanging at the top of a wall: shimmy sideways, pull up with forward. */
  private ledge = false;
  /** Hero skill effects (README §5.7), set by the game. */
  skills: SkillEffects = { ...BASE_EFFECTS };
  /** Parkour state (README §5.4). */
  parkour: 'none' | 'mantle' | 'climb' | 'wallrun' = 'none';
  private pkT = 0;
  private pkDur = 0.3;
  private pkVault = false;
  private pkTop = 0;
  private readonly pkFrom = new THREE.Vector3();
  private readonly pkTo = new THREE.Vector3();
  private readonly pkExit = new THREE.Vector3();
  /** Outward normal of the wall being climbed or run along (x, z). */
  readonly wallN = new THREE.Vector2();
  private readonly wallT = new THREE.Vector2();
  private wallPush = 0;
  private wallCool = 0;
  private climbPhase = 0;
  private rollBuffer = 0;
  private hinted = false;
  /** Lifetime parkour counters (tutorial/achievements). */
  readonly moves = { mantles: 0, vaults: 0, climbs: 0, wallRuns: 0, wallJumps: 0, rolls: 0 };
  /** Swimming in a river. */
  swimming = false;
  /** Diving under the water (I14): crouch in deep water to go under, jump to come up. */
  underwater = false;
  /** Breath left while diving (0..1). */
  breath = 1;
  private swimUp = 0;
  private drownT = 0;
  private diveHinted = false;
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
  /** What the hero shoots with (W3): the ink bow, or a musket or pistol in its place. */
  ranged: RangedWeapon = 'bow';
  /** Rounds left in the gun, and seconds into a reload (-1 = not reloading). */
  gunRounds = 1;
  gunReloadT = -1;
  /** Equipped weapon and the ones the hero can switch to (README §7.4). */
  weapon: WeaponId = 'bow';
  weapons: WeaponId[] = ['bow', 'kastane'];
  /** A thrown weapon is in flight (chakram / vel) — wait for it to come back. */
  thrownOut = false;
  private swing: Swing | null = null;
  private swingHeavy = false;
  private swingT = -1;
  private swingHit = false;
  private comboIdx = -1;
  private sinceSwing = 10;
  private chargeT = -1;
  private spinYaw = 0;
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
  /** The Scribe's Test (L2): a narrower perfect-draw window, and no health back out of combat. */
  perfectScale = 1;
  regen = true;
  /** Health regained out of combat, and fall damage, as multiples (R4 rules). */
  regenRate = 1;
  fallScale = 1;
  private hurtKickP = 0;
  private hurtKickY = 0;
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
    this.swingT = -1;
    this.chargeT = -1;
    this.yaw = yaw;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.downed = false;
    this.iFrames = 2;
    this.setCrow(false, true);
    this.model.cape.invalidate();
  }

  /** Gliding on the cape. */
  get isGliding(): boolean {
    return this.gliding;
  }

  /** Back to human form at once (H4). */
  leaveCrow(): void {
    if (this.isCrow) this.setCrow(false, true);
  }

  /** Put the hero somewhere else without healing or resetting them (H4: Get unstuck). */
  relocate(x: number, y: number, z: number): void {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.climbing = false;
    this.hanging = false;
    this.grounded = true;
    this.iFrames = Math.max(this.iFrames, 1);
    this.model.cape.invalidate();
  }

  get aiming(): boolean {
    return (this.drawing || (this.aimHeld && this.weapon === 'bow')) && !this.isCrow && !this.downed;
  }

  get weaponDef(): WeaponDef {
    return weaponById(this.weapon);
  }

  /** Mid-swing or charging a melee / throw attack. */
  get attacking(): boolean {
    return this.swingT >= 0 || this.chargeT >= 0;
  }

  /** Heavy-attack charge 0..1 (HUD meter). */
  get charge(): number {
    const def = this.weaponDef;
    return this.chargeT >= 0 && def.heavy ? clamp(this.chargeT / def.chargeTime, 0, 1) : 0;
  }

  /** Cycle to the next unlocked weapon. */
  cycleWeapon(dir = 1): void {
    const list = this.weapons.length ? this.weapons : (['bow'] as WeaponId[]);
    const i = Math.max(0, list.indexOf(this.weapon));
    this.equip(list[(i + dir + list.length) % list.length]);
  }

  equip(id: WeaponId): void {
    if (id === this.weapon || !this.weapons.includes(id)) return;
    if (this.drawing) {
      this.drawing = false;
      this.ctx.audio.drawStop();
    }
    this.swingT = -1;
    this.chargeT = -1;
    this.comboIdx = -1;
    this.weapon = id;
    this.model.setWeapon(id);
    this.events.onWeaponChange(id);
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
    // A gun only has to come up to the shoulder.
    if (this.ranged !== 'bow') return GUNS[this.ranged].ready;
    return DRAW_TIME / this.stats.drawSpeed / (this.vehicle ? MOUNTED.drawSlow : 1);
  }

  /** Carry the ink bow, or a musket or pistol in its place (W3). A gun comes loaded. */
  setRanged(r: RangedWeapon): void {
    if (r === this.ranged) return;
    if (this.drawing) {
      this.drawing = false;
      this.ctx.audio.drawStop();
    }
    this.ranged = r;
    this.gunReloadT = -1;
    this.gunRounds = r === 'bow' ? 0 : GUNS[r].rounds;
    this.model.setGun(r === 'bow' ? null : r);
  }

  /** 0..1 through a reload, or null when not reloading. */
  get gunReload(): number | null {
    return this.ranged !== 'bow' && this.gunReloadT >= 0 ? clamp(this.gunReloadT / GUNS[this.ranged].reload, 0, 1) : null;
  }

  /** Start reloading (W3): nothing to do with a full gun, a bow, or mid-shot. */
  reloadGun(): boolean {
    if (this.ranged === 'bow' || this.gunReloadT >= 0 || this.drawing || this.gunRounds >= GUNS[this.ranged].rounds) return false;
    this.gunReloadT = 0;
    this.ctx.audio.reloadStart();
    return true;
  }

  get drawAmount(): number {
    return this.drawing ? clamp(this.drawT / this.drawTime, 0, 1) : 0;
  }

  get inPerfectWindow(): boolean {
    return this.drawing && this.ranged === 'bow' && this.drawT >= this.drawTime && this.drawT <= this.drawTime + PERFECT_WINDOW * this.skills.perfectWindow * this.perfectScale;
  }

  get dodging(): boolean {
    return this.dodgeT >= 0;
  }

  get isSprinting(): boolean {
    return this.sprinting;
  }

  /** Stealth inputs (README §8.6). */
  get isCrouching(): boolean {
    return this.crouching;
  }

  get speed(): number {
    return hypot(this.vel.x, this.vel.z);
  }

  /** Point the camera orbits around. */
  pivot(out: THREE.Vector3): THREE.Vector3 {
    if (this.isCrow) return out.copy(this.pos);
    const crouch = this.crouching || this.slideT >= 0 ? 0.45 : 0;
    return out.set(this.pos.x, this.pos.y + 1.55 - crouch, this.pos.z);
  }

  eye(out: THREE.Vector3): THREE.Vector3 {
    if (!this.eyeReady) return this.rawEye(out);
    return out.copy(this.pos).add(this.eyeOff);
  }

  /** The head bone's eye point: it moves with every step, flinch and turn of the animation. */
  private rawEye(out: THREE.Vector3): THREE.Vector3 {
    this.model.rig.headWorld(out);
    out.y += 0.08;
    return out.addScaledVector(this._eyeF.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 0.12);
  }

  /**
   * First-person eye (after P1's authored motion): the head bone bobs, sways
   * and flinches with the clips, which is right on the body but makes a
   * camera swim. The eye follows it smoothed, relative to the body, so
   * crouching, climbing and rolling still carry the view while the walk's
   * bob and sway are filtered out (the camera adds its own gentle bob).
   */
  private updateEye(dt: number): void {
    this.rawEye(this._eyeT).sub(this.pos);
    if (!this.eyeReady || dt <= 0 || dt > 0.5) {
      this.eyeOff.copy(this._eyeT);
      this.eyeReady = true;
      return;
    }
    const k = 1 - Math.exp(-dt * 7);
    this.eyeOff.x += (this._eyeT.x - this.eyeOff.x) * k;
    this.eyeOff.z += (this._eyeT.z - this.eyeOff.z) * k;
    this.eyeOff.y += (this._eyeT.y - this.eyeOff.y) * (1 - Math.exp(-dt * 5));
  }

  private readonly eyeOff = new THREE.Vector3();
  private readonly _eyeT = new THREE.Vector3();
  private readonly _eyeF = new THREE.Vector3();
  private eyeReady = false;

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
    this.lastHitFrom.copy(from);
    dmg = Math.round(dmg * this.skills.damageTaken);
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
    // The camera is knocked away from the blow (P2).
    const kick = hurtKick(this.hurtDir.x, this.hurtDir.y, dmg / 40);
    this.hurtKickP += kick.pitch;
    this.hurtKickY += kick.yaw;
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

  /** Run faster for a few seconds (the Slipstream skill, W1). */
  haste(mul: number, seconds: number): void {
    this.hasteMul = Math.max(1, mul);
    this.hasteT = Math.max(this.hasteT, seconds);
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
    this.hasteT = Math.max(0, this.hasteT - dt);
    this.lastHurt += dt;
    this.flinch = damp(this.flinch, 0, 6, dt);
    this.hurtPulse = Math.max(0, this.hurtPulse - dt * 1.6);
    this.crowCooldown = Math.max(0, this.crowCooldown - dt);

    // Resource regeneration.
    this.ink = Math.min(this.maxInk, this.ink + INK_REGEN * this.stats.inkRegen * dt);
    if (this.regen && this.regenRate > 0 && this.lastHurt > 6 && !this.downed) this.health = Math.min(this.maxHealth, this.health + 4 * this.regenRate * dt);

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
    if (on && input.pressed('weaponNext') && !this.drawing && this.swingT < 0) this.cycleWeapon(1);
    const canShoot = this.dodgeT < 0 && this.bashT < 0 && this.weapon === 'bow' && !this.underwater;
    if (this.weapon !== 'bow') this.updateWeapon(dt, input, cam, on);
    // A gun (W3): reload on the key, or by pulling the trigger on an empty barrel; no shot while the ramrod is out.
    const gun = this.ranged !== 'bow' ? GUNS[this.ranged] : null;
    if (gun) {
      if (this.gunReloadT >= 0) {
        this.gunReloadT += dt;
        if (this.gunReloadT >= gun.reload) {
          this.gunReloadT = -1;
          this.gunRounds = gun.rounds;
          this.ctx.audio.reloadDone();
        }
        // Switching to a blade puts the half-loaded gun away.
        if (this.weapon !== 'bow') this.gunReloadT = -1;
      }
      if (on && input.pressed('reload') && canShoot) this.reloadGun();
      if (on && input.pressed('draw') && canShoot && !this.drawing && this.gunReloadT < 0 && this.gunRounds <= 0) {
        this.events.onMessage('Empty — reload!');
        this.reloadGun();
      }
    }
    const loaded = !gun || (this.gunRounds > 0 && this.gunReloadT < 0);
    if (on && input.pressed('draw') && canShoot && !this.drawing && loaded) {
      this.drawing = true;
      this.drawT = 0;
      this.perfectCued = false;
      if (!gun) this.ctx.audio.drawStart();
    }
    if (this.drawing && gun) {
      // Shouldered: it fires the moment the trigger is let go, steady however long you hold.
      this.drawT += dt;
      if (!on || input.released('draw') || !input.isDown('draw')) this.release(cam);
    } else if (this.drawing) {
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
    if (on && input.pressed('melee') && this.bashT < 0 && !this.drawing && !this.attacking) {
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

    // Diving (I14): in deep water crouch takes you under and jump brings you up; under the water the breath runs down.
    this.swimUp = !on ? 0.15 : input.isDown('jump') ? 1 : crouchHeld ? -1 : 0.15;
    if (this.swimming && !this.underwater) {
      const w = this.ctx.world.waterAt(this.pos.x, this.pos.z);
      const deep = w !== null && w - this.ctx.world.groundAt(this.pos.x, this.pos.z, this.pos.y - 3) > DIVE_DEPTH;
      if (deep && !this.diveHinted) {
        this.diveHinted = true;
        this.events.onMessage('Deep water — crouch to dive, jump to come up');
      }
      if (deep && on && input.pressed('crouch')) {
        this.underwater = true;
        this.vel.y = -2.5;
        this.ctx.effects.bubbleBurst(new THREE.Vector3(this.pos.x, w!, this.pos.z), 10, 0.8);
      }
    }
    if (this.underwater) {
      this.breath = Math.max(0, this.breath - dt / BREATH_SECONDS);
      this.crouching = false;
      this.sprinting = false;
      if (this.breath <= 0) {
        // Out of breath: kicked back up, and it hurts until you get there.
        this.swimUp = 1;
        this.drownT -= dt;
        if (this.drownT <= 0) {
          this.drownT = 1;
          this.takeDamage(8, this.pos.clone().setY(this.pos.y + 2), this.yaw);
        }
      }
    } else {
      this.breath = Math.min(1, this.breath + dt / 3);
      this.drownT = 0;
    }

    let maxSpeed = wishLen * (this.sprinting ? SPRINT : RUN) * this.stats.moveSpeed * (this.hasteT > 0 ? this.hasteMul : 1);
    if (!this.sprinting && wishLen < 0.6) maxSpeed = wishLen * WALK / 0.6;
    if (this.aiming) maxSpeed = Math.min(maxSpeed, AIM_SPEED);
    if (this.swingT >= 0) maxSpeed *= this.swing?.style === 'spin' ? 0.6 : 0.3;
    else if (this.chargeT >= 0) maxSpeed = Math.min(maxSpeed, AIM_SPEED);
    if (this.crouching) maxSpeed = Math.min(maxSpeed, CROUCH_SPEED);
    if (this.underwater) maxSpeed = wishLen * DIVE_SPEED;

    // Stamina.
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - 14 * this.skills.sprintCost * dt);
    else if (!this.gliding && this.parkour === 'none' && !this.climbing) this.stamina = Math.min(this.maxStamina, this.stamina + 24 * dt);

    // Jump with buffer + coyote time.
    this.jumpBuffer = on && input.pressed('jump') ? 0.15 : Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.dodgeT < 0 && !this.underwater) {
      this.vel.y = JUMP_V;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.slideT = -1;
      this.ctx.audio.jump();
    }
    // Glide with the cape (hold jump while falling).
    this.gliding = !this.grounded && on && input.isDown('jump') && this.vel.y < 0 && this.stamina > 0 && !this.underwater;
    if (this.gliding) this.stamina = Math.max(0, this.stamina - 5 * (this.skills.featherfall ? 0.5 : 1) * dt);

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
      const accel = this.underwater ? 7 : this.grounded ? (wishLen > 0.01 ? 42 : 55) : 10;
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
    if (on && !this.grapple && !this.climbing && this.dodgeT < 0) this.updateParkour(dt, input, wish, wishLen, mv);
    else if (this.parkour !== 'mantle') this.parkour = 'none';
    if (this.parkour === 'climb' || this.parkour === 'wallrun') this.gliding = false;
    if (this.parkour === 'climb') this.climbing = true;

    // Parkour (README §5.4): mantles and vaults move the body on a scripted arc.
    if (this.parkour === 'mantle') this.updateMantle(dt);
    else this.stepBody(dt);

    // Facing.
    if (this.parkour === 'climb') {
      this.yaw = dampAngle(this.yaw, Math.atan2(-this.wallN.x, -this.wallN.y), 14, dt);
    } else if (this.aiming || this.attacking) {
      this.yaw = dampAngle(this.yaw, cam.yaw, this.swingT >= 0 ? 10 : 20, dt);
    } else if (this.speed > 0.4 && this.dodgeT < 0) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      this.yaw = dampAngle(this.yaw, target, this.slideT >= 0 ? 4 : 12, dt);
    }

    // Footsteps.
    if (this.grounded) {
      this.stepDist += this.speed * dt;
      if (this.stepDist > (this.sprinting ? 1.6 : 1.1)) {
        this.stepDist = 0;
        this.ctx.audio.footstep(this.sprinting ? 1.35 : this.crouching ? 0.5 : 1);
        if (this.sprinting) this.ctx.effects.dust(new THREE.Vector3(this.pos.x, this.pos.y, this.pos.z), 3, 1.1);
      }
    }

    cam.mode = this.aiming ? 'aim' : this.sprinting ? 'sprint' : 'explore';
  }

  /** Gravity, integration, ground, water and prop collision for one step. */
  private stepBody(dt: number): void {
    // The vertical speed before this step's forces: the move below uses the average of before and after, which is
    // exact under gravity, so a jump reaches the same height at 30, 60 or 144 frames a second (release QA).
    const vy0 = this.vel.y;
    // Vertical.
    if (this.climbing) {
      // Held on the vine: no gravity.
    } else if (this.underwater) {
      // Under the water: no gravity, a gentle drift up, and jump / crouch to rise and sink.
      this.vel.y = approach(this.vel.y, this.swimUp * DIVE_SPEED, 9 * dt);
    } else if (!this.grapple) {
      if (this.gliding) {
        this.vel.y = Math.max(this.vel.y - GRAVITY * 0.25 * dt, -2.6);
        // Glide keeps forward momentum.
        const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.vel.x = damp(this.vel.x, f.x * 8, 2, dt);
        this.vel.z = damp(this.vel.z, f.z * 8, 2, dt);
      } else {
        this.vel.y -= GRAVITY * (this.parkour === 'wallrun' ? 0.28 : 1) * dt;
      }
      // Wind columns carry you up (paper updrafts in the Margin).
      const lift = this.ctx.world.updraftAt(this.pos.x, this.pos.y, this.pos.z);
      if (lift > 0) {
        this.vel.y = Math.min(this.vel.y + lift * dt, 13);
        this.grounded = false;
      }
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += (vy0 + this.vel.y) * 0.5 * dt;

    // Ground: terrain, prop tops and painted bridges.
    const ground = this.ctx.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    const wasGrounded = this.grounded;
    if (this.pos.y <= ground || (wasGrounded && this.vel.y <= 0.01 && this.pos.y - ground < 0.35)) {
      if (!wasGrounded && this.vel.y < -12) this.ctx.shake(0.15);
      if (!wasGrounded) this.land(-this.vel.y);
      if (!wasGrounded && this.vel.y < -5 && !this.isCrow) this.ctx.audio.land(-this.vel.y);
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

    // Water: swim at the surface, slowly — or under it, when diving.
    const water = this.ctx.world.waterAt(this.pos.x, this.pos.z);
    if (this.underwater && (water === null || (this.pos.y >= water - 1.0 && this.vel.y >= 0))) {
      this.underwater = false;
      if (water !== null) this.ctx.effects.bubbleBurst(new THREE.Vector3(this.pos.x, water, this.pos.z), 8, 0.6);
    }
    this.swimming = water !== null && (this.underwater || this.pos.y < water - 1.0);
    if (this.underwater && water !== null) {
      this.pos.y = Math.min(this.pos.y, water - 1.0);
      const hs = hypot(this.vel.x, this.vel.z);
      if (hs > DIVE_SPEED) {
        this.vel.x *= DIVE_SPEED / hs;
        this.vel.z *= DIVE_SPEED / hs;
      }
      if (Math.random() < dt * 3) this.ctx.effects.bubbleBurst(new THREE.Vector3(this.pos.x, this.pos.y + 1.7, this.pos.z), 1, 0.25);
    } else if (this.swimming && water !== null) {
      this.pos.y = water - 1.0;
      this.vel.y = Math.max(0, this.vel.y);
      this.grounded = true;
      const hs = hypot(this.vel.x, this.vel.z);
      if (hs > 3) {
        this.vel.x *= 3 / hs;
        this.vel.z *= 3 / hs;
      }
      if (Math.random() < dt * 4) this.ctx.effects.bubbleBurst(new THREE.Vector3(this.pos.x, water, this.pos.z), 2, 0.4);
    }

    // Props and world bounds.
    this.ctx.world.colliders.resolve(this.pos, 0.36, 1.7);
    const r = hypot(this.pos.x, this.pos.z);
    if (r > PLAY_RADIUS + 30) {
      const k = (PLAY_RADIUS + 30) / r;
      this.pos.x *= k;
      this.pos.z *= k;
      this.events.onMessage('The ink thins here. Turn back.');
    }
  }

  /** A wall the player is touching: nearest collider side within reach, tall enough to matter. */
  private touchWall(): { nx: number; nz: number; px: number; pz: number; top: number } | null {
    const y = this.pos.y;
    const s = this.ctx.world.colliders.nearestSurface(this.pos.x, this.pos.z, 0.36 + 0.3, (c) => c.y1 >= y + 0.45 && c.y0 <= y + 1.2);
    if (!s) return null;
    return { nx: s.nx, nz: s.nz, px: s.px, pz: s.pz, top: s.c.y1 };
  }

  private updateParkour(dt: number, input: InputLike, wish: THREE.Vector3, wishLen: number, mv: { x: number; y: number }): void {
    this.wallCool = Math.max(0, this.wallCool - dt);
    if (this.parkour === 'mantle') return;
    if (!this.grounded && input.pressed('crouch')) this.rollBuffer = 0.35;
    else this.rollBuffer = Math.max(0, this.rollBuffer - dt);
    const w = this.touchWall();

    if (this.parkour === 'climb') {
      if (!w || this.stamina <= 0 || input.pressed('crouch') || (this.grounded && mv.y < -0.3)) {
        this.parkour = 'none';
        this.wallCool = 0.4;
        if (this.stamina <= 0) this.events.onMessage('Too tired to hold on');
        return;
      }
      this.wallN.set(w.nx, w.nz);
      if (input.pressed('jump')) return this.wallJump(0.4);
      const tx = -w.nz, tz = w.nx;
      // Ledge hang: near the top, shimmy sideways quickly and hold on cheaply.
      this.ledge = w.top - this.pos.y < 1.75 && w.top - this.pos.y > 0.9;
      const up = this.ledge ? Math.min(0, mv.y) * 2.6 : mv.y * 2.6, side = -mv.x * (this.ledge ? 3.2 : 2.0);
      if (this.ledge) this.pos.y = Math.max(this.pos.y, w.top - 1.6);
      this.vel.set(tx * side - w.nx * 0.6, up, tz * side - w.nz * 0.6);
      this.stamina = Math.max(0, this.stamina - (this.ledge ? 3 : Math.abs(mv.y) + Math.abs(mv.x) > 0.1 ? 13 : 6) * this.skills.climbCost * dt);
      this.climbPhase = (this.climbPhase + (Math.abs(up) + Math.abs(side)) * dt * 0.45) % 1;
      // Hug the face.
      this.pos.x = w.px + w.nx * 0.4;
      this.pos.z = w.pz + w.nz * 0.4;
      if (w.top - this.pos.y < 1.8 && mv.y > 0.2) this.tryMantle(w, true);
      return;
    }

    if (this.parkour === 'wallrun') {
      this.pkT += dt;
      if (!w || this.grounded || this.pkT > 1.1 || !input.isDown('sprint') || this.stamina <= 0) {
        this.parkour = 'none';
        this.wallCool = 0.35;
        return;
      }
      this.wallN.set(w.nx, w.nz);
      if (input.pressed('jump')) return this.wallJump(0.85);
      const sp = Math.max(9, hypot(this.vel.x, this.vel.z));
      this.vel.x = this.wallT.x * sp - w.nx * 0.8;
      this.vel.z = this.wallT.y * sp - w.nz * 0.8;
      this.stamina = Math.max(0, this.stamina - 10 * dt);
      if (Math.random() < dt * 14) this.ctx.effects.dust(new THREE.Vector3(w.px, this.pos.y + 0.4, w.pz), 1, 0.6);
      return;
    }

    if (!w) {
      this.wallPush = 0;
      return;
    }
    const into = -(wish.x * w.nx + wish.z * w.nz);
    const h = w.top - this.pos.y;
    // Mantle or vault onto/over anything up to head height.
    if (into > 0.55 && wishLen > 0.3 && h <= 2.4 && (this.grounded ? h > 0.55 : this.vel.y < 4)) {
      if (this.tryMantle(w, false)) return;
    }
    // Wall-run: sprinting jump along a tall wall.
    const hs = hypot(this.vel.x, this.vel.z);
    if (!this.grounded && this.wallCool <= 0 && input.isDown('sprint') && hs > 6 && h > 1.9 && this.stamina > 10) {
      const along = Math.abs((this.vel.x * w.nx + this.vel.z * w.nz) / hs);
      if (along < 0.5) {
        const tx = -w.nz, tz = w.nx;
        const sgn = Math.sign(this.vel.x * tx + this.vel.z * tz) || 1;
        this.wallT.set(tx * sgn, tz * sgn);
        this.wallN.set(w.nx, w.nz);
        this.parkour = 'wallrun';
        this.pkT = 0;
        this.vel.y = Math.max(this.vel.y, 3.4);
        this.moves.wallRuns++;
        this.ctx.audio.jump();
        return;
      }
    }
    // Climb stone: jump at a tall wall, or keep pushing into it.
    this.wallPush = into > 0.6 && mv.y > 0.3 ? this.wallPush + dt : 0;
    if (h > 2.4 && this.wallCool <= 0 && this.stamina > 12 && into > 0.6 && (this.wallPush > 0.35 || (!this.grounded && this.vel.y < 5))) {
      this.parkour = 'climb';
      this.wallN.set(w.nx, w.nz);
      this.moves.climbs++;
      if (!this.hinted) {
        this.hinted = true;
        this.events.onMessage('Climbing drains stamina — Space to leap off, crouch to let go. Dream vines climb for free.');
      }
    }
  }

  /** Start a mantle (onto the top) or a vault (over a thin wall). */
  private tryMantle(w: { nx: number; nz: number; px: number; pz: number; top: number }, fromClimb: boolean): boolean {
    const cols = this.ctx.world.colliders;
    const probe = new THREE.Vector3();
    const h = w.top - this.pos.y;
    // How thick is the obstacle at its top?
    let k = 0.25;
    while (k < 1.8 && cols.pointInside(probe.set(w.px - w.nx * k, w.top - 0.1, w.pz - w.nz * k))) k += 0.15;
    const thin = k < 1.8;
    const vault = !fromClimb && this.sprinting && h <= 1.45 && thin;
    let tx: number, tz: number, ty: number;
    if (vault) {
      tx = w.px - w.nx * (k + 0.7);
      tz = w.pz - w.nz * (k + 0.7);
      ty = this.ctx.world.groundAt(tx, tz, this.pos.y + 0.6);
      if (ty > w.top - 0.3 || cols.pointInside(probe.set(tx, ty + 1, tz))) return false;
    } else {
      const d = Math.min(0.6, Math.max(0.3, k * 0.5));
      tx = w.px - w.nx * d;
      tz = w.pz - w.nz * d;
      ty = this.ctx.world.groundAt(tx, tz, w.top + 0.1);
      if (Math.abs(ty - w.top) > 0.35 || cols.pointInside(probe.set(tx, ty + 1.2, tz))) return false;
    }
    this.parkour = 'mantle';
    this.pkVault = vault;
    this.pkT = 0;
    this.pkDur = vault ? 0.42 : h < 1.2 ? 0.3 : 0.5;
    this.pkTop = w.top;
    this.pkFrom.copy(this.pos);
    this.pkTo.set(tx, ty, tz);
    const f = new THREE.Vector3(-w.nx, 0, -w.nz);
    this.pkExit.copy(f).multiplyScalar(vault ? Math.max(6, hypot(this.vel.x, this.vel.z)) : 1.5);
    this.yaw = Math.atan2(f.x, f.z);
    this.vel.set(0, 0, 0);
    this.gliding = false;
    this.climbing = false;
    if (vault) this.moves.vaults++;
    else this.moves.mantles++;
    this.ctx.audio.jump();
    return true;
  }

  private updateMantle(dt: number): void {
    this.pkT = Math.min(1, this.pkT + dt / this.pkDur);
    const t = this.pkT;
    const ss = (a: number, b: number, x: number): number => {
      const u = clamp((x - a) / (b - a), 0, 1);
      return u * u * (3 - 2 * u);
    };
    if (this.pkVault) {
      const peak = this.pkTop + 0.35 - Math.max(this.pkFrom.y, this.pkTo.y);
      this.pos.lerpVectors(this.pkFrom, this.pkTo, t);
      this.pos.y += Math.sin(Math.PI * t) * Math.max(0.3, peak);
    } else {
      // Pull up first, then step forward onto the top.
      this.pos.y = this.pkFrom.y + (this.pkTo.y + 0.08 - this.pkFrom.y) * ss(0, 0.55, t);
      const k = ss(0.45, 1, t);
      this.pos.x = this.pkFrom.x + (this.pkTo.x - this.pkFrom.x) * k;
      this.pos.z = this.pkFrom.z + (this.pkTo.z - this.pkFrom.z) * k;
    }
    this.grounded = false;
    if (t >= 1) {
      this.pos.copy(this.pkTo);
      this.vel.set(this.pkExit.x, 0, this.pkExit.z);
      this.grounded = true;
      this.parkour = 'none';
      if (this.pkVault) this.ctx.effects.dust(this.pos.clone(), 4, 1.2);
    }
  }

  /** Kick off the wall: away, up and (from a wall-run) onward. */
  private wallJump(keep: number): void {
    const n = this.wallN;
    const hs = hypot(this.vel.x, this.vel.z);
    this.vel.set(n.x * 6.5 + this.wallT.x * hs * keep * (this.parkour === 'wallrun' ? 1 : 0), 8.2, n.y * 6.5 + this.wallT.y * hs * keep * (this.parkour === 'wallrun' ? 1 : 0));
    this.parkour = 'none';
    this.wallCool = 0.3;
    this.stamina = Math.max(0, this.stamina - 12);
    this.moves.wallJumps++;
    this.ctx.audio.jump();
    this.ctx.effects.dust(new THREE.Vector3(this.pos.x - n.x * 0.4, this.pos.y + 0.6, this.pos.z - n.y * 0.4), 5, 1.5);
  }

  /** Landing: a timed crouch rolls out of big drops; without it, a hard fall hurts. */
  private land(impact: number): void {
    this.parkour = this.parkour === 'climb' ? 'none' : this.parkour;
    if (impact < 17 || this.isCrow) return;
    if (this.events.onLanding?.(impact, this.pos)) return;
    if (this.rollBuffer > 0) {
      this.rollBuffer = 0;
      this.dodgeT = 0;
      this.iFrames = Math.max(this.iFrames, 0.3);
      this.dodgeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.moves.rolls++;
      return;
    }
    if (impact > 24 && !this.skills.featherfall) this.takeDamage(Math.min(40 * this.fallScale, Math.round((impact - 24) * 4 * this.fallScale)), this.pos.clone().setY(this.pos.y - 1), this.yaw);
  }

  /** Melee combos, heavy charges and throws for the non-bow weapons. */
  private updateWeapon(dt: number, input: InputLike, cam: CameraRig, on: boolean): void {
    const def = this.weaponDef;
    this.sinceSwing += dt;
    const free = this.dodgeT < 0 && this.bashT < 0 && !this.vehicle && this.parkour === 'none' && !this.climbing;
    if (on && free && input.pressed('draw') && this.swingT < 0 && this.chargeT < 0) {
      if (this.thrownOut) this.events.onMessage(`${def.name} is still in flight`);
      else this.chargeT = 0;
    }
    if (this.chargeT >= 0) {
      this.chargeT += dt;
      if (!on || !free) this.chargeT = -1;
      else if (!input.isDown('draw')) {
        const heavy = !!def.heavy && this.chargeT >= def.chargeTime;
        this.chargeT = -1;
        this.startSwing(def, heavy, cam);
      }
    }
    if (this.swingT < 0 || !this.swing) return;
    const s = this.swing;
    const prev = this.swingT;
    this.swingT += dt;
    const hitT = s.hitAt * s.dur;
    // Lunge forward through the windup.
    if (s.lunge > 0 && this.swingT < hitT && this.grounded) {
      const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.vel.x = f.x * s.lunge;
      this.vel.z = f.z * s.lunge;
    }
    if (!this.swingHit && prev < hitT && this.swingT >= hitT) {
      this.swingHit = true;
      const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (s.style === 'throw') {
        const origin = this.pos.clone().setY(this.pos.y + 1.45).addScaledVector(f, 0.4);
        this.events.onThrow(def, s, this.swingHeavy, origin, this.aimPoint(cam));
        cam.kick(0.02, 3);
      } else {
        this.events.onSwing(def, s, this.swingHeavy, this.pos.clone(), f);
        const sk = swingKick(s.style, this.swingHeavy);
        cam.kick(sk.pitch, 0, sk.yaw);
        if (this.swingHeavy) this.ctx.shake(s.style === 'slam' ? 0.35 : 0.15);
      }
    }
    if (this.swingT >= s.dur) {
      this.swingT = -1;
      this.swing = null;
      this.sinceSwing = 0;
      if (this.swingHeavy) this.comboIdx = -1;
    }
  }

  private startSwing(def: WeaponDef, heavy: boolean, cam: CameraRig): void {
    const idx = heavy ? -1 : nextCombo(def, this.comboIdx, this.sinceSwing);
    const s = heavy ? def.heavy! : def.combo[idx];
    if (!s) return;
    if (this.stamina < s.stamina * 0.5) {
      this.events.onMessage('Too tired to swing — catch your breath');
      return;
    }
    this.stamina = Math.max(0, this.stamina - s.stamina);
    if (!heavy) this.comboIdx = idx;
    this.swing = s;
    this.swingHeavy = heavy;
    this.swingT = 0;
    this.swingHit = false;
    this.yaw = cam.yaw;
    this.emote = -1;
    this.ctx.audio.swing();
  }

  private release(cam: CameraRig): void {
    if (this.ranged !== 'bow') {
      this.fireGun(cam, GUNS[this.ranged]);
      return;
    }
    const draw = this.drawAmount;
    const perfect = this.inPerfectWindow;
    this.drawing = false;
    this.ctx.audio.drawStop();
    if (draw < MIN_DRAW_TO_FIRE) return;
    let ink = this.inkId;
    const cost = Math.round(inkById(ink).cost * (this.inkCostMul[ink] ?? 1));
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

  /** Fire the gun (W3): only once it is at the shoulder; one round gone, a hard kick, and smoke (the game adds it). */
  private fireGun(cam: CameraRig, gun: GunDef): void {
    const ready = this.drawT >= gun.ready;
    this.drawing = false;
    if (!ready) return;
    let ink = this.inkId;
    const cost = Math.round(inkById(ink).cost * (this.inkCostMul[ink] ?? 1));
    if (this.ink < cost) {
      this.events.onMessage(`Not enough ink for ${inkById(ink).name} — firing a plain ball`);
      ink = 0;
    } else {
      this.ink -= cost;
    }
    this.gunRounds--;
    const origin = this.model.arrowOrigin(new THREE.Vector3());
    origin.addScaledVector(cam.forward(new THREE.Vector3()), 0.25 + 0.9 * gun.length);
    this.events.onFire({ origin, aimPoint: this.aimPoint(cam), draw: 1, perfect: false, ink, gun: gun.id });
    cam.kick(gun.kick, 9);
    this.ctx.shake(gun.shake);
  }

  /** World point under the crosshair (terrain, props), up to 300 m. */
  aimPoint(cam: CameraRig): THREE.Vector3 {
    const origin = cam.camera.position.clone();
    const dir = cam.camera.getWorldDirection(new THREE.Vector3());
    // Tremor sway after holding too long.
    if (this.drawing && this.ranged === 'bow' && this.drawT > this.drawTime + TREMOR_AFTER) {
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
    // Yakshas under the crosshair stop the ray too, so arrows converge on them rather than the ground
    // behind (this matters most from the saddle, where the camera sits far back).
    const hit = this.aimHit?.(origin, origin.clone().addScaledVector(dir, dist));
    if (hit !== null && hit !== undefined && hit * dist > 2) dist *= hit;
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
    const r = hypot(this.pos.x, this.pos.z);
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
    if (canFightFrom(v.spec.kind)) this.updateMounted(dt, input, cam, on);
  }

  /** Mounted combat (F27): loose arrows or strike from the saddle toward the camera. */
  private mountCool = 0;
  private updateMounted(dt: number, input: InputLike, cam: CameraRig, on: boolean): void {
    this.mountCool = Math.max(0, this.mountCool - dt);
    this.aimHeld = on && input.isDown('aim');
    cam.zoom = damp(cam.zoom, this.aimHeld || this.drawing ? 0.6 : 0, 8, dt);
    if (on && input.pressed('weaponNext') && !this.drawing) this.cycleWeapon(1);
    const def = this.weaponDef;
    if (def.kind === 'bow') {
      if (on && input.pressed('draw') && !this.drawing) {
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
        if (!on || !input.isDown('draw')) this.release(cam);
      }
      return;
    }
    if (!on || !input.pressed('draw') || this.mountCool > 0) return;
    if (def.kind === 'thrown') {
      if (this.thrownOut) return this.events.onMessage(`${def.name} is still in flight`);
      const f = cam.flatForward(new THREE.Vector3());
      this.events.onThrow(def, def.combo[0], false, this.pos.clone().setY(this.pos.y + 0.6).addScaledVector(f, 0.6), this.aimPoint(cam));
    } else {
      if (this.stamina < MOUNTED_SWING.stamina * 0.5) return this.events.onMessage('Too tired to swing — catch your breath');
      this.stamina = Math.max(0, this.stamina - MOUNTED_SWING.stamina);
      // Strike toward the camera: the rider leans out on that side of the mount.
      this.events.onSwing(def, MOUNTED_SWING, false, this.pos.clone(), cam.flatForward(new THREE.Vector3()));
    }
    this.mountCool = MOUNTED.cooldown;
    this.ctx.audio.swing();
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

  /** Snapshot of the visible pose (kill-cam recording). */
  pose(): { anim: AnimInput; aim: [number, number, number]; drawing: boolean } {
    return { anim: { ...this.anim, seated: null }, aim: [this.aimDir.x, this.aimDir.y, this.aimDir.z], drawing: this.drawing };
  }

  /** Put a recorded pose back on the model (kill-cam playback); the simulation is untouched. */
  applyPose(x: number, y: number, z: number, yaw: number, anim: AnimInput, aim: [number, number, number], drawing: boolean, dt: number): void {
    this.model.root.position.set(x, y, z);
    this.model.root.rotation.set(0, yaw, 0, 'YXZ');
    this.model.update({ ...anim, dt }, new THREE.Vector3(...aim), drawing);
  }

  /** Where the last hit came from (kill-cam: who banished you). */
  readonly lastHitFrom = new THREE.Vector3();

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
    a.dive = this.dive;
    a.sprint = this.sprinting;
    const scaling = this.climbing || this.parkour === 'mantle' || this.hanging;
    a.wall = (this.parkour === 'climb' || this.climbing) && !this.hanging && !this.ledge;
    a.upper = this.aiming ? 'bow' : scaling ? 'climb' : this.gliding || this.swimming || this.parkour === 'wallrun' ? 'glide' : this.bashT >= 0 ? 'bash' : this.attacking ? 'melee' : 'relaxed';
    a.action = this.aiming ? this.drawAmount : this.bashT >= 0 ? this.bashT : scaling ? (this.parkour === 'mantle' || this.hanging || (this.ledge && this.climbing) ? 0.25 : this.climbPhase) : 0;
    a.melee = null;
    if (a.upper === 'melee') {
      const def = this.weaponDef;
      if (this.swingT >= 0 && this.swing) {
        a.melee = this.swing.style;
        a.action = clamp(this.swingT / this.swing.dur, 0, 1);
        a.hitAt = this.swing.hitAt;
      } else {
        // Charging: hold the windup of the move about to come.
        const next = this.charge >= 1 && def.heavy ? def.heavy : def.combo[nextCombo(def, this.comboIdx, this.sinceSwing)] ?? def.combo[0];
        a.melee = next?.style ?? 'slash';
        a.hitAt = next?.hitAt ?? 0.4;
        a.action = a.hitAt * (0.4 + 0.5 * this.charge);
      }
      a.twoHanded = this.weapon === 'gada' || this.weapon === 'vel' || !!this.weaponDef.twoHanded;
    }
    if (this.hurtKickP || this.hurtKickY) {
      cam.kick(this.hurtKickP, 0, this.hurtKickY);
      this.hurtKickP = this.hurtKickY = 0;
    }
    a.aimPitch = cam.pitch;
    a.lookYaw = this.aiming ? 0 : clamp(wrapAngle(cam.yaw - this.yaw), -1, 1) * 0.6;
    // The head turns toward a nearby threat instead of following the camera (not in first person: you are the head).
    a.lookAt = this.aiming || this.model.isFirstPerson ? null : this.lookTarget;
    a.firstPerson = this.model.isFirstPerson;
    if (a.lookAt) a.lookYaw = 0;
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
      // Mounted archery (F27): the rider lets go of the reins to draw.
      a.upper = this.aiming ? 'bow' : 'relaxed';
      a.action = this.aiming ? this.drawAmount : 0;
      a.roll = -1;
      a.crouch = 0;
      a.lookYaw = this.aiming ? 0 : clamp(-v.steer * 0.4, -0.5, 0.5);
      a.seated = { handL: v.chassisToWorld(v.spec.handL, this.seatL), handR: v.chassisToWorld(v.spec.handR, this.seatR) };
    } else {
      a.seated = null;
    }
    this.model.root.position.copy(this.pos);
    this.spinYaw = this.swingT >= 0 && this.swing?.style === 'spin' ? clamp(this.swingT / this.swing.dur, 0, 1) * Math.PI * 2 : 0;
    this.model.root.rotation.set(this.vehicle ? -this.vehicle.pitch : 0, this.yaw + this.spinYaw, this.vehicle ? this.vehicle.roll : 0, 'YXZ');
    cam.forward(this.aimDir);
    this.model.weaponShown = !this.thrownOut;
    // Reloading a gun (W3): it stands upright in front of you while the ramrod goes down the barrel.
    const reloading = this.weapon === 'bow' ? this.gunReload : null;
    this.model.setReload(reloading);
    if (reloading !== null && (a.upper === 'bow' || a.upper === 'relaxed')) a.upper = 'relaxed';
    this.model.update(a, this.aimDir, this.drawing);
    this.updateEye(dt);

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
        sprint: this.sprinting, dead: this.downed, glide: this.gliding || this.climbing || this.parkour !== 'none', dodge: this.dodgeT >= 0,
      }),
      d: q(this.drawAmount),
      i: this.inkId,
      h: Math.round((this.health / this.maxHealth) * 100),
      w: Math.max(0, WEAPON_ORDER.indexOf(this.weapon)),
      // The gun in the bow's place, and how far through a reload (so partners see it, W3).
      ...(this.ranged !== 'bow' ? { g: RANGED.indexOf(this.ranged) } : {}),
      ...(this.gunReload !== null ? { rl: q(this.gunReload) } : {}),
    };
  }

  dispose(): void {
    this.model.removeFrom(this.ctx.scene);
    this.ctx.scene.remove(this.crow.root);
  }
}
