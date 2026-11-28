import * as THREE from 'three';
import { HeroModel, styleScale, type FaceMood } from '../characters/HeroModel';
import { YakshaModel } from '../characters/YakshaModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { YAKSHA_LOOKS } from '../ai/Yaksha';
import { ENEMIES, EnemyKind } from '../../shared/rules';
import { POSE } from '../../shared/emotes';
import { dampAngle } from '../core/math';
import type { CutAct, CutActor, Pose, Spot, Stance } from '../../shared/cinema';
import type { PlayerLook } from '../../shared/protocol';
import type { WeaponId } from '../../shared/weapons';

/** What the stage needs from the game to cast and place actors. */
export interface CastHost {
  scene: THREE.Object3D;
  /** Walkable height at a spot (terrain, bridges, floors). */
  ground(x: number, z: number): number;
  hero(): { look: PlayerLook; weapon: WeaponId; name: string; pos: THREE.Vector3; yaw: number };
  /** A mission NPC by id or name, if this land has one. */
  npc(who: string): { id: string; name: string; look: PlayerLook; pos: [number, number]; yaw: number } | null;
  /** Hide (or show again) the live hero and live NPCs while their stand-ins act. */
  hideHero(on: boolean): void;
  hideNpc(id: string, on: boolean): void;
  /** Hide (or show again) a live enemy a stand-in is playing. */
  hideEnemy?(id: number, on: boolean): void;
}

interface Actor {
  id: string;
  name: string;
  hero: HeroModel | null;
  yaksha: YakshaModel | null;
  anim: AnimInput;
  pos: THREE.Vector3;
  yaw: number;
  face: string | Spot | null;
  walkTo: THREE.Vector3 | null;
  run: boolean;
  pose: Pose;
  poseT: number;
  visible: boolean;
  /** Eye height (scales with the body). */
  eye: number;
  npcId: string | null;
  /** Spots for this actor are world coordinates. */
  abs: boolean;
}

const EMOTE_OF: Partial<Record<Pose, number>> = {
  talk: POSE.talk, point: POSE.point, ayubowan: POSE.ayubowan, cheer: POSE.cheer, wave: POSE.wave, lookout: POSE.lookout,
  lean: POSE.lean, cower: POSE.cower, rest: 5, sit: POSE.sit, dance: 3,
};
const KIND: Record<string, EnemyKind> = { yaksha: EnemyKind.Grunt, brute: EnemyKind.Brute, thrower: EnemyKind.Thrower, warden: EnemyKind.Warden };
const FWD = new THREE.Vector3(0, 0, 1);

/**
 * The cast of a cutscene (J1): stand-ins for the hero (in the player's own
 * outfit and weapon), quest-givers and Yakshas, who walk, turn to face each
 * other, hold poses, aim, roar and move their mouths while they speak. The
 * real hero and NPCs are hidden while their stand-ins act, so nothing in
 * the game moves.
 */
export class CutsceneCast {
  private actors = new Map<string, Actor>();
  private anchor = new THREE.Vector3();
  private anchored = false;
  private hidHero = false;
  private readonly hidNpcs = new Set<string>();
  private readonly hidEnemies = new Set<number>();

  constructor(private readonly host: CastHost) {}

  get size(): number {
    return this.actors.size;
  }

  /** Stage a scene's cast. `anchored`: spots are offsets from where the hero stands. */
  stage(cast: CutActor[], anchored: boolean): void {
    this.clear();
    const h = this.host.hero();
    this.anchor.copy(h.pos);
    this.anchored = anchored;
    for (const def of cast) this.add(def);
    // Facing is resolved once everyone is on stage.
    for (const def of cast) {
      const a = this.actors.get(def.id);
      if (!a) continue;
      if (def.face !== undefined) {
        a.face = def.face;
        a.yaw = this.faceYaw(a) ?? a.yaw;
      }
    }
  }

  private add(def: CutActor): void {
    const h = this.host.hero();
    let name = def.name ?? '';
    let at: [number, number] | null = def.at ? this.spot(def.at, def.abs) : null;
    let yaw = 0;
    let hero: HeroModel | null = null;
    let yaksha: YakshaModel | null = null;
    let npcId: string | null = null;
    let scale = def.scale ?? 1;
    if (def.kind === 'hero') {
      hero = new HeroModel(h.look);
      hero.setWeapon(h.weapon);
      name ||= h.name;
      at ??= [h.pos.x, h.pos.z];
      yaw = h.yaw;
      if (!this.hidHero) {
        this.host.hideHero(true);
        this.hidHero = true;
      }
    } else if (def.kind === 'npc') {
      const n = def.npc ? this.host.npc(def.npc) : null;
      if (n) {
        hero = new HeroModel(n.look);
        name ||= n.name;
        at ??= n.pos;
        yaw = n.yaw;
        npcId = n.id;
        this.host.hideNpc(n.id, true);
        this.hidNpcs.add(n.id);
      } else if (def.look) {
        // A villain or a companion who is not a quest-giver in this land.
        hero = new HeroModel(def.look);
      } else return;
    } else {
      const kind = KIND[def.kind] ?? EnemyKind.Grunt;
      const look = YAKSHA_LOOKS[kind];
      scale *= ENEMIES[kind].scale;
      yaksha = new YakshaModel({ scale, body: look.body, armor: look.armor, weapon: kind === EnemyKind.Thrower ? 'rock' : 'club', crownSpikes: look.crown, ...(kind !== EnemyKind.Warden ? { model: 'goblin' as const } : {}) });
      name ||= def.id;
    }
    at ??= [h.pos.x + 2, h.pos.z + 2];
    if (hero) {
      hero.addTo(this.host.scene);
      if (scale !== 1) hero.root.scale.setScalar(styleScale(scale));
      if (def.mood) hero.mood = def.mood as FaceMood;
    }
    if (yaksha) this.host.scene.add(yaksha.root);
    if (def.replaces !== undefined && this.host.hideEnemy) {
      this.host.hideEnemy(def.replaces, true);
      this.hidEnemies.add(def.replaces);
    }
    const pos = new THREE.Vector3(at[0], this.host.ground(at[0], at[1]), at[1]);
    const actor: Actor = {
      id: def.id, name, hero, yaksha, anim: defaultAnimInput((x, z) => this.host.ground(x, z)), pos, yaw, face: null, walkTo: null, run: false,
      pose: def.pose ?? 'idle', poseT: 0, visible: true, eye: (yaksha ? 1.75 : 1.55) * scale, npcId, abs: !!def.abs,
    };
    this.actors.set(def.id, actor);
    this.place(actor);
  }

  /** A spot as world [x, z] (offset from the hero for anchored scenes). */
  spot(s: Spot, abs = false): [number, number] {
    const x = s[0], z = s.length === 3 ? s[2] : s[1];
    return this.anchored && !abs ? [this.anchor.x + x, this.anchor.z + z] : [x, z];
  }

  /** Directions at the start of a shot. */
  direct(acts: CutAct[]): void {
    for (const act of acts) {
      const a = this.actors.get(act.id);
      if (!a) continue;
      if (act.hide) a.visible = false;
      if (act.show) a.visible = true;
      if (act.face !== undefined) a.face = act.face;
      if (act.pose) this.setPose(a, act.pose);
      if (act.mood && a.hero) a.hero.mood = act.mood as FaceMood;
      if (act.walkTo) {
        const [x, z] = this.spot(act.walkTo, a.abs);
        a.walkTo = new THREE.Vector3(x, 0, z);
        a.run = !!act.run;
      }
    }
  }

  private setPose(a: Actor, pose: Pose): void {
    if (a.pose === pose) return;
    a.pose = pose;
    a.poseT = 0;
  }

  /** Where an actor stands this frame, for the camera. */
  stance(id: string): Stance | null {
    const a = this.actors.get(id);
    return a ? { x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw, h: a.eye } : null;
  }

  /** The actor speaking a line (by name or id), if they are in the cast. */
  speakerId(speaker: string): string | null {
    const s = speaker.toLowerCase();
    for (const a of this.actors.values()) if (a.name.toLowerCase() === s || a.id.toLowerCase() === s) return a.id;
    // First names ("Kumari" for "Kumari the Tracker").
    const first = s.split(' ')[0];
    for (const a of this.actors.values()) if (a.name.toLowerCase().split(' ')[0] === first && first.length > 3) return a.id;
    return null;
  }

  /** Someone other than `id` to listen (the hero first). */
  listenerFor(id: string | null): string | null {
    if (id !== 'hero' && this.actors.has('hero')) return 'hero';
    for (const a of this.actors.keys()) if (a !== id) return a;
    return null;
  }

  /** Move the speaker's mouth for a line; returns false when they are not on stage. */
  talk(speaker: string, seconds: number): boolean {
    const id = this.speakerId(speaker);
    const a = id ? this.actors.get(id) : null;
    if (!a) return false;
    a.hero?.talk(seconds);
    a.yaksha?.talk(seconds);
    // Whoever is not posing turns to the speaker.
    for (const o of this.actors.values()) if (o !== a && o.face === null && !o.walkTo) o.face = a.id;
    if (a.pose === 'idle') {
      a.pose = 'talk';
      a.poseT = 0;
    }
    return true;
  }

  private faceYaw(a: Actor): number | null {
    const f = a.face;
    if (f === null) return null;
    let tx: number, tz: number;
    if (typeof f === 'string') {
      const o = this.actors.get(f);
      if (!o || o === a) return null;
      tx = o.pos.x;
      tz = o.pos.z;
    } else [tx, tz] = this.spot(f, a.abs);
    if (Math.hypot(tx - a.pos.x, tz - a.pos.z) < 0.05) return null;
    return Math.atan2(tx - a.pos.x, tz - a.pos.z);
  }

  update(dt: number): void {
    for (const a of this.actors.values()) {
      const an = a.anim;
      an.dt = dt;
      a.poseT += dt;
      let speed = 0;
      if (a.walkTo) {
        const dx = a.walkTo.x - a.pos.x, dz = a.walkTo.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.15) a.walkTo = null;
        else {
          speed = Math.min(a.run ? 4.6 : 1.5, d * 3);
          const step = Math.min(d, speed * dt);
          a.pos.x += (dx / d) * step;
          a.pos.z += (dz / d) * step;
          a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt);
        }
      }
      if (!a.walkTo) {
        const want = this.faceYaw(a);
        if (want !== null) a.yaw = dampAngle(a.yaw, want, 5, dt);
      }
      a.pos.y = this.host.ground(a.pos.x, a.pos.z);
      an.speed = speed;
      an.moveX = 0;
      an.moveZ = speed > 0 ? 1 : 0;
      an.sprint = a.run && speed > 3;
      an.grounded = true;
      // Pose → animation input.
      an.emote = speed > 0 ? -1 : EMOTE_OF[a.pose] ?? -1;
      an.emoteT = a.poseT;
      an.crouch = a.pose === 'kneel' && speed === 0 ? 1 : 0;
      an.upper = 'relaxed';
      an.action = 0;
      an.actionStage = 0;
      if (a.pose === 'draw' || a.pose === 'aim') {
        an.upper = 'bow';
        an.action = a.pose === 'aim' ? 1 : Math.min(1, a.poseT / 1.2);
      } else if (a.pose === 'roar' && a.yaksha) {
        an.upper = 'club';
        an.actionStage = 1;
        an.action = Math.min(1, a.poseT / 0.8);
      } else if (a.yaksha && a.pose !== 'idle') an.upper = 'club';
      this.place(a);
      const show = a.visible;
      if (a.hero) {
        a.hero.root.visible = show;
        a.hero.cape.mesh.visible = show;
        if (show) a.hero.update(an, FWD, a.pose === 'draw' || a.pose === 'aim');
      }
      if (a.yaksha) {
        a.yaksha.root.visible = show;
        if (show) a.yaksha.update(an, false);
      }
    }
  }

  private place(a: Actor): void {
    const root = a.hero?.root ?? a.yaksha?.root;
    if (!root) return;
    root.position.copy(a.pos);
    root.rotation.y = a.yaw;
  }

  /** Take everyone off stage and give the hero and NPCs back. */
  clear(): void {
    for (const a of this.actors.values()) {
      if (a.hero) {
        a.hero.removeFrom(this.host.scene);
        a.hero.dispose();
      }
      if (a.yaksha) {
        this.host.scene.remove(a.yaksha.root);
        a.yaksha.dispose();
      }
    }
    this.actors.clear();
    if (this.hidHero) this.host.hideHero(false);
    this.hidHero = false;
    for (const id of this.hidNpcs) this.host.hideNpc(id, false);
    this.hidNpcs.clear();
    for (const id of this.hidEnemies) this.host.hideEnemy?.(id, false);
    this.hidEnemies.clear();
  }
}
