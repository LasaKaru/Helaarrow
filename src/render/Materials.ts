import * as THREE from 'three';
import { rampLevels, type LookParams } from '../../shared/look';

let ramp: THREE.DataTexture | null = null;

/**
 * The shading ramp every toon material shares: three hard bands for the
 * ink scroll, or (R1, the Living World) a soft or smooth gradient. One
 * 64-texel texture refilled in place, so the look switches without
 * touching a single material.
 */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array(64 * 4), 64, 1, THREE.RGBAFormat);
  ramp.generateMipmaps = false;
  setRampStyle('bands');
  return ramp;
}

export function setRampStyle(style: LookParams['ramp']): void {
  const r = toonRamp();
  const levels = rampLevels(style);
  const data = r.image.data as Uint8Array;
  for (let i = 0; i < 64; i++) data.set([levels[i], levels[i], levels[i], 255], i * 4);
  const filter = style === 'bands' || style === 'cel' ? THREE.NearestFilter : THREE.LinearFilter;
  r.minFilter = filter;
  r.magFilter = filter;
  r.needsUpdate = true;
}

/**
 * The Living World's shader inputs (R1), shared by every world material:
 * surface detail, sun highlights, and the ground's real colours (terrain
 * only). All zero in the ink look, where the extra code is skipped.
 */
export const lookUniforms = {
  detail: { value: 0 },
  spec: { value: 0 },
  ground: { value: 0 },
  // The scroll coloured in (Ink look): watercolour over the paper ground, grass in clumps, shaded tree crowns.
  wash: { value: 0 },
  clump: { value: 0 },
  crowns: { value: 0 },
  // Stone drawn block by block (Anime look): courses and joints inked on walls, arches and statues.
  masonry: { value: 0 },
  grass: { value: new THREE.Color(0x5e7d3a) },
  soil: { value: new THREE.Color(0x6e5a3e) },
  rock: { value: new THREE.Color(0x7b7770) },
  sand: { value: new THREE.Color(0xc8b48a) },
  snow: { value: new THREE.Color(0xf1f3f6) },
  snowline: { value: 9999 },
  waterLevel: { value: -9999 },
  // The optional HD texture pack (R2): scanned ground textures, used when present.
  hdOn: { value: 0 },
  hdGrass: { value: blankTexture() as THREE.Texture },
  hdSoil: { value: blankTexture() as THREE.Texture },
  hdRock: { value: blankTexture() as THREE.Texture },
  hdSand: { value: blankTexture() as THREE.Texture },
};

function blankTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

/** The HD pack's slots and where their pictures live (public/hd/, written by scripts/hd-textures.mjs). */
export const HD_SLOTS = ['grass', 'soil', 'rock', 'sand'] as const;

let hdLoading: Promise<boolean> | null = null;

/**
 * Load the HD texture pack if this build has one (R2): public/hd/manifest.json
 * listing a picture per slot. Without it (the default), the procedural
 * ground stays. Resolves to whether the pack is in use.
 */
export function loadHdPack(base = import.meta.env?.BASE_URL ?? '/'): Promise<boolean> {
  if (hdLoading) return hdLoading;
  hdLoading = fetch(`${base}hd/manifest.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then(async (m: { slots?: Record<string, string> } | null) => {
      if (!m?.slots) return false;
      const loader = new THREE.TextureLoader();
      const key = { grass: 'hdGrass', soil: 'hdSoil', rock: 'hdRock', sand: 'hdSand' } as const;
      let any = false;
      await Promise.all(HD_SLOTS.map(async (slot) => {
        const file = m.slots![slot];
        if (typeof file !== 'string' || !/^[\w.-]+\.(jpg|jpeg|png|webp)$/.test(file)) return;
        try {
          const tex = await loader.loadAsync(`${base}hd/${file}`);
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          lookUniforms[key[slot]].value = tex;
          any = true;
        } catch {
          // A missing picture keeps that slot procedural.
        }
      }));
      lookUniforms.hdOn.value = any ? 1 : 0;
      return any;
    })
    .catch(() => false);
  return hdLoading;
}

/** GLSL shared by the look: 3D value noise and a few octaves of it. */
const LOOK_NOISE = `
  float lH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lN3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lH3(i), lH3(i + vec3(1, 0, 0)), f.x), mix(lH3(i + vec3(0, 1, 0)), lH3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(lH3(i + vec3(0, 0, 1)), lH3(i + vec3(1, 0, 1)), f.x), mix(lH3(i + vec3(0, 1, 1)), lH3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float lFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * lN3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
  float lFbm2(vec3 p) { return 0.6 * lN3(p) + 0.4 * lN3(p * 2.1 + 3.1); }
`;

/** What a character surface is (R3), for the Living World's character shading. */
export type CharSurface = 'skin' | 'hair' | 'cloth' | 'metal' | 'plain';
const CHAR_SURFACE: Record<CharSurface, number> = { plain: 0, skin: 1, hair: 2, cloth: 3, metal: 4 };

/** How far characters are drawn for the Living World (R3): 0 in the ink look, 1 in Realistic. */
export const charLook = { value: 0 };

export interface ToonOptions {
  side?: THREE.Side;
  /** For characters (R3): what the surface is made of. */
  surface?: CharSurface;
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

function weather(m: THREE.MeshToonMaterial, terrain = false): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWMoss = weathering.moss;
    shader.uniforms.uWGrime = weathering.grime;
    shader.uniforms.uWMossColor = weathering.mossColor;
    shader.uniforms.uLookDetail = lookUniforms.detail;
    shader.uniforms.uLookSpec = lookUniforms.spec;
    shader.uniforms.uLookGround = lookUniforms.ground;
    shader.uniforms.uLookWash = lookUniforms.wash;
    shader.uniforms.uMasonry = lookUniforms.masonry;
    shader.uniforms.uGGrass = lookUniforms.grass;
    shader.uniforms.uGSoil = lookUniforms.soil;
    shader.uniforms.uGRock = lookUniforms.rock;
    shader.uniforms.uGSand = lookUniforms.sand;
    shader.uniforms.uGSnow = lookUniforms.snow;
    shader.uniforms.uGSnowline = lookUniforms.snowline;
    shader.uniforms.uGWater = lookUniforms.waterLevel;
    if (terrain) {
      shader.uniforms.uHdOn = lookUniforms.hdOn;
      shader.uniforms.uHdGrass = lookUniforms.hdGrass;
      shader.uniforms.uHdSoil = lookUniforms.hdSoil;
      shader.uniforms.uHdRock = lookUniforms.hdRock;
      shader.uniforms.uHdSand = lookUniforms.hdSand;
    }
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
        uniform float uLookDetail, uLookSpec, uLookGround, uLookWash, uMasonry, uGSnowline, uGWater;
        uniform vec3 uGGrass, uGSoil, uGRock, uGSand, uGSnow;
        varying vec3 vWPos;
        varying vec3 vWNrm;
        float lRough = 1.0;
        ${terrain ? 'uniform float uHdOn;\n        uniform sampler2D uHdGrass, uHdSoil, uHdRock, uHdSand;' : ''}
        ${LOOK_NOISE}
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
          // A coloured-in land paints its own ground: the buildings' moss stays off it (it speckles far off).
          ${terrain ? 'moss *= 1.0 - step(0.001, uLookWash);' : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, uWMossColor * (0.85 + n2 * 0.3), moss * 0.8);
          float vert = 1.0 - abs(wn.y);
          float streak = wN(vec2((vWPos.x + vWPos.z) * 2.3, vWPos.y * 0.15));
          diffuseColor.rgb *= 1.0 - vert * smoothstep(0.5, 0.85, streak) * 0.2 * uWGrime;
          diffuseColor.rgb += step(0.9, wN(vWPos.xy * 6.0 + vWPos.z * 4.0)) * 0.06 * uWGrime;
        }
        ${terrain ? '' : `
        // Drawn masonry (the Anime look): stone, and only stone (the unsaturated colours, not painted
        // wood, cloth or tile), is drawn block by block: courses with staggered joints on walls, slabs
        // on what faces the sky, each block a shade apart. Fades out before it would shimmer.
        if (uMasonry > 0.001) {
          vec3 mc0 = diffuseColor.rgb;
          // Judge the colour as it looks (roughly sRGB): linear light exaggerates how saturated a warm stone is.
          vec3 mSee = sqrt(max(mc0, vec3(0.0)));
          float mHi = max(mSee.r, max(mSee.g, mSee.b)), mLo = min(mSee.r, min(mSee.g, mSee.b));
          float mSat = (mHi - mLo) / max(mHi, 0.001);
          float mK = uMasonry * (1.0 - smoothstep(0.22, 0.4, mSat)) * smoothstep(0.3, 0.5, mHi) * (1.0 - smoothstep(60.0, 130.0, length(vViewPosition)));
          if (mK > 0.001) {
            vec3 mn = normalize(vWNrm);
            bool flatTop = abs(mn.y) > 0.7;
            vec2 mq = flatTop ? vWPos.xz : vec2(abs(mn.x) > abs(mn.z) ? vWPos.z : vWPos.x, vWPos.y);
            vec2 mSize = flatTop ? vec2(1.1, 1.1) : vec2(1.1, 0.5);
            float mRow = floor(mq.y / mSize.y);
            // Each course its own block length and joint offset, so it reads as dressed stone, not brick.
            float mLen = mSize.x * (0.75 + 0.6 * wH(vec2(mRow, 3.7)));
            float mCx = mq.x / mLen + wH(vec2(mRow, 9.1));
            vec2 mBlock = vec2(mLen, mSize.y);
            vec2 mIn = vec2(fract(mCx) * mLen, fract(mq.y / mSize.y) * mSize.y);
            vec2 mEdge = min(mIn, mBlock - mIn);
            vec2 mAA = fwidth(mq) * 1.3 + 0.0001;
            float mJoint = max(1.0 - smoothstep(0.016, 0.016 + mAA.x, mEdge.x), 1.0 - smoothstep(0.016, 0.016 + mAA.y, mEdge.y));
            float mTone = 0.92 + 0.14 * wH(vec2(floor(mCx), mRow) + (flatTop ? 71.0 : 0.0));
            vec3 mc = mix(mc0 * mTone, mc0 * 0.52, mJoint);
            diffuseColor.rgb = mix(mc0, mc, mK);
          }
        }`}
        ${terrain ? `
        // The ground's real colours (R1): grass, soil where it is worn, rock on steep slopes, sand by the water, snow up high.
        float gAmt = max(uLookGround, uLookWash);
        if (gAmt > 0.001) {
          vec3 gn = normalize(vWNrm);
          float slope = 1.0 - gn.y;
          float big = lFbm(vWPos * 0.035), fine = lFbm2(vWPos * 0.55);
          // The fine grain would sparkle far off: let it settle into a flat wash with distance.
          fine = mix(fine, 0.5, smoothstep(30.0, 140.0, length(vViewPosition)));
          float wSoil = smoothstep(0.48, 0.72, big + slope * 0.5);
          float wRock = smoothstep(0.3, 0.5, slope + (big - 0.5) * 0.18);
          float wSand = smoothstep(uGWater + 2.6, uGWater + 0.5, vWPos.y) * (1.0 - smoothstep(0.35, 0.6, slope));
          vec3 g = mix(uGGrass * (0.82 + 0.36 * fine), uGSoil * (0.88 + 0.24 * fine), wSoil);
          g = mix(g, uGRock * (0.78 + 0.44 * fine), wRock);
          g = mix(g, uGSand * (0.92 + 0.16 * fine), wSand);
          // The HD pack (R2): the same blend from scanned pictures, tinted towards this land's colours.
          if (uHdOn > 0.5 && uLookGround > 0.001) {
            vec2 tuv = vWPos.xz * 0.25;
            vec3 an = abs(gn) / max(dot(abs(gn), vec3(1.0)), 0.001);
            vec3 rockT = texture2D(uHdRock, vWPos.zy * 0.2).rgb * an.x + texture2D(uHdRock, vWPos.xz * 0.2).rgb * an.y + texture2D(uHdRock, vWPos.xy * 0.2).rgb * an.z;
            vec3 h = mix(texture2D(uHdGrass, tuv).rgb, texture2D(uHdSoil, tuv * 0.8).rgb, wSoil);
            h = mix(h, rockT, wRock);
            h = mix(h, texture2D(uHdSand, tuv).rgb, wSand);
            g = mix(g, h * mix(vec3(1.0), g / max(vec3(0.05), vec3(dot(g, vec3(0.333)))) * 0.5 + 0.5, 0.35), 0.85);
          }
          g = mix(g, uGSnow * (0.95 + 0.05 * fine), smoothstep(uGSnowline, uGSnowline + 14.0, vWPos.y + big * 12.0) * (1.0 - smoothstep(0.55, 0.8, slope)));
          lRough = mix(lRough, 0.35, smoothstep(uGSnowline, uGSnowline + 14.0, vWPos.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, g, gAmt);
        }` : ''}
        // Surface detail (R1): stone, plaster and bark are never one flat colour up close.
        if (uLookDetail > 0.001) {
          float dn = lFbm(vWPos * 0.9);
          lRough = 0.55 + 0.45 * lN3(vWPos * 3.1);
          diffuseColor.rgb *= mix(1.0, 0.8 + 0.4 * dn, uLookDetail);
          diffuseColor.rgb += (lN3(vWPos * 9.0) - 0.5) * 0.05 * uLookDetail;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Bump from the same noise, in world space, turned into the view-space normal the lighting uses.
        if (uLookDetail > 0.001) {
          vec3 bn = normalize(vWNrm);
          float e = 0.06;
          vec3 bp = vWPos * 1.6;
          vec3 grad = vec3(lFbm2(bp + vec3(e, 0, 0)) - lFbm2(bp - vec3(e, 0, 0)), lFbm2(bp + vec3(0, e, 0)) - lFbm2(bp - vec3(0, e, 0)), lFbm2(bp + vec3(0, 0, e)) - lFbm2(bp - vec3(0, 0, e))) / (2.0 * e);
          grad -= bn * dot(grad, bn);
          normal = normalize(normal - (viewMatrix * vec4(grad * 0.12 * uLookDetail, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        // Sun highlights (R1): a soft specular from the first sun, rougher on rough stone.
        #if NUM_DIR_LIGHTS > 0
        if (uLookSpec > 0.001) {
          vec3 sL = directionalLights[0].direction;
          vec3 sH = normalize(sL + normalize(vViewPosition));
          float sp = pow(max(dot(normal, sH), 0.0), mix(64.0, 14.0, lRough)) * mix(1.0, 0.35, lRough);
          outgoingLight += directionalLights[0].color * sp * uLookSpec * 0.22;
        }
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (terrain ? 'toon-terrain' : 'toon-weather');
}

/** The terrain's material (R1): a toon material that also takes the ground's real colours in the Painted and Realistic looks. */
export function terrainToon(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp() });
  weather(m, true);
  return m;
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

/** How sharply model textures are filtered: anisotropic filtering, set from the renderer (Game). */
export const textureSharpness = { anisotropy: 4 };

/**
 * A model's own texture detail on the game's material: its colour map, filtered to stay sharp when seen at
 * a slant, and its normal map (the folds, stitching and carving the shape alone does not have).
 */
export function modelMaps(mat: THREE.MeshToonMaterial, src: THREE.MeshStandardMaterial): void {
  if (src.map) {
    src.map.anisotropy = textureSharpness.anisotropy;
    mat.map = src.map;
  }
  if (src.normalMap) {
    src.normalMap.anisotropy = textureSharpness.anisotropy;
    mat.normalMap = src.normalMap;
    mat.normalScale.copy(src.normalScale).multiplyScalar(0.85);
  }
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
  const surface = CHAR_SURFACE[opts.surface ?? 'plain'];
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rimLight;
    shader.uniforms.uCharLook = charLook;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float uRim;\nuniform float uCharLook;\n#define CHAR_SURFACE ${surface}\nvoid main() {`)
      .replace('#include <opaque_fragment>', `
        vec3 cV = normalize(vViewPosition);
        float cNV = clamp(dot(normal, cV), 0.0, 1.0);
        // The inker's white rim (K4), fading as the world turns real.
        float rim = smoothstep(0.58, 0.72, 1.0 - cNV) * uRim * (1.0 - uCharLook);
        outgoingLight = mix(outgoingLight, min(diffuseColor.rgb * 1.5 + 0.22, vec3(1.0)), rim);
        // Form (V3): a figure reads as round when its undersides sit in the ground's shade, its edges
        // turn away from the light, and the sky leaves a cool edge on the side the sun misses.
        if (uCharLook > 0.001) {
          vec3 cUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float cSky = dot(normal, cUp) * 0.5 + 0.5;
          float cGraze = pow(1.0 - cNV, 2.5);
          outgoingLight *= mix(1.0, mix(0.5, 1.08, smoothstep(0.0, 1.0, cSky)) * (1.0 - cGraze * 0.4), uCharLook);
          #if NUM_DIR_LIGHTS > 0
          float cAway = clamp(-dot(normal, directionalLights[0].direction), 0.0, 1.0);
          outgoingLight += vec3(0.42, 0.56, 0.82) * pow(1.0 - cNV, 3.5) * cAway * 0.22 * uCharLook;
          #endif
        }
        // Living World characters (R3): each surface answers the sun its own way.
        #if NUM_DIR_LIGHTS > 0 && CHAR_SURFACE > 0
        if (uCharLook > 0.001) {
          vec3 cL = directionalLights[0].direction;
          vec3 cSun = directionalLights[0].color;
          vec3 cH = normalize(cL + cV);
          float cNL = dot(normal, cL);
          float cNH = max(dot(normal, cH), 0.0);
          vec3 add = vec3(0.0);
          #if CHAR_SURFACE == 1
            // Skin: light scatters under it, so the shadow edge glows warm; a soft sheen.
            float wrap = clamp((cNL + 0.45) / 1.45, 0.0, 1.0) - max(cNL, 0.0);
            add += diffuseColor.rgb * vec3(1.0, 0.42, 0.32) * max(wrap, 0.0) * 0.55;
            add += cSun * pow(cNH, 28.0) * 0.07;
          #elif CHAR_SURFACE == 2
            // Hair: a bright band and a tinted second one, the way strands catch the sun.
            add += cSun * pow(cNH, 70.0) * 0.32;
            add += cSun * diffuseColor.rgb * pow(cNH, 14.0) * 0.18;
          #elif CHAR_SURFACE == 3
            // Cloth: a soft sheen at grazing angles (fibres), and the weave catching the light.
            float weave = 0.5 + 0.5 * sin(gl_FragCoord.x * 1.7) * sin(gl_FragCoord.y * 1.7);
            add += diffuseColor.rgb * pow(1.0 - cNV, 3.0) * 0.35 * max(cNL, 0.0);
            outgoingLight *= 1.0 - 0.05 * weave * uCharLook;
          #elif CHAR_SURFACE == 4
            // Metal: a sharp highlight tinted by the metal, and some sky in it.
            add += cSun * diffuseColor.rgb * pow(cNH, 90.0) * 1.4 + diffuseColor.rgb * pow(1.0 - cNV, 2.0) * 0.25;
          #endif
          outgoingLight += add * uCharLook;
        }
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `char-rim-${surface}`;
  return m;
}
