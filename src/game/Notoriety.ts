import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { toon } from '../render/Materials';
import { DEFAULT_LOOK } from '../../shared/protocol';
import { NOTORIETY, clampNotoriety, notorietyVis, parseNotoriety, wantedLevel, type WantedLevel } from '../../shared/notoriety';
import { POSE } from '../../shared/emotes';
import type { CityInfo } from '../world/City';
import type { BarkKey } from '../../shared/barks';
import { GUARD_LOOKS } from '../../shared/villains';
import { EnemyKind } from '../../shared/rules';
import type { Yaksha } from '../ai/Yaksha';
import { disposeTree } from '../render/dispose';

const KEY = 'helarrow.notoriety.v1';

export interface NotorietyHost {
  playerPos(): THREE.Vector3;
  city(): CityInfo;
  cityFound(): boolean;
  /** Patrols taken away at each level (noticed, wanted) by the story's choices (D4). */
  patrolCut?(): [number, number];
  shards(): number;
  spend(n: number): boolean;
  toast(text: string): void;
  sound(kind: 'tear' | 'coin' | 'disguise'): void;
  bark(key: BarkKey, pos: THREE.Vector3, speaker: string): void;
  /** Swap the hero's look for the city cloak (true) or back (false). */
  disguise(on: boolean): void;
  hire(n: number, seconds: number): number;
  /** The player is attacking (breaks a disguise). */
  attacking(): boolean;
  /** City Watch patrols (host only): spawn a sentry / remove one. */
  readonly authority: boolean;
  campaign(): boolean;
  spawnPatrol(kind: EnemyKind, x: number, z: number): Yaksha | null;
  despawn(e: Yaksha): void;
  /** City restoration perks: a restocked tailor (free, longer cloaks) and an honest watch (notoriety fades, fewer patrols). */
  restored(id: 'tailor' | 'watch'): boolean;
}

interface Board {
  pos: THREE.Vector3;
  group: THREE.Group;
  poster: THREE.Mesh;
  up: boolean;
}

/**
 * Notoriety (README §8.6): getting spotted, ringing bells and killing in
 * plain sight make you known in a city. Known archers are spotted faster;
 * wanted posters go up on the notice boards. Tear them down or pay the
 * herald in the plaza to lower it, buy a cloak from the tailor's stall, or
 * pay townsfolk to walk with you.
 */
export class Notoriety {
  readonly group = new THREE.Group();
  private values: Record<string, number> = {};
  private boards: Board[] = [];
  private herald: { model: HeroModel; anim: AnimInput; pos: THREE.Vector3; yaw: number; barkT: number } | null = null;
  private tailor: THREE.Vector3 | null = null;
  disguiseT = 0;
  private hold = 0;
  private patrols: Yaksha[] = [];
  private patrolT = 0;
  private readonly posterMat = toon(0xf2e8c8);

  constructor(private readonly host: NotorietyHost) {
    try {
      this.values = parseNotoriety(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.values = {};
    }
  }

  private get key(): string {
    return this.host.city().def.key;
  }

  get value(): number {
    return this.values[this.key] ?? 0;
  }

  get level(): WantedLevel {
    return wantedLevel(this.value);
  }

  get disguised(): boolean {
    return this.disguiseT > 0;
  }

  /** Is the player inside this zone's city? */
  inCity(): boolean {
    const c = this.host.city().def;
    const p = this.host.playerPos();
    return Math.hypot(p.x - c.x, p.z - c.z) < c.r;
  }

  /** Visibility multiplier for sentries (1 outside the city). */
  vis(): number {
    return this.inCity() ? notorietyVis(this.level, this.disguised) : 1;
  }

  add(kind: 'spotted' | 'bell' | 'kill'): void {
    if (!this.inCity() || !this.host.cityFound()) return;
    const before = this.level;
    this.set(this.value + NOTORIETY[kind]);
    if (this.disguised && kind !== 'kill') this.endDisguise('Your disguise is blown!');
    if (this.level > before) this.host.toast(this.level === 2 ? 'You are WANTED in this city' : 'Wanted posters are going up');
  }

  private set(v: number): void {
    this.values[this.key] = clampNotoriety(v);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.values));
    } catch {
      /* ignore */
    }
    this.refreshPosters();
  }

  load(city: CityInfo): void {
    this.clear();
    const c = city.def;
    const RR = Math.round(c.r * 0.58);
    const wood = toon(0x5a3a22);
    // Notice boards on the ring street.
    for (const k of [1, 5, 9, 13]) {
      const a = (k / 16) * Math.PI * 2 + 0.12;
      const x = c.x + Math.sin(a) * (RR + 3.6), z = c.z + Math.cos(a) * (RR + 3.6);
      const g = new THREE.Group();
      g.position.set(x, city.y, z);
      g.rotation.y = a + Math.PI;
      for (const s of [-0.55, 0.55]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), wood);
        leg.position.set(s, 1, 0);
        g.add(leg);
      }
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 0.06), wood);
      board.position.y = 1.55;
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.72), this.posterMat);
      poster.position.set(0, 1.55, 0.04);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), toon(0xb00d1e));
      face.position.set(0, 0.08, 0.002);
      poster.add(face);
      g.add(board, poster);
      this.group.add(g);
      this.boards.push({ pos: new THREE.Vector3(x, city.y, z), group: g, poster, up: false });
    }
    // The herald in the plaza.
    const look = { ...DEFAULT_LOOK, inkReactive: false, top: '#8a1a1a', skirt: '#1a1a2a', legs: '#e8e0d0', cape: '#f2c22e', capeStyle: 'short' as const, hairStyle: 'short' as const, outfit: 'pants' as const, headgear: 'hat' as const, skin: '#e0ac86', hair: '#3a2a1a' };
    const model = new HeroModel(look);
    model.freeze();
    model.rig.socketL.visible = false;
    model.addTo(this.group);
    const hp = new THREE.Vector3(c.x + 6, city.y, c.z - 9);
    model.root.position.copy(hp);
    this.herald = { model, anim: defaultAnimInput(() => city.y), pos: hp, yaw: Math.PI * 0.8, barkT: 4 };
    // The tailor: the first market stall.
    const stall = city.spots.find((s) => s.kind === 'stall');
    this.tailor = stall ? new THREE.Vector3(stall.x, city.y, stall.z) : null;
    this.refreshPosters();
  }

  clear(): void {
    // Free the posters' GPU buffers too (I4: they were left behind on every change of land).
    for (const b of this.boards) {
      this.group.remove(b.group);
      disposeTree(b.group);
    }
    this.boards = [];
    if (this.herald) {
      this.herald.model.removeFrom(this.group);
      this.herald.model.dispose();
      this.herald = null;
    }
    if (this.disguiseT > 0) this.endDisguise(null);
    this.patrols = [];
  }

  /** Watchmen and cultists walk the ring street while you are known here: 2 when noticed, 4 when wanted. */
  private updatePatrols(dt: number): void {
    this.patrolT -= dt;
    if (this.patrolT > 0) return;
    this.patrolT = 2;
    this.patrols = this.patrols.filter((e) => e.alive && !e.removed);
    const c = this.host.city().def;
    const p = this.host.playerPos();
    const near = Math.hypot(p.x - c.x, p.z - c.z) < c.r + 30;
    const cut = this.level > 0 ? this.host.patrolCut?.()[this.level - 1] ?? 0 : 0;
    const want = !this.host.authority || !this.host.campaign() || !near || !this.host.cityFound() ? 0 : Math.max(0, [0, 2, 4][this.level] - (this.host.restored('watch') ? 1 : 0) - cut);
    while (this.patrols.length > want) {
      const e = this.patrols.pop()!;
      if (!e.aware) this.host.despawn(e);
    }
    const RR = Math.round(c.r * 0.58);
    while (this.patrols.length < want) {
      const i = this.patrols.length;
      const dir = i % 2 ? -1 : 1;
      const start = (i / Math.max(1, want)) * Math.PI * 2 + 0.3;
      const route = Array.from({ length: 10 }, (_, k) => {
        const a = start + dir * (k / 10) * Math.PI * 2;
        return new THREE.Vector3(c.x + Math.sin(a) * RR, 0, c.z + Math.cos(a) * RR);
      });
      const kind = i === 3 ? EnemyKind.Brute : i % 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
      const e = this.host.spawnPatrol(kind, route[0].x, route[0].z);
      if (!e) break;
      const gl = GUARD_LOOKS[kind === EnemyKind.Brute ? 'zealot' : kind === EnemyKind.Thrower ? 'watch' : 'cultist'];
      e.setHuman(gl.look, gl.weapon, gl.scale);
      e.route = route;
      e.routeI = 1;
      e.pauseT = 0;
      this.patrols.push(e);
    }
  }

  get patrolCount(): number {
    return this.patrols.length;
  }

  private refreshPosters(): void {
    const want = this.level === 0 ? 0 : this.level === 1 ? 2 : 4;
    this.boards.forEach((b, i) => {
      b.up = i < want;
      b.poster.visible = b.up;
    });
  }

  private endDisguise(msg: string | null): void {
    this.disguiseT = 0;
    this.host.disguise(false);
    if (msg) this.host.toast(msg);
  }

  private fadeT = 0;

  update(dt: number): void {
    this.updatePatrols(dt);
    // An honest watch lets your name fade from the streets.
    if (this.host.restored('watch') && this.value > 0) {
      this.fadeT += dt;
      if (this.fadeT >= 8) {
        this.fadeT = 0;
        this.set(this.value - 1);
      }
    }
    if (this.disguiseT > 0) {
      this.disguiseT -= dt;
      if (this.disguiseT <= 0) this.endDisguise('Your disguise wore off');
      else if (this.host.attacking()) this.endDisguise('Attacking blew your disguise');
    }
    const h = this.herald;
    if (!h) return;
    const p = this.host.playerPos();
    const d = h.pos.distanceTo(p);
    h.barkT -= dt;
    if (this.level > 0 && d < 20 && h.barkT <= 0) {
      h.barkT = 12;
      this.host.bark('herald', h.pos.clone().setY(h.pos.y + 2.1), 'herald');
    }
    if (d < 70) {
      if (d < 8) h.yaw = Math.atan2(p.x - h.pos.x, p.z - h.pos.z);
      h.model.root.rotation.y = h.yaw;
      const a = h.anim;
      a.dt = dt;
      a.emote = this.level > 0 ? POSE.talk : POSE.lean;
      a.emoteT += dt;
      h.model.update(a, new THREE.Vector3(0, 0, 1), false);
    }
  }

  /** Prompts: tear a poster, pay the herald, buy a disguise, hire townsfolk. */
  interact(dt: number, pressed: boolean, holding: boolean, key: string): string | null {
    if (!this.host.cityFound()) return null;
    const p = this.host.playerPos();
    const board = this.boards.find((b) => b.up && b.pos.distanceTo(p) < 2.2);
    if (board) {
      this.hold = holding ? this.hold + dt : 0;
      if (this.hold >= 0.7) {
        this.hold = 0;
        board.up = false;
        board.poster.visible = false;
        this.host.sound('tear');
        this.set(this.value - NOTORIETY.poster);
        this.host.toast('Wanted poster torn down');
        return null;
      }
      return `<b>[${key}]</b> Hold to tear down the wanted poster`;
    }
    if (this.herald && this.herald.pos.distanceTo(p) < 2.6) {
      if (this.value <= 0) return 'The herald has nothing to say about you';
      if (pressed) {
        if (this.host.spend(NOTORIETY.heraldCost)) {
          this.set(this.value - NOTORIETY.herald);
          this.host.sound('coin');
          this.host.toast('The herald forgets your face');
        } else this.host.toast('Not enough shards');
        return null;
      }
      return `<b>[${key}]</b> Bribe the herald to forget you (${NOTORIETY.heraldCost} ◆)`;
    }
    if (this.tailor && this.tailor.distanceTo(p) < 2.6 && !this.disguised) {
      const free = this.host.restored('tailor');
      const cost = free ? 0 : NOTORIETY.disguiseCost;
      if (pressed) {
        if (this.host.spend(cost)) {
          this.disguiseT = NOTORIETY.disguiseTime * (free ? 1.5 : 1);
          this.host.disguise(true);
          this.host.sound('disguise');
          this.host.toast('Disguised — sentries will look past you');
        } else this.host.toast('Not enough shards');
        return null;
      }
      return free ? `<b>[${key}]</b> Take a city cloak as a disguise (free)` : `<b>[${key}]</b> Buy a city cloak as a disguise (${cost} ◆)`;
    }
    return null;
  }

  /** Hire townsfolk (offered by the Game when standing among a few of them). */
  hire(): boolean {
    if (!this.host.spend(NOTORIETY.hireCost)) {
      this.host.toast('Not enough shards');
      return false;
    }
    const n = this.host.hire(NOTORIETY.hireCount, NOTORIETY.hireTime);
    this.host.sound('coin');
    this.host.toast(n > 0 ? `${n} townsfolk will walk with you` : 'Nobody nearby to hire');
    return n > 0;
  }
}
