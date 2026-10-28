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
}

const cache = new Map<string, THREE.MeshToonMaterial>();
const cached = new WeakSet<THREE.Material>();

/** Whether a material came from the shared toon() cache (it may be on characters too). */
export function isSharedToon(m: THREE.Material): boolean {
  return cached.has(m);
}

/** Shared toon material for a colour (cached, so identical colours batch). */
export function toon(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${opts.side ?? 0}|${opts.emissive ?? ''}|${opts.transparent ?? ''}|${opts.opacity ?? 1}|${opts.flatShading ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = toonUnique(color, opts);
  cache.set(key, m);
  cached.add(m);
  return m;
}

/** Non-cached toon material (for materials whose colour changes at runtime). */
export function toonUnique(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: toonRamp(),
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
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
  const m = toonUnique(color, opts);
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
