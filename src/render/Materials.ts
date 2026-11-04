import * as THREE from 'three';

let ramp: THREE.DataTexture | null = null;

/** Three-band toon ramp (shadow / mid / lit) used by every toon material. */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const data = new Uint8Array([110, 110, 110, 255, 196, 196, 196, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions {
  side?: THREE.Side;
  emissive?: THREE.ColorRepresentation;
  transparent?: boolean;
  opacity?: number;
  flatShading?: boolean;
  /** No moss or grime (arrows, effects, things that move). */
  clean?: boolean;
}

/**
 * Weathering on buildings and props (P4): moss (or snow) on what faces the
 * sky and grime streaking down walls, in world space so it never slides.
 * Set per land by the game; zero turns it off.
 */
export const weathering = {
  moss: { value: 0 },
  grime: { value: 0 },
  mossColor: { value: new THREE.Color(0x4f6b32) },
};

function weather(m: THREE.MeshToonMaterial): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWMoss = weathering.moss;
    shader.uniforms.uWGrime = weathering.grime;
    shader.uniforms.uWMossColor = weathering.mossColor;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vWPos;\nvarying vec3 vWNrm;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpW = vec4(transformed, 1.0);
        vec3 wnW = objectNormal;
        #ifdef USE_INSTANCING
          wpW = instanceMatrix * wpW;
          wnW = mat3(instanceMatrix) * wnW;
        #endif
        vWPos = (modelMatrix * wpW).xyz;
        vWNrm = normalize(mat3(modelMatrix) * wnW);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float uWMoss, uWGrime;
        uniform vec3 uWMossColor;
        varying vec3 vWPos;
        varying vec3 vWNrm;
        float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wN(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(wH(i), wH(i + vec2(1.0, 0.0)), u.x), mix(wH(i + vec2(0.0, 1.0)), wH(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uWMoss + uWGrime > 0.001) {
          vec3 wn = normalize(vWNrm);
          float n1 = wN(vWPos.xz * 0.35 + vWPos.y * 0.2);
          float n2 = wN(vWPos.xz * 1.7 + vWPos.yx * 1.3);
          float moss = smoothstep(0.55, 0.85, wn.y) * smoothstep(0.62 - uWMoss * 0.25, 0.8 - uWMoss * 0.2, n1 * 0.7 + n2 * 0.3) * min(1.0, uWMoss * 1.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, uWMossColor * (0.85 + n2 * 0.3), moss * 0.8);
          float vert = 1.0 - abs(wn.y);
          float streak = wN(vec2((vWPos.x + vWPos.z) * 2.3, vWPos.y * 0.15));
          diffuseColor.rgb *= 1.0 - vert * smoothstep(0.5, 0.85, streak) * 0.2 * uWGrime;
          diffuseColor.rgb += step(0.9, wN(vWPos.xy * 6.0 + vWPos.z * 4.0)) * 0.06 * uWGrime;
        }`);
  };
  m.customProgramCacheKey = () => 'toon-weather';
}

const cache = new Map<string, THREE.MeshToonMaterial>();
const cached = new WeakSet<THREE.Material>();

/** Whether a material came from the shared toon() cache (it may be on characters too). */
export function isSharedToon(m: THREE.Material): boolean {
  return cached.has(m);
}

/** Shared toon material for a colour (cached, so identical colours batch). */
export function toon(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${opts.side ?? 0}|${opts.emissive ?? ''}|${opts.transparent ?? ''}|${opts.opacity ?? 1}|${opts.flatShading ?? ''}|${opts.clean ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = toonUnique(color, opts);
  cache.set(key, m);
  cached.add(m);
  return m;
}

/** Shared toon material without weathering, for things that move (vehicles, animals, parades, loot). */
export function toonClean(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  return toon(color, { ...opts, clean: true });
}

/** Non-cached toon material without weathering (moving things whose colour changes at runtime). */
export function toonUniqueClean(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  return toonUnique(color, { ...opts, clean: true });
}

/** Non-cached toon material (for materials whose colour changes at runtime). */
export function toonUnique(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonRamp(),
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
  if (!opts.clean && !opts.transparent) weather(m);
  return m;
}

const flatCache = new Map<string, THREE.MeshBasicMaterial>();
/** Unlit flat colour (ink blots, eyes, VFX). */
export function flat(color: THREE.ColorRepresentation, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${side}`;
  const hit = flatCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshBasicMaterial({ color, side });
  flatCache.set(key, m);
  return m;
}

/** Strength of the character rim light (K4); 0 turns it off everywhere. */
export const rimLight = { value: 0.65 };

/**
 * Toon material for characters (K4): the same three-band ramp plus a crisp
 * rim of light along the silhouette, the way an inker leaves a white edge
 * so a figure stands off the page. One shared shader for every character.
 */
export function characterToon(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const m = toonUnique(color, { ...opts, clean: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rimLight;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uRim;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        float rimK = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = smoothstep(0.58, 0.72, rimK) * uRim;
        outgoingLight = mix(outgoingLight, min(diffuseColor.rgb * 1.5 + 0.22, vec3(1.0)), rim);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'char-rim';
  return m;
}
