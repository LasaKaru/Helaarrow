import * as THREE from 'three';
import { REPEAT, RepeatLog, repeatPay } from '../../shared/balance';
import { disposeTree } from '../render/dispose';
import { MARGIN, terrainHeight, ZoneId } from '../../shared/terrain';
import { GAUNTLET, GAUNTLET_ORDER, gauntletScore } from '../../shared/gauntlet';
import { ZONES } from '../../shared/zones';
import type { BoardId } from '../../shared/challenges';
import type { Yaksha } from '../ai/Yaksha';

export interface GauntletHost {
  readonly authority: boolean;
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  downed(): boolean;
  heal(frac: number): void;
  /** Spawn a Warden that fights with `bossZone`'s moves. */
  spawnWarden(x: number, z: number, bossZone: ZoneId): Yaksha;
  despawn(e: Yaksha): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  submit(board: BoardId, score: number): void;
  audio: { victory(): void; hurt(): void };
}

const KEY = 'helarrow.gauntlet.v1';

/**
 * The Warden Gauntlet (F23). An ink pot at the edge of the Blank Page starts
 * the run: every zone's Warden in turn, with its own moves and phases, a
 * short rest between, scored for the weekly board.
 */
export class Gauntlet {
  readonly group = new THREE.Group();
  private run: { i: number; e: Yaksha | null; rest: number; t: number } | null = null;
  best = 0;

  constructor(private readonly host: GauntletHost) {
    try { this.best = Number(localStorage.getItem(KEY)) || 0; } catch { this.best = 0; }
  }

  /** Where the ink pot stands. */
  static potAt(): [number, number] {
    return [MARGIN.field[0], MARGIN.field[1] - 44];
  }

  private readonly runs = new RepeatLog();

  get active(): boolean {
    return this.run !== null;
  }

  load(zone: ZoneId): void {
    this.stop(null);
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    if (zone !== ZoneId.Margin) return;
    const [x, z] = Gauntlet.potAt(), g = terrainHeight(x, z);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 14), new THREE.MeshToonMaterial({ color: 0x161616 }));
    pot.position.set(x, g + 0.6, z);
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 14), new THREE.MeshBasicMaterial({ color: 0xb5121b }));
    ink.position.set(x, g + 1.22, z);
    this.group.add(pot, ink);
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.run || this.host.zone() !== ZoneId.Margin) return null;
    const [x, z] = Gauntlet.potAt();
    const p = this.host.playerPos();
    if (Math.hypot(p.x - x, p.z - z) > 2.5) return null;
    if (pressed) {
      this.run = { i: -1, e: null, rest: 3, t: 0 };
      this.host.banner('THE WARDEN GAUNTLET', `${GAUNTLET_ORDER.length} Wardens, one after another · your best ${this.best}`);
      return null;
    }
    return `<b>[${key}]</b> Dip your arrow in the red ink: the Warden Gauntlet (best ${this.best})`;
  }

  update(dt: number): void {
    const r = this.run;
    if (!r) return;
    r.t += dt;
    const p = this.host.playerPos();
    const [fx, fz] = MARGIN.field;
    if (this.host.downed()) return this.stop('Banished — the gauntlet is over');
    if (Math.hypot(p.x - fx, p.z - fz) > GAUNTLET.radius + 6 && r.i >= 0) return this.stop('You left the Blank Page — the gauntlet is over');
    if (r.e && r.e.alive) return;
    if (r.e && !r.e.alive) {
      r.e = null;
      if (r.i + 1 >= GAUNTLET_ORDER.length) return this.finish();
      r.rest = GAUNTLET.rest;
      this.host.heal(GAUNTLET.heal);
      this.host.toast(`${ZONES[GAUNTLET_ORDER[r.i]].bossName.split(',')[0]} falls. Breathe — the next is being drawn`);
    }
    r.rest -= dt;
    if (r.rest > 0 || !this.host.authority) return;
    r.i++;
    const zone = GAUNTLET_ORDER[r.i];
    const e = this.host.spawnWarden(fx, fz + 10, zone);
    e.rewardScale = REPEAT.arenaKill;
    e.maxHp *= GAUNTLET.hp;
    e.hp = e.maxHp;
    r.e = e;
    this.host.banner(`${r.i + 1} / ${GAUNTLET_ORDER.length}`, ZONES[zone].bossName);
  }

  private finish(): void {
    const r = this.run!;
    this.end(GAUNTLET_ORDER.length, r.t);
    this.host.audio.victory();
    this.stop(null);
  }

  private end(beaten: number, t: number): void {
    const score = gauntletScore(beaten, t);
    if (score > this.best) {
      this.best = score;
      try { localStorage.setItem(KEY, String(score)); } catch { /* private */ }
    }
    if (score > 0) this.host.submit('gauntlet-weekly', score);
    // The first run of the day pays in full, repeats less (G26).
    const before = this.runs.clear('gauntlet', Date.now());
    this.host.reward(repeatPay(beaten * 80, before), beaten >= GAUNTLET_ORDER.length && before === 0 ? 'mat-ember' : undefined);
    this.host.banner(beaten >= GAUNTLET_ORDER.length ? 'GAUNTLET CLEARED' : `${beaten} WARDENS`, `${score} points · ${Math.round(t)}s`);
  }

  private stop(why: string | null): void {
    const r = this.run;
    if (r?.e?.alive) this.host.despawn(r.e);
    if (r && why) {
      this.end(Math.max(0, r.i), r.t);
      this.host.toast(why);
      this.host.audio.hurt();
    }
    this.run = null;
  }

  /** The boss bar name while a gauntlet Warden is up. */
  bossName(): string | null {
    const r = this.run;
    return r?.e?.alive ? ZONES[GAUNTLET_ORDER[r.i]].bossName.split(',')[0].toUpperCase() : null;
  }

  objective(): string | null {
    const r = this.run;
    if (!r) return null;
    return r.e?.alive ? `Warden Gauntlet · ${r.i + 1}/${GAUNTLET_ORDER.length} · ${Math.floor(r.t)}s` : `Warden Gauntlet · the next Warden in ${Math.ceil(Math.max(0, r.rest))}s`;
  }
}
