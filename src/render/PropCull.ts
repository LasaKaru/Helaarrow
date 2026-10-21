import * as THREE from 'three';

/** Layer for things culled by distance: neither the view nor the sun's shadow camera draws it. */
export const CULLED_LAYER = 1;

interface Entry {
  /** The meshes shown and hidden together (one prop, or every mesh of an animal or cart). */
  meshes: THREE.Object3D[];
  /** Whose position decides: the prop itself, or the unit's root. */
  anchor: THREE.Object3D;
  radius: number;
  far2: number;
  culled: boolean;
}

/**
 * Distance culling (G24). Three.js culls by the view frustum only, so a
 * city's lanterns and crates, a cart on a far road or a deer across the
 * valley are still a draw call per mesh (and more in the shadow pass).
 *
 * Static roots (the land, camps, village sites) are culled mesh by mesh,
 * each from its own size. Unit roots (traffic, wildlife, herds, vehicles)
 * are culled one child at a time, as a whole, so an animal never loses its
 * legs before its body. Culled meshes move to a layer the cameras don't
 * render: `visible` is left alone, so game code that shows and hides things
 * is unaffected. A slice of the list is checked each frame and the roots are
 * rescanned every couple of seconds, so new spawns join in.
 */
export class PropCull {
  private statics: THREE.Object3D[] = [];
  private unitRoots: THREE.Object3D[] = [];
  private extraUnits: () => Iterable<THREE.Object3D> = () => [];
  private entries: Entry[] = [];
  private cursor = 0;
  private sinceScan = 0;
  private readonly radii = new WeakMap<THREE.Object3D, number>();
  /** Draw distance per metre of radius, its floor for props, and the floor for whole units. */
  private perMetre = 80;
  private floor = 70;
  private unitFloor = 120;

  setBudget(perMetre: number, floor: number, unitFloor: number): void {
    this.perMetre = perMetre;
    this.floor = floor;
    this.unitFloor = unitFloor;
    for (const e of this.entries) e.far2 = this.far2(e);
  }

  /**
   * Watch these from now on (zone load): `statics` mesh by mesh, the
   * children of `units` one by one, and `extra` (units living straight in
   * the scene, like vehicles) as they come and go.
   */
  watch(statics: THREE.Object3D[], units: THREE.Object3D[], extra: () => Iterable<THREE.Object3D> = () => []): void {
    this.showAll();
    this.statics = statics;
    this.unitRoots = units;
    this.extraUnits = extra;
    this.scan();
  }

  get count(): number {
    return this.entries.length;
  }

  /** Re-check a slice of the list against the camera (call once a frame). */
  update(cam: THREE.Vector3, slices = 6): void {
    if (++this.sinceScan > 150) this.scan();
    const n = this.entries.length;
    if (!n) return;
    const step = Math.ceil(n / slices);
    for (let k = 0; k < step; k++) {
      const e = this.entries[this.cursor];
      this.cursor = (this.cursor + 1) % n;
      const m = e.anchor.matrixWorld.elements;
      const culled = (m[12] - cam.x) ** 2 + (m[13] - cam.y) ** 2 + (m[14] - cam.z) ** 2 > e.far2;
      if (culled !== e.culled) {
        e.culled = culled;
        for (const o of e.meshes) o.layers.set(culled ? CULLED_LAYER : 0);
      }
    }
  }

  /** Show everything again (photo mode, trailers, zone change). */
  showAll(): void {
    for (const e of this.entries) {
      if (!e.culled) continue;
      e.culled = false;
      for (const o of e.meshes) o.layers.set(0);
    }
  }

  private scan(): void {
    this.sinceScan = 0;
    const was = new Map<THREE.Object3D, boolean>();
    for (const e of this.entries) was.set(e.anchor, e.culled);
    this.entries = [];
    this.cursor = 0;
    const s = new THREE.Vector3();
    for (const root of this.statics) {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!isCullable(m)) return;
        let r = this.radii.get(m);
        if (r === undefined) {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          m.getWorldScale(s);
          r = m.geometry.boundingSphere!.radius * Math.max(s.x, s.y, s.z);
          this.radii.set(m, r);
        }
        // Big pieces (walls, towers, landmarks) always draw: they would visibly pop.
        if (!(r > 0) || r > 4) return;
        this.add([m], m, r, false, was.get(m));
      });
    }
    const units: THREE.Object3D[] = [...this.extraUnits()];
    for (const root of this.unitRoots) units.push(...root.children);
    {
      for (const unit of units) {
        const meshes: THREE.Object3D[] = [];
        unit.traverse((o) => { if (isCullable(o as THREE.Mesh)) meshes.push(o); });
        if (!meshes.length) continue;
        let r = this.radii.get(unit);
        if (r === undefined) {
          r = _box.setFromObject(unit).getBoundingSphere(_sphere).radius;
          this.radii.set(unit, r);
        }
        this.add(meshes, unit, r, true, was.get(unit));
      }
    }
  }

  private add(meshes: THREE.Object3D[], anchor: THREE.Object3D, radius: number, unit: boolean, culled = false): void {
    const e: Entry = { meshes, anchor, radius, far2: 0, culled };
    e.far2 = this.far2(e, unit);
    this.entries.push(e);
  }

  private far2(e: Entry, unit = e.meshes.length > 1 || e.meshes[0] !== e.anchor): number {
    const d = Math.max(unit ? this.unitFloor : this.floor, e.radius * this.perMetre);
    return d * d;
  }
}

/** Meshes the culler may hide: not instanced (chunks cull those), not characters, not marked to stay. */
function isCullable(m: THREE.Mesh): boolean {
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.frustumCulled || m.userData.noCull) return false;
  for (let a: THREE.Object3D | null = m; a; a = a.parent) if (a.userData.humanoid) return false;
  return true;
}

const _box = new THREE.Box3();
const _sphere = new THREE.Sphere();
