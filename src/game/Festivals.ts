import * as THREE from 'three';
import { ElephantModel } from '../characters/ElephantModel';
import { HorseModel } from '../characters/HorseModel';
import { HeroModel } from '../characters/HeroModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight, terrainZone, ROADS, ZoneId, VILLAGES, KANDY } from '../../shared/terrain';
import { PeraheraParade, Route, peraheraState } from '../world/Perahera';
import { DEFAULT_LOOK, type PlayerLook } from '../../shared/protocol';
import { EnemyKind } from '../../shared/rules';
import { toonUniqueClean } from '../render/Materials';
import type { GameContext, TargetInfo } from './context';
import type { FestivalKind } from '../../shared/festivals';
import type { Collider } from '../world/Colliders';

export type { FestivalKind } from '../../shared/festivals';
export type FestivalStatus = 'running' | 'done' | 'failed';

export interface FestivalHost {
  readonly ctx: GameContext;
  requestSpawn(kind: EnemyKind, x: number, z: number): void;
  toast(text: string): void;
  playerPos(): THREE.Vector3;
  isCrow(): boolean;
  /** Living Yakshas within r of a point. */
  aliveNear(pos: THREE.Vector3, r: number): number;
  /** Burn Yakshas within r of a point (village braziers). */
  burnNear(pos: THREE.Vector3, r: number, dmg: number): void;
}

interface BuildSpot {
  pos: THREE.Vector3;
  yaw: number;
  kind: 'palisade' | 'brazier';
  built: boolean;
  marker: THREE.Mesh;
  collider: Collider | null;
}

const LANTERN_SPOTS: [number, number][] = [[-70, 40], [-52, 68], [-88, 10], [12, 56], [36, -18], [-14, -34], [-44, 20], [-24, 2]];
const LANTERN_COLORS = [0xe0102f, 0xf2c22e, 0x1e3bd6, 0xe0179a, 0x2f9a4a, 0xf06a1c];
const PROCESSION_SPEED = 1.4;
/** Kandy's loop round the lake is long: the full Perahera keeps up a stately march. */
const KANDY_PROCESSION_SPEED = 2;
const CARAVAN_SPEED = 2.2;
export const PERAHERA_TARGET = 'perahera';

interface Lantern {
  group: THREE.Group;
  shell: THREE.Mesh;
  pos: THREE.Vector3;
  color: number;
  lit: boolean;
}

interface Walker {
  kind: 'elephant' | 'dancer' | 'drummer' | 'horse' | 'porter';
  model: ElephantModel | HeroModel | HorseModel;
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
  /** Eastern festivals (F11). */
  private leadName = 'Lead tusker';
  private circle: { model: HeroModel; anim: AnimInput; a: number; r: number; speed: number }[] = [];
  private readonly centre = new THREE.Vector3();
  private rings: THREE.Mesh[] = [];
  private ringIdx = 0;
  private baskets: THREE.Group[] = [];
  private timeLeft = 0;
  private finale = -1;
  /** Defend the village (F14). */
  private spots: BuildSpot[] = [];
  private kits = 0;
  private wave = 0;
  private phase: 'prep' | 'waves' = 'prep';
  private readonly mats: THREE.Material[] = [];
  /** Kandy's full Esala Perahera (I13): the instanced procession walking its loop round the lake. */
  private parade: { model: PeraheraParade; route: Route } | null = null;

  constructor(private readonly host: FestivalHost) {
    host.ctx.scene.add(this.group);
  }

  get active(): boolean {
    return this.kind !== null;
  }

  start(kind: FestivalKind, at?: [number, number]): void {
    this.stop();
    this.kind = kind;
    this.t = 0;
    if (kind === 'defend') {
      this.buildDefend(at ?? [0, 0]);
      return;
    }
    if (kind === 'vesak') this.buildVesak();
    else if (kind === 'perahera') this.buildPerahera();
    else if (kind === 'obon') this.buildObon();
    else if (kind === 'tanabata') this.buildTanabata();
    else if (kind === 'chuseok') this.buildChuseok();
    else this.buildYeondeung();
  }

  // --- Vesak ------------------------------------------------------------------------------------
  private buildVesak(): void {
    this.night = 0.8;
    // Thorana: two pillars and a painted, bulb-studded arch over the road.
    const thorana = new THREE.Group();
    const [tx, tz] = [-36, 26];
    const y = terrainHeight(tx, tz);
    const wood = this.mat(toonUniqueClean(0x8a5a3a));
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
      const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), this.mat(toonUniqueClean(0x444444)));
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
        const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 1.2), this.mat(toonUniqueClean(color, { side: THREE.DoubleSide })));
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
    if (terrainZone() === ZoneId.Kandy) {
      this.buildKandyPerahera();
      return;
    }
    this.path = ROADS[ZoneId.Lanka][0].map(([x, z]) => new THREE.Vector3(x, terrainHeight(x, z), z));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.s = 0;
    this.pointAt(0, this.lead);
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
    for (let i = 0; i < 3; i++) add('drummer', -21 - i * 1.8, new HeroModel(dancer({ top: '#e2a72e', cape: '#e2a72e', headgear: 'hat', model: 'musician' })));
    this.host.toast('Escort the Perahera to the Lion Gate. Protect the lead tusker!');
  }

  /**
   * In Kandy the Perahera is the real thing: whip crackers, fire dancers and troupe after troupe of
   * drummers and dancers, eight tuskers, and the Maligawa tusker carrying the casket — once round the
   * lake from the temple and back. The tusker under the golden canopy is the one to protect.
   */
  private buildKandyPerahera(): void {
    this.night = 0.75;
    this.leadName = 'Maligawa tusker';
    this.path = KANDY.perahera.map(([x, z]) => new THREE.Vector3(x, terrainHeight(x, z), z));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.s = 0;
    this.pointAt(0, this.lead);
    this.hp = 100;
    this.waveT = 12;
    const model = new PeraheraParade();
    this.parade = { model, route: new Route(KANDY.perahera, true) };
    this.group.add(model.group);
    peraheraState.festival = true;
    model.update(0, this.parade.route, model.greatBack);
    this.host.toast('Escort the Esala Perahera round Kandy Lake. Protect the Maligawa tusker!');
  }

  /** What share of a caravan's cargo is still on the animals (0.3 at worst once it arrives). */
  get cargo(): number {
    return this.kind === 'caravan' ? Math.max(0.3, this.hp / 100) : 1;
  }

  /** A merchant's caravan (F15) walking a trade route; bandits ambush it and it halts until they are driven off. */
  startCaravan(route: [number, number][], beasts: 'horse' | 'elephant' | 'porter'): void {
    this.stop();
    this.kind = 'caravan';
    this.t = 0;
    this.night = 0;
    this.leadName = 'Caravan';
    this.path = route.map(([x, z]) => new THREE.Vector3(x, terrainHeight(x, z), z));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.s = 0;
    this.hp = 100;
    this.waveT = 12;
    const bale = [0xc8a070, 0x8a3a2a, 0x2a5aa8, 0xe8c02a].map((c) => this.mat(toonUniqueClean(c)));
    const driver = (offset: number, i: number): void => {
      const model = new HeroModel(dancer({ skin: '#c98e62', top: ['#8a6a3a', '#5a3a2a', '#3a4a5a'][i % 3], skirt: '#5a4a3a', legs: '#3a2a1a', capeStyle: 'none', headgear: 'hat', outfit: 'pants' }));
      model.freeze();
      model.addTo(this.group);
      if (beasts === 'porter') {
        // A jige: an A-frame carrier loaded high with bundles.
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.08), this.mat(toonUniqueClean(0x6a4a2a)));
        frame.position.set(0, 1.2, -0.3);
        model.root.add(frame);
        const load = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.5), bale[i % 4]);
        load.position.set(0, 1.7, -0.55);
        model.root.add(load);
      }
      this.walkers.push({ kind: 'porter', model, offset, anim: defaultAnimInput(terrainHeight) });
    };
    driver(6, 0);
    for (let i = 0; i < 4; i++) {
      const offset = 2 - i * 4;
      if (beasts === 'porter') { driver(offset, i + 1); continue; }
      if (beasts === 'elephant') {
        const e = new ElephantModel({ size: 2.6, skin: 0x625a56, tusks: i === 0, caparison: [0xb5121b, 0xe2a72e, 0x1e3bd6, 0x2f6b34][i] });
        const load = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.4), bale[i % 4]);
        load.position.set(0, 3.1, -0.2);
        e.root.add(load);
        this.group.add(e.root);
        this.walkers.push({ kind: 'elephant', model: e, offset: offset * 1.4 });
        continue;
      }
      const h = new HorseModel({ coat: [0x6a4024, 0x8a6a4a, 0x2a1a12, 0xd8d0c0][i], mane: 0x1a1210, tack: 'harness', tackColor: 0x5a3a22 });
      for (const s of [-1, 1]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.55, 0.8), bale[(i + (s > 0 ? 1 : 0)) % 4]);
        bag.position.set(s * 0.45, 1.25, 0);
        h.root.add(bag);
      }
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 10), bale[(i + 2) % 4]);
      top.rotation.z = Math.PI / 2;
      top.position.set(0, 1.7, 0);
      h.root.add(top);
      this.group.add(h.root);
      this.walkers.push({ kind: 'horse', model: h, offset });
    }
    driver(-16, 4);
    this.host.toast('Keep the caravan moving, it halts while bandits are on it, and they spoil the cargo');
  }

  // --- Defend the village (F14) ------------------------------------------------------------------------
  private freeSpot(x: number, z: number): [number, number] {
    const w = this.host.ctx.world;
    const free = (px: number, pz: number): boolean => !w.colliders.pointInside(new THREE.Vector3(px, terrainHeight(px, pz) + 1, pz));
    if (free(x, z)) return [x, z];
    for (let r = 1.5; r < 14; r += 1.5) for (let a = 0; a < 12; a++) {
      const px = x + Math.cos((a / 12) * Math.PI * 2) * r, pz = z + Math.sin((a / 12) * Math.PI * 2) * r;
      if (free(px, pz)) return [px, pz];
    }
    return [x, z];
  }

  /** The headman asks you to hold the village: three kits, four places to use them, then four waves. */
  private buildDefend(at: [number, number]): void {
    const [hx, hz] = this.freeSpot(at[0], at[1] - 6);
    const hy = terrainHeight(hx, hz);
    this.centre.set(hx, hy, hz);
    this.lead.set(hx, hy + 1, hz);
    this.leadName = 'Village hearth';
    const stone = this.mat(toonUniqueClean(0x8e8a82)), fire = this.mat(new THREE.MeshBasicMaterial({ color: 0xf28a2a }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      this.group.add(o);
      return o;
    };
    // The hearth: a ring of stones round a fire the whole village gathers at.
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(new THREE.DodecahedronGeometry(0.35, 0), stone, hx + Math.cos(a) * 1.1, hy + 0.2, hz + Math.sin(a) * 1.1);
    }
    for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(0.35 - i * 0.08, 1.1 - i * 0.2, 6), fire, hx + (i - 1) * 0.25, hy + 0.6, hz);
    const ring = this.mat(new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.7 }));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const [x, z] = this.freeSpot(at[0] + Math.sin(a) * 25, at[1] + Math.cos(a) * 25);
      const y = terrainHeight(x, z);
      const marker = add(new THREE.TorusGeometry(1.2, 0.08, 6, 24), ring, x, y + 0.15, z);
      marker.rotation.x = Math.PI / 2;
      this.spots.push({ pos: new THREE.Vector3(x, y, z), yaw: Math.atan2(x - at[0], z - at[1]), kind: i % 2 ? 'brazier' : 'palisade', built: false, marker, collider: null });
    }
    this.kits = 3;
    this.wave = 0;
    this.phase = 'prep';
    this.timeLeft = 45;
    this.hp = 100;
    this.waveT = 0;
    this.host.toast('Three kits, four gaps: raise palisades to block a road or light braziers to burn what comes through');
  }

  /** E at a build spot during a defence. */
  interact(pressed: boolean, key: string): string | null {
    if (this.kind !== 'defend' || this.kits <= 0) return null;
    const p = this.host.playerPos();
    const s = this.spots.find((x) => !x.built && x.pos.distanceTo(p) < 2.8);
    if (!s) return null;
    if (!pressed) return `<b>[${key}]</b> ${s.kind === 'palisade' ? 'Raise a palisade' : 'Light a brazier'} (${this.kits} kit${this.kits === 1 ? '' : 's'} left)`;
    this.kits--;
    s.built = true;
    s.marker.visible = false;
    const wood = this.mat(toonUniqueClean(0x6a4a2a)), iron = this.mat(toonUniqueClean(0x2a2a2a)), fire = this.mat(new THREE.MeshBasicMaterial({ color: 0xf28a2a }));
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    if (s.kind === 'palisade') {
      for (let i = -6; i <= 6; i++) {
        const x = s.pos.x + c * i * 0.55, z = s.pos.z - sn * i * 0.55;
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.16, 2.4, 6), wood);
        stake.position.set(x, terrainHeight(x, z) + 1.2, z);
        stake.rotation.set(Math.cos(s.yaw) * 0.0 + 0.25 * Math.sin(s.yaw), 0, 0.25 * Math.cos(s.yaw));
        this.group.add(stake);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.12, 0.12), wood);
      bar.position.set(s.pos.x, s.pos.y + 1.1, s.pos.z);
      bar.rotation.y = s.yaw;
      this.group.add(bar);
      s.collider = { kind: 'box', x: s.pos.x, z: s.pos.z, hx: 3.6, hz: 0.45, yaw: s.yaw, y0: s.pos.y - 1, y1: s.pos.y + 2.2 };
      this.host.ctx.world.colliders.add(s.collider);
    } else {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.4, 0.5, 12), iron);
      bowl.position.set(s.pos.x, s.pos.y + 1.2, s.pos.z);
      this.group.add(bowl);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1, 6), iron);
      leg.position.set(s.pos.x, s.pos.y + 0.5, s.pos.z);
      this.group.add(leg);
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.4 - i * 0.1, 1.2 - i * 0.2, 6), fire);
        f.position.set(s.pos.x + (i - 1) * 0.2, s.pos.y + 1.9, s.pos.z);
        this.group.add(f);
      }
    }
    this.host.ctx.audio.pickup();
    this.host.ctx.effects.dust(s.pos.clone(), 12, 2);
    return null;
  }

  private updateDefend(dt: number): FestivalStatus {
    for (const s of this.spots) {
      if (!s.built) s.marker.rotation.z += dt;
      else if (s.kind === 'brazier') {
        this.host.burnNear(s.pos, 3.8, 30 * dt);
        if (Math.random() < dt * 3) this.host.ctx.effects.ember(s.pos.clone().setY(s.pos.y + 2));
      }
    }
    if (this.phase === 'prep') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.phase = 'waves';
        this.waveT = 0;
        this.host.toast('Here they come!');
      }
      return 'running';
    }
    this.waveT -= dt;
    const alive = this.host.aliveNear(this.centre, 95);
    if (this.wave < 4 && (alive === 0 || this.waveT <= 0)) {
      this.wave++;
      this.waveT = 35;
      const n = 3 + this.wave * 2;
      // They come down the roads between the build spots, two groups at a time.
      for (let g = 0; g < 2; g++) {
        const s = this.spots[(this.wave + g * 2) % this.spots.length];
        const a = Math.atan2(s.pos.x - this.centre.x, s.pos.z - this.centre.z);
        const sx = this.centre.x + Math.sin(a) * 70, sz = this.centre.z + Math.cos(a) * 70;
        if (!this.host.ctx.isAuthority) continue;
        for (let i = 0; i < Math.ceil(n / 2); i++) {
          const kind = this.wave === 4 && g === 0 && i === 0 ? EnemyKind.Brute : i % 3 === 2 ? EnemyKind.Thrower : EnemyKind.Grunt;
          this.host.requestSpawn(kind, sx + (Math.random() - 0.5) * 8, sz + (Math.random() - 0.5) * 8);
        }
      }
      this.host.toast(`Wave ${this.wave} of 4`);
    }
    if (this.hp <= 0) return 'failed';
    if (this.wave >= 4 && alive === 0 && this.waveT < 33) {
      this.fireworks(this.centre, [0xf28a2a, 0xf2c22e, 0xf4f0e6]);
      return 'done';
    }
    return 'running';
  }

  // --- Eastern festivals (F11) ---------------------------------------------------------------------
  /** A ring of dancers circling a point (Bon odori, ganggangsullae). */
  private danceRing(n: number, r: number, look: (i: number) => PlayerLook, speed: number): void {
    for (let i = 0; i < n; i++) {
      const model = new HeroModel(look(i));
      model.freeze();
      model.addTo(this.group);
      this.circle.push({ model, anim: defaultAnimInput(terrainHeight), a: (i / n) * Math.PI * 2, r, speed });
    }
  }

  private updateCircle(dt: number): void {
    for (const c of this.circle) {
      c.a += (c.speed / c.r) * dt;
      const x = this.centre.x + Math.cos(c.a) * c.r, z = this.centre.z + Math.sin(c.a) * c.r;
      const yaw = Math.atan2(-Math.sin(c.a), Math.cos(c.a));
      c.model.root.position.set(x, terrainHeight(x, z), z);
      c.model.root.rotation.y = yaw;
      c.anim.dt = dt;
      c.anim.speed = c.speed;
      c.model.update(c.anim, new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), false);
    }
  }

  private fireworks(at: THREE.Vector3, colors: number[]): void {
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Vector3(at.x + (Math.random() - 0.5) * 50, at.y + 24 + Math.random() * 12, at.z + (Math.random() - 0.5) * 50);
      this.host.ctx.effects.confettiBurst(p, 40, colors, 14);
    }
  }

  private raid(at: THREE.Vector3, n: number, r: number): void {
    if (!this.host.ctx.isAuthority) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.host.requestSpawn(i === n - 1 && Math.random() < 0.4 ? EnemyKind.Thrower : EnemyKind.Grunt, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r);
    }
  }

  /** Obon (Yamato, summer): a Bon dance round the yagura drum tower; hungry ghosts come for the drum. */
  private buildObon(): void {
    this.night = 0.7;
    const v = VILLAGES[ZoneId.Yamato].find((x) => x.key === 'omi')!;
    const cx = v.x + 24, cz = v.z - 6, gy = terrainHeight(cx, cz);
    this.centre.set(cx, gy, cz);
    this.lead.set(cx, gy + 1.5, cz);
    this.leadName = 'Yagura drum';
    const wood = this.mat(toonUniqueClean(0x8a6a48)), red = this.mat(toonUniqueClean(0xc8321e)), white = this.mat(toonUniqueClean(0xf4f0e6));
    const glow = this.mat(new THREE.MeshBasicMaterial({ color: 0xf2a85a }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(cx + x, gy + y, cz + z);
      this.group.add(o);
      return o;
    };
    for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) add(new THREE.BoxGeometry(0.25, 4.2, 0.25), wood, px, 2.1, pz);
    add(new THREE.BoxGeometry(3.8, 0.2, 3.8), wood, 0, 3.2, 0);
    // Red-and-white striped curtain (kōhaku maku) round the base.
    for (let i = 0; i < 16; i++) {
      const side = Math.floor(i / 4), k = (i % 4) - 1.5;
      const [x, z] = side === 0 ? [k * 0.85, 1.65] : side === 1 ? [1.65, k * 0.85] : side === 2 ? [-k * 0.85, -1.65] : [-1.65, -k * 0.85];
      add(new THREE.BoxGeometry(side % 2 ? 0.06 : 0.85, 2.6, side % 2 ? 0.85 : 0.06), i % 2 ? red : white, x, 1.6, z);
    }
    add(new THREE.CylinderGeometry(0.7, 0.7, 1, 16), red, 0, 3.85, 0).rotation.z = Math.PI / 2;
    add(new THREE.ConeGeometry(2.6, 1.2, 4), wood, 0, 5.1, 0).rotation.y = Math.PI / 4;
    // Strings of lanterns from the tower top to a ring of poles.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, px = Math.cos(a) * 15, pz = Math.sin(a) * 15;
      const pg = terrainHeight(cx + px, cz + pz) - gy;
      add(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), wood, px, pg + 2.2, pz);
      for (let k = 1; k <= 6; k++) {
        const t = k / 7, y = 4.6 + (pg + 4.2 - 4.6) * t - Math.sin(t * Math.PI) * 0.9;
        add(new THREE.SphereGeometry(0.2, 8, 6), glow, px * t, y - 0.25, pz * t).scale.set(1, 1.3, 1);
      }
    }
    const yukata = ['#1e2a5a', '#c8321e', '#f4f0e6', '#6a2a4a', '#2a6a4a'];
    this.danceRing(10, 8, (i) => dancer({ skin: '#f1d0b5', top: yukata[i % 5], skirt: yukata[(i + 2) % 5], legs: '#f4f0e6', cape: '#c8321e', capeStyle: 'none', headgear: 'none', hairStyle: i % 2 ? 'bun' : 'short' }), 1.1);
    this.hp = 100;
    this.timeLeft = 90;
    this.waveT = 6;
    this.host.toast('The hungry ghosts want the drum silenced. Defend the yagura until the dance ends!');
  }

  private updateObon(dt: number): FestivalStatus {
    this.updateCircle(dt);
    this.timeLeft -= dt;
    this.waveT -= dt;
    if (this.waveT <= 0) {
      this.waveT = 12;
      this.raid(this.centre, 3, 28);
    }
    if (this.hp <= 0) return 'failed';
    if (this.timeLeft <= 0) {
      this.fireworks(this.centre, [0xc8321e, 0xf2a85a, 0xf4f0e6]);
      return 'done';
    }
    return 'running';
  }

  /** Tanabata (Yamato, summer): the Weaver and the Herdsman meet once a year on a bridge of magpies. */
  private buildTanabata(): void {
    this.night = 0.85;
    const A = new THREE.Vector3(-200, 66, 40), B = new THREE.Vector3(-40, 66, 40);
    this.centre.copy(A).lerp(B, 0.5);
    const star = (p: THREE.Vector3, c: number): void => {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), this.mat(new THREE.MeshBasicMaterial({ color: c })));
      s.position.copy(p);
      this.group.add(s);
      for (let k = 0; k < 4; k++) {
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4, 4), s.material);
        ray.position.copy(p);
        ray.rotation.z = (k / 4) * Math.PI * 2;
        ray.translateY(3.2);
        this.group.add(ray);
      }
    };
    star(A, 0xf4f0ff);
    star(B, 0xffe08a);
    const ringGeo = new THREE.TorusGeometry(3.2, 0.25, 8, 28);
    const ringMat = this.mat(new THREE.MeshBasicMaterial({ color: 0x8fb8ff }));
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const m = new THREE.Mesh(ringGeo, ringMat);
      m.position.set(A.x + (B.x - A.x) * t, A.y + Math.sin(t * Math.PI) * 22, A.z + Math.sin(t * Math.PI * 2) * 8);
      m.rotation.y = Math.PI / 2;
      this.group.add(m);
      this.rings.push(m);
    }
    // A bamboo hung with paper wishes by the shore.
    const bx = -218, bz = 44, by = terrainHeight(bx, bz);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7, 8), this.mat(toonUniqueClean(0x7a9a3a)));
    stalk.position.set(bx, by + 3.5, bz);
    this.group.add(stalk);
    const wishColors = [0xe0102f, 0xf2c22e, 0x1e3bd6, 0x2f9a4a, 0xf4f0e6, 0xe0179a];
    for (let i = 0; i < 18; i++) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.6), this.mat(toonUniqueClean(wishColors[i % 6], { side: THREE.DoubleSide })));
      w.position.set(bx + Math.cos(i * 2.4) * (0.4 + (i % 3) * 0.3), by + 3.5 + (i % 6) * 0.55, bz + Math.sin(i * 2.4) * (0.4 + (i % 3) * 0.3));
      this.group.add(w);
    }
    this.ringIdx = 0;
    this.timeLeft = 120;
    this.host.toast('Become the crow and fly the magpie bridge from the Weaver to the Herdsman');
  }

  private updateTanabata(dt: number): FestivalStatus {
    this.timeLeft -= dt;
    const r = this.rings[this.ringIdx];
    for (const m of this.rings) m.rotation.x += dt * 0.6;
    if (r && this.host.isCrow() && r.position.distanceTo(this.host.playerPos()) < 5) {
      // A magpie settles where the ring was: the bridge grows.
      const bird = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 4), this.mat(toonUniqueClean(0x1a1a1e)));
      bird.position.copy(r.position);
      bird.rotation.z = Math.PI / 2;
      this.group.add(bird);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 2.4), this.mat(toonUniqueClean(0xf4f0e6)));
      wing.position.copy(r.position).add(new THREE.Vector3(0, 0.2, 0));
      this.group.add(wing);
      r.visible = false;
      this.host.ctx.audio.pickup();
      this.host.ctx.effects.confettiBurst(r.position, 16, [0x1a1a1e, 0xf4f0e6], 5);
      this.ringIdx++;
    }
    if (this.ringIdx >= this.rings.length) {
      this.fireworks(this.centre.clone().setY(40), [0x8fb8ff, 0xffe08a, 0xf4f0ff]);
      return 'done';
    }
    return this.timeLeft <= 0 ? 'failed' : 'running';
  }

  /** Chuseok (Joseon, autumn): bring in the harvest before the full moon rises, then dance the ganggangsullae. */
  private buildChuseok(): void {
    this.night = 0.45;
    const v = VILLAGES[ZoneId.Joseon].find((x) => x.key === 'andong')!;
    this.centre.set(v.x, terrainHeight(v.x, v.z), v.z);
    const wicker = this.mat(toonUniqueClean(0xb8964e));
    const fruit = [0xe86a1e, 0xc8321e, 0xe8c02a, 0x9ac86a].map((c) => this.mat(toonUniqueClean(c)));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3, d = 28 + (i % 3) * 8;
      const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      const g = new THREE.Group();
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.55, 12), wicker);
      basket.position.y = 0.28;
      g.add(basket);
      for (let k = 0; k < 5; k++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), fruit[(i + k) % 4]);
        f.position.set(Math.cos(k * 1.3) * 0.22, 0.62, Math.sin(k * 1.3) * 0.22);
        g.add(f);
      }
      g.position.set(x, terrainHeight(x, z), z);
      this.group.add(g);
      this.baskets.push(g);
    }
    this.timeLeft = 150;
    this.finale = -1;
    this.host.toast('Gather the eight harvest baskets before the moon rises, the dokkaebi want them too');
  }

  private updateChuseok(dt: number): FestivalStatus {
    if (this.finale >= 0) {
      this.finale += dt;
      this.night = Math.min(0.7, this.night + dt * 0.1);
      this.updateCircle(dt);
      if (this.finale > 7) {
        this.fireworks(this.centre, [0xe8c02a, 0xf4f0e6, 0xe86a1e]);
        return 'done';
      }
      return 'running';
    }
    this.timeLeft -= dt;
    const p = this.host.playerPos();
    for (const b of this.baskets) {
      if (!b.visible || b.position.distanceTo(p) > 2.6) continue;
      b.visible = false;
      this.host.ctx.audio.pickup();
      this.host.ctx.effects.shardBurst(b.position, 14, 3, 0xe8c02a);
      const got = this.baskets.filter((x) => !x.visible).length;
      if (got === 4) {
        this.raid(this.centre, 4, 30);
        this.host.toast('Dokkaebi! They want the harvest for themselves');
      }
    }
    if (this.baskets.every((b) => !b.visible)) {
      this.finale = 0;
      // The dance needs open ground: the threshing floor south of the houses.
      this.centre.set(this.centre.x, 0, this.centre.z - 34);
      this.centre.y = terrainHeight(this.centre.x, this.centre.z);
      const hanbok = ['#c8321e', '#2a5aa8', '#e8c02a', '#2f8a4a', '#e88aa0'];
      this.danceRing(10, 6, (i) => dancer({ skin: '#f1d0b5', top: hanbok[i % 5], skirt: hanbok[(i + 1) % 5], legs: '#f4f0e6', capeStyle: 'none', headgear: 'none', hairStyle: 'long', outfit: 'skirt' }), 1.6);
      this.host.toast('The full moon rises, the women join hands for the ganggangsullae');
    }
    return this.timeLeft <= 0 ? 'failed' : 'running';
  }

  /** The Lotus Lantern parade (Joseon, spring): lantern bearers and a great white elephant lantern walk to Hanyang. */
  private buildYeondeung(): void {
    this.night = 0.75;
    this.leadName = 'Elephant lantern';
    this.path = ROADS[ZoneId.Joseon][4].map(([x, z]) => new THREE.Vector3(x, terrainHeight(x, z), z));
    this.lengths = [0];
    for (let i = 1; i < this.path.length; i++) this.lengths.push(this.lengths[i - 1] + this.path[i].distanceTo(this.path[i - 1]));
    this.s = 0;
    this.pointAt(0, this.lead);
    this.hp = 100;
    this.waveT = 10;
    const lotus = [0xe88aa0, 0xf2c22e, 0xc8321e, 0xf4f0e6, 0x2a8a4a];
    const bearer = (offset: number, i: number): void => {
      const model = new HeroModel(dancer({ skin: '#f1d0b5', top: '#f4f0e6', skirt: ['#c8321e', '#2a5aa8', '#e8c02a'][i % 3], legs: '#f4f0e6', capeStyle: 'none', headgear: 'none', hairStyle: i % 2 ? 'long' : 'short', outfit: 'skirt' }));
      model.freeze();
      model.addTo(this.group);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), this.mat(toonUniqueClean(0x6a4a2a)));
      pole.position.set(0.3, 1.9, 0.25);
      model.root.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), this.mat(new THREE.MeshBasicMaterial({ color: lotus[i % lotus.length] })));
      lamp.position.set(0.3, 2.55, 0.25);
      lamp.scale.set(1, 0.8, 1);
      model.root.add(lamp);
      this.walkers.push({ kind: 'dancer', model, offset, anim: defaultAnimInput(terrainHeight) });
    };
    for (let i = 0; i < 6; i++) bearer(14 - i * 2, i);
    const ele = new ElephantModel({ size: 3.4, skin: 0xf4f0e6, tusks: true, caparison: 0xc8321e });
    this.group.add(ele.root);
    this.walkers.push({ kind: 'elephant', model: ele, offset: 0 });
    for (let i = 0; i < 5; i++) bearer(-7 - i * 2, i + 6);
    this.host.toast('Walk the Lotus Lantern parade to Hanyang, keep the white elephant lantern alight!');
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
    const guarded = this.kind === 'perahera' || this.kind === 'yeondeung' || this.kind === 'obon' || this.kind === 'defend' || this.kind === 'caravan';
    return guarded && this.hp > 0 ? [{ id: PERAHERA_TARGET, pos: this.lead, alive: true, crow: false, name: this.leadName }] : [];
  }

  damage(dmg: number): void {
    if (this.kind !== 'perahera' && this.kind !== 'yeondeung' && this.kind !== 'obon' && this.kind !== 'defend' && this.kind !== 'caravan') return;
    this.hp = Math.max(0, this.hp - dmg * 0.6);
    this.host.ctx.effects.inkStar(this.lead.clone().setY(this.lead.y + 2.5), 1.2, 0xe0102f);
  }

  /** How the last update of the festival went (the crowd's fireworks wait for a 'done', G6). */
  lastStatus: FestivalStatus = 'running';

  /** Where the festival is, for the crowd that comes to it (G6). */
  crowdInfo(): { kind: FestivalKind; route: [number, number][] | null; s: number; lead: THREE.Vector3; centre: THREE.Vector3; lanterns: [number, number][] } | null {
    if (!this.kind || this.kind === 'defend' || this.kind === 'caravan') return null;
    const procession = this.kind === 'perahera' || this.kind === 'yeondeung';
    const centre = this.kind === 'vesak' ? new THREE.Vector3(-36, terrainHeight(-36, 26), 26) : this.centre.clone();
    if (this.kind === 'tanabata') centre.y = terrainHeight(centre.x, centre.z);
    const lead = this.lead.clone();
    return {
      kind: this.kind, route: procession ? this.path.map((p) => [p.x, p.z] as [number, number]) : null, s: this.s,
      lead, centre, lanterns: this.kind === 'vesak' ? LANTERN_SPOTS : [],
    };
  }

  update(dt: number): FestivalStatus {
    this.lastStatus = this.step(dt);
    return this.lastStatus;
  }

  private step(dt: number): FestivalStatus {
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
    if (this.kind === 'obon') return this.updateObon(dt);
    if (this.kind === 'defend') return this.updateDefend(dt);
    if (this.kind === 'tanabata') return this.updateTanabata(dt);
    if (this.kind === 'chuseok') return this.updateChuseok(dt);
    // Processions: the Perahera and the Lotus Lantern parade.
    const total = this.lengths[this.lengths.length - 1];
    // A caravan halts while bandits are on it; a procession walks on regardless.
    const halted = this.kind === 'caravan' && this.host.aliveNear(this.lead, 18) > 0;
    if (!halted) this.s = Math.min(total, this.s + (this.kind === 'caravan' ? CARAVAN_SPEED : this.parade ? KANDY_PROCESSION_SPEED : PROCESSION_SPEED) * dt);
    if (this.parade) this.parade.model.update(dt, this.parade.route, this.s + this.parade.model.greatBack);
    const p = new THREE.Vector3();
    for (const w of this.walkers) {
      const yaw = this.pointAt(this.s + w.offset, p);
      if (w.model instanceof ElephantModel || w.model instanceof HorseModel) {
        w.model.root.position.copy(p);
        w.model.root.rotation.y = yaw;
        w.model.update(dt, this.kind === 'caravan' ? CARAVAN_SPEED : PROCESSION_SPEED);
      } else if (w.anim) {
        w.model.root.position.copy(p);
        w.model.root.rotation.y = yaw;
        const a = w.anim;
        a.dt = dt;
        const walking = this.kind === 'yeondeung' || this.kind === 'caravan';
        a.speed = walking ? (this.kind === 'caravan' ? CARAVAN_SPEED : PROCESSION_SPEED) : 0;
        a.emote = walking ? -1 : w.kind === 'dancer' ? 3 : 2;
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
    if (this.kind === 'perahera' || this.kind === 'yeondeung' || this.kind === 'caravan') {
      const total = this.lengths[this.lengths.length - 1] || 1;
      const what = this.kind === 'perahera' ? ['Escort the Perahera', 'Tusker'] : this.kind === 'yeondeung' ? ['Escort the Lotus Lantern parade', 'Elephant lantern'] : [this.host.aliveNear(this.lead, 18) > 0 ? 'Bandits! The caravan has halted' : 'Escort the caravan', 'Cargo'];
      return { text: `${what[0]} · ${Math.round((this.s / total) * 100)}% · ${what[1]} ${Math.ceil(this.hp)}%`, target: [this.lead.x, this.lead.z] };
    }
    if (this.kind === 'defend') {
      if (this.phase === 'prep') {
        const next = this.spots.find((s) => !s.built);
        return { text: `Prepare the village · ${this.kits} kit${this.kits === 1 ? '' : 's'} left for ${this.spots.filter((s) => !s.built).length} spots · Yakshas in ${Math.ceil(this.timeLeft)}s`, target: next && this.kits > 0 ? [next.pos.x, next.pos.z] : [this.centre.x, this.centre.z] };
      }
      return { text: `Defend the village · wave ${Math.min(this.wave, 4)}/4 · Hearth ${Math.ceil(this.hp)}%`, target: [this.centre.x, this.centre.z] };
    }
    if (this.kind === 'obon') return { text: `Defend the yagura while the Bon dance goes on · ${Math.ceil(this.timeLeft)}s · Drum ${Math.ceil(this.hp)}%`, target: [this.centre.x, this.centre.z] };
    if (this.kind === 'tanabata') {
      const r = this.rings[this.ringIdx];
      return { text: `Fly the magpie bridge as the crow (${this.ringIdx}/${this.rings.length}) · ${Math.ceil(this.timeLeft)}s`, target: r ? [r.position.x, r.position.z] : null };
    }
    if (this.kind === 'chuseok') {
      const left = this.baskets.filter((b) => b.visible);
      return { text: this.finale >= 0 ? 'Dance under the harvest moon' : `Gather the harvest before the moon rises (${this.baskets.length - left.length}/${this.baskets.length}) · ${Math.ceil(this.timeLeft)}s`, target: left[0] ? [left[0].position.x, left[0].position.z] : [this.centre.x, this.centre.z] };
    }
    return null;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  stop(): void {
    if (this.parade) {
      this.group.remove(this.parade.model.group);
      this.parade.model.dispose();
      this.parade = null;
      peraheraState.festival = false;
    }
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
    for (const c of this.circle) {
      c.model.removeFrom(this.group);
      c.model.dispose();
    }
    this.circle = [];
    this.rings = [];
    this.baskets = [];
    for (const s of this.spots) if (s.collider) this.host.ctx.world.colliders.remove(s.collider);
    this.spots = [];
    this.finale = -1;
    this.leadName = 'Lead tusker';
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
