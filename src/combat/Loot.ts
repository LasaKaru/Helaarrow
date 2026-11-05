import * as THREE from 'three';
import { toonClean } from '../render/Materials';
import { terrainHeight } from '../../shared/terrain';

export type LootKind = 'ink' | 'health' | 'item';

export interface Picked {
  kind: LootKind;
  item?: string;
}

interface Pickup {
  mesh: THREE.Mesh;
  kind: LootKind;
  item?: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  phase: number;
  settled: boolean;
}

/**
 * Floating loot cubes (ink / health). Spawned locally on each client so
 * every co-op player gets their own drops; magnetise toward the player.
 */
export class Loot {
  readonly group = new THREE.Group();
  private readonly items: Pickup[] = [];
  private readonly geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  private readonly mats = {
    ink: [toonClean(0x2348e8), toonClean(0xe0179a), toonClean(0xf2d22e)],
    health: [toonClean(0xe0102f)],
  };
  private readonly itemGeo = new THREE.OctahedronGeometry(0.34, 0);
  private readonly itemMat = toonClean(0xe2a72e, { emissive: 0x3a2a00 });

  /** A golden gear drop (bow, quiver, charm or consumable). */
  dropItem(at: THREE.Vector3, item: string): void {
    const mesh = new THREE.Mesh(this.itemGeo, this.itemMat);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.items.push({ mesh, kind: 'item', item, pos: at.clone().add(new THREE.Vector3(0, 1.4, 0)), vel: new THREE.Vector3(0, 7, 0), life: 60, phase: 0, settled: false });
  }

  drop(at: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const kind: LootKind = Math.random() < 0.35 ? 'health' : 'ink';
      const list = this.mats[kind];
      const mesh = new THREE.Mesh(this.geo, list[Math.floor(Math.random() * list.length)]);
      mesh.castShadow = true;
      const pos = at.clone().add(new THREE.Vector3(0, 1.2, 0));
      const a = Math.random() * Math.PI * 2;
      const vel = new THREE.Vector3(Math.cos(a) * 3, 5 + Math.random() * 3, Math.sin(a) * 3);
      this.group.add(mesh);
      this.items.push({ mesh, kind, pos, vel, life: 30, phase: Math.random() * 6, settled: false });
    }
  }

  /**
   * @returns pickups collected this frame
   */
  update(dt: number, player: THREE.Vector3 | null, time: number): Picked[] {
    const got: Picked[] = [];
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const ground = terrainHeight(it.pos.x, it.pos.z) + 0.7;
      if (player) {
        const target = player.clone().setY(player.y + 1);
        const d = it.pos.distanceTo(target);
        if (d < 0.9) {
          got.push({ kind: it.kind, item: it.item });
          this.remove(i);
          continue;
        }
        if (d < 4.5 && it.life < 29.3) {
          // Magnet.
          const pull = target.sub(it.pos).normalize().multiplyScalar(14);
          it.vel.lerp(pull, Math.min(1, dt * 8));
          it.settled = false;
        }
      }
      if (!it.settled) {
        it.vel.y -= 14 * dt;
        it.pos.addScaledVector(it.vel, dt);
        if (it.pos.y < ground && it.vel.y < 0) {
          it.pos.y = ground;
          it.vel.set(0, 0, 0);
          it.settled = true;
        }
      }
      const bob = it.settled ? Math.sin(time * 3 + it.phase) * 0.12 : 0;
      it.mesh.position.set(it.pos.x, it.pos.y + bob, it.pos.z);
      it.mesh.rotation.set(time * 1.3 + it.phase, time * 2 + it.phase, 0);
      const s = it.life < 3 ? Math.max(0.01, it.life / 3) : 1;
      it.mesh.scale.setScalar(s);
      if (it.life <= 0) this.remove(i);
    }
    return got;
  }

  private remove(i: number): void {
    this.group.remove(this.items[i].mesh);
    this.items.splice(i, 1);
  }

  clear(): void {
    for (let i = this.items.length - 1; i >= 0; i--) this.remove(i);
  }
}
