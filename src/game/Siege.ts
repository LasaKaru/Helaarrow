import * as THREE from 'three';
import type { ZoneDef } from '../../shared/zones';
import { EnemyKind, wavePlan, WAVES_PER_SITE } from '../../shared/rules';
import { terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import type { SiteRow, WorldSnapshot } from '../../shared/protocol';
import type { EnemyManager } from '../ai/EnemyManager';
import type { GameContext, TargetInfo } from './context';
import { TAU } from '../core/math';
import { CURSES, curseEffects, omenAfterWave, rollCurse, type CurseDef } from '../../shared/modifiers';

export type GameMode = 'campaign' | 'endless' | 'war' | 'wanted' | 'duel' | 'race';
export const GAME_MODES: readonly GameMode[] = ['campaign', 'endless', 'war', 'wanted', 'duel', 'race'];

export const MODE_NAMES: Record<GameMode, string> = {
  campaign: 'Campaign', endless: 'Endless Siege', war: 'Banner War', wanted: 'Wanted', duel: 'Archery Duel', race: 'Yabusame Race',
};

/** PvP modes with no Yakshas at all (Wanted, duels and races). */
export function quietMode(mode: GameMode): boolean {
  return mode === 'wanted' || mode === 'duel' || mode === 'race';
}
export type Phase = 'explore' | 'siege' | 'boss' | 'victory';

export interface SiteState {
  id: number;
  pos: THREE.Vector3;
  /** 0 corrupted, 1 siege running, 2 captured */
  state: number;
  wave: number;
  pending: EnemyKind[];
  spawnTimer: number;
  breakTimer: number;
}

export interface SiegeEvents {
  onWave(siteId: number, wave: number, total: number): void;
  onCaptured(siteId: number): void;
  onBossSpawn(): void;
  onVictory(): void;
  onSiteChanged(): void;
  /** Endless Siege: an Omen (curse) fell after a wave. */
  onOmen?(curse: CurseDef): void;
}

/**
 * The Encounter Director (README §4.2, §11.3). Runs on the authority:
 * banner-site sieges in waves, ambient roaming packs that keep the meadow
 * alive, the Zone Warden finale, and endless mode scaling.
 */
export class Siege {
  readonly sites: SiteState[];
  phase: Phase = 'explore';
  kills = 0;
  boss = 0;
  /** The live Warden (J5 casts a stand-in for it). */
  bossId = -1;
  private roamTimer = 8;
  /** No ambient roaming packs for now (the tutorial, a scene, the first moments of a session). */
  calm = false;
  private bossAddsAt = [0.75, 0.5, 0.25];

  /** Endless Siege curses in play (README §6.4). */
  readonly curses: string[] = [];

  constructor(
    private readonly ctx: GameContext,
    private readonly enemies: EnemyManager,
    private readonly events: SiegeEvents,
    readonly mode: GameMode,
    readonly zone: ZoneDef,
  ) {
    const list = mode === 'endless' ? [zone.sites[0]] : zone.sites;
    this.sites = list.map(([x, z], id) => ({
      id, pos: new THREE.Vector3(x, terrainHeight(x, z), z), state: 0, wave: 0, pending: [], spawnTimer: 0, breakTimer: 0,
    }));
  }

  get capturedCount(): number {
    return this.sites.filter((s) => s.state === 2).length;
  }

  /** Nearest corrupted site within plant range. */
  plantableSite(pos: THREE.Vector3): SiteState | null {
    if (this.phase === 'siege' || this.phase === 'victory' || this.mode === 'war' || quietMode(this.mode)) return null;
    for (const s of this.sites) {
      if (s.state === 0 && Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z) < 7) return s;
    }
    return null;
  }

  activeSite(): SiteState | null {
    return this.sites.find((s) => s.state === 1) ?? null;
  }

  /** Authority: start the siege at a site. */
  plant(siteId: number): void {
    const s = this.sites[siteId];
    if (!s || s.state !== 0 || this.phase === 'siege') return;
    s.state = 1;
    s.wave = 0;
    this.phase = 'siege';
    this.queueWave(s);
    this.events.onSiteChanged();
  }

  private playerCount(): number {
    return Math.max(1, this.ctx.targets().length);
  }

  private queueWave(s: SiteState): void {
    // Endless Siege: every third wave an Omen adds a stacking curse (README §6.4).
    if (this.mode === 'endless' && omenAfterWave(s.wave)) {
      const c = rollCurse(this.curses, Math.floor(Math.random() * 1e9));
      if (c) {
        this.curses.push(c.id);
        this.events.onOmen?.(c);
      }
    }
    const ce = curseEffects(this.curses);
    const plan = wavePlan(s.wave, this.playerCount(), this.mode === 'endless' ? Math.floor(s.wave / 3) : s.id);
    plan.grunts = Math.round(plan.grunts * ce.count);
    plan.throwers = Math.round(plan.throwers * ce.count);
    plan.brutes += ce.extraBrutes;
    const q: EnemyKind[] = [];
    for (let i = 0; i < plan.grunts; i++) q.push(EnemyKind.Grunt);
    for (let i = 0; i < plan.throwers; i++) q.splice(Math.floor(Math.random() * (q.length + 1)), 0, EnemyKind.Thrower);
    for (let i = 0; i < plan.brutes; i++) q.push(EnemyKind.Brute);
    s.pending = q;
    s.spawnTimer = 2.5;
    this.ctx.audio.horn();
    const total = this.mode === 'endless' ? 0 : WAVES_PER_SITE;
    this.events.onWave(s.id, s.wave + 1, total);
  }

  /** Spawn point on a ring around `center`, preferring the side away from players. */
  private spawnPoint(center: THREE.Vector3, rMin: number, rMax: number, targets: TargetInfo[]): THREE.Vector3 {
    let best = new THREE.Vector3();
    let bestScore = -Infinity;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU;
      const d = rMin + Math.random() * (rMax - rMin);
      const x = center.x + Math.cos(a) * d, z = center.z + Math.sin(a) * d;
      if (Math.hypot(x, z) > PLAY_RADIUS) continue;
      let near = Infinity;
      for (const t of targets) near = Math.min(near, Math.hypot(t.pos.x - x, t.pos.z - z));
      const score = Math.min(near, 40) + Math.random() * 5;
      if (score > bestScore) {
        bestScore = score;
        best = new THREE.Vector3(x, terrainHeight(x, z), z);
      }
    }
    if (bestScore === -Infinity) best.copy(center).add(new THREE.Vector3(20, 0, 0));
    return best;
  }

  update(dt: number): void {
    if (!this.ctx.isAuthority) return;
    const targets = this.ctx.targets();
    // Sieges.
    for (const s of this.sites) {
      if (s.state !== 1) continue;
      if (s.pending.length > 0) {
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const kind = s.pending.shift()!;
          const p = this.spawnPoint(s.pos, 26, 40, targets);
          this.enemies.spawn(kind, p.x, p.z, s.id);
          this.ctx.effects.spawnBeam(p, 45, 1.6);
          s.spawnTimer = 0.45 + Math.random() * 0.4;
        }
      } else if (this.enemies.aliveForSite(s.id) === 0) {
        s.breakTimer += dt;
        if (s.breakTimer > 3.5) {
          s.breakTimer = 0;
          s.wave++;
          if (this.mode === 'campaign' && s.wave >= WAVES_PER_SITE) {
            s.state = 2;
            this.phase = 'explore';
            this.events.onCaptured(s.id);
            this.events.onSiteChanged();
            if (this.capturedCount === this.sites.length) this.startBoss();
          } else {
            this.queueWave(s);
          }
        }
      }
    }
    // Ambient roaming packs while exploring.
    if (this.phase === 'explore' && !quietMode(this.mode) && !this.calm) {
      this.roamTimer -= dt;
      if (this.roamTimer <= 0 && targets.length > 0) {
        this.roamTimer = 14 + Math.random() * 10;
        let roaming = 0;
        for (const e of this.enemies.enemies.values()) if (e.alive && e.siteId === -1) roaming++;
        const cap = this.mode === 'war' ? 2 + targets.length : 4 + targets.length * 2;
        if (roaming < cap) {
          const t = targets[Math.floor(Math.random() * targets.length)];
          const p = this.spawnPoint(t.pos, 45, 70, targets);
          const n = 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < n; i++) {
            const kind = Math.random() < 0.25 ? EnemyKind.Thrower : EnemyKind.Grunt;
            this.enemies.spawn(kind, p.x + (Math.random() - 0.5) * 6, p.z + (Math.random() - 0.5) * 6, -1);
          }
          this.ctx.effects.spawnBeam(p, 45, 2);
        }
      }
    }
    // Boss.
    if (this.phase === 'boss') {
      const b = this.enemies.enemies.get(this.bossId);
      if (this.boss === 1 && (!b || !b.alive)) {
        this.boss = 2;
        this.phase = 'victory';
        this.events.onVictory();
        this.events.onSiteChanged();
      } else if (b && b.alive) {
        const hp = b.hp01;
        while (this.bossAddsAt.length > 0 && hp < this.bossAddsAt[0]) {
          this.bossAddsAt.shift();
          for (let i = 0; i < 4 + targets.length; i++) {
            const p = this.spawnPoint(b.pos, 12, 22, targets);
            this.enemies.spawn(i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt, p.x, p.z, 99);
            this.ctx.effects.spawnBeam(p, 45, 1.4, 0xe0102f);
          }
          this.ctx.audio.horn();
        }
      }
    }
  }

  /** Host migration: re-derive authority-only bookkeeping from mirrored state. */
  adoptAuthority(): void {
    for (const e of this.enemies.enemies.values()) {
      if (e.kind === EnemyKind.Warden && e.alive) this.bossId = e.id;
    }
    for (const s of this.sites) {
      s.pending = [];
      s.breakTimer = 0;
    }
  }

  /** Restore saved progress: reclaimed sites, and the boss or victory if the zone was finished. */
  restore(captured: number[], victory: boolean): void {
    if (this.mode !== 'campaign') return;
    for (const s of this.sites) if (captured.includes(s.id)) s.state = 2;
    if (victory) this.phase = 'victory';
    else if (this.sites.length > 0 && this.capturedCount === this.sites.length) this.startBoss();
    this.events.onSiteChanged();
  }

  private startBoss(): void {
    this.phase = 'boss';
    this.boss = 1;
    const [x, z] = this.zone.boss;
    const e = this.enemies.spawn(EnemyKind.Warden, x, z, 99);
    this.bossId = e.id;
    this.ctx.effects.spawnBeam(e.pos, 80, 3, 0xe0102f);
    this.events.onBossSpawn();
  }

  snapshot(rows: ReturnType<EnemyManager['snapshot']>): WorldSnapshot {
    return {
      enemies: rows,
      sites: this.sites.map((s): SiteRow => ({ id: s.id, s: s.state, wave: s.wave })),
      kills: this.kills,
      boss: this.boss,
      phase: this.phase,
      mode: this.mode,
      curses: this.curses.length ? [...this.curses] : undefined,
    };
  }

  /** Mirror authority state (non-authority clients). Returns true if a site changed. */
  applySnapshot(w: WorldSnapshot): { changed: boolean; captured: number[]; waveStarted: { id: number; wave: number }[] } {
    let changed = false;
    const captured: number[] = [];
    const waveStarted: { id: number; wave: number }[] = [];
    for (const row of w.sites) {
      const s = this.sites[row.id];
      if (!s) continue;
      if (s.state !== row.s) {
        if (row.s === 2) captured.push(row.id);
        if (row.s === 1 && s.state === 0) waveStarted.push({ id: row.id, wave: row.wave + 1 });
        s.state = row.s;
        changed = true;
      } else if (s.state === 1 && s.wave !== row.wave) {
        waveStarted.push({ id: row.id, wave: row.wave + 1 });
      }
      s.wave = row.wave;
    }
    this.kills = w.kills;
    if (this.boss !== w.boss) changed = true;
    this.boss = w.boss;
    const phase = w.phase as Phase;
    if (phase !== this.phase) changed = true;
    this.phase = phase;
    // Curses mirrored from the host; announce new ones.
    for (const id of Array.isArray(w.curses) ? w.curses : []) {
      if (typeof id !== 'string' || this.curses.includes(id)) continue;
      const c = CURSES.find((x) => x.id === id);
      if (!c) continue;
      this.curses.push(id);
      this.events.onOmen?.(c);
    }
    return { changed, captured, waveStarted };
  }
}
