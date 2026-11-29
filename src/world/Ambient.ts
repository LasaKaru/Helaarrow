import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonRamp } from '../render/Materials';
import { CITIES, PLAY_RADIUS, ROAD_HALF_WIDTH, VILLAGES, ZoneId, roadDistance, terrainHeight, terrainNormal } from '../../shared/terrain';
import { ZONES } from '../../shared/zones';
import { rng } from '../core/math';
import type { Collider } from './Colliders';
import { loadNature, natureLoaded, type NatureLib } from './NatureModels';

/** Lands of sand and scrub: dry bushes and bleached rocks instead of ferns, logs and mushrooms. */
const DRY = new Set<ZoneId>([ZoneId.SilkRoad, ZoneId.Nile]);

export interface AmbientHost {
  /** Water surface height at (x, z), or null on dry land. */
  waterAt(x: number, z: number): number | null;
  /** Solid already (a house, a wall, a tree trunk). */
  blocked(x: number, z: number): boolean;
  /** Circles (x, z, r) other things keep clear of: banner sites, the camp, forts, fields. */
  avoid: [number, number, number][];
  addCollider(c: Collider): void;
}

/** A part of a dressing prop: a geometry painted one colour (moss is painted where faces look up). */
function paint(g: THREE.BufferGeometry, color: number, moss?: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  const base = new THREE.Color(color), top = moss !== undefined ? new THREE.Color(moss) : null;
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < n; i++) {
    const c = top && nrm.getY(i) > 0.55 ? top : base;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function lumpy(r: number, seed: number, detail = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.18 * Math.sin(x * 7 + seed) * Math.cos(z * 6 + seed * 1.3) + 0.1 * Math.sin(y * 9 + seed);
    p.setXYZ(i, x * k, y * k * 0.72, z * k);
  }
  return g;
}

/** Thin flat blade from the base, leaning out and bending over (ferns, reeds, grass tufts). */
function blade(len: number, width: number, lean: number, yaw: number, droop: number): THREE.BufferGeometry {
  const seg = 5;
  const pos: number[] = [];
  const pt = (t: number, side: number): number[] => {
    const w = width * (1 - t) * (t < 0.15 ? t / 0.15 + 0.3 : 1);
    const out = Math.sin(lean) * len * t + droop * t * t * len * 0.5;
    const up = Math.cos(lean) * len * t - droop * t * t * len * 0.6;
    return [Math.sin(yaw) * out + Math.cos(yaw) * w * side, up, Math.cos(yaw) * out - Math.sin(yaw) * w * side];
  };
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg, t1 = (i + 1) / seg;
    const a = pt(t0, -1), b = pt(t0, 1), c = pt(t1, -1), d = pt(t1, 1);
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** The dressing props, each built once and drawn as one instanced mesh. */
function kinds(): Record<string, { geo: THREE.BufferGeometry; double?: boolean; radius: number }> {
  const bark = 0x5a4030, wood = 0xc8a878, moss = 0x5a7a3a;
  // A fallen log: bark, pale cut ends, moss along the top, a broken branch.
  const log = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 9).rotateZ(Math.PI / 2).translate(0, 0.24, 0), bark, moss),
    paint(new THREE.CircleGeometry(0.22, 9).rotateY(Math.PI / 2).translate(1.61, 0.24, 0), wood),
    paint(new THREE.CircleGeometry(0.26, 9).rotateY(-Math.PI / 2).translate(-1.61, 0.24, 0), wood),
    paint(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 5).rotateZ(-0.9).translate(0.5, 0.55, 0.05), bark),
  ])!;
  // A stump: a short trunk with its rings, three roots and a shelf fungus.
  const stump = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.36, 0.46, 0.55, 10).translate(0, 0.27, 0), bark),
    paint(new THREE.CircleGeometry(0.35, 10).rotateX(-Math.PI / 2).translate(0, 0.551, 0), wood),
    ...[0, 2.1, 4.2].map((a) => paint(new THREE.ConeGeometry(0.12, 0.7, 5).rotateZ(Math.PI / 2 - 0.3).rotateY(a).translate(Math.cos(a) * 0.45, 0.08, -Math.sin(a) * 0.45), bark)),
    paint(new THREE.CylinderGeometry(0.16, 0.12, 0.05, 8, 1, false, 0, Math.PI).translate(0.3, 0.32, 0.18), 0xd8b070),
  ])!;
  // A ring of mushrooms: pale stems and red or brown caps.
  const shrooms: THREE.BufferGeometry[] = [];
  const r = rng(91);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.4, d = 0.35 + r() * 0.25, h = 0.1 + r() * 0.12, s = 0.06 + r() * 0.05;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    shrooms.push(paint(new THREE.CylinderGeometry(s * 0.35, s * 0.45, h, 6).translate(x, h / 2, z), 0xeee6d4));
    shrooms.push(paint(new THREE.SphereGeometry(s, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(x, h, z), i % 3 === 0 ? 0x8a5a32 : 0xc0242a));
  }
  const mushrooms = mergeGeometries(shrooms)!;
  // A fern: fronds arching out from the middle.
  const fern = mergeGeometries(Array.from({ length: 9 }, (_, i) => paint(blade(0.9 + (i % 3) * 0.15, 0.09, 0.75 + (i % 2) * 0.2, (i / 9) * Math.PI * 2, 0.9), i % 2 ? 0x3f6e32 : 0x4f8040)))!;
  // Three mossy boulders together.
  const boulders = mergeGeometries([
    paint(lumpy(0.8, 1, 1).translate(0, 0.45, 0), 0x86827a, moss),
    paint(lumpy(0.5, 2, 1).translate(0.95, 0.28, 0.35), 0x7a776f, moss),
    paint(lumpy(0.35, 3, 0).translate(-0.7, 0.18, 0.55), 0x8e8a82, moss),
  ])!;
  // Desert: bleached rocks and a dry tangled bush.
  const rocks = mergeGeometries([
    paint(lumpy(0.7, 4, 1).translate(0, 0.35, 0), 0xc8b08a),
    paint(lumpy(0.42, 5, 0).translate(0.8, 0.2, -0.3), 0xd2bc96),
  ])!;
  const twigs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + r() * 0.5;
    twigs.push(paint(new THREE.CylinderGeometry(0.012, 0.03, 0.9 + r() * 0.4, 4).translate(0, 0.45, 0).rotateZ(0.5 + r() * 0.5).rotateY(a), 0x9a7a52));
  }
  twigs.push(paint(lumpy(0.35, 6, 0).translate(0, 0.3, 0), 0x8a8a52));
  const scrub = mergeGeometries(twigs)!;
  // Reeds: tall blades and a few cattail heads.
  const reedParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) reedParts.push(paint(blade(1.3 + (i % 4) * 0.25, 0.035, 0.12 + (i % 3) * 0.1, (i / 11) * Math.PI * 2, 0.25), i % 3 ? 0x6a8a3e : 0x8a9a4e));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 1.5 + i * 0.15;
    reedParts.push(paint(new THREE.CylinderGeometry(0.008, 0.008, h, 3).translate(x, h / 2, z), 0x6a7a3a));
    reedParts.push(paint(new THREE.CapsuleGeometry(0.035, 0.18, 2, 6).translate(x, h - 0.05, z), 0x5a3a22));
  }
  const reeds = mergeGeometries(reedParts)!;
  // A lily pad with its notch, and on some a pink flower.
  const pad = paint(new THREE.CircleGeometry(0.42, 12, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), 0x3f7a3a);
  const lily = mergeGeometries([
    pad,
    paint(new THREE.CircleGeometry(0.3, 10, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2).translate(0.7, 0, 0.35), 0x4a8a42),
    ...Array.from({ length: 6 }, (_, i) => paint(new THREE.ConeGeometry(0.05, 0.16, 4).rotateZ(0.6).rotateY((i / 6) * Math.PI * 2).translate(0.04, 0.07, 0.02), 0xf0a0c0)),
    paint(new THREE.SphereGeometry(0.04, 6, 4).translate(0.0, 0.08, 0.0), 0xf2c22e),
  ])!;
  // A patch of wild flowers (stands in until the modelled patch has loaded).
  const blooms: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.6, d = 0.15 + r() * 0.55, h = 0.25 + r() * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d;
    blooms.push(paint(new THREE.CylinderGeometry(0.01, 0.012, h, 3).translate(x, h / 2, z), 0x4a7a32));
    blooms.push(paint(new THREE.IcosahedronGeometry(0.06, 0).translate(x, h, z), [0xf2c22e, 0xe8702a, 0x6ab0e0, 0xc04a9a][i % 4]));
  }
  const flowers = mergeGeometries(blooms)!;
  return {
    flowers: { geo: flowers, radius: 0.9 },
    log: { geo: log, radius: 1.7 }, stump: { geo: stump, radius: 0.6 }, mushrooms: { geo: mushrooms, radius: 0.7 },
    fern: { geo: fern, double: true, radius: 0.9 }, boulders: { geo: boulders, radius: 1.5 }, rocks: { geo: rocks, radius: 1.2 },
    scrub: { geo: scrub, radius: 0.8 }, reeds: { geo: reeds, double: true, radius: 0.5 }, lily: { geo: lily, double: true, radius: 0.9 },
  };
}

/** Fitted modelled dressing, per kind (shared by every land). */
const shapedCache = new Map<string, THREE.BufferGeometry>();
function shaped(name: string, g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  let s = shapedCache.get(name);
  if (!s) shapedCache.set(name, (s = g.clone().scale(k, k, k)));
  return s;
}

/**
 * Ambient detail (V7): what makes the land between the landmarks feel lived in. Fallen logs,
 * stumps, rings of mushrooms, ferns and mossy boulders (or, in dry lands, bleached rocks and
 * tangled scrub); reeds along the shore and lily pads on the shallows; and the small life of the
 * place, drawn round the camera: butterflies by day, dragonflies over the water, fireflies at night.
 */
export class Ambient {
  readonly group = new THREE.Group();
  /** Lily pads ride the water level (it rises with floods and the tide). */
  readonly pads = new THREE.Group();
  private readonly mats: THREE.MeshToonMaterial[] = [];
  private readonly counts: Record<string, number> = {};
  /** The dressing meshes by kind, for the modelled shapes when they load. */
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private gone = false;
  /** The kinds drawn with their model now (tests). */
  readonly modelled = new Set<string>();

  // Small life.
  private readonly wingL: THREE.InstancedMesh;
  private readonly wingR: THREE.InstancedMesh;
  private readonly flies: { pos: THREE.Vector3; home: THREE.Vector3; phase: number; speed: number; dragon: boolean }[] = [];
  private readonly glow: THREE.Points;
  private readonly glowPos: Float32Array;
  private readonly glowCol: Float32Array;
  private readonly bugs: { home: THREE.Vector3; phase: number }[] = [];
  private readonly _m = new THREE.Matrix4();
  private readonly _q = new THREE.Quaternion();
  private readonly _e = new THREE.Euler();
  private readonly _s = new THREE.Vector3();
  private readonly _p = new THREE.Vector3();

  constructor(private readonly zone: ZoneId, private readonly host: AmbientHost) {
    this.group.name = 'ambient';
    this.group.add(this.pads);
    if (zone !== ZoneId.Margin) this.scatter();
    // Butterflies (and dragonflies): two wings each, flapped from the CPU (a few dozen matrices a frame).
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.05, 0.16, 0.02, 0.1, 0.14, 0, -0.08, 0, 0, 0.05, 0.14, 0, -0.08, 0, 0, -0.04], 3));
    const wingMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: false });
    this.wingL = new THREE.InstancedMesh(wing, wingMat, 40);
    this.wingR = new THREE.InstancedMesh(wing.clone().scale(-1, 1, 1), wingMat, 40);
    const palette = [0xf2c22e, 0xe8702a, 0xffffff, 0x4a7ad8, 0xc04a9a, 0x6ab0e0];
    for (let i = 0; i < 40; i++) {
      const dragon = i >= 32;
      const c = new THREE.Color(dragon ? 0x3ab0a0 : palette[i % palette.length]);
      this.wingL.setColorAt(i, c);
      this.wingR.setColorAt(i, c);
      this.flies.push({ pos: new THREE.Vector3(), home: new THREE.Vector3(1e6, 0, 1e6), phase: i * 1.7, speed: dragon ? 3 : 0.9 + (i % 5) * 0.1, dragon });
    }
    for (const w of [this.wingL, this.wingR]) {
      w.frustumCulled = false;
      w.count = 0;
      this.group.add(w);
    }
    // Fireflies: soft green-gold points that drift and pulse.
    const n = 70;
    this.glowPos = new Float32Array(n * 3);
    this.glowCol = new Float32Array(n * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.glowCol, 3));
    this.glow = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.glow.frustumCulled = false;
    this.glow.visible = false;
    for (let i = 0; i < n; i++) this.bugs.push({ home: new THREE.Vector3(1e6, 0, 1e6), phase: i * 2.39 });
    this.group.add(this.glow);
  }

  /**
   * Draw the dressing that has a model with it (public/models/nature.glb): each fitted to the footprint of
   * the shape it replaces (and no more than a little taller), so its collider and spacing still hold.
   */
  private useModels(lib: NatureLib, K: ReturnType<typeof kinds>): void {
    for (const [name, mesh] of this.meshes) {
      const piece = lib.get(name)?.painted ? lib.get(name)! : null;
      if (!piece) continue;
      const was = K[name].geo;
      was.computeBoundingBox();
      const box = was.boundingBox!.getSize(new THREE.Vector3());
      const k = Math.min(Math.max(box.x, box.z) / Math.max(piece.size.x, piece.size.z), (box.y * 1.6) / piece.size.y);
      mesh.geometry = shaped(name, piece.painted!, k);
      mesh.computeBoundingSphere();
      was.dispose();
      this.modelled.add(name);
    }
  }

  /** How many of each prop the land got (tests). */
  get placed(): Readonly<Record<string, number>> {
    return this.counts;
  }

  /** Is a spot free for dressing: in the play area, off roads, out of towns, clear of the avoid circles and of anything solid. */
  private free(x: number, z: number, r: number): boolean {
    if (Math.hypot(x, z) > PLAY_RADIUS - 12) return false;
    if (roadDistance(x, z) < ROAD_HALF_WIDTH + 1.5 + r) return false;
    const city = CITIES[this.zone];
    if (Math.hypot(x - city.x, z - city.z) < city.r + 6 + r) return false;
    for (const v of VILLAGES[this.zone]) if (Math.hypot(x - v.x, z - v.z) < v.r + 4 + r) return false;
    for (const [ax, az, ar] of this.host.avoid) if (Math.hypot(x - ax, z - az) < ar + r) return false;
    const def = ZONES[this.zone];
    if (Math.hypot(x - def.spawn[0], z - def.spawn[1]) < 10 + r) return false;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      if (this.host.waterAt(x + dx, z + dz) !== null || this.host.blocked(x + dx, z + dz)) return false;
    }
    // Not on a cliff: the ground under it must be near level.
    const n = terrainNormal(x, z);
    return n[1] > 0.82;
  }

  private scatter(): void {
    const K = kinds();
    const dry = DRY.has(this.zone);
    const r = rng(this.zone * 7919 + 17);
    const place = (name: string, want: number, tries: number, pick: (x: number, z: number) => boolean, at: (x: number, z: number) => { y: number; tilt: boolean }, solid = 0): void => {
      const k = K[name];
      const mats = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: k.double ? THREE.DoubleSide : THREE.FrontSide });
      this.mats.push(mats);
      const mesh = new THREE.InstancedMesh(k.geo, mats, want);
      mesh.castShadow = name !== 'lily' && name !== 'mushrooms';
      mesh.receiveShadow = true;
      let n = 0;
      for (let i = 0; i < tries && n < want; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (PLAY_RADIUS - 12);
        const x = Math.sin(a) * d, z = Math.cos(a) * d;
        if (!pick(x, z)) continue;
        const s = 0.8 + r() * 0.5;
        const p = at(x, z);
        const nrm = terrainNormal(x, z);
        this._q.setFromEuler(this._e.set(0, r() * Math.PI * 2, 0));
        if (p.tilt) this._q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nrm[0], nrm[1], nrm[2])));
        this._m.compose(this._p.set(x, p.y, z), this._q, this._s.set(s, s, s));
        mesh.setMatrixAt(n++, this._m);
        if (solid > 0) this.host.addCollider({ kind: 'cyl', x, z, r: solid * s, y0: p.y - 1, y1: p.y + 1.1 * s });
      }
      mesh.count = n;
      this.counts[name] = n;
      mesh.computeBoundingSphere();
      (name === 'lily' ? this.pads : this.group).add(mesh);
      this.meshes.set(name, mesh);
    };
    const ground = (x: number, z: number): { y: number; tilt: boolean } => ({ y: terrainHeight(x, z) - 0.04, tilt: true });
    const land = (rad: number) => (x: number, z: number): boolean => this.free(x, z, rad);
    if (dry) {
      place('rocks', 110, 4000, land(K.rocks.radius), ground, 0.75);
      place('scrub', 220, 5000, land(K.scrub.radius), ground);
    } else {
      place('boulders', 90, 4000, land(K.boulders.radius), ground, 0.9);
      place('log', 60, 4000, land(K.log.radius), ground);
      place('stump', 70, 4000, land(K.stump.radius), ground);
      place('mushrooms', 90, 4000, land(K.mushrooms.radius), ground);
      place('fern', 240, 6000, land(K.fern.radius), ground);
      place('flowers', 170, 5000, land(K.flowers.radius), ground);
    }
    // The modelled dressing: at once if it has loaded, else when it does.
    const lib = natureLoaded();
    if (lib) this.useModels(lib, K);
    else loadNature().then((l) => { if (!this.gone) this.useModels(l, K); }, () => undefined);
    // The shore: reeds where the water meets the land, lily pads on the still shallows.
    const w = ZONES[this.zone].water;
    if (w) {
      const inRect = (): [number, number] => [w.x0 + r() * (w.x1 - w.x0), w.z0 + r() * (w.z1 - w.z0)];
      const depth = (x: number, z: number): number | null => {
        const lv = this.host.waterAt(x, z);
        return lv === null ? null : lv - terrainHeight(x, z);
      };
      const reedMesh = (): void => {
        const k = K.reeds;
        const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide });
        this.mats.push(mat);
        const mesh = new THREE.InstancedMesh(k.geo, mat, 280);
        let n = 0;
        for (let i = 0; i < 9000 && n < 280; i++) {
          const [x, z] = inRect();
          const d = depth(x, z);
          if (d === null || d < 0.05 || d > 0.7 || Math.hypot(x, z) > PLAY_RADIUS - 10 || roadDistance(x, z) < ROAD_HALF_WIDTH + 2) continue;
          // Reeds grow in clumps: a few round each spot found.
          for (let c = 0; c < 3 && n < 280; c++) {
            const cx = x + (r() - 0.5) * 2.5, cz = z + (r() - 0.5) * 2.5;
            const cd = depth(cx, cz);
            if (cd === null || cd < 0 || cd > 0.8) continue;
            const s = 0.75 + r() * 0.5;
            this._q.setFromEuler(this._e.set(0, r() * Math.PI * 2, 0));
            this._m.compose(this._p.set(cx, terrainHeight(cx, cz) - 0.05, cz), this._q, this._s.set(s, s * (0.85 + r() * 0.3), s));
            mesh.setMatrixAt(n++, this._m);
          }
        }
        mesh.count = n;
        this.counts.reeds = n;
        mesh.computeBoundingSphere();
        this.group.add(mesh);
      };
      reedMesh();
      place('lily', 170, 9000, (x, z) => {
        const d = depth(x, z);
        return d !== null && d > 0.6 && d < 3 && Math.hypot(x, z) < PLAY_RADIUS - 10;
      }, (x, z) => ({ y: (this.host.waterAt(x, z) ?? 0) + 0.025, tilt: false }));
    }
  }

  /**
   * The small life round the camera. Butterflies by day in fair weather, dragonflies when there is
   * water close by, fireflies after dusk. `waterOffset` keeps the lily pads on a rising or falling
   * surface; `frozen` hides them under the ice.
   */
  update(time: number, dt: number, cam: THREE.Vector3, night: number, rain: number, frozen: boolean, waterOffset: number): void {
    this.pads.position.y = waterOffset;
    this.pads.visible = !frozen;
    const dry = DRY.has(this.zone) || this.zone === ZoneId.Margin;
    const day = night < 0.45 && rain < 0.3;
    // Butterflies and dragonflies.
    let n = 0;
    if (day) {
      const nearWater = this.host.waterAt(cam.x, cam.z) !== null || [[20, 0], [-20, 0], [0, 20], [0, -20]].some(([dx, dz]) => this.host.waterAt(cam.x + dx, cam.z + dz) !== null);
      for (let i = 0; i < this.flies.length; i++) {
        const f = this.flies[i];
        if (f.dragon ? !nearWater : dry && i % 3 !== 0) continue;
        // Out of range: settle somewhere new round the camera (over the water for a dragonfly).
        if (Math.hypot(f.home.x - cam.x, f.home.z - cam.z) > 40) {
          for (let k = 0; k < 6; k++) {
            const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 26;
            const x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d;
            const wet = this.host.waterAt(x, z);
            if (f.dragon ? wet === null : wet !== null) continue;
            f.home.set(x, (wet ?? terrainHeight(x, z)) + (f.dragon ? 0.6 : 0.5) + Math.random() * 0.8, z);
            f.pos.copy(f.home);
            break;
          }
        }
        if (f.home.x > 1e5) continue;
        const t = time * f.speed + f.phase;
        // Butterflies loop lazily round their flower; dragonflies dart and hang.
        const dart = f.dragon ? Math.floor(t * 0.7) : 0;
        const rx = f.dragon ? Math.sin(dart * 12.9) * 3 : Math.sin(t * 0.7) * 1.6 + Math.sin(t * 1.9) * 0.4;
        const rz = f.dragon ? Math.cos(dart * 7.3) * 3 : Math.cos(t * 0.53) * 1.6 + Math.cos(t * 2.3) * 0.4;
        const ry = f.dragon ? 0.1 * Math.sin(t * 3) : Math.abs(Math.sin(t * 1.3)) * 0.5;
        const tx = f.home.x + rx, ty = f.home.y + ry, tz = f.home.z + rz;
        const k = 1 - Math.exp(-(f.dragon ? 6 : 2) * dt);
        const px = f.pos.x, pz = f.pos.z;
        f.pos.x += (tx - f.pos.x) * k;
        f.pos.y += (ty - f.pos.y) * k;
        f.pos.z += (tz - f.pos.z) * k;
        const yaw = Math.atan2(f.pos.x - px, f.pos.z - pz);
        const flap = f.dragon ? Math.sin(time * 60 + i) * 0.35 : Math.sin(time * 14 + i) * 1.1;
        const size = f.dragon ? 0.9 : 0.7 + (i % 4) * 0.08;
        for (const [wing, side] of [[this.wingL, 1], [this.wingR, -1]] as const) {
          this._q.setFromEuler(this._e.set(0, yaw, side * flap, 'YXZ'));
          this._m.compose(f.pos, this._q, this._s.set(size, size, f.dragon ? size * 1.8 : size));
          wing.setMatrixAt(n, this._m);
        }
        n++;
      }
    }
    for (const w of [this.wingL, this.wingR]) {
      w.count = n;
      w.instanceMatrix.needsUpdate = true;
      if (w.instanceColor) w.instanceColor.needsUpdate = true;
    }
    // Fireflies at dusk and after, not in the desert or the rain.
    const glow = night > 0.35 && rain < 0.4 && !dry;
    this.glow.visible = glow;
    if (glow) {
      const strength = Math.min(1, (night - 0.35) / 0.3);
      for (let i = 0; i < this.bugs.length; i++) {
        const b = this.bugs[i];
        if (Math.hypot(b.home.x - cam.x, b.home.z - cam.z) > 32) {
          const a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 26;
          const x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d;
          b.home.set(x, (this.host.waterAt(x, z) ?? terrainHeight(x, z)) + 0.4 + Math.random() * 1.6, z);
        }
        const t = time * 0.6 + b.phase;
        this.glowPos[i * 3] = b.home.x + Math.sin(t) * 1.2 + Math.sin(t * 2.7) * 0.3;
        this.glowPos[i * 3 + 1] = b.home.y + Math.sin(t * 1.3) * 0.4;
        this.glowPos[i * 3 + 2] = b.home.z + Math.cos(t * 0.8) * 1.2;
        const pulse = Math.max(0, Math.sin(time * 2.2 + b.phase * 3)) ** 3 * strength;
        this.glowCol[i * 3] = 0.85 * pulse;
        this.glowCol[i * 3 + 1] = 1.0 * pulse;
        this.glowCol[i * 3 + 2] = 0.35 * pulse;
      }
      this.glow.geometry.attributes.position.needsUpdate = true;
      this.glow.geometry.attributes.color.needsUpdate = true;
    }
  }

  dispose(): void {
    this.gone = true;
    const shared = new Set(shapedCache.values());
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((m.isMesh || (o as THREE.Points).isPoints) && !shared.has(m.geometry)) m.geometry.dispose();
    });
    for (const m of this.mats) m.dispose();
  }
}
