import * as THREE from 'three';
import { Figures, lowerShape } from './Figures';
import { civilianLook, rng } from '../../shared/civilians';
import { cheerPose, SPECTATE } from '../../shared/spectators';
import { pointAt } from '../../shared/traffic';
import { FEST_CROWD, FIREWORKS, PROCESSIONS, gatherRings, lineRoute, type Spot } from '../../shared/festivalcrowd';
import type { FestivalKind } from '../../shared/festivals';
import type { CityStyle } from '../../shared/terrain';
import type { PlayerLook } from '../../shared/protocol';

export interface FestivalCrowdHost {
  groundAt(x: number, z: number): number;
  waterAt(x: number, z: number): number | null;
  threats(x: number, z: number, r: number): THREE.Vector3[];
  burst(p: THREE.Vector3, colors: number[]): void;
  boom(near: number): void;
}

export interface FestivalInfo {
  kind: FestivalKind;
  route: [number, number][] | null;
  s: number;
  lead: THREE.Vector3;
  centre: THREE.Vector3;
  lanterns: [number, number][];
}

type Role = 'line' | 'gather' | 'stroll' | 'dance' | 'parade';

interface Goer {
  role: Role;
  look: PlayerLook;
  scale: number;
  lower: 0 | 1 | 2;
  spot: Spot;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  phase: number;
  /** Seconds left running from a Yaksha. */
  scared: number;
  /** Ring dancers: angle and radius round the centre. Paraders: metres ahead of the lead. */
  a: number;
  r: number;
  /** Strollers: the lantern they are walking to. */
  to: number;
  /** Going home after the festival, to this point. */
  leaving: boolean;
  hx: number;
  hz: number;
}

const COLORS = [0xe0102f, 0xf2c22e, 0x1e3bd6, 0xe0179a, 0x2f9a4a, 0xf06a1c, 0xffffff];

/**
 * Festival crowds (G6): hundreds of batched festival-goers. They line both
 * sides of the Perahera and Lotus Lantern routes and cheer as the lead
 * passes, with extra dancers out in front; they gather round the Vesak
 * lanterns and stroll between them; an outer ring joins the Bon dance with
 * onlookers behind. Fireworks go up over the night festivals, with a great
 * volley when one ends well, and then everyone goes home.
 */
export class FestivalCrowd {
  readonly group = new THREE.Group();
  private goers: Goer[] = [];
  private figs: Figures | null = null;
  private kind: FestivalKind | null = null;
  private info: FestivalInfo | null = null;
  private rand = rng(11);
  private time = 0;
  private rocketT = 2;
  private finaleT = -1;
  private lingerT = -1;
  private goneT = 0;
  private threatT = 0;
  private threats: THREE.Vector3[] = [];
  private style: CityStyle = 'sinhala';

  constructor(private readonly host: FestivalCrowdHost) {}

  setStyle(style: CityStyle): void {
    this.style = style;
  }

  get count(): number {
    return this.goers.length;
  }

  /** Festival-goers by role, how many are cheering, and whether the finale is on (tests). */
  stats(): Record<Role, number> & { cheering: number; finale: boolean; leaving: number } {
    const out = { line: 0, gather: 0, stroll: 0, dance: 0, parade: 0, cheering: 0, finale: this.finaleT >= 0, leaving: 0 };
    for (const g of this.goers) {
      out[g.role]++;
      if (this.cheering(g)) out.cheering++;
      if (g.leaving) out.leaving++;
    }
    return out;
  }

  /** Festival-goers within r of a point, and how many of them are cheering (crowd sound, G7). */
  near(x: number, z: number, r: number): { n: number; cheering: number } {
    let n = 0, cheering = 0;
    for (const g of this.goers) {
      if (Math.hypot(g.x - x, g.z - z) >= r) continue;
      n++;
      if (this.cheering(g)) cheering++;
    }
    return { n, cheering };
  }

  /** Follow the festival each frame; `info` is null when none is running. */
  sync(info: FestivalInfo | null, lastDone: boolean, size: number): void {
    const kind = info?.kind ?? null;
    if (kind !== this.kind) {
      if (kind) this.build(info!, size);
      else if (this.kind) this.end(lastDone);
      this.kind = kind;
    }
    if (info) this.info = info;
  }

  private build(info: FestivalInfo, size: number): void {
    this.clear();
    if (size <= 0) return;
    const c = info.centre;
    const spots: { role: Role; spot: Spot }[] = [];
    const add = (role: Role, list: Spot[]): void => {
      for (const s of list) if (this.host.waterAt(s.x, s.z) === null) spots.push({ role, spot: s });
    };
    if (PROCESSIONS.includes(info.kind) && info.route) {
      add('line', lineRoute(info.route, size - FEST_CROWD.dancers));
      for (let i = 0; i < FEST_CROWD.dancers; i++) spots.push({ role: 'parade', spot: { x: c.x, z: c.z, yaw: 0, s: 18 + i * 1.6 } });
    } else if (info.kind === 'vesak' && info.lanterns.length) {
      // Little crowds round every lantern, and people strolling between them.
      const per = Math.floor((size * 0.65) / info.lanterns.length);
      info.lanterns.forEach(([x, z], k) => add('gather', gatherRings(x, z, per, 3, 7, k)));
      const strollers = size - spots.length;
      for (let i = 0; i < strollers; i++) {
        const [x, z] = info.lanterns[i % info.lanterns.length];
        spots.push({ role: 'stroll', spot: { x: x + (this.rand() - 0.5) * 6, z: z + (this.rand() - 0.5) * 6, yaw: 0 } });
      }
    } else if (info.kind === 'obon' || info.kind === 'chuseok') {
      // An outer ring joins the dance; everyone else watches from behind it.
      const dancers = Math.min(32, Math.round(size * 0.18));
      for (let i = 0; i < dancers; i++) spots.push({ role: 'dance', spot: { x: c.x, z: c.z, yaw: 0 } });
      add('gather', gatherRings(c.x, c.z, size - dancers, FEST_CROWD.watchRing[0], FEST_CROWD.watchRing[1], 4));
    } else {
      // Tanabata: everyone out on the hillside, looking up at the stars.
      add('gather', gatherRings(c.x, c.z, size, 12, 40, 7));
    }
    const figs = new Figures(this.group, spots.length);
    this.figs = figs;
    const dancerN = spots.filter((s) => s.role === 'dance').length;
    let d = 0;
    spots.forEach(({ role, spot }, i) => {
      const { look } = civilianLook(this.style, 7000 + i * 13);
      const g: Goer = {
        role, look, scale: look.height, lower: lowerShape(look), spot, x: spot.x, z: spot.z, yaw: spot.yaw, speed: 0, phase: this.rand() * 6.28,
        scared: 0, a: role === 'dance' ? (d++ / Math.max(1, dancerN)) * Math.PI * 2 : 0, r: FEST_CROWD.danceRing[0] + this.rand() * (FEST_CROWD.danceRing[1] - FEST_CROWD.danceRing[0]),
        to: Math.floor(this.rand() * Math.max(1, info.lanterns.length)), leaving: false, hx: 0, hz: 0,
      };
      if (role === 'parade') g.r = spot.s ?? 18;
      this.goers.push(g);
      figs.setLook(i, look);
    });
    figs.commitColors();
    this.rocketT = 3;
    this.finaleT = -1;
    this.lingerT = -1;
  }

  /** The festival is over: a volley of fireworks if it went well, then everyone heads home. */
  private end(done: boolean): void {
    if (done && this.kind && FIREWORKS.includes(this.kind)) this.finaleT = 0;
    this.lingerT = FEST_CROWD.linger;
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    this.goers = [];
    this.info = null;
    this.finaleT = this.lingerT = -1;
  }

  private cheering(g: Goer): boolean {
    if (g.leaving || g.scared > 0 || g.role === 'dance' || g.role === 'parade') return false;
    if (this.finaleT >= 0 && this.finaleT < FEST_CROWD.finaleTime) return true;
    const info = this.info;
    if (!info) return false;
    return g.role === 'line' && Math.hypot(info.lead.x - g.x, info.lead.z - g.z) < FEST_CROWD.cheerRange;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const info = this.info;
    this.time += dt;
    // Fireworks over a night festival while it runs, and the finale.
    if (info && this.kind && FIREWORKS.includes(this.kind) && (this.rocketT -= dt) <= 0) {
      this.rocketT = FEST_CROWD.rocketEvery[0] + this.rand() * (FEST_CROWD.rocketEvery[1] - FEST_CROWD.rocketEvery[0]);
      this.rocket(info, camera);
    }
    if (this.finaleT >= 0 && info) {
      const before = this.finaleT;
      this.finaleT += dt;
      const n = FEST_CROWD.finale;
      for (let i = 0; i < n; i++) {
        const at = (i / n) * FEST_CROWD.finaleTime;
        if (before < at && this.finaleT >= at) this.rocket(info, camera);
      }
    }
    if (!this.figs || !this.goers.length) return;
    if (this.lingerT >= 0 && (this.lingerT -= dt) <= 0) {
      // Everyone walks off away from the heart of it (the lead of a procession, else the centre).
      const ref = info ? (PROCESSIONS.includes(info.kind) ? info.lead : info.centre) : null;
      for (const g of this.goers) {
        let dx = g.x - (ref?.x ?? g.x), dz = g.z - (ref?.z ?? g.z);
        if (Math.hypot(dx, dz) < 1) { const a = this.rand() * Math.PI * 2; dx = Math.sin(a); dz = Math.cos(a); }
        const d = Math.hypot(dx, dz);
        g.hx = g.x + (dx / d) * 30;
        g.hz = g.z + (dz / d) * 30;
        g.leaving = true;
      }
      this.lingerT = -2;
      this.goneT = 0;
    }
    this.threatT -= dt;
    if (this.threatT <= 0 && info) {
      this.threatT = 0.4;
      this.threats = this.host.threats(info.centre.x, info.centre.z, 400);
    }
    const lead = info?.lead;
    for (let i = 0; i < this.goers.length; i++) this.step(i, this.goers[i], dt, camera, lead);
    this.figs.commit();
    // Everyone has gone home (or long enough has passed).
    if (this.lingerT === -2 && ((this.goneT += dt) > 40 || this.goers.every((g) => Math.hypot(g.x - g.hx, g.z - g.hz) < 0.5))) this.clear();
  }

  private rocket(info: FestivalInfo, camera: THREE.Vector3): void {
    const c = PROCESSIONS.includes(info.kind) ? info.lead : info.centre;
    const p = new THREE.Vector3(c.x + (this.rand() - 0.5) * 50, this.host.groundAt(c.x, c.z) + 24 + this.rand() * 16, c.z + (this.rand() - 0.5) * 50);
    const a = COLORS[Math.floor(this.rand() * COLORS.length)], b = COLORS[Math.floor(this.rand() * COLORS.length)];
    this.host.burst(p, [a, b, 0xffe08a]);
    this.host.boom(1 - Math.min(1, p.distanceTo(camera) / 220));
  }

  private step(i: number, g: Goer, dt: number, camera: THREE.Vector3, lead: THREE.Vector3 | undefined): void {
    const figs = this.figs!;
    // A Yaksha comes close: run from it, then drift back.
    for (const t of this.threats) {
      const dx = g.x - t.x, dz = g.z - t.z, d = Math.hypot(dx, dz);
      if (d < 9 && g.role !== 'parade') {
        g.scared = 3;
        g.yaw = Math.atan2(dx, dz);
        break;
      }
    }
    let tx = g.spot.x, tz = g.spot.z, pace = 1.3;
    if (g.scared > 0) {
      g.scared -= dt;
      tx = g.x + Math.sin(g.yaw) * 5;
      tz = g.z + Math.cos(g.yaw) * 5;
      pace = 4.2;
    } else if (g.leaving) {
      tx = g.hx;
      tz = g.hz;
    } else if (g.role === 'dance' && this.info) {
      // The Bon dance: a slow walk round the drum tower, arms rising and falling.
      g.a += dt * 0.09;
      tx = this.info.centre.x + Math.sin(g.a) * g.r;
      tz = this.info.centre.z + Math.cos(g.a) * g.r;
      pace = 1.0;
    } else if (g.role === 'parade' && this.info?.route) {
      // Dancers out in front of the lead, whirling as they go.
      const p = pointAt(this.info.route, this.info.s + g.r);
      const side = (i % 2 ? 1 : -1) * 1.2;
      tx = p.x + Math.cos(p.yaw) * side;
      tz = p.z - Math.sin(p.yaw) * side;
      pace = 2;
    } else if (g.role === 'stroll' && this.info?.lanterns.length) {
      const [lx, lz] = this.info.lanterns[g.to];
      if (Math.hypot(lx - g.x, lz - g.z) < 4) g.to = Math.floor(this.rand() * this.info.lanterns.length);
      tx = lx;
      tz = lz;
      pace = 0.8;
    }
    const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
    if (d > 0.25) {
      const step = Math.min(d, pace * dt);
      g.x += (dx / d) * step;
      g.z += (dz / d) * step;
      g.speed = step / Math.max(dt, 1e-4);
      if (g.role !== 'dance' && g.role !== 'parade') g.yaw = Math.atan2(dx, dz);
      else g.yaw = g.role === 'dance' ? g.a + Math.PI / 2 : Math.atan2(dx, dz) + Math.sin(this.time * 3 + i) * 0.8;
    } else {
      g.speed = 0;
      // Standing: face the road (turning to follow the procession), the lanterns, or the dance.
      let want = g.spot.yaw;
      if (g.role === 'line' && lead && Math.hypot(lead.x - g.x, lead.z - g.z) < 30) want = Math.atan2(lead.x - g.x, lead.z - g.z);
      let dy = want - g.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.yaw += dy * Math.min(1, dt * 3);
    }
    const dc = Math.hypot(g.x - camera.x, g.z - camera.z);
    if (dc > 160) {
      figs.hide(i);
      return;
    }
    if (dc > 60 && (Math.floor(this.time * 60) + i) % 3 !== 0) return;
    const t = this.time + g.phase;
    const y = this.host.groundAt(g.x, g.z);
    const swing = g.speed > 0.3 ? Math.sin(t * (g.speed > 3 ? 9 : 5)) * (g.speed > 3 ? 0.9 : 0.45) : 0;
    let arms: [number, number] | undefined, hop = 0;
    if (this.cheering(g)) {
      const c = cheerPose(t % SPECTATE.cheer, g.phase);
      arms = [c.arms, c.arms];
      hop = c.hop;
    } else if (g.role === 'dance') {
      // Bon odori: hands sweep up and across, a clap on every fourth beat.
      const k = Math.sin(this.time * 2.2 + g.a);
      arms = [-1.4 - k * 0.9, -1.4 + k * 0.9];
    } else if (g.role === 'parade') {
      const k = Math.sin(this.time * 6 + i);
      arms = [-2.2 + k * 0.6, -2.2 - k * 0.6];
      hop = Math.abs(Math.sin(this.time * 6 + i)) * 0.12;
    } else if (g.speed < 0.3) {
      arms = [-0.35, -0.35];
    }
    figs.pose(i, { x: g.x, y: y + hop, z: g.z, yaw: g.yaw, scale: g.scale, lower: g.lower, swing, arms });
  }
}
