import { RANGED, type RangedWeapon } from '../../shared/firearms';
import * as THREE from 'three';
import type { PetId, PetOutfit } from '../../shared/pets';
import { HeroModel } from '../characters/HeroModel';
import { CrowModel } from '../characters/CrowModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight } from '../../shared/terrain';
import { inkById } from '../../shared/inks';
import type { AvatarState, PlayerLook } from '../../shared/protocol';
import type { Vehicle } from '../vehicles/Vehicle';
import { dampAngle, wrapAngle, clamp } from '../core/math';
import { EMOTES } from '../../shared/emotes';
import { WEAPON_ORDER, type Swing } from '../../shared/weapons';
import { t } from '../i18n';

interface Sample {
  t: number;
  s: AvatarState;
}

/**
 * Another player's avatar. Rendered ~100 ms in the past and interpolated
 * between buffered snapshots (README §14.4) so motion stays smooth at 20 Hz.
 */
export class RemotePlayer {
  /** Melee move being replayed from a 'swing' event. */
  private swing: Swing | null = null;
  private swingT = 0;
  private swingTwoHanded = false;

  playSwing(sw: Swing, twoHanded: boolean): void {
    this.swing = sw;
    this.swingT = 0;
    this.swingTwoHanded = twoHanded;
  }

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
  /** The weapon in their bow hand: the bow, or a gun (W3). */
  ranged: RangedWeapon = 'bow';
  private emote = -1;
  private emoteT = 0;
  private readonly bubble: HTMLDivElement;
  private bubbleT = 0;

  constructor(
    readonly id: string, public name: string, look: PlayerLook, private readonly scene: THREE.Scene, labelLayer: HTMLElement,
    private readonly vehicleOf: (driver: string) => Vehicle | null = () => null,
  ) {
    this.model = new HeroModel(look);
    this.ownLook = look;
    this.pet = look.pet ?? 'none';
    this.petOutfit = look.petOutfit ?? 'none';
    this.model.addTo(scene);
    scene.add(this.crow.root);
    this.crow.root.visible = false;
    this.anim = defaultAnimInput(terrainHeight);
    this.label = document.createElement('div');
    this.label.className = 'nameplate';
    this.label.textContent = name;
    labelLayer.appendChild(this.label);
    this.bubble = document.createElement('div');
    this.bubble.className = 'chat-bubble';
    labelLayer.appendChild(this.bubble);
  }

  playEmote(id: number): void {
    if (!EMOTES[id]) return;
    this.emote = id;
    this.emoteT = 0;
  }

  /** Speech bubble above the head for a chat line. */
  say(text: string): void {
    this.bubble.textContent = text;
    this.bubbleT = 5;
  }

  /** Spectators send flag 256 and stay invisible. */
  spectator = false;
  /** Companion pet (README §15.4), from the player's look. */
  pet: PetId;
  petOutfit: PetOutfit;
  private wasSpectator = false;

  push(s: AvatarState): void {
    this.spectator = (s.f & 256) !== 0;
    this.buffer.push({ t: performance.now(), s });
    if (this.buffer.length > 30) this.buffer.shift();
    if (!this.lastState) {
      this.pos.set(...s.p);
      this.yaw = s.y;
    }
    this.lastState = s;
  }

  /**
   * Wanted: dress as a townsperson (null restores the player's own look).
   * The nameplate is then hidden, or shown as a target mark.
   */
  plate: 'name' | 'hidden' | 'target' = 'name';
  private ownLook: PlayerLook;
  disguise(look: PlayerLook | null): void {
    this.model.applyLook(look ?? this.ownLook);
    this.model.rig.socketL.visible = !look;
    this.plate = look ? 'hidden' : 'name';
  }

  /** Banner War team colour on the nameplate (-1 none). */
  setTeam(team: number): void {
    this.label.classList.toggle('team-blue', team === 0);
    this.label.classList.toggle('team-crimson', team === 1);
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
    if (crow !== this.isCrow || this.spectator !== this.wasSpectator) {
      this.isCrow = crow;
      this.wasSpectator = this.spectator;
      this.model.setVisible(!crow && !this.spectator);
      this.crow.root.visible = crow && !this.spectator;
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
      const weapon = WEAPON_ORDER[s.w ?? 0] ?? 'bow';
      if (weapon !== this.model.weapon) this.model.setWeapon(weapon);
      // Their gun in the bow's place (W3), and the ramrod when they reload it: from their latest state, not the
      // one being played back a moment behind (what they hold should change the moment they change it).
      const live = this.lastState ?? s;
      const ranged = RANGED[live.g ?? 0] ?? 'bow';
      if (ranged !== this.ranged) {
        this.ranged = ranged;
        this.model.setGun(ranged === 'bow' ? null : ranged);
      }
      this.model.setReload(ranged !== 'bow' && live.rl !== undefined ? live.rl : null);
      an.upper = aiming ? 'bow' : (f & 64) !== 0 ? 'glide' : 'relaxed';
      an.action = s.d;
      an.melee = null;
      if (this.swing && !aiming) {
        this.swingT += dt;
        if (this.swingT >= this.swing.dur) this.swing = null;
        else {
          an.upper = 'melee';
          an.melee = this.swing.style;
          an.action = this.swingT / this.swing.dur;
          an.hitAt = this.swing.hitAt;
          an.twoHanded = this.swingTwoHanded;
        }
      }

      an.aimPitch = Math.asin(clamp(s.ap, -1, 1));
      an.roll = (f & 128) !== 0 ? ((performance.now() / 480) % 1) : -1;
      this.downedT = this.downed ? this.downedT + dt : 0;
      an.fall = this.downed ? Math.min(1, this.downedT * 2.2) : 0;
      if (this.emote >= 0) {
        this.emoteT += dt;
        const def = EMOTES[this.emote];
        if ((an.speed > 1.5 && this.emoteT > 0.3) || aiming || this.downed || (!def.loop && this.emoteT > def.dur)) this.emote = -1;
      }
      an.emote = this.emote;
      an.emoteT = this.emoteT;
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
      this.model.root.rotation.y = this.yaw + (this.swing?.style === 'spin' ? (this.swingT / this.swing.dur) * Math.PI * 2 : 0);
      const cp = Math.cos(an.aimPitch);
      this.aimDir.set(Math.sin(this.yaw) * cp, s.ap, Math.cos(this.yaw) * cp);
      this.model.update(an, this.aimDir, aiming && s.d > 0);
      const accent = new THREE.Color(s.i === 0 ? this.model.baseCapeColor : inkById(s.i).palette.accent);
      this.model.setCapeColor(accent, dt);
    }
    // Nameplate.
    const p = this.pos.clone().setY(this.pos.y + (crow ? 1.2 : 2.1)).project(camera);
    const visible = p.z < 1 && p.z > -1 && !this.spectator && this.plate !== 'hidden';
    this.label.style.display = visible ? 'block' : 'none';
    if (visible) {
      this.label.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height}px)`;
      this.label.classList.toggle('downed', this.downed);
      this.label.classList.toggle('target-mark', this.plate === 'target');
      this.label.textContent = this.plate === 'target' ? `◎ ${t('Target')}` : this.downed ? `${this.name} — DOWN (hold E)` : this.name;
    }
    this.bubbleT = Math.max(0, this.bubbleT - dt);
    const showBubble = visible && this.bubbleT > 0;
    this.bubble.style.display = showBubble ? 'block' : 'none';
    if (showBubble) {
      this.bubble.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height - 22}px)`;
      this.bubble.style.opacity = String(Math.min(1, this.bubbleT * 2));
    }
  }

  dispose(): void {
    this.model.removeFrom(this.scene);
    this.model.dispose();
    this.scene.remove(this.crow.root);
    this.label.remove();
    this.bubble.remove();
  }
}
