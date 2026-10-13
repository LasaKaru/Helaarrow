import * as THREE from 'three';
import { toon } from '../render/Materials';
import { terrainHeight } from '../../shared/terrain';
import { rng, TAU } from '../core/math';

interface ParticleOpts {
  gravity: number;
  drag: number;
  bounce: number;
  /** 0 = constant scale, 1 = shrink to zero over life, 2 = grow then shrink. */
  scaleMode: 0 | 1 | 2;
  ground: boolean;
  billboard?: boolean;
}

/** Fixed-capacity instanced particle pool (one draw call per effect type). */
class Particles {
  readonly mesh: THREE.InstancedMesh;
  private readonly cap: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly rot: Float32Array;
  private readonly rotVel: Float32Array;
  private readonly size: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private next = 0;
  private alive = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, private readonly o: ParticleOpts) {
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.rot = new Float32Array(cap * 3);
    this.rotVel = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap);
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, this.m);
  }

  spawn(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, color: THREE.ColorRepresentation, spin = 6): void {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.rot.set([Math.random() * TAU, Math.random() * TAU, Math.random() * TAU], i * 3);
    this.rotVel.set([(Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin], i * 3);
    this.size[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.mesh.setColorAt(i, this.color.set(color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, camera: THREE.Camera): void {
    const o = this.o;
    let any = 0;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, this.m);
        continue;
      }
      any++;
      this.vel[k + 1] -= o.gravity * dt;
      const drag = Math.exp(-o.drag * dt);
      this.vel[k] *= drag; this.vel[k + 1] *= drag; this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      if (o.ground) {
        const gy = terrainHeight(this.pos[k], this.pos[k + 2]) + this.size[i] * 0.5;
        if (this.pos[k + 1] < gy) {
          this.pos[k + 1] = gy;
          this.vel[k + 1] = Math.abs(this.vel[k + 1]) * o.bounce;
          this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6;
          this.rotVel[k] *= 0.5; this.rotVel[k + 1] *= 0.5; this.rotVel[k + 2] *= 0.5;
        }
      }
      this.rot[k] += this.rotVel[k] * dt;
      this.rot[k + 1] += this.rotVel[k + 1] * dt;
      this.rot[k + 2] += this.rotVel[k + 2] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];
      let sc = this.size[i];
      if (o.scaleMode === 1) sc *= Math.min(1, (1 - t) * 3);
      else if (o.scaleMode === 2) sc *= t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8 * 0.9;
      if (o.billboard) {
        this.q.copy(camera.quaternion);
        this.e.set(0, 0, this.rot[k]);
        this.q.multiply(new THREE.Quaternion().setFromEuler(this.e));
      } else {
        this.e.set(this.rot[k], this.rot[k + 1], this.rot[k + 2]);
        this.q.setFromEuler(this.e);
      }
      this.m.compose(this.v.set(this.pos[k], this.pos[k + 1], this.pos[k + 2]), this.q, this.s.set(sc, sc, sc));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.alive = any;
    // Dead slots carry a zero-scale matrix, so drawing the whole pool is safe.
    this.mesh.count = any > 0 ? this.cap : 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  get active(): number {
    return this.alive;
  }
}

function starGeometry(points: number, inner: number, outer: number, jitter: number, seed: number): THREE.ShapeGeometry {
  const r = rng(seed);
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU;
    const rr = (i % 2 === 0 ? outer : inner) * (1 + (r() - 0.5) * jitter);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return new THREE.ShapeGeometry(s);
}

interface TimedMesh {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  kind: 'star' | 'beam' | 'ring' | 'flowers' | 'splat' | 'slash';
  size: number;
}

/**
 * All shape-based VFX from the reference: black spiky ink-star impacts,
 * confetti-cube loot bursts, grey death bubbles, ink shards for the crow
 * transformation, yellow spawn beams and shockwave rings.
 */
export class Effects {
  readonly group = new THREE.Group();
  readonly confetti: Particles;
  readonly bubbles: Particles;
  readonly shards: Particles;
  readonly embers: Particles;
  private readonly timed: TimedMesh[] = [];
  private readonly starGeos: THREE.ShapeGeometry[];
  private readonly starMat = new THREE.MeshBasicMaterial({ color: 0x0b0b0b, side: THREE.DoubleSide, depthTest: true });
  private readonly beamGeo = new THREE.CylinderGeometry(0.6, 0.6, 1, 12, 1, true);
  private readonly ringGeo = new THREE.RingGeometry(0.85, 1, 48);
  private readonly flowerGeo: THREE.ShapeGeometry;

  constructor() {
    this.starGeos = [0, 1, 2].map((i) => starGeometry(11 + i * 2, 0.32, 1, 0.6, 7 + i));
    this.flowerGeo = starGeometry(5, 0.42, 1, 0.1, 3);
    const cube = new THREE.BoxGeometry(1, 1, 1);
    this.confetti = new Particles(cube, new THREE.MeshToonMaterial({ color: 0xffffff }), 700, { gravity: 9, drag: 0.6, bounce: 0.35, scaleMode: 1, ground: true });
    this.bubbles = new Particles(new THREE.SphereGeometry(0.5, 10, 8), toon(0xbdbdbd), 400, { gravity: -1.6, drag: 1.4, bounce: 0, scaleMode: 2, ground: false });
    const shard = new THREE.BufferGeometry();
    shard.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, -0.12, -0.5, 0, 0.12, -0.5, 0, 0, 0.5, 0, 0.12, -0.5, 0, -0.12, -0.5, 0], 3));
    shard.computeVertexNormals();
    this.shards = new Particles(shard, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 400, { gravity: 4, drag: 1.2, bounce: 0.2, scaleMode: 1, ground: true });
    this.embers = new Particles(cube, new THREE.MeshBasicMaterial({ color: 0xffffff }), 400, { gravity: -3, drag: 1.5, bounce: 0, scaleMode: 1, ground: false });
    this.group.add(this.confetti.mesh, this.bubbles.mesh, this.shards.mesh, this.embers.mesh);
  }

  private addTimed(mesh: THREE.Mesh, life: number, kind: TimedMesh['kind'], size: number): void {
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.timed.push({ mesh, life, max: life, kind, size });
  }

  /** Black spiky ink star at an impact (ref 16–20 s). */
  inkStar(p: THREE.Vector3, size = 0.9, color?: THREE.ColorRepresentation): void {
    const geo = this.starGeos[Math.floor(Math.random() * this.starGeos.length)];
    const mat = color !== undefined ? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }) : this.starMat;
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(p);
    m.rotation.z = Math.random() * TAU;
    m.renderOrder = 5;
    this.addTimed(m, 0.32, 'star', size);
  }

  /** Confetti cube burst (kills / loot, ref 20–30 s). */
  confettiBurst(p: THREE.Vector3, count: number, colors: number[], power = 6): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.set((Math.random() - 0.5) * power, Math.random() * power * 1.1 + 2, (Math.random() - 0.5) * power);
      this.confetti.spawn(p, v, 0.12 + Math.random() * 0.22, 2.5 + Math.random() * 2, colors[i % colors.length], 10);
    }
  }

  /** Grey ink bubbles as a body dissolves. */
  bubbleBurst(p: THREE.Vector3, count: number, spread = 0.6): void {
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      q.set(p.x + (Math.random() - 0.5) * spread, p.y + Math.random() * spread * 2, p.z + (Math.random() - 0.5) * spread);
      v.set((Math.random() - 0.5) * 1.5, 1 + Math.random() * 2, (Math.random() - 0.5) * 1.5);
      this.bubbles.spawn(q, v, 0.08 + Math.random() * 0.3, 1.2 + Math.random() * 1.2, Math.random() < 0.7 ? 0xc8c8c8 : 0x8a8a8a);
    }
  }

  /** Black ink shard explosion (crow transformation, ref 41 s). */
  shardBurst(p: THREE.Vector3, count: number, power = 9, color: number = 0x0b0b0b): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const up = Math.random() * 0.9 + 0.1;
      v.set(Math.cos(a) * power * (0.4 + Math.random()), up * power, Math.sin(a) * power * (0.4 + Math.random()));
      this.shards.spawn(p, v, 0.12 + Math.random() * 0.3, 0.8 + Math.random() * 1.0, color, 14);
    }
  }

  /** Burning embers rising off a target (Crimson ink). */
  ember(p: THREE.Vector3): void {
    const v = new THREE.Vector3((Math.random() - 0.5) * 0.8, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8);
    this.embers.spawn(p, v, 0.06 + Math.random() * 0.08, 0.6 + Math.random() * 0.5, Math.random() < 0.5 ? 0xff3a1a : 0xffa21a, 8);
  }

  /** Yellow spawn beam (ref 13–16 s). */
  spawnBeam(p: THREE.Vector3, height = 40, life = 1.6, color: THREE.ColorRepresentation = 0xf2d22e): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(this.beamGeo, mat);
    m.position.set(p.x, p.y + height / 2, p.z);
    m.scale.set(1, height, 1);
    this.addTimed(m, life, 'beam', 1);
  }

  /** Dust puffs kicked up by feet, landings and wheels. */
  dust(p: THREE.Vector3, count: number, power = 1.5): void {
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      q.set(p.x + Math.cos(a) * 0.25, p.y + 0.1, p.z + Math.sin(a) * 0.25);
      v.set(Math.cos(a) * power, 0.4 + Math.random() * power * 0.6, Math.sin(a) * power);
      this.bubbles.spawn(q, v, 0.12 + Math.random() * 0.18, 0.5 + Math.random() * 0.5, Math.random() < 0.6 ? 0xd9d1bf : 0xbfb6a2);
    }
  }

  private splatTex: THREE.CanvasTexture | null = null;

  /** Ink splat decal on the ground where a Yaksha fell; fades out over a few seconds. */
  splat(p: THREE.Vector3, size: number, color: THREE.ColorRepresentation = 0x111111, life = 7): void {
    if (!this.splatTex) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(64, 64, 34, 0, TAU);
      g.fill();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + Math.random() * 0.3;
        const d = 34 + Math.random() * 24;
        g.beginPath();
        g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 4 + Math.random() * 9, 0, TAU);
        g.fill();
      }
      this.splatTex = new THREE.CanvasTexture(c);
    }
    const mat = new THREE.MeshBasicMaterial({ color, map: this.splatTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(this.splatGeo, mat);
    m.position.set(p.x, terrainHeight(p.x, p.z) + 0.06, p.z);
    m.rotation.set(-Math.PI / 2, 0, Math.random() * TAU);
    m.scale.setScalar(size);
    m.renderOrder = 2;
    this.addTimed(m, life, 'splat', size);
  }

  private readonly splatGeo = new THREE.PlaneGeometry(2, 2);

  /** Expanding ink ring on the ground (slams, explosions, transforms). */
  ring(p: THREE.Vector3, radius: number, color: THREE.ColorRepresentation = 0x111111, life = 0.45): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(p.x, terrainHeight(p.x, p.z) + 0.15, p.z);
    m.rotation.x = -Math.PI / 2;
    this.addTimed(m, life, 'ring', radius);
  }

  /** Brush-stroke arc for a weapon swing: a crescent of ink that flashes and fades. */
  slash(p: THREE.Vector3, yaw: number, reach: number, arcDeg: number, color: THREE.ColorRepresentation = 0x111111, height = 1.1, tilt = 0): void {
    const arc = Math.min(Math.PI * 2, ((arcDeg >= 180 ? 360 : arcDeg * 2) * Math.PI) / 180);
    const geo = new THREE.RingGeometry(Math.max(0.3, reach * 0.55), reach, 24, 1, -arc / 2, arc);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p.x, p.y + height, p.z);
    // Ring geometry lies in XY with the arc centred on +X: lay it flat, then turn +X to face `yaw`.
    m.rotation.set(-Math.PI / 2 + tilt, yaw - Math.PI / 2, 0, 'YXZ');
    this.addTimed(m, 0.2, 'slash', 1);
  }

  /** Field of Dream-ink star-flowers. Returns nothing; gameplay tracks the zone. */
  flowerField(p: THREE.Vector3, radius: number, life: number): void {
    const count = 34;
    const mat = new THREE.MeshToonMaterial({ color: 0x8f6bff, side: THREE.DoubleSide });
    const inst = new THREE.InstancedMesh(this.flowerGeo, mat, count);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * radius;
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      q.setFromEuler(new THREE.Euler(-Math.PI / 2 + (Math.random() - 0.5) * 0.6, Math.random() * TAU, 0));
      const s = 0.18 + Math.random() * 0.18;
      m4.compose(new THREE.Vector3(x - p.x, terrainHeight(x, z) + 0.25 + Math.random() * 0.4, z - p.z), q, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, new THREE.Color(Math.random() < 0.5 ? 0x5a3fd6 : 0x8f6bff));
    }
    const holder = inst as unknown as THREE.Mesh;
    holder.position.set(p.x, 0, p.z);
    this.addTimed(holder, life, 'flowers', 1);
  }

  update(dt: number, camera: THREE.Camera): void {
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      t.life -= dt;
      const k = 1 - t.life / t.max;
      if (t.kind === 'star') {
        t.mesh.quaternion.copy(camera.quaternion);
        t.mesh.rotateZ(i * 0.7);
        const s = k < 0.25 ? (k / 0.25) * 1.3 : 1.3 - (k - 0.25) * 1.6;
        t.mesh.scale.setScalar(Math.max(0.001, s * t.size));
      } else if (t.kind === 'beam') {
        const mat = t.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.85 * Math.sin(Math.min(1, k) * Math.PI);
        t.mesh.scale.x = t.mesh.scale.z = 0.4 + Math.sin(k * Math.PI) * 0.8;
      } else if (t.kind === 'ring') {
        const s = 0.2 + k * t.size;
        t.mesh.scale.setScalar(s);
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      } else if (t.kind === 'splat') {
        const grow = Math.min(1, (t.max - t.life) / 0.18);
        t.mesh.scale.setScalar(t.size * (0.4 + 0.6 * grow));
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, t.life / 2) * 0.85;
      } else if (t.kind === 'slash') {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
        t.mesh.scale.setScalar(0.85 + 0.25 * k);
      } else if (t.kind === 'flowers') {
        const grow = Math.min(1, k * t.max / 0.4);
        const shrink = Math.min(1, t.life / 0.6);
        t.mesh.scale.set(1, Math.min(grow, shrink), 1);
      }
      if (t.life <= 0) {
        this.group.remove(t.mesh);
        const mat = t.mesh.material as THREE.Material;
        if (mat !== this.starMat) mat.dispose();
        if (t.kind === 'flowers') (t.mesh as unknown as THREE.InstancedMesh).dispose();
        if (t.kind === 'slash') t.mesh.geometry.dispose();
        this.timed.splice(i, 1);
      }
    }
    this.confetti.update(dt, camera);
    this.bubbles.update(dt, camera);
    this.shards.update(dt, camera);
    this.embers.update(dt, camera);
  }
}
