import * as THREE from 'three';
import { RepeatLog, repeatPay } from '../../shared/balance';
import { EnemyKind } from '../../shared/rules';
import { BOUNTIES, BOUNTY_COOLDOWN, TWIN_WINDOW, boardPos, bountyById, guardsFor, inSync, type BountyDef } from '../../shared/bounties';
import { GUARD_LOOKS } from '../../shared/villains';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import type { GameEvent, PlayerLook } from '../../shared/protocol';
import type { Yaksha } from '../ai/Yaksha';
import type { MapMarker } from '../ui/MapView';
import { disposeTree } from '../render/dispose';

export interface BountyHost {
  readonly authority: boolean;
  playerPos(): THREE.Vector3;
  players(): number;
  /** Spawn a sentry (patrols, must notice you). */
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  despawn(e: Yaksha): void;
  enemy(id: number): Yaksha | undefined;
  exits(): THREE.Vector3[];
  banner(title: string, sub: string): void;
  toast(text: string): void;
  dialog(html: string | null): void;
  reward(xp: number, shards: number): void;
  sound(kind: 'appear' | 'done' | 'fail' | 'down'): void;
  send(e: GameEvent): void;
}

interface Active {
  def: BountyDef;
  /** Host: the live marks; partners look them up by id. */
  marks: (Yaksha | null)[];
  ids: number[];
  guards: Yaksha[];
  down: (number | null)[];
  fleeing: boolean;
  t: number;
}

/** A Red Quill lieutenant: the cultist's robe in a darker red, unmasked so you can tell them apart. */
const MARK_LOOK: PlayerLook = { ...GUARD_LOOKS.cultist.look, top: '#2a0a14', cape: '#e0102f', headgear: 'hood', capeStyle: 'long' };

/**
 * Co-op contracts (README §12.6): the contract board on each city square.
 * The host spawns the marks and their guard, judges the result (two kills
 * inside the window, or a kill before any alarm) and tells the room, so the
 * whole party shares the contract and the reward.
 */
export class Bounties {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private board: THREE.Group | null = null;
  private boardAt = new THREE.Vector3();
  private active: Active | null = null;
  private readonly cooldown = new Map<string, number>();
  /** Clears of each contract today: repeats pay less (G26). */
  private readonly repeats = new RepeatLog();
  private pick = 0;
  private reading: BountyDef | null = null;
  private time = 0;
  private readonly markerMat = new THREE.MeshBasicMaterial({ color: 0xe0102f, depthTest: false, transparent: true });
  private readonly markers: THREE.Mesh[] = [];

  constructor(private readonly host: BountyHost) {
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 4), this.markerMat);
      m.rotation.x = Math.PI;
      m.renderOrder = 5;
      m.visible = false;
      this.group.add(m);
      this.markers.push(m);
    }
  }

  /** Put up the board on this zone's city square. */
  load(zone: ZoneId): void {
    this.clear();
    this.zone = zone;
    const [x, z] = boardPos(zone);
    const y = terrainHeight(x, z);
    this.boardAt.set(x, y, z);
    const g = new THREE.Group();
    const wood = new THREE.MeshToonMaterial({ color: 0x5a3a1e });
    const paper = new THREE.MeshBasicMaterial({ color: 0xf2ead6 });
    const red = new THREE.MeshBasicMaterial({ color: 0xb00d1e });
    for (const sx of [-0.9, 0.9]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12), wood);
      post.position.set(sx, 1.15, 0);
      g.add(post);
    }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2, 1.2, 0.08), wood);
    panel.position.y = 1.6;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.5), wood);
    roof.position.y = 2.3;
    g.add(panel, roof);
    // Two notices with a red quill seal each.
    [-0.45, 0.45].forEach((sx) => {
      const note = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), paper);
      note.position.set(sx, 1.6, 0.05);
      const seal = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), red);
      seal.position.set(sx, 1.3, 0.06);
      g.add(note, seal);
    });
    // Face the middle of the square.
    g.position.copy(this.boardAt);
    g.rotation.y = Math.PI;
    this.group.add(g);
    this.board = g;
  }

  clear(): void {
    if (this.active && this.host.authority) this.finish(false, false, 'The contract was abandoned');
    this.active = null;
    if (this.board) {
      this.group.remove(this.board);
      disposeTree(this.board);
    }
    this.board = null;
    this.zone = null;
    for (const m of this.markers) m.visible = false;
  }

  /** Position of the board (map, tests). */
  get boardPos(): THREE.Vector3 {
    return this.boardAt;
  }

  get activeId(): string | null {
    return this.active?.def.id ?? null;
  }

  private available(): BountyDef[] {
    if (this.zone === null) return [];
    return BOUNTIES[this.zone].filter((b) => (this.cooldown.get(b.id) ?? 0) <= this.time);
  }

  /** E at the board: read the next notice, E again to take it. */
  interact(pressed: boolean, key: string): string | null {
    if (!this.board) return null;
    const p = this.host.playerPos();
    const near = Math.hypot(p.x - this.boardAt.x, p.z - this.boardAt.z) < 3;
    if (!near) {
      if (this.reading) this.host.dialog(null);
      this.reading = null;
      return null;
    }
    if (this.active) return `Contract under way: ${this.active.def.title}`;
    const list = this.available();
    if (!list.length) return 'No new contracts yet — come back later';
    if (this.reading) {
      if (pressed) {
        const def = this.reading;
        this.reading = null;
        this.host.dialog(null);
        this.accept(def);
        return null;
      }
      return `<b>[${key}]</b> Take “${this.reading.title}” · walk away to leave it`;
    }
    if (pressed) {
      const def = list[this.pick++ % list.length];
      this.reading = def;
      const kind = def.kind === 'twin' ? 'Twin Marks — both must fall within a few breaths of each other' : 'Silent Hand — no guard may raise the alarm';
      // Taken again the same day, a contract pays less (G26).
      const before = this.repeats.peek(def.id, Date.now());
      const bonus = def.bonus ? ` · together: +${repeatPay(def.bonus.shards, before)} ◆` : '';
      this.host.dialog(`<div class="dlg-name">${def.title}<span>${kind}</span></div><p>${def.pitch}</p><div class="dlg-reward">Reward: ${repeatPay(def.reward.shards, before)} ◆${bonus} · shared by the whole party</div>`);
      return null;
    }
    return `<b>[${key}]</b> Read the contract board`;
  }

  private accept(def: BountyDef): void {
    if (this.host.authority) this.start(def);
    else {
      this.host.send({ k: 'bounty', s: 'ask', id: def.id });
      this.host.toast('Contract taken — the host is sending word to the marks');
    }
  }

  /** Host: a partner took a contract at the board. */
  ask(id: string): void {
    const def = bountyById(id);
    if (!this.host.authority || !def || this.active || !this.available().includes(def)) return;
    this.start(def);
  }

  private start(def: BountyDef): void {
    const marks: Yaksha[] = [];
    const guards: Yaksha[] = [];
    const n = guardsFor(def.guards, this.host.players());
    for (const m of def.marks) {
      const e = this.host.spawn(def.kind === 'silent' ? EnemyKind.Brute : EnemyKind.Grunt, m.x, m.z);
      if (!e) continue;
      e.setHuman(MARK_LOOK, 'kastane', 1.06);
      if (def.kind === 'silent') {
        e.maxHp *= 0.7;
        e.hp = e.maxHp;
      }
      marks.push(e);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.4;
        const r = 4 + (i % 2) * 2.5;
        const kind = i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
        const g = this.host.spawn(kind, m.x + Math.sin(a) * r, m.z + Math.cos(a) * r);
        if (!g) continue;
        const gl = GUARD_LOOKS[kind === EnemyKind.Thrower ? 'watch' : 'cultist'];
        g.setHuman(gl.look, gl.weapon, gl.scale);
        guards.push(g);
      }
    }
    if (marks.length !== def.marks.length) {
      for (const e of [...marks, ...guards]) this.host.despawn(e);
      return;
    }
    this.begin(def, marks.map((e) => e.id), marks, guards);
    this.host.send({ k: 'bounty', s: 'start', id: def.id, e: marks.map((e) => e.id) });
  }

  private begin(def: BountyDef, ids: number[], marks: (Yaksha | null)[], guards: Yaksha[]): void {
    this.active = { def, ids, marks, guards, down: def.marks.map(() => null), fleeing: false, t: 0 };
    const names = def.marks.map((m) => m.name).join(' and ');
    this.host.banner(def.title.toUpperCase(), def.kind === 'twin' ? `${names} — drop both within ${TWIN_WINDOW} seconds` : `${names} — strike before anyone raises the alarm`);
    this.host.sound('appear');
  }

  update(dt: number): void {
    this.time += dt;
    const a = this.active;
    for (const m of this.markers) m.visible = false;
    if (!a) return;
    a.t += dt;
    // Float a marker over each live mark (partners find them by id).
    a.ids.forEach((id, i) => {
      const e = a.marks[i] ?? this.host.enemy(id);
      if (!a.marks[i] && e && !e.isHuman) e.setHuman(MARK_LOOK, 'kastane', 1.06);
      const mk = this.markers[i];
      if (!mk || !e?.alive) return;
      mk.visible = true;
      mk.position.set(e.pos.x, e.pos.y + 2.9 + Math.sin(this.time * 3 + i) * 0.15, e.pos.z);
      mk.rotation.y += dt * 2;
    });
    if (!this.host.authority) return;
    // Wander off and the marks go home.
    const p = this.host.playerPos();
    const c = a.def.marks[0];
    if (Math.hypot(p.x - c.x, p.z - c.z) > 260) {
      this.finish(false, false, 'You left the city — the marks went to ground');
      return;
    }
    a.marks.forEach((e, i) => {
      if (e && !e.alive && a.down[i] === null) {
        a.down[i] = a.t;
        if (a.down.some((d) => d === null)) {
          this.host.toast(`${a.def.marks[i].name} is down — the other mark has ${TWIN_WINDOW} seconds before they bolt!`);
          this.host.sound('down');
        }
      }
    });
    if (a.def.kind === 'silent') {
      const mark = a.marks[0];
      if (a.down[0] !== null) {
        this.finish(true, false);
        return;
      }
      if (mark && (mark.aware || a.guards.some((g) => g.alive && g.aware))) {
        this.host.despawn(mark);
        this.finish(false, false, `The alarm was raised — ${a.def.marks[0].name} slipped away`);
      }
      return;
    }
    // Twin Marks.
    if (a.down.every((d) => d !== null)) {
      this.finish(true, inSync(a.down[0], a.down[1]));
      return;
    }
    const first = a.down.find((d) => d !== null);
    if (first !== undefined && first !== null && a.t - first > TWIN_WINDOW && !a.fleeing) {
      a.fleeing = true;
      const i = a.down.findIndex((d) => d === null);
      const e = a.marks[i];
      if (e?.alive) {
        let best = this.host.exits()[0];
        for (const x of this.host.exits()) if (x.distanceTo(e.pos) < best.distanceTo(e.pos)) best = x;
        e.fleeTo = best.clone();
        e.aware = true;
        this.host.toast(`${a.def.marks[i].name} is running for the gate — stop them!`);
      }
    }
    const runner = a.marks.find((e) => e?.alive && e.escaped);
    if (runner) {
      this.host.despawn(runner);
      this.finish(false, false, 'The second mark reached the gate and escaped');
    }
  }

  /** Host: end the contract and tell the room. */
  private finish(ok: boolean, sync: boolean, why = ''): void {
    const a = this.active;
    if (!a) return;
    this.host.send({ k: 'bounty', s: ok ? 'done' : 'fail', id: a.def.id, b: sync });
    this.end(a.def, ok, sync, why);
  }

  private end(def: BountyDef, ok: boolean, sync: boolean, why: string): void {
    this.active = null;
    for (const m of this.markers) m.visible = false;
    if (ok) {
      this.cooldown.set(def.id, this.time + BOUNTY_COOLDOWN);
      const before = this.repeats.clear(def.id, Date.now());
      const xp = repeatPay(def.reward.xp + (sync && def.bonus ? def.bonus.xp : 0), before);
      const shards = repeatPay(def.reward.shards + (sync && def.bonus ? def.bonus.shards : 0), before);
      this.host.reward(xp, shards);
      this.host.banner('CONTRACT FULFILLED', `${def.title}${sync ? ' · together!' : ''} · +${shards} ◆`);
      this.host.sound('done');
    } else {
      this.host.banner('CONTRACT FAILED', why || def.title);
      this.host.sound('fail');
    }
  }

  /** Partners: the host's word on a contract. */
  remote(e: Extract<GameEvent, { k: 'bounty' }>): void {
    const def = bountyById(e.id);
    if (!def) return;
    if (e.s === 'start' && e.e) this.begin(def, e.e, e.e.map(() => null), []);
    else if (e.s === 'done' || e.s === 'fail') this.end(def, e.s === 'done', !!e.b, e.s === 'fail' ? 'The marks got away' : '');
  }

  /** HUD objective while a contract runs. */
  objective(): string | null {
    const a = this.active;
    if (!a) return null;
    if (a.def.kind === 'silent') return `${a.def.title}: take ${a.def.marks[0].name} before the alarm`;
    const first = a.down.find((d) => d !== null);
    if (first !== undefined && first !== null && !a.fleeing) return `${a.def.title}: one down — ${Math.max(0, Math.ceil(TWIN_WINDOW - (a.t - first)))} s for the other!`;
    return `${a.def.title}: drop ${a.def.marks.map((m) => m.name).join(' and ')} together`;
  }

  mapMarkers(): MapMarker[] {
    const out: MapMarker[] = [];
    if (this.board) out.push({ kind: 'giver', x: this.boardAt.x, z: this.boardAt.z, label: 'Contract board' });
    const a = this.active;
    if (a) a.ids.forEach((id, i) => {
      const e = a.marks[i] ?? this.host.enemy(id);
      if (e?.alive) out.push({ kind: 'target', x: e.pos.x, z: e.pos.z, label: a.def.marks[i].name });
    });
    return out;
  }
}
