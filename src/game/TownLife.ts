import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Figures, lowerShape } from './Figures';
import { toonRamp } from '../render/Materials';
import { civilianLook, rng } from '../../shared/civilians';
import { HOUSES, TOWN, chaserStep, henStep, houseToWorld, laundryLine, newChaser, newHen, smokeStrength, stallsOpen, townCounts, washingOut, type Chaser, type Hen } from '../../shared/townlife';
import type { CityStyle } from '../../shared/terrain';
import type { CrowdQuality } from '../../shared/crowd';
import type { CityInfo } from '../world/City';
import type { VillageInfo } from '../world/Village';

export interface TownLifeHost {
  groundAt(x: number, z: number): number;
  /** Solid already (a house, a wall, a jar). */
  blocked(x: number, z: number): boolean;
  /** How dark it is (0 day … 0.85 full night) and how hard it rains (0–1). */
  night(): number;
  rain(): number;
  wind(): number;
  /** Day phase 0..1 (0 noon, 0.5 midnight), or null without the day cycle. */
  dayPhase(): number | null;
  playerPos(): THREE.Vector3;
  /** Are Yakshas within `r` of a point? */
  threatNear(pos: THREE.Vector3, r: number): boolean;
  /** Drawn in ink on paper (the default look), where pale smoke would not show: it is brushed in darker. */
  inkLook(): boolean;
  /** A startled hen close enough to hear. */
  cluck(): void;
}

/** Villages dress like their region's city. */
const STYLE: Record<string, CityStyle> = {
  gassho: 'edo', minka: 'edo', choga: 'hanok', giwa: 'hanok', gama: 'sinhala', yurt: 'oasis', adobe: 'oasis', stilt: 'khmer', stone: 'dzong', tent: 'dzong', bagan: 'burmese',
  izba: 'terem', fachwerk: 'rhenish', konak: 'ottoman', chata: 'polish', mas: 'parisian',
};

interface Stall {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 0 open … 1 covered and shuttered. */
  shut: number;
  /** Seconds after the market's hour that this stallholder gets round to it. */
  lag: number;
}

interface Vent {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface Line {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  y: number;
  yaw: number;
}

interface Flock {
  home: [number, number];
  centre: THREE.Vector3;
  doors: [number, number][];
  hens: Hen[];
  /** Each hen's roost (index into doors), tint and size. */
  roost: number[];
  kids: Chaser[];
  kidDoor: number[];
  kidLower: (0 | 1 | 2)[];
  scared: boolean;
  /** First instance of this flock's hens and children in the batches. */
  hen0: number;
  kid0: number;
}

const WIND = new THREE.Vector2(0.86, 0.5);
const CANVAS = [0xd9cdb0, 0xc9b890, 0xb8a888, 0xcfc4a8];
const WARES = [0xb5532e, 0xd49a3a, 0x5d7f58, 0x8a5a3a, 0xc8b8a0];
const BOLTS = [0xb8332e, 0x2f4a7a, 0xe0a030, 0xece4d2, 0x4f7a5a, 0x7a3a6a];
const WASH = [0xf2eee4, 0xe6d9c0, 0xb8443a, 0x3d5a8c, 0xe2b04a, 0x6f9a6a, 0xd9d2e0];
const HEN_TINT = [0xffffff, 0xf0e0c0, 0xc08850, 0x8a5634, 0x4a423e];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/** Paint a geometry one colour (vertex colours), for merging. */
function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** A hen facing +Z, feet on the ground: white so the instance tint colours her, comb and beak painted. */
function henGeometry(): THREE.BufferGeometry {
  const white = 0xffffff, shade = 0xd8d0c4, red = 0xd23a2c, beak = 0xe8a030;
  return mergeGeometries([
    paint(new THREE.SphereGeometry(0.16, 9, 7).scale(0.82, 0.86, 1.18).translate(0, 0.25, -0.01), white),
    paint(new THREE.SphereGeometry(0.095, 8, 6).translate(0, 0.35, 0.13), white),
    paint(new THREE.SphereGeometry(0.066, 8, 6).translate(0, 0.44, 0.18), white),
    paint(new THREE.ConeGeometry(0.026, 0.075, 5).rotateX(Math.PI / 2).translate(0, 0.43, 0.26), beak),
    paint(new THREE.BoxGeometry(0.022, 0.06, 0.09).translate(0, 0.51, 0.17), red),
    paint(new THREE.SphereGeometry(0.024, 5, 4).translate(0, 0.385, 0.225), red),
    paint(new THREE.ConeGeometry(0.1, 0.24, 6).rotateX(-0.95).translate(0, 0.37, -0.2), shade),
    paint(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 4).translate(0.05, 0.07, 0), beak),
    paint(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 4).translate(-0.05, 0.07, 0), beak),
  ]);
}

/**
 * Living towns (W2): what makes a place look lived in. Market stalls hang
 * out their wares by day and are covered and shuttered when night or a
 * downpour comes (each stallholder in their own time); smoke rises from
 * every village roof and cottage chimney, thickest at breakfast and supper;
 * washing hangs on lines beside the houses and is taken in for rain and
 * dark; and round every village centre hens peck, scatter from your feet,
 * and are chased forever by a child or two.
 */
export class TownLife {
  readonly group = new THREE.Group();
  private stalls: Stall[] = [];
  private covers: THREE.InstancedMesh | null = null;
  private shutters: THREE.InstancedMesh | null = null;
  private pots: THREE.InstancedMesh | null = null;
  private bolts: THREE.InstancedMesh | null = null;
  private open = true;
  private flipT = -1e9;

  private vents: Vent[] = [];
  private puffs = 0;
  private smoke: THREE.InstancedMesh | null = null;
  private strength = 0.55;

  private lines: Line[] = [];
  private posts: THREE.Mesh | null = null;
  private cloths: THREE.InstancedMesh | null = null;
  private clothSeed: number[] = [];
  private washing = 1;

  private flocks: Flock[] = [];
  private henMesh: THREE.InstancedMesh | null = null;
  private figs: Figures | null = null;

  private rand = rng(1);
  private time = 0;
  private threatT = 0;
  private cluckT = 0;

  constructor(private readonly host: TownLifeHost) {
    this.group.name = 'townlife';
  }

  /** What is going on (tests and the debug overlay). */
  state(): {
    stalls: { total: number; shut: number; open: boolean };
    vents: number;
    smoke: number;
    lines: number;
    washing: number;
    hens: { total: number; out: number; fleeing: number };
    chasers: { total: number; out: number; chasing: number };
  } {
    const hens = this.flocks.flatMap((f) => f.hens), kids = this.flocks.flatMap((f) => f.kids);
    return {
      stalls: { total: this.stalls.length, shut: this.stalls.filter((s) => s.shut > 0.99).length, open: this.open },
      vents: this.vents.length,
      smoke: this.strength,
      lines: this.lines.length,
      washing: this.washing,
      hens: { total: hens.length, out: hens.filter((h) => !h.inside).length, fleeing: hens.filter((h) => h.mode === 'flee' && !h.inside).length },
      chasers: { total: kids.length, out: kids.filter((k) => !k.inside).length, chasing: kids.filter((k) => k.mode === 'chase' && !k.inside).length },
    };
  }

  /** Every hen and where she is (tests). */
  hens(): { x: number; z: number; mode: Hen['mode']; inside: boolean; village: number }[] {
    return this.flocks.flatMap((f, v) => f.hens.map((h) => ({ x: h.x, z: h.z, mode: h.mode, inside: h.inside, village: v })));
  }

  /** Where things stand, for pictures and tests: the first stall, vent, washing line and flock. */
  sites(): { stall: Stall | null; vent: Vent | null; line: Line | null; flock: [number, number] | null } {
    return { stall: this.stalls[0] ?? null, vent: this.vents[0] ?? null, line: this.lines[0] ?? null, flock: this.flocks[0]?.home ?? null };
  }

  load(city: CityInfo | null, villages: VillageInfo[], cottageSmoke: [number, number, number][], quality: CrowdQuality, seed: number): void {
    this.clear();
    const n = townCounts(quality);
    const r = (this.rand = rng(seed * 23 + 11));
    const toon = (side: THREE.Side = THREE.FrontSide, vertexColors = false): THREE.MeshToonMaterial => new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp(), side, vertexColors });
    const batch = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, dynamic = true): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
      if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      for (let i = 0; i < Math.max(1, count); i++) mesh.setMatrixAt(i, _zero);
      this.group.add(mesh);
      return mesh;
    };

    // --- Market stalls: a cover over the counter, a shutter down the front, wares hung under the awning. ---
    this.stalls = (city?.stalls ?? []).map((s) => ({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, shut: 0, lag: r() * 14 }));
    if (this.stalls.length) {
      const ns = this.stalls.length;
      this.covers = batch(new THREE.BoxGeometry(3.2, 0.5, 1.9).translate(0, 0.25, 0), toon(), ns);
      this.shutters = batch(new THREE.BoxGeometry(3.3, 1.46, 0.05).translate(0, -0.73, 0), toon(THREE.DoubleSide), ns);
      const pot = mergeGeometries([
        new THREE.CylinderGeometry(0.012, 0.012, 0.34, 4).translate(0, -0.17, 0),
        new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1.15, 1).translate(0, -0.46, 0),
      ]);
      const bolt = mergeGeometries([
        new THREE.CylinderGeometry(0.012, 0.012, 0.1, 4).translate(0, -0.05, 0),
        new THREE.BoxGeometry(0.36, 0.6, 0.035).translate(0, -0.4, 0),
      ]);
      this.pots = batch(pot, toon(), ns * 3);
      this.bolts = batch(bolt, toon(THREE.DoubleSide), ns * 2);
      this.stalls.forEach((_, i) => {
        this.covers!.setColorAt(i, _c.set(CANVAS[Math.floor(r() * CANVAS.length)]));
        this.shutters!.setColorAt(i, _c.set(CANVAS[Math.floor(r() * CANVAS.length)]));
        for (let j = 0; j < 3; j++) this.pots!.setColorAt(i * 3 + j, _c.set(WARES[Math.floor(r() * WARES.length)]));
        for (let j = 0; j < 2; j++) this.bolts!.setColorAt(i * 2 + j, _c.set(BOLTS[Math.floor(r() * BOLTS.length)]));
      });
      this.open = stallsOpen(this.host.night(), this.host.rain(), true);
      for (const s of this.stalls) s.shut = this.open ? 0 : 1;
      this.stalls.forEach((_, i) => this.writeStall(i));
      this.commit(this.covers, this.shutters, this.pots, this.bolts);
      // The stalls are modelled now, wares and awnings and all: the cover, shutter and hung wares drawn for the
      // stall built in code would float about them, so they stay hidden (the market still opens and shuts).
      for (const o of [this.covers, this.shutters, this.pots, this.bolts]) o.visible = false;
    }

    // --- Smoke: every village roof and every cottage chimney. ---
    this.puffs = n.puffs;
    for (const vi of villages) {
      const shape = HOUSES[vi.def.style];
      for (const h of vi.houses) {
        const [x, z] = houseToWorld(h, shape.smoke[0], shape.smoke[2]);
        this.vents.push({ x, y: vi.y + shape.smoke[1], z, phase: r() });
      }
    }
    for (const [x, y, z] of cottageSmoke) this.vents.push({ x, y, z, phase: r() });
    if (this.vents.length) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xd6d1c8, transparent: true, opacity: 0.4, depthWrite: false });
      this.smoke = batch(new THREE.IcosahedronGeometry(0.5, 1), mat, this.vents.length * this.puffs);
      this.smoke.receiveShadow = false;
      this.smoke.renderOrder = 3;
    }

    // --- Washing lines beside every other house, where there is room. ---
    const parts: THREE.BufferGeometry[] = [];
    for (const vi of villages) {
      const shape = HOUSES[vi.def.style];
      const clear = (x: number, z: number): boolean =>
        !this.host.blocked(x, z)
        && vi.spots.every((s) => Math.hypot(s.x - x, s.z - z) > 1.6)
        && vi.houses.every((h) => Math.hypot(h.x - x, h.z - z) > shape.half + 1.2);
      vi.houses.forEach((h, i) => {
        if (i % 2) return;
        for (const side of [1, -1] as const) {
          const { a, b } = laundryLine(h, shape.half, side);
          const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          if (!clear(a[0], a[1]) || !clear(b[0], b[1]) || !clear(mid[0], mid[1])) continue;
          const y = Math.max(this.host.groundAt(a[0], a[1]), this.host.groundAt(b[0], b[1]));
          this.lines.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], y, yaw: h.yaw });
          const H = TOWN.lineHeight;
          for (const [px, pz] of [a, b]) parts.push(new THREE.CylinderGeometry(0.045, 0.06, H + 0.5, 6).translate(px, this.host.groundAt(px, pz) + (H + 0.1) / 2 - 0.2, pz));
          parts.push(new THREE.BoxGeometry(0.025, 0.025, TOWN.line).rotateY(h.yaw).translate(mid[0], y + H - 0.03, mid[1]));
          break;
        }
      });
    }
    if (this.lines.length) {
      this.posts = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshToonMaterial({ color: 0x8a6a48, gradientMap: toonRamp() }));
      this.posts.receiveShadow = true;
      this.group.add(this.posts);
      const total = this.lines.length * TOWN.cloths;
      this.cloths = batch(new THREE.PlaneGeometry(1, 1, 1, 3).translate(0, -0.5, 0), toon(THREE.DoubleSide), total);
      for (let i = 0; i < total; i++) {
        this.cloths.setColorAt(i, _c.set(WASH[Math.floor(r() * WASH.length)]));
        this.clothSeed.push(r());
      }
      this.washing = washingOut(this.host.night(), this.host.rain()) ? 1 : 0;
      this.commit(this.cloths);
    }

    // --- Hens round the middle of every village, and the children who chase them. ---
    let hen0 = 0, kid0 = 0;
    villages.forEach((vi) => {
      const doors = vi.spots.filter((s) => s.kind === 'door').map((s): [number, number] => [s.x, s.z]);
      if (!doors.length) doors.push([vi.def.x, vi.def.z]);
      const home: [number, number] = [vi.def.x, vi.def.z];
      const f: Flock = { home, centre: new THREE.Vector3(vi.def.x, vi.y, vi.def.z), doors, hens: [], roost: [], kids: [], kidDoor: [], kidLower: [], scared: false, hen0, kid0 };
      for (let i = 0; i < n.hens; i++) {
        let x = home[0], z = home[1];
        for (let t = 0; t < 8; t++) {
          const a = r() * Math.PI * 2, d = (0.25 + r() * 0.6) * TOWN.range;
          x = home[0] + Math.sin(a) * d;
          z = home[1] + Math.cos(a) * d;
          if (!this.host.blocked(x, z)) break;
        }
        f.hens.push(newHen(x, z, r() * Math.PI * 2));
        f.roost.push(Math.floor(r() * doors.length));
      }
      for (let i = 0; i < n.chasers; i++) {
        const d = Math.floor(r() * doors.length);
        f.kids.push(newChaser(doors[d][0], doors[d][1]));
        f.kids[i].t = 1 + i * 2.5;
        f.kidDoor.push(d);
      }
      hen0 += f.hens.length;
      kid0 += f.kids.length;
      this.flocks.push(f);
    });
    if (hen0) {
      this.henMesh = batch(henGeometry(), toon(THREE.FrontSide, true), hen0);
      for (let i = 0; i < hen0; i++) this.henMesh.setColorAt(i, _c.set(HEN_TINT[Math.floor(r() * HEN_TINT.length)]));
      this.commit(this.henMesh);
    }
    if (kid0) {
      this.figs = new Figures(this.group, kid0);
      villages.forEach((vi, v) => {
        const f = this.flocks[v];
        f.kids.forEach((_, i) => {
          // A child's colouring: skip the grey-haired looks.
          let pick = civilianLook(STYLE[vi.def.style] ?? 'edo', seed * 31 + v * 97 + i * 13 + 5);
          const grey = (h: string): boolean => h === '#8a8a8a' || h === '#d0d0d0' || h === '#e8e8e8';
          for (let t = 1; t < 8 && grey(pick.look.hair); t++) pick = civilianLook(STYLE[vi.def.style] ?? 'edo', seed * 31 + v * 97 + i * 13 + 5 + t * 1009);
          const look = pick.look;
          this.figs!.setLook(f.kid0 + i, look);
          f.kidLower.push(lowerShape(look));
        });
      });
      this.figs.commitColors();
    }
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    for (const mesh of [this.covers, this.shutters, this.pots, this.bolts, this.smoke, this.cloths, this.henMesh, this.posts]) {
      if (!mesh) continue;
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    }
    this.covers = this.shutters = this.pots = this.bolts = this.smoke = this.cloths = this.henMesh = null;
    this.posts = null;
    this.stalls = [];
    this.vents = [];
    this.lines = [];
    this.clothSeed = [];
    this.flocks = [];
  }

  private commit(...meshes: (THREE.InstancedMesh | null)[]): void {
    for (const m of meshes) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /** Write one stall's cover, shutter and hanging wares for how far shut it is. */
  private writeStall(i: number): void {
    const s = this.stalls[i], k = s.shut;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    const at = (lx: number, lz: number): [number, number] => [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c];
    _q.setFromAxisAngle(Y_AXIS, s.yaw);
    // The cover is drawn up over the goods from the counter; the shutter is let down from the awning.
    if (k > 0.001) {
      this.covers!.setMatrixAt(i, _m.compose(_p.set(s.x, s.y + 0.98, s.z), _q, _s.set(1, k, 1)));
      const [fx, fz] = at(0, 1.05);
      this.shutters!.setMatrixAt(i, _m.compose(_p.set(fx, s.y + 2.42, fz), _q, _s.set(1, k, 1)));
    } else {
      this.covers!.setMatrixAt(i, _zero);
      this.shutters!.setMatrixAt(i, _zero);
    }
    const out = 1 - k;
    for (let j = 0; j < 5; j++) {
      const [x, z] = at(-1.04 + j * 0.52, 0.86);
      const mesh = j % 2 === 0 ? this.pots! : this.bolts!, idx = j % 2 === 0 ? i * 3 + j / 2 : i * 2 + (j - 1) / 2;
      if (out > 0.001) mesh.setMatrixAt(idx, _m.compose(_p.set(x, s.y + 2.36, z), _q, _s.set(out, out, out)));
      else mesh.setMatrixAt(idx, _zero);
    }
  }

  update(dt: number, cam: THREE.Vector3): void {
    this.time += dt;
    const t = this.time, night = this.host.night(), rain = this.host.rain(), wind = this.host.wind();

    // --- The market's hours. ---
    if (this.stalls.length) {
      const open = stallsOpen(night, rain, this.open);
      if (open !== this.open) {
        this.open = open;
        this.flipT = t;
      }
      const want = open ? 0 : 1;
      let changed = false;
      for (let i = 0; i < this.stalls.length; i++) {
        const s = this.stalls[i];
        if (s.shut === want || t - this.flipT < s.lag) continue;
        s.shut = want > s.shut ? Math.min(1, s.shut + dt / TOWN.shutter) : Math.max(0, s.shut - dt / TOWN.shutter);
        this.writeStall(i);
        changed = true;
      }
      if (changed) this.commit(this.covers, this.shutters, this.pots, this.bolts);
    }

    // --- Smoke. ---
    if (this.smoke) {
      const want = smokeStrength(this.host.dayPhase());
      const mat = this.smoke.material as THREE.MeshBasicMaterial, ink = this.host.inkLook();
      mat.color.setHex(ink ? 0x55514b : 0xd6d1c8);
      mat.opacity = ink ? 0.62 : 0.4;
      this.strength += (want - this.strength) * Math.min(1, dt * 0.5);
      const P = this.puffs, life = TOWN.puffLife, size = 0.5 + 0.8 * this.strength, blow = TOWN.drift * (0.5 + wind);
      for (let v = 0; v < this.vents.length; v++) {
        const vent = this.vents[v];
        for (let j = 0; j < P; j++) {
          const age = (t / life + j / P + vent.phase) % 1, el = age * life;
          const fade = Math.min(1, age / 0.08) * (age > 0.6 ? 1 - ((age - 0.6) / 0.4) ** 2 : 1);
          const sc = (0.3 + 1.7 * age) * size * fade;
          const wob = Math.sin(el * 1.3 + j * 2.1 + vent.phase * 9) * 0.22 * age;
          _p.set(vent.x + WIND.x * blow * el * (0.3 + age) + wob, vent.y + TOWN.rise * el * (1 - 0.3 * age), vent.z + WIND.y * blow * el * (0.3 + age) - wob * 0.6);
          this.smoke.setMatrixAt(v * P + j, _m.compose(_p, _q.identity(), _s.set(sc, sc * 0.85, sc)));
        }
      }
      this.smoke.instanceMatrix.needsUpdate = true;
    }

    // --- Washing: out by day in the dry, swaying on the line. ---
    if (this.cloths) {
      const want = washingOut(night, rain) ? 1 : 0;
      this.washing = want > this.washing ? Math.min(1, this.washing + dt / 2.5) : Math.max(0, this.washing - dt / 2.5);
      const N = TOWN.cloths, H = TOWN.lineHeight;
      for (let l = 0; l < this.lines.length; l++) {
        const ln = this.lines[l];
        if (Math.hypot(ln.ax - cam.x, ln.az - cam.z) > 160) continue;
        _q.setFromAxisAngle(Y_AXIS, ln.yaw - Math.PI / 2);
        for (let j = 0; j < N; j++) {
          const i = l * N + j, sd = this.clothSeed[i];
          // Each piece is taken in or pegged out in its turn along the line.
          const k = Math.max(0, Math.min(1, this.washing * (N + 1) - j));
          if (k <= 0.001) {
            this.cloths.setMatrixAt(i, _zero);
            continue;
          }
          const u = (j + 0.75) / (N + 0.5);
          const sway = 0.1 + (0.1 + 0.35 * wind) * Math.sin(t * (1.5 + sd) + sd * 20 + j) + 0.12 * wind;
          _q2.setFromAxisAngle(X_AXIS, sway).premultiply(_q);
          _p.set(ln.ax + (ln.bx - ln.ax) * u, ln.y + H - 0.04, ln.az + (ln.bz - ln.az) * u);
          this.cloths.setMatrixAt(i, _m.compose(_p, _q2, _s.set(0.5 + sd * 0.28, (0.55 + ((sd * 7) % 1) * 0.5) * k, 1)));
        }
      }
      this.cloths.instanceMatrix.needsUpdate = true;
    }

    // --- Hens and the children after them. ---
    if (!this.flocks.length || !this.henMesh) return;
    this.threatT -= dt;
    if (this.threatT <= 0) {
      this.threatT = 0.6;
      for (const f of this.flocks) f.scared = this.host.threatNear(f.centre, TOWN.flee);
    }
    this.cluckT -= dt;
    const player = this.host.playerPos();
    const threats: { x: number; z: number }[] = [];
    for (const f of this.flocks) {
      if (Math.hypot(f.centre.x - cam.x, f.centre.z - cam.z) > TOWN.draw) continue;
      const indoors = f.scared || rain > 0.35;
      const kidsIn = indoors || night > TOWN.washNight;
      const hensIn = indoors || night > TOWN.washNight + 0.06;
      threats.length = 0;
      threats.push({ x: player.x, z: player.z });
      for (const k of f.kids) if (!k.inside) threats.push(k);
      for (let i = 0; i < f.hens.length; i++) {
        const h = f.hens[i], ox = h.x, oz = h.z;
        const startled = henStep(h, f.home, threats, hensIn ? f.doors[f.roost[i]] : null, dt, this.rand);
        if (!hensIn && (h.x !== ox || h.z !== oz) && this.host.blocked(h.x, h.z) && !this.host.blocked(ox, oz)) {
          // Something solid in the way: step round it if running, think again if strolling.
          const sx = ox + (h.z - oz), sz = oz - (h.x - ox);
          if (h.mode === 'flee' && !this.host.blocked(sx, sz)) {
            h.x = sx;
            h.z = sz;
          } else {
            h.x = ox;
            h.z = oz;
            if (h.mode === 'walk') h.t = 0;
          }
        }
        if (startled && this.cluckT <= 0 && Math.hypot(h.x - player.x, h.z - player.z) < 12) {
          this.cluckT = 0.8 + this.rand() * 0.8;
          this.host.cluck();
        }
        const idx = f.hen0 + i;
        if (h.inside) {
          this.henMesh.setMatrixAt(idx, _zero);
          continue;
        }
        const ph = idx * 1.7;
        const pitch = h.mode === 'peck' ? Math.max(0, Math.sin(t * 5.5 + ph)) ** 2 * 0.95 : h.mode === 'flee' ? -0.18 : Math.sin(t * 9 + ph) * 0.08;
        const hop = h.mode === 'flee' ? Math.abs(Math.sin(t * 17 + ph)) * 0.12 : 0;
        _q.setFromEuler(_e.set(pitch, h.yaw, 0, 'YXZ'));
        const sc = 0.95 + (idx % 4) * 0.09;
        this.henMesh.setMatrixAt(idx, _m.compose(_p.set(h.x, this.host.groundAt(h.x, h.z) + hop, h.z), _q, _s.set(sc, sc, sc)));
      }
      for (let i = 0; i < f.kids.length; i++) {
        const k = f.kids[i], ox = k.x, oz = k.z;
        chaserStep(k, f.hens, kidsIn ? f.doors[f.kidDoor[i]] : null, dt, this.rand);
        // (A doorway is inside its house's walls: coming out of one is never "blocked".)
        if (!kidsIn && this.host.blocked(k.x, k.z) && !this.host.blocked(ox, oz)) {
          k.x = ox;
          k.z = oz;
          k.mode = 'rest';
          k.t = 0.6;
        }
        const idx = f.kid0 + i;
        if (k.inside) {
          this.figs!.hide(idx);
          continue;
        }
        const running = k.speed > 0.5;
        this.figs!.pose(idx, {
          x: k.x, y: this.host.groundAt(k.x, k.z), z: k.z, yaw: k.yaw, scale: 0.6 + (idx % 3) * 0.035, lower: f.kidLower[i] ?? 2,
          swing: running ? Math.sin(t * 10 + idx) * 0.95 : 0,
          // Arms out after the hen; hands on knees, puffing, between chases.
          bend: running ? 0.28 : 0.5 + Math.sin(t * 3.2 + idx) * 0.05,
          arms: running ? [-1.25, -1.25] : [-0.55, -0.55],
        });
      }
    }
    this.henMesh.instanceMatrix.needsUpdate = true;
    this.figs?.commit();
  }
}
