import * as THREE from 'three';
import { terrainHeight } from '../../shared/terrain';
import { toonUniqueClean } from '../render/Materials';

/**
 * The full Esala Perahera (I13): whip crackers clearing the way, flag
 * bearers, fire dancers spinning wheels of flame, and then troupe after troupe
 * of geta bera drummers, Kandyan ves dancers in silver headdresses and torch
 * bearers, each led by a caparisoned tusker strung with lamps — and at the
 * heart of it the great Maligawa tusker under its golden canopy.
 *
 * Every body part of every performer and elephant is one InstancedMesh, so
 * the whole procession of some ninety people and eight elephants costs a few
 * dozen draw calls. Members are placed along a route by distance behind the
 * lead (`update(dt, leadS)`); the route can be a closed loop.
 */

/** Whether the festival's own procession is out (the zone's ambient night parade stays home then). */
export const peraheraState = { festival: false };

type Role = 'whip' | 'flag' | 'fire' | 'drum' | 'dancer' | 'torch';

interface Member {
  role: Role;
  /** Metres behind the lead. */
  back: number;
  /** Metres to the side of the route (right positive). */
  side: number;
  colour: number;
  phase: number;
}

interface Tusker {
  back: number;
  size: number;
  cloth: number;
  great: boolean;
  phase: number;
}

const COSTUME = { dancer: 0xf4f2ec, drum: 0xf4f2ec, whip: 0xf4f2ec, flag: 0xc8321e, fire: 0xe8a02a, torch: 0xf4f2ec } as const;
const CLOTHS = [0xb5121b, 0x1e3bd6, 0x2f6b34, 0x8a1f6a, 0xe2a72e];

function members(): { people: Member[]; tuskers: Tusker[]; length: number } {
  const people: Member[] = [];
  const tuskers: Tusker[] = [];
  let b = 0;
  const p = (role: Role, side: number, colour: number = COSTUME[role]): void => { people.push({ role, back: b, side, colour, phase: Math.random() * 6 }); };
  for (const s of [-1.6, 1.6]) p('whip', s);
  b += 3;
  for (const s of [-1.6, 1.6]) p('whip', s);
  b += 4;
  for (const s of [-2.4, 0, 2.4]) p('flag', s, CLOTHS[people.length % CLOTHS.length]);
  b += 3;
  for (const s of [-2.4, 0, 2.4]) p('flag', s, CLOTHS[people.length % CLOTHS.length]);
  b += 4;
  for (const s of [-2.2, 2.2]) p('fire', s);
  b += 3;
  for (const s of [-2.2, 2.2]) p('fire', s);
  b += 5;
  for (let unit = 0; unit < 5; unit++) {
    for (const s of [-1.6, 0, 1.6]) p('drum', s);
    b += 2.4;
    for (let row = 0; row < 2; row++) {
      for (const s of [-2.4, 0, 2.4]) p('dancer', s, unit % 2 ? 0xc8321e : 0xf4f2ec);
      b += 2.2;
    }
    for (const s of [-3.4, 3.4]) p('torch', s);
    b += 3.5;
    tuskers.push({ back: b, size: 3.0, cloth: CLOTHS[unit % CLOTHS.length], great: false, phase: Math.random() * 6 });
    for (const s of [-3.6, 3.6]) p('torch', s);
    b += 7;
  }
  // The Maligawa tusker with an escort tusker on each side, torch bearers and drummers round them.
  for (const s of [-1.6, 0, 1.6]) p('drum', s);
  b += 3;
  for (const s of [-3.6, 3.6]) p('torch', s);
  b += 4;
  tuskers.push({ back: b, size: 3.6, cloth: 0xf4ead0, great: true, phase: 0 });
  tuskers.push({ back: b + 2, size: 2.8, cloth: 0xb5121b, great: false, phase: 1 });
  tuskers.push({ back: b + 2, size: 2.8, cloth: 0xb5121b, great: false, phase: 2 });
  for (const s of [-4.2, 4.2]) p('torch', s);
  b += 8;
  for (let row = 0; row < 2; row++) {
    for (const s of [-2.4, 0, 2.4]) p('dancer', s, 0xf4f2ec);
    b += 2.2;
  }
  return { people, tuskers, length: b };
}

/** A route sampled by distance: position and heading at any s (wrapping for a loop). */
export class Route {
  private readonly pts: THREE.Vector3[];
  private readonly cum: number[] = [0];
  readonly length: number;

  constructor(points: readonly [number, number][], readonly loop: boolean) {
    this.pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]));
    this.length = this.cum[this.cum.length - 1];
  }

  /** Writes the point at distance s into out (x, z) and returns the heading (yaw, facing along the route). */
  at(s: number, out: THREE.Vector3): number {
    let d = this.loop ? ((s % this.length) + this.length) % this.length : Math.max(0, Math.min(this.length, s));
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const a = this.pts[i - 1], b = this.pts[i];
    const seg = this.cum[i] - this.cum[i - 1] || 1;
    d = (d - this.cum[i - 1]) / seg;
    out.set(a.x + (b.x - a.x) * d, 0, a.z + (b.z - a.z) * d);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
}

export class PeraheraParade {
  readonly group = new THREE.Group();
  /** Metres from the whip crackers at the front to the last dancers. */
  readonly length: number;
  /** Metres from the front to the great Maligawa tusker (the one the festival asks you to protect). */
  readonly greatBack: number;
  private readonly people: Member[];
  private readonly tuskers: Tusker[];
  private readonly parts = new Map<string, THREE.InstancedMesh>();
  private readonly mats: THREE.Material[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private t = 0;
  private readonly _p = new THREE.Vector3();
  private readonly _base = new THREE.Matrix4();
  private readonly _local = new THREE.Matrix4();
  private readonly _m = new THREE.Matrix4();
  private readonly _q = new THREE.Quaternion();
  private readonly _e = new THREE.Euler();
  private readonly _s = new THREE.Vector3();
  private readonly _v = new THREE.Vector3();
  private readonly _c = new THREE.Color();
  private readonly counters = new Map<string, number>();

  constructor() {
    const { people, tuskers, length } = members();
    this.people = people;
    this.tuskers = tuskers;
    this.length = length;
    this.greatBack = tuskers.find((t) => t.great)!.back;
    const nP = people.length, nT = tuskers.length;
    const count = (r: Role): number => people.filter((m) => m.role === r).length;
    const skin = this.mat(toonUniqueClean(0x8d5a3b));
    const white = this.mat(toonUniqueClean(0xffffff));
    const silver = this.mat(toonUniqueClean(0xd8dce4));
    const gold = this.mat(toonUniqueClean(0xe2a72e));
    const dark = this.mat(toonUniqueClean(0x2a1a12));
    const eleSkin = this.mat(toonUniqueClean(0x5e5854));
    const ivory = this.mat(toonUniqueClean(0xf0e8d6));
    const flame = this.mat(new THREE.MeshBasicMaterial({ color: 0xffb040 }));
    const lamp = this.mat(new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    const tinted = (): THREE.MeshToonMaterial => this.mat(toonUniqueClean(0xffffff));
    // People.
    this.part('legs', new THREE.CylinderGeometry(0.07, 0.06, 0.85, 6).translate(0, -0.42, 0), skin, nP * 2);
    this.part('torso', new THREE.CylinderGeometry(0.2, 0.17, 0.62, 8), tinted(), nP);
    this.part('wrap', new THREE.CylinderGeometry(0.2, 0.3, 0.5, 10), tinted(), nP);
    this.part('arms', new THREE.CylinderGeometry(0.05, 0.045, 0.6, 6).translate(0, -0.3, 0), skin, nP * 2);
    this.part('head', new THREE.SphereGeometry(0.13, 10, 8), skin, nP);
    this.part('crown', new THREE.ConeGeometry(0.15, 0.32, 8), silver, count('dancer'));
    this.part('breast', new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 0.8), silver, count('dancer'));
    this.part('drum', new THREE.CylinderGeometry(0.2, 0.2, 0.7, 12).rotateZ(Math.PI / 2), dark, count('drum'));
    this.part('drumhead', new THREE.CylinderGeometry(0.205, 0.205, 0.02, 12).rotateZ(Math.PI / 2), white, count('drum') * 2);
    this.part('pole', new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5), dark, count('torch') + count('flag') + count('fire'));
    this.part('flame', new THREE.ConeGeometry(0.14, 0.4, 6), flame, count('torch'));
    this.part('flag', new THREE.PlaneGeometry(0.9, 0.6).translate(0.45, 0, 0), this.mat(toonUniqueClean(0xffffff, { side: THREE.DoubleSide })), count('flag'));
    this.part('wheel', new THREE.TorusGeometry(0.45, 0.06, 6, 16), flame, count('fire') * 2);
    this.part('whip', new THREE.CylinderGeometry(0.015, 0.008, 2.6, 4).translate(0, 1.3, 0), dark, count('whip'));
    // Tuskers.
    this.part('e-body', new THREE.SphereGeometry(1, 16, 12), eleSkin, nT);
    this.part('e-head', new THREE.SphereGeometry(0.72, 14, 10), eleSkin, nT);
    this.part('e-ear', new THREE.CircleGeometry(0.62, 14), this.mat(toonUniqueClean(0x5e5854, { side: THREE.DoubleSide })), nT * 2);
    this.part('e-trunk', new THREE.CylinderGeometry(0.12, 0.24, 1.9, 8).translate(0, -0.95, 0), eleSkin, nT);
    this.part('e-leg', new THREE.CylinderGeometry(0.34, 0.31, 1.55, 10).translate(0, -0.78, 0), eleSkin, nT * 4);
    this.part('e-tusk', new THREE.ConeGeometry(0.08, 0.95, 8), ivory, nT * 2);
    this.part('e-cloth', new THREE.CylinderGeometry(1.24, 1.32, 2.6, 18, 1, true, -Math.PI * 0.62, Math.PI * 1.24).rotateX(Math.PI / 2), this.mat(toonUniqueClean(0xffffff, { side: THREE.DoubleSide })), nT);
    this.part('e-face', new THREE.PlaneGeometry(0.9, 1.1), this.mat(toonUniqueClean(0xffffff, { side: THREE.DoubleSide })), nT);
    this.part('e-lamps', new THREE.TorusGeometry(1.33, 0.05, 4, 24, Math.PI * 1.24).rotateZ(-Math.PI * 0.12), lamp, nT * 3);
    this.part('e-seat', new THREE.BoxGeometry(0.9, 0.35, 1.1), gold, nT);
    this.part('e-canopy', new THREE.ConeGeometry(0.75, 0.6, 4).rotateY(Math.PI / 4), gold, nT);
    this.part('e-casket', new THREE.ConeGeometry(0.32, 0.9, 8), gold, 1);
    // Fixed colours per instance.
    people.forEach((m, i) => {
      this.parts.get('torso')!.setColorAt(i, this._c.set(m.role === 'flag' || m.role === 'fire' ? COSTUME[m.role] : m.colour));
      this.parts.get('wrap')!.setColorAt(i, this._c.set(m.role === 'dancer' ? 0xf4f2ec : m.role === 'drum' ? 0xc8321e : m.colour));
    });
    let flagI = 0;
    people.forEach((m) => { if (m.role === 'flag') this.parts.get('flag')!.setColorAt(flagI++, this._c.set(m.colour)); });
    tuskers.forEach((t, i) => {
      this.parts.get('e-cloth')!.setColorAt(i, this._c.set(t.cloth));
      this.parts.get('e-face')!.setColorAt(i, this._c.set(t.cloth));
    });
    for (const mesh of this.parts.values()) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private part(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number): void {
    this.geos.push(geo);
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    mesh.frustumCulled = false;
    mesh.castShadow = name.startsWith('e-body') || name === 'torso';
    mesh.count = n;
    this.parts.set(name, mesh);
    this.group.add(mesh);
  }

  /** Place one instance of `name`: the member frame (base) times a local offset / rotation / scale. */
  private put(name: string, lx: number, ly: number, lz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): void {
    const i = this.counters.get(name) ?? 0;
    this.counters.set(name, i + 1);
    this._q.setFromEuler(this._e.set(rx, ry, rz));
    this._local.compose(this._v.set(lx, ly, lz), this._q, this._s.set(sx, sy, sz));
    this._m.multiplyMatrices(this._base, this._local);
    this.parts.get(name)!.setMatrixAt(i, this._m);
  }

  /** Move the procession: the lead (the whip crackers) is at distance `leadS` along the route. */
  update(dt: number, route: Route, leadS: number, walking = true): void {
    this.t += dt;
    this.counters.clear();
    const t = this.t;
    for (const m of this.people) {
      const yaw = route.at(leadS - m.back, this._p);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const x = this._p.x - rx * m.side, z = this._p.z - rz * m.side;
      const step = walking ? t * 5 + m.phase : m.phase;
      // Dancers leap and twirl; everyone else walks with a gentle bob.
      const dance = m.role === 'dancer';
      const hop = dance ? Math.max(0, Math.sin(t * 4 + m.phase)) * 0.35 : Math.abs(Math.sin(step)) * 0.04;
      const spin = dance ? Math.sin(t * 2 + m.phase) * 1.2 : 0;
      this._base.makeRotationY(yaw + spin).setPosition(x, terrainHeight(x, z) + hop, z);
      const swing = walking ? Math.sin(step) * 0.45 : 0;
      for (const sd of [-1, 1]) this.put('legs', sd * 0.1, 0.85, 0, swing * sd, 0, 0);
      this.put('torso', 0, 1.22, 0);
      this.put('wrap', 0, 0.82, 0);
      this.put('head', 0, 1.68, 0);
      if (dance) {
        this.put('crown', 0, 1.88, 0);
        this.put('breast', 0, 1.36, 0.08);
        for (const sd of [-1, 1]) this.put('arms', sd * 0.25, 1.5, 0, 0, 0, sd * (1.6 + Math.sin(t * 6 + m.phase) * 0.5));
      } else if (m.role === 'drum') {
        this.put('drum', 0, 1.0, 0.25);
        for (const sd of [-1, 1]) this.put('drumhead', sd * 0.35, 1.0, 0.25);
        for (const sd of [-1, 1]) this.put('arms', sd * 0.25, 1.5, 0.05, -0.6, 0, sd * (0.5 + Math.max(0, Math.sin(t * 10 + sd + m.phase)) * 0.5));
      } else if (m.role === 'torch' || m.role === 'flag' || m.role === 'fire') {
        this.put('pole', 0.3, 1.9, 0.1);
        if (m.role === 'torch') this.put('flame', 0.3, 3.2, 0.1, 0, 0, 0, 1, 0.8 + Math.sin(t * 13 + m.phase) * 0.25, 1);
        if (m.role === 'flag') this.put('flag', 0.3, 2.8, 0.1, 0, Math.sin(t * 2 + m.phase) * 0.4, 0);
        if (m.role === 'fire') for (const sd of [-1, 1]) this.put('wheel', sd * 0.6, 1.5, 0.3, 0, 0, t * 8 * sd);
        this.put('arms', 0.25, 1.5, 0.05, -1.1, 0, 0.3);
        this.put('arms', -0.25, 1.5, 0, swing * 0.5, 0, -0.1);
      } else {
        // Whip crackers swing their whips overhead and crack them down.
        const crack = Math.sin(t * 3 + m.phase);
        this.put('arms', 0.25, 1.5, 0, 0, 0, 2 + crack * 0.6);
        this.put('arms', -0.25, 1.5, 0, swing * 0.5, 0, -0.1);
        this.put('whip', 0.55, 2.0, 0, crack * 1.2, 0, -1.2 + crack * 0.5);
      }
    }
    this.tuskers.forEach((e, idx) => {
      const yaw = route.at(leadS - e.back, this._p);
      const side = e.great || idx < this.tuskers.length - 2 ? 0 : idx === this.tuskers.length - 1 ? 4.6 : -4.6;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const x = this._p.x - rx * side, z = this._p.z - rz * side;
      const s = e.size / 2.6;
      const step = walking ? t * 1.6 + e.phase : e.phase;
      this._base.makeRotationY(yaw).setPosition(x, terrainHeight(x, z), z);
      this._base.scale(this._s.set(s, s, s));
      this.put('e-body', 0, 2.05, 0, 0, 0, 0, 1.15, 1, 1.6);
      this.put('e-head', 0, 2.5, 1.65);
      for (const sd of [-1, 1]) this.put('e-ear', sd * 0.62, 2.55, 1.5, 0, sd * 1.25 + Math.sin(t * 2 + e.phase + sd) * 0.15, 0, 0.8, 1.05, 1);
      this.put('e-trunk', 0, 2.3, 2.25, 0.2 + Math.sin(t + e.phase) * 0.15, 0, Math.sin(t * 0.7 + e.phase) * 0.1);
      for (const [lx, lz, off] of [[0.62, 0.95, 0], [-0.62, 0.95, Math.PI], [0.6, -1.1, Math.PI], [-0.6, -1.1, 0]]) this.put('e-leg', lx, 1.55, lz, walking ? Math.sin(step + off) * 0.3 : 0, 0, 0);
      const tusk = e.great || idx % 2 === 0 ? 1 : 0.001;
      for (const sd of [-1, 1]) this.put('e-tusk', sd * 0.24, 2.05, 2.15, 1.2, 0, sd * 0.15, tusk, tusk, tusk);
      this.put('e-cloth', 0, 1.95, -0.1);
      this.put('e-face', 0, 2.6, 2.33, -0.15, 0, 0);
      for (const lz of [1.15, -0.1, -1.4]) this.put('e-lamps', 0, 1.95, lz);
      this.put('e-seat', 0, 3.15, -0.1);
      this.put('e-canopy', 0, 3.75, -0.1, 0, 0, 0, e.great ? 1.6 : 1, e.great ? 1.8 : 1, e.great ? 1.6 : 1);
      if (e.great) this.put('e-casket', 0, 3.5, -0.1);
    });
    for (const mesh of this.parts.values()) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const mesh of this.parts.values()) mesh.dispose();
  }
}
