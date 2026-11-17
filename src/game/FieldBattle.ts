import type { MapMarker } from '../ui/MapView';
import * as THREE from 'three';
import { toon } from '../render/Materials';
import { EnemyKind } from '../../shared/rules';
import { fortColour } from '../../shared/forts';
import type { FactionId, HumanRole } from '../../shared/factions';
import type { ZoneId } from '../../shared/terrain';
import {
  BATTLE, armySize, battleOutcome, battlePurse, battleWarlord, enemyHost, enemyOrder, fieldPoint, hostSize, morale, parseBattles, roleKind, standards, theirLine, yourLine,
  type BattlePhase, type EnemyOrder, type FieldSpot,
} from '../../shared/fieldbattle';
import type { Yaksha } from '../ai/Yaksha';

export interface FieldBattleHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  playerDown(): boolean;
  playerHealth01(): number;
  /** The hero's level and the land's goodwill toward you (it decides how many march with you). */
  level(): number;
  reputation(): number;
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  dress(e: Yaksha, faction: FactionId, role: HumanRole): void;
  sentry(e: Yaksha): void;
  alarm(e: Yaksha): void;
  rout(e: Yaksha): void;
  despawn(e: Yaksha): void;
  /** Your army: muster in line, its orders, and how many still stand. */
  muster(rally: THREE.Vector3, enemy: THREE.Vector3, from: THREE.Vector3, n: number, line: { x: number; z: number; yaw: number }[]): void;
  standDown(won: boolean): void;
  army(): { able: number; total: number };
  banner(title: string, sub: string): void;
  toast(text: string): void;
  sound(kind: 'horn' | 'drum' | 'won' | 'lost'): void;
  reward(coins: number, xp: number, reputation: number): void;
  setHud(s: BattleHud | null): void;
  /** Can a battle start now (no other activity, single player)? */
  free(): boolean;
}

export interface BattleHud {
  you: { name: string; morale: number; able: number; total: number };
  foe: { name: string; morale: number; able: number; total: number; commander: number };
  order: EnemyOrder;
  phase: BattlePhase;
  deployIn: number;
}

const KEY = 'helarrow.battles.v1';
const ORDER_RANK: EnemyOrder[] = ['form', 'volley', 'advance', 'all-in'];

/**
 * Field battles (W5): the land's warlord keeps a host in the field. Raise
 * your standard at the near end and your army forms two ranks behind you
 * while his forms up across the field; then he gives his orders (loose,
 * advance, wade in himself) and you give yours (hold, charge, volley).
 * Break his host's morale or bring him down and they rout; if your line
 * breaks, or you fall, the field is his.
 */
export class FieldBattle {
  readonly group = new THREE.Group();
  phase: BattlePhase = 'idle';
  private zone: ZoneId | null = null;
  private field: FieldSpot | null = null;
  private foes: Yaksha[] = [];
  private commander: Yaksha | null = null;
  private t = 0;
  private order: EnemyOrder = 'form';
  private endT = 0;
  private retryAt = 0;
  private clock = 0;
  private won: ZoneId[] = [];
  private cloths: THREE.Mesh[] = [];
  /** Last morale reading of each side (tests and the HUD). */
  foeMorale = 100;
  yourMorale = 100;

  constructor(private readonly host: FieldBattleHost) {
    this.group.name = 'fieldbattle';
    try {
      this.won = parseBattles(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    } catch {
      this.won = [];
    }
  }

  get active(): boolean {
    return this.phase === 'deploy' || this.phase === 'fight';
  }

  /** Lands whose field you have won. */
  get fieldsWon(): readonly ZoneId[] {
    return this.won;
  }

  /** The field and the standards (map, tests). */
  get spot(): FieldSpot | null {
    return this.field;
  }

  get enemyCommander(): Yaksha | null {
    return this.commander;
  }

  get enemies(): readonly Yaksha[] {
    return this.foes;
  }

  get enemyOrders(): EnemyOrder {
    return this.order;
  }

  /** A new land: its field (if it has one) and the two standards on it. */
  load(zone: ZoneId, field: FieldSpot | null): void {
    this.abandon();
    this.clearProps();
    this.zone = zone;
    this.field = field;
    const w = battleWarlord(zone);
    if (!field || !w) return;
    const st = standards(field);
    this.cloths = [this.standard(st.yours.x, st.yours.z, 0x1e3bd6, field.yaw), this.standard(st.theirs.x, st.theirs.z, new THREE.Color(fortColour(zone)).getHex(), field.yaw + Math.PI)];
  }

  private standard(x: number, z: number, colour: number, yaw: number): THREE.Mesh {
    const y = this.host.groundAt(x, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6.5, 8), toon(0x5a4030));
    pole.position.set(x, y + 3.25, z);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), toon(0x5a4030));
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 2.9, 0);
    pole.add(bar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 6), toon(0xd8b040));
    tip.position.set(0, 3.45, 0);
    pole.add(tip);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.6, 6, 6), toon(colour, { side: THREE.DoubleSide }));
    cloth.position.set(0, 1.55, 0.02);
    pole.add(cloth);
    pole.rotation.y = yaw + Math.PI / 2;
    const base = cloth.geometry.attributes.position.array.slice() as Float32Array;
    cloth.userData.base = base;
    this.group.add(pole);
    return cloth;
  }

  private clearProps(): void {
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    }
    this.cloths = [];
  }

  /** The prompt at your standard, and raising it. Returns the prompt text, or null when not at the standard. */
  prompt(interact: boolean, keyLabel: string): string | null {
    if (!this.field || this.phase !== 'idle' || this.zone === null) return null;
    const st = standards(this.field).yours, p = this.host.playerPos();
    if (Math.hypot(p.x - st.x, p.z - st.z) > BATTLE.standard) return null;
    const w = battleWarlord(this.zone)!;
    if (this.clock < this.retryAt) return 'The army is not ready to march again yet';
    if (!this.host.free()) return null;
    if (interact) this.start();
    return `<b>[${keyLabel}]</b> Raise the standard — call your army to battle · ${w.name}`;
  }

  /** Raise the standard: both armies form up. */
  start(): boolean {
    if (!this.field || this.zone === null || this.active) return false;
    const w = battleWarlord(this.zone);
    if (!w) return false;
    const f = this.field;
    const roles = enemyHost(w.faction, hostSize(this.host.level()), this.zone * 97 + this.won.length * 13 + Math.floor(this.clock));
    const line = theirLine(f, roles);
    this.foes = [];
    roles.forEach((role, i) => {
      const at = line.places[i];
      const e = this.host.spawn(roleKind(role), at.x, at.z);
      if (!e) return;
      this.host.dress(e, w.faction, role);
      this.host.sentry(e);
      e.yaw = at.yaw;
      this.foes.push(e);
    });
    const c = this.host.spawn(EnemyKind.Brute, line.commander.x, line.commander.z);
    if (c) {
      this.host.dress(c, w.faction, 'captain');
      this.host.sentry(c);
      c.maxHp *= BATTLE.commanderHp;
      c.hp = c.maxHp;
      c.warlord = true;
      c.noTakedown = true;
      c.yaw = line.commander.yaw;
    }
    this.commander = c;
    const n = armySize(this.host.reputation());
    const mine = yourLine(f, n);
    const mid = fieldPoint(f, -BATTLE.apart / 2, 0), theirs = fieldPoint(f, BATTLE.apart / 2, 0), from = fieldPoint(f, -BATTLE.apart / 2 - 40, 0);
    this.host.muster(new THREE.Vector3(mid.x, this.host.groundAt(mid.x, mid.z), mid.z), new THREE.Vector3(theirs.x, 0, theirs.z), new THREE.Vector3(from.x, 0, from.z), n, mine);
    this.phase = 'deploy';
    this.t = 0;
    this.order = 'form';
    this.foeMorale = this.yourMorale = 100;
    this.host.sound('horn');
    this.host.banner(`${w.name}`, `${w.title} · ${this.foes.length + 1} against your ${n}`);
    this.host.toast('Form up — they are watching you');
    return true;
  }

  /** Called off: leaving the land or the game. Nothing is won or lost; the host simply goes. */
  abandon(): void {
    if (this.phase === 'idle') return;
    for (const e of this.foes) if (e.alive && !e.removed) this.host.despawn(e);
    if (this.commander && this.commander.alive && !this.commander.removed) this.host.despawn(this.commander);
    if (this.active) this.host.standDown(false);
    this.foes = [];
    this.commander = null;
    this.phase = 'idle';
    this.host.setHud(null);
  }

  update(dt: number, time: number): void {
    this.clock += dt;
    // The standards stir in the wind.
    for (const cl of this.cloths) {
      const pos = cl.geometry.attributes.position as THREE.BufferAttribute, base = cl.userData.base as Float32Array;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], k = (x + 1) / 2;
        pos.setZ(i, Math.sin(time * 3 + x * 2.2 + y) * 0.16 * k);
      }
      pos.needsUpdate = true;
    }
    if (this.phase === 'idle' || !this.field || this.zone === null) return;
    if (this.phase === 'won' || this.phase === 'lost') {
      this.endT -= dt;
      if (this.endT <= 0) {
        for (const e of this.foes) if (e.alive && !e.removed) this.host.despawn(e);
        if (this.commander && this.commander.alive && !this.commander.removed) this.host.despawn(this.commander);
        this.foes = [];
        this.commander = null;
        this.phase = 'idle';
        this.host.setHud(null);
      }
      return;
    }
    this.t += dt;
    const w = battleWarlord(this.zone)!;
    // His host: who still stands (a routed or yielded man is out of the fight), and his own health.
    const standing = this.foes.filter((e) => e.alive && !e.removed && !e.routed).length;
    const cmd = this.commander, cmdHp = cmd && cmd.alive && !cmd.removed ? cmd.hp01 : 0;
    this.foeMorale = morale(standing, this.foes.length, cmdHp);
    const army = this.host.army();
    this.yourMorale = morale(army.able, army.total, this.host.playerDown() ? 0 : this.host.playerHealth01());
    if (this.phase === 'deploy' && this.t >= BATTLE.deploy) this.phase = 'fight';
    // His orders.
    const o = enemyOrder(this.t, this.foeMorale);
    if (o !== this.order) {
      const rank = (r: EnemyOrder): number => ORDER_RANK.indexOf(r);
      // Orders only go forward (a host that has charged does not form up again).
      if (rank(o) > rank(this.order)) {
        const was = this.order;
        this.order = o;
        if (rank(o) >= 1 && rank(was) < 1) {
          for (const e of this.foes) if (e.alive && e.def.kind === EnemyKind.Thrower) this.host.alarm(e);
          this.host.sound('drum');
          this.host.toast('They loose!');
        }
        if (rank(o) >= 2 && rank(was) < 2) {
          for (const e of this.foes) if (e.alive) this.host.alarm(e);
          this.host.sound('horn');
          this.host.toast('They advance!');
        }
        if (o === 'all-in' && cmd && cmd.alive) {
          this.host.alarm(cmd);
          this.host.sound('drum');
          this.host.toast(`${w.name}: He rides in himself!`);
        }
      }
    }
    const p = this.host.playerPos();
    const left = Math.hypot(p.x - this.field.x, p.z - this.field.z) > BATTLE.leave;
    const out = battleOutcome({ commanderDown: !!cmd && (!cmd.alive || cmd.removed), foeMorale: this.foeMorale, yourMorale: this.yourMorale, youDown: this.host.playerDown(), left });
    this.host.setHud({
      you: { name: 'Your army', morale: this.yourMorale, able: army.able, total: army.total },
      foe: { name: w.name, morale: this.foeMorale, able: standing, total: this.foes.length, commander: cmdHp },
      order: this.order,
      phase: this.phase,
      deployIn: Math.max(0, BATTLE.deploy - this.t),
    });
    if (out === 'won') this.finish(true);
    else if (out === 'lost') this.finish(false, left);
  }

  private finish(won: boolean, left = false): void {
    const w = battleWarlord(this.zone!)!;
    this.phase = won ? 'won' : 'lost';
    this.endT = won ? BATTLE.routFor : BATTLE.clearAfter;
    this.host.standDown(won);
    if (won) {
      // The host breaks and runs, the warlord with it if he still stands.
      for (const e of this.foes) if (e.alive && !e.removed) this.host.rout(e);
      if (this.commander && this.commander.alive && !this.commander.removed) this.host.rout(this.commander);
      this.host.sound('won');
      this.host.banner('The field is won', `${w.name} · His host routs!`);
      this.host.reward(battlePurse(this.foes.length), BATTLE.reward.xp, BATTLE.reward.reputation);
      if (!this.won.includes(this.zone!)) {
        this.won.push(this.zone!);
        try {
          localStorage.setItem(KEY, JSON.stringify(this.won));
        } catch {
          // Storage may be off (private windows); the win still counts this session.
        }
      }
    } else {
      // His host holds the field a moment, then marches back to its camp.
      for (const e of this.foes) if (e.alive && !e.removed) this.host.sentry(e);
      if (this.commander && this.commander.alive && !this.commander.removed) this.host.sentry(this.commander);
      this.host.sound('lost');
      this.host.banner('The battle is lost', left ? 'You left the field' : 'Your line breaks');
      this.retryAt = this.clock + BATTLE.retry;
    }
    this.host.setHud(null);
  }

  /** On the map: your standard at the near end of the field, red until the field is won here. */
  markers(): MapMarker[] {
    if (!this.field || this.zone === null || !battleWarlord(this.zone)) return [];
    const st = standards(this.field).yours;
    return [{ kind: this.won.includes(this.zone) ? 'camp-blue' : 'camp-red', x: st.x, z: st.z, label: `⚔ ${battleWarlord(this.zone)!.name}` }];
  }

  /** Forget the wins (tests). */
  reset(): void {
    this.won = [];
    this.retryAt = 0;
  }

  dispose(): void {
    this.abandon();
    this.clearProps();
  }
}
