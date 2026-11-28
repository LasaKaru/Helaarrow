import * as THREE from 'three';
import { terrainHeight } from '../../shared/terrain';
import type { ColliderGrid, Collider } from '../world/Colliders';
import { placePropAt, type PropId } from '../world/ModelProps';

/**
 * The same set of modelled props about every mission giver, in every land: a haunted door close by, an
 * armoured van a little further, a smithy further out. Each finds the first open, level spot on a ring
 * around the giver (clear of buildings and of the other props), turns toward the giver, and becomes solid
 * once its model has loaded.
 */
const SET: { id: PropId; height: number; ring: number; clear: number }[] = [
  { id: 'door', height: 2.8, ring: 3.6, clear: 1.2 },
  { id: 'van', height: 2.3, ring: 8, clear: 3 },
  { id: 'house', height: 6.5, ring: 15, clear: 6.5 },
];

export class MissionProps {
  readonly group = new THREE.Group();
  private readonly solids: Collider[] = [];
  private readonly taken: [number, number, number][] = [];

  /**
   * `wet`: is there water at this spot (no props in rivers and lakes). `keepClear`: places to leave open,
   * [x, z, radius] (where you arrive in the land: a prop must never stand in your first steps).
   */
  constructor(private readonly colliders: ColliderGrid, private readonly wet: (x: number, z: number) => boolean, private readonly keepClear: [number, number, number][] = []) {}

  /** Set the props about one giver at (x, z); `others` are the other givers (kept clear). */
  place(x: number, z: number, seed: number, others: [number, number][]): void {
    for (const p of SET) {
      const spot = this.find(x, z, p.ring, p.clear, seed, others);
      if (!spot) continue;
      const [px, pz] = spot;
      const y = this.ground(px, pz, p.clear);
      // Facing the giver.
      const yaw = Math.atan2(x - px, z - pz);
      this.taken.push([px, pz, p.clear]);
      this.group.add(placePropAt(p.id, px, y, pz, yaw, p.height, (hx, hz) => {
        const c: Collider = { kind: 'box', x: px, z: pz, hx: hx * 0.9, hz: hz * 0.9, yaw, y0: y - 1, y1: y + p.height };
        this.colliders.add(c);
        this.solids.push(c);
      }));
    }
  }

  /** The lowest ground under a footprint (props sit down into slopes rather than float). */
  private ground(x: number, z: number, r: number): number {
    return Math.min(terrainHeight(x, z), terrainHeight(x + r, z), terrainHeight(x - r, z), terrainHeight(x, z + r), terrainHeight(x, z - r));
  }

  private find(x: number, z: number, ring: number, clear: number, seed: number, others: [number, number][]): [number, number] | null {
    const probe = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      const a = seed * 1.7 + i * ((Math.PI * 2) / 16);
      for (const rr of [ring, ring * 1.4]) {
        const px = x + Math.sin(a) * rr, pz = z + Math.cos(a) * rr;
        const hs = [[0, 0], [clear, 0], [-clear, 0], [0, clear], [0, -clear]].map(([dx, dz]) => terrainHeight(px + dx, pz + dz));
        // Level enough to stand on, and dry.
        if (Math.max(...hs) - Math.min(...hs) > Math.max(0.6, clear * 0.25)) continue;
        if (this.wet(px, pz)) continue;
        if (this.keepClear.some(([kx, kz, kr]) => Math.hypot(kx - px, kz - pz) < kr + clear)) continue;
        // Clear of walls and buildings, of the other props and of every giver.
        let open = true;
        for (const [dx, dz] of [[0, 0], [clear, 0], [-clear, 0], [0, clear], [0, -clear]]) {
          probe.set(px + dx, terrainHeight(px + dx, pz + dz) + 1, pz + dz);
          if (this.colliders.pointInside(probe)) { open = false; break; }
        }
        if (!open) continue;
        if (this.taken.some(([tx, tz, tr]) => Math.hypot(tx - px, tz - pz) < tr + clear + 0.5)) continue;
        if (others.some(([ox, oz]) => Math.hypot(ox - px, oz - pz) < clear + 2)) continue;
        return [px, pz];
      }
    }
    return null;
  }

  clear(): void {
    for (const c of this.solids) this.colliders.remove(c);
    this.solids.length = 0;
    this.taken.length = 0;
    for (const o of [...this.group.children]) o.removeFromParent();
  }
}
