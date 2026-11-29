import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { civilianLook, rng } from '../../shared/civilians';
import { villageLook } from './VillageLife';
import { elderModel } from '../../shared/dress';
import { POSE } from '../../shared/emotes';
import type { CityStyle } from '../../shared/terrain';
import type { BarkKey, VoiceKind } from '../../shared/barks';
import type { VillageInfo } from '../world/Village';
import { dampAngle } from '../core/math';
import { STROLL, activityAt, type Activity } from '../../shared/routines';

export interface VillagerHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  bark(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority?: number, cooldown?: number): void;
  /** Are Yakshas within `r` of a point (villagers cower)? */
  threatNear(pos: THREE.Vector3, r: number): boolean;
  /** Day phase 0..1 (0 noon, 0.5 midnight), or null without the day cycle (F39). */
  dayPhase(): number | null;
}

interface Villager {
  model: HeroModel;
  anim: AnimInput;
  voice: VoiceKind;
  x: number;
  z: number;
  homeYaw: number;
  yaw: number;
  kind: VillageInfo['spots'][number]['kind'];
  pose: number;
  greeted: boolean;
  village: string;
  /** Routine (F39): work spot, the village well to gather at, the door of home, where they are now. */
  work: [number, number];
  gather: [number, number];
  door: [number, number];
  /** The one who keeps watch at the well all night, with a lantern. */
  watch: boolean;
  hub: [number, number];
  lantern: THREE.Mesh | null;
  inside: boolean;
}

/** Villages dress like their region's city. */
const STYLE: Record<string, CityStyle> = { gassho: 'edo', minka: 'edo', choga: 'hanok', giwa: 'hanok', gama: 'sinhala', yurt: 'oasis', adobe: 'oasis', stilt: 'khmer', stone: 'dzong', tent: 'dzong', bagan: 'burmese' };

/** Villagers only animate this close to the camera. */
const DRAW = 85;

/**
 * Villagers (README §12.8): a handful of people in every village going
 * about their day — planting the paddies (stooped over the fields),
 * chatting by the well, leaning in their doorways. They turn to greet you,
 * and cower when Yakshas come into the village.
 */
export class Villagers {
  readonly group = new THREE.Group();
  private list: Villager[] = [];
  private readonly v = new THREE.Vector3();

  constructor(private readonly host: VillagerHost) {}

  load(villages: VillageInfo[]): void {
    this.clear();
    villages.forEach((vi, vIdx) => {
      const style = STYLE[vi.def.style] ?? 'edo';
      vi.spots.forEach((s, i) => {
        // Not every doorway is occupied.
        if (s.kind === 'door' && i % 2 === 1) return;
        const civ = civilianLook(style, 5000 + vIdx * 97 + i * 13);
        const voice = civ.voice;
        // Village clothes (reference art): the wrap tunic and bare feet, or a child's ragged tunic.
        const dressed = villageLook(civ.look, voice === 'child' ? 'child' : 'adult', rng(5000 + vIdx * 97 + i * 13));
        // The village men wear the fisherman model, the women the village woman, the children the village boy.
        const worn = voice === 'man' ? 'fisherman' as const : voice === 'woman' ? 'woman' as const : voice === 'child' ? 'boy' as const : voice === 'elder' ? elderModel(civ.look) : undefined;
        const look = worn ? { ...dressed, model: worn } : dressed;
        const model = new HeroModel(look);
        model.rig.cullable = true;
        model.freeze();
        model.rig.socketL.visible = false;
        model.addTo(this.group);
        const pose = s.kind === 'door' ? (i % 4 === 0 ? POSE.lean : POSE.lookout) : s.kind === 'chat' || s.kind === 'well' ? POSE.talk : -1;
        // Routine anchors: the village well (or chat spot) to gather round, the nearest doorway as home.
        const hub = vi.spots.find((q) => q.kind === 'well') ?? vi.spots.find((q) => q.kind === 'chat') ?? s;
        const doors = vi.spots.filter((q) => q.kind === 'door');
        const home = doors.length ? doors.reduce((a, b) => (Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? b : a)) : s;
        const ang = i * 2.4;
        const watch = !this.list.some((v) => v.village === vi.def.name && v.watch) && s.kind !== 'door';
        this.list.push({
          model, anim: defaultAnimInput(this.host.groundAt), voice, x: s.x, z: s.z, homeYaw: s.yaw, yaw: s.yaw, kind: s.kind, pose, greeted: false, village: vi.def.name,
          work: [s.x, s.z], gather: [hub.x + Math.cos(ang) * 2.2, hub.z + Math.sin(ang) * 2.2], door: [home.x, home.z], watch, hub: [hub.x, hub.z], lantern: null, inside: false,
        });
      });
    });
  }

  /** Where a villager wants to be for an activity, and the pose to hold there. */
  private target(v: Villager, act: Activity): { at: [number, number]; pose: number; hide: boolean } {
    if (act === 'gather') return { at: v.gather, pose: POSE.talk, hide: false };
    if (act === 'home') return v.watch ? { at: v.gather, pose: POSE.lookout, hide: false } : { at: v.door, pose: -1, hide: true };
    return { at: v.work, pose: v.pose, hide: false };
  }

  /** The watchman's lantern glows at night. */
  private lanternFor(v: Villager, on: boolean): void {
    if (on && !v.lantern) {
      v.lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc85a }));
      this.group.add(v.lantern);
    } else if (!on && v.lantern) {
      this.group.remove(v.lantern);
      v.lantern = null;
    }
  }

  clear(): void {
    for (const v of this.list) {
      this.lanternFor(v, false);
      v.model.removeFrom(this.group);
      v.model.dispose();
    }
    this.list = [];
  }

  get count(): number {
    return this.list.length;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const p = this.host.playerPos();
    const act = activityAt(this.host.dayPhase());
    for (const v of this.list) {
      // Routine (F39): walk toward where the hour wants them; at home after dark, they are indoors.
      const goal = this.target(v, act);
      const gx = goal.at[0] - v.x, gz = goal.at[1] - v.z;
      const gd = Math.hypot(gx, gz);
      const walking = gd > 0.35;
      if (walking) {
        const step = Math.min(gd, STROLL * dt);
        v.x += (gx / gd) * step;
        v.z += (gz / gd) * step;
      }
      v.inside = goal.hide && !walking;
      this.lanternFor(v, v.watch && act === 'home');
      const dCam = Math.hypot(v.x - camera.x, v.z - camera.z);
      const show = dCam < DRAW && !v.inside;
      if (v.model.rig.root.visible !== show) v.model.setVisible(show);
      if (v.lantern) v.lantern.visible = dCam < DRAW * 1.5;
      if (!show) continue;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      this.v.set(v.x, this.host.groundAt(v.x, v.z), v.z);
      if (v.lantern) v.lantern.position.set(v.x + Math.sin(v.yaw + 0.6) * 0.45, this.v.y + 1.1, v.z + Math.cos(v.yaw + 0.6) * 0.45);
      const scared = this.host.threatNear(this.v, 14);
      // Face the archer when they come close; otherwise face the way they walk, or their work.
      let want = walking ? Math.atan2(gx, gz) : v.homeYaw;
      // Gathered round the well, everyone faces it.
      if (!walking && (act === 'gather' || (act === 'home' && v.watch))) want = Math.atan2(v.hub[0] - v.x, v.hub[1] - v.z);
      if (d < 5.5 && !scared) {
        want = Math.atan2(p.x - v.x, p.z - v.z);
        if (!v.greeted) {
          v.greeted = true;
          v.anim.emote = POSE.wave;
          v.anim.emoteT = 0;
          this.host.bark('greet', this.v.clone().setY(this.v.y + 2), v.voice, `villager-${v.village}`, 1, 8);
        }
      } else if (d > 12) v.greeted = false;
      v.yaw = dampAngle(v.yaw, want, 5, dt);
      const a = v.anim;
      a.dt = dt;
      a.speed = walking && !scared ? STROLL : 0;
      a.moveX = 0;
      a.moveZ = 1;
      a.grounded = true;
      a.lookYaw = 0;
      // Field workers stoop over the paddies; everyone cowers when Yakshas come.
      a.crouch = scared || walking || act !== 'work' ? 0 : v.kind === 'field' && d > 5.5 ? 0.85 : 0;
      const pose = scared ? POSE.cower : walking ? -1 : goal.pose;
      if (a.emote === POSE.wave && a.emoteT < 2.4) a.emoteT += dt;
      else if (a.emote !== pose) {
        a.emote = pose;
        a.emoteT = 0;
      } else a.emoteT += dt;
      v.model.root.position.set(v.x, this.v.y, v.z);
      v.model.root.rotation.y = v.yaw;
      v.model.update(a, this.v.set(Math.sin(v.yaw), 0, Math.cos(v.yaw)), false);
    }
  }
}
