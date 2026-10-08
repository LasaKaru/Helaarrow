import * as THREE from 'three';
import { ElephantModel } from '../characters/ElephantModel';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight, ROADS, ZoneId } from '../../shared/terrain';
import { DEFAULT_LOOK, type PlayerLook } from '../../shared/protocol';
import { EnemyKind } from '../../shared/rules';
import { toonUnique } from '../render/Materials';
import type { GameContext, TargetInfo } from './context';

export type FestivalKind = 'vesak' | 'perahera';
export type FestivalStatus = 'running' | 'done' | 'failed';

export interface FestivalHost {
  readonly ctx: GameContext;
  requestSpawn(kind: EnemyKind, x: number, z: number): void;
  toast(text: string): void;
}

const LANTERN_SPOTS: [number, number][] = [[-70, 40], [-52, 68], [-88, 10], [12, 56], [36, -18], [-14, -34], [-44, 20], [-24, 2]];
const LANTERN_COLORS = [0xe0102f, 0xf2c22e, 0x1e3bd6, 0xe0179a, 0x2f9a4a, 0xf06a1c];
const PROCESSION_SPEED = 1.4;
export const PERAHERA_TARGET = 'perahera';

interface Lantern {
  group: THREE.Group;
  shell: THREE.Mesh;
  pos: THREE.Vector3;
  color: number;
  lit: boolean;
}

interface Walker {
  kind: 'elephant' | 'dancer' | 'drummer';
  model: ElephantModel | HeroModel;
  anim?: AnimInput;
  /** Metres ahead (+) or behind (-) the lead tusker. */
  offset: number;
}

const dancer = (o: Partial<PlayerLook>): PlayerLook => ({
  ...DEFAULT_LOOK, inkReactive: false, skin: '#a96f45', hair: '#111111', top: '#f4f2ec', skirt: '#f4f2ec', legs: '#f4f2ec',
  hairStyle: 'short', outfit: 'robe', capeStyle: 'scarf', cape: '#b5121b', headgear: 'circlet', ...o,
});

/**
 * Lanka festivals (README §12.4). Vesak Night: lantern-lit darkness, a
 * thorana arch, and eight Vesak koodu lanterns to light with Crimson
 * (fire) arrows. Esala Perahera: escort a procession of caparisoned
 * elephants, Kandyan dancers and drummers to the Lion Gate while Yakshas
 * attack the lead tusker.
 */
export class Festivals {
  readonly group = new THREE.Group();
  kind: FestivalKind | null = null;
  /** Night darkness the festival asks for (0 = none). */
  night = 0;
  private lanterns: Lantern[] = [];
  private walkers: Walker[] = [];
  private path: THREE.Vector3[] = [];
  private lengths: number[] = [];
  private s = 0;
  private hp = 100;
  private waveT = 8;
  private t = 0;
  private readonly lead = new THREE.Vector3();
  private readonly mats: THREE.Material[] = [];

  constructor(private readonly host: FestivalHost) {
    host.ctx.scene.add(this.group);
  }

  get active(): boolean {
    return this.kind !== null;
  }

  start(kind: FestivalKind): void {
    this.stop();
    this.kind = kind;
    this.t = 0;
    if (kind === 'vesak') this.buildVesak();
    else this.buildPerahera();
  }

  // --- Vesak ------------------------------------------------------------------------------------
  private buildVesak(): void {
    this.night = 0.8;
    // Thorana: two pillars and a painted, bulb-studded arch over the road.
    const thorana = new THREE.Group();
    const [tx, tz] = [-36, 26];
    const y = terrainHeight(tx, tz);
    const wood = this.mat(toonUnique(0x8a5a3a));
    const panel = this.mat(new THREE.MeshBasicMaterial({ color: 0xf2c22e }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, yy, z);
      thorana.add(o);
      return o;
    };
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.6, 9, 0.6), wood, sx * 5, 4.5, 0);
    add(new THREE.BoxGeometry(11.5, 3, 0.4), panel, 0, 10, 0);
    const colors = [0xe0102f, 0x1e3bd6, 0x2f9a4a, 0xe0179a];
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(2.3, 2.2, 0.1), this.mat(new THREE.MeshBasicMaterial({ color: colors[i] })), -3.9 + i * 2.6, 10, 0.25);
    const bulb = this.mat(new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    for (let i = 0; i < 26; i++) add(new THREE.SphereGeometry(0.12, 6, 5), bulb, -5.6 + (i / 25) * 11.2, 11.7, 0.25);
    for (let i = 0; i < 16; i++) for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.1, 6, 5), bulb, sx * 5.4, 0.6 + i * 0.55, 0.3);
    thorana.position.set(tx, y, tz);
    thorana.rotation.y = 0.3;
    this.group.add(thorana);
    // Lanterns on poles, unlit.
    LANTERN_SPOTS.forEach(([x, z], i) => {
      const g = new THREE.Group();
      const gy = terrainHeight(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.6, 6), wood);
      pole.position.y = 2.3;
      g.add(pole);
      const color = LANTERN_COLORS[i % LANTERN_COLORS.length];
      // Vesak koodu: an eight-pointed star of paper with trailing tails.
      const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), this.mat(toonUnique(0x444444)));
      shell.position.y = 4.4;
      g.add(shell);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const pt = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), shell.material);
        pt.position.set(Math.cos(a) * 0.55, 4.4 + Math.sin(a) * 0.55, 0);
        pt.rotation.z = a - Math.PI / 2;
        g.add(pt);
      }
      for (let k = 0; k < 4; k++) {
        const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 1.2), this.mat(toonUnique(color, { side: THREE.DoubleSide })));
        tail.position.set(-0.25 + k * 0.17, 3.4, 0);
        g.add(tail);
      }
      g.position.set(x, gy, z);
      g.rotation.y = Math.random() * Math.PI;
      this.group.add(g);
      this.lanterns.push({ group: g, shell, pos: new THREE.Vector3(x, gy + 4.4, z), color, lit: false });
    });
    this.host.toast('Light the Vesak lanterns with Crimson arrows (press 2)');
  }

  /** An arrow (or ink explosion) landed: Crimson fire lights nearby lanterns. */
  inkImpact(pos: THREE.Vector3, ink: number): void {
    if (this.kind !== 'vesak' || ink !== 1) return;
    for (const l of this.lanterns) {
      if (l.lit || l.pos.distanceTo(pos) > 3) continue;
      l.lit = true;
      const glow = this.mat(new THREE.MeshBasicMaterial({ color: l.color }));
      l.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material === l.shell.material) m.material = glow;
      });
      this.host.ctx.effects.confettiBurst(l.pos, 18, [l.color, 0xffe08a], 4);
      this.host.ctx.audio.bloom();
    }
  }

  // --- Perahera ------------------------------------------------------------------------------------
  private buildPerahera(): void {
    this.night = 0.6;
    this.path = ROADS[ZoneId.Lanka][0].map(([x, z]) => new THREE.Vector3(x, terrainHeight(x, z), z));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.s = 0;
    this.hp = 100;
    this.waveT = 10;
    const add = (kind: Walker['kind'], offset: number, model: ElephantModel | HeroModel): void => {
      if (model instanceof HeroModel) {
        model.freeze();
        model.addTo(this.group);
        this.walkers.push({ kind, model, offset, anim: defaultAnimInput(terrainHeight) });
      } else {
        this.group.add(model.root);
        this.walkers.push({ kind, model, offset });
      }
    };
    for (let i = 0; i < 4; i++) add('dancer', 12 - i * 2.2, new HeroModel(dancer({ cape: i % 2 ? '#b5121b' : '#e2a72e' })));
    add('elephant', 0, new ElephantModel({ size: 3.2, skin: 0x6a625e, tusks: true, caparison: 0xb5121b }));
    add('elephant', -8, new ElephantModel({ size: 2.8, skin: 0x5e5854, tusks: false, caparison: 0x1e3bd6 }));
    add('elephant', -15, new ElephantModel({ size: 2.7, skin: 0x625a56, tusks: false, caparison: 0x2f6b34 }));
    for (let i = 0; i < 3; i++) add('drummer', -21 - i * 1.8, new HeroModel(dancer({ top: '#e2a72e', cape: '#e2a72e', headgear: 'hat' })));
    this.host.toast('Escort the Perahera to the Lion Gate. Protect the lead tusker!');
  }

  private pointAt(s: number, out: THREE.Vector3): number {
    const total = this.lengths[this.lengths.length - 1];
    s = Math.max(0, Math.min(total, s));
    let i = 1;
    while (i < this.lengths.length - 1 && this.lengths[i] < s) i++;
    const a = this.path[i - 1], b = this.path[i];
    const k = (s - this.lengths[i - 1]) / Math.max(1e-3, this.lengths[i] - this.lengths[i - 1]);
    out.lerpVectors(a, b, k);
    out.y = terrainHeight(out.x, out.z);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }

  /** The lead tusker as an AI target while the procession walks. */
  targets(): TargetInfo[] {
    return this.kind === 'perahera' && this.hp > 0 ? [{ id: PERAHERA_TARGET, pos: this.lead, alive: true, crow: false, name: 'Lead tusker' }] : [];
  }

  damage(dmg: number): void {
    if (this.kind !== 'perahera') return;
    this.hp = Math.max(0, this.hp - dmg * 0.6);
    this.host.ctx.effects.inkStar(this.lead.clone().setY(this.lead.y + 2.5), 1.2, 0xe0102f);
  }

  update(dt: number): FestivalStatus {
    if (!this.kind) return 'running';
    this.t += dt;
    if (this.kind === 'vesak') {
      for (const l of this.lanterns) {
        l.group.rotation.y += dt * 0.3;
        if (l.lit && Math.random() < dt * 2) this.host.ctx.effects.ember(l.pos.clone().add(new THREE.Vector3(0, -0.6, 0)));
      }
      if (this.lanterns.length && this.lanterns.every((l) => l.lit)) {
        // Fireworks over the village.
        for (let i = 0; i < 5; i++) {
          const p = new THREE.Vector3(-40 + (Math.random() - 0.5) * 60, terrainHeight(-40, 30) + 26 + Math.random() * 12, 30 + (Math.random() - 0.5) * 60);
          this.host.ctx.effects.confettiBurst(p, 40, LANTERN_COLORS, 14);
        }
        return 'done';
      }
      return 'running';
    }
    // Perahera.
    const total = this.lengths[this.lengths.length - 1];
    this.s = Math.min(total, this.s + PROCESSION_SPEED * dt);
    const p = new THREE.Vector3();
    for (const w of this.walkers) {
      const yaw = this.pointAt(this.s + w.offset, p);
      if (w.model instanceof ElephantModel) {
        w.model.root.position.copy(p);
        w.model.root.rotation.y = yaw;
        w.model.update(dt, PROCESSION_SPEED);
      } else if (w.anim) {
        w.model.root.position.copy(p);
        w.model.root.rotation.y = yaw;
        const a = w.anim;
        a.dt = dt;
        a.speed = 0;
        a.emote = w.kind === 'dancer' ? 3 : 2;
        a.emoteT = this.t + w.offset;
        w.model.update(a, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), false);
      }
    }
    this.pointAt(this.s, this.lead);
    // Yaksha raids on the procession.
    if (this.host.ctx.isAuthority) {
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.waveT = 14;
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          this.host.requestSpawn(i === 2 && Math.random() < 0.4 ? EnemyKind.Thrower : EnemyKind.Grunt, this.lead.x + Math.cos(a) * 24, this.lead.z + Math.sin(a) * 24);
        }
      }
    }
    if (this.hp <= 0) return 'failed';
    return this.s >= total - 0.5 ? 'done' : 'running';
  }

  objective(): { text: string; target: [number, number] | null } | null {
    if (this.kind === 'vesak') {
      const lit = this.lanterns.filter((l) => l.lit).length;
      const next = this.lanterns.find((l) => !l.lit);
      return { text: `Light the Vesak lanterns with Crimson arrows (${lit}/${this.lanterns.length})`, target: next ? [next.pos.x, next.pos.z] : null };
    }
    if (this.kind === 'perahera') {
      const total = this.lengths[this.lengths.length - 1] || 1;
      return { text: `Escort the Perahera · ${Math.round((this.s / total) * 100)}% · Tusker ${Math.ceil(this.hp)}%`, target: [this.lead.x, this.lead.z] };
    }
    return null;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  stop(): void {
    for (const w of this.walkers) {
      if (w.model instanceof HeroModel) {
        w.model.removeFrom(this.group);
        w.model.dispose();
      } else {
        this.group.remove(w.model.root);
        w.model.dispose();
      }
    }
    this.walkers = [];
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    }
    for (const m of this.mats) m.dispose();
    this.mats.length = 0;
    this.lanterns = [];
    this.kind = null;
    this.night = 0;
  }
}
