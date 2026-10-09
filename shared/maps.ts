/**
 * Custom maps (README §17): a base zone plus placed props, banner sites,
 * a player spawn and the Warden's ring. Maps travel as compact share codes
 * (base64url of quantised JSON) and through the server Workshop.
 */
import { PLAY_RADIUS } from './terrain';

export type PropType = 'block' | 'pillar' | 'wall' | 'steps' | 'rock' | 'tree' | 'palm' | 'arch' | 'tower' | 'platform' | 'lantern' | 'crate';

export interface PropDef {
  type: PropType;
  name: string;
  icon: string;
  /** Collider half-extents (box) or radius (cyl), and height, at scale 1. */
  hx: number;
  hz: number;
  h: number;
  cyl?: boolean;
}

export const PROPS: readonly PropDef[] = [
  { type: 'block', name: 'Stone block', icon: '⬛', hx: 1.5, hz: 1.5, h: 2 },
  { type: 'pillar', name: 'Pillar', icon: '🏛', hx: 0.7, hz: 0.7, h: 6, cyl: true },
  { type: 'wall', name: 'Ruin wall', icon: '🧱', hx: 4, hz: 0.5, h: 4 },
  { type: 'steps', name: 'Steps', icon: '📶', hx: 2, hz: 2, h: 2 },
  { type: 'rock', name: 'Boulder', icon: '🪨', hx: 2, hz: 2, h: 2.6, cyl: true },
  { type: 'tree', name: 'Tree', icon: '🌳', hx: 0.5, hz: 0.5, h: 7, cyl: true },
  { type: 'palm', name: 'Palm', icon: '🌴', hx: 0.4, hz: 0.4, h: 8, cyl: true },
  { type: 'arch', name: 'Arch', icon: '⛩', hx: 3, hz: 0.7, h: 6 },
  { type: 'tower', name: 'Watchtower', icon: '🗼', hx: 2, hz: 2, h: 12 },
  { type: 'platform', name: 'Platform', icon: '▭', hx: 3, hz: 3, h: 3 },
  { type: 'lantern', name: 'Lantern post', icon: '🏮', hx: 0.2, hz: 0.2, h: 3, cyl: true },
  { type: 'crate', name: 'Crate', icon: '📦', hx: 0.7, hz: 0.7, h: 1.4 },
];

export const PROP_INDEX: Record<string, number> = Object.fromEntries(PROPS.map((p, i) => [p.type, i]));

export interface MapProp {
  type: PropType;
  x: number;
  z: number;
  /** Rotation in radians (stored in 15° steps). */
  rot: number;
  scale: number;
}

export interface MapDef {
  name: string;
  author: string;
  zone: number;
  spawn: [number, number, number] | null;
  sites: [number, number][];
  boss: [number, number] | null;
  props: MapProp[];
}

export const MAX_PROPS = 400;
export const MAX_SITES = 3;

export function emptyMap(zone: number, author = ''): MapDef {
  return { name: 'Untitled map', author, zone, spawn: null, sites: [], boss: null, props: [] };
}

const clean = (s: unknown, max: number): string => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _.,'!?-]/gu, '').trim().slice(0, max) : '');
const inside = (x: number, z: number): boolean => Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x, z) <= PLAY_RADIUS + 20;
const STEP = Math.PI / 12;

/** Compact, quantised wire form. */
function toWire(m: MapDef): unknown {
  return {
    v: 1, n: m.name, a: m.author, z: m.zone,
    s: m.spawn ? [Math.round(m.spawn[0] * 2), Math.round(m.spawn[1] * 2), Math.round(m.spawn[2] / STEP)] : 0,
    b: m.sites.map(([x, z]) => [Math.round(x * 2), Math.round(z * 2)]),
    w: m.boss ? [Math.round(m.boss[0] * 2), Math.round(m.boss[1] * 2)] : 0,
    p: m.props.flatMap((p) => [PROP_INDEX[p.type], Math.round(p.x * 2), Math.round(p.z * 2), Math.round(p.rot / STEP) % 24, Math.round(p.scale * 10)]),
  };
}

/** Validate and normalise a map from its wire form (or a loose object). */
export function parseMap(raw: unknown): MapDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.z !== 'number' || !Number.isInteger(r.z) || r.z < 0 || r.z > 9) return null;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const map = emptyMap(r.z, clean(r.a, 24));
  map.name = clean(r.n, 40) || 'Untitled map';
  if (Array.isArray(r.s) && r.s.length === 3) {
    const [x, z, y] = r.s.map(n);
    if (inside(x / 2, z / 2)) map.spawn = [x / 2, z / 2, (Number.isFinite(y) ? y : 0) * STEP];
  }
  if (Array.isArray(r.b)) {
    for (const s of r.b.slice(0, MAX_SITES)) {
      if (!Array.isArray(s) || s.length !== 2) continue;
      const x = n(s[0]) / 2, z = n(s[1]) / 2;
      if (inside(x, z)) map.sites.push([x, z]);
    }
  }
  if (Array.isArray(r.w) && r.w.length === 2) {
    const x = n(r.w[0]) / 2, z = n(r.w[1]) / 2;
    if (inside(x, z)) map.boss = [x, z];
  }
  if (Array.isArray(r.p)) {
    for (let i = 0; i + 4 < r.p.length + 0 && map.props.length < MAX_PROPS; i += 5) {
      const [t, x, z, rot, sc] = r.p.slice(i, i + 5).map(n);
      const def = PROPS[t];
      if (!def || !inside(x / 2, z / 2) || !Number.isFinite(rot) || !Number.isFinite(sc)) continue;
      map.props.push({ type: def.type, x: x / 2, z: z / 2, rot: (((rot % 24) + 24) % 24) * STEP, scale: Math.min(3, Math.max(0.5, sc / 10)) });
    }
  }
  return map;
}

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Share code: "HLM1." + base64url(JSON). */
export function encodeMap(m: MapDef): string {
  return `HLM1.${b64urlEncode(JSON.stringify(toWire(m)))}`;
}

export function decodeMap(code: string): MapDef | null {
  const c = code.trim();
  if (!c.startsWith('HLM1.') || c.length > 40_000) return null;
  try {
    return parseMap(JSON.parse(b64urlDecode(c.slice(5))));
  } catch {
    return null;
  }
}

/** Short stable id for a map's content (Workshop). */
export function mapId(code: string): string {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).padStart(7, '0');
}
