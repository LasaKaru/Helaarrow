import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { heroById } from '../../shared/heroes';
import { ZoneId } from '../../shared/terrain';
import { ARROW_GRAVITY, solveLaunchAngle } from '../../shared/rules';
import { dampAngle } from '../core/math';
import type { Yaksha } from '../ai/Yaksha';

const KEY = 'helarrow.allies.v1';

/** Act V allies: who, where they live, and the side mission that wins their trust. */
export const ALLIES: Record<string, { zone: ZoneId; mission: string; name: string }> = {
  edmund: { zone: ZoneId.Meadows, mission: 'm-bells', name: 'Edmund' },
  leela: { zone: ZoneId.Lanka, mission: 'l-ramparts', name: 'Leela' },
  ada: { zone: ZoneId.Wonders, mission: 'w-ripper', name: 'Ada' },
  isla: { zone: ZoneId.Highlands, mission: 'h-kelpie', name: 'Isla' },
  tomoe: { zone: ZoneId.Yamato, mission: 'y-ronin', name: 'Tomoe' },
  seoyeon: { zone: ZoneId.Joseon, mission: 'j-pass', name: 'Seo-yeon' },
  chenda: { zone: ZoneId.Angkor, mission: 'k-hornbill', name: 'Chenda' },
  aigerim: { zone: ZoneId.SilkRoad, mission: 's-eagle', name: 'Aigerim' },
  karma: { zone: ZoneId.Himalaya, mission: 'h2-migoi', name: 'Karma' },
};

export interface AllyHost {
  /** Companions fight only in solo campaign play. */
  active(): boolean;
  zone(): ZoneId;
  player(): { pos: THREE.Vector3; yaw: number; speed: number; away: boolean };
  groundAt(x: number, z: number, y: number): number;
  resolve(pos: THREE.Vector3): void;
  enemies(): Iterable<Yaksha>;
  /** Cosmetic arrow. */
  arrow(origin: THREE.Vector3, vel: THREE.Vector3): void;
  hit(e: Yaksha, dmg: number, dir: THREE.Vector3): void;
  /** The giver stays home (hidden) while following you. */
  setAway(id: string, away: boolean): void;
  bark(pos: THREE.Vector3, key: 'cheer' | 'spot', speaker: string): void;
  level(): number;
  /** The story needs this ally at home right now (a talk step). */
  needed(id: string): boolean;
}

interface Companion {
  id: string;
  model: HeroModel;
  anim: AnimInput;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  cool: number;
  draw: number;
  target: Yaksha | null;
  flights: { e: Yaksha; t: number; dmg: number; dir: THREE.Vector3 }[];
}

/**
 * Companions (README §5.6, Act V): once you finish an ally's side mission,
 * Edmund, Leela or Ada leaves their plaza to follow you around their zone
 * and shoot at Yakshas with you. Talk-free: they join automatically and can
 * be switched off in Settings.
 */
export class Allies {
  readonly group = new THREE.Group();
  private recruited = new Set<string>();
  private comp: Companion | null = null;

  /** Lip movement for the companion's lines. */
  talk(id: string, seconds: number): void {
    if (this.comp && (this.comp.id === id || id === `ally-${this.comp.id}`)) this.comp.model.talk(seconds);
  }

  constructor(private readonly host: AllyHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (Array.isArray(raw)) for (const v of raw) if (typeof v === 'string' && v in ALLIES) this.recruited.add(v);
    } catch {
      /* ignore */
    }
  }

  isRecruited(id: string): boolean {
    return this.recruited.has(id);
  }

  get companion(): string | null {
    return this.comp?.id ?? null;
  }

  /** A side mission finished: its giver may now join you. Returns the ally's name. */
  onMission(missionId: string): string | null {
    const id = Object.keys(ALLIES).find((k) => ALLIES[k].mission === missionId);
    if (!id || this.recruited.has(id)) return null;
    this.recruited.add(id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.recruited]));
    } catch {
      /* ignore */
    }
    return ALLIES[id].name;
  }

  update(dt: number): void {
    const want = this.host.active() ? Object.keys(ALLIES).find((k) => ALLIES[k].zone === this.host.zone() && this.recruited.has(k) && !this.host.needed(k)) ?? null : null;
    if (want !== (this.comp?.id ?? null)) {
      this.dismiss();
      if (want) this.summon(want);
    }
    const c = this.comp;
    if (!c) return;
    const o = this.host.player();
    // Follow: behind and to the left of the player.
    const gx = o.pos.x - Math.sin(o.yaw) * 3 + Math.cos(o.yaw) * -1.6;
    const gz = o.pos.z - Math.cos(o.yaw) * 3 - Math.sin(o.yaw) * -1.6;
    const dGoal = Math.hypot(gx - c.pos.x, gz - c.pos.z);
    if (dGoal > 60 && !o.away) {
      c.pos.set(gx, this.host.groundAt(gx, gz, o.pos.y + 1), gz);
    }
    // Pick a target.
    if (!c.target?.alive) c.target = null;
    if (!c.target) {
      let bd = 28;
      for (const e of this.host.enemies()) {
        if (!e.alive || e.removed) continue;
        const d = e.pos.distanceTo(c.pos);
        if (d < bd) {
          bd = d;
          c.target = e;
        }
      }
      if (c.target) this.host.bark(c.pos.clone().setY(c.pos.y + 2.1), 'spot', `ally-${c.id}`);
    }
    let want2 = 0;
    if (c.target) {
      const t = c.target;
      c.yaw = dampAngle(c.yaw, Math.atan2(t.pos.x - c.pos.x, t.pos.z - c.pos.z), 8, dt);
      c.cool -= dt;
      if (c.cool <= 0) {
        c.draw = Math.min(1, c.draw + dt / 0.55);
        if (c.draw >= 1) this.loose(c, t);
      }
      if (t.pos.distanceTo(c.pos) > 40) c.target = null;
    } else {
      c.draw = Math.max(0, c.draw - dt * 3);
      if (dGoal > 0.8) {
        want2 = Math.min(7.5, Math.max(1.4, o.speed + dGoal * 0.8));
        c.yaw = dampAngle(c.yaw, Math.atan2(gx - c.pos.x, gz - c.pos.z), 10, dt);
      } else c.yaw = dampAngle(c.yaw, o.yaw, 3, dt);
    }
    c.speed += (want2 - c.speed) * (1 - Math.exp(-8 * dt));
    c.pos.x += Math.sin(c.yaw) * c.speed * dt;
    c.pos.z += Math.cos(c.yaw) * c.speed * dt;
    this.host.resolve(c.pos);
    c.pos.y = this.host.groundAt(c.pos.x, c.pos.z, Math.max(c.pos.y, o.pos.y) + 0.5);
    // Arrows in flight land after their travel time.
    for (let i = c.flights.length - 1; i >= 0; i--) {
      const f = c.flights[i];
      f.t -= dt;
      if (f.t > 0) continue;
      c.flights.splice(i, 1);
      if (f.e.alive) {
        this.host.hit(f.e, f.dmg, f.dir);
        if (!f.e.alive) this.host.bark(c.pos.clone().setY(c.pos.y + 2.1), 'cheer', `ally-${c.id}`);
      }
    }
    // Animate.
    const a = c.anim;
    a.dt = dt;
    a.speed = c.speed;
    a.moveX = 0;
    a.moveZ = 1;
    a.sprint = c.speed > 6;
    a.upper = c.target ? 'bow' : 'relaxed';
    a.action = c.draw;
    a.aimPitch = 0;
    c.model.root.position.copy(c.pos);
    c.model.root.rotation.y = c.yaw;
    c.model.update(a, new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)), c.draw > 0.2);
  }

  private loose(c: Companion, t: Yaksha): void {
    c.draw = 0;
    c.cool = 1.5 + Math.random() * 0.6;
    const from = c.pos.clone().setY(c.pos.y + 1.45);
    const aim = t.pos.clone().setY(t.pos.y + 1.3 * t.def.scale);
    const flat = Math.hypot(aim.x - from.x, aim.z - from.z);
    const speed = 55;
    const ang = solveLaunchAngle(flat, aim.y - from.y, speed, ARROW_GRAVITY) ?? 0.05;
    const dir = new THREE.Vector3(aim.x - from.x, 0, aim.z - from.z).normalize();
    const vel = dir.clone().multiplyScalar(Math.cos(ang) * speed).setY(Math.sin(ang) * speed);
    this.host.arrow(from, vel);
    const dmg = Math.round(48 + this.host.level() * 4);
    c.flights.push({ e: t, t: flat / (Math.cos(ang) * speed), dmg, dir });
  }

  private summon(id: string): void {
    const look = heroById(id).look;
    const model = new HeroModel(look);
    model.freeze();
    model.addTo(this.group);
    const o = this.host.player();
    const pos = new THREE.Vector3(o.pos.x - 2, 0, o.pos.z - 2);
    pos.y = this.host.groundAt(pos.x, pos.z, o.pos.y + 1);
    this.comp = { id, model, anim: defaultAnimInput((x, z) => this.host.groundAt(x, z, pos.y + 1)), pos, yaw: o.yaw, speed: 0, cool: 1, draw: 0, target: null, flights: [] };
    this.host.setAway(id, true);
  }

  dismiss(): void {
    const c = this.comp;
    if (!c) return;
    c.model.removeFrom(this.group);
    c.model.dispose();
    this.host.setAway(c.id, false);
    this.comp = null;
  }
}
