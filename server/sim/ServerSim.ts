import { ENEMIES, EnemyKind, MAX_HIT, WAVES_PER_SITE, wavePlan } from '../../shared/rules';
import { setTerrainZone, terrainHeight, PLAY_RADIUS, type ZoneId } from '../../shared/terrain';
import { ZONES } from '../../shared/zones';
import type { AvatarState, EnemyRow, GameEvent, ServerMessage, SiteRow, WorldSnapshot } from '../../shared/protocol';

/** Mirrors src/ai/Yaksha.ts AIState (clients animate from these numbers). */
const enum S { Spawn = 0, Chase = 1, Windup = 3, Strike = 4, Recover = 5, Stagger = 6, Dead = 7, Idle = 8 }

export const SERVER_HOST_ID = 'srv';

interface SimEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: S;
  stateT: number;
  siteId: number;
  target: string | null;
  burning: number;
  cooldown: number;
  lastHitBy: string;
}

interface SimSite {
  id: number;
  x: number;
  z: number;
  state: 0 | 1 | 2;
  wave: number;
  pending: EnemyKind[];
  spawnT: number;
  breakT: number;
}

interface SimPlayer {
  x: number;
  y: number;
  z: number;
  alive: boolean;
  crow: boolean;
}

export interface SimOutput {
  broadcast(msg: ServerMessage): void;
}

/**
 * Dedicated-server simulation (README §14.11). Runs a room's Yakshas, banner
 * sieges, the Warden and roaming packs in Node, with no renderer: the same
 * rules as the browser host, minus prop collisions. Clients mirror its
 * world snapshots exactly as they mirror a player host, and send it their
 * hits, plants and spawn requests.
 */
export class ServerSim {
  readonly players = new Map<string, SimPlayer>();
  readonly enemies = new Map<number, SimEnemy>();
  readonly sites: SimSite[];
  phase: 'explore' | 'siege' | 'boss' | 'victory' = 'explore';
  kills = 0;
  boss = 0;
  private bossId = -1;
  private nextId = 1;
  private roamT = 8;
  private snapT = 0;
  private readonly pendingHurts: { at: number; to: string; x: number; z: number; dmg: number; from: [number, number, number] }[] = [];
  private time = 0;

  constructor(readonly zone: ZoneId, readonly mode: 'campaign' | 'endless', private readonly out: SimOutput, private readonly rnd: () => number = Math.random) {
    const def = ZONES[zone];
    const sites = mode === 'endless' ? def.sites.slice(0, 1) : def.sites;
    this.sites = sites.map(([x, z], id) => ({ id, x, z, state: 0, wave: 0, pending: [], spawnT: 0, breakT: 0 }));
  }

  // --- Inputs --------------------------------------------------------------------------------
  onState(id: string, s: AvatarState): void {
    this.players.set(id, { x: s.p[0], y: s.p[1], z: s.p[2], alive: (s.f & 32) === 0 && s.h > 0, crow: (s.f & 4) !== 0 });
  }

  onLeave(id: string): void {
    this.players.delete(id);
  }

  onEvent(id: string, e: GameEvent): void {
    switch (e.k) {
      case 'hit': {
        const en = this.enemies.get(e.e);
        if (!en || en.state === S.Dead) return;
        this.damage(en, Math.min(MAX_HIT, e.dmg), e.i, id);
        break;
      }
      case 'plant':
        this.plant(e.site);
        break;
      case 'spawn':
        if (this.enemies.size < 60 && [0, 1, 2].includes(e.kind)) this.spawn(e.kind as EnemyKind, e.p[0], e.p[1], -1);
        break;
      default:
        break;
    }
  }

  // --- Rules ---------------------------------------------------------------------------------
  spawn(kind: EnemyKind, x: number, z: number, siteId: number): SimEnemy {
    const d = ENEMIES[kind];
    const e: SimEnemy = {
      id: this.nextId++, kind, x, y: terrainHeight(x, z), z, yaw: this.rnd() * Math.PI * 2, hp: d.hp, maxHp: d.hp,
      state: S.Spawn, stateT: 0, siteId, target: null, burning: 0, cooldown: 1 + this.rnd(), lastHitBy: '',
    };
    this.enemies.set(e.id, e);
    return e;
  }

  plant(siteId: number): void {
    const s = this.sites[siteId];
    if (!s || s.state !== 0 || this.phase === 'siege' || this.phase === 'victory') return;
    s.state = 1;
    s.wave = 0;
    this.phase = 'siege';
    this.queueWave(s);
  }

  private queueWave(s: SimSite): void {
    const n = Math.max(1, this.players.size);
    const plan = wavePlan(s.wave, n, this.mode === 'endless' ? Math.floor(s.wave / 3) : s.id);
    const q: EnemyKind[] = [];
    for (let i = 0; i < plan.grunts; i++) q.push(EnemyKind.Grunt);
    for (let i = 0; i < plan.throwers; i++) q.splice(Math.floor(this.rnd() * (q.length + 1)), 0, EnemyKind.Thrower);
    for (let i = 0; i < plan.brutes; i++) q.push(EnemyKind.Brute);
    s.pending = q;
    s.spawnT = 2.5;
  }

  damage(e: SimEnemy, dmg: number, ink: number, by: string): void {
    e.hp -= dmg;
    e.lastHitBy = by;
    if (ink === 1) e.burning = Math.max(e.burning, 4);
    if (e.hp <= 0) return this.kill(e, by);
    if ((ink === 2 || dmg >= 60) && e.kind !== EnemyKind.Warden && e.state !== S.Strike) this.setState(e, S.Stagger);
  }

  private kill(e: SimEnemy, by: string): void {
    e.hp = 0;
    this.setState(e, S.Dead);
    this.kills++;
    if (by) this.out.broadcast({ t: 'ev', id: SERVER_HOST_ID, e: { k: 'kill', by, kind: e.kind } });
  }

  private setState(e: SimEnemy, s: S): void {
    e.state = s;
    e.stateT = 0;
  }

  private nearest(e: SimEnemy): { id: string; p: SimPlayer; d: number } | null {
    let best: { id: string; p: SimPlayer; d: number } | null = null;
    for (const [id, p] of this.players) {
      if (!p.alive || (p.crow && p.y - terrainHeight(p.x, p.z) > 4 && e.kind !== EnemyKind.Thrower)) continue;
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (!best || d < best.d) best = { id, p, d };
    }
    return best;
  }

  private spawnPoint(cx: number, cz: number, rMin: number, rMax: number): [number, number] {
    for (let i = 0; i < 8; i++) {
      const a = this.rnd() * Math.PI * 2, d = rMin + this.rnd() * (rMax - rMin);
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.hypot(x, z) < PLAY_RADIUS) return [x, z];
    }
    return [cx + rMin, cz];
  }

  tick(dt: number): void {
    setTerrainZone(this.zone);
    this.time += dt;
    this.director(dt);
    for (const e of this.enemies.values()) this.think(e, dt);
    // Separation so packs don't stack into one body.
    const list = [...this.enemies.values()].filter((e) => e.state !== S.Dead);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        const min = 0.9 * (ENEMIES[a.kind].scale + ENEMIES[b.kind].scale) * 0.5;
        if (d > 1e-4 && d < min) {
          const push = (min - d) * 0.5;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }
    for (let i = this.pendingHurts.length - 1; i >= 0; i--) {
      const h = this.pendingHurts[i];
      if (h.at > this.time) continue;
      this.pendingHurts.splice(i, 1);
      const p = this.players.get(h.to);
      if (p?.alive && Math.hypot(p.x - h.x, p.z - h.z) < 2.4) this.out.broadcast({ t: 'ev', id: SERVER_HOST_ID, e: { k: 'hurt', to: h.to, dmg: h.dmg, from: h.from } });
    }
    for (const [id, e] of this.enemies) if (e.state === S.Dead && e.stateT > 2.5) this.enemies.delete(id);
    this.snapT -= dt;
    if (this.snapT <= 0) {
      this.snapT = 0.1;
      this.out.broadcast({ t: 'world', w: this.snapshot() });
    }
  }

  private director(dt: number): void {
    for (const s of this.sites) {
      if (s.state !== 1) continue;
      if (s.pending.length) {
        s.spawnT -= dt;
        if (s.spawnT <= 0) {
          const [x, z] = this.spawnPoint(s.x, s.z, 26, 40);
          this.spawn(s.pending.shift()!, x, z, s.id);
          s.spawnT = 0.45 + this.rnd() * 0.4;
        }
      } else if (![...this.enemies.values()].some((e) => e.siteId === s.id && e.state !== S.Dead)) {
        s.breakT += dt;
        if (s.breakT > 3.5) {
          s.breakT = 0;
          s.wave++;
          if (this.mode === 'campaign' && s.wave >= WAVES_PER_SITE) {
            s.state = 2;
            this.phase = 'explore';
            if (this.sites.every((x) => x.state === 2)) this.startBoss();
          } else this.queueWave(s);
        }
      }
    }
    if (this.phase === 'explore' && this.players.size) {
      this.roamT -= dt;
      if (this.roamT <= 0) {
        this.roamT = 14 + this.rnd() * 10;
        const roaming = [...this.enemies.values()].filter((e) => e.siteId === -1 && e.state !== S.Dead).length;
        if (roaming < 4 + this.players.size * 2) {
          const ps = [...this.players.values()];
          const t = ps[Math.floor(this.rnd() * ps.length)];
          const [x, z] = this.spawnPoint(t.x, t.z, 45, 70);
          const n = 2 + Math.floor(this.rnd() * 2);
          for (let i = 0; i < n; i++) this.spawn(this.rnd() < 0.25 ? EnemyKind.Thrower : EnemyKind.Grunt, x + (this.rnd() - 0.5) * 6, z + (this.rnd() - 0.5) * 6, -1);
        }
      }
    }
    if (this.phase === 'boss') {
      const b = this.enemies.get(this.bossId);
      if (!b || b.state === S.Dead) {
        this.boss = 2;
        this.phase = 'victory';
      }
    }
  }

  private startBoss(): void {
    const [x, z] = ZONES[this.zone].boss;
    const b = this.spawn(EnemyKind.Warden, x, z, 99);
    this.bossId = b.id;
    this.boss = 1;
    this.phase = 'boss';
  }

  private think(e: SimEnemy, dt: number): void {
    e.stateT += dt;
    if (e.state === S.Dead) return;
    if (e.burning > 0) {
      e.burning -= dt;
      e.hp -= 11 * dt;
      if (e.hp <= 0) return this.kill(e, e.lastHitBy);
    }
    const d = ENEMIES[e.kind];
    e.cooldown -= dt;
    const t = this.nearest(e);
    e.target = t?.id ?? null;
    switch (e.state) {
      case S.Spawn:
        if (e.stateT > 1) this.setState(e, S.Chase);
        return;
      case S.Stagger:
        if (e.stateT > 0.6) this.setState(e, S.Chase);
        return;
      case S.Windup:
        if (t) e.yaw = Math.atan2(t.p.x - e.x, t.p.z - e.z);
        if (e.stateT >= d.windup) {
          this.setState(e, S.Strike);
          if (t) this.strike(e, t);
        }
        return;
      case S.Strike:
        if (e.stateT >= d.strike) this.setState(e, S.Recover);
        return;
      case S.Recover:
        if (e.stateT >= d.recover) {
          e.cooldown = 1 + this.rnd() * 1.2;
          this.setState(e, S.Chase);
        }
        return;
      default:
        break;
    }
    if (!t) {
      if (e.state !== S.Idle) this.setState(e, S.Idle);
      return;
    }
    if (e.state === S.Idle) this.setState(e, S.Chase);
    const dx = t.p.x - e.x, dz = t.p.z - e.z;
    const nx = dx / (t.d || 1), nz = dz / (t.d || 1);
    e.yaw = Math.atan2(dx, dz);
    let speed = 0;
    let dirX = nx, dirZ = nz;
    if (e.kind === EnemyKind.Thrower) {
      if (t.d < 13) {
        speed = d.walkSpeed;
        dirX = -nx;
        dirZ = -nz;
      } else if (t.d > 26) speed = d.runSpeed;
      if (t.d <= d.reach && t.d > 6 && e.cooldown <= 0) this.setState(e, S.Windup);
    } else {
      if (t.d > d.reach * 0.85) speed = t.d > 12 ? d.runSpeed : d.walkSpeed * 1.2;
      if (t.d <= d.reach && e.cooldown <= 0) this.setState(e, S.Windup);
    }
    e.x += dirX * speed * dt;
    e.z += dirZ * speed * dt;
    const r = Math.hypot(e.x, e.z);
    if (r > PLAY_RADIUS + 20) {
      e.x *= (PLAY_RADIUS + 20) / r;
      e.z *= (PLAY_RADIUS + 20) / r;
    }
    e.y = terrainHeight(e.x, e.z);
  }

  private strike(e: SimEnemy, t: { id: string; p: SimPlayer; d: number }): void {
    const d = ENEMIES[e.kind];
    const from: [number, number, number] = [e.x, e.y, e.z];
    if (e.kind === EnemyKind.Thrower) {
      // Lob a rock at where the target stands; it hurts if they are still there when it lands.
      const hx = e.x, hy = e.y + 1.6 * d.scale, hz = e.z;
      const ax = t.p.x, ay = t.p.y + 1, az = t.p.z;
      const T = Math.max(0.6, Math.min(1.8, Math.hypot(ax - hx, ay - hy, az - hz) / 16));
      const v: [number, number, number] = [(ax - hx) / T, (ay - hy + 0.5 * 9.81 * T * T) / T, (az - hz) / T];
      this.out.broadcast({ t: 'ev', id: SERVER_HOST_ID, e: { k: 'rock', o: [hx, hy, hz], v } });
      this.pendingHurts.push({ at: this.time + T, to: t.id, x: ax, z: az, dmg: d.damage, from });
      return;
    }
    if (t.d <= d.reach * 1.15) this.out.broadcast({ t: 'ev', id: SERVER_HOST_ID, e: { k: 'hurt', to: t.id, dmg: d.damage, from } });
  }

  snapshot(): WorldSnapshot {
    const q = (v: number): number => Math.round(v * 100) / 100;
    const rows: EnemyRow[] = [...this.enemies.values()].map((e) => [e.id, e.kind, q(e.x), q(e.y), q(e.z), q(e.yaw), q(Math.max(0, e.hp) / e.maxHp), e.state, e.burning > 0 ? 1 : 0, e.siteId, -1]);
    return {
      enemies: rows,
      sites: this.sites.map((s): SiteRow => ({ id: s.id, s: s.state, wave: s.wave })),
      kills: this.kills, boss: this.boss, phase: this.phase, mode: this.mode, zone: this.zone, clock: this.time,
    };
  }
}
