import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Figures, lowerShape } from './Figures';
import { toonUnique } from '../render/Materials';
import { civilianLook, rng } from '../../shared/civilians';
import { STROLL, activityAt, type Activity } from '../../shared/routines';
import { VILLAGE_LIFE, findShores, lifeCounts, tagStep, type Kid } from '../../shared/villagelife';
import type { CityStyle } from '../../shared/terrain';
import type { CrowdQuality } from '../../shared/crowd';
import type { PlayerLook } from '../../shared/protocol';
import type { VillageInfo } from '../world/Village';
import { hypot } from '../../shared/fastmath';

export interface VillageLifeHost {
  groundAt(x: number, z: number): number;
  waterAt(x: number, z: number): number | null;
  /** Are Yakshas within `r` of a point? */
  threatNear(pos: THREE.Vector3, r: number): boolean;
  dayPhase(): number | null;
  /** The shared clock (G10): farmers are at the same place in their row for every player. */
  clock(): number;
}

type Kind = 'farmer' | 'kid' | 'washer' | 'fisher';

interface Member {
  kind: Kind;
  village: number;
  look: PlayerLook;
  scale: number;
  lower: 0 | 1 | 2;
  /** Where they work (field row centre, shore spot, or the well for children) and which way they face there. */
  work: [number, number];
  face: number;
  /** Their doorway: where they go when the day ends or Yakshas come. */
  door: [number, number];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  phase: number;
  /** Indoors right now. */
  inside: boolean;
  /** Farmers: which way along the row they are shuffling, and the middle of their row. */
  dir: number;
  row: [number, number];
  /** Children: index into the village's tag game. */
  kid: number;
  hat: boolean;
}

interface Game {
  kids: Kid[];
  members: number[];
  it: number;
  hub: [number, number];
}

/** Villages dress like their region's city (same map as Villagers). */
const STYLE: Record<string, CityStyle> = { gassho: 'edo', minka: 'edo', choga: 'hanok', giwa: 'hanok', gama: 'sinhala', yurt: 'oasis', adobe: 'oasis', stilt: 'khmer', stone: 'dzong', tent: 'dzong', bagan: 'burmese' };
/** Paddy farmers wear wide straw hats here. */
const HATS = new Set(['gassho', 'minka', 'choga', 'gama', 'stilt', 'bagan']);

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _r2 = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Village life (G4): farmers stooped over the fields under straw hats,
 * children playing tag round the well, people washing clothes and fishing
 * at the nearest water — all batched figures. They keep the day's routine
 * (home at night, the children out till dusk) and run indoors when Yakshas
 * come near.
 */
export class VillageLife {
  readonly group = new THREE.Group();
  private members: Member[] = [];
  private games: Game[] = [];
  private centres: THREE.Vector3[] = [];
  private figs: Figures | null = null;
  private hats: THREE.InstancedMesh | null = null;
  private rods: THREE.InstancedMesh | null = null;
  private rand = rng(1);
  private frame = 0;
  private time = 0;
  private threatT = 0;
  private scared: boolean[] = [];

  constructor(private readonly host: VillageLifeHost) {}

  get count(): number {
    return this.members.length;
  }

  /** How many of each kind, and how many are out of doors (tests). */
  get stats(): Record<Kind, number> & { out: number } {
    const out = { farmer: 0, kid: 0, washer: 0, fisher: 0, out: 0 };
    for (const m of this.members) {
      out[m.kind]++;
      if (!m.inside) out.out++;
    }
    return out;
  }

  /** Positions of everyone (tests). */
  positions(): { kind: Kind; x: number; z: number; inside: boolean; village: number }[] {
    return this.members.map((m) => ({ kind: m.kind, x: m.x, z: m.z, inside: m.inside, village: m.village }));
  }

  /** The child who is "it" in each village's game of tag (tests). */
  get chasers(): number[] {
    return this.games.map((g) => g.it);
  }

  /** Villagers out of doors within r of a point (crowd sound, G7). */
  near(x: number, z: number, r: number): number {
    let n = 0;
    for (const m of this.members) if (!m.inside && hypot(m.x - x, m.z - z) < r) n++;
    return n;
  }

  /** Distance to the nearest child out playing (Infinity if none). */
  nearestKid(x: number, z: number): number {
    let d = Infinity;
    for (const m of this.members) if (m.kind === 'kid' && !m.inside && m.speed > 0.5) d = Math.min(d, hypot(m.x - x, m.z - z));
    return d;
  }

  load(villages: VillageInfo[], density: number, quality: CrowdQuality, seed: number): void {
    this.clear();
    const n = lifeCounts(density, quality);
    this.rand = rng(seed * 19 + 3);
    villages.forEach((vi, v) => {
      const style = STYLE[vi.def.style] ?? 'edo';
      const doors = vi.spots.filter((s) => s.kind === 'door');
      const hub = vi.spots.find((s) => s.kind === 'well') ?? vi.spots.find((s) => s.kind === 'chat') ?? { x: vi.def.x, z: vi.def.z, yaw: 0 };
      this.centres.push(new THREE.Vector3(vi.def.x, vi.y, vi.def.z));
      this.scared.push(false);
      let k = 0;
      const add = (kind: Kind, work: [number, number], face: number): Member => {
        const { look } = civilianLook(style, seed * 53 + v * 211 + k++ * 7);
        const door = doors.length ? doors[Math.floor(this.rand() * doors.length)] : hub;
        const m: Member = {
          kind, village: v, look, scale: kind === 'kid' ? 0.58 + this.rand() * 0.1 : look.height, lower: lowerShape(look), work, face, door: [door.x, door.z],
          x: work[0], z: work[1], yaw: face, speed: 0, phase: this.rand() * 6.28, inside: false, dir: this.rand() < 0.5 ? 1 : -1, row: [work[0], work[1]], kid: -1,
          hat: kind === 'farmer' && HATS.has(vi.def.style),
        };
        this.members.push(m);
        return m;
      };
      // Farmers spread across each field, in rows.
      for (const f of vi.spots.filter((s) => s.kind === 'field')) {
        const lx = Math.cos(f.yaw), lz = -Math.sin(f.yaw);
        const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
        for (let i = 0; i < n.farmersPerField; i++) {
          const across = (i - (n.farmersPerField - 1) / 2) * 1.6;
          const along = (this.rand() - 0.5) * VILLAGE_LIFE.row * 1.6;
          add('farmer', [f.x + fx * across + lx * along, f.z + fz * across + lz * along], f.yaw);
        }
      }
      // Children playing tag round the well.
      const game: Game = { kids: [], members: [], it: 0, hub: [hub.x, hub.z] };
      for (let i = 0; i < n.children; i++) {
        const a = (i / Math.max(1, n.children)) * Math.PI * 2;
        const m = add('kid', [hub.x + Math.sin(a) * 3, hub.z + Math.cos(a) * 3], a);
        m.kid = game.kids.length;
        game.kids.push({ x: m.x, z: m.z, yaw: a + Math.PI / 2, speed: 0, wait: i === 0 ? 1 : 0 });
        game.members.push(this.members.length - 1);
      }
      this.games.push(game);
      // Washing and fishing at the water's edge.
      const shores = findShores(vi.def.x, vi.def.z, vi.def.r, (x, z) => this.host.waterAt(x, z));
      for (const sh of shores) {
        const lx = Math.cos(sh.yaw), lz = -Math.sin(sh.yaw);
        // The shore curves: step each place back from the water until it is dry.
        const dry = (along: number): [number, number] => {
          let x = sh.x + lx * along, z = sh.z + lz * along;
          for (let k2 = 0; k2 < 20 && this.host.waterAt(x, z) !== null; k2++) { x -= Math.sin(sh.yaw); z -= Math.cos(sh.yaw); }
          return [x, z];
        };
        for (let i = 0; i < n.washers; i++) add('washer', dry(i * 1.3 - 0.6), sh.yaw);
        for (let i = 0; i < n.fishers; i++) add('fisher', dry(4 + i * 3), sh.yaw);
      }
    });
    if (!this.members.length) return;
    const figs = new Figures(this.group, this.members.length);
    this.members.forEach((m, i) => figs.setLook(i, m.look));
    figs.commitColors();
    this.figs = figs;
    // Wide conical straw hats, and fishing rods with a line hanging from the tip.
    const hatGeo = new THREE.ConeGeometry(0.36, 0.2, 12).translate(0, 1.79, 0);
    this.hats = this.instanced(hatGeo, 0xd8bc78);
    // The rod points along +y from the hands; the line hangs from its tip.
    const rod = new THREE.CylinderGeometry(0.012, 0.022, 3, 4).translate(0, 1.5, 0);
    const line = new THREE.CylinderGeometry(0.004, 0.004, 1.8, 3).rotateX(-1.1).translate(0, 2.59, 0.8);
    this.rods = this.instanced(mergeGeometries([rod, line], false), 0x6a4a2a);
    rod.dispose();
    line.dispose();
  }

  private instanced(geo: THREE.BufferGeometry, color: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, toonUnique(color), this.members.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    for (let i = 0; i < this.members.length; i++) mesh.setMatrixAt(i, _zero);
    this.group.add(mesh);
    return mesh;
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    for (const mesh of [this.hats, this.rods]) {
      if (!mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.hats = this.rods = null;
    this.members = [];
    this.games = [];
    this.centres = [];
    this.scared = [];
  }

  /** Should this member be indoors for this hour? */
  private wantsHome(m: Member, act: Activity): boolean {
    if (this.scared[m.village]) return true;
    if (act === 'home') return m.kind !== 'fisher';
    // Children play on till dusk; the farmers and washers knock off when the village gathers at the well.
    if (act === 'gather') return m.kind === 'farmer' || m.kind === 'washer';
    if (act === 'rise') return m.kind === 'kid';
    return false;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const figs = this.figs;
    if (!figs) return;
    this.frame++;
    this.time += dt;
    const act = activityAt(this.host.dayPhase());
    this.threatT -= dt;
    if (this.threatT <= 0) {
      this.threatT = 0.5;
      this.centres.forEach((c, v) => { this.scared[v] = this.host.threatNear(c, VILLAGE_LIFE.flee); });
    }
    // Children at play.
    this.games.forEach((g, v) => {
      if (this.scared[v] || act === 'home' || act === 'rise') return;
      const playing = g.members.filter((mi) => this.atWork(this.members[mi]));
      if (playing.length < 2) return;
      const before = g.it;
      g.it = tagStep(g.kids, g.it, g.hub, dt, this.rand);
      if (g.it !== before) g.kids[g.it].wait = 1.2;
      for (const mi of g.members) {
        const m = this.members[mi], k = g.kids[m.kid];
        if (!this.atWork(m)) continue;
        m.x = k.x;
        m.z = k.z;
        m.yaw = k.yaw;
        m.speed = k.speed;
        m.work = [k.x, k.z];
      }
    });
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      const home = this.wantsHome(m, act);
      const goal = home ? m.door : m.work;
      const gx = goal[0] - m.x, gz = goal[1] - m.z, gd = hypot(gx, gz);
      if (gd > 0.4) {
        // Walking to work or home (running, if Yakshas came).
        m.inside = false;
        const pace = this.scared[m.village] ? 4.2 : m.kind === 'kid' ? 2.2 : STROLL;
        const step = Math.min(gd, pace * dt);
        m.x += (gx / gd) * step;
        m.z += (gz / gd) * step;
        m.yaw = Math.atan2(gx, gz);
        m.speed = pace;
      } else if (home) {
        m.inside = true;
        m.speed = 0;
      } else if (m.kind === 'farmer') {
        // Shuffle sideways along the row and back, planting as they go — where in the row comes from the shared clock.
        [m.x, m.z] = m.work = this.rowAt(m, this.host.clock());
        m.yaw = m.face;
        m.speed = 0;
      } else if (m.kind !== 'kid') {
        m.yaw = m.face;
        m.speed = 0;
      }
      this.draw(i, m, camera);
    }
    figs.commit();
    if (this.hats) this.hats.instanceMatrix.needsUpdate = true;
    if (this.rods) this.rods.instanceMatrix.needsUpdate = true;
  }

  /** At their place of work (or play), not walking to or from it. */
  private atWork(m: Member): boolean {
    return !m.inside && hypot(m.work[0] - m.x, m.work[1] - m.z) < 0.5;
  }

  /** A farmer's place along their row at a clock time: back and forth at a shuffle, each starting at their own point. */
  private rowAt(m: Member, clock: number): [number, number] {
    const lx = Math.cos(m.face), lz = -Math.sin(m.face);
    const period = (VILLAGE_LIFE.row * 4) / VILLAGE_LIFE.shuffle;
    const u = (((clock / period + m.phase / 6.283) % 1) + 1) % 1;
    // A triangle wave: out to one end of the row, back past the middle to the other, and home.
    const along = VILLAGE_LIFE.row * (u < 0.25 ? u * 4 : u < 0.75 ? 2 - u * 4 : u * 4 - 4);
    return [m.row[0] + lx * along, m.row[1] + lz * along];
  }

  private draw(i: number, m: Member, camera: THREE.Vector3): void {
    const figs = this.figs!;
    const d = hypot(m.x - camera.x, m.z - camera.z);
    if (m.inside || d > VILLAGE_LIFE.draw) {
      figs.hide(i);
      this.hats?.setMatrixAt(i, _zero);
      this.rods?.setMatrixAt(i, _zero);
      return;
    }
    const near = d < VILLAGE_LIFE.animate;
    if (!near && (this.frame + i) % 3 !== 0) return;
    const y = this.host.groundAt(m.x, m.z);
    const t = this.time + m.phase;
    const walking = m.speed > 0.3;
    const swing = near && walking ? Math.sin(t * (m.kind === 'kid' ? 9 : 5.5)) * Math.min(1, m.speed / 1.2) * (m.kind === 'kid' ? 0.9 : 0.5) : 0;
    let bend = 0, arms: [number, number] | undefined;
    if (!walking) {
      if (m.kind === 'farmer') {
        // Stooped over the paddy, pressing seedlings in with alternate hands.
        bend = 1.15;
        const a = near ? Math.sin(t * 2.2) * 0.35 : 0;
        arms = [-0.25 + a, -0.25 - a];
      } else if (m.kind === 'washer') {
        // Bent over the water, beating the washing.
        bend = 0.95;
        const a = near ? Math.max(0, Math.sin(t * 3.4)) * 0.9 : 0;
        arms = [-0.6 - a, -0.6 - a];
      } else if (m.kind === 'fisher') {
        arms = [-0.9, -1.0];
      }
    }
    figs.pose(i, { x: m.x, y, z: m.z, yaw: m.yaw, scale: m.scale, lower: m.lower, swing, bend, arms });
    _q.setFromEuler(_e.set(0, m.yaw, 0));
    if (this.hats) {
      if (m.hat) {
        // The hat sits on the stooped head: tilt it with the body.
        _m.compose(_p.set(m.x, y, m.z), _q, _s.set(m.scale, m.scale, m.scale));
        if (bend) _m.multiply(_r.makeTranslation(0, 0.9, 0)).multiply(_r2.makeRotationX(bend)).multiply(_r.makeTranslation(0, -0.9, 0));
        this.hats.setMatrixAt(i, _m);
      } else this.hats.setMatrixAt(i, _zero);
    }
    if (this.rods) {
      if (m.kind === 'fisher' && !walking) {
        // Held out over the water from the hands, dipping now and then as a fish nibbles.
        const dip = near ? Math.max(0, Math.sin(t * 0.7)) ** 8 * 0.25 : 0;
        _m.compose(_p.set(m.x, y, m.z), _q, _s.set(1, 1, 1));
        _m.multiply(_r.makeTranslation(0, 1.15 * m.scale, 0.35)).multiply(_r2.makeRotationX(1.1 + dip));
        this.rods.setMatrixAt(i, _m);
      } else this.rods.setMatrixAt(i, _zero);
    }
  }
}
