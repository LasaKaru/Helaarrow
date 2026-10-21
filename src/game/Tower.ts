import * as THREE from 'three';
import { REPEAT } from '../../shared/balance';
import { disposeTree } from '../render/dispose';
import { terrainHeight, ZoneId } from '../../shared/terrain';
import { TOWER, floorScore, towerBoons, towerFloor, type TowerFloor } from '../../shared/tower';
import { CURSES, curseEffects, scoreMultiplier, type BoonDef, type CurseDef } from '../../shared/modifiers';
import { weekIndex, type BoardId } from '../../shared/challenges';
import { EnemyKind } from '../../shared/rules';
import { ZONES } from '../../shared/zones';
import type { Yaksha } from '../ai/Yaksha';

export interface TowerHost {
  readonly authority: boolean;
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  downed(): boolean;
  heal(frac: number): void;
  clock(): number;
  spawn(kind: EnemyKind, x: number, z: number): Yaksha;
  /** Spawn a Warden that fights with `bossZone`'s moves. */
  spawnWarden(x: number, z: number, bossZone: ZoneId): Yaksha;
  despawn(e: Yaksha): void;
  /** Offer three boons (with the curse that just fell, if any); `pick` runs on the choice. */
  offer(curse: CurseDef | null, title: string, choices: BoonDef[], multiplier: number, pick: (b: BoonDef) => void): void;
  /** The run's boons or curses changed: recompute the player's stats. */
  changed(): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  submit(board: BoardId, score: number): void;
  audio: { victory(): void; hurt(): void; horn(): void };
}

const KEY = 'helarrow.tower.v1';

interface Run {
  week: number;
  floor: TowerFloor;
  foes: Yaksha[];
  boons: string[];
  curses: string[];
  /** Seconds of rest before the next floor; -1 while a boon is being chosen. */
  rest: number;
  t: number;
  floorT: number;
  score: number;
}

/**
 * The Ink Tower (F24). An ink stone at the foot of the Unwritten Tower starts
 * a climb: floor after floor of Yakshas, a weekly-seeded curse every other
 * floor, a boon after each, and a Warden every fifth. Highest score this week
 * goes on the board.
 */
export class Tower {
  readonly group = new THREE.Group();
  private run: Run | null = null;
  private bestWeek = -1;
  private bestScore = 0;
  /** Floor rings: one more is inked round the arena per floor cleared. */
  private rings: THREE.Mesh[] = [];

  constructor(private readonly host: TowerHost) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (raw && typeof raw.week === 'number') {
        this.bestWeek = raw.week;
        this.bestScore = Number(raw.score) || 0;
      }
    } catch { /* fresh */ }
  }

  /** This week's best (0 once the week has turned). */
  get best(): number {
    return this.bestWeek === weekIndex(this.host.clock()) ? this.bestScore : 0;
  }

  get active(): boolean {
    return this.run !== null;
  }

  /** Boons and curses of the climb in progress (empty when not climbing). */
  get boons(): readonly string[] {
    return this.run?.boons ?? [];
  }

  get curses(): readonly string[] {
    return this.run?.curses ?? [];
  }

  /** Where the ink stone stands: at the south edge of the arena. */
  static stoneAt(): [number, number] {
    return [TOWER.at[0], TOWER.at[1] - TOWER.radius + 4];
  }

  load(zone: ZoneId): void {
    this.stop(null);
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    this.rings = [];
    if (zone !== ZoneId.Margin) return;
    const [x, z] = Tower.stoneAt(), g = terrainHeight(x, z);
    const ink = new THREE.MeshToonMaterial({ color: 0x161616 });
    const stone = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1), ink);
    stone.position.set(x, g + 0.25, z);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), new THREE.MeshBasicMaterial({ color: 0x1e3bd6 }));
    well.position.set(x, g + 0.52, z);
    this.group.add(stone, well);
    // The arena's outline brushed on the paper, and ten faint floor rings waiting to be inked.
    const [cx, cz] = TOWER.at, cg = terrainHeight(cx, cz);
    const edge = new THREE.Mesh(new THREE.RingGeometry(TOWER.radius - 0.5, TOWER.radius, 96), new THREE.MeshBasicMaterial({ color: 0x161616, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(cx, cg + 1.1, cz);
    this.group.add(edge);
    for (let i = 0; i < 10; i++) {
      const r = 4 + i * 2.6;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.25, 64), new THREE.MeshBasicMaterial({ color: 0x1e3bd6, transparent: true, opacity: 0, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cx, cg + 1.12, cz);
      this.rings.push(ring);
      this.group.add(ring);
    }
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.run || this.host.zone() !== ZoneId.Margin) return null;
    const [x, z] = Tower.stoneAt();
    const p = this.host.playerPos();
    if (Math.hypot(p.x - x, p.z - z) > 2.5) return null;
    if (pressed) {
      this.start();
      return null;
    }
    return `<b>[${key}]</b> Wet your brush at the ink stone: climb the Ink Tower (this week's best ${this.best})`;
  }

  private start(): void {
    const week = weekIndex(this.host.clock());
    this.run = { week, floor: towerFloor(week, 1), foes: [], boons: [], curses: [], rest: 3, t: 0, floorT: 0, score: 0 };
    for (const r of this.rings) (r.material as THREE.MeshBasicMaterial).opacity = 0;
    this.host.banner('THE INK TOWER', `Week ${week} · every other floor a curse, every floor a boon · best ${this.best}`);
    this.host.changed();
  }

  update(dt: number): void {
    const r = this.run;
    if (!r) return;
    r.t += dt;
    const p = this.host.playerPos();
    const [cx, cz] = TOWER.at;
    if (this.host.downed()) return this.stop('Banished — your climb ends here');
    if (Math.hypot(p.x - cx, p.z - cz) > TOWER.radius + 8) return this.stop('You stepped out of the ink ring — your climb ends here');
    if (r.foes.length) {
      r.floorT += dt;
      if (r.foes.some((e) => e.alive)) return;
      r.foes = [];
      this.cleared();
      return;
    }
    if (r.rest < 0) return;
    r.rest -= dt;
    if (r.rest > 0 || !this.host.authority) return;
    this.draw();
  }

  /** Draw the current floor's wave round the arena edge. */
  private draw(): void {
    const r = this.run!;
    const f = r.floor;
    if (f.curse && !r.curses.includes(f.curse)) {
      r.curses.push(f.curse);
      const c = CURSES.find((d) => d.id === f.curse);
      if (c) this.host.banner(`FLOOR ${f.floor} · ${c.name.toUpperCase()}`, `${c.icon} ${c.text} · score ×${scoreMultiplier(r.curses).toFixed(2)}`);
      this.host.audio.horn();
      this.host.changed();
    } else {
      this.host.banner(`FLOOR ${f.floor}`, f.warden !== null ? `A Warden waits: ${ZONES[f.warden].bossName}` : 'The Scribe draws another floor');
    }
    const fx = curseEffects(r.curses);
    const [cx, cz] = TOWER.at;
    const kinds: EnemyKind[] = [];
    for (let i = 0; i < Math.round(f.grunts * fx.count); i++) kinds.push(EnemyKind.Grunt);
    for (let i = 0; i < f.brutes + fx.extraBrutes; i++) kinds.push(EnemyKind.Brute);
    for (let i = 0; i < f.throwers; i++) kinds.push(EnemyKind.Thrower);
    const p = this.host.playerPos();
    // Spawn on the far side of the ring from the player, spread over half the circle.
    const away = Math.atan2(cz - p.z, cx - p.x);
    kinds.forEach((k, i) => {
      const a = away + (i / Math.max(1, kinds.length - 1) - 0.5) * Math.PI;
      const d = TOWER.radius - 4;
      const e = this.host.spawn(k, cx + Math.cos(a) * d, cz + Math.sin(a) * d);
      e.rewardScale = REPEAT.arenaKill;
      r.foes.push(e);
    });
    if (f.warden !== null) {
      const w = this.host.spawnWarden(cx + Math.cos(away) * 12, cz + Math.sin(away) * 12, f.warden);
      w.rewardScale = REPEAT.arenaKill;
      w.maxHp *= 0.5 + f.floor * 0.04;
      w.hp = w.maxHp;
      r.foes.push(w);
    }
    r.floorT = 0;
  }

  private cleared(): void {
    const r = this.run!;
    const n = r.floor.floor;
    const pts = floorScore(n, r.curses, r.floorT);
    r.score += pts;
    const ring = this.rings[(n - 1) % this.rings.length];
    if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = 0.8;
    this.host.heal(TOWER.heal);
    this.host.reward(20 + n * 6, n % 5 === 0 ? 'mat-ember' : undefined);
    this.host.toast(`Floor ${n} cleared · +${pts} (${r.score})`);
    r.floor = towerFloor(r.week, n + 1);
    r.rest = -1;
    const choices = towerBoons(r.week, n, r.boons);
    const next = r.floor.curse ? CURSES.find((c) => c.id === r.floor.curse) ?? null : null;
    this.host.offer(next, `Floor ${n} cleared`, choices, scoreMultiplier(next ? [...r.curses, next.id] : r.curses), (b) => {
      if (this.run !== r) return;
      r.boons.push(b.id);
      r.rest = TOWER.rest;
      this.host.changed();
      if (b.id === 'vigor') this.host.heal(1);
      this.host.toast(`${b.icon} ${b.name}: ${b.text}`);
    });
  }

  private end(r: Run): void {
    const week = weekIndex(this.host.clock());
    const floors = r.floor.floor - 1;
    if (r.score > this.best) {
      this.bestWeek = week;
      this.bestScore = r.score;
      try { localStorage.setItem(KEY, JSON.stringify({ week, score: r.score })); } catch { /* private */ }
    }
    if (r.score > 0) this.host.submit('tower-weekly', r.score);
    if (floors >= 10) this.host.audio.victory();
    this.host.banner(`${floors} FLOOR${floors === 1 ? '' : 'S'}`, `${r.score} points · ${Math.round(r.t)}s · this week's best ${this.best}`);
  }

  private stop(why: string | null): void {
    const r = this.run;
    if (!r) return;
    for (const e of r.foes) if (e.alive) this.host.despawn(e);
    this.run = null;
    if (why) {
      this.end(r);
      this.host.toast(why);
      this.host.audio.hurt();
    }
    this.host.changed();
  }

  /** The boss bar name while a tower Warden is up. */
  bossName(): string | null {
    const r = this.run;
    const w = r?.floor.warden;
    return r && w !== null && w !== undefined && r.foes.some((e) => e.alive && e.kind === EnemyKind.Warden) ? `${ZONES[w].bossName.split(',')[0].toUpperCase()} · FLOOR ${r.floor.floor}` : null;
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    if (r.foes.length) return `Ink Tower · floor ${r.floor.floor} · ${r.foes.filter((e) => e.alive).length} left · ${r.score} pts`;
    if (r.rest < 0) return `Ink Tower · choose a boon`;
    return `Ink Tower · floor ${r.floor.floor} in ${Math.ceil(Math.max(0, r.rest))}s · ${r.score} pts`;
  }
}
