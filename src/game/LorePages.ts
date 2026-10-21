import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import { LORE_ZONE_BONUS, loreFor, loreSpot, type LorePage } from '../../shared/lore';
import type { ZoneId } from '../../shared/terrain';

export interface LoreHost {
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  /** A clear spot near (x, z). */
  freeSpot(x: number, z: number): [number, number];
  found(id: string): boolean;
  /** Record the page (codex) — returns true the first time. */
  collect(page: LorePage): boolean;
  reward(shards: number): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  chime(): void;
}

interface Placed {
  page: LorePage;
  group: THREE.Group;
  sheet: THREE.Mesh;
  base: number;
}

/**
 * Lore pages (F35): three loose pages of the Scribe's notebooks per zone,
 * each glowing faintly near a landmark with a thin shimmer above it so it
 * can be spotted from a distance. Walk over one to read it into the codex.
 */
export class LorePages {
  readonly group = new THREE.Group();
  private placed: Placed[] = [];
  private zone: ZoneId | null = null;
  private t = 0;
  private readonly paper = new THREE.MeshBasicMaterial({ color: 0xf4efe0, side: THREE.DoubleSide });
  private readonly ink = new THREE.MeshBasicMaterial({ color: 0x1e3bd6, transparent: true, opacity: 0.55, depthWrite: false });
  private readonly shimmer = new THREE.MeshBasicMaterial({ color: 0x8fa4ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });

  constructor(private readonly host: LoreHost) {}

  load(zone: ZoneId): void {
    for (const p of this.placed) {
      this.group.remove(p.group);
      disposeTree(p.group);
    }
    this.placed = [];
    this.zone = zone;
    for (const page of loreFor(zone)) {
      if (this.host.found(page.id)) continue;
      const [x0, z0] = loreSpot(page);
      const [x, z] = this.host.freeSpot(x0, z0);
      const y = this.host.groundAt(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.56), this.paper);
      sheet.position.y = 0.9;
      // A few lines of ink on the page.
      for (let i = 0; i < 4; i++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.3 - (i % 2) * 0.08, 0.025), this.ink);
        line.position.set(-0.02, 0.15 - i * 0.09, 0.002);
        sheet.add(line);
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 32), this.ink);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 14, 6, 1, true), this.shimmer);
      beam.position.y = 7;
      g.add(sheet, ring, beam);
      this.group.add(g);
      this.placed.push({ page, group: g, sheet, base: y });
    }
  }

  update(dt: number): void {
    this.t += dt;
    const p = this.host.playerPos();
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const pl = this.placed[i];
      pl.sheet.position.y = 0.9 + Math.sin(this.t * 1.6 + i) * 0.12;
      pl.sheet.rotation.y = this.t * 0.8 + i;
      const g = pl.group.position;
      if (Math.hypot(p.x - g.x, p.z - g.z) < 1.6 && Math.abs(p.y - g.y) < 3) this.pick(i);
    }
  }

  private pick(i: number): void {
    const pl = this.placed[i];
    this.group.remove(pl.group);
    disposeTree(pl.group);
    this.placed.splice(i, 1);
    if (!this.host.collect(pl.page)) return;
    this.host.chime();
    this.host.banner(`LORE PAGE · ${pl.page.title.toUpperCase()}`, `“${pl.page.text}”`);
    if (this.zone !== null && loreFor(this.zone).every((x) => this.host.found(x.id))) {
      this.host.reward(LORE_ZONE_BONUS);
      this.host.toast(`Every lore page in this zone found · +${LORE_ZONE_BONUS} ◆`);
    }
  }

  /** Pages still lying in this zone (for the map). */
  remaining(): [number, number][] {
    return this.placed.map((p) => [p.group.position.x, p.group.position.z]);
  }
}
