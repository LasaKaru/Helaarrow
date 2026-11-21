import * as THREE from 'three';

/** What the game needs from its post pass, on either renderer. */
export interface PostPass {
  /** Where the scene renders before the pass (null: the pass renders the scene itself). */
  readonly target: THREE.WebGLRenderTarget | null;
  readonly material: { uniforms: Record<string, THREE.IUniform> };
  /**
   * Size the pass: the scene renders at `width`×`height`; the screen is
   * `outWidth`×`outHeight` (K1: a smaller scene is upscaled and sharpened).
   */
  setSize(width: number, height: number, outWidth?: number, outHeight?: number): void;
  /** Render the scene through the pass to the screen. */
  frame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void;
}

/**
 * Single full-screen pass that turns the plain toon render into the
 * ink-on-paper look of the reference (README §18.3):
 *   - depth + colour Sobel edges → ink lines
 *   - luminance hatching (Dream ink)
 *   - paper grain, fibres and vignette
 *   - manga speed lines
 *   - ink-wave palette transition ring
 *   - damage splat and hit flash
 *   - sun shafts, soft ambient shadows, water reflections and cutscene depth of field (I9)
 *   - contrast-adaptive sharpening, which also upscales a scene rendered
 *     below screen resolution (K1)
 */
export class InkPost implements PostPass {
  readonly target: THREE.WebGLRenderTarget;
  readonly material: THREE.ShaderMaterial;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(width: number, height: number, samples: number) {
    this.target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
    });
    this.target.depthTexture = new THREE.DepthTexture(width, height);
    this.target.depthTexture.type = THREE.UnsignedIntType;

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uOutRes: { value: new THREE.Vector2(width, height) },
        uSharpen: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 2000 },
        uLine: { value: new THREE.Color(0x111111) },
        uPaper: { value: new THREE.Color(0xefede6) },
        uLineStrength: { value: 1 },
        // The Living World (R1): filmic tone mapping and aerial perspective, 0 in the ink look.
        uTone: { value: 0 },
        uAerial: { value: 0 },
        uRealSky: { value: 0 },
        uGrain: { value: 0.07 },
        uVignette: { value: 0.28 },
        uHatch: { value: 0 },
        uCalm: { value: 0 },
        uSaturation: { value: 1 },
        uSpeed: { value: 0 },
        uWave: { value: 1 },
        uWaveColor: { value: new THREE.Color(0x111111) },
        uDamage: { value: 0 },
        uDamageDir: { value: new THREE.Vector2(0, -1) },
        uFlash: { value: 0 },
        uLowHealth: { value: 0 },
        uTime: { value: 0 },
        uCvd: { value: 0 },
        uRain: { value: 0 },
        uDust: { value: 0 },
        uSnow: { value: 0 },
        uDrift: { value: 0 },
        uDriftColor: { value: new THREE.Color(0xd8602a) },
        uWindDir: { value: 0 },
        uHaze: { value: 0 },
        uHazeFar: { value: 200 },
        uHazeColor: { value: new THREE.Color(0xe4e7e6) },
        // Lighting and water (I9): camera matrices to rebuild world positions from depth.
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uViewProj: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunUv: { value: new THREE.Vector2(0.5, 0.5) },
        uSunColor: { value: new THREE.Color(0xffe2a8) },
        uSkyTop: { value: new THREE.Color(0xdfe6ea) },
        uSkyBottom: { value: new THREE.Color(0xf2efe6) },
        uShafts: { value: 0 },
        uShaftSamples: { value: 0 },
        uAO: { value: 0 },
        uAOSamples: { value: 0 },
        uWaterOn: { value: 0 },
        uWaterLevel: { value: 0 },
        uWaterRect: { value: new THREE.Vector4() },
        uReflect: { value: 0 },
        uReflectSteps: { value: 0 },
        uDof: { value: 0 },
        uFocus: { value: 10 },
        uFocusRange: { value: 6 },
        // Per-land colour grade and valley fog (P3).
        uGrade: { value: 0 },
        uGradeLift: { value: new THREE.Vector3() },
        uGradeGain: { value: new THREE.Vector3(1, 1, 1) },
        uGradeContrast: { value: 1 },
        uGradeSat: { value: 1 },
        uValley: { value: 0 },
        uValleyTop: { value: -1e4 },
        uValleyColor: { value: new THREE.Color(0xe8ebe8) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform vec2 uResolution, uOutRes;
        uniform float uSharpen;
        uniform float uNear, uFar;
        uniform vec3 uLine, uPaper, uWaveColor;
        uniform float uLineStrength, uGrain, uVignette, uHatch, uSaturation, uCalm;
        uniform float uTone, uAerial, uRealSky;
        uniform float uSpeed, uWave, uDamage, uFlash, uLowHealth, uTime;
        uniform vec2 uDamageDir;
        uniform float uCvd;
        uniform float uRain, uDust, uWindDir, uHaze, uHazeFar, uSnow, uDrift;
        uniform vec3 uHazeColor, uDriftColor;
        uniform mat4 uInvProj, uCamWorld, uViewProj;
        uniform vec3 uCamPos, uSunDir, uSunColor, uSkyTop, uSkyBottom;
        uniform vec2 uSunUv;
        uniform float uShafts, uShaftSamples, uAO, uAOSamples;
        uniform float uWaterOn, uWaterLevel, uReflect, uReflectSteps;
        uniform vec4 uWaterRect;
        uniform float uDof, uFocus, uFocusRange;
        uniform float uGrade, uGradeContrast, uGradeSat, uValley, uValleyTop;
        uniform vec3 uGradeLift, uGradeGain, uValleyColor;

        // Daltonize (Fidaner et al.): simulate the colour-vision deficiency in LMS space and
        // shift the lost contrast into channels the viewer can see.
        vec3 daltonize(vec3 c, float mode) {
          vec3 lms = vec3(
            dot(c, vec3(17.8824, 43.5161, 4.11935)),
            dot(c, vec3(3.45565, 27.1554, 3.86714)),
            dot(c, vec3(0.0299566, 0.184309, 1.46709)));
          vec3 s = lms;
          if (mode < 1.5) s.x = 2.02344 * lms.y - 2.52581 * lms.z;
          else if (mode < 2.5) s.y = 0.494207 * lms.x + 1.24827 * lms.z;
          else s.z = -0.395913 * lms.x + 0.801109 * lms.y;
          vec3 sim = vec3(
            dot(s, vec3(0.0809444479, -0.130504409, 0.116721066)),
            dot(s, vec3(-0.0102485335, 0.0540193266, -0.113614708)),
            dot(s, vec3(-0.000365296938, -0.00412161469, 0.693511405)));
          vec3 err = c - sim;
          return clamp(c + vec3(0.0, 0.7 * err.r + err.g, 0.7 * err.r + err.b), 0.0, 1.0);
        }
        varying vec2 vUv;

        float linearDepth(vec2 uv) {
          float z = texture2D(tDepth, uv).x;
          float ndc = z * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
        }
        /** World-space direction of the view ray through a screen point. */
        vec3 viewDir(vec2 p) {
          vec4 v = uInvProj * vec4(p * 2.0 - 1.0, 1.0, 1.0);
          return normalize((uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz);
        }
        vec3 camForward() { return normalize((uCamWorld * vec4(0.0, 0.0, -1.0, 0.0)).xyz); }
        float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }

        float fbm(vec2 p) {
          float a = 0.5, s = 0.0;
          for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; }
          return s;
        }
        /** How bright the day is: the painted sky's brightness against a daytime one. */
        float dayLight() { return clamp(luma(mix(uSkyBottom, uSkyTop, 0.5)) / 0.9, 0.08, 1.15); }
        /**
         * The living sky (V1) along a view direction: a three-band gradient with warm haze round the
         * sun, the sun's disc and halo, drifting cumulus lit from the sun's side (thicker in rain),
         * thin cirrus above, and stars at night. \`detail\` 0 skips the clouds' fine octaves (reflections).
         */
        vec3 livingSky(vec3 vd, float day, float detail) {
          float hgt = clamp(vd.y, 0.0, 1.0);
          vec3 sunD = normalize(uSunDir);
          float sunA = max(dot(vd, sunD), 0.0);
          float murk = clamp(uRain + uSnow * 0.7, 0.0, 1.0);
          vec3 sky = mix(vec3(0.78, 0.86, 0.93), vec3(0.38, 0.61, 0.90), smoothstep(0.0, 0.28, hgt));
          sky = mix(sky, vec3(0.15, 0.35, 0.72), smoothstep(0.2, 0.95, hgt));
          sky = mix(sky, vec3(0.56, 0.60, 0.65), murk * 0.75);
          sky += vec3(1.0, 0.70, 0.40) * pow(sunA, 6.0) * 0.22 * (1.0 - hgt) * (1.0 - murk);
          sky *= day;
          sky += uSunColor * (smoothstep(0.99935, 0.99975, sunA) * 2.5 + pow(sunA, 220.0) * 0.55 + pow(sunA, 14.0) * 0.14) * day * (1.0 - murk * 0.85);
          float night = 1.0 - smoothstep(0.12, 0.45, day);
          if (night > 0.01 && vd.y > 0.0) {
            vec2 sp = vd.xz / (vd.y + 0.35) * 110.0;
            float h = hash(floor(sp));
            vec2 f = fract(sp) - 0.5;
            float star = step(0.992, h) * smoothstep(0.35, 0.05, length(f));
            sky += vec3(0.85, 0.92, 1.0) * star * night * (0.55 + 0.45 * sin(uTime * 2.0 + h * 40.0)) * (1.0 - murk);
          }
          if (vd.y > 0.012) {
            vec2 cp = vd.xz / (vd.y + 0.09) * 1.25 + uTime * vec2(0.006, 0.003);
            float base = fbm(cp);
            float fine = detail > 0.5 ? fbm(cp * 3.1 + 7.0) : 0.5;
            float dens = smoothstep(mix(0.52, 0.30, murk), mix(0.76, 0.58, murk), base + 0.14 * (fine - 0.5));
            // Lit where the cloud thins toward the sun, shaded in its belly.
            float toward = fbm(cp + sunD.xz * 0.16);
            float shade = clamp(0.62 + (base - toward) * 2.6 + (fine - 0.5) * 0.3, 0.0, 1.0);
            vec3 cl = mix(vec3(0.56, 0.61, 0.70), vec3(1.0, 0.985, 0.96), shade);
            cl = mix(cl, vec3(0.42, 0.45, 0.50), murk * 0.7) * (0.3 + 0.7 * day);
            cl += uSunColor * pow(sunA, 8.0) * 0.22 * day * (1.0 - murk);
            float fade = smoothstep(0.012, 0.17, vd.y);
            sky = mix(sky, cl, dens * fade * 0.94);
            float cirrus = smoothstep(0.56, 0.86, fbm(cp * vec2(0.3, 1.7) + 31.0)) * 0.3 * fade * (1.0 - murk);
            sky = mix(sky, vec3(1.0, 0.99, 0.97) * day, cirrus * (1.0 - dens));
          }
          return sky;
        }

        /**
         * Contrast-adaptive sharpening (after AMD's CAS): each pixel pushes away from its four
         * neighbours, less where the local contrast is already high, so edges crisp up without
         * halos. With a scene rendered below screen size this is the upscaler (K1).
         */
        vec3 sharpSample(vec2 p, vec2 t) {
          vec3 c = texture2D(tColor, p).rgb;
          if (uSharpen < 0.001) return c;
          vec3 a = texture2D(tColor, p + vec2(0.0, -t.y)).rgb;
          vec3 b = texture2D(tColor, p + vec2(-t.x, 0.0)).rgb;
          vec3 r = texture2D(tColor, p + vec2(t.x, 0.0)).rgb;
          vec3 e = texture2D(tColor, p + vec2(0.0, t.y)).rgb;
          vec3 mn = min(c, min(min(a, b), min(r, e)));
          vec3 mx = max(c, max(max(a, b), max(r, e)));
          vec3 amp = sqrt(clamp(min(mn, 2.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
          vec3 w = amp * (-1.0 / mix(8.0, 4.5, uSharpen));
          return max((c + (a + b + r + e) * w) / (1.0 + 4.0 * w), 0.0);
        }

        void main() {
          vec2 texel = 1.0 / uResolution;
          // "Boiling" line wobble: a tiny jitter that updates ~8 times a second. It moves the ink
          // lines only: sampling the picture off-centre blurred everything (K1).
          float boil = floor(uTime * 8.0);
          vec2 wob = (vec2(noise(vUv * 40.0 + boil), noise(vUv * 40.0 - boil)) - 0.5) * texel * 1.2;
          vec2 uv = vUv + wob;

          vec3 col = sharpSample(vUv, texel);
          float d = linearDepth(uv);
          float farPx = step(uFar * 0.95, d);

          // Depth of field in cutscenes (I9): what the shot looks at stays sharp.
          float coc = 0.0;
          if (uDof > 0.001) {
            coc = clamp(abs(d - uFocus) / uFocusRange - 0.15, 0.0, 1.0) * uDof;
            if (coc > 0.02) {
              vec3 acc = col;
              float wsum = 1.0;
              for (int i = 0; i < 12; i++) {
                float a = float(i) * 2.39996;
                vec2 su = uv + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 12.0) * coc * 6.0 * texel;
                float sd = linearDepth(su);
                // Keep the sharp subject from smearing into the blur behind it.
                float wt = (sd < d - 1.0 && abs(sd - uFocus) < uFocusRange * 0.3) ? 0.15 : 1.0;
                acc += texture2D(tColor, su).rgb * wt;
                wsum += wt;
              }
              col = acc / wsum;
            }
          }

          // Water (I9): lakes, rivers and the sea mirror the sky and the land, with ripples and Fresnel.
          // The view ray meets the water plane in front of whatever the depth buffer saw there.
          float water = 0.0;
          if (uWaterOn > 0.5 && uCamPos.y > uWaterLevel) {
            vec3 dir = viewDir(uv);
            float tw = dir.y < -0.0005 ? (uWaterLevel - uCamPos.y) / dir.y : -1.0;
            vec3 wp = uCamPos + dir * tw;
            float ts = d / max(dot(dir, camForward()), 0.05);
            if (tw > 0.0 && tw < ts + 0.6 && wp.x > uWaterRect.x && wp.x < uWaterRect.y && wp.z > uWaterRect.z && wp.z < uWaterRect.w) {
              water = 1.0;
              vec3 V = normalize(wp - uCamPos);
              float day = dayLight();
              // How deep the water is here (V2): the depth buffer holds the bed under the surface.
              float bedY = farPx > 0.5 ? uWaterLevel - 30.0 : uCamPos.y + dir.y * ts;
              float deep = max(uWaterLevel - bedY, 0.0);
              float nearW = 1.0 - smoothstep(60.0, 260.0, tw);
              vec2 rp = wp.xz * 0.18;
              float n1 = noise(rp + uTime * vec2(0.35, 0.22));
              float n2 = noise(rp * 2.3 - uTime * vec2(0.18, 0.41));
              float n3 = noise(rp * 5.1 + uTime * vec2(0.5, -0.3));
              float chop = mix(1.0, 1.7, uRealSky) * (0.45 + 0.55 * nearW);
              vec3 nrm = normalize(vec3(((n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.08 + (n3 - 0.5) * 0.05) * chop, 1.0, ((n2 - 0.5) * 0.16 + (n1 - 0.5) * 0.08 + (n3 - 0.5) * 0.05) * chop));
              // The water's own colour: turquoise over the shallows where the bed shows through, deep blue further out.
              float murkW = 1.0 - exp(-deep * 0.9);
              vec3 body = mix(vec3(0.20, 0.62, 0.60), vec3(0.03, 0.22, 0.40), murkW) * day;
              col = mix(col, mix(col, body, 0.55 + 0.45 * murkW), uRealSky);
              // A coloured-in land (uCalm): the water is a blue-grey wash, paler at the edges, deeper further out.
              col = mix(col, mix(vec3(0.46, 0.62, 0.7), vec3(0.24, 0.4, 0.54), murkW) * day, 0.8 * uCalm * (1.0 - uRealSky));
              vec3 R = reflect(V, nrm);
              float fres = mix(0.12, 0.85, pow(1.0 - clamp(-V.y, 0.0, 1.0), mix(3.0, 4.2, uRealSky)));
              vec3 refl = mix(uSkyBottom, uSkyTop, smoothstep(0.0, 0.6, R.y));
              refl += uSunColor * pow(max(dot(R, uSunDir), 0.0), 240.0) * 1.6;
              if (uRealSky > 0.001) refl = mix(refl, livingSky(normalize(vec3(R.x, abs(R.y) + 0.02, R.z)), day, 0.0), uRealSky);
              if (uReflectSteps > 0.5) {
                float t = 1.5;
                for (int i = 0; i < 24; i++) {
                  if (float(i) >= uReflectSteps) break;
                  vec3 q = wp + R * t;
                  vec4 clip = uViewProj * vec4(q, 1.0);
                  if (clip.w <= 0.1) break;
                  vec2 su = clip.xy / clip.w * 0.5 + 0.5;
                  if (su.x < 0.0 || su.x > 1.0 || su.y < 0.0 || su.y > 1.0) break;
                  float sd = linearDepth(su);
                  if (sd < uFar * 0.95 && clip.w > sd + 0.3 && clip.w - sd < t * 0.5 + 3.0) {
                    // Rippled, and faded toward the screen's edge where the reflection runs out (P3).
                    float edgeF = smoothstep(0.0, 0.08, min(min(su.x, 1.0 - su.x), min(su.y, 1.0 - su.y)));
                    refl = mix(refl, texture2D(tColor, clamp(su + nrm.xz * 0.012, vec2(0.001), vec2(0.999))).rgb, edgeF);
                    break;
                  }
                  t *= 1.5;
                }
              }
              // A wash, not a mirror: a little greyer and darker than the world above.
              refl = mix(vec3(luma(refl)), refl, 0.8) * 0.92;
              col = mix(col, refl, fres * uReflect);
              // Sun glitter on the ripples (P3).
              float glint = pow(max(dot(R, uSunDir), 0.0), 60.0) * step(0.74, noise(wp.xz * 3.0 + uTime * vec2(1.3, 0.9)));
              col += uSunColor * glint * 0.55 * uReflect * (1.0 - smoothstep(40.0, 220.0, d));
              // Pale ripple strokes drifting on the near water.
              float dash = step(0.8, noise(vec2(wp.x * 0.9 + uTime * 0.6, wp.z * 3.5))) * (1.0 - smoothstep(30.0, 120.0, d));
              col = mix(col, uPaper, dash * 0.3 * uReflect * (1.0 - uRealSky * 0.7));
              // Foam where the water meets the land (V2): a ragged white edge and thin lines washing in.
              float lap = noise(wp.xz * 1.4 + uTime * vec2(0.25, 0.18));
              float edgeFoam = 1.0 - smoothstep(0.08, 0.7, deep + (lap - 0.5) * 0.5);
              float lines = smoothstep(0.72, 1.0, sin(deep * 8.0 - uTime * 1.5 + lap * 5.0)) * (1.0 - smoothstep(0.5, 2.2, deep)) * 0.7;
              float foam = clamp(edgeFoam + lines, 0.0, 1.0) * step(0.001, deep) * (1.0 - farPx) * (0.35 + 0.65 * nearW);
              col = mix(col, mix(uPaper, vec3(0.97, 0.99, 1.0) * day, uRealSky), foam * mix(0.4, 0.9, uRealSky));
            }
          }

          // Soft ambient shadows (I9): a light ink wash where surfaces meet.
          if (uAO > 0.001 && farPx < 0.5 && water < 0.5) {
            float rad = clamp(22.0 / d, 1.5, 12.0);
            float occ = 0.0;
            float spin = hash(gl_FragCoord.xy) * 6.2831853;
            for (int i = 0; i < 12; i++) {
              if (float(i) >= uAOSamples) break;
              float a = float(i) * 2.39996 + spin;
              vec2 su = uv + vec2(cos(a), sin(a)) * ((float(i) + 0.5) / uAOSamples) * rad * 3.0 * texel;
              float diff = d - linearDepth(su);
              occ += smoothstep(0.06, 0.5, diff) * (1.0 - smoothstep(1.2, 3.5, diff));
            }
            col *= 1.0 - occ / max(uAOSamples, 1.0) * uAO * 0.85;
          }

          // Line width grows slightly for near objects.
          float w = mix(1.25, 0.8, smoothstep(5.0, 120.0, d));
          vec2 o = texel * w;

          float d00 = linearDepth(uv + vec2(-o.x, -o.y));
          float d10 = linearDepth(uv + vec2(0.0, -o.y));
          float d20 = linearDepth(uv + vec2(o.x, -o.y));
          float d01 = linearDepth(uv + vec2(-o.x, 0.0));
          float d21 = linearDepth(uv + vec2(o.x, 0.0));
          float d02 = linearDepth(uv + vec2(-o.x, o.y));
          float d12 = linearDepth(uv + vec2(0.0, o.y));
          float d22 = linearDepth(uv + vec2(o.x, o.y));
          // Laplacian of linear depth: ~0 on planes (no false lines on the
          // ground at grazing angles), large across silhouettes.
          float lap = (d00 + d10 + d20 + d01 + d21 + d02 + d12 + d22) - 8.0 * d;
          // Only the nearer side of a silhouette inks, giving one crisp line.
          float depthEdge = max(lap, 0.0) / max(d, 0.001);
          // A coloured-in land (uCalm) leaves the distance loose: only big shapes keep their outline far off.
          float calmFar = uCalm * smoothstep(70.0, 260.0, d);
          depthEdge = smoothstep(0.25 + calmFar * 0.9, 0.6 + calmFar * 1.4, depthEdge);

          float l00 = luma(texture2D(tColor, uv + vec2(-o.x, -o.y)).rgb);
          float l20 = luma(texture2D(tColor, uv + vec2(o.x, -o.y)).rgb);
          float l02 = luma(texture2D(tColor, uv + vec2(-o.x, o.y)).rgb);
          float l22 = luma(texture2D(tColor, uv + vec2(o.x, o.y)).rgb);
          float colorEdge = abs(l00 - l22) + abs(l20 - l02);
          colorEdge = smoothstep(0.18, 0.42, colorEdge) * 0.7;
          colorEdge *= 1.0 - uCalm * smoothstep(45.0, 150.0, d);

          // Sky (far plane) gets no colour edges, so the horizon reads as one clean stroke.
          float isSky = step(uFar * 0.95, d);
          float edge = max(depthEdge, colorEdge * (1.0 - isSky));
          // Wet weather: the ink runs. A second, shorter line drips below each edge.
          if (uRain > 0.001) {
            float run = (2.0 + noise(vec2(vUv.x * uResolution.x * 0.15, 3.7)) * 9.0) * uRain;
            vec2 ru = uv + vec2(0.0, texel.y * run);
            float rd = linearDepth(ru);
            float rl = linearDepth(ru + vec2(o.x, 0.0)) + linearDepth(ru - vec2(o.x, 0.0))
              + linearDepth(ru + vec2(0.0, o.y)) + linearDepth(ru - vec2(0.0, o.y)) - 4.0 * rd;
            float drip = smoothstep(0.25, 0.6, max(rl, 0.0) / max(rd, 0.001) * 2.0);
            edge = max(edge, drip * 0.55 * uRain * (1.0 - smoothstep(0.0, 1.0, run / 11.0) * 0.5));
          }
          // Fade lines into the distance like an unfinished sketch (and out of focus in cutscenes).
          edge *= 1.0 - smoothstep(350.0, 900.0, d) * 0.85;
          edge *= 1.0 - coc * 0.8;
          edge *= uLineStrength;

          // Saturation control (Azure ink is near-greyscale).
          float L = luma(col);
          col = mix(vec3(L), col, uSaturation);

          // Hatching for the Dream ink: diagonal strokes in darker tones.
          if (uHatch > 0.001) {
            vec2 sp = gl_FragCoord.xy;
            float h1 = step(0.55, fract((sp.x + sp.y) / 6.0));
            float h2 = step(0.55, fract((sp.x - sp.y) / 7.0));
            float dark = 1.0 - smoothstep(0.25, 0.75, L);
            float hatch = h1 * step(0.2, dark) + h2 * step(0.55, dark);
            col = mix(col, uLine, clamp(hatch, 0.0, 1.0) * 0.35 * uHatch * (1.0 - isSky));
          }

          col = mix(col, uLine, clamp(edge, 0.0, 1.0));

          // Weather haze: mist, rain and sand swallow the distance, lines and all.
          if (uHaze > 0.001) {
            float hz = smoothstep(6.0, uHazeFar, d) * (0.85 + 0.15 * noise(vUv * 6.0 + uTime * 0.05));
            col = mix(col, uHazeColor, clamp(hz, 0.0, 1.0) * uHaze);
          }

          // Valley fog (P3): mist lying in the low ground, drifting slowly.
          if (uValley > 0.001 && farPx < 0.5) {
            vec3 vd = viewDir(uv);
            float tt = d / max(dot(vd, camForward()), 0.05);
            vec3 fp = uCamPos + vd * tt;
            float below = clamp((uValleyTop - fp.y) / 6.0, 0.0, 1.0);
            float camBelow = clamp((uValleyTop - uCamPos.y) / 6.0, 0.0, 1.0);
            float thick = max(below, camBelow * 0.6) * (1.0 - exp(-tt * 0.012));
            float drift = 0.7 + 0.3 * noise(fp.xz * 0.02 + uTime * vec2(0.03, 0.017));
            col = mix(col, uValleyColor, clamp(thick * drift, 0.0, 1.0) * uValley);
          }

          // Sun shafts (I9): rays through the gaps in the skyline, as a pale gold wash.
          if (uShafts > 0.001) {
            vec2 toSun = uSunUv - vUv;
            vec2 stepv = toSun / max(uShaftSamples, 1.0);
            vec2 sp = vUv + stepv * hash(gl_FragCoord.xy + uTime);
            float rays = 0.0, decay = 1.0;
            for (int i = 0; i < 24; i++) {
              if (float(i) >= uShaftSamples) break;
              sp += stepv;
              rays += step(uFar * 0.95, linearDepth(clamp(sp, vec2(0.001), vec2(0.999)))) * decay;
              decay *= 0.93;
            }
            rays /= max(uShaftSamples, 1.0) * 0.45;
            vec2 rel = (vUv - uSunUv) * vec2(uResolution.x / uResolution.y, 1.0);
            float fall = 1.0 - smoothstep(0.0, 0.95, length(rel));
            float streak = 0.7 + 0.3 * noise(vec2(atan(rel.y, rel.x) * 24.0, 0.5));
            // The painted red sun keeps its colour under the glow.
            float disc = smoothstep(0.2, 0.45, col.r - max(col.g, col.b));
            float shaft = clamp(rays * fall * streak, 0.0, 1.0) * uShafts * (1.0 - disc * 0.85);
            col = 1.0 - (1.0 - col) * (1.0 - uSunColor * shaft * 0.75);
          }

          // This land's colour grade (P3): lift in the shadows, gain in the lights, contrast, saturation.
          if (uGrade > 0.001) {
            vec3 gc = col * uGradeGain + uGradeLift * (1.0 - col);
            gc = (gc - 0.5) * uGradeContrast + 0.5;
            gc = mix(vec3(luma(gc)), gc, uGradeSat);
            col = mix(col, clamp(gc, 0.0, 1.0), uGrade);
          }

          // The Living World (R1): a real sky behind the painted clouds, distance fading into it,
          // then a filmic curve (ACES, Narkowicz's fit) applied in linear light.
          vec3 realHorizon = vec3(0.72, 0.80, 0.88);
          if (uRealSky > 0.001) {
            vec3 vd = viewDir(uv);
            float hgt = clamp(vd.y, 0.0, 1.0);
            // Follow the palette's day and night: the painted sky's brightness against a daytime one.
            float day = dayLight();
            realHorizon = mix(realHorizon, vec3(0.56, 0.60, 0.65), clamp(uRain + uSnow * 0.7, 0.0, 1.0) * 0.75) * day;
            if (isSky > 0.5) {
              vec3 sky = livingSky(vd, day, 1.0);
              // What the scroll painted there (whatever differs from its sky gradient): the far ridges stay,
              // hazed into the distance; the ink clouds and the flat sun give way as the look grows real.
              float drawn = clamp(length(col - mix(uSkyBottom, uSkyTop, smoothstep(0.0, 0.6, hgt))) * 3.5, 0.0, 1.0);
              float ridge = 1.0 - smoothstep(0.085, 0.12, vd.y);
              float keep = drawn * max(ridge, 1.0 - smoothstep(0.5, 0.95, uRealSky));
              vec3 kept = mix(col * vec3(0.97, 0.99, 1.03), mix(col, realHorizon, 0.72), ridge * uRealSky);
              sky = mix(sky, kept, keep);
              col = mix(col, sky, uRealSky);
            }
          }
          if (uAerial > 0.001 && isSky < 0.5) {
            // Air between you and the distance (V5): thicker low down than up high, warm where you look
            // toward the sun and cool away from it, the way far hills step back in layers.
            vec3 ad = viewDir(uv);
            float low = mix(1.0, exp(-max(uCamPos.y + ad.y * d, 0.0) * 0.012) * 1.25, uRealSky);
            float air = 1.0 - exp(-d * 0.0019 * low);
            float sunSide = pow(max(dot(ad, normalize(uSunDir)), 0.0), 4.0);
            vec3 haze = mix(uSkyBottom, realHorizon, uRealSky);
            haze = mix(haze, haze * vec3(1.10, 0.98, 0.84) + uSunColor * 0.06, sunSide * uRealSky * 0.7);
            col = mix(col, haze, air * uAerial * 0.85);
          }
          if (uTone > 0.001) {
            vec3 lin = pow(max(col, vec3(0.0)), vec3(2.2)) * 1.1;
            vec3 tm = clamp((lin * (2.51 * lin + 0.03)) / (lin * (2.43 * lin + 0.59) + 0.14), 0.0, 1.0);
            col = mix(col, pow(tm, vec3(1.0 / 2.2)), uTone);
          }

          // Paper: grain + long fibres.
          float g = hash(gl_FragCoord.xy + fract(uTime * 0.37) * 97.0) - 0.5;
          float fib = noise(vec2(gl_FragCoord.x * 0.02, gl_FragCoord.y * 0.6)) - 0.5;
          col += (g * 0.6 + fib * 0.4) * uGrain;

          // Manga speed lines.
          if (uSpeed > 0.001) {
            vec2 c = vUv - 0.5;
            c.x *= uResolution.x / uResolution.y;
            float r = length(c);
            float a = atan(c.y, c.x);
            float band = floor(a * 60.0 / 6.2831853);
            float rnd = hash(vec2(band, floor(uTime * 14.0)));
            float lineMask = step(0.62, rnd) * smoothstep(0.28, 0.75, r);
            float thin = 1.0 - smoothstep(0.0, 0.35, abs(fract(a * 60.0 / 6.2831853) - 0.5));
            col = mix(col, uLine, lineMask * thin * uSpeed * 0.75);
          }

          // Rain: slanted brush streaks in two depths, falling.
          if (uRain > 0.001) {
            vec2 rp = gl_FragCoord.xy / uOutRes.y;
            for (int layer = 0; layer < 2; layer++) {
              float fl = float(layer);
              float dens = mix(90.0, 55.0, fl);
              vec2 q = rp;
              q.x += q.y * (0.12 + uWindDir * 0.25);
              float cx = floor(q.x * dens);
              float fx = fract(q.x * dens);
              float yy = q.y * mix(1.6, 1.1, fl) + uTime * mix(2.6, 3.4, fl) + hash(vec2(cx, fl)) * 10.0;
              float cell = floor(yy * 3.0);
              float fy = fract(yy * 3.0);
              float on = step(mix(0.82, 0.88, fl), hash(vec2(cx, cell + fl * 31.0)));
              float streak = on * (1.0 - smoothstep(0.0, mix(0.08, 0.12, fl), abs(fx - 0.5))) * smoothstep(0.0, 0.25, fy) * (1.0 - smoothstep(0.55, 0.75, fy));
              col = mix(col, uLine, streak * mix(0.28, 0.42, fl) * uRain);
            }
          }
          // Snowfall: soft round flakes in three depths, drifting and swaying down.
          if (uSnow > 0.001) {
            vec2 sp = gl_FragCoord.xy / uOutRes.y;
            for (int layer = 0; layer < 3; layer++) {
              float fl = float(layer);
              float dens = mix(26.0, 11.0, fl / 2.0);
              vec2 q = sp * dens;
              q.y += uTime * mix(0.9, 1.8, fl / 2.0);
              q.x += uTime * uWindDir * mix(0.4, 1.2, fl / 2.0) + sin(q.y * 0.7 + fl * 3.0) * 0.35;
              vec2 cell = floor(q);
              vec2 f = fract(q) - 0.5;
              float on = step(0.55, hash(cell + fl * 17.0));
              vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
              float r = mix(0.06, 0.13, fl / 2.0);
              float flake = on * (1.0 - smoothstep(r * 0.6, r, length(f - off * 0.6)));
              col = mix(col, vec3(1.0), flake * mix(0.55, 0.9, fl / 2.0) * uSnow);
            }
          }
          // Falling blossom or autumn leaves: a few tumbling flecks of colour.
          if (uDrift > 0.001) {
            vec2 sp = gl_FragCoord.xy / uOutRes.y;
            for (int layer = 0; layer < 2; layer++) {
              float fl = float(layer);
              float dens = mix(9.0, 5.0, fl);
              vec2 q = sp * dens;
              q.y += uTime * mix(0.35, 0.6, fl);
              q.x += uTime * (0.25 + uWindDir * 0.5) + sin(q.y * 1.3 + fl) * 0.4;
              vec2 cell = floor(q);
              vec2 f = fract(q) - 0.5;
              float on = step(0.86, hash(cell + 11.0 + fl * 5.0));
              float a = uTime * (1.5 + hash(cell) * 2.0) + hash(cell + 2.0) * 6.28;
              vec2 g = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f - (vec2(hash(cell + 4.0), hash(cell + 9.0)) - 0.5) * 0.5);
              g.x *= 0.45 + 0.55 * abs(sin(a * 0.7));
              float leaf = on * (1.0 - smoothstep(0.05, 0.08, length(g * vec2(1.0, 1.8))));
              col = mix(col, mix(uDriftColor, uDriftColor * 0.7, hash(cell + 6.0)), leaf * 0.85 * uDrift);
            }
          }
          // Sandstorm: warm grit blowing sideways in long bands.
          if (uDust > 0.001) {
            vec2 dp = gl_FragCoord.xy / uOutRes.y;
            float band = noise(vec2(dp.x * 3.0 - uTime * 1.6 * sign(uWindDir + 0.001), dp.y * 22.0));
            float grit = step(0.93, hash(floor(gl_FragCoord.xy / 2.0) + floor(uTime * 20.0)));
            col = mix(col, vec3(0.82, 0.66, 0.44), (smoothstep(0.45, 0.9, band) * 0.22 + grit * 0.25) * uDust);
          }

          // Ink-wave ring sweeping out from the centre on ink swaps.
          if (uWave < 0.999) {
            vec2 c = vUv - 0.5;
            c.x *= uResolution.x / uResolution.y;
            // Ragged brush ring: noisy edge, dry-brush streaks, crisp falloff.
            float ang = atan(c.y, c.x);
            float r = length(c) + (noise(vec2(ang * 3.0, uTime * 2.0)) - 0.5) * 0.06;
            float front = uWave * 1.35;
            float band = abs(r - front);
            float streak = step(0.35, noise(vec2(ang * 40.0, r * 6.0)));
            float ring = (1.0 - smoothstep(0.015, 0.035, band)) * mix(0.55, 1.0, streak) * (1.0 - uWave * uWave);
            col = mix(col, uWaveColor, ring);
          }

          // Vignette.
          vec2 vc = vUv - 0.5;
          float vig = smoothstep(0.35, 0.85, length(vc * vec2(1.0, 0.85)));
          col = mix(col, col * 0.62, vig * uVignette * 2.0);

          // Directional damage splat (red ink at the screen edge).
          if (uDamage > 0.001) {
            vec2 dc = vUv - 0.5;
            float facing = max(0.0, dot(normalize(dc + 1e-5), uDamageDir));
            float rim = smoothstep(0.25, 0.7, length(dc));
            float blot = smoothstep(0.35, 0.6, noise(vUv * 7.0 + 3.1) + rim * 0.4);
            col = mix(col, vec3(0.86, 0.04, 0.12), blot * rim * (0.35 + facing * 0.65) * uDamage);
          }
          if (uLowHealth > 0.001) {
            float rim = smoothstep(0.3, 0.75, length(vUv - 0.5));
            float pulse = 0.6 + 0.4 * sin(uTime * 6.0);
            col = mix(col, vec3(0.55, 0.0, 0.05), rim * uLowHealth * pulse * 0.6);
          }
          col = mix(col, vec3(1.0), uFlash);
          if (uCvd > 0.5) col = daltonize(col, uCvd);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  setSize(width: number, height: number, outWidth = width, outHeight = height): void {
    this.target.setSize(width, height);
    this.material.uniforms.uResolution.value.set(width, height);
    this.material.uniforms.uOutRes.value.set(outWidth, outHeight);
  }

  frame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}
