/**
 * Trailer camera paths (README §15.2). A path is a list of keyframes — camera
 * position, look target, field of view, roll and the time to reach the next
 * key. Positions and targets are interpolated with centripetal-free uniform
 * Catmull-Rom splines so a handful of keys gives a smooth, crane-like move;
 * each segment can ease in and out. Paths encode to a short text code so a
 * shot can be shared, and presets build sweeping shots from a zone's
 * landmarks for one-click trailer footage.
 */

export type Vec3 = [number, number, number];
export type Ease = 'linear' | 'smooth' | 'in' | 'out';

export interface CamKey {
  pos: Vec3;
  target: Vec3;
  fov: number;
  roll: number;
  /** Seconds from this key to the next (ignored on the last key). */
  dur: number;
  ease: Ease;
}

export interface CamSample {
  pos: Vec3;
  target: Vec3;
  fov: number;
  roll: number;
  /** Index of the segment being played. */
  seg: number;
}

export const MAX_KEYS = 32;

export function ease(kind: Ease, t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (kind === 'smooth') return x * x * (3 - 2 * x);
  if (kind === 'in') return x * x;
  if (kind === 'out') return 1 - (1 - x) * (1 - x);
  return x;
}

/** Uniform Catmull-Rom between p1 and p2 (p0 / p3 are the neighbours). */
export function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function catmull3(a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 {
  return [catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t), catmull(a[2], b[2], c[2], d[2], t)];
}

export function duration(keys: CamKey[]): number {
  let d = 0;
  for (let i = 0; i < keys.length - 1; i++) d += Math.max(0.05, keys[i].dur);
  return d;
}

/** Camera state at `time` seconds into the path (clamped to its ends). */
export function sample(keys: CamKey[], time: number): CamSample | null {
  if (keys.length === 0) return null;
  const k0 = keys[0];
  if (keys.length === 1 || time <= 0) return { pos: [...k0.pos], target: [...k0.target], fov: k0.fov, roll: k0.roll, seg: 0 };
  let t = time;
  for (let i = 0; i < keys.length - 1; i++) {
    const d = Math.max(0.05, keys[i].dur);
    if (t <= d || i === keys.length - 2) {
      const u = ease(keys[i].ease, t / d);
      const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], e = keys[Math.min(keys.length - 1, i + 2)];
      return {
        pos: catmull3(a.pos, b.pos, c.pos, e.pos, u),
        target: catmull3(a.target, b.target, c.target, e.target, u),
        fov: b.fov + (c.fov - b.fov) * u,
        roll: b.roll + (c.roll - b.roll) * u,
        seg: i,
      };
    }
    t -= d;
  }
  return null;
}

// --- Sharing ---------------------------------------------------------------------------------
const r1 = (x: number): number => Math.round(x * 10) / 10;

export function encodePath(keys: CamKey[]): string {
  const compact = keys.slice(0, MAX_KEYS).map((k) => [...k.pos.map(r1), ...k.target.map(r1), Math.round(k.fov), r1(k.roll), r1(k.dur), ['linear', 'smooth', 'in', 'out'].indexOf(k.ease)]);
  const json = JSON.stringify(compact);
  const b64 = typeof btoa === 'function' ? btoa(json) : Buffer.from(json, 'utf8').toString('base64');
  return `HLC1.${b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export function decodePath(code: string): CamKey[] | null {
  const m = /^HLC1\.([A-Za-z0-9_-]{4,8000})$/.exec(code.trim());
  if (!m) return null;
  let raw: unknown;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    raw = JSON.parse(typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_KEYS) return null;
  const keys: CamKey[] = [];
  const fin = (x: unknown, lim: number): number | null => (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= lim ? x : null);
  for (const row of raw) {
    if (!Array.isArray(row) || row.length !== 10) return null;
    const v = row.map((x, i) => fin(x, i < 6 ? 2000 : 1000));
    if (v.some((x) => x === null)) return null;
    const n = v as number[];
    keys.push({
      pos: [n[0], n[1], n[2]], target: [n[3], n[4], n[5]],
      fov: Math.max(15, Math.min(110, n[6])), roll: Math.max(-1.5, Math.min(1.5, n[7])),
      dur: Math.max(0.2, Math.min(60, n[8])), ease: (['linear', 'smooth', 'in', 'out'] as Ease[])[n[9]] ?? 'smooth',
    });
  }
  return keys;
}

// --- Presets ---------------------------------------------------------------------------------
export interface PresetInput {
  spawn: [number, number];
  sites: [number, number][];
  boss: [number, number];
  pois: [string, number, number][];
  /** Ground height lookup. */
  height: (x: number, z: number) => number;
  /** The zone's secret city: centre, radius and the top of its tallest landmark. */
  city?: { x: number; z: number; r: number; landmark: Vec3 };
}

export type PresetId = 'orbit' | 'flyover' | 'crane' | 'tour' | 'city';

export const PRESETS: { id: PresetId; name: string }[] = [
  { id: 'orbit', name: 'Hero orbit' },
  { id: 'flyover', name: 'Banner flyover' },
  { id: 'crane', name: 'Warden crane' },
  { id: 'tour', name: 'Landmark tour' },
  { id: 'city', name: 'Secret city sweep' },
];

/**
 * Trailer v2 (F50): one sweeping shot in each land, east from the Meadows to
 * the Margin, captioned with the land's name, then the title card.
 */
export const REEL_V2: readonly { zone: number; preset: PresetId }[] = [
  { zone: 0, preset: 'flyover' },
  { zone: 1, preset: 'tour' },
  { zone: 3, preset: 'city' },
  { zone: 4, preset: 'tour' },
  { zone: 5, preset: 'city' },
  { zone: 6, preset: 'tour' },
  { zone: 7, preset: 'city' },
  { zone: 8, preset: 'tour' },
  { zone: 9, preset: 'crane' },
  { zone: 10, preset: 'city' },
];

function key(pos: Vec3, target: Vec3, dur: number, fov = 50, e: Ease = 'smooth', roll = 0): CamKey {
  return { pos, target, fov, roll, dur, ease: e };
}

/** Build a shot from a zone's layout. `focus` is where the hero stands (orbit preset). */
export function preset(id: PresetId, z: PresetInput, focus: Vec3): CamKey[] {
  const g = (x: number, zz: number, up: number): Vec3 => [x, z.height(x, zz) + up, zz];
  if (id === 'orbit') {
    const keys: CamKey[] = [];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * Math.PI * 1.5;
      const rad = 7 - i * 0.4;
      const x = focus[0] + Math.sin(a) * rad, zz = focus[2] + Math.cos(a) * rad;
      keys.push(key([x, Math.max(z.height(x, zz) + 0.6, focus[1] + 1.2 + i * 0.35), zz], [focus[0], focus[1] + 1.3, focus[2]], 1.6, 48 - i, i === 0 ? 'in' : i === n - 2 ? 'out' : 'linear'));
    }
    return keys;
  }
  if (id === 'flyover') {
    const pts = [z.spawn, ...z.sites];
    const keys: CamKey[] = [];
    pts.forEach(([x, zz], i) => {
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - x, dz = next[1] - zz;
      const len = Math.hypot(dx, dz) || 1;
      keys.push(key(g(x - (dx / len) * 25, zz - (dz / len) * 25, 22), g(x, zz, 2), Math.min(9, 3 + len / 40), 55, i === 0 ? 'in' : 'linear'));
    });
    const [lx, lz] = pts[pts.length - 1];
    keys.push(key(g(lx + 10, lz + 10, 8), g(lx, lz, 3), 3, 45, 'out'));
    return keys;
  }
  if (id === 'crane') {
    const [bx, bz] = z.boss;
    return [
      key(g(bx + 6, bz + 14, 1.2), g(bx, bz, 1.5), 3, 40, 'in', 0.06),
      key(g(bx + 2, bz + 18, 6), g(bx, bz, 3), 3, 46, 'linear', 0.02),
      key(g(bx - 8, bz + 24, 18), g(bx, bz, 4), 3, 54),
      key(g(bx - 20, bz + 30, 34), g(bx, bz, 2), 2, 60, 'out'),
    ];
  }
  if (id === 'city' && z.city) {
    // Over the walls, down into the crowded square, up the tallest tower and out over the roofs.
    const { x: cx, z: cz, r, landmark: [lx, ly, lz] } = z.city;
    const out = r + 40;
    return [
      key(g(cx, cz - out, 30), g(cx, cz, 6), 4, 50, 'in'),
      key(g(cx + 6, cz - r + 2, 16), g(cx, cz, 2), 3.5, 54, 'linear', -0.04),
      key(g(cx + 8, cz - 10, 3.2), g(cx, cz + 6, 1.8), 4, 58, 'linear', 0.03),
      key(g(lx - 14, lz - 14, 4), [lx, ly - 4, lz], 3.5, 50, 'linear'),
      key(g(lx - 8, lz - 8, ly - z.height(lx, lz) + 6), [lx, ly, lz], 3, 46, 'linear', 0.05),
      key(g(cx - r * 0.6, cz + r * 0.6, 34), g(cx, cz, 0), 4, 56, 'out'),
    ];
  }
  // Landmark tour: low passes past up to five named places.
  const stops = z.pois.slice(0, 5);
  if (stops.length === 0) return preset('flyover', z, focus);
  const keys = stops.map(([, x, zz], i) => key(g(x + 30, zz + 30, 14 + (i % 2) * 8), g(x, zz, 8), 4.5, 52, i === 0 ? 'in' : 'linear', i % 2 ? 0.05 : -0.05));
  const [, lx, lz] = stops[stops.length - 1];
  keys.push(key(g(lx + 12, lz + 18, 6), g(lx, lz, 10), 3, 44, 'out'));
  return keys;
}
