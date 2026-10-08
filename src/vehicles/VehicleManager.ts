import * as THREE from 'three';
import { Vehicle, type VehiclePose } from './Vehicle';
import type { ZoneDef } from '../../shared/zones';
import type { ColliderGrid } from '../world/Colliders';

/** Spawns a zone's vehicles and simulates the ones nobody local is driving. */
export class VehicleManager {
  readonly vehicles: Vehicle[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  load(zone: ZoneDef): void {
    this.clear();
    zone.vehicles.forEach(([kind, x, z, yaw, color], i) => {
      const v = new Vehicle(i + 1, kind, x, z, yaw, color);
      this.scene.add(v.rig.root);
      this.vehicles.push(v);
    });
  }

  byId(id: number): Vehicle | undefined {
    return this.vehicles.find((v) => v.id === id);
  }

  /** Nearest free vehicle within `range` of a point. */
  nearestFree(p: THREE.Vector3, range: number): Vehicle | null {
    let best: Vehicle | null = null;
    let bd = range;
    for (const v of this.vehicles) {
      if (v.driver) continue;
      const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  /** Apply or clear a remote driver's pose. */
  setRemote(vehicleId: number, driver: string, pose: VehiclePose): void {
    const v = this.byId(vehicleId);
    if (!v) return;
    v.driver = driver;
    v.setRemotePose(pose);
  }

  releaseRemote(driver: string): void {
    for (const v of this.vehicles) {
      if (v.driver === driver) {
        v.driver = null;
        v.setRemotePose(null);
      }
    }
  }

  /** Simulate parked and remotely driven vehicles (the local driver steps its own). */
  update(dt: number, localId: string, colliders: ColliderGrid): void {
    for (const v of this.vehicles) {
      if (v.driver === localId) continue;
      v.update(dt, null, colliders);
    }
  }

  clear(): void {
    for (const v of this.vehicles) {
      this.scene.remove(v.rig.root);
      v.dispose();
    }
    this.vehicles.length = 0;
  }
}
