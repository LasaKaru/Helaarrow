import * as THREE from 'three';
import { Figures, lowerShape } from './Figures';
import { toon } from '../render/Materials';
import { civilianLook } from '../../shared/civilians';
import { activityAt } from '../../shared/routines';
import { TRADE, tradeSites, workPose, type Job, type TradeSite } from '../../shared/trades';
import { CITIES, type ZoneId } from '../../shared/terrain';
import type { PlayerLook } from '../../shared/protocol';
import { disposeTree } from '../render/dispose';
import { hypot } from '../../shared/fastmath';

export interface TradeHost {
  groundAt(x: number, z: number): number;
  blocked(x: number, z: number): boolean;
  threatNear(pos: THREE.Vector3, r: number): boolean;
  dayPhase(): number | null;
  /** The shared clock: everyone sees the same swing of the axe. */
  clock(): number;
}

interface Worker {
  site: number;
  slot: number;
  look: PlayerLook;
  scale: number;
  lower: 0 | 1 | 2;
}

/** What lies by each kind of work: a basket, a loom, a log, a heap. */
function propFor(job: Job): THREE.Group {
  // One spot in front of each worker, along the row.
  const slots = Array.from({ length: TRADE.workers }, (_, k) => (k - (TRADE.workers - 1) / 2) * TRADE.spacing);
  const g = new THREE.Group();
  const wood = toon(0x6a4a2a), straw = toon(0xc8a868), green = toon(0x5a7a3a);
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  switch (job) {
    case 'pick':
      // A bush (tea, vines, olives) in front of each picker, and a basket behind the row.
      for (const x of slots) mesh(new THREE.SphereGeometry(0.55, 9, 7), green, x, 0.45, 0.75).scale.set(1, 0.85, 0.8);
      mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.42, 10, 1, true), straw, 0, 0.21, -1.3);
      break;
    case 'rake':
      for (const x of slots) mesh(new THREE.SphereGeometry(0.4, 8, 6), toon(0xe8c88a), x, 0.05, 0.9).scale.set(1.4, 0.25, 1);
      mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.42, 10, 1, true), straw, 0, 0.21, -1.3);
      break;
    case 'plant': case 'dig':
      mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), straw, 2.4, 0.15, 1.2);
      break;
    case 'chop':
      for (let k = 0; k < 4; k++) mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 7).rotateZ(Math.PI / 2), wood, 0, 0.17 + (k > 2 ? 0.3 : 0), 1.6 + (k % 3) * 0.34);
      break;
    case 'weave':
      // A frame loom in front of each weaver.
      for (const x of slots) {
        mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), wood, x - 0.45, 0.55, 0.7);
        mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), wood, x + 0.45, 0.55, 0.7);
        mesh(new THREE.BoxGeometry(0.96, 0.7, 0.02), toon(0xa8323a), x, 0.65, 0.7);
      }
      break;
    case 'tap':
      for (const x of slots) mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.4, 8), wood, x, 1.7, 0.7);
      break;
    case 'haul': case 'tend':
      mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), wood, 0, 0.25, 2);
      break;
  }
  return g;
}

/**
 * Trades (Phase 10, X7): a few workers at each land's own trade outside its
 * villages — picking, planting, chopping, digging, tending, hauling,
 * tapping, weaving or raking, all one batch of background figures. Home at
 * night; they duck indoors when Yakshas come near.
 */
export class Trades {
  readonly group = new THREE.Group();
  private sites: TradeSite[] = [];
  private workers: Worker[] = [];
  private figs: Figures | null = null;
  private props: THREE.Group[] = [];
  private scared: boolean[] = [];
  private frame = 0;

  constructor(private readonly host: TradeHost) {}

  /** The sites of this land (tests and the map). */
  get list(): readonly TradeSite[] {
    return this.sites;
  }

  /** Workers out at their trade right now (tests). */
  out = 0;

  load(zone: ZoneId): void {
    this.clear();
    this.sites = tradeSites(zone, (x, z) => this.host.blocked(x, z));
    const style = CITIES[zone].style;
    this.sites.forEach((s, si) => {
      for (let k = 0; k < TRADE.workers; k++) {
        const look = civilianLook(style, zone * 977 + si * 31 + k * 7 + 3).look;
        // Grown-ups at work: no children's heights.
        this.workers.push({ site: si, slot: k, look, scale: Math.max(0.96, look.height), lower: lowerShape(look) });
      }
      const prop = propFor(s.job);
      prop.position.set(s.x, this.host.groundAt(s.x, s.z), s.z);
      prop.rotation.y = s.face;
      this.group.add(prop);
      this.props.push(prop);
    });
    this.scared = this.sites.map(() => false);
    if (!this.workers.length) return;
    const figs = new Figures(this.group, this.workers.length);
    this.workers.forEach((w, i) => figs.setLook(i, w.look));
    figs.commitColors();
    this.figs = figs;
  }

  clear(): void {
    this.figs?.dispose();
    this.figs = null;
    for (const p of this.props) {
      this.group.remove(p);
      disposeTree(p);
    }
    this.props = [];
    this.sites = [];
    this.workers = [];
    this.out = 0;
  }

  update(dt: number, camera: THREE.Vector3): void {
    void dt;
    const figs = this.figs;
    if (!figs) return;
    this.frame++;
    const night = activityAt(this.host.dayPhase()) === 'home';
    // Check for Yakshas near each site now and then.
    if (this.frame % 20 === 0) {
      this.sites.forEach((s, i) => { this.scared[i] = this.host.threatNear(new THREE.Vector3(s.x, 0, s.z), TRADE.threat); });
    }
    const t = this.host.clock();
    let out = 0;
    this.workers.forEach((w, i) => {
      const s = this.sites[w.site];
      if (night || this.scared[w.site] || hypot(s.x - camera.x, s.z - camera.z) > TRADE.draw) {
        figs.hide(i);
        return;
      }
      out++;
      const p = workPose(s.job, t, i);
      const off = (w.slot - (TRADE.workers - 1) / 2) * TRADE.spacing + p.drift;
      const x = s.x + Math.sin(s.along) * off, z = s.z + Math.cos(s.along) * off;
      // Movers face the way they are going; the rest face their work.
      const moving = s.job === 'haul' || s.job === 'tend';
      const yaw = moving ? s.along + (Math.cos(t * 0.3 + i * 1.3) > 0 ? 0 : Math.PI) : s.face;
      figs.pose(i, { x, y: this.host.groundAt(x, z), z, yaw, scale: w.scale, lower: w.lower, swing: moving ? Math.sin(t * 5 + i) * Math.abs(p.swing) : 0, bend: p.bend, arms: moving ? undefined : p.arms, seat: p.seat, t });
    });
    this.out = out;
    figs.commit();
  }
}
