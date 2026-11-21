/**
 * The illustrated title screen (a setting): the key art of the archer on the hill, brought to life.
 * One small WebGL pass over the picture moves only the parts that would move in the wind: the cape,
 * the headband's tails and the grass, each waving more the further it is from where it is held. Over
 * it, the red sun breathes, petals drift across, ink splashes in when the screen opens, and the whole
 * picture eases slowly closer. With reduced motion (or no WebGL) the picture simply stands still.
 *
 * Regions are in the picture's own coordinates (0..1 across, 0..1 down), measured on the key art.
 */

const ART = 'brand/menu-art.jpg';
/** The picture's aspect (width / height). */
const ASPECT = 2048 / 1143;

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; vUv.y = 1.0 - vUv.y; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform sampler2D uArt;
uniform float uTime, uFit, uIntro;
uniform vec2 uView;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
// Soft box mask: 1 inside [a, b], easing out over e.
float box(vec2 p, vec2 a, vec2 b, float e) { vec2 q = smoothstep(a - e, a, p) * (1.0 - smoothstep(b, b + e, p)); return q.x * q.y; }
void main() {
  // Cover the screen with the picture, keeping the archer in view; ease slowly closer over a minute.
  float zoom = 1.0 + 0.045 * smoothstep(0.0, 60.0, uTime);
  vec2 uv = vUv;
  if (uFit > 1.0) uv.x = 0.5 + (uv.x - 0.5) / uFit; else uv.y = 0.5 + (uv.y - 0.5) * uFit;
  uv = vec2(0.72, 0.5) + (uv - vec2(0.72, 0.5)) / zoom;
  vec2 d = vec2(0.0);
  float t = uTime;
  // The cape: held at the shoulders (0.665, 0.39), billowing more towards its hem and its trailing edge.
  float cape = box(uv, vec2(0.63, 0.37), vec2(0.86, 0.77), 0.03);
  float reach = clamp(length((uv - vec2(0.665, 0.39)) * vec2(1.0, 0.7)) * 3.2, 0.0, 1.0);
  d += cape * reach * vec2(
    sin(t * 2.1 - uv.x * 26.0 + uv.y * 9.0) * 0.0045 + (n(uv * 9.0 + t * 0.8) - 0.5) * 0.004,
    sin(t * 2.6 - uv.x * 18.0) * 0.003);
  // The headband's tails, tied at the back of the head (0.675, 0.315), streaming out to the right.
  float band = box(uv, vec2(0.672, 0.27), vec2(0.76, 0.36), 0.015);
  float along = clamp((uv.x - 0.672) / 0.085, 0.0, 1.0);
  d += band * along * vec2(sin(t * 4.0 - uv.x * 70.0) * 0.0012, sin(t * 4.6 - uv.x * 60.0) * 0.006 * along);
  // The grass: rooted at the bottom, its tips swaying in travelling gusts.
  float grass = smoothstep(0.7, 0.8, uv.y) * smoothstep(0.22, 0.32, uv.x) * (1.0 - cape * 0.9);
  float tip = 1.0 - smoothstep(0.78, 1.0, uv.y) * 0.6;
  float gust = 0.5 + 0.5 * sin(t * 0.9 - uv.x * 6.0);
  d.x += grass * tip * (sin(t * 2.4 - uv.x * 40.0 + uv.y * 20.0) * 0.003 + gust * 0.0025);
  vec4 c = texture2D(uArt, uv + d);
  // The sun breathes: a soft red glow round the disc that swells and fades.
  vec2 sp = (uv - vec2(0.808, 0.19)) * vec2(1.79, 1.0);
  float glow = smoothstep(0.11, 0.0, length(sp)) * (0.5 + 0.5 * sin(t * 1.2));
  c.rgb = mix(c.rgb, c.rgb * vec3(1.0, 0.82, 0.78), glow * 0.18);
  // Paper grain, and the picture fading up from the paper as the screen opens.
  c.rgb *= 0.97 + 0.03 * h(floor(vUv * uView * 0.5) + floor(t * 12.0));
  c.rgb = mix(vec3(0.94, 0.92, 0.88), c.rgb, uIntro);
  gl_FragColor = vec4(c.rgb, 1.0);
}`;

interface Petal { x: number; y: number; vx: number; vy: number; spin: number; a: number; size: number; tone: number }
interface Splash { x: number; y: number; r: number; at: number }

export class MenuArt {
  readonly root: HTMLDivElement;
  private readonly gl: WebGLRenderingContext | null;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly fx: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private prog: WebGLProgram | null = null;
  private uni: Record<string, WebGLUniformLocation | null> = {};
  private ready = false;
  private raf = 0;
  private start = performance.now();
  private last = performance.now();
  private readonly petals: Petal[] = [];
  private readonly splashes: Splash[] = [];

  /** `still`: reduced motion, so the picture stands still (no flutter, petals or drift). */
  constructor(still: boolean, base = import.meta.env?.BASE_URL ?? '/') {
    this.root = document.createElement('div');
    this.root.className = 'menu-art';
    this.glCanvas = document.createElement('canvas');
    this.fx = document.createElement('canvas');
    this.fx.className = 'menu-art-fx';
    this.root.append(this.glCanvas, this.fx);
    this.ctx = this.fx.getContext('2d');
    this.gl = still ? null : (this.glCanvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false }) as WebGLRenderingContext | null);
    const img = new Image();
    img.decoding = 'async';
    img.src = `${base}${ART}`;
    // Without WebGL (or with reduced motion) the picture is a plain, still background.
    if (!this.gl) {
      this.root.style.backgroundImage = `url("${img.src}")`;
      this.root.classList.add('still');
      this.glCanvas.remove();
      if (still) return;
    } else img.addEventListener('load', () => this.upload(img), { once: true });
    for (let i = 0; i < 26; i++) this.petals.push(this.petal(true));
    // Ink splashing onto the paper as the screen opens, round the edges and clear of the menu.
    [[0.012, 0.93, 0.008], [0.4, 0.05, 0.006], [0.47, 0.11, 0.004], [0.31, 0.95, 0.007], [0.93, 0.08, 0.008], [0.6, 0.04, 0.005]]
      .forEach(([x, y, r], i) => this.splashes.push({ x, y, r, at: 0.25 + i * 0.12 }));
    this.raf = requestAnimationFrame(this.tick);
  }

  private upload(img: HTMLImageElement): void {
    const gl = this.gl!;
    const sh = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      // A driver that cannot run it: fall back to the still picture.
      this.root.style.backgroundImage = `url("${img.src}")`;
      this.root.classList.add('still');
      this.glCanvas.remove();
      return;
    }
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (const u of ['uArt', 'uTime', 'uFit', 'uIntro', 'uView']) this.uni[u] = gl.getUniformLocation(p, u);
    this.prog = p;
    this.ready = true;
  }

  private petal(anywhere: boolean): Petal {
    return {
      x: anywhere ? Math.random() : -0.05 - Math.random() * 0.2, y: anywhere ? Math.random() : Math.random() * 0.7,
      vx: 0.035 + Math.random() * 0.05, vy: 0.012 + Math.random() * 0.025, spin: (Math.random() - 0.5) * 3, a: Math.random() * 6.28,
      size: 4 + Math.random() * 5, tone: Math.random(),
    };
  }

  private readonly tick = (now: number): void => {
    if (!this.root.isConnected && performance.now() - this.start > 1000) { this.dispose(); return; }
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.start) / 1000;
    const w = this.root.clientWidth || window.innerWidth, hh = this.root.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.glCanvas, this.fx]) {
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(hh * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); }
    }
    if (this.ready && this.gl && this.prog) {
      const gl = this.gl;
      gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
      gl.uniform1f(this.uni.uTime!, t);
      gl.uniform1f(this.uni.uFit!, (w / hh) / ASPECT);
      gl.uniform1f(this.uni.uIntro!, Math.min(1, t / 1.2));
      gl.uniform2f(this.uni.uView!, w, hh);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    this.drawFx(t, dt, this.fx.width, this.fx.height);
  };

  /** Petals drifting across on the wind, and ink splashing onto the paper as the screen opens. */
  private drawFx(t: number, dt: number, w: number, hh: number): void {
    const c = this.ctx;
    if (!c) return;
    c.clearRect(0, 0, w, hh);
    const s = hh / 900;
    for (const sp of this.splashes) {
      const k = Math.min(1, Math.max(0, (t - sp.at) / 0.25));
      if (k <= 0) continue;
      c.fillStyle = `rgba(17, 17, 17, ${0.85 * k})`;
      c.beginPath();
      c.arc(sp.x * w, sp.y * hh, sp.r * hh * (0.6 + 0.4 * k), 0, Math.PI * 2);
      c.fill();
      // A few droplets thrown out round each splash.
      for (let i = 0; i < 4; i++) {
        const a = (i * 1.9 + sp.x * 10) % 6.28, rr = sp.r * hh * (2 + i * 0.7) * k;
        c.beginPath();
        c.arc(sp.x * w + Math.cos(a) * rr, sp.y * hh + Math.sin(a) * rr, sp.r * hh * 0.22, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const p of this.petals) {
      p.x += (p.vx + Math.sin(t * 0.7 + p.a) * 0.01) * dt;
      p.y += (p.vy + Math.sin(t * 1.3 + p.a * 2) * 0.012) * dt;
      p.a += p.spin * dt;
      if (p.x > 1.05 || p.y > 1.05) Object.assign(p, this.petal(false));
      c.save();
      c.translate(p.x * w, p.y * hh);
      c.rotate(p.a);
      c.scale(1, 0.45 + 0.4 * Math.abs(Math.sin(p.a * 1.7)));
      c.fillStyle = p.tone < 0.5 ? 'rgba(232, 110, 128, 0.85)' : 'rgba(244, 160, 172, 0.85)';
      c.beginPath();
      c.ellipse(0, 0, p.size * s * 1.6, p.size * s, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.root.remove();
  }
}
