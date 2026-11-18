import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { heroById } from '../../shared/heroes';
import { ZoneId } from '../../shared/terrain';
import { ARROW_GRAVITY, solveLaunchAngle } from '../../shared/rules';
import { dampAngle } from '../core/math';
import type { Yaksha } from '../ai/Yaksha';
import { ABILITIES, BOND, bondLevel, bondStats, parseBonds } from '../../shared/companions';

const KEY = 'helarrow.allies.v1';
const BOND_KEY = 'helarrow.allyBond.v1';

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
  // Phase 10 (X6).
  lanying: { zone: ZoneId.China, mission: 'cn-ally', name: 'Lan Ying' },
  vasilisa: { zone: ZoneId.Rus, mission: 'ru-ally', name: 'Vasilisa' },
  jaci: { zone: ZoneId.Amazon, mission: 'am-ally', name: 'Jaci' },
  ulrich: { zone: ZoneId.Rhine, mission: 'rh-ally', name: 'Ulrich' },
  kaya: { zone: ZoneId.Anatolia, mission: 'an-ally', name: 'Kaya' },
  janosik: { zone: ZoneId.Poland, mission: 'pl-ally', name: 'Janosik' },
  aurore: { zone: ZoneId.France, mission: 'fr-ally', name: 'Aurore' },
  citlali: { zone: ZoneId.Mexico, mission: 'mx-ally', name: 'Citlali' },
  mai: { zone: ZoneId.Ayutthaya, mission: 'ay-ally', name: 'Mai' },
  kiya: { zone: ZoneId.Nile, mission: 'eg-ally', name: 'Kiya' },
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
  hit(e: Yaksha, dmg: number, dir: THREE.Vector3, ink?: number): void;
  /** Companion upgrades (F30): heal the player by a share of max health, root Yakshas round a point. */
  healPlayer(frac: number): void;
  snare(pos: THREE.Vector3, radius: number): void;
  downed(): boolean;
  revive(): void;
  /** A banner line: bond level-ups, abilities, revives. */
  announce(title: string, sub: string): void;
  /** Ability cooldown multiplier (a finished side story shortens it). */
  abilityMul?(id: string): number;
  /** The giver stays home (hidden) while following you. */
  setAway(id: string, away: boolean): void;
  bark(pos: THREE.Vector3, key: 'cheer' | 'spot', speaker: string): void;
  level(): number;
  /** The story needs this ally at home right now (a talk step). */
  needed(id: string): boolean;
  /** Player 2's controller (W4: couch co-op / Remote Play Together), when one has joined. */
  p2?(): AllyDriver | null;
  /** Player 2 may play now (solo, in the world, not online). */
  couch?(): boolean;
  /** The camera's flat forward (Player 2 moves relative to the shared camera). */
  viewForward?(out: THREE.Vector3): THREE.Vector3;
}

/** A second local player's stick and buttons (W4). */
export interface AllyDriver {
  mx: number;
  my: number;
  lx: number;
  ly: number;
  fire: boolean;
  ability: boolean;
  revive: boolean;
}

/** Player 2 stays within this distance of Player 1 (they share one camera). */
export const P2_LEASH = 26;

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
  flights: { e: Yaksha; t: number; dmg: number; dir: THREE.Vector3; ink?: number }[];
  /** Ability cooldown, revive progress. */
  abilityT: number;
  reviveT: number;
  /** Next arrow is a Petal Shot (triple damage). */
  crit: boolean;
  /** Player 2's fire and ability buttons last frame (for press / release). */
  fireHeld?: boolean;
  abilityHeld?: boolean;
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
  /** Bond XP per ally, the ally taken along everywhere, and the revive cooldown. */
  private bonds: Record<string, number> = {};
  favourite: string | null = null;
  private reviveCd = 0;
  /** The player's last target: the companion shoots at it too. */
  private focusOn: Yaksha | null = null;

  /** Lip movement for the companion's lines. */
  talk(id: string, seconds: number): void {
    if (this.comp && (this.comp.id === id || id === `ally-${this.comp.id}`)) this.comp.model.talk(seconds);
  }

  constructor(private readonly host: AllyHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      if (Array.isArray(raw)) for (const v of raw) if (typeof v === 'string' && v in ALLIES) this.recruited.add(v);
      const b = JSON.parse(localStorage.getItem(BOND_KEY) ?? '{}') as { bonds?: unknown; fav?: unknown };
      this.bonds = parseBonds(b?.bonds, Object.keys(ALLIES));
      if (typeof b?.fav === 'string' && b.fav in ALLIES) this.favourite = b.fav;
    } catch {
      /* ignore */
    }
  }

  /** Recruited allies with their bond (for the companions panel). */
  roster(): { id: string; name: string; xp: number; level: number }[] {
    return Object.keys(ALLIES).filter((k) => this.recruited.has(k)).map((k) => ({ id: k, name: ALLIES[k].name, xp: this.bonds[k] ?? 0, level: bondLevel(this.bonds[k] ?? 0) }));
  }

  /** Take this ally along into every zone (null: each zone's own ally). */
  choose(id: string | null): void {
    this.favourite = id && this.recruited.has(id) ? id : null;
    this.saveBonds();
  }

  /** The player struck a Yaksha: the companion turns on it too. */
  focus(e: Yaksha): void {
    this.focusOn = e;
  }

  /** The player banished a Yaksha with the companion at their side. */
  onPlayerKill(): void {
    if (this.comp) this.addBond(this.comp.id, 1);
  }

  /** Will the companion pull the player up if they fall right now? */
  canRevive(): boolean {
    const c = this.comp;
    return !!c && bondLevel(this.bonds[c.id] ?? 0) >= BOND.reviveAt && this.reviveCd <= 0;
  }

  /** Bond XP from outside a fight (story choices). */
  addBondXp(id: string, n: number): void {
    if (id in ALLIES) this.addBond(id, n);
  }

  private addBond(id: string, n: number): void {
    const before = bondLevel(this.bonds[id] ?? 0);
    this.bonds[id] = (this.bonds[id] ?? 0) + n;
    const after = bondLevel(this.bonds[id]);
    if (after > before) {
      const ab = ABILITIES[id];
      const extra = after === BOND.abilityAt && ab ? ` · new ability: ${ab.name} · ${ab.text}` : after === BOND.reviveAt ? ' · will pull you up when you fall' : '';
      this.host.announce(`${ALLIES[id].name.toUpperCase()} · BOND ${after}`, `Arrows hit harder and come faster${extra}`);
    }
    this.saveBondsSoon();
  }

  private saveT = 0;
  private saveBondsSoon(): void {
    if (this.saveT) return;
    this.saveT = window.setTimeout(() => { this.saveT = 0; this.saveBonds(); }, 2000);
  }

  private saveBonds(): void {
    try {
      localStorage.setItem(BOND_KEY, JSON.stringify({ bonds: this.bonds, fav: this.favourite }));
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

  get companionPos(): THREE.Vector3 | null {
    return this.comp?.pos ?? null;
  }

  bondOf(id: string): number {
    return bondLevel(this.bonds[id] ?? 0);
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
    // The chosen companion follows you everywhere; otherwise each zone's own ally does.
    const fav = this.favourite && this.recruited.has(this.favourite) && !this.host.needed(this.favourite) ? this.favourite : null;
    let want = this.host.active() ? fav ?? Object.keys(ALLIES).find((k) => ALLIES[k].zone === this.host.zone() && this.recruited.has(k) && !this.host.needed(k)) ?? null : null;
    // Player 2 (W4) always has someone to play: a recruited ally, else this land's ally, else Edmund.
    const drive = this.host.couch?.() ? this.host.p2?.() ?? null : null;
    if (drive && !want) want = fav ?? Object.keys(ALLIES).find((k) => ALLIES[k].zone === this.host.zone() && !this.host.needed(k)) ?? (this.host.needed('edmund') ? 'leela' : 'edmund');
    this.reviveCd = Math.max(0, this.reviveCd - dt);
    if (want !== (this.comp?.id ?? null)) {
      this.dismiss();
      if (want) this.summon(want);
    }
    const c = this.comp;
    if (!c) return;
    const o = this.host.player();
    if (drive) {
      this.driven(c, drive, o, dt);
      return;
    }
    // Follow: behind and to the left of the player.
    const gx = o.pos.x - Math.sin(o.yaw) * 3 + Math.cos(o.yaw) * -1.6;
    const gz = o.pos.z - Math.cos(o.yaw) * 3 - Math.sin(o.yaw) * -1.6;
    const dGoal = Math.hypot(gx - c.pos.x, gz - c.pos.z);
    if (dGoal > 60 && !o.away) {
      c.pos.set(gx, this.host.groundAt(gx, gz, o.pos.y + 1), gz);
    }
    // Revive (bond 4): run to a fallen player and pull them up.
    if (this.host.downed() && this.canRevive()) {
      const d = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
      if (d > 10) c.pos.set(o.pos.x - 2, this.host.groundAt(o.pos.x - 2, o.pos.z, o.pos.y + 1), o.pos.z);
      c.yaw = Math.atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
      if (d > 1.4) {
        c.pos.x += Math.sin(c.yaw) * 7 * dt;
        c.pos.z += Math.cos(c.yaw) * 7 * dt;
      } else if ((c.reviveT += dt) >= BOND.reviveTime) {
        c.reviveT = 0;
        this.reviveCd = BOND.reviveCooldown;
        this.host.revive();
        this.host.announce('REVIVED', `${ALLIES[c.id].name} pulled you back up`);
      }
    } else c.reviveT = 0;
    // Pick a target: the player's own target first.
    if (!c.target?.alive) c.target = null;
    if (this.focusOn && this.focusOn.alive && this.focusOn.pos.distanceTo(c.pos) < 40) c.target = this.focusOn;
    if (!this.focusOn?.alive) this.focusOn = null;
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
      c.abilityT -= dt;
      if (c.abilityT <= 0 && bondLevel(this.bonds[c.id] ?? 0) >= BOND.abilityAt) this.ability(c, t);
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
        this.host.hit(f.e, f.dmg, f.dir, f.ink);
        if (!f.e.alive) {
          this.host.bark(c.pos.clone().setY(c.pos.y + 2.1), 'cheer', `ally-${c.id}`);
          this.addBond(c.id, 1);
        }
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

  /** The name of the ally Player 2 plays (for the join toast), or null. */
  get playing(): string | null {
    return this.comp ? ALLIES[this.comp.id].name : null;
  }

  /** The Yakshas in front of a companion, nearest the middle of its aim first (Player 2's soft aim). */
  private aimTarget(c: Companion, range = 45, cone = 0.42): Yaksha | null {
    let best: Yaksha | null = null, bestScore = Infinity;
    for (const e of this.host.enemies()) {
      if (!e.alive || e.removed) continue;
      const dx = e.pos.x - c.pos.x, dz = e.pos.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d > range || d < 0.5) continue;
      let off = Math.atan2(dx, dz) - c.yaw;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) > cone) continue;
      const score = Math.abs(off) * 30 + d;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /**
   * Player 2 drives the companion (W4): the left stick moves relative to the
   * shared camera, the right stick turns, RT draws and looses on release
   * (soft aim at the Yaksha in front), Y/LB uses the ally's ability, X held
   * next to a fallen Player 1 pulls them up. A leash keeps both on screen.
   */
  private driven(c: Companion, d: AllyDriver, o: { pos: THREE.Vector3; yaw: number; speed: number; away: boolean }, dt: number): void {
    const fwd = this.host.viewForward?.(new THREE.Vector3()) ?? new THREE.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    const rx = -fwd.z, rz = fwd.x;
    const wx = fwd.x * d.my + rx * d.mx, wz = fwd.z * d.my + rz * d.mx;
    const wish = Math.min(1, Math.hypot(wx, wz));
    const aimLen = Math.hypot(d.lx, d.ly);
    // Facing: the right stick when pushed, else where you walk.
    if (aimLen > 0.3) c.yaw = dampAngle(c.yaw, Math.atan2(fwd.x * d.ly + rx * d.lx, fwd.z * d.ly + rz * d.lx), 14, dt);
    else if (wish > 0.1) c.yaw = dampAngle(c.yaw, Math.atan2(wx, wz), 12, dt);
    const drawing = d.fire;
    const want = wish * (drawing ? 2.4 : 6.2);
    c.speed += (want - c.speed) * (1 - Math.exp(-10 * dt));
    if (wish > 0.1) {
      c.pos.x += (wx / wish) * c.speed * dt;
      c.pos.z += (wz / wish) * c.speed * dt;
    }
    // Leash: never further than P2_LEASH from Player 1 (teleport back when far behind, e.g. after fast travel).
    const lx = c.pos.x - o.pos.x, lz = c.pos.z - o.pos.z, ld = Math.hypot(lx, lz);
    if (ld > P2_LEASH * 2.5 && !o.away) c.pos.set(o.pos.x - 2, this.host.groundAt(o.pos.x - 2, o.pos.z, o.pos.y + 1), o.pos.z - 2);
    else if (ld > P2_LEASH) {
      c.pos.x = o.pos.x + (lx / ld) * P2_LEASH;
      c.pos.z = o.pos.z + (lz / ld) * P2_LEASH;
    }
    this.host.resolve(c.pos);
    c.pos.y = this.host.groundAt(c.pos.x, c.pos.z, Math.max(c.pos.y, o.pos.y) + 0.5);
    // Draw while RT is held; loose on release.
    if (drawing) c.draw = Math.min(1, c.draw + dt / 0.5);
    else if (c.fireHeld && c.draw > 0.3) {
      const t = this.aimTarget(c);
      const power = 0.5 + c.draw * 0.5;
      if (t) this.loose(c, t, power);
      else {
        // Nothing in front: an arrow straight ahead (for show).
        const from = c.pos.clone().setY(c.pos.y + 1.45);
        this.host.arrow(from, new THREE.Vector3(Math.sin(c.yaw) * 55, 3, Math.cos(c.yaw) * 55));
        c.draw = 0;
      }
    } else c.draw = Math.max(0, c.draw - dt * 3);
    c.fireHeld = drawing;
    // The ally's ability, on press, every twenty seconds.
    c.abilityT -= dt;
    if (d.ability && !c.abilityHeld && c.abilityT <= 0) {
      const t = this.aimTarget(c, 45, Math.PI) ?? null;
      if (t) this.ability(c, t);
    }
    c.abilityHeld = d.ability;
    // Revive a fallen Player 1 by holding X next to them.
    const near = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 2.6;
    if (this.host.downed() && near && d.revive) {
      if ((c.reviveT += dt) >= BOND.reviveTime) {
        c.reviveT = 0;
        this.host.revive();
        this.host.announce('REVIVED', `${ALLIES[c.id].name} pulled you back up`);
      }
    } else c.reviveT = 0;
    // Arrows in flight land after their travel time.
    for (let i = c.flights.length - 1; i >= 0; i--) {
      const f = c.flights[i];
      f.t -= dt;
      if (f.t > 0) continue;
      c.flights.splice(i, 1);
      if (f.e.alive) {
        this.host.hit(f.e, f.dmg, f.dir, f.ink);
        if (!f.e.alive) this.addBond(c.id, 1);
      }
    }
    const a = c.anim;
    a.dt = dt;
    a.speed = c.speed;
    a.moveX = 0;
    a.moveZ = 1;
    a.sprint = c.speed > 6;
    a.upper = drawing || c.draw > 0 ? 'bow' : 'relaxed';
    a.action = c.draw;
    a.aimPitch = 0;
    c.model.root.position.copy(c.pos);
    c.model.root.rotation.y = c.yaw;
    c.model.update(a, new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)), c.draw > 0.2);
  }

  /** The ally's own ability (bond 2+), every twenty seconds in a fight. */
  private ability(c: Companion, t: Yaksha): void {
    const ab = ABILITIES[c.id];
    if (!ab) return;
    c.abilityT = BOND.abilityCooldown * (this.host.abilityMul?.(c.id) ?? 1);
    const near = (r: number): Yaksha[] => [...this.host.enemies()].filter((e) => e.alive && !e.removed && e.pos.distanceTo(t.pos) < r);
    switch (ab.kind) {
      case 'volley': {
        if (c.id === 'seoyeon') for (let i = 0; i < 5; i++) this.loose(c, t, 0.45, i * 0.12);
        else {
          const ts = [...this.host.enemies()].filter((e) => e.alive && !e.removed && e.pos.distanceTo(c.pos) < 32).sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos)).slice(0, 3);
          for (const e of ts) this.loose(c, e, 1);
        }
        break;
      }
      case 'heal':
        this.host.healPlayer(c.id === 'karma' ? 0.33 : 0.2);
        break;
      case 'mark':
        this.loose(c, t, 1, 0, 2);
        break;
      case 'snare':
        this.host.snare(t.pos, 6);
        break;
      case 'crit':
        c.crit = true;
        c.cool = 0;
        break;
      case 'burst':
        for (const e of near(5)) this.loose(c, e, 0.9);
        break;
    }
    this.host.announce(ab.name.toUpperCase(), `${ALLIES[c.id].name}: ${ab.text}`);
  }

  private loose(c: Companion, t: Yaksha, mul = 1, delay = 0, ink?: number): void {
    c.draw = 0;
    c.cool = (1.5 + Math.random() * 0.6) * bondStats(bondLevel(this.bonds[c.id] ?? 0)).interval;
    if (c.crit && mul === 1 && !ink) {
      c.crit = false;
      mul = 3;
    }
    const from = c.pos.clone().setY(c.pos.y + 1.45);
    const aim = t.pos.clone().setY(t.pos.y + 1.3 * t.def.scale);
    const flat = Math.hypot(aim.x - from.x, aim.z - from.z);
    const speed = 55;
    const ang = solveLaunchAngle(flat, aim.y - from.y, speed, ARROW_GRAVITY) ?? 0.05;
    const dir = new THREE.Vector3(aim.x - from.x, 0, aim.z - from.z).normalize();
    const vel = dir.clone().multiplyScalar(Math.cos(ang) * speed).setY(Math.sin(ang) * speed);
    this.host.arrow(from, vel);
    const dmg = Math.round((48 + this.host.level() * 4) * bondStats(bondLevel(this.bonds[c.id] ?? 0)).damage * mul);
    c.flights.push({ e: t, t: delay + flat / (Math.cos(ang) * speed), dmg, dir, ink });
  }

  private summon(id: string): void {
    const look = heroById(id).look;
    const model = new HeroModel(look);
    model.freeze();
    model.addTo(this.group);
    const o = this.host.player();
    const pos = new THREE.Vector3(o.pos.x - 2, 0, o.pos.z - 2);
    pos.y = this.host.groundAt(pos.x, pos.z, o.pos.y + 1);
    this.comp = { id, model, anim: defaultAnimInput((x, z) => this.host.groundAt(x, z, pos.y + 1)), pos, yaw: o.yaw, speed: 0, cool: 1, draw: 0, target: null, flights: [], abilityT: 6, reviveT: 0, crit: false };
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
