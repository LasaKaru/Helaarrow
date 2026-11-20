import * as THREE from 'three';
import { lookUniforms } from './Materials';
import { TERRAIN_GLSL, terrainHeight } from '../../shared/terrain';
import type { Palette } from './Palette';
import { rng } from '../core/math';
import { GROUND_DETAIL, WEAR_CELL, WEAR_SIZE, WearMap, decalMix, type GroundDetail } from '../../shared/ground';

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
uniform sampler2D uWear;
uniform float uWearSpan;
/** Trample (r) and path wear (g) under a point (I10). */
vec2 wearAt(vec2 wp) { return texture2D(uWear, wp / uWearSpan + 0.5).rg; }
uniform float uClump;
float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), u.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), u.x), u.y);
}
/** The scroll coloured in (Ink look): grass grows in patches, and in tufts within them, with open ground between. 1 = keep. */
float clumpKeep(vec2 wp, float r) {
  if (uClump < 0.001) return 1.0;
  float grove = smoothstep(0.42, 0.62, gN(wp * 0.075) * 0.75 + gN(wp * 0.21) * 0.25);
  float tuft = smoothstep(0.5, 0.7, gN(wp * 0.85 + 17.0));
  float density = grove * (0.25 + 0.75 * tuft);
  return mix(1.0, step(r, density), uClump);
}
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
 *
 * I10: footsteps press the grass flat for a while and wear paths where
 * people walk often (a wear map sampled by every layer), and two more
 * layers dress the ground: pebbles (more where grass is thin or worn) and
 * clumps of wildflowers in the land's colours.
 */
export class Grass {
  readonly group = new THREE.Group();
  readonly pushers: THREE.Vector4[] = Array.from({ length: MAX_PUSHERS }, () => new THREE.Vector4(0, -9999, 0, 0));
  /** Trampled grass and worn paths (I10). */
  readonly wear = new WearMap();
  private readonly wearTex: THREE.DataTexture;
  private wearUpload = 0;
  private wearDecay = 0;
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly cam = new THREE.Vector3();

  constructor(private readonly palette: Palette, nearCount: number, farCount: number, private readonly detail: GroundDetail = GROUND_DETAIL.medium) {
    this.wearTex = new THREE.DataTexture(this.wear.data, WEAR_SIZE, WEAR_SIZE, THREE.RGFormat, THREE.UnsignedByteType);
    this.wearTex.magFilter = THREE.LinearFilter;
    this.wearTex.minFilter = THREE.LinearFilter;
    this.wearTex.needsUpdate = true;
    this.group.add(this.makeLayer({ count: nearCount, tile: 96, inner: 0, bladeHeight: 0.78, bladeWidth: 0.05, segments: 4, seed: 11 }));
    this.group.add(this.makeLayer({ count: farCount, tile: 300, inner: 38, bladeHeight: 0.85, bladeWidth: 0.11, segments: 2, seed: 23 }));
    // Dense, short grass right around the player, thinning out by ~13 m (P4).
    if (detail.close > 0) this.group.add(this.makeLayer({ count: detail.close, tile: 28, inner: 0, bladeHeight: 0.6, bladeWidth: 0.045, segments: 3, seed: 61 }));
    this.group.add(this.makePetals(1600, 80, 37));
    if (detail.decals > 0) this.group.add(this.makeDecals(detail.decals, 64, 71));
    if (detail.pebbles > 0) this.group.add(this.makePebbles(detail.pebbles, 56, 41));
    if (detail.flowers > 0) this.group.add(this.makeFlowers(detail.flowers, 72, 53));
  }

  /** Uniforms every ground layer shares: the camera, wind, pushers and the wear map. */
  private shared(tile: number, inner = 0): Record<string, THREE.IUniform> {
    const u = this.palette.uniforms;
    return {
      uCam: { value: this.cam },
      uTile: { value: tile },
      uInner: { value: inner },
      uTime: u.uTime,
      uWind: u.uWind,
      uZone: u.uZone,
      uPushers: { value: this.pushers },
      uWear: { value: this.wearTex },
      uWearSpan: { value: WEAR_CELL * WEAR_SIZE },
      uClump: lookUniforms.clump,
      uFog: u.uFog,
      uFogNear: u.uFogNear,
      uFogFar: u.uFogFar,
    };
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
        ...this.shared(o.tile, o.inner),
        uBladeH: { value: o.bladeHeight },
        uLowCam: this.lowCam,
        uBladeW: { value: o.bladeWidth },
        uGrassBase: u.uGrassBase,
        uGrassTip: u.uGrassTip,
        // The Living World (R1): blades take the land's real grass colour, and stop fading like a sketch.
        uLookGround: lookUniforms.ground,
        uLookGrass: lookUniforms.grass,
      },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        uniform float uBladeH, uBladeW, uLowCam;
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
          // Nothing right at the lens: blades beside a low (first-person) camera fade away.
          edgeFade *= mix(1.0, smoothstep(0.7, 1.9, dist), uLowCam);
          float innerFade = uInner > 0.0 ? smoothstep(uInner * 0.75, uInner, dist) : 1.0;
          float keep = step(aRand.w, grassMask(wp)) * clumpKeep(wp, fract(aRand.w * 7.31 + aRand.x));
          // Worn paths (I10): most blades gone, the rest shorter.
          vec2 wr = wearAt(wp);
          keep *= step(wr.g * 0.92, fract(aRand.w * 13.7));
          float h = uBladeH * (0.55 + aRand.x * 0.9) * edgeFade * innerFade * keep * (1.0 - wr.g * 0.45);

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
          // Trampled (I10): pressed flat in a random lean until it springs back.
          float lean = aRand.y * 9.0;
          b += vec2(cos(lean), sin(lean)) * wr.r * 1.6;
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
        uniform vec3 uGrassBase, uGrassTip, uFog, uLookGrass;
        uniform float uFogNear, uFogFar, uLookGround, uClump;
        varying float vT;
        varying float vShade;
        varying float vFogDepth;
        void main() {
          vec3 c = mix(uGrassBase, uGrassTip, smoothstep(0.0, 1.0, vT)) * (0.82 + vShade * 0.36);
          // Real grass (R1): darker at the root, sunlit at the tip.
          vec3 real = uLookGrass * mix(0.5, 1.1, smoothstep(0.0, 1.0, vT)) * (0.8 + vShade * 0.4);
          c = mix(c, real, uLookGround);
          // Strokes lighten with distance like an unfinished sketch (not in the Living World).
          float sketch = smoothstep(18.0, 150.0, vFogDepth) * 0.72 * (1.0 - uLookGround);
          // Coloured-in lands (clumped grass): far strokes give way to the wash, like a painter leaving the distance loose.
          sketch = max(sketch, smoothstep(35.0, 110.0, vFogDepth) * uClump);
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
        ...this.shared(tile),
        uPetalA: u.uPetalA,
        uPetalB: u.uPetalB,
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
          vec2 wr = wearAt(wp);
          float s = (1.0 - smoothstep(uTile * 0.3, uTile * 0.48, dist)) * (0.7 + aRand.x * 0.8) * (1.0 - smoothstep(0.2, 0.6, max(wr.r, wr.g)));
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

  /**
   * Ground decals (P4): moss patches, cracks in dry earth and ink stains,
   * lying on the terrain around the camera. Each land has its own mix.
   */
  private makeDecals(count: number, tile: number, seed: number): THREE.Mesh {
    const base = new THREE.PlaneGeometry(2, 2, 4, 4).rotateX(-Math.PI / 2);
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
    const mixes = Array.from({ length: 15 }, (_, z) => new THREE.Vector3(...decalMix(z)));
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.shared(tile), uDecalMix: { value: mixes }, uGrassBase: this.palette.uniforms.uGrassBase },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        uniform vec3 uDecalMix[15];
        attribute vec2 aOffset;
        attribute vec4 aRand;
        varying vec2 vLocal;
        varying float vType, vFade, vSeed, vFogDepth;
        void main() {
          vec2 wp = wrapToCamera(aOffset);
          float dist = length(wp - uCam.xz);
          vec3 m = uDecalMix[int(clamp(uZone, 0.0, 14.0) + 0.5)];
          float type = aRand.w < m.x ? 0.0 : (aRand.w < m.x + m.y ? 1.0 : 2.0);
          // Cracks only in bare ground, moss and ink anywhere.
          float keep = type > 0.5 && type < 1.5 ? step(grassMask(wp), 0.55) : 1.0;
          float size = mix(0.45, 1.5, aRand.x) * (type > 0.5 && type < 1.5 ? 1.35 : 1.0) * keep;
          float yaw = aRand.y * 6.2831853;
          vec2 lp = vec2(position.x * cos(yaw) - position.z * sin(yaw), position.x * sin(yaw) + position.z * cos(yaw)) * size;
          vec2 vp = wp + lp;
          vec3 p = vec3(vp.x, terrainHeight(vp) + 0.035, vp.y);
          vLocal = position.xz;
          vType = type;
          vFade = 1.0 - smoothstep(uTile * 0.3, uTile * 0.48, dist);
          vSeed = aRand.z;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGrassBase, uFog;
        uniform float uFogNear, uFogFar;
        varying vec2 vLocal;
        varying float vType, vFade, vSeed, vFogDepth;
        float dh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float dn(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(dh(i), dh(i + vec2(1.0, 0.0)), u.x), mix(dh(i + vec2(0.0, 1.0)), dh(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main() {
          vec2 uv = vLocal;
          float r = length(uv);
          vec3 c;
          float a;
          if (vType < 0.5) {
            // Moss: a soft, ragged cushion with lighter specks.
            float n = dn(uv * 2.5 + vSeed * 17.0) * 0.65 + dn(uv * 6.0 + vSeed * 5.0) * 0.35;
            a = smoothstep(0.85, 0.55, r + (n - 0.5) * 0.7) * 0.8;
            vec3 moss = mix(vec3(0.24, 0.36, 0.14), uGrassBase * 0.8, 0.35);
            c = mix(moss * 0.75, moss * 1.2, dn(uv * 14.0 + vSeed * 31.0));
          } else if (vType < 1.5) {
            // Cracks: thin branching dark lines through dry ground.
            vec2 q = uv * 3.0 + vSeed * 13.0;
            float n1 = abs(dn(q) - 0.5), n2 = abs(dn(q * 2.1 + 5.0) - 0.5);
            float line = 1.0 - smoothstep(0.0, 0.03, min(n1, n2 * 1.4));
            a = line * smoothstep(1.0, 0.35, r) * 0.65;
            c = vec3(0.16, 0.13, 0.11);
          } else {
            // Ink stain: a blot with a few spattered drops.
            float n = dn(uv * 3.0 + vSeed * 23.0);
            float blob = smoothstep(0.6, 0.47, r + (n - 0.5) * 0.5);
            vec2 g = uv * 5.0 + vSeed * 7.0;
            vec2 cell = floor(g);
            float drop = step(0.8, dh(cell)) * smoothstep(0.22, 0.12, length(fract(g) - 0.5)) * smoothstep(1.0, 0.5, r);
            a = max(blob, drop) * 0.78;
            c = vec3(0.07, 0.065, 0.08);
          }
          a *= vFade;
          if (a < 0.02) discard;
          float sketch = smoothstep(14.0, 60.0, vFogDepth) * 0.6;
          float fog = max(smoothstep(uFogNear, uFogFar, vFogDepth), sketch);
          gl_FragColor = vec4(mix(c, uFog, fog), a * (1.0 - fog * 0.6));
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    base.dispose();
    this.materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Pebbles and loose stones (I10): squat rocks, more where grass is thin or worn. */
  private makePebbles(count: number, tile: number, seed: number): THREE.Mesh {
    const base = new THREE.IcosahedronGeometry(1, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('normal', base.getAttribute('normal'));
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
    base.dispose();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.shared(tile), uStone: this.palette.uniforms.uStone },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        attribute vec2 aOffset;
        attribute vec4 aRand;
        varying float vLight;
        varying float vFogDepth;
        void main() {
          vec2 wp = wrapToCamera(aOffset);
          float dist = length(wp - uCam.xz);
          vec2 wr = wearAt(wp);
          // Mostly where the grass is thin (paths, dry ground) or worn.
          float keep = step(aRand.w, 0.18 + (1.0 - grassMask(wp)) * 0.55 + wr.g * 0.5);
          float s = (0.05 + aRand.x * aRand.x * 0.2) * keep * (1.0 - smoothstep(uTile * 0.32, uTile * 0.48, dist));
          float yaw = aRand.y * 6.2831853;
          vec3 lp = position * vec3(s * (0.8 + aRand.z * 0.6), s * 0.45, s);
          vec3 p = vec3(lp.x * cos(yaw) - lp.z * sin(yaw), lp.y, lp.x * sin(yaw) + lp.z * cos(yaw));
          vec3 n = normal;
          vLight = 0.62 + 0.38 * clamp(n.y * 0.8 + (n.x * cos(yaw) - n.z * sin(yaw)) * 0.2 + 0.2, 0.0, 1.0);
          p += vec3(wp.x, terrainHeight(wp) - s * 0.12, wp.y);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uStone, uFog;
        uniform float uFogNear, uFogFar;
        varying float vLight;
        varying float vFogDepth;
        void main() {
          float sketch = smoothstep(14.0, 60.0, vFogDepth) * 0.6;
          float fog = max(smoothstep(uFogNear, uFogFar, vFogDepth), sketch);
          gl_FragColor = vec4(mix(uStone * vLight, uFog, fog), 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Wildflower clumps (I10): stems with five-petal heads in the land's petal colours and white. */
  private makeFlowers(count: number, tile: number, seed: number): THREE.Mesh {
    // One flower: a thin stem (part 0) and a head of five petals around a centre (part 1).
    const pos: number[] = [], part: number[] = [];
    const quad = (ax: number, ay: number, bx: number, by: number, w: number, pt: number): void => {
      pos.push(ax - w, ay, 0, ax + w, ay, 0, bx + w, by, 0, ax - w, ay, 0, bx + w, by, 0, bx - w, by, 0);
      for (let i = 0; i < 6; i++) part.push(pt);
    };
    quad(0, 0, 0, 1, 0.012, 0);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const cx = Math.cos(a), cz = Math.sin(a);
      // Petals lie in the head's plane (x, z), radiating out.
      pos.push(0, 1, 0, cx * 0.07 - cz * 0.03, 1, cz * 0.07 + cx * 0.03, cx * 0.07 + cz * 0.03, 1, cz * 0.07 - cx * 0.03);
      part.push(1, 1, 1);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    const r = rng(seed);
    const offsets = new Float32Array(count * 2);
    const rands = new Float32Array(count * 4);
    // Clumps of about eight around a centre.
    let cx = 0, cz = 0, colour = 0;
    for (let i = 0; i < count; i++) {
      if (i % 8 === 0) { cx = r() * tile; cz = r() * tile; colour = r(); }
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.1;
      offsets[i * 2] = cx + Math.cos(a) * d;
      offsets[i * 2 + 1] = cz + Math.sin(a) * d;
      rands[i * 4] = r();
      rands[i * 4 + 1] = r();
      rands[i * 4 + 2] = colour;
      rands[i * 4 + 3] = r();
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rands, 4));
    geo.instanceCount = count;
    const u = this.palette.uniforms;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.shared(tile), uPetalA: u.uPetalA, uPetalB: u.uPetalB, uPaper: u.uPaper, uGrassBase: u.uGrassBase },
      vertexShader: /* glsl */ `
        ${COMMON_GLSL}
        attribute vec2 aOffset;
        attribute vec4 aRand;
        attribute float aPart;
        varying float vPart;
        varying float vPick;
        varying float vFogDepth;
        void main() {
          vec2 wp = wrapToCamera(aOffset);
          float dist = length(wp - uCam.xz);
          vec2 wr = wearAt(wp);
          float keep = step(aRand.w * 0.9, grassMask(wp)) * (1.0 - step(0.35, max(wr.r, wr.g)));
          float h = (0.22 + aRand.x * 0.32) * keep * (1.0 - smoothstep(uTile * 0.3, uTile * 0.48, dist));
          float yaw = aRand.y * 6.2831853;
          vec3 lp = position * vec3(1.0, h, 1.0);
          if (aPart > 0.5) lp.xz *= 0.8 + aRand.x * 0.6;
          vec3 p = vec3(lp.x * cos(yaw) - lp.z * sin(yaw), lp.y, lp.x * sin(yaw) + lp.z * cos(yaw));
          // Sway from the stem's top, and lean away from feet.
          float k = position.y;
          vec2 b = vec2(sin(uTime * 1.7 + wp.x * 0.3 + aRand.w * 6.0), cos(uTime * 1.3 + wp.y * 0.3)) * 0.05 * uWind;
          for (int i = 0; i < ${MAX_PUSHERS}; i++) {
            vec2 d = wp - uPushers[i].xz;
            float dl = length(d);
            b += (d / max(dl, 0.001)) * (1.0 - smoothstep(uPushers[i].w * 0.3, uPushers[i].w, dl)) * 0.35;
          }
          p.xz += b * k * h;
          p += vec3(wp.x, terrainHeight(wp), wp.y);
          vPart = aPart;
          vPick = aRand.z;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uPetalA, uPetalB, uPaper, uGrassBase, uFog;
        uniform float uFogNear, uFogFar;
        varying float vPart;
        varying float vPick;
        varying float vFogDepth;
        void main() {
          vec3 head = vPick < 0.4 ? uPetalA : vPick < 0.75 ? uPetalB : uPaper * 1.04;
          vec3 c = vPart > 0.5 ? head : uGrassBase * 0.8;
          float sketch = smoothstep(16.0, 70.0, vFogDepth) * 0.65;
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

  /** A footstep, hoof or wheel at (x, z) (I10). */
  step(x: number, z: number, radius = 0.6, strength = 1): void {
    if (this.detail.wear) this.wear.step(x, z, radius, strength);
  }

  /** Let trampled grass spring back, and send the wear map to the GPU now and then. */
  tickWear(dt: number): void {
    this.wearDecay += dt;
    this.wearUpload += dt;
    if (this.wearDecay >= 0.5) {
      this.wear.decay(this.wearDecay);
      this.wearDecay = 0;
    }
    if (this.wear.dirty && this.wearUpload >= 0.25) {
      this.wearTex.needsUpdate = true;
      this.wear.dirty = false;
      this.wearUpload = 0;
    }
  }

  /** A new land: no footprints yet. */
  clearWear(): void {
    this.wear.clear();
    this.wearTex.needsUpdate = true;
    this.wear.dirty = false;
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
    // How close the camera is to the ground (1 at eye height in first person, 0 above ~3.5 m).
    const above = this.cam.y - terrainHeight(this.cam.x, this.cam.z);
    this.lowCam.value = 1 - THREE.MathUtils.smoothstep(above, 2, 3.5);
  }

  private readonly lowCam = { value: 0 };
}
