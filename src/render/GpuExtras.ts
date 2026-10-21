import * as THREE from 'three';
import { Line2NodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Line2 as GpuLine2 } from 'three/addons/lines/webgpu/Line2.js';
import { LineSegments2 as GpuLineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { grassDensity, terrainHeight, PLAY_RADIUS } from '../../shared/terrain';
import { rng } from '../core/math';
import { SNOW_COVER } from './Snow';
import type { Palette } from './Palette';
import type { Sky } from './Sky';

/** See GpuInkPost: TSL's typings cannot follow composed node expressions. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
const { attribute, cos, float, instanceIndex, length, materialColor, max, min, mix, mod, normalize, normalWorld, positionLocal, sin, smoothstep, step, texture, uniform, vec2, vec3 } =
  TSL as unknown as Record<string, N>;

/** How far the height and grass map reaches, and its resolution. */
const AREA = PLAY_RADIUS + 90;
const RES = 512;

/**
 * The WebGPU renderer's missing pieces (G22), written in TSL so they
 * compile to WGSL and to GLSL on WebGPURenderer's WebGL2 backend: the
 * gradient sky dome and ink clouds, the wrapping GPU grass field (heights
 * and the grass mask come from a baked map, since the analytic terrain only
 * exists in GLSL), foliage wind sway, and snow caps on world props. Loaded
 * only with the WebGPU renderer, so the default build never downloads TSL.
 */
export class GpuExtras {
  readonly grass = new THREE.Group();
  private readonly uTime = uniform(0);
  private readonly uWind = uniform(1);
  private readonly uSnow = uniform(0);
  private readonly uCam = uniform(new THREE.Vector3());
  private readonly uPlayer = uniform(new THREE.Vector3(0, -9999, 0));
  private readonly map: THREE.DataTexture;
  private readonly lineMats: Line2NodeMaterial[] = [];

  constructor(private readonly palette: Palette, nearCount: number) {
    this.map = new THREE.DataTexture(new Uint16Array(RES * RES * 4), RES, RES, THREE.RGBAFormat, THREE.HalfFloatType);
    this.map.magFilter = THREE.LinearFilter;
    this.map.minFilter = THREE.LinearFilter;
    this.map.wrapS = this.map.wrapT = THREE.ClampToEdgeWrapping;
    this.grass.add(this.makeGrass(nearCount, 96, 0.78, 0.05, 4, 11));
  }

  /** Bake the land's heights and grass mask (call on every zone load, before the first frame). */
  bake(): void {
    const data = this.map.image.data as Uint16Array;
    const h = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < RES; j++) {
      const z = -AREA + ((j + 0.5) / RES) * AREA * 2;
      for (let i = 0; i < RES; i++) {
        const x = -AREA + ((i + 0.5) / RES) * AREA * 2;
        const k = (j * RES + i) * 4;
        data[k] = h(terrainHeight(x, z));
        data[k + 1] = h(grassDensity(x, z));
      }
    }
    this.map.needsUpdate = true;
  }

  /** Swap the sky's GLSL dome and line materials for node materials. */
  adaptSky(sky: Sky): void {
    const u = this.palette.uniforms;
    const top = uniform(u.uSkyTop.value), bottom = uniform(u.uSkyBottom.value);
    const lineFor = new Map<THREE.Material, Line2NodeMaterial>();
    const swaps: [THREE.Object3D, THREE.Object3D][] = [];
    sky.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const fat = (o as { isLineSegments2?: boolean }).isLineSegments2;
      if ((mesh.material as THREE.ShaderMaterial)?.isShaderMaterial && !fat) {
        const m = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
        m.colorNode = mix(bottom, top, smoothstep(-0.05, 0.6, normalize(positionLocal).y));
        mesh.material = m;
      } else if (fat) {
        const old = (o as THREE.Mesh).material as THREE.Material & { color: THREE.Color; linewidth: number; opacity: number };
        let nm = lineFor.get(old);
        if (!nm) {
          nm = new Line2NodeMaterial({ color: old.color.getHex(), linewidth: old.linewidth, transparent: true, opacity: old.opacity, depthWrite: false });
          (nm as unknown as { worldUnits: boolean }).worldUnits = false;
          this.palette.bind(nm as unknown as THREE.Material & { color: THREE.Color }, 'line');
          lineFor.set(old, nm);
          this.lineMats.push(nm);
        }
        const l = (o as { isLine2?: boolean }).isLine2 ? new GpuLine2((o as THREE.Mesh).geometry as never, nm) : new GpuLineSegments2((o as THREE.Mesh).geometry as never, nm);
        l.position.copy(o.position);
        l.rotation.copy(o.rotation);
        l.scale.copy(o.scale);
        l.renderOrder = o.renderOrder;
        l.frustumCulled = false;
        swaps.push([o, l]);
      }
    });
    for (const [a, b] of swaps) {
      const parent = a.parent;
      if (!parent) continue;
      parent.add(b);
      parent.remove(a);
    }
  }

  /** Give swaying foliage and snow-capped props their node versions (before they are first drawn). */
  adapt(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const ud = m.userData as { sway?: { amount: number; height: number }; snow?: boolean; gpu?: boolean };
        if (ud.gpu) continue;
        const n = m as unknown as { positionNode?: N; colorNode?: N };
        if (ud.sway) {
          // Height² sway, each instance on its own phase (the GLSL version reads the instance's position).
          const ph = (mesh as THREE.InstancedMesh).isInstancedMesh ? float(instanceIndex).mul(0.37) : float(0);
          const hk = positionLocal.y.div(ud.sway.height).clamp(0, 1.2);
          const sw = sin(this.uTime.mul(1.3).add(ph)).mul(0.7).add(sin(this.uTime.mul(2.9).add(ph.mul(1.7))).mul(0.3)).mul(ud.sway.amount).mul(this.uWind).mul(hk).mul(hk);
          n.positionNode = positionLocal.add(vec3(sw, 0, sw.mul(0.4)));
        }
        if (ud.snow) {
          const cap = smoothstep(0.35, 0.72, normalWorld.y);
          n.colorNode = mix(materialColor, vec3(0.95, 0.97, 1.0), cap.mul(this.uSnow).mul(0.92));
        }
        if (ud.sway || ud.snow) ud.gpu = true;
      }
    });
  }

  /** Per frame: clocks, wind, snow and where the camera and the archer are. */
  update(camera: THREE.Vector3, player: THREE.Vector3): void {
    this.uTime.value = this.palette.uniforms.uTime.value;
    this.uWind.value = this.palette.uniforms.uWind.value;
    this.uSnow.value = SNOW_COVER.value;
    (this.uCam.value as THREE.Vector3).copy(camera);
    (this.uPlayer.value as THREE.Vector3).copy(player);
    for (const m of this.lineMats) (m as unknown as { resolution?: THREE.Vector2 }).resolution?.set(window.innerWidth, window.innerHeight);
  }

  /** One layer of wrapping grass, the node version of Grass.makeLayer. */
  private makeGrass(count: number, tile: number, bladeH: number, bladeW: number, segments: number, seed: number): THREE.Mesh {
    const positions: number[] = [], ts: number[] = [], index: number[] = [];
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
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
    const r = rng(seed);
    const offsets = new Float32Array(count * 2), rands = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offsets[i * 2] = r() * tile;
      offsets[i * 2 + 1] = r() * tile;
      for (let k = 0; k < 4; k++) rands[i * 4 + k] = r();
    }
    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rands, 4));
    geo.instanceCount = count;

    const aOffset = attribute('aOffset', 'vec2'), aRand = attribute('aRand', 'vec4'), aT = attribute('aT', 'float');
    const cam = this.uCam.xz;
    const wp = cam.add(mod(aOffset.sub(cam).add(tile * 0.5), tile).sub(tile * 0.5));
    const dist = length(wp.sub(cam));
    const edge = float(1).sub(smoothstep(tile * 0.3, tile * 0.48, dist));
    const muv = wp.add(AREA).div(AREA * 2);
    const sample = texture(this.map, muv).level(0);
    const keep = step(aRand.w, sample.y);
    const h = float(bladeH).mul(aRand.x.mul(0.9).add(0.55)).mul(edge).mul(keep);
    const rot = aRand.y.mul(Math.PI * 2);
    const side = vec2(cos(rot), sin(rot));
    const width = float(bladeW).mul(float(1).sub(aT.mul(0.8))).mul(aRand.z.mul(0.6).add(0.7));
    // Wind: two travelling waves and a gust; the archer parts the blades.
    const gust = sin(this.uTime.mul(0.6).add(wp.x.mul(0.018)).add(wp.y.mul(0.011))).mul(0.5).add(0.5);
    const w = sin(this.uTime.mul(1.9).add(wp.x.mul(0.13)).add(wp.y.mul(0.07)).add(aRand.z.mul(6.28))).mul(0.5)
      .add(sin(this.uTime.mul(3.3).add(wp.x.mul(0.31)).sub(wp.y.mul(0.17))).mul(0.18));
    const windDir = vec2(1, 0.35).normalize();
    const d = wp.sub(this.uPlayer.xz);
    const push = normalize(d.add(vec2(0.0001, 0))).mul(float(1).sub(smoothstep(0.35, 1.2, length(d)))).mul(1.4);
    const b = windDir.mul(gust.mul(0.35).add(w.mul(0.3)).add(0.25)).mul(this.uWind).add(push);
    const tt = aT.mul(aT);
    const bend = b.mul(tt).mul(h);
    const x = wp.x.add(side.x.mul(positionLocal.x).mul(width)).add(bend.x);
    const z = wp.y.add(side.y.mul(positionLocal.x).mul(width)).add(bend.y);
    const y = sample.x.add(aT.mul(h)).sub(min(length(b), 1.2).mul(tt).mul(h).mul(0.45));
    const u = this.palette.uniforms;
    const mat = new MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    mat.positionNode = vec3(x, y, z);
    mat.colorNode = mix(uniform(u.uGrassBase.value), uniform(u.uGrassTip.value), smoothstep(0, 1, aT)).mul(aRand.z.mul(0.36).add(0.82));
    void max;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }
}
