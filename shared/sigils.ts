import type { AbilityId } from './abilities';

export type Pt = [number, number];

export interface SigilDef {
  id: AbilityId;
  name: string;
  glyph: string;
  /** Template stroke in screen space (x right, y down), any scale. */
  stroke: Pt[];
}

const circle: Pt[] = Array.from({ length: 25 }, (_, i) => {
  const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)];
});
const wave: Pt[] = Array.from({ length: 25 }, (_, i) => [i / 24, Math.sin((i / 24) * Math.PI * 2) * 0.28]);
/** An arch, feet down (y grows downward on screen). */
const arch: Pt[] = Array.from({ length: 25 }, (_, i) => [-Math.cos((i / 24) * Math.PI), -Math.sin((i / 24) * Math.PI)]);
/** A turn and a half winding outward from the middle, in even paces along the line. */
const spiral: Pt[] = resample(Array.from({ length: 97 }, (_, i) => {
  const t = i / 96, a = t * Math.PI * 3, r = 0.15 + t * 0.85;
  return [Math.cos(a) * r, Math.sin(a) * r] as Pt;
}), 33);

/** Brush Sigils: draw a shape to cast a power (README §7.6). */
export const SIGILS: SigilDef[] = [
  { id: 'rain', name: 'Rain of Quills', glyph: 'V', stroke: [[0, 0], [0.5, 1], [1, 0]] },
  { id: 'decoy', name: 'Ink Decoy', glyph: '○', stroke: circle },
  { id: 'wall', name: 'Ink Wall', glyph: '—', stroke: [[0, 0], [1, 0]] },
  { id: 'eagle', name: 'Eagle Eye', glyph: '△', stroke: [[0.5, 0], [1, 0.87], [0, 0.87], [0.5, 0]] },
  { id: 'swarm', name: 'Crow Swarm', glyph: '∿', stroke: wave },
  { id: 'thunder', name: 'Thunder Sigil', glyph: 'Z', stroke: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  // The new powers (W1): an arrowhead to step ahead, a zigzag of frost, an arch of shelter, a spiral.
  { id: 'step', name: 'Ink Step', glyph: '>', stroke: [[0, 0], [1, 0.5], [0, 1]] },
  { id: 'frost', name: 'Winter Brush', glyph: 'W', stroke: [[0, 0], [0.25, 1], [0.5, 0], [0.75, 1], [1, 0]] },
  { id: 'mend', name: 'Mending Circle', glyph: '∩', stroke: arch },
  { id: 'vortex', name: 'Ink Vortex', glyph: '@', stroke: spiral },
];

const N = 48;

function pathLength(p: Pt[]): number {
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return d;
}

/** Resample a stroke to N evenly spaced points ($1 recogniser). */
export function resample(points: Pt[], n = N): Pt[] {
  const pts = points.map((p) => [p[0], p[1]] as Pt);
  const step = pathLength(pts) / (n - 1);
  if (step <= 0) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]] as Pt);
  const out: Pt[] = [[pts[0][0], pts[0][1]]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + d >= step && d > 0) {
      const t = (step - acc) / d;
      const q: Pt = [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])];
      out.push(q);
      pts.splice(i, 0, q);
      acc = 0;
    } else {
      acc += d;
    }
  }
  while (out.length < n) out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
  return out.slice(0, n);
}

/** Centre on the centroid and scale uniformly (aspect kept, so lines stay lines). */
export function normalize(points: Pt[]): Pt[] {
  let cx = 0, cy = 0;
  for (const p of points) {
    cx += p[0];
    cy += p[1];
  }
  cx /= points.length;
  cy /= points.length;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  const s = Math.max(maxX - minX, maxY - minY) || 1;
  return points.map((p) => [(p[0] - cx) / s, (p[1] - cy) / s]);
}

function meanDistance(a: Pt[], b: Pt[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
  return d / a.length;
}

const TEMPLATES = SIGILS.map((s) => ({ def: s, pts: normalize(resample(s.stroke)) }));

/**
 * Match a drawn stroke against the sigils. Direction-agnostic (either end
 * may start the stroke); orientation-sensitive (a V is not a ^).
 * Returns null for strokes that are too short or match nothing well.
 */
export function recognize(stroke: Pt[], minLength = 40): { def: SigilDef; score: number } | null {
  if (stroke.length < 4 || pathLength(stroke) < minLength) return null;
  const p = normalize(resample(stroke));
  const r = [...p].reverse();
  let best: { def: SigilDef; score: number } | null = null;
  for (const t of TEMPLATES) {
    let d = Math.min(meanDistance(p, t.pts), meanDistance(r, t.pts));
    // Closed shapes (circle, triangle) may start anywhere: try rotations of the start point.
    if (t.def.id === 'decoy' || t.def.id === 'eagle') {
      for (let k = 4; k < N; k += 4) {
        const rot = [...p.slice(k), ...p.slice(0, k)];
        d = Math.min(d, meanDistance(rot, t.pts), meanDistance([...rot].reverse(), t.pts));
      }
    }
    const score = 1 - d / 0.35;
    if (!best || score > best.score) best = { def: t.def, score };
  }
  return best && best.score > 0.35 ? best : null;
}
