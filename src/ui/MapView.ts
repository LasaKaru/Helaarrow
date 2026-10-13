import { h } from './dom';
import { terrainHeight, ROADS, PLAY_RADIUS } from '../../shared/terrain';
import type { ZoneDef } from '../../shared/zones';
import type { Collider } from '../world/Colliders';

/** World half-extent covered by the map, metres. */
export const MAP_EXT = 560;
const BASE = 1024;

export type MarkerKind =
  | 'player' | 'ally' | 'enemy' | 'brute' | 'boss' | 'site-red' | 'site-siege' | 'site-blue'
  | 'giver' | 'target' | 'relic' | 'vehicle' | 'ping' | 'waypoint' | 'poi' | 'camp-red' | 'camp-blue' | 'shrine' | 'fog' | 'viewpoint' | 'viewpoint-done';

export interface MapMarker {
  kind: MarkerKind;
  x: number;
  z: number;
  label?: string;
  /** Facing (players). */
  yaw?: number;
  /** World radius (fog over undiscovered secret cities). */
  r?: number;
}

/** Paper fog with ink scribbles over an undiscovered place. */
function fog(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number): void {
  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = rad * (1 + 0.08 * Math.sin(a * 5));
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
  ctx.strokeStyle = 'rgba(17,17,17,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = `${Math.max(12, rad * 0.5)}px Bangers, Impact, sans-serif`;
  ctx.fillStyle = 'rgba(17,17,17,0.55)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, y);
  ctx.restore();
}

/** Markers that stay on the minimap rim when they are out of range. */
const PINNED: ReadonlySet<MarkerKind> = new Set<MarkerKind>(['target', 'waypoint', 'ping', 'boss', 'ally']);

const INK = '#111111', PAPER = '#efede6', RED = '#e0102f', BLUE = '#1e3bd6', SAFFRON = '#f2c22e', VIOLET = '#8f6bff';

/** World → base-canvas pixels. Map north is +z; east (screen right) is -x. */
function toBase(x: number, z: number): [number, number] {
  return [((MAP_EXT - x) / (2 * MAP_EXT)) * BASE, ((MAP_EXT - z) / (2 * MAP_EXT)) * BASE];
}

/**
 * Bakes a zone's paper map: hill shading, ink contour lines, roads, building
 * and rock footprints, and the edge of the playable page.
 */
export function buildMapBase(zone: ZoneDef, colliders: readonly Collider[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = BASE;
  const ctx = canvas.getContext('2d')!;
  const N = 192;
  const step = (2 * MAP_EXT) / N;
  const hgt = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) hgt[j * (N + 1) + i] = terrainHeight(MAP_EXT - i * step, MAP_EXT - j * step);
  }
  const H = (i: number, j: number): number => hgt[Math.min(N, Math.max(0, j)) * (N + 1) + Math.min(N, Math.max(0, i))];

  // Hill shading on paper (light from the north-west).
  const shade = document.createElement('canvas');
  shade.width = shade.height = N;
  const sctx = shade.getContext('2d')!;
  const img = sctx.createImageData(N, N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const dx = (H(i + 1, j) - H(i - 1, j)) / (2 * step);
      const dz = (H(i, j + 1) - H(i, j - 1)) / (2 * step);
      const lit = Math.max(-1, Math.min(1, (dx + dz) * 0.9));
      const wx = MAP_EXT - i * step, wz = MAP_EXT - j * step;
      const outside = Math.hypot(wx, wz) > PLAY_RADIUS ? 14 : 0;
      const v = 236 - outside + lit * 26;
      const o = (j * N + i) * 4;
      img.data[o] = v + 3;
      img.data[o + 1] = v + 1;
      img.data[o + 2] = v - 6;
      img.data[o + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, BASE, BASE);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(shade, 0, 0, BASE, BASE);

  // Contours (marching squares), every 4 m; every fifth line heavier.
  let lo = Infinity, hi = -Infinity;
  for (const v of hgt) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const px = BASE / N;
  const interval = 4;
  for (let level = Math.ceil(lo / interval) * interval; level <= hi; level += interval) {
    const major = Math.round(level / interval) % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(17,17,17,0.42)' : 'rgba(17,17,17,0.17)';
    ctx.lineWidth = major ? 1.3 : 0.8;
    ctx.beginPath();
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = H(i, j), b = H(i + 1, j), c = H(i + 1, j + 1), d = H(i, j + 1);
        const pts: [number, number][] = [];
        const edge = (v0: number, v1: number, x0: number, y0: number, x1: number, y1: number): void => {
          if ((v0 < level) !== (v1 < level)) {
            const t = (level - v0) / (v1 - v0);
            pts.push([(x0 + (x1 - x0) * t) * px, (y0 + (y1 - y0) * t) * px]);
          }
        };
        edge(a, b, i, j, i + 1, j);
        edge(b, c, i + 1, j, i + 1, j + 1);
        edge(d, c, i, j + 1, i + 1, j + 1);
        edge(a, d, i, j, i, j + 1);
        for (let k = 0; k + 1 < pts.length; k += 2) {
          ctx.moveTo(pts[k][0], pts[k][1]);
          ctx.lineTo(pts[k + 1][0], pts[k + 1][1]);
        }
      }
    }
    ctx.stroke();
  }

  // Footprints: walls and buildings as solid ink, rocks/trees as dots.
  const mpp = BASE / (2 * MAP_EXT);
  for (const c of colliders) {
    const [u, v] = toBase(c.x, c.z);
    if (c.kind === 'box') {
      ctx.save();
      ctx.translate(u, v);
      ctx.rotate(c.yaw);
      ctx.fillStyle = 'rgba(40,36,32,0.78)';
      ctx.fillRect(-c.hx * mpp, -c.hz * mpp, c.hx * 2 * mpp, c.hz * 2 * mpp);
      ctx.restore();
    } else {
      ctx.fillStyle = c.r > 2.5 ? 'rgba(40,36,32,0.6)' : 'rgba(60,80,58,0.45)';
      ctx.beginPath();
      ctx.arc(u, v, Math.max(1, c.r * mpp), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Roads: ink edges with a paper core.
  const road = (width: number, style: string): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const line of ROADS[zone.id]) {
      ctx.beginPath();
      line.forEach(([x, z], i) => {
        const [u, v] = toBase(x, z);
        if (i === 0) ctx.moveTo(u, v);
        else ctx.lineTo(u, v);
      });
      ctx.stroke();
    }
  };
  road(6.5, 'rgba(17,17,17,0.75)');
  road(3.5, '#e4d6b8');

  // Edge of the playable page: a dashed ink circle.
  const [cu, cv] = toBase(0, 0);
  ctx.setLineDash([10, 7]);
  ctx.strokeStyle = 'rgba(224,16,47,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cu, cv, PLAY_RADIUS * mpp, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  return canvas;
}

// --- Marker glyphs ---------------------------------------------------------------------------------
function glyph(ctx: CanvasRenderingContext2D, m: MapMarker, x: number, y: number, s: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 1.5 * s;
  ctx.strokeStyle = INK;
  const dot = (r: number, fill: string): void => {
    ctx.beginPath();
    ctx.arc(0, 0, r * s, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  switch (m.kind) {
    case 'player':
    case 'ally': {
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -8 * s);
      ctx.lineTo(5.5 * s, 6 * s);
      ctx.lineTo(0, 3 * s);
      ctx.lineTo(-5.5 * s, 6 * s);
      ctx.closePath();
      ctx.fillStyle = m.kind === 'player' ? RED : BLUE;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'enemy':
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(0, 0, 2.6 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'brute':
      dot(3.6, RED);
      break;
    case 'boss': {
      dot(7, RED);
      ctx.fillStyle = PAPER;
      ctx.font = `${9 * s}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('W', 0, 0.5 * s);
      break;
    }
    case 'site-red':
    case 'site-siege':
    case 'site-blue': {
      ctx.beginPath();
      ctx.moveTo(-1 * s, 7 * s);
      ctx.lineTo(-1 * s, -7 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1 * s, -7 * s);
      ctx.lineTo(8 * s, -4 * s);
      ctx.lineTo(-1 * s, -1 * s);
      ctx.closePath();
      ctx.fillStyle = m.kind === 'site-blue' ? BLUE : m.kind === 'site-siege' ? SAFFRON : RED;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'camp-red':
    case 'camp-blue': {
      // A little tent.
      ctx.beginPath();
      ctx.moveTo(-7 * s, 5 * s);
      ctx.lineTo(0, -7 * s);
      ctx.lineTo(7 * s, 5 * s);
      ctx.closePath();
      ctx.fillStyle = m.kind === 'camp-blue' ? BLUE : RED;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 5 * s);
      ctx.lineTo(0, -1 * s);
      ctx.stroke();
      break;
    }
    case 'shrine': {
      // An ink drop.
      ctx.beginPath();
      ctx.moveTo(0, -7 * s);
      ctx.quadraticCurveTo(6 * s, 1 * s, 0, 6 * s);
      ctx.quadraticCurveTo(-6 * s, 1 * s, 0, -7 * s);
      ctx.fillStyle = VIOLET;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'viewpoint':
    case 'viewpoint-done': {
      // An eagle's wings over a peak.
      ctx.beginPath();
      ctx.moveTo(-7 * s, 5 * s);
      ctx.lineTo(0, -6 * s);
      ctx.lineTo(7 * s, 5 * s);
      ctx.closePath();
      ctx.fillStyle = m.kind === 'viewpoint-done' ? BLUE : '#f2efe6';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5 * s, -1 * s);
      ctx.quadraticCurveTo(0, -5 * s, 5 * s, -1 * s);
      ctx.stroke();
      break;
    }
    case 'giver': {
      dot(6, SAFFRON);
      ctx.fillStyle = INK;
      ctx.font = `${10 * s}px Bangers, Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 0.5 * s);
      break;
    }
    case 'target': {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = VIOLET;
      ctx.fillRect(-5 * s, -5 * s, 10 * s, 10 * s);
      ctx.strokeRect(-5 * s, -5 * s, 10 * s, 10 * s);
      break;
    }
    case 'relic': {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = VIOLET;
      ctx.fillRect(-3 * s, -3 * s, 6 * s, 6 * s);
      break;
    }
    case 'vehicle': {
      ctx.fillStyle = '#6a6a66';
      ctx.fillRect(-4.5 * s, -3 * s, 9 * s, 6 * s);
      ctx.strokeRect(-4.5 * s, -3 * s, 9 * s, 6 * s);
      break;
    }
    case 'ping': {
      ctx.beginPath();
      ctx.arc(0, -6 * s, 4.5 * s, Math.PI, 0);
      ctx.lineTo(0, 4 * s);
      ctx.closePath();
      ctx.fillStyle = BLUE;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'waypoint': {
      ctx.beginPath();
      ctx.moveTo(-1 * s, 8 * s);
      ctx.lineTo(-1 * s, -8 * s);
      ctx.lineTo(8 * s, -5 * s);
      ctx.lineTo(-1 * s, -2 * s);
      ctx.fillStyle = SAFFRON;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'poi': {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = INK;
      ctx.fillRect(-3 * s, -3 * s, 6 * s, 6 * s);
      break;
    }
  }
  ctx.restore();
}

const DRAW_ORDER: MarkerKind[] = ['poi', 'vehicle', 'relic', 'site-red', 'site-siege', 'site-blue', 'giver', 'enemy', 'brute', 'boss', 'ping', 'target', 'waypoint', 'ally', 'player'];
const sortMarkers = (list: MapMarker[]): MapMarker[] => [...list].sort((a, b) => DRAW_ORDER.indexOf(a.kind) - DRAW_ORDER.indexOf(b.kind));

// --- Minimap ------------------------------------------------------------------------------------------
/** Rotating circular minimap: the camera's forward is always up. */
export class Minimap {
  readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement | null = null;
  private readonly size = 168;
  private radius = 70;
  private t = 0;

  constructor(parent: HTMLElement) {
    this.canvas = h('canvas', { class: 'minimap-canvas' });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(this.size * dpr);
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    this.root = h('div', { class: 'minimap' }, this.canvas, h('span', { class: 'minimap-key', text: 'M' }));
    parent.append(this.root);
  }

  setBase(base: HTMLCanvasElement | null): void {
    this.base = base;
  }

  /** Draw at ~30 Hz. `range` is the world radius shown (zooms out when driving or flying). */
  update(dt: number, px: number, pz: number, camYaw: number, range: number, markers: MapMarker[]): void {
    this.radius += (range - this.radius) * Math.min(1, dt * 3);
    this.t += dt;
    if (this.t < 1 / 30) return;
    this.t = 0;
    const ctx = this.ctx, S = this.size, R = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, S, S);
    const k = (R - 4) / this.radius; // screen px per metre
    const mpp = BASE / (2 * MAP_EXT);
    if (this.base) {
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(camYaw);
      const [u, v] = toBase(px, pz);
      ctx.scale(k / mpp, k / mpp);
      ctx.drawImage(this.base, -u, -v);
      ctx.restore();
    }
    const cos = Math.cos(camYaw), sin = Math.sin(camYaw);
    const toScreen = (x: number, z: number): [number, number] => {
      const dx = -(x - px) * k, dy = -(z - pz) * k;
      return [R + dx * cos - dy * sin, R + dx * sin + dy * cos];
    };
    const heading = (yaw: number): number => camYaw - yaw;
    for (const m of markers) {
      if (m.kind !== 'fog') continue;
      const [x, y] = toScreen(m.x, m.z);
      fog(ctx, x, y, (m.r ?? 40) * k);
    }
    for (const m of sortMarkers(markers)) {
      if (m.kind === 'poi' || m.kind === 'fog') continue;
      let [x, y] = toScreen(m.x, m.z);
      const d = Math.hypot(x - R, y - R);
      if (d > R - 10) {
        if (!PINNED.has(m.kind)) continue;
        // Pinned inside the north badge's ring so they never hide behind it.
        x = R + ((x - R) / d) * (R - 26);
        y = R + ((y - R) / d) * (R - 26);
      }
      glyph(ctx, m, x, y, m.kind === 'player' ? 1.1 : 0.85, m.yaw !== undefined ? heading(m.yaw) : 0);
    }
    ctx.restore();
    // Ink ring + north tick.
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(R, R, R - 2.5, 0, Math.PI * 2);
    ctx.stroke();
    const [nx, ny] = toScreen(px, pz + 1e4);
    const nd = Math.hypot(nx - R, ny - R) || 1;
    const tx = R + ((nx - R) / nd) * (R - 11), ty = R + ((ny - R) / nd) * (R - 11);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(tx, ty, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.font = '12px Bangers, Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', tx, ty + 0.5);
  }
}

// --- Compass --------------------------------------------------------------------------------------------
/** Top-of-screen compass strip with bearings to objectives, waypoints and pings. */
export class Compass {
  readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w = 420;
  private readonly hgt = 30;

  constructor(parent: HTMLElement) {
    this.canvas = h('canvas', { class: 'compass-canvas' });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.hgt * dpr);
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    this.root = h('div', { class: 'compass' }, this.canvas);
    parent.append(this.root);
  }

  update(px: number, pz: number, camYaw: number, markers: MapMarker[]): void {
    const ctx = this.ctx, W = this.w, H = this.hgt;
    ctx.clearRect(0, 0, W, H);
    const half = Math.PI / 2;
    const xOf = (bearing: number): number | null => {
      let rel = bearing - camYaw;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (Math.abs(rel) > half) return null;
      return W / 2 - (rel / half) * (W / 2 - 8);
    };
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(239,237,230,0)');
    grad.addColorStop(0.15, 'rgba(239,237,230,0.85)');
    grad.addColorStop(0.85, 'rgba(239,237,230,0.85)');
    grad.addColorStop(1, 'rgba(239,237,230,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 4, W, H - 8);
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const names: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let deg = 0; deg < 360; deg += 15) {
      // Bearing in yaw space: north = 0, east = -90° (map east is -x).
      const x = xOf((-deg * Math.PI) / 180);
      if (x === null) continue;
      const label = names[deg];
      const fade = 1 - Math.abs(x - W / 2) / (W / 2);
      ctx.globalAlpha = Math.max(0.15, fade);
      if (label) {
        ctx.font = `${label.length === 1 ? 17 : 13}px Bangers, Impact, sans-serif`;
        ctx.fillStyle = label === 'N' ? RED : INK;
        ctx.fillText(label, x, H / 2 + 1);
      } else {
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, H / 2 - 4);
        ctx.lineTo(x, H / 2 + 4);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const m of markers) {
      if (m.kind === 'fog') continue;
      const x = xOf(Math.atan2(m.x - px, m.z - pz));
      if (x === null) continue;
      glyph(ctx, m, x, H / 2 - 2, 0.75, 0);
    }
    // Centre notch.
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 5, H);
    ctx.lineTo(W / 2 + 5, H);
    ctx.lineTo(W / 2, H - 6);
    ctx.fill();
  }
}

// --- Full map ---------------------------------------------------------------------------------------------
export interface MapScreenHandle {
  el: HTMLElement;
  dispose(): void;
  /** Gamepad: pan (stick, -1..1), zoom (+ in / - out), and drop a waypoint at the centre. */
  pad(mx: number, my: number, zoom: number, place: boolean, dt: number): void;
}

export interface MapScreenActions {
  close(): void;
  setWaypoint(p: [number, number] | null): void;
  click(): void;
  /** Fast travel (README §12.4): spawn, reclaimed banners, freed camps. */
  travel?: { points: { label: string; x: number; z: number }[]; go(p: { label: string; x: number; z: number }): void };
}

const LEGEND: [MarkerKind, string][] = [
  ['player', 'You'], ['ally', 'Ally'], ['site-red', 'Banner site'], ['site-blue', 'Reclaimed'], ['giver', 'Mission giver'],
  ['target', 'Objective'], ['enemy', 'Yaksha'], ['boss', 'Warden'], ['camp-red', 'Yaksha camp'], ['camp-blue', 'Freed camp'], ['shrine', 'Ink shrine'],
  ['vehicle', 'Vehicle'], ['ping', 'Ping'], ['waypoint', 'Waypoint'],
];

/**
 * Full-screen paper map: drag to pan, wheel to zoom, click to place a
 * waypoint, click it again (or right-click) to clear it.
 */
export function mapScreen(
  zone: ZoneDef, base: HTMLCanvasElement, getMarkers: () => MapMarker[], center: [number, number],
  waypoint0: [number, number] | null, actions: MapScreenActions,
): MapScreenHandle {
  const canvas = h('canvas', { class: 'worldmap-canvas' });
  const legend = h('div', { class: 'map-legend' }, ...LEGEND.map(([kind, label]) => {
    const c = h('canvas', { width: 22, height: 22 });
    glyph(c.getContext('2d')!, { kind, x: 0, z: 0 }, 11, 12, 0.8, 0);
    return h('div', { class: 'legend-row' }, c, h('span', { text: label }));
  }));
  const el = h('div', { class: 'panel wide worldmap' },
    h('div', { class: 'inv-head' }, h('h2', { text: zone.name }), h('div', { class: 'map-help', text: 'Drag to pan · Wheel to zoom · Click to set a waypoint · Right-click to clear' })),
    h('div', { class: 'map-body' }, canvas, legend),
    actions.travel && actions.travel.points.length ? h('div', { class: 'map-travel' }, h('span', { class: 'small', text: 'Fast travel:' }),
      ...actions.travel.points.map((p) => h('button', { class: 'btn chip', onclick: () => { actions.click(); actions.travel!.go(p); } }, p.label))) : null,
    h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { actions.click(); actions.close(); } }, '‹ Back')));

  let cx = center[0], cz = center[1];
  let scale = 1.4; // px per metre
  let waypoint = waypoint0;
  let padUsed = false;
  const ctx = canvas.getContext('2d')!;
  let raf = 0;
  const draw = (): void => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#d9d5c8';
    ctx.fillRect(0, 0, W, H);
    const mpp = BASE / (2 * MAP_EXT);
    const [u, v] = toBase(cx, cz);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale / mpp, scale / mpp);
    ctx.drawImage(base, -u, -v);
    ctx.restore();
    const toScreen = (x: number, z: number): [number, number] => [W / 2 - (x - cx) * scale, H / 2 - (z - cz) * scale];
    const markers = getMarkers();
    for (const [name, x, z] of zone.pois) markers.push({ kind: 'poi', x, z, label: name });
    for (const m of markers) if (m.kind === 'fog') fog(ctx, ...toScreen(m.x, m.z), (m.r ?? 40) * scale);
    for (const m of sortMarkers(markers)) {
      if (m.kind === 'fog') continue;
      const [x, y] = toScreen(m.x, m.z);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      glyph(ctx, m, x, y, 1.2, m.yaw !== undefined ? -m.yaw : 0);
      if (m.label && (m.kind === 'poi' || m.kind === 'ally' || (m.kind === 'giver' && scale >= 2.5))) {
        ctx.font = m.kind === 'poi' ? '15px "Permanent Marker", sans-serif' : '12px "Permanent Marker", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(239,237,230,0.9)';
        ctx.strokeText(m.label, x, y - 12);
        ctx.fillStyle = INK;
        ctx.fillText(m.label, x, y - 12);
      }
    }
    if (padUsed) {
      ctx.strokeStyle = RED;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 10, H / 2);
      ctx.lineTo(W / 2 + 10, H / 2);
      ctx.moveTo(W / 2, H / 2 - 10);
      ctx.lineTo(W / 2, H / 2 + 10);
      ctx.stroke();
    }
    if (waypoint) {
      const [x, y] = toScreen(waypoint[0], waypoint[1]);
      glyph(ctx, { kind: 'waypoint', x: 0, z: 0 }, x, y, 1.5, 0);
    }
    // Scale bar.
    const bar = 100 * scale;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, H - 18);
    ctx.lineTo(16 + bar, H - 18);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '13px "Permanent Marker", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('100 m', 20 + bar, H - 14);
    raf = requestAnimationFrame(draw);
  };

  let drag: { x: number; y: number; moved: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    cx += dx / scale;
    cz += dy / scale;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && drag.moved < 5) {
      const r = canvas.getBoundingClientRect();
      const x = cx - (e.clientX - r.left - r.width / 2) / scale;
      const z = cz - (e.clientY - r.top - r.height / 2) / scale;
      const near = waypoint && Math.hypot(waypoint[0] - x, waypoint[1] - z) * scale < 14;
      waypoint = near ? null : [x, z];
      actions.setWaypoint(waypoint);
      actions.click();
    }
    drag = null;
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    waypoint = null;
    actions.setWaypoint(null);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    scale = Math.min(6, Math.max(0.35, scale * (e.deltaY > 0 ? 0.88 : 1.14)));
  }, { passive: false });
  raf = requestAnimationFrame(draw);
  return {
    el,
    dispose: () => cancelAnimationFrame(raf),
    pad: (mx, my, zoom, place, dt) => {
      if (mx || my || zoom || place) padUsed = true;
      const speed = 420 / scale;
      cx -= mx * speed * dt;
      cz += my * speed * dt;
      if (zoom) scale = Math.min(6, Math.max(0.35, scale * Math.exp(zoom * dt * 1.6)));
      if (place) {
        const near = waypoint && Math.hypot(waypoint[0] - cx, waypoint[1] - cz) * scale < 14;
        waypoint = near ? null : [cx, cz];
        actions.setWaypoint(waypoint);
        actions.click();
      }
    },
  };
}
