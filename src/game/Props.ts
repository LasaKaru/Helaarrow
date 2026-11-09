import * as THREE from 'three';
import { PROP, insideProps, lootFor, propKit, propLayout, type Place, type PropKind, type PropKit } from '../../shared/props';
import type { CityStyle } from '../../shared/terrain';
import type { Collider } from '../world/Colliders';
import type { Effects } from '../combat/Effects';
import { disposeGeometries } from '../render/dispose';
import { toon } from '../render/Materials';

export interface PropHost {
  readonly authority: boolean;
  groundAt(x: number, z: number): number;
  blocked(x: number, z: number): boolean;
  addCollider(c: Collider): void;
  removeCollider(c: Collider): void;
  /** Damage the Yakshas round a point (ink 1 sets them burning). */
  areaDamage(center: THREE.Vector3, radius: number, dmg: number, ink: number): void;
  stunNear(center: THREE.Vector3, radius: number, seconds: number): void;
  distract(center: THREE.Vector3, radius: number): number;
  reward(shards: number): void;
  herb(): void;
  readonly effects: Effects;
  sound(kind: 'burst' | 'bell' | 'smash' | 'buzz' | 'roll'): void;
  /** Tell the room this player set a prop off. */
  send(index: number): void;
}

interface Prop {
  kind: PropKind;
  group: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  colliders: Collider[];
  /** Seconds until it is put back (spent props), or until a bell can ring again. */
  down: number;
  /** A falling lantern or rolling logs: seconds into the motion. */
  anim: number;
  moving: THREE.Object3D | null;
  downhill: THREE.Vector3;
}

interface Burn {
  pos: THREE.Vector3;
  t: number;
  tick: number;
  kind: 'fire' | 'swarm';
  mesh: THREE.Mesh;
}

const DISC = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

/**
 * Props that answer back (Phase 10, X8): oil jars, lanterns, beehives,
 * bells, log stacks, crates and pots, dressed in each land's kit and set
 * round its squares, villages, camps, forts and slopes. An arrow or a blow
 * sets one off; the host applies what it does to the Yakshas and tells the
 * room, so everyone sees it go. Spent props come back after a while. The
 * city's enterable buildings hide a pot or a crate or two.
 */
export class Props {
  readonly group = new THREE.Group();
  private props: Prop[] = [];
  private burns: Burn[] = [];
  private kit: PropKit = propKit('tudor');
  private readonly fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  private readonly swarmMat = new THREE.MeshBasicMaterial({ color: 0x2a2a1a, transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });

  constructor(private readonly host: PropHost) {}

  /** Every prop (tests). */
  get list(): { kind: PropKind; pos: THREE.Vector3; spent: boolean }[] {
    return this.props.map((p) => ({ kind: p.kind, pos: p.pos, spent: p.down > 0 && p.kind !== 'bell' }));
  }

  /** Burning ground and swarms right now (tests). */
  get active(): { kind: 'fire' | 'swarm' }[] {
    return this.burns.map((b) => ({ kind: b.kind }));
  }

  /** Set the land's props round its places; `floor` is the height of the city's room floors. */
  load(style: CityStyle, places: Place[], seed: number, doors: { x: number; z: number; yaw: number; w?: number; d?: number }[] = [], floor = 0): void {
    this.clear();
    this.kit = propKit(style);
    for (const s of propLayout(places, seed)) {
      if (this.host.blocked(s.x, s.z)) continue;
      // Logs need a slope to roll down: find which way is down.
      let downhill = new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
      if (s.kind === 'logs') {
        let best = 0;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const drop = this.host.groundAt(s.x, s.z) - this.host.groundAt(s.x + Math.sin(a) * 6, s.z + Math.cos(a) * 6);
          if (drop > best) { best = drop; downhill = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); }
        }
        if (best < 0.8) continue;
      }
      this.props.push(this.build(s.kind, s.x, s.z, s.yaw, downhill));
    }
    // Inside the enterable buildings: pots and a crate in the free corners.
    for (const d of doors) {
      if (!d.w || !d.d) continue;
      const inX = -Math.sin(d.yaw), inZ = -Math.cos(d.yaw), rx = Math.cos(d.yaw), rz = -Math.sin(d.yaw);
      for (const f of insideProps(d.w, d.d)) {
        const x = d.x + inX * f.deep + rx * f.across, z = d.z + inZ * f.deep + rz * f.across;
        this.props.push(this.build(f.kind, x, z, d.yaw, new THREE.Vector3(), floor || undefined));
      }
    }
  }

  clear(): void {
    for (const p of this.props) {
      for (const c of p.colliders) this.host.removeCollider(c);
      this.group.remove(p.group);
      disposeGeometries(p.group);
    }
    this.props = [];
    for (const b of this.burns) this.group.remove(b.mesh);
    this.burns = [];
  }

  private build(kind: PropKind, x: number, z: number, yaw: number, downhill: THREE.Vector3, floor?: number): Prop {
    const g = new THREE.Group();
    const y = floor ?? this.host.groundAt(x, z);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    const k = this.kit;
    const wood = toon(k.wood), dark = toon(0x3a2a1e), glaze = toon(k.glaze), clay = toon(0x9a5a32);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, parent: THREE.Object3D = g): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const colliders: Collider[] = [];
    const cyl = (r: number, h: number, ox = 0, oz = 0): void => {
      colliders.push({ kind: 'cyl', x: x + ox, z: z + oz, r, y0: y - 1, y1: y + h });
    };
    let moving: THREE.Object3D | null = null;
    switch (kind) {
      case 'jar':
        add(new THREE.SphereGeometry(0.42, 12, 10), clay, 0, 0.5, 0).scale.set(1, 1.2, 1);
        add(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 10), clay, 0, 1.05, 0);
        add(new THREE.TorusGeometry(0.4, 0.035, 6, 16), dark, 0, 0.62, 0).rotation.x = Math.PI / 2;
        cyl(0.45, 1.1);
        break;
      case 'lantern': {
        add(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 6), dark, 0, 1.4, 0);
        add(new THREE.BoxGeometry(0.9, 0.06, 0.06), dark, 0.42, 2.75, 0);
        const l = new THREE.Group();
        l.position.set(0.8, 2.25, 0);
        const lightMat = new THREE.MeshBasicMaterial({ color: k.lanternColour });
        if (k.lantern === 'paper') add(new THREE.SphereGeometry(0.26, 12, 8), lightMat, 0, 0, 0, l).scale.y = 1.25;
        else if (k.lantern === 'stone') add(new THREE.BoxGeometry(0.34, 0.34, 0.34), lightMat, 0, 0, 0, l);
        else {
          add(new THREE.BoxGeometry(0.3, 0.42, 0.3), lightMat, 0, 0, 0, l);
          add(new THREE.ConeGeometry(0.24, 0.2, 4), k.lantern === 'brass' ? toon(0xc8a040) : dark, 0, 0.3, 0, l).rotation.y = Math.PI / 4;
        }
        add(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 3), dark, 0, 0.45, 0, l);
        g.add(l);
        moving = l;
        cyl(0.12, 2.8);
        break;
      }
      case 'hive':
        add(new THREE.CylinderGeometry(0.32, 0.36, 0.7, 10), wood, 0, 0.35, 0);
        add(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), toon(0xc8a050), 0, 0.68, 0).scale.y = 1.4;
        add(new THREE.CircleGeometry(0.06, 8), dark, 0, 0.95, 0.38);
        cyl(0.42, 1.4);
        break;
      case 'bell':
        for (const sx of [-0.7, 0.7]) add(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), wood, sx, 1.3, 0);
        add(new THREE.BoxGeometry(1.6, 0.14, 0.14), wood, 0, 2.55, 0);
        add(new THREE.CylinderGeometry(0.2, 0.36, 0.5, 12, 1, true), toon(0xb08a3a), 0, 2.15, 0);
        cyl(0.1, 2.6, Math.cos(yaw) * 0.7, -Math.sin(yaw) * 0.7);
        cyl(0.1, 2.6, -Math.cos(yaw) * 0.7, Math.sin(yaw) * 0.7);
        break;
      case 'logs': {
        // Turned so the logs lie across the slope, roped to a stake on the downhill side.
        g.rotation.y = Math.atan2(downhill.x, downhill.z);
        const pile = new THREE.Group();
        for (const [lx, ly] of [[-0.35, 0.22], [0.35, 0.22], [0, 0.6]]) add(new THREE.CylinderGeometry(0.22, 0.22, 2.6, 8).rotateZ(Math.PI / 2), wood, 0, ly, lx, pile);
        g.add(pile);
        add(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 5), dark, 0, 0.6, 0.75);
        moving = pile;
        cyl(0.9, 1);
        break;
      }
      case 'crate':
        add(new THREE.BoxGeometry(0.8, 0.8, 0.8), wood, 0, 0.4, 0);
        for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.84, 0.08, 0.1), dark, 0, 0.4 + s * 0.3, 0.41);
        cyl(0.5, 0.85);
        break;
      case 'pot':
        add(new THREE.SphereGeometry(0.32, 12, 10), glaze, 0, 0.36, 0).scale.set(1, 1.1, 1);
        add(new THREE.CylinderGeometry(0.15, 0.2, 0.14, 10), glaze, 0, 0.72, 0);
        cyl(0.34, 0.8);
        break;
    }
    for (const c of colliders) this.host.addCollider(c);
    this.group.add(g);
    return { kind, group: g, pos: new THREE.Vector3(x, y, z), yaw, colliders, down: 0, anim: -1, moving, downhill };
  }

  /** An arrow or blow landed here: the nearest prop within reach goes off. */
  hit(pos: THREE.Vector3): void {
    let best = -1, bd: number = PROP.hit;
    this.props.forEach((p, i) => {
      if (p.down > 0) return;
      // Lanterns hang high; compare against where the lantern is.
      const ty = p.kind === 'lantern' ? 2.25 : p.kind === 'bell' ? 2.1 : 0.5;
      const d = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z, (pos.y - (p.pos.y + ty)) * 0.5);
      if (d < bd + (p.kind === 'lantern' ? 0.6 : 0)) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return;
    this.trigger(best, true);
    this.host.send(best);
  }

  /** A partner set prop `i` off: everyone shows it, only the host deals the damage. */
  remote(i: number): void {
    this.trigger(i, false);
  }

  /**
   * Set prop `i` off. Only the host hurts Yakshas (and only once: a spent
   * prop ignores the echo); loot goes to whoever broke it.
   */
  private trigger(i: number, local: boolean): void {
    const host = this.host.authority;
    const p = this.props[i];
    if (!p || p.down > 0) return;
    const fx = this.host.effects;
    const at = p.pos.clone();
    switch (p.kind) {
      case 'jar':
        p.group.visible = false;
        fx.inkStar(at.clone().setY(at.y + 0.6), 1.1, 0x9a5a32);
        this.host.sound('burst');
        this.addBurn(at, 'fire', PROP.jar.radius);
        break;
      case 'lantern':
        p.anim = 0;
        this.host.sound('smash');
        break;
      case 'hive':
        fx.bubbleBurst(at.clone().setY(at.y + 0.9), 14, 0.6);
        this.host.sound('buzz');
        this.addBurn(at, 'swarm', PROP.hive.radius);
        break;
      case 'bell':
        this.host.sound('bell');
        fx.ring(at.clone().setY(at.y + 2.1), 1.5, 0xb08a3a, 0.6);
        if (host) this.host.distract(at, PROP.bell.radius);
        p.down = 20;
        return;
      case 'logs':
        p.anim = 0;
        this.host.sound('roll');
        if (host) {
          // They roll down the slope and crush what is in the way.
          for (let s = 2; s <= PROP.logs.roll; s += 3.3) this.host.areaDamage(at.clone().addScaledVector(p.downhill, s), PROP.logs.width, PROP.logs.dmg / 2, 9);
        }
        break;
      case 'crate': case 'pot': {
        p.group.visible = false;
        fx.inkStar(at.clone().setY(at.y + 0.4), 0.9, p.kind === 'pot' ? this.kit.glaze : this.kit.wood);
        this.host.sound('smash');
        if (local) {
          const loot = lootFor(i * 31 + Math.floor(at.x));
          this.host.reward(loot.shards);
          if (loot.herb) this.host.herb();
        }
        break;
      }
    }
    for (const c of p.colliders) this.host.removeCollider(c);
    p.down = PROP.respawn;
  }

  private addBurn(at: THREE.Vector3, kind: 'fire' | 'swarm', radius: number): void {
    const mesh = new THREE.Mesh(DISC, kind === 'fire' ? this.fireMat : this.swarmMat);
    mesh.position.copy(at).setY(at.y + 0.07);
    mesh.scale.setScalar(radius);
    mesh.renderOrder = 3;
    this.group.add(mesh);
    this.burns.push({ pos: at.clone(), t: 0, tick: 0, kind, mesh });
  }

  update(dt: number): void {
    const fx = this.host.effects;
    for (const p of this.props) {
      // A lantern falls and bursts where it lands; logs roll away down the slope.
      if (p.anim >= 0 && p.moving) {
        p.anim += dt;
        if (p.kind === 'lantern') {
          p.moving.position.y = Math.max(0.2, 2.25 - 9.8 * p.anim * p.anim * 0.5);
          if (p.moving.position.y <= 0.2) {
            p.anim = -1;
            p.moving.visible = false;
            const land = p.pos.clone().add(new THREE.Vector3(Math.cos(p.yaw) * 0.8, 0, -Math.sin(p.yaw) * 0.8));
            fx.inkStar(land.clone().setY(land.y + 0.3), 1, 0xff8a2a);
            this.host.sound('burst');
            if (this.host.authority) this.host.areaDamage(land, PROP.lantern.radius, PROP.lantern.dmg, 1);
            this.addBurn(land, 'fire', PROP.lantern.radius * 0.6);
          }
        } else {
          const s = Math.min(1, p.anim / 1.6);
          p.moving.position.z = s * PROP.logs.roll;
          p.moving.rotation.x = s * 12;
          if (s >= 1) {
            p.anim = -1;
            p.moving.visible = false;
          }
        }
      }
      if (p.down > 0) {
        p.down -= dt;
        if (p.down <= 0) this.restore(p);
      }
    }
    for (let i = this.burns.length - 1; i >= 0; i--) {
      const b = this.burns[i];
      b.t += dt;
      b.tick -= dt;
      const life = b.kind === 'fire' ? PROP.jar.burn : PROP.hive.time;
      if (b.kind === 'fire' && Math.random() < dt * 16) fx.ember(b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.2, (Math.random() - 0.5) * 3)));
      if (b.kind === 'swarm' && Math.random() < dt * 20) fx.confetti.spawn(b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 5)), new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2), 0.05, 0.6, 0x1a1a10, 0);
      if (this.host.authority && b.tick <= 0) {
        b.tick = b.kind === 'fire' ? PROP.jar.tick : PROP.hive.tick;
        if (b.kind === 'fire') this.host.areaDamage(b.pos, PROP.jar.radius, PROP.jar.dmg, 1);
        else {
          this.host.areaDamage(b.pos, PROP.hive.radius, PROP.hive.dmg, 0);
          this.host.stunNear(b.pos, PROP.hive.radius, PROP.hive.stun);
        }
      }
      if (b.t >= life) {
        this.group.remove(b.mesh);
        this.burns.splice(i, 1);
      }
    }
  }

  private restore(p: Prop): void {
    p.down = 0;
    if (p.kind === 'bell') return;
    p.group.visible = true;
    if (p.moving) {
      p.moving.visible = true;
      p.moving.position.set(p.kind === 'lantern' ? 0.8 : 0, p.kind === 'lantern' ? 2.25 : 0, 0);
      p.moving.rotation.set(0, 0, 0);
    }
    for (const c of p.colliders) this.host.addCollider(c);
  }
}
