import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { civilianLook } from '../../shared/civilians';
import { POSE } from '../../shared/emotes';
import type { CityStyle } from '../../shared/terrain';
import type { BarkKey, VoiceKind } from '../../shared/barks';
import type { VillageInfo } from '../world/Village';
import { dampAngle } from '../core/math';

export interface VillagerHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  bark(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority?: number, cooldown?: number): void;
  /** Are Yakshas within `r` of a point (villagers cower)? */
  threatNear(pos: THREE.Vector3, r: number): boolean;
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
}

/** Villages dress like their region's city. */
const STYLE: Record<string, CityStyle> = { gassho: 'edo', minka: 'edo', choga: 'hanok', giwa: 'hanok', gama: 'sinhala', yurt: 'oasis', adobe: 'oasis', stilt: 'khmer', stone: 'dzong', tent: 'dzong' };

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
        const { look, voice } = civilianLook(style, 5000 + vIdx * 97 + i * 13);
        const model = new HeroModel(look);
        model.freeze();
        model.rig.socketL.visible = false;
        model.addTo(this.group);
        const pose = s.kind === 'door' ? (i % 4 === 0 ? POSE.lean : POSE.lookout) : s.kind === 'chat' || s.kind === 'well' ? POSE.talk : -1;
        this.list.push({ model, anim: defaultAnimInput(this.host.groundAt), voice, x: s.x, z: s.z, homeYaw: s.yaw, yaw: s.yaw, kind: s.kind, pose, greeted: false, village: vi.def.name });
      });
    });
  }

  clear(): void {
    for (const v of this.list) {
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
    for (const v of this.list) {
      const dCam = Math.hypot(v.x - camera.x, v.z - camera.z);
      const show = dCam < DRAW;
      if (v.model.rig.root.visible !== show) v.model.setVisible(show);
      if (!show) continue;
      const d = Math.hypot(p.x - v.x, p.z - v.z);
      this.v.set(v.x, this.host.groundAt(v.x, v.z), v.z);
      const scared = this.host.threatNear(this.v, 14);
      // Face the archer when they come close; otherwise go back to work.
      let want = v.homeYaw;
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
      a.speed = 0;
      a.moveX = 0;
      a.moveZ = 1;
      a.grounded = true;
      a.lookYaw = 0;
      // Field workers stoop over the paddies; everyone cowers when Yakshas come.
      a.crouch = scared ? 0 : v.kind === 'field' && d > 5.5 ? 0.85 : 0;
      const pose = scared ? POSE.cower : v.pose;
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
