import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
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
  readonly sunDirection = new THREE.Vector3(-0.55, 0.32, 0.77).normalize();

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
    // Long flowing wind strokes across the sky.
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
      const g = new LineGeometry();
      g.setPositions(pts);
      const l = new Line2(g, this.lineMaterial);
      l.computeLineDistances();
      l.renderOrder = -90;
      l.frustumCulled = false;
      this.group.add(l);
    }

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
    sun.position.copy(this.sunDirection).multiplyScalar(1000);
    sun.lookAt(sun.position.clone().multiplyScalar(2));
    sun.rotateY(Math.PI);
    sun.renderOrder = -95;
    sun.frustumCulled = false;
    this.group.add(sun);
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
    const holder = new THREE.Group();
    for (const list of [pts, g2]) {
      const g = new LineGeometry();
      g.setPositions(list);
      const line = new Line2(g, this.lineMaterial);
      line.computeLineDistances();
      line.renderOrder = -90;
      line.frustumCulled = false;
      holder.add(line);
    }
    return holder;
  }

  update(camera: THREE.Camera, dt: number, width: number, height: number): void {
    this.group.position.copy(camera.position);
    this.lineMaterial.resolution.set(width, height);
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
