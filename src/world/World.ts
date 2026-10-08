import * as THREE from 'three';
import { terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import type { Palette } from '../render/Palette';
import { toonUnique } from '../render/Materials';
import { GeoBatch } from './GeoBatch';
import { ColliderGrid } from './Colliders';
import { Banner } from './Banner';
import {
  buildMesaCastle, buildCathedral, buildGothicGate, buildColonnade, addObelisk, buildMonolith, tabletGeometry,
  type LandmarkMaterials,
} from './Landmarks';
import { rng, randRange, TAU } from '../core/math';

/** Banner Site positions (the siege objectives, README §4.2). */
export const SITE_POSITIONS: readonly [number, number][] = [
  [38, 42],
  [-118, 112],
  [132, 150],
];
/** Arena where the Zone Warden appears, in front of the mesa castle. */
export const BOSS_ARENA: [number, number] = [-10, 218];
export const PLAYER_SPAWN: [number, number] = [6, -70];

export class World {
  readonly group = new THREE.Group();
  readonly colliders = new ColliderGrid(16);
  readonly siteBanners: Banner[] = [];
  private readonly pennants: Banner[] = [];
  private readonly mats: LandmarkMaterials;
  readonly glowMaterial: THREE.MeshBasicMaterial;

  constructor(private readonly palette: Palette) {
    const stone = palette.bind(toonUnique(0xd8d6d0), 'stone');
    const stoneDark = palette.bind(toonUnique(0xb0aea8), 'stone', 0.78);
    const ink = palette.bind(toonUnique(0x111111), 'line');
    this.glowMaterial = new THREE.MeshBasicMaterial({ color: 0xfffbe8, side: THREE.DoubleSide });
    this.mats = { stone, stoneDark, ink, glow: this.glowMaterial };

    this.group.add(this.buildTerrain());
    this.buildLandmarks();
    this.buildField();
    this.buildSites();
  }

  heightAt(x: number, z: number): number {
    return terrainHeight(x, z);
  }

  private buildTerrain(): THREE.Mesh {
    const size = 1400;
    const seg = 280;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)) - 0.02);
    }
    geo.computeVertexNormals();
    const mat = this.palette.bind(toonUnique(0xefede6), 'paper');
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  /** Horizon landmarks on the rim (ref 02–04 s, 33–52 s). */
  private buildLandmarks(): void {
    const b = new GeoBatch();
    const m = this.mats;
    const at = (x: number, z: number): number => terrainHeight(x, z);
    const facing = (x: number, z: number): number => Math.atan2(-x, -z);

    buildMesaCastle(b, m, -40, at(-40, 470), 470, 7);
    buildCathedral(b, m, -260, at(-260, 400) - 1, 400, facing(-260, 400), 11);
    buildColonnade(b, m, 210, at(210, 420), 420, facing(210, 420) + Math.PI / 2, 12, 5);
    buildColonnade(b, m, 360, at(360, 180), 180, facing(360, 180) + Math.PI / 2, 9, 6);
    buildGothicGate(b, m, -400, at(-400, -170) - 1, -170, facing(-400, -170));
    buildMonolith(b, m, 330, at(330, -330) - 2, -330, facing(330, -330));
    buildCathedral(b, m, 60, at(60, -470) - 1, -470, facing(60, -470), 19);
    buildGothicGate(b, m, -150, at(-150, 430) - 1, 430, facing(-150, 430));

    // Obelisk forest scattered around the rim (some in black ink, ref 29 s).
    const r = rng(99);
    for (let i = 0; i < 70; i++) {
      const a = r() * TAU;
      const d = randRange(r, 340, 560);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      const h = randRange(r, 10, 34);
      addObelisk(b, r() < 0.15 ? m.ink : m.stone, x, at(x, z), z, h, h * randRange(r, 0.18, 0.3), (r() - 0.5) * 0.25, (r() - 0.5) * 0.25, r() * TAU);
    }
    const group = b.build(true, true);
    group.name = 'landmarks';
    this.group.add(group);
  }

  /** Props inside the playable meadow, with colliders. */
  private buildField(): void {
    const b = new GeoBatch();
    const m = this.mats;
    const r = rng(2024);
    const avoid = [...SITE_POSITIONS, BOSS_ARENA, PLAYER_SPAWN];
    const clear = (x: number, z: number, d: number): boolean => avoid.every(([ax, az]) => Math.hypot(x - ax, z - az) > d);

    // Standing stones.
    for (let i = 0; i < 46; i++) {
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
    for (let i = 0; i < 12; i++) {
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
    for (let c = 0; c < 9; c++) {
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
    const count = 220;
    const rocks = new THREE.InstancedMesh(rockGeo, m.stoneDark, count);
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let n = 0;
    for (let i = 0; i < count; i++) {
      const a = r() * TAU, d = randRange(r, 15, 520);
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
    for (let i = 0; i < 26; i++) {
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
    const bx = PLAYER_SPAWN[0] - 16, bz = PLAYER_SPAWN[1] + 22;
    blue.group.position.set(bx, terrainHeight(bx, bz), bz);
    this.group.add(blue.group);
    this.pennants.push(blue);
    this.colliders.add({ kind: 'cyl', x: blue.group.position.x, z: blue.group.position.z, r: 0.25, y0: blue.group.position.y - 1, y1: blue.group.position.y + 11 });
  }

  private buildSites(): void {
    const b = new GeoBatch();
    for (const [x, z] of [...SITE_POSITIONS, BOSS_ARENA]) {
      const y = terrainHeight(x, z);
      const banner = new Banner({ poleHeight: 9, width: 1.5, height: 3, team: 'red' });
      banner.group.position.set(x, y, z);
      this.group.add(banner.group);
      this.siteBanners.push(banner);
      this.colliders.add({ kind: 'cyl', x, z, r: 0.3, y0: y - 1, y1: y + 9 });
      // Ring of arena stones.
      for (let k = 0; k < 9; k++) {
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

  update(time: number): void {
    const wind = this.palette.uniforms.uWind.value;
    for (const p of this.pennants) p.update(time, wind);
    for (const s of this.siteBanners) if (s.group.visible) s.update(time, wind);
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
