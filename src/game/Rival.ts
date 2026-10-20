import * as THREE from 'three';
import { RIVAL, RIVAL_LINES, RIVAL_TRAITS, newRival, parseRival, rivalBeaten, rivalStats, rivalWon, type RivalState } from '../../shared/rival';
import type { Yaksha } from '../ai/Yaksha';

export interface RivalHost {
  /** Solo campaign play, in the open, at a high enough level. */
  active(): boolean;
  /** Something else has the player's attention (a mission, contest, cutscene, city). */
  busy(): boolean;
  playerPos(): THREE.Vector3;
  downed(): boolean;
  /** A clear spot near (x, z). */
  freeSpot(x: number, z: number): [number, number];
  spawnRival(x: number, z: number, s: RivalState): Yaksha;
  spawnEscort(x: number, z: number): Yaksha;
  despawn(e: Yaksha): void;
  /** What last struck this enemy: an arrow or a blade (null if nothing yet). */
  lastBy(id: number): 'arrow' | 'blade' | null;
  banner(title: string, sub: string): void;
  /** A spoken line from Akane (subtitle and voice). */
  say(text: string, at: THREE.Vector3): void;
  smoke(at: THREE.Vector3): void;
  reward(shards: number, item?: string): void;
  stat(losses: number): void;
}

const KEY = 'helarrow.rival.v1';

interface Fight {
  e: Yaksha;
  escorts: Yaksha[];
  final: boolean;
  by: 'arrow' | 'blade';
  t: number;
}

/**
 * The rival archer (F31): Akane ambushes you every so often in the open
 * world, fights from range, falls back when hurt and comes back stronger,
 * adapted to how you beat her, until the final duel at rank 5.
 */
export class Rival {
  state: RivalState = newRival();
  private timer = RIVAL.firstAfter * 60;
  private fight: Fight | null = null;
  private pick = 0;

  constructor(private readonly host: RivalHost) {
    try {
      this.state = parseRival(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.state = newRival();
    }
  }

  get active(): boolean {
    return this.fight !== null;
  }

  /** Story choice (F34): offered a brush, Akane stops hunting you. */
  makePeace(): void {
    if (this.fight) this.end(null);
    this.state = { ...this.state, done: true };
    this.save();
  }

  /** Story choice (F34): challenged, Akane comes for the final duel soon. */
  callDuel(): void {
    if (this.state.done) return;
    this.state = { ...this.state, rank: RIVAL.maxRank };
    this.timer = 60;
    this.save();
  }

  /** Is this enemy Akane (or one of her escorts)? */
  owns(id: number): boolean {
    const f = this.fight;
    return !!f && (f.e.id === id || f.escorts.some((x) => x.id === id));
  }

  update(dt: number): void {
    const f = this.fight;
    if (this.state.done) return;
    if (!this.host.active()) {
      if (f) this.end(null);
      return;
    }
    if (!f) {
      if (this.host.busy()) return;
      this.timer -= dt;
      if (this.timer <= 0) this.ambush();
      return;
    }
    f.t += dt;
    f.by = this.host.lastBy(f.e.id) ?? f.by;
    const p = this.host.playerPos();
    if (this.host.downed()) return this.end('won');
    if (!f.e.alive) return this.end('beaten');
    if (!f.final && f.e.hp01 < RIVAL.retreatAt) return this.end('beaten');
    if (f.e.pos.distanceTo(p) > RIVAL.leash) return this.end(null);
  }

  /** Akane finds you: a red arrow at your feet and she steps out on a rise. */
  ambush(): void {
    if (this.fight || this.state.done) return;
    const p = this.host.playerPos();
    const a = Math.random() * Math.PI * 2;
    const [x, z] = this.host.freeSpot(p.x + Math.cos(a) * 30, p.z + Math.sin(a) * 30);
    const e = this.host.spawnRival(x, z, this.state);
    const s = rivalStats(this.state);
    const escorts: Yaksha[] = [];
    for (let i = 0; i < s.escorts; i++) {
      const b = a + (i - (s.escorts - 1) / 2) * 0.5;
      const [ex, ez] = this.host.freeSpot(p.x + Math.cos(b) * 22, p.z + Math.sin(b) * 22);
      escorts.push(this.host.spawnEscort(ex, ez));
    }
    const final = this.state.rank >= RIVAL.maxRank;
    this.fight = { e, escorts, final, by: 'arrow', t: 0 };
    const traits = this.state.traits.map((t) => RIVAL_TRAITS[t].name).join(', ');
    this.host.banner(final ? `${RIVAL.name.toUpperCase()} · THE FINAL DUEL` : `${RIVAL.name.toUpperCase()} · ${RIVAL.title.toUpperCase()}`, `Rank ${this.state.rank}${traits ? ` · ${traits}` : ''} · she has downed you ${this.state.wins}×, you have driven her off ${this.state.losses}×`);
    this.host.say(final ? RIVAL_LINES.final : RIVAL_LINES.ambush[this.pick++ % RIVAL_LINES.ambush.length], e.pos);
  }

  private end(outcome: 'won' | 'beaten' | null): void {
    const f = this.fight!;
    this.fight = null;
    this.timer = (RIVAL.every[0] + Math.random() * (RIVAL.every[1] - RIVAL.every[0])) * 60;
    const at = f.e.pos.clone();
    if (f.e.alive) {
      this.host.smoke(at);
      this.host.despawn(f.e);
    }
    for (const x of f.escorts) if (x.alive) this.host.despawn(x);
    if (outcome === 'won') {
      this.state = rivalWon(this.state);
      this.host.say(RIVAL_LINES.win[this.state.wins % RIVAL_LINES.win.length], at);
    } else if (outcome === 'beaten') {
      const rank = this.state.rank;
      this.state = rivalBeaten(this.state, f.by);
      this.host.stat(this.state.losses);
      if (this.state.done) {
        this.host.say(RIVAL_LINES.done, at);
        this.host.banner('THE VERMILION ARROW FALLS', `${RIVAL.name} breaks her bow and walks away from the Red Quill`);
        this.host.reward(1500, 'mat-ember');
      } else {
        this.host.say(RIVAL_LINES.retreat[this.state.losses % RIVAL_LINES.retreat.length], at);
        const adapt = f.by === 'arrow' ? 'warded' : 'wary';
        this.host.banner(`${RIVAL.name.toUpperCase()} FALLS BACK`, `Rank ${rank} beaten · she will return at rank ${this.state.rank}${this.state.traits.includes(adapt) ? `, ${RIVAL_TRAITS[adapt].text.toLowerCase()}` : ''}`);
        this.host.reward(150 * rank);
      }
    }
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* private mode */
    }
  }

  bossBar(): { name: string; hp: number } | null {
    const f = this.fight;
    return f?.e.alive ? { name: `${RIVAL.name.toUpperCase()} · RANK ${this.state.rank}${f.final ? ' · FINAL' : ''}`, hp: f.e.hp01 } : null;
  }

  objective(): string | null {
    const f = this.fight;
    return f ? `${RIVAL.name} hunts you · ${f.final ? 'the final duel' : `drive her off (rank ${this.state.rank})`}` : null;
  }
}
