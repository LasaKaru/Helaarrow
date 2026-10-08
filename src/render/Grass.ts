import * as THREE from 'three';
import { TERRAIN_GLSL } from '../../shared/terrain';
import type { Palette } from './Palette';
import { rng } from '../core/math';

export const MAX_PUSHERS = 8;

interface LayerOptions {
  count: number;
  tile: number;
  inner: number;
  bladeHeight: number;
  bladeWidth: number;
  segments: number;
  seed: number;
}

const COMMON_GLSL = /* glsl */ `
${TERRAIN_GLSL}
uniform vec3 uCam;
uniform float uTile;
uniform float uInner;
uniform float uTime;
uniform float uWind;
uniform vec4 uPushers[${MAX_PUSHERS}];
vec2 wrapToCamera(vec2 offset) {
  vec2 rel = mod(offset - uCam.xz + uTile * 0.5, uTile) - uTile * 0.5;
  return uCam.xz + rel;
}
`;

/**
 * Infinite GPU grass. A fixed set of blade instances lives in a square tile
 * that wraps around the camera in the vertex shader, so the field never
 * needs CPU updates. Blades sit on the analytic terrain, sway with wind,
 * bend away from characters and fade at the tile edge (README §18.3).
 */
export class Grass {
  readonly group = new THREE.Group();
  readonly pushers: THREE.Vector4[] = Array.from({ length: MAX_PUSHERS }, () => new THREE.Vector4(0, -9999, 0, 0));
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly cam = new THREE.Vector3();

  constructor(private readonly palette: Palette, nearCount: number, farCount: number) {
    this.group.add(this.makeLayer({ count: nearCount, tile: 96, inner: 0, bladeHeight: 0.78, bladeWidth: 0.05, segments: 4, seed: 11 }));
    this.group.add(this.makeLayer({ count: farCount, tile: 300, inner: 38, bladeHeight: 0.85, bladeWidth: 0.11, segments: 2, seed: 23 }));
    this.group.add(this.makePetals(1600, 80, 37));
  }

  private bladeGeometry(segments: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const ts: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      positions.push(-0.5, 0, 0, 0.5, 0, 0);
      ts.push(t, t);
    }
    positions.push(0, 0, 0);
    ts.push(1);
    for (let i = 0; i < segments - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const last = (segments - 1) * 2;
    index.push(last, last + 1, segments * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
    g.setIndex(index);
    return g;
  }

  private makeLayer(o: LayerOptions): THREE.Mesh {
    const base = this.bladeGeometry(o.segments);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('aT', base.getAttribute('aT'));
    const r = rng(o.seed);
    const offsets = new Float32Array(o.count * 2);
    const rands = new Float32Array(o.count * 4);
    for (let i = 0; i < o.count; i++) {
      offsets[i * 2] = r() * o.tile;
      offsets[i * 2 + 1] = r() * o.tile;
      rands[i * 4] = r();
      rands[i * 4 + 1] = r();
      rands[i * 4 + 2] = r();
      rands[i * 4 + 3] = r();
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rands, 4));
    geo.instanceCount = o.count;

    const u = this.palette.uniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCam: { value: this.cam },
        uTile: { value: o.tile },
        uInner: { value: o.inner },
        uTime: u.uTime,
        uWind: u.uWind,
        uZone: u.uZone,
        uPushers: { value: this.pushers },
        uBladeH: { value: o.bladeHeight },
        uBladeW: { value: o.bladeWidth },
        uGrassBase: u.uGrassBase,
        uGrassTip: u.uGrassTip,
        uFog: u.uFog,
        uFogNear: u.uFogNear,
        uFogFar: u.uFogFar,
      },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        uniform float uBladeH, uBladeW;
        attribute vec2 aOffset;
        attribute vec4 aRand;
        attribute float aT;
        varying float vT;
        varying float vShade;
        varying float vFogDepth;
        void main() {
          vec2 wp = wrapToCamera(aOffset);
          float dist = length(wp - uCam.xz);
          float edgeFade = 1.0 - smoothstep(uTile * 0.3, uTile * 0.48, dist);
          float innerFade = uInner > 0.0 ? smoothstep(uInner * 0.75, uInner, dist) : 1.0;
          float keep = step(aRand.w, grassMask(wp));
          float h = uBladeH * (0.55 + aRand.x * 0.9) * edgeFade * innerFade * keep;

          float ground = terrainHeight(wp);
          float rot = aRand.y * 6.2831853;
          vec2 side = vec2(cos(rot), sin(rot));
          float t = aT;
          float width = uBladeW * (1.0 - t * 0.8) * (0.7 + aRand.z * 0.6);
          vec3 p = vec3(wp.x, ground, wp.y);
          p.xz += side * position.x * width;
          p.y += t * h;

          // Wind: two travelling waves plus per-blade phase.
          float gust = sin(uTime * 0.6 + wp.x * 0.018 + wp.y * 0.011) * 0.5 + 0.5;
          float w = sin(uTime * 1.9 + wp.x * 0.13 + wp.y * 0.07 + aRand.z * 6.28) * 0.5
                  + sin(uTime * 3.3 + wp.x * 0.31 - wp.y * 0.17) * 0.18;
          vec2 windDir = normalize(vec2(1.0, 0.35));
          vec2 b = windDir * (0.25 + gust * 0.35 + w * 0.3) * uWind;

          // Characters part the grass.
          for (int i = 0; i < ${MAX_PUSHERS}; i++) {
            vec4 pu = uPushers[i];
            vec2 d = wp - pu.xz;
            float dl = length(d);
            float f = (1.0 - smoothstep(pu.w * 0.3, pu.w, dl)) * step(abs(ground - pu.y), 3.0);
            b += (d / max(dl, 0.001)) * f * 1.4;
          }
          float tt = t * t;
          p.xz += b * tt * h;
          p.y -= min(length(b), 1.2) * tt * h * 0.45;

          vT = t;
          vShade = aRand.z;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGrassBase, uGrassTip, uFog;
        uniform float uFogNear, uFogFar;
        varying float vT;
        varying float vShade;
        varying float vFogDepth;
        void main() {
          vec3 c = mix(uGrassBase, uGrassTip, smoothstep(0.0, 1.0, vT)) * (0.82 + vShade * 0.36);
          // Strokes lighten with distance like an unfinished sketch.
          float sketch = smoothstep(18.0, 150.0, vFogDepth) * 0.72;
          float fog = max(smoothstep(uFogNear, uFogFar, vFogDepth), sketch);
          gl_FragColor = vec4(mix(c, uFog, fog), 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide,
    });
    this.materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  private makePetals(count: number, tile: number, seed: number): THREE.Mesh {
    // Five-point star petals: red/yellow in Bone, blue in Crimson,
    // violet star-flowers in Dream (reference 42–52 s).
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rr = i % 2 === 0 ? 0.075 : 0.032;
      const x = Math.sin(a) * rr, y = Math.cos(a) * rr;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    const base = new THREE.ShapeGeometry(shape);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    const r = rng(seed);
    const offsets = new Float32Array(count * 2);
    const rands = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offsets[i * 2] = r() * tile;
      offsets[i * 2 + 1] = r() * tile;
      for (let k = 0; k < 4; k++) rands[i * 4 + k] = r();
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rands, 4));
    geo.instanceCount = count;
    const u = this.palette.uniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uCam: { value: this.cam },
        uTile: { value: tile },
        uInner: { value: 0 },
        uTime: u.uTime,
        uWind: u.uWind,
        uZone: u.uZone,
        uPushers: { value: this.pushers },
        uPetalA: u.uPetalA,
        uPetalB: u.uPetalB,
        uFog: u.uFog,
        uFogNear: u.uFogNear,
        uFogFar: u.uFogFar,
      },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        attribute vec2 aOffset;
        attribute vec4 aRand;
        varying float vPick;
        varying float vFogDepth;
        void main() {
          vec2 wp = wrapToCamera(aOffset);
          float dist = length(wp - uCam.xz);
          float s = (1.0 - smoothstep(uTile * 0.3, uTile * 0.48, dist)) * (0.7 + aRand.x * 0.8);
          float ground = terrainHeight(wp);
          float yaw = aRand.y * 6.2831853 + uTime * 0.3 * (aRand.z - 0.5);
          float tilt = 1.1 + aRand.z * 0.4;
          vec3 lp = position * s;
          // Tilt the star so it faces mostly upward, then spin around Y.
          vec3 q = vec3(lp.x, lp.y * cos(tilt), lp.y * sin(tilt));
          vec3 p = vec3(q.x * cos(yaw) - q.z * sin(yaw), q.y, q.x * sin(yaw) + q.z * cos(yaw));
          float sway = sin(uTime * 2.0 + wp.x * 0.2 + aRand.w * 6.0) * 0.06 * uWind;
          p += vec3(wp.x + sway, ground + 0.25 + aRand.w * 0.6, wp.y);
          vPick = aRand.w;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uPetalA, uPetalB, uFog;
        uniform float uFogNear, uFogFar;
        varying float vPick;
        varying float vFogDepth;
        void main() {
          vec3 c = vPick > 0.55 ? uPetalA : uPetalB;
          float fog = smoothstep(uFogNear, uFogFar, vFogDepth);
          gl_FragColor = vec4(mix(c, uFog, fog), 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide,
    });
    this.materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Feed character positions (x, y, z, radius) that should part the grass. */
  setPushers(list: { x: number; y: number; z: number; r: number }[]): void {
    for (let i = 0; i < MAX_PUSHERS; i++) {
      const p = list[i];
      if (p) this.pushers[i].set(p.x, p.y, p.z, p.r);
      else this.pushers[i].set(0, -9999, 0, 0.0001);
    }
  }

  update(camera: THREE.Camera): void {
    this.cam.copy(camera.position);
  }
}
