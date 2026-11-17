import * as THREE from 'three';
import { wobble } from '../../shared/feel';
import { arrowGeometry } from '../characters/parts';
import { toon } from '../render/Materials';
import { terrainHeight } from '../../shared/terrain';
import { ARROW_GRAVITY, arrowSpeed, solveLaunchAngle } from '../../shared/rules';
import { inkById } from '../../shared/inks';
import type { ColliderGrid } from '../world/Colliders';
import { RICOCHET, reflect, ricochets } from '../../shared/trickshots';

const _qv = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _ax = new THREE.Vector3(), _tip = new THREE.Vector3();

export interface ArrowHitQuery {
  /** First enemy hit along p0→p1; returns null if none. */
  raycastEnemies(p0: THREE.Vector3, p1: THREE.Vector3, ignore: Set<number>): { id: number; t: number; head: boolean; root: THREE.Object3D } | null;
}

export interface ImpactInfo {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  ink: number;
  draw: number;
  perfect: boolean;
  enemyId: number | null;
  head: boolean;
  /** True for the local player's own arrows (they deal damage). */
  local: boolean;
  /** Hit stone/earth (not an enemy). */
  surface: boolean;
  pierced: boolean;
  /** Paint shot (crouch + Azure/Dream): paints the world instead of its usual effect. */
  paint: boolean;
  /** Trick shots (D3): the arrow glanced off stone first; how far it flew; its tag ('split'); which shot it was. */
  ricochet?: boolean;
  flight?: number;
  tag?: string;
  shot?: number;
}

const TRAIL_POINTS = 12;

interface Arrow {
  mesh: THREE.Mesh;
  trail: THREE.Mesh;
  trailPts: THREE.Vector3[];
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  ink: number;
  draw: number;
  perfect: boolean;
  local: boolean;
  /** Shooter id (remote arrows; Banner War hits). */
  owner: string;
  paint: boolean;
  life: number;
  stuck: boolean;
  stuckLife: number;
  /** Seconds since it stuck, and where it sits (parent space) for the quiver (P2). */
  quiverT: number;
  quiverPower: number;
  readonly basePos: THREE.Vector3;
  readonly baseQuat: THREE.Quaternion;
  pierce: number;
  hitIds: Set<number>;
  /** Trick shots (D3). */
  origin: THREE.Vector3;
  bounces: number;
  tag: string;
  shot: number;
  /** Removed (spent or stuck long enough). */
  gone: boolean;
}

/** A fired arrow, for the arrow cam to follow (L3). */
export interface ArrowHandle {
  /** The arrow's mesh (a gun's ball is the same mesh, shrunk). */
  readonly mesh: THREE.Mesh;
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly stuck: boolean;
  readonly gone: boolean;
  /** Trick tag ('split'), set by the shooter (D3). */
  tag: string;
}

/** Where an arrow will strike, if nothing moves (L3). */
export interface ArrowPrediction {
  pos: THREE.Vector3;
  enemyId: number | null;
  head: boolean;
  /** Flight time, seconds. */
  t: number;
}

/**
 * Real projectile arrows: gravity, swept collision against Yakshas, props
 * and terrain, ink-coloured ribbon trails, piercing and sticking
 * (README §7.1). Aim uses a low-arc launch solve so the crosshair is honest
 * at any range while arrows still fly ballistic paths.
 */
export class Arrows {
  readonly group = new THREE.Group();
  private readonly arrows: Arrow[] = [];
  private readonly geo = arrowGeometry();
  private readonly mat = toon(0x2a2420, { clean: true });
  private readonly trailMats = new Map<number, THREE.MeshBasicMaterial>();
  private readonly maxStuck = 60;
  /**
   * Spent arrows and trails kept for the next shot (K5): a volley used to
   * build a mesh and a trail buffer per arrow and free them a few seconds later.
   */
  private readonly spare: { mesh: THREE.Mesh; trail: THREE.Mesh; pts: THREE.Vector3[] }[] = [];
  /** Arrow bodies built so far (tests, diagnostics). */
  built = 0;

  constructor(
    private readonly colliders: () => ColliderGrid,
    private readonly query: ArrowHitQuery,
    private readonly onImpact: (i: ImpactInfo) => void,
  ) {}

  /** Velocity that carries an arrow from `origin` to `target`. */
  /** Banner War (README §14.9): archer hit test and the hit callback, set by the game. */
  static pvp: ((a: { local: boolean; owner: string }, p0: THREE.Vector3, p1: THREE.Vector3) => { t: number; head: boolean; id: string } | null) | null = null;
  static onPvp: (hit: { local: boolean; owner: string; ink: number; draw: number; perfect: boolean; head: boolean; id: string; pos: THREE.Vector3; dir: THREE.Vector3 }) => void = () => undefined;

  /** Hunting quarry (G12): hit test along a segment, and the hit callback, set by the game. Quarry never stops a paint shot. */
  static prey: ((p0: THREE.Vector3, p1: THREE.Vector3) => { t: number; head: boolean; root: THREE.Object3D; id: number } | null) | null = null;
  static onPrey: (hit: { local: boolean; id: number; head: boolean; draw: number; perfect: boolean; ink: number; pos: THREE.Vector3; dir: THREE.Vector3 }) => void = () => undefined;

  /** Contest marks (X10 tournament: boards, a running target, the popinjay): hit test along a segment, and the hit callback. */
  static marks: ((p0: THREE.Vector3, p1: THREE.Vector3) => { t: number; root: THREE.Object3D } | null) | null = null;
  static onMark: (hit: { local: boolean; pos: THREE.Vector3; root: THREE.Object3D }) => void = () => undefined;

  /** Weather wind pushing arrows in flight (m/s²). */
  static readonly wind = new THREE.Vector3();

  static aimVelocity(origin: THREE.Vector3, target: THREE.Vector3, draw: number, out = new THREE.Vector3()): THREE.Vector3 {
    const speed = arrowSpeed(draw);
    const dx = target.x - origin.x, dz = target.z - origin.z;
    const horiz = Math.hypot(dx, dz);
    const dy = target.y - origin.y;
    const angle = solveLaunchAngle(horiz, dy, speed, ARROW_GRAVITY);
    if (angle === null || horiz < 0.5) {
      return out.subVectors(target, origin).normalize().multiplyScalar(speed);
    }
    const c = Math.cos(angle);
    return out.set((dx / horiz) * c * speed, Math.sin(angle) * speed, (dz / horiz) * c * speed);
  }

  /** A glancing ricochet happened here (sparks and a ping, D3). */
  static onRicochet: (pos: THREE.Vector3, local: boolean) => void = () => undefined;
  private shots = 0;

  fire(origin: THREE.Vector3, vel: THREE.Vector3, ink: number, draw: number, perfect: boolean, local: boolean, paint = false, owner = '', tag = ''): ArrowHandle {
    let kit = this.spare.pop();
    if (!kit) {
      this.built++;
      const m = new THREE.Mesh(this.geo, this.mat);
      m.castShadow = true;
      kit = { mesh: m, trail: this.makeTrail(), pts: Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3()) };
    }
    const { mesh, trail, pts } = kit;
    mesh.visible = true;
    mesh.scale.set(1, 1, 1);
    mesh.quaternion.identity();
    mesh.position.copy(origin);
    trail.material = this.trailMat(ink);
    trail.visible = true;
    for (const q of pts) q.copy(origin);
    // A reused trail still holds its last arrow's ribbon until the next update writes it.
    const attr = trail.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, origin.x, origin.y, origin.z);
    attr.needsUpdate = true;
    this.group.add(mesh, trail);
    const arrow: Arrow = {
      mesh, trail, trailPts: pts, pos: origin.clone(), prev: origin.clone(), vel: vel.clone(), ink, draw, perfect, local, paint, owner,
      life: 6, stuck: false, stuckLife: 15, quiverT: -1, quiverPower: 1, basePos: new THREE.Vector3(), baseQuat: new THREE.Quaternion(), pierce: ink === 0 && (draw >= 0.999 || perfect) ? 1 : 0, hitIds: new Set(), gone: false,
      origin: origin.clone(), bounces: 0, tag, shot: ++this.shots,
    };
    this.arrows.push(arrow);
    return arrow;
  }

  /**
   * Fly an arrow ahead in thought, with the same gravity, wind and
   * collisions, and report what it would strike first (L3: the arrow cam
   * decides on release whether the shot is worth following).
   */
  predict(origin: THREE.Vector3, vel: THREE.Vector3, maxT = 4): ArrowPrediction | null {
    const p = origin.clone(), v = vel.clone(), prev = new THREE.Vector3(), q = new THREE.Vector3();
    const dt = 1 / 60;
    const none = new Set<number>();
    for (let t = 0; t < maxT; t += dt) {
      prev.copy(p);
      // Exact for a constant pull (release QA): half a step at the old velocity, half at the new.
      p.addScaledVector(v, dt * 0.5);
      v.y -= ARROW_GRAVITY * dt;
      v.addScaledVector(Arrows.wind, dt);
      p.addScaledVector(v, dt * 0.5);
      const hit = this.query.raycastEnemies(prev, p, none);
      if (hit) return { pos: prev.clone().lerp(p, hit.t), enemyId: hit.id, head: hit.head, t };
      const len = prev.distanceTo(p);
      const steps = Math.max(1, Math.ceil(len / 0.8));
      for (let s = 1; s <= steps; s++) {
        q.copy(prev).lerp(p, s / steps);
        if (this.colliders().pointInside(q)) return { pos: q.clone(), enemyId: null, head: false, t };
      }
      if (p.y < terrainHeight(p.x, p.z)) return { pos: p.clone(), enemyId: null, head: false, t };
    }
    return null;
  }

  private trailMat(ink: number): THREE.MeshBasicMaterial {
    let mat = this.trailMats.get(ink);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: inkById(ink).trail, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
      this.trailMats.set(ink, mat);
    }
    return mat;
  }

  private makeTrail(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.trailMat(0));
    m.frustumCulled = false;
    return m;
  }

  private readonly _seg = new THREE.Vector3();
  private readonly _side = new THREE.Vector3();
  private readonly _toCam = new THREE.Vector3();
  private readonly _p = new THREE.Vector3();

  update(dt: number, camera: THREE.Camera): void {
    let stuckCount = 0;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      if (a.stuck) {
        stuckCount++;
        a.stuckLife -= dt;
        // Fade the trail out once stuck.
        a.trail.visible = a.stuckLife > 14.6;
        if (a.stuckLife <= 0 || stuckCount > this.maxStuck) {
          this.remove(i);
          continue;
        }
        if (a.quiverT >= 0) this.quiver(a, dt);
        continue;
      }
      a.life -= dt;
      if (a.life <= 0) {
        this.remove(i);
        continue;
      }
      a.prev.copy(a.pos);
      // Half a step at the old velocity and half at the new: exact under gravity and wind, so an arrow lands in the
      // same place at 30, 60 or 144 frames a second (release QA), and where the aim solver expects it.
      a.pos.addScaledVector(a.vel, dt * 0.5);
      a.vel.y -= ARROW_GRAVITY * dt;
      a.vel.addScaledVector(Arrows.wind, dt);
      a.pos.addScaledVector(a.vel, dt * 0.5);
      this.collide(a);
      if (!a.stuck) {
        a.mesh.position.copy(a.pos);
        a.mesh.lookAt(this._p.copy(a.pos).add(a.vel));
      }
      this.updateTrail(a, camera);
    }
  }

  private collide(a: Arrow): void {
    const dir = this._seg.subVectors(a.pos, a.prev);
    const len = dir.length();
    if (len < 1e-6) return;
    // Rival archers (Banner War).
    if (Arrows.pvp && !a.paint) {
      const ph = Arrows.pvp(a, a.prev, a.pos);
      if (ph) {
        const p = a.prev.clone().lerp(a.pos, ph.t);
        Arrows.onPvp({ local: a.local, owner: a.owner, ink: a.ink, draw: a.draw, perfect: a.perfect, head: ph.head, id: ph.id, pos: p, dir: dir.clone().normalize() });
        a.life = 0;
        a.mesh.visible = false;
        return;
      }
    }
    // Enemies first (they stand in front of terrain).
    const hit = this.query.raycastEnemies(a.prev, a.pos, a.hitIds);
    const prey = Arrows.prey && !a.paint ? Arrows.prey(a.prev, a.pos) : null;
    if (prey && (!hit || prey.t < hit.t)) {
      const p = a.prev.clone().lerp(a.pos, prey.t);
      Arrows.onPrey({ local: a.local, id: prey.id, head: prey.head, draw: a.draw, perfect: a.perfect, ink: a.ink, pos: p, dir: dir.clone().normalize() });
      this.stick(a, p, prey.root);
      return;
    }
    const mark = Arrows.marks && !a.paint ? Arrows.marks(a.prev, a.pos) : null;
    if (mark && (!hit || mark.t < hit.t)) {
      const p = a.prev.clone().lerp(a.pos, mark.t);
      Arrows.onMark({ local: a.local, pos: p, root: mark.root });
      this.stick(a, p, mark.root);
      return;
    }
    if (hit) {
      const p = a.prev.clone().lerp(a.pos, hit.t);
      a.hitIds.add(hit.id);
      const pierced = a.pierce > 0;
      this.onImpact({
        pos: p, dir: dir.clone().normalize(), ink: a.ink, draw: a.draw, perfect: a.perfect,
        enemyId: hit.id, head: hit.head, local: a.local, surface: false, pierced, paint: a.paint,
        ricochet: a.bounces > 0, flight: p.distanceTo(a.origin), tag: a.tag, shot: a.shot,
      });
      if (pierced) {
        a.pierce--;
        a.vel.multiplyScalar(0.8);
        return;
      }
      this.stick(a, p, hit.root);
      return;
    }
    // Props: sample along the segment.
    const steps = Math.max(1, Math.ceil(len / 0.4));
    for (let s = 1; s <= steps; s++) {
      const p = this._p.copy(a.prev).lerp(a.pos, s / steps);
      if (this.colliders().pointInside(p)) {
        // A shallow, strong shot glances off instead of sticking (D3).
        const prev = s === 1 ? a.prev : this._q.copy(a.prev).lerp(a.pos, (s - 1) / steps);
        const n = this.normalAt(prev, p);
        const d = dir.clone().normalize();
        if (n && !a.paint && ricochets(d.dot(n), a.draw, a.bounces)) {
          const r = reflect(a.vel, n);
          a.vel.set(r.x, r.y, r.z).multiplyScalar(RICOCHET.keep);
          a.pos.copy(prev).addScaledVector(n, 0.08);
          a.bounces++;
          a.hitIds.clear();
          Arrows.onRicochet(a.pos.clone(), a.local);
          return;
        }
        this.impactSurface(a, p.clone(), d);
        return;
      }
    }
    // Terrain.
    if (a.pos.y < terrainHeight(a.pos.x, a.pos.z)) {
      let lo = 0, hi = 1;
      for (let k = 0; k < 10; k++) {
        const m = (lo + hi) / 2;
        const p = this._p.copy(a.prev).lerp(a.pos, m);
        if (p.y < terrainHeight(p.x, p.z)) hi = m; else lo = m;
      }
      const p = a.prev.clone().lerp(a.pos, hi);
      this.impactSurface(a, p, dir.clone().normalize());
    }
  }

  private readonly _q = new THREE.Vector3();

  /**
   * The face of a prop the arrow went into, from its last point outside
   * (`out`) and its first point inside (`inside`): the axis whose step
   * crossed the surface. Props are boxes, so this is exact for them.
   */
  private normalAt(out: THREE.Vector3, inside: THREE.Vector3): THREE.Vector3 | null {
    const c = this.colliders();
    const probe = this._p.clone();
    for (const axis of ['x', 'y', 'z'] as const) {
      probe.copy(inside);
      probe[axis] = out[axis];
      if (!c.pointInside(probe)) {
        const n = new THREE.Vector3();
        n[axis] = Math.sign(out[axis] - inside[axis]) || 1;
        return n;
      }
    }
    return null;
  }

  private impactSurface(a: Arrow, p: THREE.Vector3, dir: THREE.Vector3): void {
    this.onImpact({ pos: p, dir, ink: a.ink, draw: a.draw, perfect: a.perfect, enemyId: null, head: false, local: a.local, surface: true, pierced: false, paint: a.paint, flight: p.distanceTo(a.origin), tag: a.tag, shot: a.shot });
    this.stick(a, p, null);
  }

  private stick(a: Arrow, p: THREE.Vector3, parent: THREE.Object3D | null): void {
    a.stuck = true;
    // Bury the tip a little.
    const d = a.vel.clone().normalize();
    a.mesh.position.copy(p).addScaledVector(d, -0.55);
    a.mesh.lookAt(p.clone().add(d));
    if (parent) parent.attach(a.mesh);
    // It quivers where it struck, harder for a strong shot (P2).
    a.basePos.copy(a.mesh.position);
    a.baseQuat.copy(a.mesh.quaternion);
    a.quiverT = 0;
    a.quiverPower = 0.5 + a.draw * 0.5 + (a.perfect ? 0.3 : 0);
  }

  /** Swing the shaft about its buried tip, fading out. */
  private quiver(a: Arrow, dt: number): void {
    a.quiverT += dt;
    const ang = wobble(a.quiverT, a.quiverPower);
    if (a.quiverT > 0.8) {
      a.mesh.position.copy(a.basePos);
      a.mesh.quaternion.copy(a.baseQuat);
      a.quiverT = -1;
      return;
    }
    // Tip (0.55 ahead along the shaft) stays put; the tail swings.
    const len = 0.55;
    _qv.setFromAxisAngle(_ax.set(1, 0, 0), ang).premultiply(a.baseQuat);
    _qw.setFromAxisAngle(_ax.set(0, 1, 0), ang * 0.6);
    _qv.multiply(_qw);
    _tip.set(0, 0, len).applyQuaternion(a.baseQuat).add(a.basePos);
    a.mesh.quaternion.copy(_qv);
    a.mesh.position.copy(_tip).sub(_ax.set(0, 0, len).applyQuaternion(_qv));
  }

  private updateTrail(a: Arrow, camera: THREE.Camera): void {
    const pts = a.trailPts;
    for (let i = pts.length - 1; i > 0; i--) pts[i].copy(pts[i - 1]);
    pts[0].copy(a.pos);
    const attr = a.trail.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const n = pts[Math.min(i + 1, pts.length - 1)];
      this._seg.subVectors(p, n);
      if (this._seg.lengthSq() < 1e-8) this._seg.copy(a.vel);
      this._toCam.subVectors(camera.position, p);
      this._side.crossVectors(this._seg, this._toCam).normalize();
      const w = 0.045 * (1 - i / (pts.length - 1)) * (a.perfect ? 1.6 : 1);
      arr[i * 6] = p.x + this._side.x * w;
      arr[i * 6 + 1] = p.y + this._side.y * w;
      arr[i * 6 + 2] = p.z + this._side.z * w;
      arr[i * 6 + 3] = p.x - this._side.x * w;
      arr[i * 6 + 4] = p.y - this._side.y * w;
      arr[i * 6 + 5] = p.z - this._side.z * w;
    }
    attr.needsUpdate = true;
  }

  private remove(i: number): void {
    const a = this.arrows[i];
    a.gone = true;
    a.mesh.removeFromParent();
    a.trail.removeFromParent();
    if (this.spare.length < 96) this.spare.push({ mesh: a.mesh, trail: a.trail, pts: a.trailPts });
    else a.trail.geometry.dispose();
    this.arrows.splice(i, 1);
  }

  /** Arrows stuck in an enemy that is about to be removed. */
  detachFrom(root: THREE.Object3D): void {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      if (this.arrows[i].mesh.parent === root) this.remove(i);
    }
  }

  get count(): number {
    return this.arrows.length;
  }
}
