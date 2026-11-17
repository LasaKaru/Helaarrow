import { BATTLE, battleSpot, fieldPoint, type FieldSpot } from '../../shared/fieldbattle';
import * as THREE from 'three';
import { terrainHeight, PLAY_RADIUS, ZoneId, WONDERS, ROADS, ROAD_HALF_WIDTH, CITIES, cityHeight, VILLAGES } from '../../shared/terrain';
import { FORT_SITE, fortSpot } from '../../shared/factions';
import { KEEP } from '../../shared/stronghold';
import { Ambient } from './Ambient';
import { CONTEST, fieldSpot, stopIn } from '../../shared/tournament';
import { buildCity, type CityInfo } from './City';
import { Foliage } from './Foliage';
import { Colossi } from './Colossi';
import { InkPaint, type Vine } from './InkPaint';
import type { ZoneDef } from '../../shared/zones';
import type { Palette } from '../render/Palette';
import { toonUnique, terrainToon, isSharedToon } from '../render/Materials';
import { addSnowCaps } from '../render/Snow';
import { GeoBatch } from './GeoBatch';
import { ColliderGrid } from './Colliders';
import { Banner } from './Banner';
import { addObelisk, tabletGeometry } from './Landmarks';
import { rng, randRange, TAU } from '../core/math';
import { createKit, type ZoneKit, type ZoneMaterials } from './zones/kit';
import { buildMeadows } from './zones/meadows';
import { buildLanka } from './zones/lanka';
import { buildWonders } from './zones/wonders';
import { buildHighlands } from './zones/highlands';
import { buildYamato } from './zones/yamato';
import { buildVillage, type VillageInfo } from './Village';
import { buildJoseon } from './zones/joseon';
import { buildAnuradhapura } from './zones/anuradhapura';
import { buildSilkRoad } from './zones/silk';
import { buildAngkor } from './zones/angkor';
import { buildHimalaya } from './zones/himalaya';
import { buildBagan } from './zones/bagan';
import { buildLankapura } from './zones/lankapura';
import { buildKandy } from './zones/kandy';
import { buildYala } from './zones/yala';
import { buildChina } from './zones/china';
import { buildRus } from './zones/rus';
import { buildAmazon } from './zones/amazon';
import { buildRhine } from './zones/rhine';
import { buildAnatolia } from './zones/anatolia';
import { buildPoland } from './zones/poland';
import { buildFrance } from './zones/france';
import { buildMexico } from './zones/mexico';
import { buildAyutthaya } from './zones/ayutthaya';
import { buildNile } from './zones/nile';
import { buildMargin } from './zones/margin';
import { buildYamatoExtras } from './zones/yamato2';
import { buildJoseonExtras } from './zones/joseon2';
import { buildHanFerry, buildLakeBarge, buildRaceBoats } from './zones/boats';
import { buildArcheryRanges } from './zones/archery';
import { buildShrines } from './zones/shrines';
import { buildCrafts } from './zones/crafts';
import { climateOf, freezes, type Season } from '../../shared/seasons';
import { buildCountryside, type Countryside } from './Countryside';

/**
 * The playable world for one zone: terrain, landmarks, field props,
 * banner sites and animated set pieces. Rebuilt when the zone changes.
 */
const ICE_STILL = new THREE.Vector3();

export class World {
  readonly group = new THREE.Group();
  readonly colliders = new ColliderGrid(16);
  readonly siteBanners: Banner[] = [];
  private readonly pennants: Banner[] = [];
  private readonly mats: ZoneMaterials;
  private readonly kit: ZoneKit;
  /** The zone's secret city: hay carts, viewpoints, street graph, doors. */
  city!: CityInfo;
  villages: VillageInfo[] = [];
  /** The countryside between the landmarks (H7). */
  countryside: Countryside | null = null;
  /** Where the land's fort stands (X4), or null. */
  fortAt: { x: number; z: number; yaw: number } | null = null;
  /** Ambient detail and small life (V7). */
  ambient: Ambient | null = null;
  /** The tournament field's shooting line and the way the targets lie (X10), in a land that hosts a stop. */
  fieldAt: { x: number; z: number; yaw: number } | null = null;
  /** The battlefield (W5): where the warlord's host meets your army; yaw points from your line to theirs. */
  battleAt: FieldSpot | null = null;
  private readonly terrainMat: THREE.MeshToonMaterial;
  private readonly roadMats: THREE.MeshToonMaterial[] = [];
  private foliage!: Foliage;
  /** Painted Azure bridges and Dream vines. */
  readonly paint = new InkPaint();
  private colossi!: Colossi;

  /**
   * Build the world. With `deferred`, nothing is built yet: call `stages()`
   * and advance it one step per frame (the loading screen does this).
   */
  constructor(private readonly palette: Palette, readonly zone: ZoneDef, mats: ZoneMaterials, deferred = false) {
    this.mats = mats;
    // The terrain also takes the ground's real colours in the Living World looks (R1).
    this.terrainMat = palette.bind(terrainToon(0xefede6), 'paper');
    const dynamic = new THREE.Group();
    dynamic.name = 'dynamic';
    this.kit = createKit(palette, this.colliders, dynamic, mats);
    this.group.add(this.paint.group);
    if (!deferred) for (const _ of this.stages()) { /* build everything now */ }
  }

  /** Build steps, each yielding a label for the loading screen. */
  *stages(): Generator<string> {
    const zone = this.zone;
    this.group.add(this.buildTerrain());
    yield 'Inking the terrain';
    this.group.add(this.kit.group);
    this.kit.avoid.push(...zone.sites.map(([x, z]): [number, number, number] => [x, z, 22]));
    this.kit.avoid.push([zone.boss[0], zone.boss[1], 26], [zone.spawn[0], zone.spawn[1], 15]);
    // Your own fort (X10): the ruined keep's ground stays clear of props, trees, forts and camps.
    if (zone.id === KEEP.zone) this.kit.avoid.push([KEEP.x, KEEP.z, KEEP.radius + 8]);
    if (zone.id === ZoneId.Lanka) buildLanka(this.kit);
    else if (zone.id === ZoneId.Wonders) buildWonders(this.kit);
    else if (zone.id === ZoneId.Highlands) buildHighlands(this.kit);
    else if (zone.id === ZoneId.Yamato) { buildYamato(this.kit); buildYamatoExtras(this.kit); buildLakeBarge(this.kit); }
    else if (zone.id === ZoneId.Joseon) { buildJoseon(this.kit); buildJoseonExtras(this.kit); buildHanFerry(this.kit); }
    else if (zone.id === ZoneId.Anuradhapura) buildAnuradhapura(this.kit);
    else if (zone.id === ZoneId.SilkRoad) buildSilkRoad(this.kit);
    else if (zone.id === ZoneId.Angkor) { buildAngkor(this.kit); buildRaceBoats(this.kit); }
    else if (zone.id === ZoneId.Himalaya) buildHimalaya(this.kit);
    else if (zone.id === ZoneId.Bagan) buildBagan(this.kit);
    else if (zone.id === ZoneId.Lankapura) buildLankapura(this.kit);
    else if (zone.id === ZoneId.Kandy) buildKandy(this.kit);
    else if (zone.id === ZoneId.Yala) buildYala(this.kit);
    else if (zone.id === ZoneId.China) buildChina(this.kit);
    else if (zone.id === ZoneId.Rus) buildRus(this.kit);
    else if (zone.id === ZoneId.Amazon) buildAmazon(this.kit);
    else if (zone.id === ZoneId.Rhine) buildRhine(this.kit);
    else if (zone.id === ZoneId.Anatolia) buildAnatolia(this.kit);
    else if (zone.id === ZoneId.Poland) buildPoland(this.kit);
    else if (zone.id === ZoneId.France) buildFrance(this.kit);
    else if (zone.id === ZoneId.Mexico) buildMexico(this.kit);
    else if (zone.id === ZoneId.Ayutthaya) buildAyutthaya(this.kit);
    else if (zone.id === ZoneId.Nile) buildNile(this.kit);
    else if (zone.id === ZoneId.Margin) buildMargin(this.kit);
    else buildMeadows(this.kit);
    // Archery ranges (F12).
    buildArcheryRanges(this.kit, zone.id);
    buildShrines(this.kit, zone.id);
    // The zone's secret city (README §12.5).
    this.city = buildCity(this.kit, CITIES[zone.id], cityHeight(zone.id));
    // Villages outside the walls (README §12.8).
    this.villages = VILLAGES[zone.id].map((v) => buildVillage(this.kit, v));
    // Cooking fires and the potter's wheel (F19), placed once the houses stand.
    this.cookSpots = buildCrafts(this.kit, zone.id);
    // The land's fort (X4): sited now, so groves, farmsteads and trees keep out of its walls.
    const keep = (x: number, z: number): boolean => zone.id === KEEP.zone && Math.hypot(x - KEEP.x, z - KEEP.z) < KEEP.radius + FORT_SITE.radius + 30;
    this.fortAt = fortSpot(zone.id, (x, z) => keep(x, z) || this.waterAt(x, z) !== null || this.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 0.5, z)));
    if (this.fortAt) this.kit.avoid.push([this.fortAt.x, this.fortAt.z, FORT_SITE.radius + 5]);
    // The tournament field (X10) in a land that hosts a stop: open ground outside the walls, kept clear of trees.
    const fort = this.fortAt;
    this.fieldAt = stopIn(zone.id) ? fieldSpot(zone.id, (x, z) => keep(x, z) || (!!fort && Math.hypot(x - fort.x, z - fort.z) < FORT_SITE.radius + 14)
      || this.waterAt(x, z) !== null || this.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 0.5, z))) : null;
    if (this.fieldAt) {
      const f = this.fieldAt;
      for (let d = -6; d <= CONTEST.field.clear; d += 10) this.kit.avoid.push([f.x + Math.sin(f.yaw) * d, f.z + Math.cos(f.yaw) * d, CONTEST.field.width / 2 + 3]);
    }
    // The battlefield (W5): open ground clear of the fort, the tournament field and the water, kept clear of trees.
    const tourney = this.fieldAt;
    this.battleAt = battleSpot(zone.id, (x, z) => keep(x, z) || (!!fort && Math.hypot(x - fort.x, z - fort.z) < FORT_SITE.radius + 20)
      || (!!tourney && Math.hypot(x - tourney.x, z - tourney.z) < CONTEST.field.clear + 20)
      || this.waterAt(x, z) !== null || this.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 0.5, z)));
    if (this.battleAt) {
      const b = this.battleAt;
      for (let a = -BATTLE.apart / 2 - BATTLE.margin; a <= BATTLE.apart / 2 + BATTLE.margin; a += 12) {
        for (const c of [-BATTLE.width / 3, BATTLE.width / 3]) {
          const p = fieldPoint(b, a, c);
          this.kit.avoid.push([p.x, p.z, BATTLE.width / 3 + 4]);
        }
      }
    }
    // The open land between them (H7): groves, fields, farmsteads, ruins, camps, shrines…
    this.countryside = buildCountryside(this.kit, zone.id, (x, z) => this.waterAt(x, z) === null);
    this.group.add(this.countryside.group);
    yield 'Raising the landmarks';
    const near = this.kit.batch.build(true, true);
    near.name = 'landmarks';
    this.group.add(near);
    const far = this.kit.farBatch.build(false, false);
    far.name = 'horizon';
    this.group.add(far);
    this.buildRoads();
    this.buildWater();
    // Frozen lakes (winter): the ice is a walkable surface at the water line.
    this.kit.platforms.push((x, z, y) => {
      if (!this.frozen) return null;
      const lv = this.waterAt(x, z);
      return lv !== null && y > lv - 1.6 ? { top: lv, vel: ICE_STILL, id: -1 } : null;
    });
    yield 'Drawing the roads';
    this.foliage = new Foliage(zone.id, this.palette, this.colliders, this.kit.avoid, this.countryside?.plants ?? []);
    this.foliage.group.name = 'foliage';
    this.group.add(this.foliage.group);
    // Ambient detail (V7): logs, stumps, mushrooms, ferns and boulders, reeds and lily pads, and small life.
    this.ambient = new Ambient(zone.id, {
      waterAt: (x, z) => this.waterAt(x, z),
      blocked: (x, z) => this.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 0.5, z)),
      avoid: this.kit.avoid,
      addCollider: (c) => this.colliders.add(c),
    });
    this.group.add(this.ambient.group);
    yield 'Planting the trees';
    this.colossi = new Colossi(zone.id, this.palette);
    this.colossi.group.name = 'colossi';
    this.group.add(this.colossi.group);
    this.kit.updaters.push((t, dt) => this.colossi.update(t, dt));
    yield 'Waking the colossi';
    this.buildField();
    this.buildSites();
    // Winter snow settles on roofs, walls and rocks — not on trees (recoloured instead), water or the far giants.
    const noSnow = new Set<THREE.Object3D>([this.foliage.group, this.colossi.group]);
    if (this.waterMesh) noSnow.add(this.waterMesh);
    for (const child of this.group.children) if (!noSnow.has(child)) addSnowCaps(child, isSharedToon);
    yield 'Raising the banners';
  }

  /** Number of steps in `stages()` (for progress bars). */
  static readonly STAGE_COUNT = 6;

  /** Dirt roads with darker wheel ruts, draped over the terrain. */
  private buildRoads(): void {
    const dirt = this.palette.blend(toonUnique(0xd2c3a2), 0xd2c3a2, 'paper', 0.45);
    const rut = this.palette.blend(toonUnique(0xa89676), 0xa89676, 'paper', 0.35);
    this.roadMats.push(dirt, rut);
    const strip = (pts: THREE.Vector2[], offset: number, half: number, lift: number): THREE.BufferGeometry => {
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.y - a.y;
        const l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        for (const s of [-1, 1]) {
          const x = pts[i].x + nx * (offset + s * half), z = pts[i].y + nz * (offset + s * half);
          pos.push(x, terrainHeight(x, z) + lift, z);
        }
        if (i < pts.length - 1) {
          const k = i * 2;
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    for (const road of ROADS[this.zone.id]) {
      // Resample each polyline every 1.5 m so the ribbon hugs the ground.
      const pts: THREE.Vector2[] = [];
      for (let i = 1; i < road.length; i++) {
        const [ax, az] = road[i - 1], [bx, bz] = road[i];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
        for (let k = 0; k < n; k++) pts.push(new THREE.Vector2(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n));
      }
      pts.push(new THREE.Vector2(...road[road.length - 1]));
      const main = new THREE.Mesh(strip(pts, 0, ROAD_HALF_WIDTH + 0.4, 0.07), dirt);
      main.receiveShadow = true;
      this.group.add(main);
      for (const o of [-0.85, 0.85]) {
        const m = new THREE.Mesh(strip(pts, o, 0.16, 0.09), rut);
        m.receiveShadow = true;
        this.group.add(m);
      }
    }
  }

  heightAt(x: number, z: number): number {
    return terrainHeight(x, z);
  }

  /** Walkable height under (x, z) for something at height y: terrain, prop tops, painted bridges. */
  groundAt(x: number, z: number, y: number): number {
    let g = Math.max(terrainHeight(x, z), this.colliders.topAt(x, z, y), this.paint.bridgeHeight(x, z, y));
    for (const p of this.kit.platforms) {
      const hit = p(x, z, y);
      if (hit && hit.top > g) g = hit.top;
    }
    return g;
  }

  /** How far toward a pencil sketch the world is at a point (the Margin; 0 elsewhere). */
  sketchAt(x: number, y: number, z: number): number {
    return this.kit.sketchAt ? this.kit.sketchAt(x, y, z) : 0;
  }

  /** Upward pull (m/s²) of a wind column at a point; it fades out over the last few metres below the top. */
  updraftAt(x: number, y: number, z: number): number {
    for (const u of this.kit.updrafts) {
      if (Math.hypot(x - u.x, z - u.z) < u.r && y < u.top) return 44 * Math.min(1, (u.top - y) / 4);
    }
    return 0;
  }

  /** The hot spring a point is wading in, if any. */
  warmPoolAt(x: number, y: number, z: number): { x: number; z: number; r: number; y: number } | null {
    for (const p of this.kit.warmPools) if (Math.hypot(x - p.x, z - p.z) < p.r && Math.abs(y - p.y) < 1.4) return p;
    return null;
  }

  /** The cave a point is inside, if any. */
  caveAt(x: number, y: number, z: number): import('./zones/kit').CaveVolume | null {
    for (const c of this.kit.caves) if (Math.hypot(x - c.x, z - c.z) < c.r && y > c.floor - 2 && y < c.ceiling) return c;
    return null;
  }

  /** Water surface height at (x, z), or null on dry land. */
  waterAt(x: number, z: number): number | null {
    const w = this.zone.water;
    if (!w || x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) return null;
    const level = w.level + this.kit.waterOffset;
    return terrainHeight(x, z) < level - 0.2 ? level : null;
  }

  private buildWater(): void {
    const w = this.zone.water;
    if (!w) return;
    const geo = new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0, 1, 1).rotateX(-Math.PI / 2);
    // Double-sided, so a diver looking up sees the surface (I14).
    const mat = this.palette.blend(toonUnique(0x5f8fb4, { side: THREE.DoubleSide }), 0x5f8fb4, 'paper', 0.25);
    mat.transparent = true;
    mat.opacity = 0.86;
    // The surface leaves the depth buffer to the bed below, so the water shader can tell how deep it is (V2).
    mat.depthWrite = false;
    this.roadMats.push(mat);
    this.waterMat = mat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((w.x0 + w.x1) / 2, w.level, (w.z0 + w.z1) / 2);
    mesh.receiveShadow = true;
    mesh.name = 'water';
    this.group.add(mesh);
    this.waterMesh = mesh;
  }

  /** The open water for reflections (I9): level and extent, or null (no water, or frozen over). */
  waterSurface(): { level: number; x0: number; x1: number; z0: number; z1: number } | null {
    const w = this.zone.water;
    if (!w || this.frozen || !this.waterMesh) return null;
    return { level: this.waterMesh.position.y, x0: w.x0, x1: w.x1, z0: w.z0, z1: w.z1 };
  }

  private waterMesh: THREE.Mesh | null = null;
  private waterMat: THREE.MeshToonMaterial | null = null;
  /** Where the cooking fires are (F19). */
  cookSpots: [number, number][] = [];
  /** Still water has frozen over (winter in cold climates). */
  frozen = false;

  /** Turn the world to a season: tree colours, and lakes freezing or thawing. */
  setSeason(prev: Season, season: Season, blend: number): void {
    this.foliage.setSeason(this.zone.id, prev, season, blend, this.palette);
    const c = climateOf(this.zone.id);
    const f = blend > 0.5 ? freezes(c, season) : freezes(c, prev);
    if (f === this.frozen) return;
    this.frozen = f;
    if (this.waterMat) {
      this.palette.rebase(this.waterMat, f ? 0xd6e6ee : 0x5f8fb4);
      this.waterMat.opacity = f ? 0.97 : 0.86;
    }
  }

  /** The moving platform (train roof) under a point, if any. */
  platformAt(x: number, z: number, y: number): { top: number; vel: THREE.Vector3; id: number } | null {
    for (const p of this.kit.platforms) {
      const hit = p(x, z, y);
      if (hit) return hit;
    }
    return null;
  }

  /** Boardable vehicles in the zone (train cars). */
  boardables(): { pos: THREE.Vector3; top: number; id: number; endsIn: number }[] {
    return this.kit.boardables.flatMap((b) => b());
  }

  vineAt(x: number, z: number, y: number): Vine | null {
    return this.paint.vineAt(x, z, y);
  }

  private buildTerrain(): THREE.Mesh {
    const size = 2000;
    const seg = 420;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const pyramid = this.zone.id === ZoneId.Wonders;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let y = terrainHeight(x, z) - 0.02;
      // The render mesh is too coarse for El Castillo's steps: tuck it under
      // the stepped geometry (physics still uses the exact height field).
      if (pyramid && Math.max(Math.abs(x - WONDERS.pyramid[0]), Math.abs(z - WONDERS.pyramid[1])) < WONDERS.pyramidHalf + 1) y = Math.min(y, 0.9);
      pos.setY(i, y);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  /** Release GPU resources when leaving the zone. */
  dispose(): void {
    this.paint.clear();
    this.palette.unbind(this.terrainMat);
    for (const m of this.roadMats) this.palette.unbind(m);
    this.foliage.dispose(this.palette);
    this.colossi.dispose();
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
  }

  /** Props inside the playable meadow, with colliders. */
  private buildField(): void {
    const b = new GeoBatch();
    const m = this.mats;
    const r = rng(2024 + this.zone.id * 17);
    const avoid = this.kit.avoid;
    const clear = (x: number, z: number, d: number): boolean => avoid.every(([ax, az, ar]) => Math.hypot(x - ax, z - az) > Math.max(d, ar));

    // Standing stones (the Bone Meadows signature; sparse elsewhere).
    const stones = this.zone.id === ZoneId.Meadows ? 96 : 22;
    for (let i = 0; i < stones; i++) {
      const a = r() * TAU, d = randRange(r, 30, PLAY_RADIUS - 20);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!clear(x, z, 22)) continue;
      const h = randRange(r, 2.6, 7.5), w = randRange(r, 0.9, 1.8);
      const y = terrainHeight(x, z);
      addObelisk(b, r() < 0.12 ? m.ink : m.stone, x, y, z, h, w, (r() - 0.5) * 0.18, (r() - 0.5) * 0.18, r() * TAU);
      this.colliders.add({ kind: 'cyl', x, z, r: w * 0.55, y0: y - 1, y1: y + h });
    }
    // Tablets.
    const tablet = tabletGeometry();
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU, d = randRange(r, 40, PLAY_RADIUS - 30);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!clear(x, z, 20)) continue;
      const y = terrainHeight(x, z);
      const yaw = r() * TAU;
      const s = randRange(r, 1, 2.2);
      b.add(tablet, m.stone, x, y - 0.3, z, (r() - 0.5) * 0.1, yaw, (r() - 0.5) * 0.1, s, s, s);
      this.colliders.add({ kind: 'box', x, z, hx: 1.4 * s, hz: 0.45 * s, yaw, y0: y - 1, y1: y + 4.2 * s });
    }
    // Small ruin clusters (broken columns + blocks) for cover.
    for (let c = 0; c < 20; c++) {
      const a = r() * TAU, d = randRange(r, 50, PLAY_RADIUS - 30);
      const cx = Math.sin(a) * d, cz = Math.cos(a) * d;
      if (!clear(cx, cz, 26)) continue;
      for (let k = 0; k < 5; k++) {
        const x = cx + randRange(r, -9, 9), z = cz + randRange(r, -9, 9);
        const y = terrainHeight(x, z);
        const h = randRange(r, 1.5, 6);
        b.add(new THREE.CylinderGeometry(0.75, 0.85, h, 10), m.stone, x, y + h / 2 - 0.3, z);
        this.colliders.add({ kind: 'cyl', x, z, r: 0.85, y0: y - 1, y1: y + h });
      }
      for (let k = 0; k < 4; k++) {
        const x = cx + randRange(r, -10, 10), z = cz + randRange(r, -10, 10);
        const y = terrainHeight(x, z);
        const s = randRange(r, 1, 2.2);
        const yaw = r() * TAU;
        b.add(new THREE.BoxGeometry(1, 1, 1), m.stoneDark, x, y + s * 0.3, z, 0, yaw, (r() - 0.5) * 0.3, s * 2.2, s * 1.1, s * 1.3);
        this.colliders.add({ kind: 'box', x, z, hx: s * 1.1, hz: s * 0.65, yaw, y0: y - 1, y1: y + s * 0.9 });
      }
    }
    const group = b.build(true, true);
    group.name = 'field';
    this.group.add(group);

    // Rocks (instanced).
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const p = rockGeo.attributes.position as THREE.BufferAttribute;
    const rr = rng(5);
    for (let i = 0; i < p.count; i++) {
      const s = 0.82 + rr() * 0.3;
      p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
    }
    rockGeo.computeVertexNormals();
    const count = 480;
    const rocks = new THREE.InstancedMesh(rockGeo, m.stoneDark, count);
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let n = 0;
    for (let i = 0; i < count; i++) {
      const a = r() * TAU, d = randRange(r, 15, PLAY_RADIUS + 80);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!clear(x, z, 10)) continue;
      const s = Math.pow(r(), 2.2) * 2.6 + 0.3;
      const y = terrainHeight(x, z);
      e.set(r(), r() * TAU, r());
      q.setFromEuler(e);
      mtx.compose(new THREE.Vector3(x, y + s * 0.2, z), q, new THREE.Vector3(s, s, s));
      rocks.setMatrixAt(n++, mtx);
      if (s > 1.1 && d < PLAY_RADIUS + 20) this.colliders.add({ kind: 'cyl', x, z, r: s * 0.85, y0: y - 1, y1: y + s * 0.9 });
    }
    rocks.count = n;
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    this.group.add(rocks);

    // Red pennants along ridges, blue team standards near the spawn.
    for (let i = 0; i < 50; i++) {
      const a = r() * TAU, d = randRange(r, 25, PLAY_RADIUS);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (!clear(x, z, 15)) continue;
      const pen = new Banner({ poleHeight: 2.6, width: 0.9, height: 0.55, team: 'red', pennant: true });
      pen.group.position.set(x, terrainHeight(x, z), z);
      pen.group.rotation.y = r() * TAU;
      this.group.add(pen.group);
      this.pennants.push(pen);
    }
    const blue = new Banner({ poleHeight: 11, width: 1.6, height: 3.4, team: 'blue' });
    const bx = this.zone.spawn[0] - 16, bz = this.zone.spawn[1] + 22;
    blue.group.position.set(bx, terrainHeight(bx, bz), bz);
    this.group.add(blue.group);
    this.pennants.push(blue);
    this.colliders.add({ kind: 'cyl', x: blue.group.position.x, z: blue.group.position.z, r: 0.25, y0: blue.group.position.y - 1, y1: blue.group.position.y + 11 });
  }

  private buildSites(): void {
    const b = new GeoBatch();
    const all = [...this.zone.sites, this.zone.boss];
    for (let idx = 0; idx < all.length; idx++) {
      const [x, z] = all[idx];
      const y = terrainHeight(x, z);
      // The Colosseum already frames its arena; skip the marker ring there.
      const ring = !(idx === all.length - 1 && this.zone.id === ZoneId.Wonders);
      const banner = new Banner({ poleHeight: 9, width: 1.5, height: 3, team: 'red' });
      banner.group.position.set(x, y, z);
      this.group.add(banner.group);
      this.siteBanners.push(banner);
      this.colliders.add({ kind: 'cyl', x, z, r: 0.3, y0: y - 1, y1: y + 9 });
      // Ring of arena stones.
      for (let k = 0; k < (ring ? 9 : 0); k++) {
        const a = (k / 9) * TAU + 0.2;
        const sx = x + Math.cos(a) * 16, sz = z + Math.sin(a) * 16;
        const sy = terrainHeight(sx, sz);
        const h = 2.2 + (k % 3) * 0.8;
        addObelisk(b, this.mats.stone, sx, sy, sz, h, 1.1, 0, 0, a);
        this.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 0.6, y0: sy - 1, y1: sy + h });
      }
      // Base plinth.
      b.add(new THREE.CylinderGeometry(1.2, 1.5, 0.6, 8), this.mats.stoneDark, x, y + 0.1, z);
    }
    this.siteBanners[this.siteBanners.length - 1].group.visible = false; // boss banner appears later
    this.group.add(b.build(true, true));
  }

  /** Per-frame LOD / distance culling for chunked instanced props. */
  setViewer(p: THREE.Vector3): void {
    for (const c of this.kit.chunks) c.update(p);
    for (const c of this.foliage.chunks) c.update(p);
  }

  update(time: number, dt = 1 / 60): void {
    this.paint.update(dt);
    for (const u of this.kit.updaters) u(time, dt);
    if (this.waterMesh && this.zone.water) this.waterMesh.position.y = this.zone.water.level + this.kit.waterOffset;
    const wind = this.palette.uniforms.uWind.value;
    for (const p of this.pennants) p.update(time, wind);
    for (const s of this.siteBanners) if (s.group.visible) s.update(time, wind);
  }

  /** Butterflies, dragonflies and fireflies round the camera, and lily pads on the water (V7). */
  updateAmbient(time: number, dt: number, cam: THREE.Vector3, night: number, rain: number): void {
    this.ambient?.update(time, dt, cam, night, rain, this.frozen, this.kit.waterOffset);
  }

  /** March a ray against the terrain. Returns distance or -1. */
  raycastTerrain(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number {
    let prevT = 0;
    if (origin.y - terrainHeight(origin.x, origin.z) < 0) return 0;
    const step = 1.5;
    for (let t = step; t <= maxDist; t += step) {
      const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      const h = y - terrainHeight(x, z);
      if (h < 0) {
        // Refine with bisection.
        let a = prevT, bb = t;
        for (let i = 0; i < 8; i++) {
          const mid = (a + bb) / 2;
          const my = origin.y + dir.y * mid;
          if (my - terrainHeight(origin.x + dir.x * mid, origin.z + dir.z * mid) < 0) bb = mid; else a = mid;
        }
        return (a + bb) / 2;
      }
      prevT = t;
    }
    return -1;
  }
}
