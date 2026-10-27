import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Palette } from './Palette';
import { rng, TAU } from '../core/math';

/**
 * Paper sky: a flat gradient, outline-only ink clouds and the flat red sun
 * from the reference (README §2.3 items 3, §18.3).
 */
export class Sky {
  readonly group = new THREE.Group();
  readonly lineMaterial: LineMaterial;
  private readonly sunMat: THREE.MeshBasicMaterial;
  private readonly clouds: THREE.Object3D[] = [];
  private readonly ridgeLine: LineMaterial;
  private readonly birds: THREE.InstancedMesh;
  private readonly flocks: { centre: THREE.Vector3; radius: number; speed: number; phase: number; count: number; start: number }[] = [];
  private time = 0;
  readonly sunDirection = new THREE.Vector3(-0.55, 0.32, 0.77).normalize();
  /** The painted sun's usual place; setSun can move it for a while (Sri Pada's sunrise, I12). */
  private readonly baseSun = this.sunDirection.clone();
  private sunMesh!: THREE.Mesh;

  constructor(private readonly palette: Palette) {
    const u = palette.uniforms;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1500, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: { uSkyTop: u.uSkyTop, uSkyBottom: u.uSkyBottom },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSkyTop, uSkyBottom;
          varying vec3 vDir;
          void main() {
            float t = smoothstep(-0.05, 0.6, vDir.y);
            gl_FragColor = vec4(mix(uSkyBottom, uSkyTop, t), 1.0);
            #include <colorspace_fragment>
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
      }),
    );
    dome.renderOrder = -100;
    dome.frustumCulled = false;
    this.group.add(dome);

    this.lineMaterial = new LineMaterial({ color: 0x111111, linewidth: 2.2, worldUnits: false, transparent: true, opacity: 0.9 });
    this.lineMaterial.depthWrite = false;
    palette.bind(this.lineMaterial, 'line');

    const r = rng(1337);
    for (let i = 0; i < 11; i++) {
      const az = (i / 11) * TAU + r() * 0.4;
      const cloud = this.makeCloud(r, 160 + r() * 260, 40 + r() * 50);
      const dist = 880;
      cloud.position.set(Math.sin(az) * dist, 110 + r() * 200, Math.cos(az) * dist);
      cloud.rotation.y = Math.atan2(-cloud.position.x, -cloud.position.z);
      this.group.add(cloud);
      this.clouds.push(cloud);
    }
    // Long flowing wind strokes across the sky (one draw for all of them).
    const wind: number[][] = [];
    for (let i = 0; i < 5; i++) {
      const pts: number[] = [];
      const az0 = r() * TAU;
      const span = 0.9 + r() * 1.2;
      const h = 220 + r() * 220;
      for (let k = 0; k <= 48; k++) {
        const a = az0 + (k / 48) * span;
        const y = h + Math.sin(k * 0.35 + i) * 18 + Math.sin(k * 0.11) * 30;
        pts.push(Math.sin(a) * 950, y, Math.cos(a) * 950);
      }
      wind.push(pts);
    }
    this.group.add(strokes(wind, this.lineMaterial, -90));

    // Two layered distant ridges give the horizon depth (aerial perspective).
    this.ridgeLine = new LineMaterial({ color: 0x111111, linewidth: 1.3, worldUnits: false, transparent: true, opacity: 0.55 });
    this.ridgeLine.depthWrite = false;
    palette.bind(this.ridgeLine, 'line');
    this.addRidge(r, 1350, 70, 150, 0x8c968c, 0.62, -93);
    this.addRidge(r, 1200, 30, 90, 0x6e7a70, 0.45, -92);

    // Bird flocks: ink-stroke "V" shapes that flap and wheel slowly.
    const v = new THREE.BufferGeometry();
    v.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.15, -1.2, 0.35, -0.1, -1.2, 0.5, 0.05,
      0, 0, 0.15, 1.2, 0.5, 0.05, 1.2, 0.35, -0.1,
    ], 3));
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide, fog: false });
    palette.bind(birdMat, 'line');
    const total = 30;
    this.birds = new THREE.InstancedMesh(v, birdMat, total);
    this.birds.frustumCulled = false;
    this.birds.renderOrder = -80;
    let start = 0;
    for (let f = 0; f < 3; f++) {
      const count = 8 + f * 2;
      const a = r() * TAU;
      this.flocks.push({ centre: new THREE.Vector3(Math.sin(a) * 380, 90 + r() * 60, Math.cos(a) * 380), radius: 60 + r() * 60, speed: 0.05 + r() * 0.04, phase: r() * TAU, count, start });
      start += count;
    }
    this.group.add(this.birds);

    // The flat red sun with a slightly ragged ink-bleed edge.
    const sunGeo = new THREE.CircleGeometry(60, 48);
    const pos = sunGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 1; i < pos.count; i++) {
      const s = 1 + (r() - 0.5) * 0.035;
      pos.setXY(i, pos.getX(i) * s, pos.getY(i) * s);
    }
    this.sunMat = new THREE.MeshBasicMaterial({ color: 0xe8203a, transparent: true, depthWrite: false, fog: false });
    palette.bind(this.sunMat, 'sun');
    const sun = new THREE.Mesh(sunGeo, this.sunMat);
    sun.renderOrder = -95;
    sun.frustumCulled = false;
    this.group.add(sun);
    this.sunMesh = sun;
    this.placeSun();
  }

  /** Move the sun (and the light and shadows that follow sunDirection); null puts it back. */
  setSun(dir: THREE.Vector3 | null): void {
    this.sunDirection.copy(dir ?? this.baseSun).normalize();
    this.placeSun();
  }

  private placeSun(): void {
    const sun = this.sunMesh;
    sun.position.copy(this.sunDirection).multiplyScalar(1000);
    sun.lookAt(sun.position.clone().multiplyScalar(2));
    sun.rotateY(Math.PI);
  }

  private makeCloud(r: () => number, width: number, height: number): THREE.Object3D {
    // A lumpy cumulus outline from a noisy polar blob, squashed wide and
    // drawn as one open stroke (lines are never filled, ref 00–52 s).
    const pts: number[] = [];
    const n = 90;
    const p1 = r() * 6, p2 = r() * 6, p3 = r() * 6;
    const gap = 0.06 + r() * 0.1;
    for (let i = 0; i <= n * (1 - gap); i++) {
      const a = (i / n) * Math.PI * 2;
      const up = Math.max(0, Math.sin(a));
      // Bumpy top, flat-ish bottom.
      const bump = 1 + up * (0.35 * Math.abs(Math.sin(a * 3 + p1)) + 0.2 * Math.abs(Math.sin(a * 5 + p2)) + 0.12 * Math.sin(a * 9 + p3));
      const flat = a > Math.PI ? 0.35 : 1;
      const x = Math.cos(a) * (width / 2) * (1 + 0.08 * Math.sin(a * 2 + p2));
      const y = Math.sin(a) * (height / 2) * bump * flat;
      pts.push(x, y, 0);
    }
    // A small inner curl, like a quick pen flourish.
    const cx = (r() - 0.5) * width * 0.4, cy = height * 0.1;
    const g2: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 1.6;
      const rr = height * 0.18 * (1 - i / 40);
      g2.push(cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr, 0);
    }
    // Light hatching in the cloud's belly.
    const hatch: number[][] = [];
    const hatches = 3 + Math.floor(r() * 5);
    for (let i = 0; i < hatches; i++) {
      const x = (r() - 0.5) * width * 0.6;
      const y = -height * 0.1 + r() * height * 0.15;
      hatch.push([x, y, 0, x + 8, y + 6, 0]);
    }
    // One draw per cloud (G24): the outline, curl and hatching share a single segment list.
    const holder = new THREE.Group();
    holder.add(strokes([pts, g2, ...hatch], this.lineMaterial, -90));
    return holder;
  }

  private addRidge(r: () => number, radius: number, hMin: number, hMax: number, color: number, haze: number, order: number): void {
    const n = 180;
    const pos: number[] = [];
    const idx: number[] = [];
    const top: number[] = [];
    const p1 = r() * 10, p2 = r() * 10, p3 = r() * 10;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      // Layered sines make rolling ranges with occasional sharp peaks.
      const k = 0.5 + 0.25 * Math.sin(a * 3 + p1) + 0.15 * Math.sin(a * 7 + p2) + 0.1 * Math.abs(Math.sin(a * 17 + p3));
      const h = hMin + (hMax - hMin) * k;
      const x = Math.sin(a) * radius, z = Math.cos(a) * radius;
      pos.push(x, -120, z, x, h - 40, z);
      top.push(x, h - 40, z);
      if (i < n) {
        const b = i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false, depthWrite: false });
    this.palette.blend(mat, color, 'skyBottom', haze);
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    const lg = new LineGeometry();
    lg.setPositions(top);
    const line = new Line2(lg, this.ridgeLine);
    line.computeLineDistances();
    line.renderOrder = order;
    line.frustumCulled = false;
    this.group.add(line);
  }

  private readonly _m = new THREE.Matrix4();
  private readonly _q = new THREE.Quaternion();
  private readonly _p = new THREE.Vector3();
  private readonly _s = new THREE.Vector3();

  update(camera: THREE.Camera, dt: number, width: number, height: number): void {
    this.group.position.copy(camera.position);
    this.lineMaterial.resolution.set(width, height);
    this.ridgeLine.resolution.set(width, height);
    this.time += dt;
    for (const f of this.flocks) {
      const t = this.time * f.speed + f.phase;
      const heading = t + Math.PI / 2;
      for (let i = 0; i < f.count; i++) {
        // V formation trailing behind the leader.
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        const back = row * 6, lateral = side * row * 5;
        const cx = f.centre.x + Math.cos(t) * f.radius, cz = f.centre.z + Math.sin(t) * f.radius;
        const fx = Math.cos(heading), fz = Math.sin(heading);
        this._p.set(cx - fx * back - fz * lateral, f.centre.y + Math.sin(this.time * 0.7 + i) * 2, cz - fz * back + fx * lateral);
        this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -heading + Math.PI / 2);
        const flap = 0.4 + Math.abs(Math.sin(this.time * 6 + i * 0.7)) * 1.2;
        this._s.set(2.2, 2.2 * flap, 2.2);
        this._m.compose(this._p, this._q, this._s);
        this.birds.setMatrixAt(f.start + i, this._m);
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;
    this.sunMat.opacity = this.palette.scalars.sunOpacity;
    this.sunMat.visible = this.sunMat.opacity > 0.01;
    // Slow drift.
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const a = Math.atan2(c.position.x, c.position.z) + dt * 0.004 * (1 + (i % 3) * 0.3);
      const d = Math.hypot(c.position.x, c.position.z);
      c.position.x = Math.sin(a) * d;
      c.position.z = Math.cos(a) * d;
      c.rotation.y = Math.atan2(-c.position.x, -c.position.z);
    }
  }
}

/** Polylines as one fat-line segment list: a single draw call however many strokes (G24). */
function strokes(lines: number[][], mat: LineMaterial, order: number): LineSegments2 {
  const seg: number[] = [];
  for (const p of lines) {
    for (let i = 0; i + 5 < p.length; i += 3) seg.push(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
  }
  const l = new LineSegments2(new LineSegmentsGeometry().setPositions(seg), mat);
  l.renderOrder = order;
  l.frustumCulled = false;
  return l;
}
