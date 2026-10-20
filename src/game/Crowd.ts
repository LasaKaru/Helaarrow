import * as THREE from 'three';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { toonUnique } from '../render/Materials';
import { CROWD, stepAside, stepWalker, type Walker } from '../../shared/crowd';
import { FLEE_RADIUS, MARKET, RUN_SPEED, ROUTINE, civilianLook, dayIndex, isGrandMarket, isMarketDay, outFraction, queueSpot, rng } from '../../shared/civilians';
import { POSE } from '../../shared/emotes';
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

/** The parts of a crowd figure, each one InstancedMesh for the whole crowd. */
const PARTS = ['torso', 'lower', 'legL', 'legR', 'armL', 'armR', 'head', 'hair'] as const;
type Part = (typeof PARTS)[number];

function partGeometry(p: Part): THREE.BufferGeometry {
  switch (p) {
    case 'torso': return new THREE.CylinderGeometry(0.2, 0.16, 0.58, 8).translate(0, 1.15, 0);
    case 'lower': return new THREE.CylinderGeometry(0.19, 0.29, 0.5, 8).translate(0, -0.25, 0);
    case 'legL': case 'legR': return new THREE.CylinderGeometry(0.068, 0.055, 0.84, 6).translate(0, -0.42, 0);
    case 'armL': case 'armR': return new THREE.CylinderGeometry(0.05, 0.042, 0.6, 6).translate(0, -0.3, 0);
    case 'head': return new THREE.SphereGeometry(0.115, 10, 8).translate(0, 1.6, 0);
    case 'hair': return new THREE.SphereGeometry(0.125, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 0.95, 1.06).translate(0, 1.63, -0.015);
  }
}

const _m = new THREE.Matrix4();
const _base = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _rot = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const _dir = new THREE.Vector3();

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
  private meshes: Record<Part, THREE.InstancedMesh> | null = null;
  private pool: Borrowed[] = [];
  private frame = 0;
  private threatT = 0;
  private threats: THREE.Vector3[] = [];
  /** Walkers out on an ordinary day; the rest only come for a grand market. */
  private normal = 0;
  private queues: Queue[] = [];
  private market = false;
  private grand = false;
  private refillT = 0;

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
    const meshes = {} as Record<Part, THREE.InstancedMesh>;
    for (const p of PARTS) {
      const mesh = new THREE.InstancedMesh(partGeometry(p), toonUnique(0xffffff), count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      meshes[p] = mesh;
      this.group.add(mesh);
    }
    this.meshes = meshes;
    const c = new THREE.Color();
    // Gathering places: groups of three to six stand around each one.
    // Groups gather round plazas, benches and doors; the stalls are kept clear for the market queues.
    const open = city.spots.filter((sp) => sp.kind !== 'stall');
    const spots = open.length ? open : city.nodes.map(([x, z]) => ({ x, z, yaw: 0, kind: 'plaza' as const }));
    const standers = Math.round(normal * 0.3);
    this.queues = city.spots.filter((sp) => sp.kind === 'stall').map((st) => ({ stall: st, line: [], t: 0 }));
    for (let i = 0; i < count; i++) {
      const { look } = civilianLook(city.def.style, seed * 101 + 1000 + i);
      const from = Math.floor(this.rand() * city.nodes.length);
      const nbrs = this.adj[from];
      const to = nbrs.length ? nbrs[Math.floor(this.rand() * nbrs.length)] : from;
      const [ax, az] = city.nodes[from], [bx, bz] = city.nodes[to];
      const t = this.rand();
      const w: CrowdWalker = {
        x: ax + (bx - ax) * t, z: az + (bz - az) * t, yaw: Math.atan2(bx - ax, bz - az), from, to,
        lane: (this.rand() < 0.5 ? -1 : 1) * (0.5 + this.rand() * 1.8), walk: 1.05 + this.rand() * 0.6, speed: 0,
        pause: this.rand() < 0.2 ? this.rand() * 5 : 0, phase: this.rand() * 6.28,
        look, scale: look.height, lower: look.outfit === 'robe' ? 1 : look.outfit === 'pants' ? 2 : 0, flee: 0, full: -1, home: false, stand: false, shop: -1, slot: 0,
      };
      if (i < standers) {
        // A ring of people facing the middle of their group.
        const sp = spots[Math.floor(i / 4) % spots.length];
        const a = (i % 4) / 4 * Math.PI * 2 + this.rand() * 0.6;
        const r = 1.1 + this.rand() * 0.7;
        const ox = sp.kind === 'stall' || sp.kind === 'door' ? Math.sin(sp.yaw) * 2.2 : 0, oz = sp.kind === 'stall' || sp.kind === 'door' ? Math.cos(sp.yaw) * 2.2 : 0;
        w.x = sp.x + ox + Math.sin(a) * r;
        w.z = sp.z + oz + Math.cos(a) * r;
        w.yaw = Math.atan2(sp.x + ox - w.x, sp.z + oz - w.z);
        w.stand = true;
        w.from = w.to = city.nodes.reduce((best, n, k) => (Math.hypot(n[0] - w.x, n[1] - w.z) < Math.hypot(city.nodes[best][0] - w.x, city.nodes[best][1] - w.z) ? k : best), 0);
      }
      this.walkers.push(w);
      meshes.torso.setColorAt(i, c.set(look.top));
      meshes.armL.setColorAt(i, c.set(look.top));
      meshes.armR.setColorAt(i, c.set(look.top));
      meshes.lower.setColorAt(i, c.set(look.skirt));
      meshes.legL.setColorAt(i, c.set(look.legs));
      meshes.legR.setColorAt(i, c.set(look.legs));
      meshes.head.setColorAt(i, c.set(look.skin));
      meshes.hair.setColorAt(i, c.set(look.hair));
    }
    for (const p of PARTS) if (meshes[p].instanceColor) meshes[p].instanceColor!.needsUpdate = true;
  }

  clear(): void {
    if (this.meshes) {
      for (const p of PARTS) {
        const m = this.meshes[p];
        this.group.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
    }
    this.meshes = null;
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

  /** Walkers within r metres of a point (crowd blending). */
  near(x: number, z: number, r: number): number {
    let n = 0;
    for (const w of this.walkers) if (!w.home && Math.hypot(w.x - x, w.z - z) < r) n++;
    return n;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const city = this.city, meshes = this.meshes;
    if (!city || !meshes) return;
    this.frame++;
    const cam = Math.hypot(camera.x - city.def.x, camera.z - city.def.z);
    const visible = cam < city.def.r + CROWD.draw;
    this.group.visible = visible;
    if (!visible) return;
    const p = this.host.playerPos();
    const rain = this.host.rain();
    const pace = 1 + rain * (ROUTINE.rainHurry - 1);
    // Market days: queues at the stalls; every third one is a grand market and the whole town turns out.
    const day = dayIndex(this.host.clock());
    const night = this.host.night();
    const market = isMarketDay(day) && night < ROUTINE.nightHome;
    this.grand = market && isGrandMarket(day);
    if (market !== this.market) {
      this.market = market;
      if (!market) this.closeMarket();
    }
    // Most people go home at night: the last walkers in the list stay in first.
    const outN = Math.round((this.grand ? this.walkers.length : this.normal) * outFraction(night));
    if (this.market) this.runMarket(dt, outN);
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
      if (w.home && w.shop >= 0) this.leaveQueue(i);
      if (w.home) {
        this.hide(i);
        continue;
      }
      // Scatter from Yakshas: run on, away from the nearest one.
      for (const t of this.threats) {
        if (Math.hypot(t.x - w.x, t.z - w.z) < FLEE_RADIUS) {
          if (w.flee <= 0) this.turnAway(w, t);
          w.flee = 4;
          w.pause = 0;
          break;
        }
      }
      if (w.flee > 0) w.flee -= dt;
      if (w.shop >= 0 && w.flee > 0) this.leaveQueue(i);
      if (w.shop >= 0) {
        this.queueStep(w, dt);
        stepAside(w, p.x, p.z, CROWD.personal);
      } else if (w.stand && w.flee > 0) {
        // A group breaks up when Yakshas come: everyone takes to the streets.
        w.stand = false;
        const nb = this.adj[w.from] ?? [];
        if (nb.length) w.to = nb[0];
      }
      if (w.shop >= 0) { /* moved above */ } else if (!w.stand) {
        stepWalker(w, city.nodes, this.adj, dt, this.rand, w.flee > 0 ? RUN_SPEED / w.walk : pace, w.flee > 0 ? undefined : [city.def.x, city.def.z]);
        stepAside(w, p.x, p.z, CROWD.personal);
      } else w.speed = 0;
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
    }
    for (const part of PARTS) meshes[part].instanceMatrix.needsUpdate = true;
  }

  /** Head for the neighbour node that leads away from a threat. */
  private turnAway(w: CrowdWalker, t: THREE.Vector3): void {
    const nodes = this.city!.nodes;
    const dn = (n: number): number => Math.hypot(nodes[n][0] - w.x, nodes[n][1] - w.z);
    const at = dn(w.from) < dn(w.to) ? w.from : w.to;
    let best = at, bd = -1;
    for (const n of this.adj[at] ?? []) {
      const d = Math.hypot(nodes[n][0] - t.x, nodes[n][1] - t.z);
      if (d > bd) { bd = d; best = n; }
    }
    w.from = at;
    w.to = best;
  }

  /** Keep every stall's line topped up and move it along as shoppers finish. */
  private runMarket(dt: number, outN: number): void {
    const want = this.grand ? MARKET.grandQueue : MARKET.queue;
    for (const q of this.queues) {
      const head = q.line[0];
      if (head === undefined) continue;
      const hw = this.walkers[head];
      if (hw && Math.hypot(hw.x - queueSpot(q.stall, 0).x, hw.z - queueSpot(q.stall, 0).z) < 0.5) q.t -= dt;
      if (q.t <= 0) this.leaveQueue(head);
    }
    this.refillT -= dt;
    if (this.refillT > 0) return;
    this.refillT = 1.5;
    for (let s = 0; s < this.queues.length; s++) {
      const q = this.queues[s];
      while (q.line.length < want) {
        // The nearest passer-by who is out walking joins the back of the line.
        let best = -1, bd = 40;
        const back = queueSpot(q.stall, q.line.length);
        for (let i = 0; i < outN; i++) {
          const w = this.walkers[i];
          if (w.shop >= 0 || w.stand || w.flee > 0 || w.home) continue;
          const d = Math.hypot(w.x - back.x, w.z - back.z);
          if (d < bd) { bd = d; best = i; }
        }
        if (best < 0) break;
        const w = this.walkers[best];
        w.shop = s;
        w.slot = q.line.length;
        w.pause = 0;
        if (q.line.length === 0) q.t = MARKET.haggle[0] + this.rand() * (MARKET.haggle[1] - MARKET.haggle[0]);
        q.line.push(best);
      }
    }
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

  /** A shopper is done (or frightened off): back to the streets, and the line moves up. */
  private leaveQueue(i: number): void {
    const w = this.walkers[i];
    const q = this.queues[w.shop];
    if (!q) return;
    const k = q.line.indexOf(i);
    if (k >= 0) q.line.splice(k, 1);
    q.line.forEach((wi, n) => { this.walkers[wi].slot = n; });
    if (k === 0) q.t = MARKET.haggle[0] + this.rand() * (MARKET.haggle[1] - MARKET.haggle[0]);
    w.shop = -1;
    w.slot = 0;
    const nodes = this.city!.nodes;
    let near = 0, nd = Infinity;
    nodes.forEach(([x, z], n) => { const d = Math.hypot(x - w.x, z - w.z); if (d < nd) { nd = d; near = n; } });
    w.from = near;
    w.to = (this.adj[near] ?? [near])[Math.floor(this.rand() * (this.adj[near]?.length || 1))] ?? near;
  }

  /** Market's over: everyone in line goes about their day. */
  private closeMarket(): void {
    for (const q of this.queues) for (const i of [...q.line]) this.leaveQueue(i);
  }

  private hide(i: number): void {
    const m = this.meshes!;
    for (const part of PARTS) m[part].setMatrixAt(i, _zero);
  }

  /** Write one walker's eight part matrices. */
  private pose(i: number, w: CrowdWalker, swing: number, haggle = false): void {
    const m = this.meshes!;
    const y = this.host.groundAt(w.x, w.z);
    _q.setFromEuler(_e.set(0, w.yaw, 0));
    _base.compose(_p.set(w.x, y, w.z), _q, _s.set(w.scale, w.scale, w.scale));
    m.torso.setMatrixAt(i, _base);
    m.head.setMatrixAt(i, _base);
    m.hair.setMatrixAt(i, _base);
    // Lower body: a short skirt, a long robe, or just the hips over trousers.
    const ly = w.lower === 1 ? 0.92 : 0.9, ls = w.lower === 1 ? 1.75 : w.lower === 2 ? 0.34 : 1;
    _local.makeScale(1, ls, 1).setPosition(0, ly, 0);
    m.lower.setMatrixAt(i, _m.multiplyMatrices(_base, _local));
    const limb = (part: Part, x: number, yy: number, angle: number): void => {
      _rot.makeRotationX(angle);
      _local.makeTranslation(x, yy, 0).multiply(_rot);
      m[part].setMatrixAt(i, _m.multiplyMatrices(_base, _local));
    };
    limb('legL', 0.095, 0.86, swing);
    limb('legR', -0.095, 0.86, -swing);
    limb('armL', 0.235, 1.4, -swing * 0.8);
    // Haggling at the counter: one hand up and waving the price away.
    limb('armR', -0.235, 1.4, haggle ? -1.5 + Math.sin(this.frame * 0.12 + i) * 0.35 : swing * 0.8);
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
    const want = w.speed > 0.3 ? -1 : w.shop >= 0 ? (w.slot === 0 ? POSE.point : -1) : w.stand ? POSE.talk : -1;
    if (a.emote !== want) {
      a.emote = want;
      a.emoteT = 0;
    } else a.emoteT += dt;
    if (a.emote === POSE.point && a.emoteT > 2.3) a.emoteT = 0;
    b.model.update(a, _dir.set(Math.sin(w.yaw), 0, Math.cos(w.yaw)), false);
  }
}
