import * as THREE from 'three';
import { toon } from '../render/Materials';
import {
  KEEP, NEW_KEEP, RAID, WORKS, gatePos, holdsAlone, parseKeep, raidDue, raidPay, raidSize, readyToday, recruits, repairCost, settleRaid,
  workPos, workShortfall, working, type KeepState, type WorkDef, type WorkId,
} from '../../shared/stronghold';
import { civilianLook } from '../../shared/civilians';
import { ITEMS } from '../../shared/items';
import type { HumanRole } from '../../shared/factions';
import type { ZoneId } from '../../shared/zones';
import { t } from '../i18n';
import { Figures, lowerShape } from './Figures';
import type { Collider } from '../world/Colliders';
import type { Yaksha } from '../ai/Yaksha';
import { AIState } from '../ai/Yaksha';

const KEY = 'helarrow.stronghold.v1';
/** A raiding band: blades and spears up front, a couple of bows behind, a captain once it is big enough. */
const BAND: HumanRole[] = ['blade', 'spear', 'archer', 'blade', 'shield', 'captain', 'spear', 'archer', 'blade', 'shield'];
/** How far from a work's spot you can still reach it once it stands (it is bigger than its stakes). */
const SIZE: Record<WorkId, number> = { walls: 0, gate: 1.2, tower: 1.6, barracks: 2.8, forge: 1.6, kennel: 1.4, stables: 2.2 };

export interface StrongholdHost {
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  /** On foot, not a crow, not downed. */
  canAct(): boolean;
  /** Campaign, single-player or host, no custom map or tutorial: raids may come. */
  raidsAllowed(): boolean;
  groundAt(x: number, z: number): number;
  addCollider(c: Collider): void;
  removeCollider(c: Collider): void;
  day(): number;
  /** Townsfolk you have freed from cages, in all lands. */
  saved(): number;
  shards(): number;
  spend(n: number): boolean;
  addShards(n: number): void;
  count(id: string): number;
  add(id: string, n: number): void;
  remove(id: string, n: number): void;
  toast(text: string): void;
  banner(title: string, sub: string): void;
  xp(n: number): void;
  sound(kind: 'build' | 'coin' | 'click' | 'horn'): void;
  /** A raider of this role, spawned at x,z and coming for you. */
  raider(x: number, z: number, role: HumanRole): Yaksha;
  despawn(e: Yaksha): void;
  /** Your recruits as fighters: muster them at the keep for a raid, and send them back to their posts. */
  muster(at: THREE.Vector3, from: THREE.Vector3, n: number): void;
  standDown(won: boolean): void;
}

interface Work {
  def: WorkDef;
  x: number;
  z: number;
  y: number;
  yaw: number;
  ruin: THREE.Group;
  built: THREE.Group;
  /** Soot and fallen timber over a wrecked work. */
  wreck: THREE.Group;
  colliders: Collider[];
  solid: boolean;
}

/**
 * Your own fort (Phase 10, X10). The ruined keep in the Bone Meadows: six
 * works to rebuild with shards and materials, recruits who come from the
 * townsfolk you free, a daily gift from the forge and the kennel, and raids
 * once the walls stand — fought live beside your recruits if you are there,
 * or settled on the keep's strength if you are not. Saved on this device.
 */
export class Stronghold {
  readonly group = new THREE.Group();
  private data: KeepState = parseKeep(null);
  private works: Work[] = [];
  private figs: Figures | null = null;
  private here = false;
  private raid: { raiders: Yaksha[]; size: number } | null = null;
  private warned = -1;
  private t = 0;

  constructor(private readonly host: StrongholdHost) {
    try {
      this.data = parseKeep(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.data = { ...NEW_KEEP, done: [], broken: [], used: {} };
    }
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ }
  }

  /** The keep's saved state (tests). */
  get state(): Readonly<KeepState> {
    return this.data;
  }

  /** A raid being fought now (tests). */
  get raiding(): number {
    return this.raid ? this.raid.raiders.filter((e) => this.fighting(e)).length : 0;
  }

  /** A work stands and is not wrecked. */
  standing(id: WorkId): boolean {
    return working(this.data, id);
  }

  /** The forge stands and is not wrecked: recruits fight harder. */
  get forged(): boolean {
    return working(this.data, 'forge');
  }

  /** Recruits living at the keep now. */
  get recruits(): number {
    return recruits(this.data, this.host.saved());
  }

  load(zone: ZoneId): void {
    this.clear();
    if (zone !== KEEP.zone) return;
    for (const def of WORKS) {
      const p = workPos(def.id);
      const y = this.host.groundAt(p.x, p.z);
      const ruin = this.buildRuin(def.id), built = this.buildDone(def.id), wreck = this.buildWreck();
      for (const g of [ruin, built, wreck]) {
        // Walls are drawn round the keep's centre; everything else stands at its own spot.
        if (def.id === 'walls') g.position.set(KEEP.x, this.host.groundAt(KEEP.x, KEEP.z), KEEP.z);
        else g.position.set(p.x, y, p.z);
        g.rotation.y = def.id === 'walls' ? 0 : p.yaw;
        this.group.add(g);
      }
      this.works.push({ def, x: p.x, z: p.z, y, yaw: p.yaw, ruin, built, wreck, colliders: this.solids(def.id, p.x, p.z, y, p.yaw), solid: false });
    }
    // A banner pole at the centre: your colours once the walls stand.
    const pole = new THREE.Group();
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), toon(0x5a4030));
    staff.position.y = 2.5;
    pole.add(staff);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), toon(0xb5121b, { side: THREE.DoubleSide }));
    flag.position.set(0.72, 4.4, 0);
    flag.name = 'flag';
    pole.add(flag);
    pole.position.set(KEEP.x, this.host.groundAt(KEEP.x, KEEP.z), KEEP.z);
    this.group.add(pole);
    this.figs = new Figures(this.group, 8);
    for (let i = 0; i < 8; i++) {
      const look = civilianLook('tudor', 52000 + i * 37).look;
      this.figs.setLook(i, look);
      this.lowers[i] = lowerShape(look);
    }
    this.figs.commitColors();
    this.refresh();
  }

  private lowers: (0 | 1 | 2)[] = [];

  private clear(): void {
    this.endRaid(null);
    this.figs?.dispose();
    this.figs = null;
    for (const w of this.works) {
      for (const g of [w.ruin, w.built, w.wreck]) g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      if (w.solid) for (const c of w.colliders) this.host.removeCollider(c);
    }
    this.group.clear();
    this.works = [];
    this.here = false;
  }

  private refresh(): void {
    for (const w of this.works) {
      const done = this.data.done.includes(w.def.id);
      w.ruin.visible = !done;
      w.built.visible = done;
      w.wreck.visible = this.data.broken.includes(w.def.id);
      if (done && !w.solid) for (const c of w.colliders) this.host.addCollider(c);
      w.solid = done;
    }
    const flag = this.group.getObjectByName('flag');
    if (flag) flag.visible = working(this.data, 'walls');
  }

  /** Colliders for a finished work. */
  private solids(id: WorkId, x: number, z: number, y: number, yaw: number): Collider[] {
    if (id === 'walls') {
      // Eleven stretches of curtain wall, with a gap for the gate.
      const out: Collider[] = [];
      const by = this.host.groundAt(KEEP.x, KEEP.z);
      for (let k = 1; k < 12; k++) {
        const a = KEEP.gateYaw + (k / 12) * Math.PI * 2;
        out.push({ kind: 'box', x: KEEP.x + Math.sin(a) * KEEP.radius, z: KEEP.z + Math.cos(a) * KEEP.radius, hx: 2.95, hz: 0.5, yaw: a + Math.PI / 2, y0: by - 3, y1: by + 3.4 });
      }
      return out;
    }
    if (id === 'gate') {
      const g = gatePos(), c = Math.cos(g.yaw), s = Math.sin(g.yaw);
      return [-1, 1].map((k) => ({ kind: 'cyl' as const, x: g.x + c * k * 2.2, z: g.z - s * k * 2.2, r: 0.55, y0: y - 1, y1: y + 4.5 }));
    }
    if (id === 'barracks') return [{ kind: 'box', x, z, hx: 2.6, hz: 1.6, yaw, y0: y - 1, y1: y + 3.4 }];
    if (id === 'stables') {
      // The back wall only: the stalls stand open toward the yard.
      const bx = x - Math.sin(yaw) * 1.1, bz = z - Math.cos(yaw) * 1.1;
      return [{ kind: 'box', x: bx, z: bz, hx: 2.1, hz: 0.2, yaw, y0: y - 1, y1: y + 2.8 }];
    }
    const r = id === 'tower' ? 1.4 : id === 'forge' ? 1.1 : 0.9;
    return [{ kind: 'cyl', x, z, r, y0: y - 1, y1: y + (id === 'tower' ? 8 : 2.2) }];
  }

  /** The prompt at whatever work you stand beside (or the banner at the centre), and doing it when `pressed`. */
  interact(pressed: boolean, key: string): string | null {
    if (!this.works.length || !this.host.canAct()) return null;
    const p = this.host.playerPos();
    let work: Work | null = null;
    let best = Infinity;
    for (const w of this.works) {
      const built = this.data.done.includes(w.def.id);
      // The walls are built from a stake by the gate; once they stand there is nothing to do there.
      const at = w.def.id === 'walls' ? this.wallStake() : w;
      if (w.def.id === 'walls' && built) continue;
      const d = Math.hypot(p.x - at.x, p.z - at.z) - (built ? SIZE[w.def.id] : 0);
      if (d < KEEP.reach && d < best) {
        best = d;
        work = w;
      }
    }
    if (!work) {
      if (Math.hypot(p.x - KEEP.x, p.z - KEEP.z) < 2.6) return this.status();
      return null;
    }
    const def = work.def, st = this.data;
    const icons = (mats: Record<string, number>): string[] => Object.entries(mats).map(([id, n]) => `${n}× ${ITEMS[id]?.icon ?? ''} ${t(ITEMS[id]?.name ?? id)}`);
    // Not built yet, or wrecked: pay to (re)build it.
    const repair = st.broken.includes(def.id);
    if (!st.done.includes(def.id) || repair) {
      const name = repair ? `${t('Repair')}: ${t(def.name)}` : t(def.name);
      const cost = repair ? `${repairCost(def)} ◆` : [`${def.cost.shards} ◆`, ...icons(def.cost.mats)].join(' · ');
      const short = workShortfall(def, this.host.shards(), (id) => this.host.count(id), repair);
      if (short) {
        const need = [short.shards ? `${short.shards} ◆` : '', ...Object.entries(short.mats).map(([id, n]) => `${n} ${t(ITEMS[id]?.name ?? id)}`)].filter(Boolean).join(', ');
        return `${def.icon} ${name} · ${cost} · ${t('still need')} ${need}`;
      }
      if (pressed) {
        if (!this.host.spend(repair ? repairCost(def) : def.cost.shards)) return null;
        if (repair) st.broken = st.broken.filter((b) => b !== def.id);
        else {
          for (const [id, n] of Object.entries(def.cost.mats)) this.host.remove(id, n);
          st.done.push(def.id);
          if (def.id === 'walls') {
            st.nextRaid = this.host.day() + RAID.every;
            this.host.banner(t('Your keep'), t(def.perk));
          } else this.host.toast(`${def.icon} ${t(def.name)} — ${t(def.perk)}`);
          this.host.xp(120);
        }
        this.host.sound('build');
        this.save();
        this.refresh();
        return null;
      }
      return `<b>[${key}]</b> ${def.icon} ${name} · ${cost}`;
    }
    // Standing: the daily works give something.
    const day = this.host.day();
    if (def.id === 'forge' || def.id === 'kennel') {
      if (!readyToday(st, def.id, day)) return `${def.icon} ${t(def.id === 'forge' ? 'The smith has nothing ready today' : 'The hounds have hunted today')} · ${t('come back tomorrow')}`;
      if (pressed) {
        st.used[def.id] = day;
        const [item, n, msg] = def.id === 'forge' ? ['vial', 2, 'The smith hands you ink vials'] as const : ['game-meat', 2, 'The hounds bring in game'] as const;
        this.host.add(item, n);
        this.host.toast(`${def.icon} ${t(msg)} (${n}× ${ITEMS[item].name})`);
        this.host.sound('coin');
        this.save();
        return null;
      }
      return `<b>[${key}]</b> ${def.icon} ${t(def.perk)}`;
    }
    return `${def.icon} ${t(def.perk)}`;
  }

  /** Where you stand to raise the walls: just outside, beside the gate. */
  private wallStake(): { x: number; z: number } {
    const a = KEEP.gateYaw + 0.32;
    return { x: KEEP.x + Math.sin(a) * (KEEP.radius + 2.5), z: KEEP.z + Math.cos(a) * (KEEP.radius + 2.5) };
  }

  /** The banner at the centre: how the keep stands. */
  private status(): string {
    const st = this.data;
    if (!working(st, 'walls')) return `🏰 ${t('The ruined keep')} · ${t('Rebuild it stone by stone')} · ${t('Raise the walls to house recruits')}`;
    const parts = [`🏰 ${t('Your keep')}`, `${st.done.length - st.broken.length}/${WORKS.length}`, `🛡️ ${this.recruits} ${t('recruits')}`];
    // Only the watchtower's lookout knows when the next band comes.
    if (working(st, 'tower')) {
      const d = st.nextRaid - this.host.day();
      parts.push(d <= 0 ? t('Raiders come today') : `${t('Next raid in')} ${d} ${t('days')}`);
    }
    if (st.held || st.fallen) parts.push(`⚔ ${st.held}–${st.fallen}`);
    return parts.join(' · ');
  }

  update(dt: number): void {
    this.t += dt;
    const st = this.data;
    const day = this.host.day();
    const p = this.host.playerPos();
    const inZone = this.works.length > 0 && this.host.zone() === KEEP.zone;
    const d = inZone ? Math.hypot(p.x - KEEP.x, p.z - KEEP.z) : Infinity;
    // Arriving: new recruits are announced once.
    const here = d < KEEP.near;
    if (here && !this.here && this.recruits > st.seen) {
      st.seen = this.recruits;
      this.host.toast(`🛡️ ${t('Freed townsfolk have come to live at your keep')} (${this.recruits})`);
      this.save();
    }
    this.here = here;
    // The lookout warns a day ahead.
    if (working(st, 'tower') && st.nextRaid - day === 1 && this.warned !== st.nextRaid) {
      this.warned = st.nextRaid;
      this.host.toast(`🗼 ${t('The lookout sees raiders on the road — they come tomorrow')}`);
    }
    if (this.raid) this.updateRaid(d);
    else if (raidDue(st, day) && this.host.raidsAllowed()) {
      if (inZone && here) this.startRaid();
      else if (day >= st.nextRaid + RAID.grace && d > KEEP.far) this.settleAway(day);
    }
    this.poseRecruits(p);
  }

  private fighting(e: Yaksha): boolean {
    return e.alive && !e.removed && e.state !== AIState.Yield;
  }

  private startRaid(): void {
    const size = raidSize(this.data);
    const raiders: Yaksha[] = [];
    // From the far side of the keep from the gate, spread across an arc.
    const base = KEEP.gateYaw + Math.PI + (this.data.held % 3 - 1) * 0.6;
    for (let i = 0; i < size; i++) {
      const a = base + (i / Math.max(1, size - 1) - 0.5) * 1.1;
      const r = RAID.from + (i % 2) * 4;
      const role = BAND[i % BAND.length] === 'captain' && size < 6 ? 'blade' : BAND[i % BAND.length];
      raiders.push(this.host.raider(KEEP.x + Math.sin(a) * r, KEEP.z + Math.cos(a) * r, role));
    }
    this.raid = { raiders, size };
    const n = this.recruits;
    if (n > 0) {
      const at = new THREE.Vector3(KEEP.x, this.host.groundAt(KEEP.x, KEEP.z), KEEP.z);
      const bar = workPos('barracks');
      this.host.muster(at, new THREE.Vector3(bar.x, 0, bar.z), n);
    }
    this.host.sound('horn');
    this.host.banner(t('Raiders are coming for your keep!'), `⚔ ${size} · 🛡️ ${n} ${t('recruits')}`);
  }

  private updateRaid(dist: number): void {
    const raid = this.raid!;
    if (!raid.raiders.some((e) => this.fighting(e))) {
      // Beaten off.
      settleRaid(this.data, this.host.day(), true);
      const pay = raidPay(raid.size, true);
      this.host.addShards(pay);
      this.host.xp(Math.round(RAID.xp * RAID.live));
      this.host.banner(t('The keep holds!'), `+${pay} ◆`);
      this.host.sound('build');
      this.endRaid(true);
      this.save();
      return;
    }
    // You left them to it: the keep fights on without you.
    if (dist > KEEP.far || !this.host.raidsAllowed()) {
      const day = this.host.day();
      this.endRaid(null);
      this.settleAway(day);
    }
  }

  /** End a live raid: send the recruits back and clear any raider still standing (when `won` is null, they melt away). */
  private endRaid(won: boolean | null): void {
    if (!this.raid) return;
    if (won === null) for (const e of this.raid.raiders) if (e.alive && !e.removed) this.host.despawn(e);
    this.host.standDown(won === true);
    this.raid = null;
  }

  /** A raid you were not there for. */
  private settleAway(day: number): void {
    const held = holdsAlone(this.data, this.host.saved());
    const size = raidSize(this.data);
    const r = settleRaid(this.data, day, held);
    if (r.held) {
      this.host.addShards(r.pay);
      this.host.xp(RAID.xp);
      this.host.toast(`⚔ ${t('Raiders struck your keep while you were away')} — ${t('Your recruits held off the raiders')} (${size}) · +${r.pay} ◆`);
    } else {
      this.host.toast(`⚔ ${t('Raiders struck your keep while you were away')} — ${t(r.wrecked ? 'The raiders wrecked a work at your keep — repair it for half its cost' : 'The keep has fallen')}`);
    }
    this.save();
    this.refresh();
  }

  /** Recruits at their posts when no raid is on: a couple on the walls, the rest about the yard. */
  private poseRecruits(p: THREE.Vector3): void {
    const f = this.figs;
    if (!f) return;
    const n = this.raid ? 0 : this.recruits;
    const far = Math.hypot(p.x - KEEP.x, p.z - KEEP.z) > 140;
    for (let i = 0; i < 8; i++) {
      if (i >= n || far) {
        f.hide(i);
        continue;
      }
      const tt = this.t + i * 1.9;
      let x: number, z: number, y: number, yaw: number, swing = 0;
      if (i < 2) {
        // Sentries pacing just inside the wall.
        const a = KEEP.gateYaw + Math.PI + (i ? 1 : -1) * (0.8 + Math.sin(tt * 0.12) * 0.5);
        x = KEEP.x + Math.sin(a) * (KEEP.radius - 1);
        z = KEEP.z + Math.cos(a) * (KEEP.radius - 1);
        yaw = a + (i ? 1 : -1) * Math.PI / 2 * Math.sign(Math.cos(tt * 0.12));
        swing = Math.sin(tt * 5) * 0.35;
      } else {
        const a = KEEP.gateYaw + (i / 8) * Math.PI * 2 + 0.3;
        const r = 3 + (i % 3) * 0.5;
        x = KEEP.x + Math.sin(a) * r;
        z = KEEP.z + Math.cos(a) * r;
        yaw = a + Math.PI + Math.sin(tt * 0.3) * 0.6;
      }
      y = this.host.groundAt(x, z);
      f.pose(i, { x, y, z, yaw, scale: 1, lower: this.lowers[i] ?? 0, swing, bend: 0, wave: false, t: tt });
    }
    f.commit();
  }

  // --- Visuals -------------------------------------------------------------------------------
  private buildRuin(id: WorkId): THREE.Group {
    const g = new THREE.Group();
    const stone = toon(0x8a8478), dark = toon(0x5e5a52), stake = toon(0x6a5034), rope = toon(0xd8c890);
    if (id === 'walls') {
      // Broken stubs of the old curtain wall, tumbled stones between them.
      for (let k = 1; k < 12; k++) {
        const a = KEEP.gateYaw + (k / 12) * Math.PI * 2;
        const h = 0.6 + ((k * 7) % 5) * 0.28;
        const m = new THREE.Mesh(new THREE.BoxGeometry(3.6 + (k % 3) * 0.6, h, 0.9), k % 2 ? stone : dark);
        m.position.set(Math.sin(a) * KEEP.radius, h / 2 - 0.1, Math.cos(a) * KEEP.radius);
        m.rotation.y = a + Math.PI / 2;
        m.castShadow = true;
        g.add(m);
        const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35), stone);
        r.position.set(Math.sin(a + 0.2) * (KEEP.radius + 1.2), 0.2, Math.cos(a + 0.2) * (KEEP.radius + 1.2));
        g.add(r);
      }
      // The builders' stake by the gate.
      const s = this.wallStake();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5), stake);
      post.position.set(s.x - KEEP.x, 0.75, s.z - KEEP.z);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.05), toon(0x8a6a44));
      sign.position.set(s.x - KEEP.x, 1.4, s.z - KEEP.z);
      g.add(post, sign);
      return g;
    }
    for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [1.8, 1.8], [-1.8, 1.8]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 5), stake);
      m.position.set(x, 0.55, z);
      g.add(m);
    }
    for (const [x, z, ry] of [[0, -1.8, 0], [1.8, 0, Math.PI / 2], [0, 1.8, 0], [-1.8, 0, Math.PI / 2]]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.03, 0.03), rope);
      r.position.set(x, 0.9, z);
      r.rotation.y = ry;
      g.add(r);
    }
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25 + (i % 3) * 0.1), i % 2 ? stone : dark);
      r.position.set(-0.8 + (i % 3) * 0.6, 0.18, -0.5 + Math.floor(i / 3) * 0.9);
      g.add(r);
    }
    const color = { walls: 0x8a8478, gate: 0x6a4a2a, tower: 0x3a5a8a, barracks: 0xb5121b, forge: 0xd06a20, kennel: 0x4a7a3a, stables: 0x8a5a2a }[id];
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), stake);
    post.position.set(-1.5, 0.7, 1.5);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.05), toon(color));
    sign.position.set(-1.5, 1.3, 1.5);
    g.add(post, sign);
    return g;
  }

  private buildWreck(): THREE.Group {
    const g = new THREE.Group();
    const soot = toon(0x2a2622), beam = toon(0x4a3424);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.2), beam);
      b.position.set(-0.6 + i * 0.4, 0.15 + i * 0.05, 0.4 - i * 0.3);
      b.rotation.set(0, i * 0.7, 0.25);
      g.add(b);
    }
    const s = new THREE.Mesh(new THREE.CircleGeometry(2, 10), soot);
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.04;
    g.add(s);
    g.visible = false;
    return g;
  }

  private buildDone(id: WorkId): THREE.Group {
    const g = new THREE.Group();
    const stone = toon(0x9a948a), dark = toon(0x6e6a62), wood = toon(0x6a4a2e), roof = toon(0x5a3a2a), thatch = toon(0xb89a5a), red = toon(0xb5121b);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
      return o;
    };
    if (id === 'walls') {
      for (let k = 1; k < 12; k++) {
        const a = KEEP.gateYaw + (k / 12) * Math.PI * 2;
        const x = Math.sin(a) * KEEP.radius, z = Math.cos(a) * KEEP.radius;
        add(new THREE.BoxGeometry(5.9, 3.4, 1), k % 2 ? stone : dark, x, 1.5, z).rotation.y = a + Math.PI / 2;
        // Crenellations along the top.
        for (const o of [-2, 0, 2]) add(new THREE.BoxGeometry(0.9, 0.6, 1.05), stone, x + Math.cos(a) * o, 3.5, z - Math.sin(a) * o).rotation.y = a + Math.PI / 2;
      }
    } else if (id === 'gate') {
      // Two stone towers either side of the gap, a timber lintel and the doors standing open.
      for (const k of [-1, 1]) {
        const x = k * 2.2;
        add(new THREE.CylinderGeometry(0.6, 0.7, 4.6, 8), stone, x, 2.3, 0);
        add(new THREE.ConeGeometry(0.8, 1, 8), roof, x, 5.1, 0);
        add(new THREE.BoxGeometry(1.4, 2.8, 0.12), wood, x * 0.75, 1.4, -0.9).rotation.y = k * 1.1;
      }
      add(new THREE.BoxGeometry(4.8, 0.4, 0.5), wood, 0, 4.1, 0);
      add(new THREE.PlaneGeometry(0.9, 1.3), toon(0xb5121b, { side: THREE.DoubleSide }), 0, 3.3, 0.3);
    } else if (id === 'tower') {
      add(new THREE.CylinderGeometry(1.3, 1.5, 7, 10), stone, 0, 3.5, 0);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        add(new THREE.BoxGeometry(0.5, 0.6, 0.4), stone, Math.sin(a) * 1.3, 7.3, Math.cos(a) * 1.3).rotation.y = a;
      }
      add(new THREE.BoxGeometry(0.06, 1.2, 0.8), red, 0, 8.4, 0);
      add(new THREE.CylinderGeometry(0.04, 0.04, 2, 5), wood, 0, 8, 0);
    } else if (id === 'barracks') {
      add(new THREE.BoxGeometry(5, 2.6, 3), toon(0xc8b898), 0, 1.3, 0);
      const r = add(new THREE.CylinderGeometry(0.01, 2.1, 5.2, 4, 1), roof, 0, 3.4, 0);
      r.rotation.set(0, Math.PI / 4, Math.PI / 2);
      r.scale.set(0.55, 1, 1.1);
      add(new THREE.BoxGeometry(0.8, 1.6, 0.06), wood, 0, 0.8, 1.52);
      for (const x of [-1.6, 1.6]) add(new THREE.BoxGeometry(0.6, 0.5, 0.06), toon(0x2a2a3a), x, 1.6, 1.52);
    } else if (id === 'forge') {
      for (const [x, z] of [[-1, -0.8], [1, -0.8], [1, 0.8], [-1, 0.8]]) add(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), wood, x, 1.1, z);
      add(new THREE.ConeGeometry(1.8, 0.9, 4), thatch, 0, 2.6, 0).rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(1, 0.9, 0.8), dark, -0.3, 0.45, -0.2);
      add(new THREE.BoxGeometry(0.7, 0.12, 0.6), toon(0xff7a20, { emissive: 0xff5a10 }), -0.3, 0.95, -0.2);
      add(new THREE.BoxGeometry(0.5, 0.35, 0.25), toon(0x3a3a3e), 0.7, 0.55, 0.3);
      add(new THREE.CylinderGeometry(0.15, 0.2, 0.4, 6), wood, 0.7, 0.2, 0.3);
    } else if (id === 'stables') {
      // An open-fronted timber shed: three stalls, a hay rack and a lean-to roof.
      add(new THREE.BoxGeometry(4.2, 2.4, 0.15), wood, 0, 1.2, -1.1);
      for (const x of [-2.05, -0.7, 0.7, 2.05]) add(new THREE.BoxGeometry(0.12, 1.5, 2.2), wood, x, 0.75, 0);
      for (const x of [-2.05, 2.05]) add(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 6), wood, x, 1.1, 1.05);
      add(new THREE.BoxGeometry(4.6, 0.1, 2.8), thatch, 0, 2.45, 0).rotation.x = -0.18;
      add(new THREE.BoxGeometry(3.6, 0.35, 0.3), toon(0xd8c070), 0, 1.3, -0.9);
      for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(0.8, 0.5, 0.6), toon(0xc8b060), 2.6 + i * 0.1, 0.25 + i * 0.5, 0.6 - i * 0.2);
    } else {
      // The kennel: a low timber house with a run fenced in front.
      add(new THREE.BoxGeometry(1.8, 1.1, 1.4), wood, 0, 0.55, -0.4);
      add(new THREE.ConeGeometry(1.4, 0.7, 4), roof, 0, 1.45, -0.4).rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(0.5, 0.6, 0.05), toon(0x1a1410), 0, 0.3, 0.31);
      for (const x of [-1.2, -0.4, 0.4, 1.2]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 5), wood, x, 0.4, 1.2);
      add(new THREE.BoxGeometry(2.5, 0.06, 0.06), wood, 0, 0.7, 1.2);
    }
    return g;
  }
}
