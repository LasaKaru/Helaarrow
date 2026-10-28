import * as THREE from 'three';
import { PostProcessing, type WebGPURenderer } from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { PostPass } from './InkPost';

/**
 * TSL's typings cannot follow composed node expressions (every operator
 * narrows to a different node class), so this file treats nodes loosely;
 * three validates the graph itself when it builds the shader.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
const { Fn, abs, clamp, dot, float, floor, fract, length, max, mix, pass, perspectiveDepthToViewZ, screenCoordinate, sin, smoothstep, step, uniform, uv, vec2, vec3, vec4 } =
  TSL as unknown as Record<string, (...args: N[]) => N> & { screenCoordinate: N };

/**
 * The ink-on-paper pass for the WebGPU renderer (F48), written in TSL so it
 * compiles to WGSL (and to GLSL when WebGPURenderer falls back to WebGL2).
 * It keeps the core of InkPost: depth and colour edges for the ink lines,
 * saturation, weather haze, paper grain, vignette, the ink-wave ring, the
 * damage splat, low-health pulse and hit flash. The screen-space weather
 * streaks, hatching and colour-blind filter stay WebGL-only for now.
 */
export class GpuInkPost implements PostPass {
  readonly target = null;
  readonly material: { uniforms: Record<string, THREE.IUniform> };
  private readonly pp: PostProcessing;

  constructor(renderer: WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const u = {
      uResolution: uniform(new THREE.Vector2(1, 1)),
      uNear: uniform(0.1),
      uFar: uniform(2000),
      uLine: uniform(new THREE.Color(0x111111)),
      uPaper: uniform(new THREE.Color(0xefede6)),
      uLineStrength: uniform(1),
      uGrain: uniform(0.07),
      uVignette: uniform(0.28),
      uHatch: uniform(0),
      uSaturation: uniform(1),
      uSpeed: uniform(0),
      uWave: uniform(1),
      uWaveColor: uniform(new THREE.Color(0x111111)),
      uDamage: uniform(0),
      uDamageDir: uniform(new THREE.Vector2(0, -1)),
      uFlash: uniform(0),
      uLowHealth: uniform(0),
      uTime: uniform(0),
      uCvd: uniform(0),
      uRain: uniform(0),
      uDust: uniform(0),
      uSnow: uniform(0),
      uDrift: uniform(0),
      uDriftColor: uniform(new THREE.Color(0xd8602a)),
      uWindDir: uniform(0),
      uHaze: uniform(0),
      uHazeFar: uniform(200),
      uHazeColor: uniform(new THREE.Color(0xe4e7e6)),
    };
    this.material = { uniforms: u as unknown as Record<string, THREE.IUniform> };

    const scenePass = pass(scene, camera);
    const colorTex = scenePass.getTextureNode('output');
    const depthTex = scenePass.getTextureNode('depth');
    const texel = vec2(1, 1).div(u.uResolution);
    const linear = (p: N): N => perspectiveDepthToViewZ(depthTex.sample(p).x, u.uNear, u.uFar).negate();
    const luma = (c: N): N => dot(c, vec3(0.299, 0.587, 0.114));
    const hash = (p: N): N => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

    const ink = Fn(() => {
      const st = uv();
      const col = colorTex.sample(st).rgb.toVar();
      const d = linear(st);
      // Ink lines: Laplacian of linear depth (near side of silhouettes) and colour edges.
      const w = mix(float(1.25), float(0.8), smoothstep(5, 120, d));
      const o = texel.mul(w);
      const ox = vec2(o.x, 0), oy = vec2(0, o.y);
      const lap = linear(st.add(ox)).add(linear(st.sub(ox))).add(linear(st.add(oy))).add(linear(st.sub(oy))).sub(d.mul(4));
      const depthEdge = smoothstep(0.12, 0.3, max(lap, 0).div(max(d, 0.001)));
      const l00 = luma(colorTex.sample(st.sub(o)).rgb), l22 = luma(colorTex.sample(st.add(o)).rgb);
      const l20 = luma(colorTex.sample(st.add(vec2(o.x, o.y.negate()))).rgb), l02 = luma(colorTex.sample(st.add(vec2(o.x.negate(), o.y))).rgb);
      const colorEdge = smoothstep(0.18, 0.42, abs(l00.sub(l22)).add(abs(l20.sub(l02)))).mul(0.7);
      const isSky = step(u.uFar.mul(0.95), d);
      const edge = max(depthEdge, colorEdge.mul(float(1).sub(isSky)))
        .mul(float(1).sub(smoothstep(350, 900, d).mul(0.85)))
        .mul(u.uLineStrength);
      // Saturation (Azure ink is near-greyscale), then the lines.
      const L = luma(col);
      col.assign(mix(vec3(L, L, L), col, u.uSaturation));
      col.assign(mix(col, u.uLine, clamp(edge, 0, 1)));
      // Weather haze swallows the distance.
      col.assign(mix(col, u.uHazeColor, clamp(smoothstep(6, u.uHazeFar, d), 0, 1).mul(u.uHaze)));
      // Paper grain.
      const g = hash(screenCoordinate.xy.add(fract(u.uTime.mul(0.37)).mul(97))).sub(0.5);
      col.addAssign(g.mul(u.uGrain));
      // Ink-wave ring on ink swaps.
      const c = st.sub(0.5).mul(vec2(u.uResolution.x.div(u.uResolution.y), 1));
      const ring = float(1).sub(smoothstep(0.015, 0.035, abs(length(c).sub(u.uWave.mul(1.35))))).mul(float(1).sub(u.uWave.mul(u.uWave)));
      col.assign(mix(col, u.uWaveColor, ring.mul(step(u.uWave, 0.999))));
      // Vignette.
      const vc = st.sub(0.5);
      const vig = smoothstep(0.35, 0.85, length(vc.mul(vec2(1, 0.85))));
      col.assign(mix(col, col.mul(0.62), vig.mul(u.uVignette).mul(2)));
      // Damage splat from the hit's side, low-health pulse, hit flash.
      const rim = smoothstep(0.25, 0.7, length(vc));
      const facing = max(dot(vc.add(1e-5).normalize(), u.uDamageDir), 0);
      const blot = smoothstep(0.35, 0.6, hash(floor(st.mul(18))).add(rim.mul(0.4)));
      col.assign(mix(col, vec3(0.86, 0.04, 0.12), blot.mul(rim).mul(facing.mul(0.65).add(0.35)).mul(u.uDamage)));
      const pulse = sin(u.uTime.mul(6)).mul(0.4).add(0.6);
      col.assign(mix(col, vec3(0.55, 0, 0.05), smoothstep(0.3, 0.75, length(vc)).mul(u.uLowHealth).mul(pulse).mul(0.6)));
      col.assign(mix(col, vec3(1, 1, 1), u.uFlash));
      return vec4(col, 1);
    });

    this.pp = new PostProcessing(renderer);
    this.pp.outputNode = ink();
  }

  setSize(width: number, height: number, _outWidth?: number, _outHeight?: number): void {
    (this.material.uniforms.uResolution.value as THREE.Vector2).set(width, height);
  }

  frame(): void {
    this.pp.render();
  }
}
