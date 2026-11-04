import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HorseModel } from '../characters/HorseModel';
import { OxModel } from '../characters/OxModel';
import { toonUniqueClean } from '../render/Materials';
import { mergeStatic } from '../render/merge';
import { Figures, lowerShape } from './Figures';
import { FLEE_RADIUS, civilianLook, outFraction, rng } from '../../shared/civilians';
import { RoadTrack, hash01 } from '../../shared/tracks';
import { TRAFFIC, placeTraveller, pointAt, roadLength, roadLinks, trafficKinds, type Link, type Traveller, type TravellerKind } from '../../shared/traffic';
import type { CityStyle } from '../../shared/terrain';
import type { PlayerLook } from '../../shared/protocol';
import { hypot } from '../../shared/fastmath';

export interface TrafficHost {
  groundAt(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  /** Live Yaksha positions near a point. */
  threats(x: number, z: number, r: number): THREE.Vector3[];
  night(): number;
  rain(): number;
  /** The shared clock (G10): every player's travellers are where it says. */
  clock(): number;
}

/** A cart, a horse, or a string of pack horses that goes with a traveller. */
interface Rig {
  group: THREE.Group;
  horses: HorseModel[];
  ox: OxModel | null;
  wheels: THREE.Object3D[];
  /** Pack horses, each with its own smoothed heading. */
  yaws: number[];
}

interface Mover extends Traveller {
  look: PlayerLook;
  scale: number;
  lower: 0 | 1 | 2;
  /** Pilgrims after the first in a band follow their leader at `offset` metres. */
  lead: number;
  offset: number;
  rig: Rig | null;
  /** Carries a pingo: a shoulder pole with a basket at each end. */
  pingo: boolean;
  /** The shared route (leaders only, G10) and how many seconds behind it this traveller has fallen by stopping. */
  track: RoadTrack | null;
  lag: number;
}

const PILGRIM: Partial<PlayerLook> = { top: '#f2efe6', skirt: '#f2efe6', legs: '#e8e4da' };
/** Lands where saffron-robed monks walk the roads to the temples, and the colour of their robes. */
export const MONK_ROBES: Partial<Record<CityStyle, string>> = { sinhala: '#e0861c', edo: '#3a3a3a', hanok: '#8a8478', khmer: '#e8a020', dzong: '#7a1f2a', burmese: '#8a2a22' };
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Traffic on the zone's roads (G3): travellers and pilgrims drawn as batched
 * figures (some with a pingo over the shoulder), bullock carts with a humped
 * ox and a thatched hood, riders, and caravans of pack horses led on foot.
 * Everyone keeps left, rests at road ends and sometimes takes another road,
 * halts or steps aside for the player, and turns tail from Yakshas.
 */
export class Traffic {
  readonly group = new THREE.Group();
  private movers: Mover[] = [];
  private roads: (readonly [number, number][])[] = [];
  private lengths: number[] = [];
  private links: [Link[], Link[]][] = [];
  private figs: Figures | null = null;
  private pingos: THREE.InstancedMesh | null = null;
  private rand = rng(1);
  private threatT = 0;
  private threats: THREE.Vector3[] = [];
  private frame = 0;
  private readonly mats: THREE.Material[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];

  constructor(private readonly host: TrafficHost) {}

  get count(): number {
    return this.movers.length;
  }

  /** How many travellers of each kind (tests). */
  get kinds(): Record<TravellerKind, number> {
    const out = { walker: 0, pilgrim: 0, monk: 0, cart: 0, rider: 0, caravan: 0 };
    for (const m of this.movers) out[m.kind]++;
    return out;
  }

  /** Travellers out on the roads right now (not resting for the night). */
  out = 0;

  /** Positions of everyone (tests). */
  positions(): { kind: TravellerKind; x: number; z: number; speed: number; road: number; s: number; dir: number }[] {
    return this.movers.map((m) => ({ kind: m.kind, x: m.x, z: m.z, speed: m.speed, road: m.road, s: m.s, dir: m.dir }));
  }

  load(roads: readonly (readonly [number, number][])[], style: CityStyle, seed: number, n: number): void {
    this.clear();
    if (n <= 0 || !roads.length) return;
    this.roads = roads.map((r) => [...r]);
    this.lengths = roads.map(roadLength);
    this.links = roadLinks(roads);
    this.rand = rng(seed * 31 + 17);
    const total = this.lengths.reduce((a, b) => a + b, 0);
    const robe = MONK_ROBES[style];
    const kinds = trafficKinds(n, rng(seed * 31 + 17), !!robe);
    const figs = new Figures(this.group, n * 2);
    this.figs = figs;
    let lead = -1;
    kinds.forEach((kind, i) => {
      const { look: base } = civilianLook(style, seed * 37 + 500 + i);
      // Pilgrims in white; monks in robes with shaven heads.
      const look = kind === 'pilgrim' ? { ...base, ...PILGRIM } : kind === 'monk' ? { ...base, top: robe!, skirt: robe!, legs: base.skin, hair: base.skin, outfit: 'robe' as const } : base;
      const band = TRAFFIC.band[kind] ?? 1;
      const follow = band > 1 && i > 0 && kinds[i - 1] === kind && lead >= 0 && kinds[lead] === kind && i - lead < band;
      if (!follow) lead = i;
      // Spread everyone along the roads by length.
      let at = this.rand() * total, road = 0;
      while (road < this.lengths.length - 1 && at > this.lengths[road]) at -= this.lengths[road++];
      const [lo, hi] = TRAFFIC.speed[kind];
      // Each traveller is decided by its own index (G10), so smaller crowds are the same people, fewer of them.
      const r = rng(seed * 6271 + i * 7919 + 3);
      const m: Mover = {
        kind, road, s: at, dir: r() < 0.5 ? 1 : -1, walk: lo + r() * (hi - lo), speed: 0, pause: 0, dodge: 0, flee: 0,
        phase: r() * 6.28, x: 0, z: 0, yaw: 0, look, scale: look.height, lower: lowerShape(look),
        lead: follow ? lead : -1, offset: follow ? (i - lead) * 1.5 : 0, rig: null, pingo: kind === 'walker' && r() < 0.35, track: null, lag: 0,
      };
      if (follow) m.walk = this.movers[lead].walk;
      else m.track = new RoadTrack(this.lengths, this.links, Math.floor(hash01(seed, i, 41) * 2 ** 31), m.walk);
      m.rig = this.buildRig(kind, i);
      this.movers.push(m);
      figs.setLook(i * 2, look);
      // A second figure per traveller: the caravan's rear drover.
      if (kind === 'caravan') figs.setLook(i * 2 + 1, civilianLook(style, seed * 41 + 900 + i).look);
      placeTraveller(m, this.roads[m.road]);
    });
    figs.commitColors();
    this.out = this.movers.length;
    // Shoulder poles with a basket hanging at each end.
    const pole = new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5).rotateX(Math.PI / 2).translate(0.2, 1.47, 0);
    const basket = (z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(0.2, 0.15, 0.3, 8).translate(0.2, 1.0, z);
    const strap = (z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(0.01, 0.01, 0.35, 3).translate(0.2, 1.3, z);
    const geo = mergeGeometries([pole, basket(0.72), basket(-0.72), strap(0.72), strap(-0.72)], false);
    [pole, basket(0), strap(0)].forEach((g) => g.dispose());
    const pingos = new THREE.InstancedMesh(geo, this.mat(toonUniqueClean(0xa8844e)), n);
    pingos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pingos.frustumCulled = false;
    for (let i = 0; i < n; i++) pingos.setMatrixAt(i, _zero);
    this.pingos = pingos;
    this.geos.push(geo);
    this.group.add(pingos);
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private box(parent: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    this.geos.push(g);
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  }

  /** The cart, horse or pack string for a traveller, if it has one. */
  private buildRig(kind: TravellerKind, i: number): Rig | null {
    if (kind === 'walker' || kind === 'pilgrim' || kind === 'monk') return null;
    const group = new THREE.Group();
    const rig: Rig = { group, horses: [], ox: null, wheels: [], yaws: [] };
    this.group.add(group);
    const coats = [0x6a4024, 0x8a6a4a, 0x2a1a12, 0xd8d0c0, 0x5a3a2a];
    const bales = [0xc8a070, 0x8a3a2a, 0x2a5aa8, 0xe8c02a].map((c) => this.mat(toonUniqueClean(c)));
    if (kind === 'cart') {
      // A bullock cart: plank bed, big spoked wheels, a curved thatch hood, shafts to the yoke.
      const wood = this.mat(toonUniqueClean(0x7a5634)), dark = this.mat(toonUniqueClean(0x4a3220)), thatch = this.mat(toonUniqueClean(i % 2 ? 0xb89a5a : 0x9a7e46));
      this.box(group, wood, 0, 0.95, 0, 1.3, 0.12, 2.3);
      for (const sx of [-1, 1]) this.box(group, dark, sx * 0.62, 1.15, 0, 0.06, 0.3, 2.3);
      this.box(group, dark, 0, 1.15, -1.12, 1.3, 0.3, 0.06);
      const hoodGeo = new THREE.CylinderGeometry(0.72, 0.72, 1.7, 12, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
      this.geos.push(hoodGeo);
      const hood = new THREE.Mesh(hoodGeo, thatch);
      hood.material.side = THREE.DoubleSide;
      hood.position.set(0, 1.05, -0.25);
      hood.castShadow = true;
      group.add(hood);
      for (const sx of [-1, 1]) {
        const shaft = this.box(group, dark, sx * 0.3, 1.12, 1.75, 0.07, 0.07, 1.9);
        shaft.rotation.x = -0.12;
        const wheel = new THREE.Group();
        wheel.position.set(sx * 0.78, 0.72, 0);
        group.add(wheel);
        const rimGeo = new THREE.TorusGeometry(0.66, 0.06, 5, 16).rotateY(Math.PI / 2);
        this.geos.push(rimGeo);
        wheel.add(new THREE.Mesh(rimGeo, dark));
        for (let k = 0; k < 4; k++) {
          const spoke = this.box(wheel, wood, 0, 0, 0, 0.05, 1.28, 0.06);
          spoke.rotation.x = (k / 4) * Math.PI;
        }
        rig.wheels.push(wheel);
      }
      // Sacks in the back under the hood.
      for (let k = 0; k < 3; k++) this.box(group, bales[(i + k) % 4], (k - 1) * 0.36, 1.2, -0.55 + (k % 2) * 0.2, 0.32, 0.3, 0.5);
      const ox = new OxModel([0xd8d0c0, 0x8a6a4a, 0x3a2a22, 0xb8a888][i % 4]);
      ox.root.position.set(0, 0, 2.55);
      group.add(ox.root);
      rig.ox = ox;
      // The cart body and each wheel are a few meshes, not a few dozen (G25).
      mergeStatic(group, this.geos);
      for (const w of rig.wheels) mergeStatic(w, this.geos);
    } else if (kind === 'rider') {
      const h = new HorseModel({ coat: coats[i % coats.length], mane: 0x1a1210, tack: 'saddle', tackColor: 0x4a2a18 });
      group.add(h.root);
      rig.horses.push(h);
    } else {
      // A merchant's string: two pack horses roped behind the one leading them.
      for (let k = 0; k < 2; k++) {
        const h = new HorseModel({ coat: coats[(i + k) % coats.length], mane: 0x1a1210, tack: 'harness', tackColor: 0x5a3a22 });
        for (const sx of [-1, 1]) this.box(h.root, bales[(i + k + (sx > 0 ? 1 : 0)) % 4], sx * 0.45, 1.25, 0, 0.35, 0.55, 0.8);
        this.box(h.root, bales[(i + k + 2) % 4], 0, 1.75, 0, 0.6, 0.35, 0.8);
        this.group.add(h.root);
        rig.horses.push(h);
        rig.yaws.push(0);
      }
    }
    return rig;
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    if (this.pingos) {
      this.group.remove(this.pingos);
      this.pingos.dispose();
    }
    this.pingos = null;
    for (const m of this.movers) {
      if (!m.rig) continue;
      for (const h of m.rig.horses) {
        h.root.parent?.remove(h.root);
        h.dispose();
      }
      m.rig.ox?.dispose();
      this.group.remove(m.rig.group);
    }
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos.length = this.mats.length = 0;
    this.movers = [];
    this.out = 0;
  }

  /** Travellers within r metres of a point (crowd blending on the roads). */
  near(x: number, z: number, r: number): number {
    let n = 0;
    for (let i = 0; i < this.out; i++) if (hypot(this.movers[i].x - x, this.movers[i].z - z) < r) n++;
    return n;
  }

  update(dt: number, camera: THREE.Vector3): void {
    const figs = this.figs;
    if (!figs || !this.movers.length) return;
    this.frame++;
    const p = this.host.playerPos();
    const clock = this.host.clock();
    // Fewer people on the roads at night; bands and strings stay together because followers come right after their leader.
    this.out = Math.round(this.movers.length * outFraction(this.host.night()));
    this.threatT -= dt;
    if (this.threatT <= 0) {
      this.threatT = 0.4;
      this.threats = this.host.threats(p.x, p.z, TRAFFIC.active);
    }
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      const home = i >= this.out && (m.lead < 0 || m.lead >= this.out);
      if (home) {
        this.hideMover(i, m);
        continue;
      }
      if (m.lead >= 0) {
        // Pilgrims walk in a line behind the first of their band.
        const l = this.movers[m.lead];
        m.road = l.road;
        m.s = l.s;
        m.dir = l.dir;
        m.speed = l.speed;
        m.phase += m.speed * dt * 2.4;
        m.flee = l.flee;
      } else if (m.track) {
        // Stopping (for the player, or for Yakshas) puts a traveller behind its shared route; it makes the time up after.
        const halt = this.react(m, p);
        if (halt) m.lag += dt;
        else if (m.lag > 0) m.lag = Math.max(0, m.lag - dt * 0.5);
        const at = m.track.at(clock - m.lag);
        m.road = at.road;
        m.s = at.s;
        m.dir = at.dir;
        const want = halt ? 0 : at.speed * (m.lag > 0 ? 1.5 : 1);
        m.speed += (want - m.speed) * Math.min(1, dt * 4);
        m.phase += m.speed * dt * 2.4;
      }
      if (m.flee > 0) m.flee -= dt;
      // Step aside for the player, then ease back to the travelling side.
      const pd = hypot(m.x - p.x, m.z - p.z);
      const wantDodge = !m.rig && pd < 2.4 ? 1.4 : 0;
      m.dodge += (wantDodge - m.dodge) * Math.min(1, dt * (wantDodge ? 5 : 1));
      placeTraveller(m, this.roads[m.road], m.offset);
      this.draw(i, m, camera, dt);
    }
    figs.commit();
    if (this.pingos) this.pingos.instanceMatrix.needsUpdate = true;
  }

  /** Should this traveller stop: a player in the way of a cart or horse, or Yakshas near (walkers cower, carters wait)? */
  private react(m: Mover, p: THREE.Vector3): boolean {
    const hx = Math.sin(m.yaw), hz = Math.cos(m.yaw);
    let halt = false;
    if (m.rig) {
      const dx = p.x - m.x, dz = p.z - m.z;
      const ahead = dx * hx + dz * hz, lateral = Math.abs(dx * hz - dz * hx);
      const reach = m.kind === 'cart' ? 4.6 : m.kind === 'rider' ? TRAFFIC.halt + 0.8 : TRAFFIC.halt;
      if (ahead > 0 && ahead < reach && lateral < 1.6) halt = true;
    }
    for (const t of this.threats) {
      if (hypot(t.x - m.x, t.z - m.z) > FLEE_RADIUS) continue;
      m.flee = 1;
      return true;
    }
    return halt;
  }

  private hideMover(i: number, m: Mover): void {
    this.figs!.hide(i * 2);
    this.figs!.hide(i * 2 + 1);
    this.pingos?.setMatrixAt(i, _zero);
    if (m.rig) {
      m.rig.group.visible = false;
      for (const h of m.rig.horses) h.root.visible = false;
    }
  }

  /** Place figures and models for one traveller. */
  private draw(i: number, m: Mover, camera: THREE.Vector3, dt: number): void {
    const figs = this.figs!;
    const d = hypot(m.x - camera.x, m.z - camera.z);
    if (d > TRAFFIC.draw) {
      this.hideMover(i, m);
      return;
    }
    const near = d < TRAFFIC.animate;
    const far = !near && (this.frame + i) % 3 !== 0;
    const y = this.host.groundAt(m.x, m.z);
    const swing = near ? Math.sin(m.phase) * Math.min(1, m.speed / 1.2) * (m.flee > 0 ? 0.9 : 0.5) : 0;
    const hx = Math.sin(m.yaw), hz = Math.cos(m.yaw);
    const rig = m.rig;
    if (!rig) {
      if (far) return;
      // Yakshas near: crouch with hands over the head until they pass.
      const cower = m.flee > 0 || (m.lead >= 0 && this.movers[m.lead].flee > 0);
      figs.pose(i * 2, { x: m.x, y, z: m.z, yaw: m.yaw, scale: m.scale, lower: m.lower, swing: cower ? 0 : swing, bend: cower ? 0.8 : 0, arms: cower ? [-2.6, -2.6] : undefined });
      figs.hide(i * 2 + 1);
      if (this.pingos) {
        if (m.pingo) {
          _q.setFromEuler(_e.set(0, m.yaw, 0));
          // The baskets bob a little with each step.
          _m.compose(_v.set(m.x, y + Math.abs(Math.sin(m.phase)) * 0.03, m.z), _q, _s.set(m.scale, m.scale, m.scale));
          this.pingos.setMatrixAt(i, _m);
        } else this.pingos.setMatrixAt(i, _zero);
      }
      return;
    }
    this.pingos?.setMatrixAt(i, _zero);
    rig.group.visible = true;
    if (m.kind === 'cart') {
      rig.group.position.set(m.x, y, m.z);
      rig.group.rotation.y = m.yaw;
      if (near) {
        for (const w of rig.wheels) w.rotation.x += (m.speed * dt) / 0.66;
        rig.ox?.update(dt, m.speed);
      }
      // The carter sits up front on the bed, just behind the shafts.
      figs.pose(i * 2, { x: m.x + hx * 1.0, y: y + 1.05, z: m.z + hz * 1.0, yaw: m.yaw, scale: m.scale, lower: m.lower, swing: 0, seat: true });
      figs.hide(i * 2 + 1);
    } else if (m.kind === 'rider') {
      const h = rig.horses[0];
      h.root.visible = true;
      h.root.position.set(m.x, y, m.z);
      h.root.rotation.y = m.yaw;
      if (near) h.update(dt, m.speed);
      figs.pose(i * 2, { x: m.x - hx * 0.02, y: y + 1.62, z: m.z - hz * 0.02, yaw: m.yaw, scale: m.scale, lower: m.lower, swing: swing * 0.3, seat: true });
      figs.hide(i * 2 + 1);
    } else {
      // Caravan: the merchant leads on foot, two pack horses follow, a drover walks at the back.
      figs.pose(i * 2, { x: m.x, y, z: m.z, yaw: m.yaw, scale: m.scale, lower: m.lower, swing });
      rig.horses.forEach((h, k) => {
        const s = this.spot(m, 2.6 + k * 2.7);
        let dy = s.yaw - rig.yaws[k];
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        rig.yaws[k] = Math.abs(dy) > 2.5 ? s.yaw : rig.yaws[k] + dy * 0.2;
        h.root.visible = true;
        h.root.position.set(s.x, this.host.groundAt(s.x, s.z), s.z);
        h.root.rotation.y = rig.yaws[k];
        if (near) h.update(dt, m.speed);
      });
      const b = this.spot(m, 2.6 + rig.horses.length * 2.7 + 0.4);
      figs.pose(i * 2 + 1, { x: b.x, y: this.host.groundAt(b.x, b.z), z: b.z, yaw: b.yaw, scale: m.scale * 0.97, lower: 2, swing: -swing });
    }
  }

  /** Where something `offset` metres behind a traveller on its road and side would be. */
  private spot(m: Mover, offset: number): { x: number; z: number; yaw: number } {
    const p = pointAt(this.roads[m.road], m.s - m.dir * offset);
    const yaw = m.dir > 0 ? p.yaw : p.yaw + Math.PI;
    const side = TRAFFIC.side[m.kind] + m.dodge;
    return { x: p.x + Math.cos(yaw) * side, z: p.z - Math.sin(yaw) * side, yaw };
  }
}
