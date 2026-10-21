import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { Figures, lowerShape } from './Figures';
import { CROWD, stepAside, stepWalker, type Walker } from '../../shared/crowd';
import { FLEE_RADIUS, MARKET, RUN_SPEED, ROUTINE, civilianLook, dayIndex, isGrandMarket, isMarketDay, outFraction, queueSpot, rng } from '../../shared/civilians';
import { POSE } from '../../shared/emotes';
import { SPECTATE, bowPose, cheerPose } from '../../shared/spectators';
import { GraphTrack, hash01, queueAt, type TrackPose } from '../../shared/tracks';
import type { CityInfo } from '../world/City';
import type { PlayerLook } from '../../shared/protocol';

export interface CrowdHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  /** Live Yaksha positions near a point. */
  threats(x: number, z: number, r: number): THREE.Vector3[];
  /** How dark it is (0 day … 0.85 night) and rain (0..1). */
  night(): number;
  rain(): number;
  /** Play time in seconds (market days). */
  clock(): number;
}

interface CrowdWalker extends Walker {
  look: PlayerLook;
  scale: number;
  /** Outfit shape of the lower body: skirt, robe or trousers. */
  lower: 0 | 1 | 2;
  /** Seconds left running from Yakshas. */
  flee: number;
  /** Index into the full-character pool while promoted, else -1. */
  full: number;
  /** Hidden because it went home for the night. */
  home: boolean;
  /** Stands chatting in a group at a plaza, stall, bench or door instead of walking. */
  stand: boolean;
  /** Market day: the stall it queues at (-1 none) and its place in the line (0 = at the counter). */
  shop: number;
  slot: number;
  /** City saved (G5): seconds into cheering (-1 not), and thanking the archer (0 no, 1 walking up, 2 bowing). */
  cheer: number;
  thank: 0 | 1 | 2;
  thankT: number;
  /** Its shared route (G10; standers have none) and whether it is walking back to it after a detour. */
  track: GraphTrack | null;
  rejoin: boolean;
  /** Where a stander stands. */
  sx: number;
  sz: number;
  syaw: number;
}

interface Queue {
  stall: { x: number; z: number; yaw: number };
  line: number[];
  /** Seconds before the shopper at the counter is done haggling. */
  t: number;
}

interface Borrowed {
  model: HeroModel;
  anim: AnimInput;
  walker: number;
}

const _dir = new THREE.Vector3();
const _tp: TrackPose = { x: 0, z: 0, yaw: 0, speed: 0 };
/** Seconds a shopper haggles at the counter before the line moves up. */
const QUEUE_EPOCH = 8;

/**
 * The background crowd of a secret city (G1). All walkers of one city draw
 * in eight batched meshes; within ~13 m the nearest ones borrow a full
 * character from a small pool, so the crowd looks right up close and costs
 * little from afar. They walk the street graph, stop at corners, hurry in
 * the rain, mostly go home at night, and scatter when Yakshas come near.
 */
export class Crowd {
  readonly group = new THREE.Group();
  private walkers: CrowdWalker[] = [];
  private city: CityInfo | null = null;
  private adj: number[][] = [];
  private rand = rng(1);
  private figs: Figures | null = null;
  private pool: Borrowed[] = [];
  private frame = 0;
  private threatT = 0;
  private threats: THREE.Vector3[] = [];
  /** Walkers out on an ordinary day; the rest only come for a grand market. */
  private normal = 0;
  private queues: Queue[] = [];
  private market = false;
  private grand = false;

  constructor(private readonly host: CrowdHost) {}

  get count(): number {
    return this.walkers.length;
  }

  /** Walkers out on the street right now (not home for the night). */
  get out(): number {
    return this.walkers.filter((w) => !w.home).length;
  }

  /** Shoppers standing in stall queues right now (tests). */
  get shoppers(): number {
    return this.queues.reduce((n, q) => n + q.line.length, 0);
  }

  /** Market day and grand market, as the crowd sees them (tests). */
  get marketState(): { market: boolean; grand: boolean } {
    return { market: this.market, grand: this.grand };
  }

  /** Walkers promoted to full characters right now (tests). */
  get borrowed(): number {
    return this.pool.filter((b) => b.walker >= 0).length;
  }

  load(city: CityInfo, seed: number, normal: number): void {
    this.clear();
    if (normal <= 0 || city.nodes.length < 2) return;
    // Room for the grand-market crowd; only `normal` of them come out on other days.
    const count = Math.round(normal * (1 + MARKET.grandExtra));
    this.normal = normal;
    this.city = city;
    this.rand = rng(seed * 13 + 7);
    this.adj = Array.from({ length: city.nodes.length }, () => [] as number[]);
    for (const [a, b] of city.edges) {
      if (a === b || !this.adj[a] || !this.adj[b]) continue;
      this.adj[a].push(b);
      this.adj[b].push(a);
    }
    const figs = new Figures(this.group, count);
    this.figs = figs;
    // Gathering places: groups of three to six stand around each one.
    // Groups gather round plazas, benches and doors; the stalls are kept clear for the market queues.
    const open = city.spots.filter((sp) => sp.kind !== 'stall');
    const spots = open.length ? open : city.nodes.map(([x, z]) => ({ x, z, yaw: 0, kind: 'plaza' as const }));
    this.queues = city.spots.filter((sp) => sp.kind === 'stall').map((st) => ({ stall: st, line: [], t: 0 }));
    for (let i = 0; i < count; i++) {
      const { look } = civilianLook(city.def.style, seed * 101 + 1000 + i);
      // Each walker is decided by its own index alone (G10), so players with smaller crowds see the same people, fewer of them.
      const r = rng(seed * 7919 + i * 104729 + 1);
      const lane = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 1.8), walk = 1.05 + r() * 0.6, phase = r() * 6.28;
      const stand = hash01(seed, i, 99) < 0.3;
      const w: CrowdWalker = {
        x: city.def.x, z: city.def.z, yaw: 0, from: 0, to: 0, lane, walk, speed: 0, pause: 0, phase,
        look, scale: look.height, lower: lowerShape(look), flee: 0, full: -1, home: false, stand, shop: -1, slot: 0, cheer: -1, thank: 0, thankT: 0,
        track: stand ? null : new GraphTrack(city.nodes, this.adj, Math.floor(hash01(seed, i, 7) * 2 ** 31), walk, lane, [city.def.x, city.def.z]),
        rejoin: false, sx: 0, sz: 0, syaw: 0,
      };
      if (stand) {
        // A ring of people facing the middle of their group.
        const sp = spots[Math.floor(i / 4) % spots.length];
        const a = (i % 4) / 4 * Math.PI * 2 + r() * 0.6;
        const rad = 1.1 + r() * 0.7;
        const ox = sp.kind === 'door' ? Math.sin(sp.yaw) * 2.2 : 0, oz = sp.kind === 'door' ? Math.cos(sp.yaw) * 2.2 : 0;
        w.x = w.sx = sp.x + ox + Math.sin(a) * rad;
        w.z = w.sz = sp.z + oz + Math.cos(a) * rad;
        w.yaw = w.syaw = Math.atan2(sp.x + ox - w.x, sp.z + oz - w.z);
      }
      this.walkers.push(w);
      figs.setLook(i, look);
    }
    figs.commitColors();
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    for (const b of this.pool) {
      b.model.removeFrom(this.group);
      b.model.dispose();
    }
    this.pool = [];
    this.walkers = [];
    this.queues = [];
    this.market = this.grand = false;
    this.city = null;
  }

  /** Where every walker out on the streets is (the photo contest). */
  points(): { x: number; z: number }[] {
    return this.walkers.filter((w) => !w.home).map((w) => ({ x: w.x, z: w.z }));
  }

  /** Walkers within r metres of a point (crowd blending). */
  near(x: number, z: number, r: number): number {
    let n = 0;
    for (const w of this.walkers) if (!w.home && Math.hypot(w.x - x, w.z - z) < r) n++;
    return n;
  }

  /**
   * The city is saved (G5): everyone near the archer stops to cheer, and the
   * few nearest walk up to thank them with a bow. Returns how many cheer.
   */
  celebrate(x: number, z: number, r: number = SPECTATE.celebrate): number {
    const near: number[] = [];
    this.walkers.forEach((w, i) => {
      if (w.home || Math.hypot(w.x - x, w.z - z) > r) return;
      w.stand = false;
      w.flee = 0;
      w.cheer = -this.rand() * 0.6;
      near.push(i);
    });
    near.sort((a, b) => Math.hypot(this.walkers[a].x - x, this.walkers[a].z - z) - Math.hypot(this.walkers[b].x - x, this.walkers[b].z - z));
    for (const i of near.slice(0, SPECTATE.thankers)) {
      this.walkers[i].thank = 1;
      this.walkers[i].cheer = -1;
    }
    return near.length;
  }

  /** Walkers cheering within r of a point (crowd sound, G7). */
  cheeringNear(x: number, z: number, r: number): number {
    let n = 0;
    for (const w of this.walkers) if (w.cheer >= 0 && Math.hypot(w.x - x, w.z - z) < r) n++;
    return n;
  }

  /** Stalls with shoppers at them right now (market calls, G7). */
  busyStalls(): { x: number; z: number }[] {
    return this.market ? this.queues.filter((q) => q.line.length > 0).map((q) => ({ x: q.stall.x, z: q.stall.z })) : [];
  }

  /** Walkers cheering or thanking right now (tests). */
  get celebrating(): { cheer: number; thank: number } {
    return { cheer: this.walkers.filter((w) => w.cheer > -1).length, thank: this.walkers.filter((w) => w.thank > 0).length };
  }

  update(dt: number, camera: THREE.Vector3): void {
    const city = this.city, figs = this.figs;
    if (!city || !figs) return;
    this.frame++;
    const cam = Math.hypot(camera.x - city.def.x, camera.z - city.def.z);
    const visible = cam < city.def.r + CROWD.draw;
    this.group.visible = visible;
    if (!visible) return;
    const p = this.host.playerPos();
    // Market days: queues at the stalls; every third one is a grand market and the whole town turns out.
    const day = dayIndex(this.host.clock());
    const night = this.host.night();
    const market = isMarketDay(day) && night < ROUTINE.nightHome;
    this.grand = market && isGrandMarket(day);
    this.market = market;
    // Most people go home at night: the last walkers in the list stay in first.
    const outN = Math.round((this.grand ? this.walkers.length : this.normal) * outFraction(night));
    const clock = this.host.clock();
    this.assignQueues(clock, outN);
    // Yakshas near the city, looked up a few times a second.
    this.threatT -= dt;
    if (this.threatT <= 0) {
      this.threatT = 0.4;
      this.threats = this.host.threats(city.def.x, city.def.z, city.def.r + 20);
    }
    this.borrow(camera, outN);
    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      w.home = i >= outN;
      if (w.home) {
        this.hide(i);
        continue;
      }
      // Scatter from Yakshas: run on, away from the nearest one (a detour off the shared route).
      for (const t of this.threats) {
        if (Math.hypot(t.x - w.x, t.z - w.z) < FLEE_RADIUS) {
          if (w.flee <= 0) this.turnAway(w, t);
          w.flee = 4;
          w.pause = 0;
          w.shop = -1;
          break;
        }
      }
      if (w.flee > 0) w.flee -= dt;
      if (w.cheer > -1 || w.thank > 0) {
        // Cheering, or coming up to say thank you, after the city is saved.
        const dx = p.x - w.x, dz = p.z - w.z, dp = Math.hypot(dx, dz);
        const face = Math.atan2(dx, dz);
        if (w.thank === 1 && dp > SPECTATE.thankAt + 0.05) {
          w.speed = w.walk;
          const step = Math.min(dp - SPECTATE.thankAt, w.speed * dt);
          w.x += (dx / dp) * step;
          w.z += (dz / dp) * step;
          w.phase += w.speed * dt * 2.4;
        } else {
          w.speed = 0;
          if (w.thank === 1) { w.thank = 2; w.thankT = 0; }
        }
        w.yaw += Math.atan2(Math.sin(face - w.yaw), Math.cos(face - w.yaw)) * Math.min(1, dt * 5);
        if (w.thank === 2 && (w.thankT += dt) > SPECTATE.bow) w.thank = 0;
        if (w.cheer > -1 && (w.cheer += dt) > SPECTATE.cheer * 2) w.cheer = -1;
        w.rejoin = true;
      } else if (w.flee > 0) {
        stepWalker(w, city.nodes, this.adj, dt, this.rand, RUN_SPEED / w.walk);
        w.rejoin = true;
      } else if (w.shop >= 0) {
        this.queueStep(w, dt);
        w.rejoin = true;
      } else if (w.stand) {
        // Back to their group after a detour, then stand and chat.
        if (w.rejoin && this.walkTo(w, w.sx, w.sz, w.walk * 1.5, dt)) w.rejoin = false;
        if (!w.rejoin) {
          w.speed = 0;
          w.yaw += Math.atan2(Math.sin(w.syaw - w.yaw), Math.cos(w.syaw - w.yaw)) * Math.min(1, dt * 4);
        }
      } else if (w.track) {
        // Everyone else follows their shared route (G10), catching up first after any detour.
        const tp = w.track.at(clock, _tp);
        if (w.rejoin && this.walkTo(w, tp.x, tp.z, w.walk * 1.7, dt)) w.rejoin = false;
        if (!w.rejoin) {
          w.x = tp.x;
          w.z = tp.z;
          w.speed = tp.speed;
          if (tp.speed > 0) w.yaw += Math.atan2(Math.sin(tp.yaw - w.yaw), Math.cos(tp.yaw - w.yaw)) * Math.min(1, dt * 6);
          w.phase += w.speed * dt * 2.4;
        }
      }
      stepAside(w, p.x, p.z, CROWD.personal);
      const d = Math.hypot(w.x - camera.x, w.z - camera.z);
      if (w.full >= 0) {
        this.hide(i);
        this.driveFull(this.pool[w.full], w, dt);
        continue;
      }
      if (d > CROWD.draw) {
        this.hide(i);
        continue;
      }
      // Far walkers glide without swinging limbs and refresh every third frame.
      const far = d > CROWD.animate;
      if (far && (this.frame + i) % 3 !== 0) continue;
      this.pose(i, w, far ? 0 : Math.sin(w.phase) * Math.min(1, w.speed / 1.2) * (w.flee > 0 ? 0.9 : 0.5), !far && w.shop >= 0 && w.slot === 0 && w.speed < 0.2);
      if (w.cheer >= 0 || w.thank === 2) {
        const c = cheerPose(w.cheer % SPECTATE.cheer, i);
        const bow = w.thank === 2 ? bowPose(w.thankT) : 0;
        figs.pose(i, { x: w.x, y: this.host.groundAt(w.x, w.z) + (bow ? 0 : c.hop), z: w.z, yaw: w.yaw, scale: w.scale, lower: w.lower, swing: 0, arms: bow ? [-0.4, -0.4] : [c.arms, c.arms], bend: bow });
      }
    }
    figs.commit();
  }

  /** Head for the neighbour node that leads away from a threat. */
  private turnAway(w: CrowdWalker, t: THREE.Vector3): void {
    const nodes = this.city!.nodes;
    const dn = (n: number): number => Math.hypot(nodes[n][0] - w.x, nodes[n][1] - w.z);
    // Off its route now, so start from whichever corner is nearest.
    const at = nodes.reduce((b, _n, k) => (dn(k) < dn(b) ? k : b), 0);
    let best = at, bd = -1;
    for (const n of this.adj[at] ?? []) {
      const d = Math.hypot(nodes[n][0] - t.x, nodes[n][1] - t.z);
      if (d > bd) { bd = d; best = n; }
    }
    w.from = at;
    w.to = best;
  }

  /**
   * Market queues from the clock (G10): the same customers stand in the same
   * lines for every player, moving up one place every few seconds of haggling.
   * Each stall draws on its own share of the walkers out today.
   */
  private assignQueues(clock: number, outN: number): void {
    for (const q of this.queues) q.line = [];
    for (const w of this.walkers) w.shop = -1;
    if (!this.market || !this.queues.length) return;
    const want = this.grand ? MARKET.grandQueue : MARKET.queue;
    const day = dayIndex(clock);
    const epoch = Math.floor((clock - day * ROUTINE.daySeconds) / QUEUE_EPOCH);
    const pools: number[][] = this.queues.map(() => []);
    for (let i = 0; i < outN; i++) if (!this.walkers[i].stand) pools[i % this.queues.length].push(i);
    this.queues.forEach((q, s) => {
      const pool = pools[s];
      const { slots, coming } = queueAt(pool.length, want, epoch, s + day * 31);
      slots.forEach((m, j) => {
        const w = this.walkers[pool[m]];
        if (w.flee > 0 || w.cheer > -1 || w.thank > 0) return;
        w.shop = s;
        w.slot = j;
        q.line.push(pool[m]);
      });
      // The next customer walks up to wait behind the line.
      if (coming >= 0) {
        const w = this.walkers[pool[coming]];
        if (w.flee <= 0 && w.cheer <= -1 && w.thank === 0) { w.shop = s; w.slot = want; }
      }
    });
  }

  /** Walk straight toward a point; true on arrival. */
  private walkTo(w: CrowdWalker, x: number, z: number, pace: number, dt: number): boolean {
    const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz);
    if (d < 0.4) return true;
    w.speed = pace;
    const step = Math.min(d, pace * dt);
    w.x += (dx / d) * step;
    w.z += (dz / d) * step;
    w.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw)) * Math.min(1, dt * 8);
    w.phase += pace * dt * 2.4;
    return false;
  }

  /** Walk straight to the place in line, then stand facing the counter. */
  private queueStep(w: CrowdWalker, dt: number): void {
    const q = this.queues[w.shop];
    const spot = queueSpot(q.stall, w.slot);
    const dx = spot.x - w.x, dz = spot.z - w.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.25) {
      w.speed += (w.walk - w.speed) * Math.min(1, dt * 3);
      const step = Math.min(d, w.speed * dt);
      w.x += (dx / d) * step;
      w.z += (dz / d) * step;
      w.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw)) * Math.min(1, dt * 6);
      w.phase += w.speed * dt * 2.4;
    } else {
      w.speed = Math.max(0, w.speed - dt * 4);
      w.yaw += Math.atan2(Math.sin(spot.yaw - w.yaw), Math.cos(spot.yaw - w.yaw)) * Math.min(1, dt * 4);
    }
  }

  private hide(i: number): void {
    this.figs!.hide(i);
  }

  private pose(i: number, w: CrowdWalker, swing: number, haggle = false): void {
    this.figs!.pose(i, { x: w.x, y: this.host.groundAt(w.x, w.z), z: w.z, yaw: w.yaw, scale: w.scale, lower: w.lower, swing, wave: haggle, t: this.frame / 60 });
  }

  /** Lend full characters to the walkers nearest the camera; take them back as they drift off. */
  private borrow(camera: THREE.Vector3, outN: number): void {
    for (const b of this.pool) {
      if (b.walker < 0) continue;
      const w = this.walkers[b.walker];
      if (!w || w.home || b.walker >= outN || Math.hypot(w.x - camera.x, w.z - camera.z) > CROWD.release) {
        if (w) w.full = -1;
        b.walker = -1;
        b.model.setVisible(false);
      }
    }
    // Only check for new promotions a few times a second.
    if (this.frame % 6 !== 0) return;
    for (let i = 0; i < outN; i++) {
      const w = this.walkers[i];
      if (w.full >= 0 || Math.hypot(w.x - camera.x, w.z - camera.z) > CROWD.promote) continue;
      let slot = this.pool.findIndex((b) => b.walker < 0);
      if (slot < 0 && this.pool.length < CROWD.pool) {
        const model = new HeroModel(w.look);
        model.freeze();
        model.rig.socketL.visible = false;
        model.addTo(this.group);
        this.pool.push({ model, anim: defaultAnimInput(this.host.groundAt), walker: -1 });
        slot = this.pool.length - 1;
      } else if (slot >= 0) this.pool[slot].model.applyLook(w.look);
      if (slot < 0) return;
      const b = this.pool[slot];
      b.walker = i;
      w.full = slot;
      b.model.setVisible(true);
    }
  }

  private driveFull(b: Borrowed, w: CrowdWalker, dt: number): void {
    const y = this.host.groundAt(w.x, w.z);
    b.model.root.position.set(w.x, y, w.z);
    b.model.root.rotation.y = w.yaw;
    const a = b.anim;
    a.dt = dt;
    a.speed = w.speed;
    a.moveX = 0;
    a.moveZ = 1;
    a.sprint = w.speed > 3;
    a.crouch = 0;
    a.lookYaw = 0;
    // Standing about: chat in a group, or haggle at a stall.
    const want = w.speed > 0.3 ? -1 : w.thank === 2 ? POSE.ayubowan : w.cheer >= 0 ? POSE.cheer : w.shop >= 0 ? (w.slot === 0 ? POSE.point : -1) : w.stand ? POSE.talk : -1;
    if (a.emote !== want) {
      a.emote = want;
      a.emoteT = 0;
    } else a.emoteT += dt;
    if (a.emote === POSE.point && a.emoteT > 2.3) a.emoteT = 0;
    b.model.update(a, _dir.set(Math.sin(w.yaw), 0, Math.cos(w.yaw)), false);
  }
}
