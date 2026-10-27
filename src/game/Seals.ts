import * as THREE from 'three';
import { LEVELS } from '../../shared/levels';
import { PLANTED, type Feature } from '../../shared/countryside';
import { SEAL_REWARD, sealIndex } from '../../shared/daily';
import type { ZoneId } from '../../shared/terrain';
import type { LevelFlow } from './LevelFlow';
import { t } from '../i18n';

export interface SealHost {
  zone(): ZoneId;
  /** The land's countryside features (H7); seals hide on them. */
  features(): Feature[];
  height(x: number, z: number): number;
  playerPos(): THREE.Vector3;
  /** Chapters open so far (the story's current chapter index). */
  opened(): number;
  levels: LevelFlow;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  pay(shards: number): void;
  chime(): void;
  save(): void;
}

/** How high above the ground a seal floats over each kind of feature (rocks and shrines are tall). */
const LIFT: Partial<Record<Feature['kind'], number>> = { outcrop: 5.4, wayshrine: 3.8, well: 3.2, ruin: 2.6, stones: 2.4 };

/**
 * Hidden ink seals (H10): every opened level hides one red seal somewhere
 * in its land, on one of the countryside's built features. Coming within
 * 45 m says one is near; touching it marks the level's seal on the level
 * map and pays shards. Some sit on top of rock outcrops: climb for them.
 */
export class Seals {
  readonly group = new THREE.Group();
  private items: { chapter: string; n: number; root: THREE.Group; x: number; y: number; z: number; hinted: boolean }[] = [];
  private readonly body = new THREE.MeshBasicMaterial({ color: 0xc8102e });
  private readonly rim = new THREE.MeshBasicMaterial({ color: 0xf2c22e });
  private readonly glow = new THREE.MeshBasicMaterial({ color: 0xffd6d6, transparent: true, opacity: 0.45, depthWrite: false });
  private readonly geo = { body: new THREE.BoxGeometry(0.95, 0.95, 0.26), rim: new THREE.TorusGeometry(0.78, 0.08, 6, 16), glow: new THREE.SphereGeometry(1.15, 12, 8) };
  private time = 0;

  constructor(private readonly host: SealHost) {
    this.group.name = 'seals';
  }

  /** Place this land's unfound seals (zone load, a level opened, a seal found). */
  load(): void {
    this.clear();
    const zone = this.host.zone();
    const built = this.host.features().filter((f) => !PLANTED.has(f.kind));
    for (const level of LEVELS) {
      if (level.zone !== zone || level.n - 1 > this.host.opened() || this.host.levels.records[level.chapter]?.seal) continue;
      const f = built[sealIndex(level.chapter, built.length)];
      if (!f) continue;
      const y = this.host.height(f.x, f.z) + (LIFT[f.kind] ?? 2.2);
      const root = new THREE.Group();
      root.add(new THREE.Mesh(this.geo.body, this.body), new THREE.Mesh(this.geo.rim, this.rim), new THREE.Mesh(this.geo.glow, this.glow));
      root.position.set(f.x, y, f.z);
      this.group.add(root);
      this.items.push({ chapter: level.chapter, n: level.n, root, x: f.x, y, z: f.z, hinted: false });
    }
  }

  /** Seals left in this land. */
  get count(): number {
    return this.items.length;
  }

  update(dt: number): void {
    if (!this.items.length) return;
    this.time += dt;
    const p = this.host.playerPos();
    for (const s of [...this.items]) {
      s.root.rotation.y += dt * 1.6;
      s.root.position.y = s.y + Math.sin(this.time * 2 + s.x) * 0.15;
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (!s.hinted && d < 45) {
        s.hinted = true;
        this.host.toast(`✦ ${t('An ink seal is hidden nearby')} (${t('Level')} ${s.n})`);
      }
      if (d < 1.8 && Math.abs(p.y + 1 - s.y) < 2.2) this.collect(s);
    }
  }

  private collect(s: Seals['items'][number]): void {
    const rec = this.host.levels.records[s.chapter] ?? { stars: 0, best: 0, fewest: 0, seal: false };
    rec.seal = true;
    this.host.levels.records[s.chapter] = rec;
    this.group.remove(s.root);
    this.items = this.items.filter((x) => x !== s);
    this.host.pay(SEAL_REWARD);
    this.host.chime();
    const found = LEVELS.filter((l) => this.host.levels.records[l.chapter]?.seal).length;
    this.host.banner(`✦ ${t('INK SEAL FOUND')}`, `${t('Level')} ${s.n} · +${SEAL_REWARD} ◆ · ${found}/${LEVELS.length} ${t('seals')}`);
    this.host.save();
  }

  clear(): void {
    for (const s of this.items) this.group.remove(s.root);
    this.items = [];
  }
}
