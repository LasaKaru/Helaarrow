import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { FOV_COS, facingCos } from '../../shared/stealth';
import { toon } from '../render/Materials';
import type { Yaksha } from '../ai/Yaksha';
import type { CityInfo } from '../world/City';
import type { HintId } from '../../shared/hints';
import { disposeTree } from '../render/dispose';

/** Whistles reach this far; a thrown stone is heard this far from where it lands. */
export const WHISTLE_RADIUS = 14;
export const STONE_RADIUS = 10;
const STONE_RANGE = 26;
const STAIN_SPOT = 14;

export interface TacticsHost {
  playerPos(): THREE.Vector3;
  /** Where the camera is aiming on the ground (stone target), or null. */
  aimPoint(range: number): THREE.Vector3 | null;
  groundAt(x: number, z: number): number;
  enemies(): Iterable<Yaksha>;
  city(): CityInfo;
  distract(at: THREE.Vector3, radius: number): number;
  alertAt(e: Yaksha, at: THREE.Vector3): void;
  /** Reinforcements from a rung alarm bell (hunt at once). */
  spawnHunter(kind: EnemyKind, x: number, z: number): void;
  sound(kind: 'whistle' | 'stone' | 'bell' | 'cut' | 'scatter'): void;
  toast(text: string): void;
  reward(xp: number): void;
  hint(id: HintId): void;
  /** Only the authority rings bells and spawns reinforcements. */
  readonly authority: boolean;
}

interface Stain {
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
  found: boolean;
  life: number;
  hold: number;
}

interface Bell {
  pos: THREE.Vector3;
  group: THREE.Group;
  rope: THREE.Mesh;
  bell: THREE.Mesh;
  cut: boolean;
  ringT: number;
  cool: number;
  swing: number;
}

interface Stone {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
}

/**
 * Stealth tools (README §8.6): whistle and thrown-stone distractions that
 * lure sentries off their posts, ink stains left by banished sentries that
 * other guards can find, and city alarm bells that call reinforcements when
 * a guard spots you — unless you cut the rope first.
 */
export class Tactics {
  readonly group = new THREE.Group();
  private stains: Stain[] = [];
  private bells: Bell[] = [];
  private stones: Stone[] = [];
  private cool = 0;
  private bellHold = 0;
  private readonly stainGeo = new THREE.CircleGeometry(1, 20);
  private readonly stainMat = new THREE.MeshBasicMaterial({ color: 0x14101a, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  private readonly stoneGeo = new THREE.DodecahedronGeometry(0.09, 0);
  private readonly stoneMat = toon(0x6a6a70);

  constructor(private readonly host: TacticsHost) {}

  /** Build the city's alarm bells (inside the north and south gates). */
  load(city: CityInfo): void {
    this.clear();
    const c = city.def;
    const wood = toon(0x5a3a22), bronze = toon(0xb0862a), rope = toon(0xd8c8a0);
    for (const a of [0, Math.PI]) {
      const x = c.x + Math.sin(a) * (c.r - 12) + Math.cos(a) * 2.6;
      const z = c.z + Math.cos(a) * (c.r - 12) - Math.sin(a) * 2.6;
      const y = this.host.groundAt(x, z);
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = a;
      for (const s of [-0.7, 0.7]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), wood);
        post.position.set(s, 1.4, 0);
        g.add(post);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.18), wood);
      bar.position.y = 2.8;
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 0.5, 14, 1, true), bronze);
      bell.position.y = 2.42;
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 5), rope);
      r.position.set(0.2, 1.25, 0);
      g.add(bar, bell, r);
      this.group.add(g);
      this.bells.push({ pos: new THREE.Vector3(x, y, z), group: g, rope: r, bell, cut: false, ringT: 0, cool: 0, swing: 0 });
    }
  }

  clear(): void {
    for (const s of this.stains) this.group.remove(s.mesh);
    for (const b of this.bells) {
      this.group.remove(b.group);
      disposeTree(b.group); // each bell has its own meshes (I4); stains and stones share theirs
    }
    for (const s of this.stones) this.group.remove(s.mesh);
    this.stains = [];
    this.bells = [];
    this.stones = [];
  }

  /** Whistle: nearby unaware sentries come to look. */
  whistle(): boolean {
    if (this.cool > 0) return false;
    this.cool = 2.5;
    this.host.sound('whistle');
    const n = this.host.distract(this.host.playerPos().clone(), WHISTLE_RADIUS);
    if (n === 0) this.host.toast('No sentry heard you');
    return true;
  }

  /** Throw a stone where you are looking; sentries near the landing spot investigate. */
  throwStone(): boolean {
    if (this.cool > 0) return false;
    const to = this.host.aimPoint(STONE_RANGE);
    if (!to) return false;
    this.cool = 2.5;
    const from = this.host.playerPos().clone().setY(this.host.playerPos().y + 1.6);
    const mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
    mesh.position.copy(from);
    this.group.add(mesh);
    this.stones.push({ mesh, from, to, t: 0, dur: 0.35 + from.distanceTo(to) / 18 });
    return true;
  }

  /** A sentry was banished here: it leaves an ink stain. */
  addStain(pos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.stainGeo, this.stainMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, this.host.groundAt(pos.x, pos.z) + 0.04, pos.z);
    mesh.scale.set(1.1, 0.75, 1);
    mesh.rotation.z = Math.random() * Math.PI;
    this.group.add(mesh);
    this.stains.push({ pos: mesh.position.clone(), mesh, found: false, life: 150, hold: 0 });
    if (this.stains.length > 12) this.group.remove(this.stains.shift()!.mesh);
  }

  /** A sentry spotted you: the nearest intact bell will ring. */
  onAlarm(e: Yaksha): void {
    if (!this.host.authority) return;
    let best: Bell | null = null, bd = 45;
    for (const b of this.bells) {
      const d = b.pos.distanceTo(e.pos);
      if (!b.cut && b.cool <= 0 && b.ringT <= 0 && d < bd) {
        bd = d;
        best = b;
      }
    }
    if (best) best.ringT = 3.5;
  }

  update(dt: number): void {
    this.cool = Math.max(0, this.cool - dt);
    // Stones in flight.
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.mesh.position.lerpVectors(s.from, s.to, k);
      s.mesh.position.y += Math.sin(k * Math.PI) * s.dur * 3;
      s.mesh.rotation.x += dt * 12;
      if (k < 1) continue;
      this.group.remove(s.mesh);
      this.stones.splice(i, 1);
      this.host.sound('stone');
      const n = this.host.distract(s.to, STONE_RADIUS);
      if (n === 0) this.host.toast('No sentry heard the stone');
    }
    // Ink stains: sentries that see one search the area.
    for (let i = this.stains.length - 1; i >= 0; i--) {
      const st = this.stains[i];
      st.life -= dt;
      (st.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
      if (st.life <= 0) {
        this.group.remove(st.mesh);
        this.stains.splice(i, 1);
        continue;
      }
      if (st.found) continue;
      for (const e of this.host.enemies()) {
        if (!e.alive || !e.sentry || e.aware) continue;
        const d = Math.hypot(e.pos.x - st.pos.x, e.pos.z - st.pos.z);
        if (d < STAIN_SPOT && d > 0.5 && facingCos(e.yaw, e.pos.x, e.pos.z, st.pos.x, st.pos.z) > FOV_COS) {
          st.found = true;
          this.host.alertAt(e, st.pos);
          for (const o of this.host.enemies()) if (o !== e && o.sentry && o.alive && o.pos.distanceTo(st.pos) < 16) this.host.alertAt(o, st.pos);
          break;
        }
      }
    }
    // Alarm bells.
    for (const b of this.bells) {
      b.cool = Math.max(0, b.cool - dt);
      b.swing *= Math.exp(-1.2 * dt);
      b.bell.rotation.z = Math.sin(performance.now() / 180) * b.swing;
      if (b.ringT <= 0) continue;
      b.ringT -= dt;
      if (b.ringT > 0 || b.cut) continue;
      b.cool = 60;
      b.swing = 0.6;
      this.host.sound('bell');
      this.host.toast('An alarm bell rings — reinforcements are coming!');
      for (let k = 0; k < 3; k++) this.host.spawnHunter(k === 0 ? EnemyKind.Brute : EnemyKind.Grunt, b.pos.x + (k - 1) * 2, b.pos.z + 2);
    }
    const p = this.host.playerPos();
    if (this.bells.some((b) => !b.cut && b.pos.distanceTo(p) < 20) || this.stains.some((s) => s.pos.distanceTo(p) < 6)) this.host.hint('body');
  }

  /** Interaction prompts: cut a bell rope, scatter an ink stain. */
  interact(dt: number, pressed: boolean, holding: boolean, key: string): string | null {
    const p = this.host.playerPos();
    const bell = this.bells.find((b) => !b.cut && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 2.4);
    if (bell) {
      if (holding) this.bellHold += dt;
      else this.bellHold = 0;
      if (this.bellHold >= 0.8) {
        this.bellHold = 0;
        bell.cut = true;
        bell.ringT = 0;
        bell.rope.visible = false;
        this.host.sound('cut');
        this.host.toast('Alarm bell silenced');
        this.host.reward(30);
        return null;
      }
      return `<b>[${key}]</b> Hold to cut the alarm-bell rope`;
    }
    const st = this.stains.find((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 1.4);
    if (!st) return null;
    if (holding) st.hold += dt;
    else st.hold = 0;
    if (st.hold >= 1) {
      this.group.remove(st.mesh);
      this.stains.splice(this.stains.indexOf(st), 1);
      this.host.sound('scatter');
      this.host.reward(10);
      return null;
    }
    void pressed;
    return `<b>[${key}]</b> Hold to scatter the ink stain`;
  }

  get stainCount(): number {
    return this.stains.length;
  }
}
