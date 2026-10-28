import * as THREE from 'three';
import { INKS, NIGHT_TINT, type InkId, type InkPalette } from '../../shared/inks';
import type { ZoneDef } from '../../shared/zones';
import type { WeatherMix } from '../../shared/weather';
import { smoothstep } from '../core/math';

type ColorKey = {
  [K in keyof InkPalette]: InkPalette[K] extends number ? K : never;
}[keyof InkPalette];

const COLOR_KEYS = [
  'paper', 'skyTop', 'skyBottom', 'line', 'grassBase', 'grassTip', 'stone', 'accent', 'sun', 'petalA', 'petalB', 'fog',
] as const;
export type PaletteColor = (typeof COLOR_KEYS)[number];

/** Seasons (README §8.5): snow on the ground, golden autumn grass, fresh spring green. */
const SEASON = {
  snowBase: new THREE.Color(0xe2e8ec), snowTip: new THREE.Color(0xf6f9fb), snowPaper: new THREE.Color(0xf2f5f7), snowFog: new THREE.Color(0xe4eaee),
  autumnBase: new THREE.Color(0x9a8a3a), autumnTip: new THREE.Color(0xc8a040), springTip: new THREE.Color(0x9ad060),
  snowSky: new THREE.Color(0xb8c0c6),
};
/** Pencil-sketch targets for the Margin. */
/** Under the sea (I14): teal water closing in, the sky gone to a deep blue above the surface. */
const UNDERWATER = { fog: new THREE.Color(0x3f8f9a), deep: new THREE.Color(0x1f5a72), paper: new THREE.Color(0x9fd0d0) };
const SKETCH = { paper: new THREE.Color(0xf8f6f0), pencil: new THREE.Color(0x9a9894), lead: new THREE.Color(0x4a4a48) };
const SCALAR_KEYS = ['sunOpacity', 'fogNear', 'fogFar', 'lineStrength', 'grain', 'vignette', 'hatch', 'saturation', 'light'] as const;
type PaletteScalar = (typeof SCALAR_KEYS)[number];

// Compile-time check that the key lists match the palette shape.
const _check: readonly ColorKey[] = [...COLOR_KEYS, ...SCALAR_KEYS];
void _check;

interface Resolved {
  colors: Record<PaletteColor, THREE.Color>;
  scalars: Record<PaletteScalar, number>;
}

function resolve(p: InkPalette): Resolved {
  const colors = {} as Record<PaletteColor, THREE.Color>;
  for (const k of COLOR_KEYS) colors[k] = new THREE.Color(p[k]);
  const scalars = {} as Record<PaletteScalar, number>;
  for (const k of SCALAR_KEYS) scalars[k] = p[k];
  return { colors, scalars };
}

const NIGHT = {
  skyTop: new THREE.Color(NIGHT_TINT.skyTop),
  skyBottom: new THREE.Color(NIGHT_TINT.skyBottom),
  paper: new THREE.Color(NIGHT_TINT.paper),
  grassBase: new THREE.Color(NIGHT_TINT.grassBase),
  grassTip: new THREE.Color(NIGHT_TINT.grassTip),
  fog: new THREE.Color(NIGHT_TINT.fog),
};

/** Weather washes (README §8.4): rain greys the paper, mist whitens the fog, dust warms it. */
const WX = {
  rainSky: new THREE.Color(0x8a939a),
  rainPaper: new THREE.Color(0xb7bec2),
  stormSky: new THREE.Color(0x3c434b),
  mistFog: new THREE.Color(0xe4e7e6),
  dustSky: new THREE.Color(0xd8b07a),
  dustFog: new THREE.Color(0xd2a76c),
};

/**
 * Owns the live world palette. Materials and shaders bind to it once; the
 * palette then drives every colour in the scene, which is what makes the
 * ink-swap transition (README §8) a single cheap operation.
 */
export class Palette {
  readonly current: Resolved = resolve(INKS[0].palette);
  private from: Resolved = resolve(INKS[0].palette);
  private to: Resolved = resolve(INKS[0].palette);
  private t = 1;
  private readonly duration = 0.75;
  ink: InkId = 0;
  /** 0 = day, 1 = full night. */
  night = 0;
  /** 0..1 snow lying on the ground (winter). */
  snowCover = 0;
  /** 0..1 how autumnal / springlike the grass is. */
  autumn = 0;
  spring = 0;
  /** 0..1: how far toward a bare pencil sketch the world has faded (the Margin of the scroll). */
  sketch = 0;
  /** 0..1: how far under the water the camera is (I14 diving). */
  underwater = 0;
  /** Live weather blend, layered after the night tint. */
  weather: WeatherMix = { rain: 0, mist: 0, dust: 0, dark: 0, wind: 0, snow: 0 };
  /** Transition progress for the post-process ink wave (0..1, 1 = idle). */
  wave = 1;
  private tint: ZoneDef['tint'] = {};

  /** Shared uniforms, referenced by grass/sky/post shaders. */
  readonly uniforms = {
    uPaper: { value: new THREE.Color() },
    uSkyTop: { value: new THREE.Color() },
    uSkyBottom: { value: new THREE.Color() },
    uLine: { value: new THREE.Color() },
    uGrassBase: { value: new THREE.Color() },
    uGrassTip: { value: new THREE.Color() },
    uPetalA: { value: new THREE.Color() },
    uPetalB: { value: new THREE.Color() },
    /** Pebbles and loose stones (I10). */
    uStone: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uFogNear: { value: 100 },
    uFogFar: { value: 600 },
    uTime: { value: 0 },
    uWind: { value: 1 },
    uZone: { value: 0 },
  };

  private readonly bindings: { mat: THREE.Material & { color: THREE.Color }; key: PaletteColor; mul: number }[] = [];
  private readonly blends: { mat: THREE.Material & { color: THREE.Color }; base: THREE.Color; key: PaletteColor; t: number }[] = [];

  /**
   * Keep a fixed-colour material partly blended toward a palette role, e.g.
   * a horizon landmark that should sit in the haze without vanishing in fog.
   */
  blend<M extends THREE.Material & { color: THREE.Color }>(mat: M, base: THREE.ColorRepresentation, key: PaletteColor, t: number): M {
    const entry = { mat, base: new THREE.Color(base), key, t };
    this.blends.push(entry);
    mat.color.copy(entry.base).lerp(this.current.colors[key], t);
    return mat;
  }

  /** Bind a material's `.color` to a palette role (with optional brightness multiplier). */
  bind<M extends THREE.Material & { color: THREE.Color }>(mat: M, key: PaletteColor, mul = 1): M {
    this.bindings.push({ mat, key, mul });
    mat.color.copy(this.current.colors[key]).multiplyScalar(mul);
    return mat;
  }

  /** Change the fixed colour a blended material leans from (seasonal trees). */
  rebase(mat: THREE.Material, base: THREE.ColorRepresentation): void {
    for (const b of this.blends) if (b.mat === mat) b.base.set(base);
  }

  unbind(mat: THREE.Material): void {
    for (let i = this.bindings.length - 1; i >= 0; i--) if (this.bindings[i].mat === mat) this.bindings.splice(i, 1);
    for (let i = this.blends.length - 1; i >= 0; i--) if (this.blends[i].mat === mat) this.blends.splice(i, 1);
  }

  /** Zone accents layered over the ink palettes (e.g. green tea-hill strokes in Lanka). */
  setZone(zone: ZoneDef): void {
    this.tint = zone.tint;
    this.uniforms.uZone.value = zone.id;
    this.setInk(this.ink, true, true);
  }

  private paletteFor(id: InkId): InkPalette {
    return { ...INKS[id].palette, ...(this.tint[id] ?? {}) };
  }

  setInk(id: InkId, instant = false, force = false): void {
    if (id === this.ink && this.t >= 1 && !force) return;
    this.ink = id;
    this.from = {
      colors: Object.fromEntries(COLOR_KEYS.map((k) => [k, this.current.colors[k].clone()])) as Record<PaletteColor, THREE.Color>,
      scalars: { ...this.current.scalars },
    };
    this.to = resolve(this.paletteFor(id));
    this.t = instant ? 1 : 0;
    this.wave = instant ? 1 : 0;
    if (instant) this.apply(1);
  }

  update(dt: number, time: number): void {
    this.uniforms.uTime.value = time;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.duration);
      this.wave = this.t;
    }
    this.apply(smoothstep(0, 1, this.t));
  }

  private apply(k: number): void {
    const c = this.current.colors;
    for (const key of COLOR_KEYS) c[key].lerpColors(this.from.colors[key], this.to.colors[key], k);
    for (const key of SCALAR_KEYS) {
      this.current.scalars[key] = this.from.scalars[key] + (this.to.scalars[key] - this.from.scalars[key]) * k;
    }
    // Seasons, under the night and weather tints.
    if (this.autumn > 0.001) {
      c.grassBase.lerp(SEASON.autumnBase, this.autumn * 0.35);
      c.grassTip.lerp(SEASON.autumnTip, this.autumn * 0.4);
    }
    if (this.spring > 0.001) c.grassTip.lerp(SEASON.springTip, this.spring * 0.2);
    const sn = this.snowCover;
    if (sn > 0.001) {
      c.grassBase.lerp(SEASON.snowBase, sn * 0.85);
      c.grassTip.lerp(SEASON.snowTip, sn * 0.9);
      c.paper.lerp(SEASON.snowPaper, sn * 0.35);
      c.fog.lerp(SEASON.snowFog, sn * 0.3);
    }
    // Night tint (README §8.3) blends on top of the ink.
    const n = this.night;
    if (n > 0.001) {
      c.skyTop.lerp(NIGHT.skyTop, n);
      c.skyBottom.lerp(NIGHT.skyBottom, n);
      c.paper.lerp(NIGHT.paper, n * 0.85);
      c.grassBase.lerp(NIGHT.grassBase, n * 0.9);
      c.grassTip.lerp(NIGHT.grassTip, n * 0.9);
      c.fog.lerp(NIGHT.fog, n);
      c.stone.multiplyScalar(1 - 0.55 * n);
      this.current.scalars.light *= 1 - 0.35 * n;
      this.current.scalars.sunOpacity *= 1 - n;
    }
    const w = this.weather;
    const sc = this.current.scalars;
    if (w.rain > 0.001) {
      c.skyTop.lerp(WX.rainSky, w.rain * 0.6);
      c.skyBottom.lerp(WX.rainSky, w.rain * 0.5);
      c.paper.lerp(WX.rainPaper, w.rain * 0.3);
      c.fog.lerp(WX.rainSky, w.rain * 0.55);
      sc.fogFar *= 1 - 0.35 * w.rain;
      sc.saturation *= 1 - 0.25 * w.rain;
      sc.lineStrength *= 1 + 0.15 * w.rain;
      sc.sunOpacity *= 1 - 0.8 * w.rain;
      sc.light *= 1 - 0.22 * w.rain;
    }
    if (w.snow > 0.001) {
      c.skyTop.lerp(SEASON.snowSky, w.snow * 0.5);
      c.skyBottom.lerp(SEASON.snowFog, w.snow * 0.5);
      c.fog.lerp(SEASON.snowFog, w.snow * 0.5);
      sc.fogFar *= 1 - 0.3 * w.snow;
      sc.sunOpacity *= 1 - 0.7 * w.snow;
      sc.light *= 1 - 0.1 * w.snow;
    }
    if (w.dark > 0.001) {
      c.skyTop.lerp(WX.stormSky, w.dark * 0.75);
      c.skyBottom.lerp(WX.stormSky, w.dark * 0.45);
      c.fog.lerp(WX.stormSky, w.dark * 0.35);
      sc.light *= 1 - 0.3 * w.dark;
    }
    if (w.mist > 0.001) {
      c.fog.lerp(WX.mistFog, w.mist * 0.85);
      c.skyBottom.lerp(WX.mistFog, w.mist * 0.7);
      sc.fogNear += (6 - sc.fogNear) * w.mist * 0.9;
      sc.fogFar += (120 - sc.fogFar) * w.mist * 0.8;
      sc.lineStrength *= 1 - 0.15 * w.mist;
      sc.sunOpacity *= 1 - 0.7 * w.mist;
    }
    if (w.dust > 0.001) {
      c.skyTop.lerp(WX.dustSky, w.dust * 0.55);
      c.skyBottom.lerp(WX.dustSky, w.dust * 0.75);
      c.fog.lerp(WX.dustFog, w.dust * 0.9);
      c.paper.lerp(WX.dustSky, w.dust * 0.2);
      sc.saturation *= 1 - 0.2 * w.dust;
      sc.grain *= 1 + 0.8 * w.dust;
    }
    // Under the water: the fog closes in, teal, and the sky above turns deep blue.
    const uw = this.underwater;
    if (uw > 0.001) {
      c.fog.lerp(UNDERWATER.fog, uw);
      c.skyTop.lerp(UNDERWATER.deep, uw);
      c.skyBottom.lerp(UNDERWATER.fog, uw);
      c.paper.lerp(UNDERWATER.paper, uw * 0.45);
      sc.fogNear += (1 - sc.fogNear) * uw;
      sc.fogFar += (55 - sc.fogFar) * uw;
      sc.sunOpacity *= 1 - uw;
      sc.light *= 1 - 0.18 * uw;
    }
    // The Margin: colour drains out, the ink lines thicken and the hatching grows, until only pencil is left.
    const sk = this.sketch;
    if (sk > 0.001) {
      c.paper.lerp(SKETCH.paper, sk * 0.7);
      c.skyTop.lerp(SKETCH.paper, sk * 0.6);
      c.skyBottom.lerp(SKETCH.paper, sk * 0.7);
      c.fog.lerp(SKETCH.paper, sk * 0.6);
      c.grassBase.lerp(SKETCH.pencil, sk * 0.8);
      c.grassTip.lerp(SKETCH.lead, sk * 0.8);
      c.stone.lerp(SKETCH.paper, sk * 0.5);
      sc.saturation *= 1 - 0.85 * sk;
      sc.lineStrength *= 1 + 0.9 * sk;
      sc.hatch = Math.min(1, sc.hatch + 0.7 * sk);
      sc.sunOpacity *= 1 - 0.6 * sk;
    }
    const u = this.uniforms;
    u.uPaper.value.copy(c.paper);
    u.uSkyTop.value.copy(c.skyTop);
    u.uSkyBottom.value.copy(c.skyBottom);
    u.uLine.value.copy(c.line);
    u.uGrassBase.value.copy(c.grassBase);
    u.uGrassTip.value.copy(c.grassTip);
    u.uPetalA.value.copy(c.petalA);
    u.uPetalB.value.copy(c.petalB);
    u.uStone.value.copy(c.stone);
    u.uFog.value.copy(c.fog);
    u.uFogNear.value = this.current.scalars.fogNear;
    u.uFogFar.value = this.current.scalars.fogFar;
    for (const b of this.bindings) b.mat.color.copy(c[b.key]).multiplyScalar(b.mul);
    const dim = 1 - 0.55 * this.night;
    for (const b of this.blends) b.mat.color.copy(b.base).multiplyScalar(dim).lerp(c[b.key], b.t);
  }

  get scalars(): Readonly<Record<PaletteScalar, number>> {
    return this.current.scalars;
  }
}
