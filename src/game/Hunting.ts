import * as THREE from 'three';
import { terrainHeight, terrainNormal, type ZoneId } from '../../shared/terrain';
import { HUNT, QUARRY, dayTrails, hashN, notices, quarryDamage, reachedPrint, spoils, walkTrail, windDir, windFrom, type Print, type QuarryDef, type TrailPlan } from '../../shared/hunting';
import { ITEMS } from '../../shared/items';
import { toonUnique } from '../render/Materials';

export interface HuntHost {
  playerPos(): THREE.Vector3;
  /** On foot, not a crow, not swimming, not downed. */
  canAct(): boolean;
  crouched(): boolean;
  moving(): boolean;
  /** Water, walls and props: where nothing walks. */
  blocked(x: number, z: number): boolean;
  clock(): number;
  day(): number;
  /** The weather's wind (arrows feel it); zero when calm. */
  wind(): { x: number; z: number };
  arrowDamage(draw: number, perfect: boolean, ink: number, head: boolean): number;
  add(id: string, n: number): void;
  toast(text: string): void;
  hitMarker(head: boolean): void;
  damageNumber(p: THREE.Vector3, n: number, head: boolean): void;
  hurt(dmg: number, from: THREE.Vector3): void;
  xp(n: number): void;
  audio: { pickup(): void; thud(): void; hit(head: boolean): void; chime(note: number): void };
  effects: { dust(p: THREE.Vector3, n: number, s: number): void; confettiBurst(p: THREE.Vector3, n: number, colors: number[]): void };
}

type Mode = 'bedded' | 'fleeing' | 'charging' | 'dead' | 'gone';

interface Quarry {
  def: QuarryDef;
  root: THREE.Group;
  body: THREE.Object3D;
  head: THREE.Object3D;
  legs: THREE.Object3D[];
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  hits: number;
  mode: Mode;
  /** Print index it is heading for (fleeing), or beds at. */
  at: number;
  t: number;
  spooks: number;
  phase: number;
  /** Body and head hit spheres (local offsets along its heading). */
  r: number;
  h: number;
  len: number;
}

interface Trail {
  plan: TrailPlan;
  prints: Print[];
  /** Furthest print reached (-1: not found yet). */
  reached: number;
  /** You are near its first prints (they show before you start it). */
  near: boolean;
  /** Prints from this index on were left by a wounded animal. */
  bloodFrom: number;
  quarry: Quarry;
  done: boolean;
}

const MAX_PRINTS = 420;
const SPOOK_LIMIT = 3;
const CHARGE_HIT = 26;

/**
 * Hunting and tracking (G12). Each in-game day three trails of prints
 * start outside the villages (the same trails for everyone in co-op,
 * seeded by zone and day). Walk them and the next prints show ahead; crouch
 * so the quarry does not hear you, and keep the wind in your face or it
 * scents you and bolts, laying fresh prints to a new bed. A clean kill — a
 * headshot, or one arrow — yields antler or tusk on top of meat and hide.
 * Boars turn and charge when wounded. Quarry state is per player.
 */
export class Hunting {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private day = -1;
  private trails: Trail[] = [];
  private readonly finished = new Set<string>();
  private readonly hoof: THREE.InstancedMesh;
  private readonly paw: THREE.InstancedMesh;
  private readonly signs: THREE.InstancedMesh;
  private readonly mats: THREE.Material[] = [];
  private noticed = '';
  private spotted = '';
  private ids = 0;

  constructor(private readonly host: HuntHost) {
    // The tracker's eye: prints draw over the grass (it would hide them), and only the stretch around you is shown.
    const printMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: false, side: THREE.DoubleSide });
    // Pulled 0.45 m towards the camera so they show through the blades, but still sit behind people and walls.
    printMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz *= max(0.0, 1.0 - 0.45 / length(mvPosition.xyz));\ngl_Position = projectionMatrix * mvPosition;');
    };
    this.mats.push(printMat);
    // A cloven hoof: two teardrops side by side. A paw: a pad and four toes.
    const hoofGeo = mergeFlat([
      [-0.05, 0, 0.045, 0.1], [0.05, 0, 0.045, 0.1],
    ]);
    const pawGeo = mergeFlat([
      [0, -0.02, 0.06, 0.05], [-0.06, 0.06, 0.022, 0.026], [-0.02, 0.085, 0.022, 0.026], [0.02, 0.085, 0.022, 0.026], [0.06, 0.06, 0.022, 0.026],
    ]);
    this.hoof = new THREE.InstancedMesh(hoofGeo, printMat, MAX_PRINTS);
    this.paw = new THREE.InstancedMesh(pawGeo, printMat, MAX_PRINTS);
    const signMat = toonUnique(0x4a3a26);
    this.mats.push(signMat);
    this.signs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 4).scale(1, 0.5, 1), signMat, 40);
    this.hoof.renderOrder = this.paw.renderOrder = 3;
    for (const m of [this.hoof, this.paw, this.signs]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
  }

  load(zone: ZoneId): void {
    this.zone = zone;
    this.day = -1;
    this.clear();
  }

  private clear(): void {
    for (const t of this.trails) this.disposeQuarry(t.quarry);
    this.trails = [];
    this.hoof.count = this.paw.count = this.signs.count = 0;
  }

  private plan(): void {
    if (this.zone === null) return;
    this.clear();
    const plans = dayTrails(this.zone, this.day, (x, z) => this.host.blocked(x, z));
    for (const plan of plans) {
      if (this.finished.has(plan.id)) continue;
      const end = plan.prints[plan.prints.length - 1];
      const quarry = this.makeQuarry(QUARRY[plan.kind], end.x, end.z, end.yaw, Math.floor(hashN(plan.prints.length, this.day) * 1e6));
      quarry.at = plan.prints.length - 1;
      this.trails.push({ plan, prints: plan.prints.slice(), reached: -1, near: false, bloodFrom: Infinity, quarry, done: false });
    }
    this.layout();
  }

  /** The trail you are on: the one whose prints you have reached most recently. */
  private active(): Trail | null {
    let best: Trail | null = null;
    for (const t of this.trails) if (!t.done && t.reached >= 0 && t.quarry.mode !== 'gone' && (!best || t.reached > best.reached)) best = t;
    return best;
  }

  objective(): string | null {
    const t = this.active();
    if (!t) return null;
    const q = t.quarry;
    const [wx, wz] = windDir(this.host.clock(), this.zone!, this.host.wind());
    const left = Math.max(0, t.prints.length - 1 - t.reached);
    if (q.mode === 'dead') return `${q.def.icon} The ${q.def.name.toLowerCase()} is down — dress it`;
    const dist = Math.round(q.pos.distanceTo(this.host.playerPos()));
    const near = left < 10 || dist < 40;
    return `${q.def.icon} Tracking a ${q.def.name.toLowerCase()} · ${near ? `close — ${dist} m` : `${Math.round(left * HUNT.stride)} m of trail`} · wind from ${windFrom(wx, wz)}${this.host.crouched() ? '' : ' · crouch to stay quiet'}`;
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.zone === null || !this.host.canAct()) return null;
    const p = this.host.playerPos();
    for (const t of this.trails) {
      const q = t.quarry;
      if (q.mode === 'dead' && !t.done && q.pos.distanceTo(p) < 2.8) {
        if (pressed) {
          this.dress(t);
          return null;
        }
        return `<b>[${key}]</b> Dress the ${q.def.name.toLowerCase()}`;
      }
    }
    // Studying the first prints starts the trail and tells you what made it.
    for (const t of this.trails) {
      if (t.done || t.reached >= 0) continue;
      const f = t.prints[0];
      if (Math.hypot(f.x - p.x, f.z - p.z) < 3) {
        if (pressed) {
          t.reached = 0;
          this.layout();
          const [wx, wz] = windDir(this.host.clock(), this.zone, this.host.wind());
          this.host.toast(`${t.quarry.def.icon} ${t.quarry.def.name} prints, fresh this morning · the wind is from the ${windFrom(wx, wz)}`);
          this.host.audio.chime(2);
          return null;
        }
        return `<b>[${key}]</b> Study the ${t.quarry.def.print === 'paw' ? 'paw' : 'hoof'} prints`;
      }
    }
    return null;
  }

  update(dt: number): void {
    if (this.zone === null) return;
    const day = this.host.day();
    if (day !== this.day) {
      this.day = day;
      this.plan();
    }
    const p = this.host.playerPos();
    let relayout = false;
    for (const t of this.trails) {
      if (t.done) continue;
      // Following the trail reveals the prints ahead.
      if (t.reached >= 0) {
        const r = reachedPrint(t.prints, p.x, p.z, t.reached);
        if (r !== t.reached) {
          for (let i = t.reached + 1; i <= r; i++) if (t.prints[i].sign) this.readSign(t, i);
          t.reached = r;
          relayout = true;
        }
      } else if (Math.hypot(t.prints[0].x - p.x, t.prints[0].z - p.z) < 3) {
        // Walking straight onto the trail also starts it.
        t.reached = 0;
        relayout = true;
      } else {
        const d0 = Math.hypot(t.prints[0].x - p.x, t.prints[0].z - p.z);
        if ((d0 < 45) !== t.near) {
          t.near = d0 < 45;
          relayout = true;
        }
        if (this.spotted !== t.plan.id && d0 < 18) {
          this.spotted = t.plan.id;
          this.host.toast(`🐾 You spot fresh ${t.quarry.def.print === 'paw' ? 'paw' : 'hoof'} prints nearby`);
        }
      }
      if (this.updateQuarry(t, dt, p)) relayout = true;
    }
    if (relayout) this.layout();
  }

  private readSign(t: Trail, i: number): void {
    const left = t.prints.length - 1 - i;
    const blood = i >= t.bloodFrom;
    const what = blood ? 'Blood on the grass' : left < 14 ? 'Droppings, still warm' : left < 30 ? 'A fresh scrape in the earth' : 'Bark rubbed from a sapling';
    this.host.toast(`🐾 ${what} — ${left < 14 ? 'it is close' : 'keep following'}`);
  }

  /** Returns true when the prints changed. */
  private updateQuarry(t: Trail, dt: number, p: THREE.Vector3): boolean {
    const q = t.quarry;
    q.phase += dt;
    q.t += dt;
    let changed = false;
    const d = q.pos.distanceTo(p);
    q.root.visible = q.mode !== 'gone' && d < 160;
    if (q.mode === 'gone') return false;
    if (q.mode === 'dead') {
      q.root.rotation.z = Math.min(Math.PI / 2, q.root.rotation.z + dt * 4);
      return false;
    }
    let speed = 0;
    if (q.mode === 'bedded') {
      // Graze and listen.
      q.head.rotation.x = 0.6 + Math.sin(q.phase * 0.8) * 0.35;
      const [wx, wz] = windDir(this.host.clock(), this.zone!, this.host.wind());
      const tx = (q.pos.x - p.x) / Math.max(0.01, d), tz = (q.pos.z - p.z) / Math.max(0.01, d);
      const why = notices(q.def, d, this.host.crouched(), wx * tx + wz * tz, this.host.moving());
      if (why) {
        if (this.noticed !== t.plan.id + q.spooks) {
          this.noticed = t.plan.id + q.spooks;
          if (t.reached >= 0) this.host.toast(why === 'scented' ? `${q.def.icon} It caught your scent — circle round with the wind in your face` : `${q.def.icon} It heard you — crouch and creep closer`);
        }
        this.spook(t, p, false);
        changed = true;
      }
    } else if (q.mode === 'fleeing') {
      speed = q.def.speed;
      const target = t.prints[q.at];
      const dx = target.x - q.pos.x, dz = target.z - q.pos.z;
      if (Math.hypot(dx, dz) < 1.2) {
        if (q.at >= t.prints.length - 1) {
          q.mode = 'bedded';
          q.t = 0;
        } else q.at++;
      } else this.steer(q, Math.atan2(dx, dz), dt);
    } else if (q.mode === 'charging') {
      speed = q.def.speed * 1.2;
      this.steer(q, Math.atan2(p.x - q.pos.x, p.z - q.pos.z), dt);
      if (d < 1.6) {
        this.host.hurt(CHARGE_HIT, q.pos.clone());
        this.host.audio.thud();
        this.host.effects.dust(q.pos.clone(), 10, 0.6);
        // Gores once, then breaks off and runs.
        this.spook(t, p, true);
        changed = true;
      } else if (q.t > 7) {
        this.spook(t, p, true);
        changed = true;
      }
    }
    if (speed > 0) {
      q.pos.x += Math.sin(q.yaw) * speed * dt;
      q.pos.z += Math.cos(q.yaw) * speed * dt;
    }
    q.pos.y = terrainHeight(q.pos.x, q.pos.z);
    q.root.position.copy(q.pos);
    q.root.rotation.y = q.yaw;
    const gait = speed > 0 ? Math.sin(q.phase * speed * 2.2) : 0;
    q.legs.forEach((l, i) => { l.rotation.x = gait * 0.7 * (i % 2 ? -1 : 1) * (i < 2 ? 1 : -1); });
    if (speed > 0) q.head.rotation.x = 0.1;
    return changed;
  }

  private steer(q: Quarry, want: number, dt: number): void {
    q.yaw += Math.atan2(Math.sin(want - q.yaw), Math.cos(want - q.yaw)) * Math.min(1, dt * 6);
  }

  /** Bolt away from `from`, laying a fresh run of prints to a new bed; after a few scares it leaves for the day. */
  private spook(t: Trail, from: THREE.Vector3, wounded: boolean): void {
    const q = t.quarry;
    // Scares only count once you are on its trail.
    if (t.reached >= 0) q.spooks++;
    if (q.spooks > SPOOK_LIMIT && q.hp >= q.def.hp) {
      q.mode = 'gone';
      t.done = true;
      this.finished.add(t.plan.id);
      if (t.reached >= 0) this.host.toast(`${q.def.icon} The ${q.def.name.toLowerCase()} has fled for good. Try another trail tomorrow.`);
      return;
    }
    const away = Math.atan2(q.pos.x - from.x, q.pos.z - from.z);
    const run = walkTrail(q.pos.x, q.pos.z, away, HUNT.fleePrints, Math.floor(hashN(q.spooks, t.prints.length, this.day) * 1e9), (x, z) => this.host.blocked(x, z));
    if (run.length === 0) {
      q.mode = 'bedded';
      return;
    }
    // The run replaces whatever lay past where it stood.
    t.prints.length = Math.min(t.prints.length, q.at + 1);
    if (wounded && t.bloodFrom === Infinity) t.bloodFrom = t.prints.length;
    const room = MAX_PRINTS / 2 - t.prints.length;
    t.prints.push(...run.slice(0, Math.max(0, room)));
    q.at = Math.min(q.at + 1, t.prints.length - 1);
    q.mode = 'fleeing';
    q.t = 0;
    this.host.effects.dust(q.pos.clone(), 6, 0.4);
  }

  private dress(t: Trail): void {
    const q = t.quarry;
    const clean = q.hits <= 1;
    const got = spoils(q.def, clean);
    for (const [id, n] of Object.entries(got)) this.host.add(id, n);
    this.host.audio.pickup();
    this.host.xp(clean ? 60 : 40);
    const list = Object.entries(got).map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${ITEMS[id]?.name ?? id}`).join(' · ');
    this.host.toast(`${clean ? 'A clean kill. ' : ''}${list}`);
    t.done = true;
    this.finished.add(t.plan.id);
    q.mode = 'gone';
    q.root.visible = false;
    this.layout();
  }

  /** Arrow hit test against live quarry (Arrows.prey). */
  raycast(p0: THREE.Vector3, p1: THREE.Vector3): { t: number; head: boolean; root: THREE.Object3D; id: number } | null {
    let best: { t: number; head: boolean; root: THREE.Object3D; id: number } | null = null;
    for (let i = 0; i < this.trails.length; i++) {
      const q = this.trails[i].quarry;
      if (q.mode === 'gone' || q.mode === 'dead' || !q.root.visible) continue;
      if (q.pos.distanceToSquared(p0) > 120 * 120) continue;
      const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
      const body = new THREE.Vector3(q.pos.x, q.pos.y + q.h, q.pos.z);
      const head = new THREE.Vector3(q.pos.x + fx * q.len, q.pos.y + q.h * 1.35, q.pos.z + fz * q.len);
      for (const [c, r, isHead] of [[head, q.r * 0.55, true], [body, q.r, false], [body.clone().addScaledVector(new THREE.Vector3(fx, 0, fz), -q.len * 0.5), q.r * 0.9, false]] as [THREE.Vector3, number, boolean][]) {
        const tt = segSphere(p0, p1, c, r);
        if (tt !== null && (!best || tt < best.t)) best = { t: tt, head: isHead, root: q.root, id: i };
      }
    }
    return best;
  }

  /** An arrow struck quarry `id`. */
  onHit(hit: { local: boolean; id: number; head: boolean; draw: number; perfect: boolean; ink: number; pos: THREE.Vector3 }): void {
    const t = this.trails[hit.id];
    if (!t || !hit.local) return;
    const q = t.quarry;
    if (q.mode === 'dead' || q.mode === 'gone') return;
    const dmg = Math.round(quarryDamage(q.def, this.host.arrowDamage(hit.draw, hit.perfect, hit.ink, hit.head), hit.head));
    q.hp -= dmg;
    q.hits++;
    this.host.hitMarker(hit.head);
    this.host.damageNumber(hit.pos, dmg, hit.head);
    this.host.audio.hit(hit.head);
    this.host.effects.confettiBurst(hit.pos, 4, [0x8a1010, 0x3a2a1a]);
    if (t.reached < 0) t.reached = Math.max(0, q.at - HUNT.reveal);
    if (q.hp <= 0) {
      q.mode = 'dead';
      q.t = 0;
      return;
    }
    const p = this.host.playerPos();
    if (q.def.charges && q.mode !== 'charging') {
      q.mode = 'charging';
      q.t = 0;
      this.host.toast(`${q.def.icon} The boar turns on you!`);
    } else if (q.mode !== 'charging') this.spook(t, p, true);
    this.layout();
  }

  /** Rebuild the print and sign instances: everything up to a little past the furthest print reached. */
  private layout(): void {
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), yawQ = new THREE.Quaternion(), sc = new THREE.Vector3(3.2, 1, 3.2), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const dark = new THREE.Color(0x1a120c), blood = new THREE.Color(0x8a1414);
    const nn: [number, number, number] = [0, 1, 0];
    let h = 0, pw = 0, s = 0;
    for (const t of this.trails) {
      if (t.done) continue;
      if (t.reached < 0 && !t.near) continue;
      const show = Math.min(t.prints.length, (t.reached < 0 ? 0 : t.reached) + HUNT.reveal);
      const mesh = t.quarry.def.print === 'paw' ? this.paw : this.hoof;
      for (let i = Math.max(0, t.reached - 10); i < show; i++) {
        const pr = t.prints[i];
        terrainNormal(pr.x, pr.z, nn);
        n.set(nn[0], nn[1], nn[2]);
        qt.setFromUnitVectors(up, n);
        yawQ.setFromAxisAngle(up, pr.yaw);
        qt.multiply(yawQ);
        at.set(pr.x, terrainHeight(pr.x, pr.z) + 0.04, pr.z);
        m.compose(at, qt, sc);
        const k = mesh === this.paw ? pw++ : h++;
        if (k >= MAX_PRINTS) continue;
        mesh.setMatrixAt(k, m);
        mesh.setColorAt(k, i >= t.bloodFrom ? blood : dark);
        if (pr.sign && s < 40) {
          at.x += Math.cos(pr.yaw) * 0.5;
          at.z -= Math.sin(pr.yaw) * 0.5;
          m.compose(at, qt, one);
          this.signs.setMatrixAt(s++, m);
        }
      }
    }
    this.hoof.count = Math.min(h, MAX_PRINTS);
    this.paw.count = Math.min(pw, MAX_PRINTS);
    this.signs.count = s;
    for (const mesh of [this.hoof, this.paw, this.signs]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private makeQuarry(def: QuarryDef, x: number, z: number, yaw: number, seed: number): Quarry {
    const root = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, parent: THREE.Object3D = root): THREE.Mesh => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(px, py, pz);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    const mat = (c: number): THREE.Material => {
      const mm = toonUnique(c);
      this.mats.push(mm);
      return mm;
    };
    const dims: Record<string, [number, number, number, number]> = {
      // body length, leg height, colour, leg radius
      stag: [1.6, 1.0, 0x8a5a30, 0.055],
      boar: [1.3, 0.5, 0x3a2e26, 0.07],
      hare: [0.45, 0.18, 0x9a8466, 0.025],
      ibex: [1.3, 0.8, 0x9a8a6a, 0.05],
    };
    const [len, hgt, color, legR] = dims[def.kind];
    const skin = mat(color);
    const body = add(new THREE.SphereGeometry(1, 14, 10), skin, 0, hgt, 0);
    body.scale.set(len * (def.kind === 'boar' ? 0.36 : 0.3), hgt * (def.kind === 'boar' ? 0.75 : def.kind === 'hare' ? 1.3 : 0.34), len * 0.55);
    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const leg = new THREE.Group();
      leg.position.set(lx * len * 0.17, hgt * 0.95, lz * len * 0.34);
      root.add(leg);
      add(new THREE.CylinderGeometry(legR, legR * 0.8, hgt, 6), skin, 0, -hgt / 2, 0, leg);
      legs.push(leg);
    }
    // Head on a pivot at the shoulders so it can drop to graze.
    const head = new THREE.Group();
    head.position.set(0, hgt * 1.15, len * 0.45);
    root.add(head);
    const pale = mat(0xe8e0cc);
    if (def.kind === 'boar') {
      add(new THREE.SphereGeometry(0.24, 10, 8), skin, 0, -0.05, 0.25, head).scale.set(1, 0.9, 1.4);
      add(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 8), mat(0x5a3a3a), 0, -0.08, 0.6, head).rotation.x = Math.PI / 2;
      for (const sd of [-1, 1]) add(new THREE.ConeGeometry(0.025, 0.16, 5), pale, sd * 0.1, -0.06, 0.5, head).rotation.x = -0.6;
      // Bristled ridge along the back.
      add(new THREE.BoxGeometry(0.06, 0.1, len * 0.6), mat(0x1e1814), 0, hgt * 1.66, -0.05);
    } else if (def.kind === 'hare') {
      add(new THREE.SphereGeometry(0.09, 10, 8), skin, 0, 0, 0.06, head);
      for (const sd of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.025, 0.22, 5), skin, sd * 0.035, 0.14, 0, head).rotation.z = sd * 0.15;
      add(new THREE.SphereGeometry(0.05, 6, 5), pale, 0, hgt * 1.0, -len * 0.55);
    } else {
      const neck = add(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 6), skin, 0, 0.15, 0.1, head);
      neck.rotation.x = 0.6;
      add(new THREE.SphereGeometry(0.15, 10, 8), skin, 0, 0.42, 0.32, head).scale.set(0.9, 0.9, 1.4);
      if (def.kind === 'stag') {
        // Branching antlers.
        const antler = mat(0xd8ccb0);
        for (const sd of [-1, 1]) {
          const beam = add(new THREE.CylinderGeometry(0.02, 0.03, 0.6, 5), antler, sd * 0.12, 0.75, 0.25, head);
          beam.rotation.z = -sd * 0.45;
          for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(0.018, 0.22, 4), antler, sd * (0.16 + k * 0.05), 0.68 + k * 0.12, 0.32, head).rotation.x = 0.5;
        }
      } else {
        // Ibex: long back-swept ridged horns and a beard.
        const horn = mat(0x6a5a44);
        for (const sd of [-1, 1]) {
          const hh = add(new THREE.TorusGeometry(0.32, 0.035, 5, 10, Math.PI * 0.8), horn, sd * 0.07, 0.62, 0.05, head);
          hh.rotation.set(0, Math.PI / 2, 0.4);
        }
        add(new THREE.ConeGeometry(0.04, 0.16, 5), mat(0x3a3026), 0, 0.28, 0.4, head).rotation.x = Math.PI;
      }
      add(new THREE.SphereGeometry(0.06, 6, 5), pale, 0, hgt * 1.05, -len * 0.55);
    }
    root.position.set(x, terrainHeight(x, z), z);
    root.rotation.y = yaw;
    root.visible = false;
    this.group.add(root);
    void seed;
    return {
      def, root, body, head, legs, pos: root.position.clone(), yaw, hp: def.hp, hits: 0, mode: 'bedded', at: 0, t: 0, spooks: 0, phase: this.ids++,
      r: Math.max(0.18, len * 0.3), h: hgt * 1.05, len: len * 0.5,
    };
  }

  private disposeQuarry(q: Quarry): void {
    q.root.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh) mm.geometry.dispose();
    });
    this.group.remove(q.root);
  }

  dispose(): void {
    this.clear();
    for (const m of this.mats) m.dispose();
    this.hoof.geometry.dispose();
    this.paw.geometry.dispose();
    this.signs.geometry.dispose();
  }
}

/** Flat ellipses [x, z, rx, rz] merged into one geometry lying on y = 0. */
function mergeFlat(ells: [number, number, number, number][]): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const [cx, cz, rx, rz] of ells) {
    const base = pos.length / 3;
    pos.push(cx, 0, cz);
    const seg = 10;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * rx, 0, cz + Math.sin(a) * rz);
      if (i > 0) idx.push(base, base + i + 1, base + i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** First t in [0, 1] where segment p0→p1 enters a sphere, or null. */
function segSphere(p0: THREE.Vector3, p1: THREE.Vector3, c: THREE.Vector3, r: number): number | null {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const fx = p0.x - c.x, fy = p0.y - c.y, fz = p0.z - c.z;
  const a = dx * dx + dy * dy + dz * dz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const cc = fx * fx + fy * fy + fz * fz - r * r;
  if (cc <= 0) return 0;
  const disc = b * b - 4 * a * cc;
  if (disc < 0 || a < 1e-9) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}
