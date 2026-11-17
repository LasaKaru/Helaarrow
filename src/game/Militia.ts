import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { civilianLook } from '../../shared/civilians';
import { ARROW_GRAVITY, solveLaunchAngle } from '../../shared/rules';
import { MILITIA, holdSpots, militiaDamage } from '../../shared/militia';
import { COMMAND, batterRate, volleyDamage, type SiegeOrder } from '../../shared/command';
import { POSE } from '../../shared/emotes';
import { dampAngle } from '../core/math';
import type { CityStyle } from '../../shared/terrain';
import type { PlayerLook } from '../../shared/protocol';
import type { WeaponId } from '../../shared/weapons';
import type { VoiceKind } from '../../shared/barks';
import type { Yaksha } from '../ai/Yaksha';

export interface MilitiaHost {
  groundAt(x: number, z: number, y: number): number;
  resolve(pos: THREE.Vector3): void;
  enemies(): Iterable<Yaksha>;
  arrow(origin: THREE.Vector3, vel: THREE.Vector3): void;
  hit(e: Yaksha, dmg: number, dir: THREE.Vector3): void;
  bark(pos: THREE.Vector3, key: 'cheer' | 'spot' | 'hurt' | 'thanks', voice: VoiceKind, speaker: string): void;
  level(): number;
  /** Leading a siege (X10): the fort's gate while it still stands, battering it, and a fighter's nerve shaken by a volley. */
  gate?(): THREE.Vector3 | null;
  batter?(share: number): void;
  shake?(e: Yaksha, amount: number): void;
}

type State = 'come' | 'hold' | 'fight' | 'wounded' | 'home' | 'gone';

interface Volunteer {
  id: number;
  model: HeroModel;
  anim: AnimInput;
  voice: VoiceKind;
  archer: boolean;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  hp: number;
  state: State;
  /** Their place in the ring and the way out home. */
  spot: { x: number; z: number; yaw: number };
  home: THREE.Vector3;
  target: Yaksha | null;
  cool: number;
  /** 0..1 through a thrust or a draw. */
  action: number;
  restT: number;
  cheerT: number;
  flights: { e: Yaksha; t: number; dmg: number; dir: THREE.Vector3 }[];
  /** At the gate with the battering crew (X10). */
  battering: boolean;
}

/** A blow from the enemy host does this share of its damage to a volunteer's 100 (they wear mail and a helmet). */
const MILITIA_BLOW = 0.17;
/** Drilled for a pitched battle (W5): their thrusts and arrows land this much harder there. */
const BATTLE_DRILL = 1.7;
/** ...and stand this much longer in the line. */
const BATTLE_HARDY = 1.75;

/** The polearm each land's militia carries. */
const POLEARM: Partial<Record<CityStyle, WeaponId>> = { hanok: 'woldo', edo: 'katana' };

/**
 * Militia (G8): townsfolk who turn out for your sieges once their land
 * counts you a Friend. They run in from the nearest town, hold a ring round
 * the banner, charge (spears) or shoot (bows) at Yakshas that come near,
 * fall back wounded rather than die, and cheer and go home when the site
 * is won.
 */
export class Militia {
  readonly group = new THREE.Group();
  private list: Volunteer[] = [];
  private site = new THREE.Vector3();
  private style: CityStyle = 'tudor';
  private next = 0;
  /** Leading a siege (X10): the standing order (null when they only hold a banner), the fort, and the volley. */
  private order: SiegeOrder | null = null;
  private fortAt = new THREE.Vector3();
  private volleyCool = 0;
  private pending: { t: number; mark: THREE.Vector3; dmg: number }[] = [];

  constructor(private readonly host: MilitiaHost) {}

  setStyle(style: CityStyle): void {
    this.style = style;
    this.clear();
  }

  get active(): boolean {
    return this.list.length > 0;
  }

  /** Each volunteer's state (tests). */
  states(): { state: State; archer: boolean; hp: number; x: number; z: number; battering: boolean }[] {
    return this.list.map((v) => ({ state: v.state, archer: v.archer, hp: v.hp, x: v.pos.x, z: v.pos.z, battering: v.battering }));
  }

  /** The order they follow in a siege you lead (null when they only hold a banner). */
  get orders(): SiegeOrder | null {
    return this.order;
  }

  /** Seconds before the archers can loose another volley. */
  get volleyIn(): number {
    return Math.max(0, this.volleyCool);
  }

  /** In a field battle (W5) the enemy host fights them too: they are targets, and blows land on them. */
  battle = false;

  /** Lead a siege (X10): muster at the rally point outside a fort and wait for orders (a field battle, W5: form up on `formation`). */
  command(rally: THREE.Vector3, fort: THREE.Vector3, town: THREE.Vector3, n: number, formation?: { x: number; z: number; yaw: number }[]): void {
    this.muster(rally, town, n, undefined, formation);
    if (!this.list.length) return;
    // Mustered for a pitched battle (W5): mail, helmets and a shield wall — they last longer in the line.
    if (formation) for (const v of this.list) v.hp = MILITIA.hp * BATTLE_HARDY;
    this.order = 'hold';
    this.fortAt.copy(fort);
    this.volleyCool = 0;
  }

  setOrder(o: SiegeOrder): void {
    if (this.order) this.order = o;
  }

  /** Every archer still on their feet looses at once at `mark`. */
  volley(mark: THREE.Vector3): 'loosed' | 'nocking' | 'none' {
    const bows = this.list.filter((v) => v.archer && (v.state === 'hold' || v.state === 'fight' || v.state === 'come'));
    if (!this.order || !bows.length) return 'none';
    if (this.volleyCool > 0) return 'nocking';
    this.volleyCool = COMMAND.volley.every;
    for (const v of bows) {
      v.yaw = Math.atan2(mark.x - v.pos.x, mark.z - v.pos.z);
      v.action = 0;
      v.cool = COMMAND.volley.every * 0.4;
      const from = v.pos.clone().setY(v.pos.y + 1.45);
      const spread = mark.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
      const flat = Math.hypot(spread.x - from.x, spread.z - from.z);
      const speed = flat / COMMAND.volley.flight / Math.cos(0.6);
      const dir = new THREE.Vector3(spread.x - from.x, 0, spread.z - from.z).normalize();
      this.host.arrow(from, dir.multiplyScalar(Math.cos(0.6) * speed).setY(Math.sin(0.6) * speed));
    }
    this.pending.push({ t: COMMAND.volley.flight, mark: mark.clone(), dmg: volleyDamage(bows.length, this.host.level()) });
    return 'loosed';
  }

  /** Call `n` volunteers from `town` to hold the banner at `site` (X10 finale: `looks` dresses them as particular allies). */
  muster(site: THREE.Vector3, town: THREE.Vector3, n: number, looks?: PlayerLook[], formation?: { x: number; z: number; yaw: number }[]): void {
    this.clear();
    if (n <= 0) return;
    this.site.copy(site);
    const facing = Math.atan2(town.x - site.x, town.z - site.z);
    const spots = formation?.length === n ? formation : holdSpots(site.x, site.z, n, facing);
    const weapon = POLEARM[this.style] ?? 'vel';
    spots.forEach((spot, i) => {
      const folk = civilianLook(this.style, 31000 + this.next++ * 17);
      const look = looks?.[i] ?? folk.look, voice = folk.voice;
      const model = new HeroModel(look);
      model.freeze();
      const archer = i % MILITIA.archerEvery === MILITIA.archerEvery - 1;
      model.setWeapon(archer ? 'bow' : weapon);
      model.addTo(this.group);
      // They set out from the edge of town, a little spread out.
      const home = town.clone().add(new THREE.Vector3((i % 3 - 1) * 2, 0, Math.floor(i / 3) * 2));
      const pos = home.clone();
      pos.y = this.host.groundAt(pos.x, pos.z, pos.y + 2);
      this.list.push({
        id: i, model, anim: defaultAnimInput((x, z) => this.host.groundAt(x, z, pos.y + 1)), voice, archer, pos, yaw: facing + Math.PI, speed: 0,
        hp: MILITIA.hp, state: 'come', spot, home, target: null, cool: 1 + i * 0.3, action: 0, restT: 0, cheerT: 0, flights: [], battering: false,
      });
    });
    const first = this.list[0];
    if (first) this.host.bark(first.pos.clone().setY(first.pos.y + 2), 'spot', first.voice, 'militia-0');
  }

  /** The site is won: everyone still standing cheers, then they all go home. */
  standDown(won: boolean): void {
    this.order = null;
    this.pending = [];
    for (const v of this.list) {
      if (v.state === 'gone') continue;
      v.target = null;
      if (won && v.state !== 'wounded') v.cheerT = 3;
      v.state = 'home';
    }
    const v = this.list.find((x) => x.cheerT > 0);
    if (v) this.host.bark(v.pos.clone().setY(v.pos.y + 2), 'cheer', v.voice, 'militia-cheer');
  }

  /** Everyone still in the fight, as targets for the enemy (a field battle, W5). */
  targets(): { id: string; pos: THREE.Vector3; alive: boolean; crow: boolean; name: string }[] {
    if (!this.battle) return [];
    return this.list.filter((v) => v.state === 'come' || v.state === 'hold' || v.state === 'fight').map((v) => ({ id: `militia:${v.id}`, pos: v.pos, alive: true, crow: false, name: 'Militia' }));
  }

  /** A blow lands on one of them (by target id); true if it was theirs. */
  hurt(id: string, dmg: number): boolean {
    if (!id.startsWith('militia:')) return false;
    const v = this.list.find((x) => `militia:${x.id}` === id);
    if (v && (v.state === 'come' || v.state === 'hold' || v.state === 'fight')) v.hp -= dmg * MILITIA_BLOW;
    return true;
  }

  /** How many still stand of how many mustered. */
  get standing(): { able: number; total: number } {
    return { able: this.list.filter((v) => v.state === 'come' || v.state === 'hold' || v.state === 'fight').length, total: this.list.length };
  }

  clear(): void {
    this.battle = false;
    this.order = null;
    this.pending = [];
    for (const v of this.list) {
      v.model.removeFrom(this.group);
      v.model.dispose();
    }
    this.list = [];
  }

  update(dt: number, camera: THREE.Vector3): void {
    if (!this.list.length) return;
    const foes = [...this.host.enemies()].filter((e) => e.alive && !e.removed);
    this.volleyCool -= dt;
    this.landVolleys(dt, foes);
    // Charging at a gate that still stands: the first few spear-carriers on their feet are the battering crew.
    const gate = this.order === 'charge' ? this.host.gate?.() ?? null : null;
    let crew = 0;
    for (const v of this.list) {
      const able = !v.archer && (v.state === 'come' || v.state === 'hold' || v.state === 'fight');
      v.battering = !!gate && able && crew < COMMAND.batter.crew;
      if (v.battering) crew++;
    }
    let atGate = 0;
    for (const v of this.list) {
      this.step(v, dt, foes, camera, gate);
      if (v.battering && gate && Math.hypot(gate.x - v.pos.x, gate.z - v.pos.z) < COMMAND.batter.reach) atGate++;
    }
    if (gate && atGate) this.host.batter?.(batterRate(atGate) * dt);
    // Drop those who made it home.
    if (this.list.every((v) => v.state === 'gone')) this.clear();
  }

  /** A volley lands: everyone near the mark is hurt and shaken. */
  private landVolleys(dt: number, foes: Yaksha[]): void {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if ((p.t -= dt) > 0) continue;
      this.pending.splice(i, 1);
      for (const e of foes) {
        const d = Math.hypot(e.pos.x - p.mark.x, e.pos.z - p.mark.z);
        if (d > COMMAND.volley.radius) continue;
        this.host.hit(e, p.dmg, new THREE.Vector3(e.pos.x - p.mark.x, -2, e.pos.z - p.mark.z).normalize());
        if (e.alive) this.host.shake?.(e, COMMAND.volley.nerve);
      }
    }
  }

  private step(v: Volunteer, dt: number, foes: Yaksha[], camera: THREE.Vector3, gate: THREE.Vector3 | null = null): void {
    if (v.state === 'gone') return;
    // Yakshas in reach wear them down (the battering crew works under the ram's hide roof, X10).
    if (v.state === 'hold' || v.state === 'fight' || v.state === 'come') {
      const cover = v.battering ? COMMAND.batter.shelter : 1;
      // In a field battle (W5) the enemy's own blows land on them (see hurt), so being near is not harm in itself.
      if (!this.battle) {
        for (const e of foes) {
          if (e.pos.distanceTo(v.pos) < MILITIA.reach * Math.max(1, e.def.scale)) v.hp -= MILITIA.hurt * cover * dt;
        }
      }
      if (v.hp <= 0) {
        v.state = 'wounded';
        v.restT = 6;
        v.target = null;
        this.host.bark(v.pos.clone().setY(v.pos.y + 1.6), 'hurt', v.voice, `militia-${v.id}`);
      }
    }
    let gx = v.pos.x, gz = v.pos.z, pace = 0;
    // In a charge the spear-carriers fight anything round the fort, and the archers close to half way.
    const charging = this.order === 'charge';
    const anchor = charging && !v.archer ? this.fortAt : this.site;
    const engage = charging && !v.archer ? COMMAND.engage : MILITIA.engage;
    if (v.battering && gate && (v.state === 'come' || v.state === 'hold' || v.state === 'fight')) {
      // The battering crew go to the gate and heave at it, whatever else is happening.
      v.target = null;
      v.state = 'fight';
      const d = Math.hypot(gate.x - v.pos.x, gate.z - v.pos.z);
      if (d > COMMAND.batter.reach * 0.6) { gx = gate.x; gz = gate.z; pace = MILITIA.run; }
      else {
        v.yaw = dampAngle(v.yaw, Math.atan2(this.fortAt.x - v.pos.x, this.fortAt.z - v.pos.z), 8, dt);
        v.action = (v.action + dt * 1.2) % 1;
      }
    } else if (v.state === 'come' || v.state === 'hold' || v.state === 'fight') {
      // Pick a Yaksha: spears take one near the banner (or the fort, charging), bows anything in range.
      if (!v.target || !v.target.alive || v.target.removed || (v.archer ? v.target.pos.distanceTo(v.pos) > MILITIA.range : v.target.pos.distanceTo(anchor) > engage + 4)) {
        v.target = null;
        let best = Infinity;
        for (const e of foes) {
          const d = v.archer ? e.pos.distanceTo(v.pos) : e.pos.distanceTo(anchor);
          if (d < (v.archer ? MILITIA.range : engage) && d < best) { best = d; v.target = e; }
        }
      }
      if (v.state !== 'come') v.state = v.target ? 'fight' : 'hold';
      if (v.state === 'fight' && v.target && !v.archer) {
        // Charge to thrusting reach.
        const t = v.target.pos, d = Math.hypot(t.x - v.pos.x, t.z - v.pos.z);
        if (d > MILITIA.spear.reach) { gx = t.x; gz = t.z; pace = MILITIA.run; }
        v.yaw = dampAngle(v.yaw, Math.atan2(t.x - v.pos.x, t.z - v.pos.z), 10, dt);
      } else if (charging) {
        // No foe in reach: spear-carriers press up to the gate, archers to their place half way there.
        const k = v.archer ? 0.45 : 0;
        const tx = v.archer ? v.spot.x + (this.fortAt.x - v.spot.x) * k : this.fortAt.x + (this.site.x - this.fortAt.x) * 0.5;
        const tz = v.archer ? v.spot.z + (this.fortAt.z - v.spot.z) * k : this.fortAt.z + (this.site.z - this.fortAt.z) * 0.5;
        gx = tx; gz = tz;
        pace = MILITIA.run;
      } else {
        gx = v.spot.x; gz = v.spot.z;
        pace = v.state === 'come' ? MILITIA.run : MILITIA.walk * 1.6;
      }
      this.attack(v, dt);
    } else if (v.state === 'wounded') {
      // Down for a moment, then limp home.
      v.restT -= dt;
      if (v.restT <= 0) v.state = 'home';
    } else if (v.state === 'home') {
      if (v.cheerT > 0) v.cheerT -= dt;
      else { gx = v.home.x; gz = v.home.z; pace = v.hp <= 0 ? MILITIA.walk * 0.6 : MILITIA.walk; }
    }
    const dx = gx - v.pos.x, dz = gz - v.pos.z, d = Math.hypot(dx, dz);
    const moving = pace > 0 && d > 0.5;
    if (moving) v.yaw = dampAngle(v.yaw, Math.atan2(dx, dz), 8, dt);
    else if (v.state === 'hold' || (v.state === 'come' && d <= 0.5)) {
      if (v.state === 'come') v.state = 'hold';
      v.yaw = dampAngle(v.yaw, v.spot.yaw, 4, dt);
    }
    if (v.state === 'home' && d <= 0.6 && v.cheerT <= 0) {
      v.state = 'gone';
      v.model.setVisible(false);
      return;
    }
    v.speed += ((moving ? pace : 0) - v.speed) * Math.min(1, dt * 6);
    v.pos.x += Math.sin(v.yaw) * v.speed * dt;
    v.pos.z += Math.cos(v.yaw) * v.speed * dt;
    this.host.resolve(v.pos);
    v.pos.y = this.host.groundAt(v.pos.x, v.pos.z, v.pos.y + 0.6);
    this.flights(v, dt);
    this.animate(v, dt, camera);
  }

  /** Thrust with the spear, or draw and loose. */
  private attack(v: Volunteer, dt: number): void {
    v.cool -= dt;
    const t = v.target;
    if (!t) { v.action = Math.max(0, v.action - dt * 3); return; }
    if (v.archer) {
      v.yaw = dampAngle(v.yaw, Math.atan2(t.pos.x - v.pos.x, t.pos.z - v.pos.z), 8, dt);
      if (v.cool <= 0.8) v.action = Math.min(1, v.action + dt * 1.4);
      if (v.cool <= 0 && v.action >= 1) {
        v.cool = MILITIA.bow.every;
        v.action = 0;
        const from = v.pos.clone().setY(v.pos.y + 1.45);
        const aim = t.pos.clone().setY(t.pos.y + 1.3 * t.def.scale);
        const flat = Math.hypot(aim.x - from.x, aim.z - from.z);
        const speed = 50;
        const ang = solveLaunchAngle(flat, aim.y - from.y, speed, ARROW_GRAVITY) ?? 0.05;
        const dir = new THREE.Vector3(aim.x - from.x, 0, aim.z - from.z).normalize();
        this.host.arrow(from, dir.clone().multiplyScalar(Math.cos(ang) * speed).setY(Math.sin(ang) * speed));
        v.flights.push({ e: t, t: flat / (Math.cos(ang) * speed), dmg: militiaDamage('bow', this.host.level()) * (this.battle ? BATTLE_DRILL : 1), dir });
      }
      return;
    }
    const d = Math.hypot(t.pos.x - v.pos.x, t.pos.z - v.pos.z);
    if (v.action > 0) {
      const before = v.action;
      v.action = Math.min(1, v.action + dt * 2.4);
      // The thrust lands halfway through the move.
      if (before < 0.5 && v.action >= 0.5 && d < MILITIA.spear.reach + 0.6) {
        this.host.hit(t, militiaDamage('spear', this.host.level()) * (this.battle ? BATTLE_DRILL : 1), new THREE.Vector3(t.pos.x - v.pos.x, 0, t.pos.z - v.pos.z).normalize());
      }
      if (v.action >= 1) v.action = 0;
    } else if (v.cool <= 0 && d < MILITIA.spear.reach + 0.3) {
      v.cool = MILITIA.spear.every;
      v.action = 0.01;
    }
  }

  private flights(v: Volunteer, dt: number): void {
    for (let i = v.flights.length - 1; i >= 0; i--) {
      const f = v.flights[i];
      if ((f.t -= dt) > 0) continue;
      v.flights.splice(i, 1);
      if (f.e.alive) {
        this.host.hit(f.e, f.dmg, f.dir);
        if (!f.e.alive) this.host.bark(v.pos.clone().setY(v.pos.y + 2), 'cheer', v.voice, `militia-${v.id}`);
      }
    }
  }

  private animate(v: Volunteer, dt: number, camera: THREE.Vector3): void {
    const far = v.pos.distanceTo(camera) > 90;
    v.model.setVisible(!far);
    if (far) return;
    const a = v.anim;
    a.dt = dt;
    a.speed = v.speed;
    a.moveX = 0;
    a.moveZ = 1;
    a.sprint = v.speed > 4;
    a.grounded = true;
    a.crouch = v.state === 'wounded' ? 1 : 0;
    if (v.archer) {
      a.upper = v.target ? 'bow' : 'relaxed';
      a.action = v.action;
      a.melee = null;
    } else {
      a.upper = v.action > 0 || v.battering ? 'melee' : 'relaxed';
      a.melee = v.action > 0 || v.battering ? 'thrust' : null;
      a.action = v.action;
    }
    a.aimPitch = 0;
    const want = v.cheerT > 0 ? POSE.cheer : v.state === 'wounded' ? POSE.cower : -1;
    if (a.emote !== want) { a.emote = want; a.emoteT = 0; } else a.emoteT += dt;
    v.model.root.position.copy(v.pos);
    v.model.root.rotation.y = v.yaw;
    v.model.update(a, new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)), v.archer && v.action > 0.2);
  }
}
