import * as THREE from 'three';
import { EnemyKind } from '../../shared/rules';
import { FACTIONS, MERC_COMPANIES, ROLE_DEFS, WARBAND, factionName, warbandReward, warbandRoles, warbandSpots, type FactionId, type HumanRole, type WarbandSpot } from '../../shared/factions';
import type { ZoneId } from '../../shared/terrain';
import { AIState, type Yaksha } from '../ai/Yaksha';
import type { MapMarker } from '../ui/MapView';
import { disposeTree } from '../render/dispose';
import { toon } from '../render/Materials';

export interface WarbandHost {
  readonly authority: boolean;
  /** Free roaming in the campaign: no scene, no siege or Warden fight, no tutorial, no custom map. */
  active(): boolean;
  playerPositions(): THREE.Vector3[];
  players(): number;
  /** A sentry (patrols, must notice you before it hunts). */
  spawn(kind: EnemyKind, x: number, z: number): Yaksha | null;
  dress(e: Yaksha, f: FactionId, role: HumanRole): void;
  despawn(e: Yaksha): void;
  /** Buildings, water or cliffs at this spot. */
  blocked(x: number, z: number): boolean;
  groundAt(x: number, z: number): number;
  reward(xp: number, shards: number): void;
  banner(title: string, sub: string): void;
  sound(kind: 'scatter'): void;
}

interface Camp {
  spot: WarbandSpot;
  group: THREE.Group;
  flame: THREE.Mesh;
  /** Who is left of this band (put away and brought back out keeps the same people). */
  roles: HumanRole[];
  members: Yaksha[];
  /** Members removed without falling (they return with the band). */
  away: HumanRole[];
  /** How many it started with (the reward). */
  size: number;
  /** Seconds until the camp is pitched again after being scattered. */
  cooldown: number;
  seed: number;
}

const BANNER_GEO = new THREE.PlaneGeometry(0.9, 1.3);
const POLE_GEO = new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6);
const TENT_GEO = new THREE.ConeGeometry(1.5, 2.1, 4);
const LOG_GEO = new THREE.CylinderGeometry(0.11, 0.11, 1.2, 6).rotateZ(Math.PI / 2);
const FLAME_GEO = new THREE.ConeGeometry(0.32, 0.9, 7);
const STONE_GEO = new THREE.DodecahedronGeometry(0.2, 0);

/**
 * Warbands (Phase 10, X1): human factions camped beside the roads between the
 * villages. Each land has a few camps; when a player comes near, the host
 * brings out the band — sentries in the faction's clothes, some round the
 * fire, some walking the road. Scatter them all for shards and XP; the camp
 * stays cold for a while, then someone new moves in.
 */
export class Warbands {
  readonly group = new THREE.Group();
  private camps: Camp[] = [];
  private zone: ZoneId | null = null;
  private readonly flameMat = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85 });
  private readonly logMat = toon(0x4a3222);
  private readonly stoneMat = toon(0x6a6a66);
  private readonly poleMat = toon(0x3a2a1e);
  private time = 0;

  constructor(private readonly host: WarbandHost) {}

  load(zone: ZoneId, fortAt?: { x: number; z: number } | null): void {
    this.clear();
    this.zone = zone;
    for (const spot of warbandSpots(zone, (x, z) => this.host.blocked(x, z), fortAt)) this.camps.push(this.build(spot, zone));
  }

  clear(): void {
    for (const c of this.camps) {
      for (const e of c.members) if (e.alive) this.host.despawn(e);
      this.group.remove(c.group);
      disposeTree(c.group);
    }
    this.camps = [];
  }

  private build(spot: WarbandSpot, zone: ZoneId): Camp {
    const g = new THREE.Group();
    // Pitched just off the road, on the left of the direction it runs.
    const ox = Math.cos(spot.yaw) * 7, oz = -Math.sin(spot.yaw) * 7;
    const cx = spot.x + ox, cz = spot.z + oz;
    g.position.set(cx, this.host.groundAt(cx, cz), cz);
    const colour = spot.faction === 'mercs' ? MERC_COMPANIES[zone].colours[0] : FACTION_COLOUR[spot.faction];
    const tentMat = toon(new THREE.Color(colour).lerp(new THREE.Color(0xd8c8a8), 0.55).getHex());
    for (const [dx, dz, ry] of [[-3, 1.5, 0.3], [2.6, 2.4, -0.4]] as const) {
      const t = new THREE.Mesh(TENT_GEO, tentMat);
      t.position.set(dx, 1.05, dz);
      t.rotation.y = ry + Math.PI / 4;
      t.castShadow = true;
      g.add(t);
    }
    // The fire: a ring of stones, crossed logs and a flame that goes out when the band is gone.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const s = new THREE.Mesh(STONE_GEO, this.stoneMat);
      s.position.set(Math.sin(a) * 0.55, 0.1, Math.cos(a) * 0.55);
      g.add(s);
    }
    for (const ry of [0, Math.PI / 2]) {
      const l = new THREE.Mesh(LOG_GEO, this.logMat);
      l.position.y = 0.14;
      l.rotation.y = ry;
      g.add(l);
    }
    const flame = new THREE.Mesh(FLAME_GEO, this.flameMat);
    flame.position.y = 0.6;
    g.add(flame);
    // The faction's banner on a pole.
    const pole = new THREE.Mesh(POLE_GEO, this.poleMat);
    pole.position.set(-0.6, 1.6, -2.4);
    g.add(pole);
    const banner = new THREE.Mesh(BANNER_GEO, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide }));
    banner.position.set(-0.6 + 0.47, 2.55, -2.4);
    g.add(banner);
    this.group.add(g);
    const seed = zone * 7919 + this.camps.length * 104729 + Math.abs(Math.round(spot.x * 31 + spot.z * 17));
    return { spot, group: g, flame, roles: [], members: [], away: [], size: 0, cooldown: 0, seed };
  }

  update(dt: number): void {
    this.time += dt;
    for (const c of this.camps) {
      // The fire flickers while the camp is held, and is cold while it stands empty.
      c.flame.visible = c.cooldown <= 0;
      if (c.flame.visible) c.flame.scale.set(1, 0.85 + Math.sin(this.time * 9 + c.seed) * 0.15 + Math.sin(this.time * 23 + c.seed) * 0.06, 1);
    }
    if (!this.host.authority || this.zone === null) return;
    const players = this.host.playerPositions();
    const active = this.host.active();
    for (const c of this.camps) {
      if (c.cooldown > 0) {
        c.cooldown -= dt;
        continue;
      }
      const near = Math.min(...players.map((p) => Math.hypot(p.x - c.group.position.x, p.z - c.group.position.z)));
      if (!c.members.length) {
        if (active && near < WARBAND.near) this.bringOut(c);
        continue;
      }
      // Members something else took away (a scene, a cleared arena) come back later; only the fallen count.
      // Kneeling, running or fled counts as beaten (X3).
      const vanished = c.members.filter((e) => e.alive && e.removed && !e.fled);
      c.members = c.members.filter((e) => e.alive && !e.removed && !e.routed && e.state !== AIState.Yield);
      for (const e of vanished) c.away.push(roleOf(e));
      if (!c.members.length) {
        if (c.away.length) {
          c.roles = c.away;
          c.away = [];
        } else this.scattered(c);
        continue;
      }
      // Nobody near and nobody hunting: put the band away until someone comes back.
      if (near > WARBAND.far && c.members.every((e) => !e.aware)) {
        c.roles = [...c.members.map((e) => roleOf(e)), ...c.away];
        c.away = [];
        for (const e of c.members) this.host.despawn(e);
        c.members = [];
      }
    }
  }

  private bringOut(c: Camp): void {
    if (!c.roles.length) {
      c.roles = warbandRoles(c.spot.faction, c.seed + Math.floor(this.time), this.host.players());
      c.size = c.roles.length;
    }
    const base = c.group.position;
    const along = new THREE.Vector3(Math.sin(c.spot.yaw), 0, Math.cos(c.spot.yaw));
    c.roles.forEach((role, i) => {
      // Half sit round the fire; the rest walk the road there and back. Ranged roles keep back.
      const walker = i % 2 === 1 && role !== 'captain';
      const ring = ROLE_DEFS[role].kind === EnemyKind.Thrower ? 5.5 : 3.2;
      const a = (i / c.roles.length) * Math.PI * 2;
      const x = base.x + Math.sin(a) * ring, z = base.z + Math.cos(a) * ring;
      const e = this.host.spawn(ROLE_DEFS[role].kind, x, z);
      if (!e) return;
      this.host.dress(e, c.spot.faction, role);
      if (walker) {
        const span = 18 + (i % 3) * 6;
        e.route = [-1, 1].map((s) => new THREE.Vector3(c.spot.x + along.x * span * s, 0, c.spot.z + along.z * span * s));
        e.routeI = 0;
      }
      c.members.push(e);
    });
  }

  private scattered(c: Camp): void {
    const r = warbandReward(c.spot.faction, c.size);
    this.host.reward(r.xp, r.shards);
    this.host.banner(factionName(c.spot.faction, this.zone!), `The road is clear for now · +${r.shards} ◆ · +${r.xp} XP`);
    this.host.sound('scatter');
    c.cooldown = WARBAND.respawn;
    c.roles = [];
    c.size = 0;
  }

  /** The nearest camp still held from a point (X3: a prisoner gives it up). */
  nextCamp(from: THREE.Vector3): [number, number] | null {
    let best: Camp | null = null, bd = Infinity;
    for (const c of this.camps) {
      if (c.cooldown > 0) continue;
      const d = Math.hypot(c.group.position.x - from.x, c.group.position.z - from.z);
      if (d > 25 && d < bd) {
        bd = d;
        best = c;
      }
    }
    return best ? [Math.round(best.group.position.x), Math.round(best.group.position.z)] : null;
  }

  /** Camps on the map: red while a band holds them, blue while they stand empty. */
  markers(): MapMarker[] {
    if (this.zone === null) return [];
    return this.camps.map((c) => ({
      kind: c.cooldown > 0 ? 'camp-blue' : 'camp-red',
      x: c.group.position.x,
      z: c.group.position.z,
      label: factionName(c.spot.faction, this.zone!),
    }));
  }

  /** Which faction holds the nearest camp (for tests and the HUD). */
  get spots(): readonly WarbandSpot[] {
    return this.camps.map((c) => c.spot);
  }

  /** Live members of every band (tests). */
  get members(): Yaksha[] {
    return this.camps.flatMap((c) => c.members.filter((e) => e.alive));
  }
}

const FACTION_COLOUR: Record<FactionId, string> = {
  bandits: '#5a4a3a',
  redquill: '#b00d1e',
  mercs: '#2a4a8a',
  poachers: '#4a5a2a',
  guild: '#1e1e1e',
};

/** A member's role, from the code the enemy manager stored. */
function roleOf(e: Yaksha): HumanRole {
  const roles = Object.keys(ROLE_DEFS) as HumanRole[];
  return roles[(e.humanCode - 1) % 16] ?? 'blade';
}

/** For the codex: one line per faction. */
export function factionLore(f: FactionId): string {
  return FACTIONS[f].lore;
}
