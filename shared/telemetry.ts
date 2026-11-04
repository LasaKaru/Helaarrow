/**
 * Error reports and opt-in analytics (README §22). Both are off until the
 * player says yes. Nothing personal is collected: no player name, chat, room
 * code or IP-derived data — only an anonymous random install id, the build,
 * coarse device facts and gameplay events. These helpers are shared so the
 * client and server agree on exactly what a report may contain.
 */

export const TELEMETRY_VERSION = 1;
export const MAX_BATCH = 40;
export const MAX_BATCH_BYTES = 48_000;

/** Gameplay events analytics may record (anything else is dropped). */
export const ANALYTICS_EVENTS = [
  'session_start', 'session_end', 'zone_enter', 'mission_complete', 'chapter_complete', 'banner_reclaimed',
  'wave_reached', 'boss_defeated', 'player_down', 'level_up', 'achievement', 'mode_start', 'perf_sample', 'settings', 'ending',
  // Q1: the last session ended without closing cleanly (sent at the next start, with where it was).
  'crash',
] as const;
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export interface ErrorReport {
  t: 'error';
  /** Error message (scrubbed). */
  msg: string;
  /** Top stack frames (scrubbed). */
  stack: string;
  /** Where it came from: window error, rejection, console, server. */
  src: 'error' | 'rejection' | 'manual';
  /** Game state when it happened (title, playing, paused…). */
  state: string;
  /** How many times this exact error repeated before being sent. */
  count: number;
  time: number;
}

export interface EventReport {
  t: 'event';
  name: AnalyticsEvent;
  /** Small flat payload: string / number / boolean values only. */
  data: Record<string, string | number | boolean>;
  time: number;
}

export type TelemetryItem = ErrorReport | EventReport;

export interface TelemetryBatch {
  v: number;
  /** Anonymous random install id (not tied to a name or account). */
  id: string;
  build: string;
  /** Coarse device facts. */
  device: { platform: string; lang: string; gpu: string; mem: number; w: number; h: number };
  items: TelemetryItem[];
}

const URL_RE = /\b(?:https?|wss?|file):\/\/[^\s)'"]+/g;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const CODE_RE = /\b[A-Z0-9]{4,6}\b/g;

/** Strip URLs down to their path's last segment, emails, and room-code-like tokens; cap length. */
export function scrub(s: unknown, max = 400): string {
  let out = String(s ?? '');
  out = out.replace(URL_RE, (u) => {
    const clean = u.split(/[?#]/)[0];
    const file = clean.split('/').pop() ?? '';
    return file ? `<${file}>` : '<url>';
  });
  out = out.replace(EMAIL_RE, '<email>');
  out = out.replace(CODE_RE, (m) => (/\d/.test(m) && /[A-Z]/.test(m) ? '<code>' : m));
  // Control characters out, whitespace collapsed.
  out = out.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[ \t]+/g, ' ');
  return out.length > max ? out.slice(0, max - 1) + '…' : out;
}

/** Keep the top frames of a stack, scrubbed. */
export function scrubStack(stack: unknown, frames = 8): string {
  return scrub(String(stack ?? '').split('\n').slice(0, frames + 1).map((l) => l.trim()).join('\n'), 1600);
}

/** Error fingerprint for de-duplication (message + first frame). */
export function fingerprint(msg: string, stack: string): string {
  const first = stack.split('\n').find((l) => l.includes('<') || l.includes('at ')) ?? '';
  let h = 2166136261;
  for (const ch of `${msg}|${first}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** A random anonymous id (crypto when available). */
export function newInstallId(rand: () => number = Math.random): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 16; i++) s += chars[Math.floor(rand() * chars.length)];
  return s;
}

function cleanData(d: unknown): Record<string, string | number | boolean> | null {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const out: Record<string, string | number | boolean> = {};
  let n = 0;
  for (const [k, v] of Object.entries(d as Record<string, unknown>)) {
    if (n >= 12 || !/^[a-z][a-zA-Z0-9_]{0,23}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 1000) / 1000;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = scrub(v, 48);
    else continue;
    n++;
  }
  return out;
}

/** Validate an untrusted batch (server side); returns a cleaned copy or null. */
export function parseBatch(raw: unknown, now = Date.now()): TelemetryBatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<TelemetryBatch>;
  if (r.v !== TELEMETRY_VERSION || typeof r.id !== 'string' || !/^[a-z0-9]{8,32}$/.test(r.id)) return null;
  if (!Array.isArray(r.items) || r.items.length === 0 || r.items.length > MAX_BATCH) return null;
  const d = (r.device ?? {}) as Partial<TelemetryBatch['device']>;
  const num = (x: unknown, max: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.round(x))) : 0);
  const items: TelemetryItem[] = [];
  for (const it of r.items as unknown[]) {
    if (!it || typeof it !== 'object') continue;
    const i = it as { t?: unknown; msg?: unknown; stack?: unknown; src?: unknown; state?: unknown; count?: unknown; name?: unknown; data?: unknown; time?: unknown };
    const time = typeof i.time === 'number' && Math.abs(i.time - now) < 7 * 86_400_000 ? Math.round(i.time) : now;
    if (i.t === 'error') {
      if (typeof i.msg !== 'string' || !i.msg) continue;
      items.push({
        t: 'error', msg: scrub(i.msg), stack: scrubStack(i.stack), time,
        src: i.src === 'rejection' || i.src === 'manual' ? i.src : 'error',
        state: scrub(i.state ?? '', 16), count: Math.max(1, num(i.count, 10_000)),
      });
    } else if (i.t === 'event' && (ANALYTICS_EVENTS as readonly string[]).includes(String(i.name))) {
      const data = cleanData(i.data ?? {});
      if (data) items.push({ t: 'event', name: i.name as AnalyticsEvent, data, time });
    }
  }
  if (items.length === 0) return null;
  return {
    v: TELEMETRY_VERSION,
    id: r.id,
    build: scrub(r.build ?? '', 24),
    device: { platform: scrub(d.platform ?? '', 24), lang: scrub(d.lang ?? '', 8), gpu: scrub(d.gpu ?? '', 64), mem: num(d.mem, 64), w: num(d.w, 10_000), h: num(d.h, 10_000) },
    items,
  };
}

/** Running server-side summary (what /api/telemetry/summary returns). */
export interface TelemetrySummary {
  installs: number;
  batches: number;
  errors: { fp: string; msg: string; count: number; installs: number; last: number }[];
  events: Record<string, number>;
  /** fps histogram from perf_sample: buckets <30, 30-45, 45-58, 58+. */
  fps: [number, number, number, number];
}

export class TelemetryAggregate {
  private readonly installs = new Set<string>();
  private batches = 0;
  private readonly errors = new Map<string, { msg: string; count: number; installs: Set<string>; last: number }>();
  private readonly events = new Map<string, number>();
  private readonly fps: [number, number, number, number] = [0, 0, 0, 0];

  add(b: TelemetryBatch): void {
    this.batches++;
    if (this.installs.size < 100_000) this.installs.add(b.id);
    for (const it of b.items) {
      if (it.t === 'error') {
        const fp = fingerprint(it.msg, it.stack);
        const e = this.errors.get(fp) ?? { msg: it.msg, count: 0, installs: new Set<string>(), last: 0 };
        e.count += it.count;
        if (e.installs.size < 10_000) e.installs.add(b.id);
        e.last = Math.max(e.last, it.time);
        if (this.errors.size < 2000 || this.errors.has(fp)) this.errors.set(fp, e);
      } else {
        this.events.set(it.name, (this.events.get(it.name) ?? 0) + 1);
        if (it.name === 'perf_sample' && typeof it.data.fps === 'number') {
          const f = it.data.fps;
          this.fps[f < 30 ? 0 : f < 45 ? 1 : f < 58 ? 2 : 3]++;
        }
      }
    }
  }

  summary(): TelemetrySummary {
    return {
      installs: this.installs.size,
      batches: this.batches,
      errors: [...this.errors.entries()]
        .map(([fp, e]) => ({ fp, msg: e.msg, count: e.count, installs: e.installs.size, last: e.last }))
        .sort((a, b) => b.installs - a.installs || b.count - a.count)
        .slice(0, 50),
      events: Object.fromEntries(this.events),
      fps: [...this.fps] as [number, number, number, number],
    };
  }
}
