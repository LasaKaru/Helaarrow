/**
 * Crash dashboard (Q1). Folds the opt-in telemetry batches the server already
 * collects (shared/telemetry.ts, data/telemetry/YYYY-MM-DD.jsonl) into what a
 * developer needs to see each morning:
 *  - crash-free sessions per build and per day;
 *  - crashes the game recovered from (the crash guard's 'crash' event: a
 *    session that ended without closing cleanly, and where it was);
 *  - every distinct error (grouped by fingerprint) with how many players hit
 *    it, on which builds, graphics cards, platforms and game states, when it
 *    was first and last seen, and a sample stack;
 *  - the nightly QA results (campaign bot, soak, memory-leak runs) when they
 *    are passed in.
 * `renderDashboard` turns it into one self-contained HTML page (no scripts,
 * no external files), served at /admin/crashes and written by
 * `npm run dashboard`. Pure, so tests can drive it.
 */
import { fingerprint, type TelemetryBatch } from './telemetry';

type Counts = Record<string, number>;

export interface ErrorGroup {
  fp: string;
  msg: string;
  stack: string;
  src: string;
  count: number;
  installs: number;
  first: number;
  last: number;
  builds: Counts;
  gpus: Counts;
  platforms: Counts;
  states: Counts;
  days: Counts;
}

export interface DaySummary {
  day: string;
  sessions: number;
  crashes: number;
  /** Sessions that reported at least one error. */
  erroredSessions: number;
  errors: number;
  installs: number;
}

export interface BuildSummary {
  build: string;
  sessions: number;
  crashes: number;
  erroredSessions: number;
  errors: number;
  installs: number;
}

export interface CrashSnapshot {
  generated: number;
  installs: number;
  sessions: number;
  crashes: number;
  days: DaySummary[];
  builds: BuildSummary[];
  /** Where recovered crashes happened (the phase the game was in). */
  crashPhases: Counts;
  gpus: Counts;
  errors: ErrorGroup[];
}

/** One nightly QA run, as the campaign / soak / leak scripts write it. */
export interface QaRun {
  name: string;
  ok: boolean;
  when?: string;
  lines: string[];
}

const DAY = (t: number): string => new Date(t).toISOString().slice(0, 10);
const bump = (c: Counts, k: string, n = 1, cap = 200): void => {
  if (!k) k = '?';
  if (c[k] === undefined && Object.keys(c).length >= cap) k = 'other';
  c[k] = (c[k] ?? 0) + n;
};
/** A coarse graphics card name: vendor and family, no driver strings. */
export function gpuFamily(gpu: string): string {
  // "ANGLE (Vendor, Renderer, Backend)": the renderer is the middle field.
  let g = gpu.trim();
  const angle = g.match(/^ANGLE \((.*)\)$/);
  if (angle) {
    const parts = angle[1].split(', ');
    g = parts[1] ?? parts[0];
  }
  g = g.replace(/ (Direct3D|vs_|OpenGL|Metal)\S*.*$/i, '').replace(/ \(0x[0-9a-f]+\)/gi, '').replace(/\s+/g, ' ').trim();
  const m = g.match(/(NVIDIA GeForce (?:RTX|GTX|MX)? ?\d{3,4}\w*|AMD Radeon(?: RX)? ?\w+|Intel\(R\)? (?:UHD|Iris\w*|HD|Arc)[^,]*|Apple M\d\w*|Adreno \w+|Mali-\w+|SwiftShader|llvmpipe)/i);
  return (m ? m[1] : g || 'unknown').slice(0, 40);
}

interface Session {
  errors: number;
  crash: boolean;
}

export class CrashBook {
  private readonly installs = new Set<string>();
  private readonly dayInstalls = new Map<string, Set<string>>();
  private readonly buildInstalls = new Map<string, Set<string>>();
  private readonly groups = new Map<string, ErrorGroup & { ids: Set<string> }>();
  private readonly days = new Map<string, DaySummary>();
  private readonly builds = new Map<string, BuildSummary>();
  private readonly crashPhases: Counts = {};
  private readonly gpus: Counts = {};
  /** Open sessions (install → errors so far), to count sessions with errors once each. */
  private readonly open = new Map<string, Session>();
  private sessions = 0;
  private crashes = 0;

  private day(d: string): DaySummary {
    let s = this.days.get(d);
    if (!s) this.days.set(d, (s = { day: d, sessions: 0, crashes: 0, erroredSessions: 0, errors: 0, installs: 0 }));
    return s;
  }

  private build(b: string): BuildSummary {
    let s = this.builds.get(b);
    if (!s) this.builds.set(b, (s = { build: b, sessions: 0, crashes: 0, erroredSessions: 0, errors: 0, installs: 0 }));
    return s;
  }

  add(batch: TelemetryBatch, at = Date.now()): void {
    const build = batch.build || '?';
    const gpu = gpuFamily(batch.device.gpu);
    if (this.installs.size < 200_000) this.installs.add(batch.id);
    const track = (map: Map<string, Set<string>>, k: string): number => {
      let s = map.get(k);
      if (!s) map.set(k, (s = new Set()));
      if (s.size < 200_000) s.add(batch.id);
      return s.size;
    };
    this.build(build).installs = track(this.buildInstalls, build);
    for (const it of batch.items) {
      const d = DAY(it.time || at);
      this.day(d).installs = track(this.dayInstalls, d);
      if (it.t === 'event') {
        if (it.name === 'session_start') {
          this.sessions++;
          this.day(d).sessions++;
          this.build(build).sessions++;
          bump(this.gpus, gpu);
          this.open.set(batch.id, { errors: 0, crash: false });
        } else if (it.name === 'crash') {
          this.crashes++;
          this.day(d).crashes++;
          const crashedBuild = typeof it.data.build === 'string' && it.data.build ? it.data.build : build;
          this.build(crashedBuild).crashes++;
          bump(this.crashPhases, String(it.data.phase ?? '?'));
        }
        continue;
      }
      // An error.
      const fp = fingerprint(it.msg, it.stack);
      let g = this.groups.get(fp);
      if (!g) {
        if (this.groups.size >= 5000) continue;
        g = { fp, msg: it.msg, stack: it.stack, src: it.src, count: 0, installs: 0, first: it.time, last: it.time, builds: {}, gpus: {}, platforms: {}, states: {}, days: {}, ids: new Set() };
        this.groups.set(fp, g);
      }
      g.count += it.count;
      if (g.ids.size < 100_000) g.ids.add(batch.id);
      g.installs = g.ids.size;
      g.first = Math.min(g.first, it.time);
      g.last = Math.max(g.last, it.time);
      bump(g.builds, build, it.count);
      bump(g.gpus, gpu, it.count);
      bump(g.platforms, batch.device.platform || '?', it.count);
      bump(g.states, it.state || '?', it.count);
      bump(g.days, d, it.count, 400);
      this.day(d).errors += it.count;
      this.build(build).errors += it.count;
      const s = this.open.get(batch.id);
      if (s && s.errors === 0) {
        this.day(d).erroredSessions++;
        this.build(build).erroredSessions++;
      }
      if (s) s.errors += it.count;
    }
    if (this.open.size > 50_000) this.open.clear();
  }

  snapshot(now = Date.now(), maxErrors = 60): CrashSnapshot {
    return {
      generated: now,
      installs: this.installs.size,
      sessions: this.sessions,
      crashes: this.crashes,
      days: [...this.days.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-30),
      builds: [...this.builds.values()].sort((a, b) => b.build.localeCompare(a.build, undefined, { numeric: true })).slice(0, 12),
      crashPhases: { ...this.crashPhases },
      gpus: { ...this.gpus },
      errors: [...this.groups.values()]
        .map(({ ids: _ids, ...g }) => g)
        .sort((a, b) => b.installs - a.installs || b.count - a.count)
        .slice(0, maxErrors),
    };
  }
}

/** Crash-free sessions (%): sessions that neither crashed nor hit an error. */
export function crashFree(s: { sessions: number; crashes: number; erroredSessions: number }): number | null {
  if (s.sessions <= 0) return null;
  return Math.max(0, Math.min(100, (1 - (s.crashes + s.erroredSessions) / s.sessions) * 100));
}

/** Parse a day's JSON-lines file (as the server writes it); bad lines are skipped. */
export function readLines(text: string): { at: number; batch: TelemetryBatch }[] {
  const out: { at: number; batch: TelemetryBatch }[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line) as TelemetryBatch & { at?: number };
      if (o && Array.isArray(o.items) && typeof o.id === 'string') out.push({ at: typeof o.at === 'number' ? o.at : Date.now(), batch: o });
    } catch {
      // A torn line from a crash mid-write.
    }
  }
  return out;
}

const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const top = (c: Counts, n = 4): string => Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${esc(k)} <i>${v}</i>`).join(' · ') || '—';
const pct = (v: number | null): string => (v === null ? '—' : `${v.toFixed(v >= 99.95 || v < 10 ? 1 : 2)}%`);
const ago = (t: number, now: number): string => {
  const h = (now - t) / 3_600_000;
  return h < 1 ? 'just now' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};

/** Bars for a series (inline SVG): one bar per value, scaled to the largest. */
function bars(values: number[], color: string, w = 240, h = 36): string {
  const max = Math.max(1, ...values);
  const bw = w / Math.max(1, values.length);
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">${values.map((v, i) => `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - (v / max) * h).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${((v / max) * h).toFixed(1)}" fill="${color}"/>`).join('')}</svg>`;
}

/** The dashboard as one self-contained HTML page. */
export function renderDashboard(s: CrashSnapshot, qa: QaRun[] = [], title = 'HELARROW · Crash dashboard'): string {
  const now = s.generated;
  const overall = crashFree({ sessions: s.sessions, crashes: s.crashes, erroredSessions: s.days.reduce((a, d) => a + d.erroredSessions, 0) });
  const daysSeries = s.days.map((d) => crashFree(d) ?? 100);
  const rows = s.errors.map((e, i) => `
    <details${i < 3 ? ' open' : ''}>
      <summary><b>${esc(e.msg)}</b><span class="meta">${e.installs} player${e.installs === 1 ? '' : 's'} · ${e.count}× · last ${ago(e.last, now)} · since ${DAY(e.first)}</span></summary>
      <div class="grid">
        <div><h4>Builds</h4>${top(e.builds)}</div>
        <div><h4>Graphics</h4>${top(e.gpus)}</div>
        <div><h4>Platform</h4>${top(e.platforms)}</div>
        <div><h4>Game state</h4>${top(e.states)}</div>
      </div>
      <div class="trend">${bars(s.days.map((d) => e.days[d.day] ?? 0), '#e0102f', 300, 26)}</div>
      <pre>${esc(e.stack || '(no stack)')}</pre>
      <p class="meta">fingerprint ${esc(e.fp)} · ${esc(e.src)}</p>
    </details>`).join('');
  const buildRows = s.builds.map((b) => `<tr><td>${esc(b.build)}</td><td>${b.installs}</td><td>${b.sessions}</td><td>${b.crashes}</td><td>${b.errors}</td><td class="${(crashFree(b) ?? 100) < 99 ? 'bad' : 'good'}">${pct(crashFree(b))}</td></tr>`).join('');
  const dayRows = s.days.slice().reverse().slice(0, 14).map((d) => `<tr><td>${d.day}</td><td>${d.installs}</td><td>${d.sessions}</td><td>${d.crashes}</td><td>${d.errors}</td><td>${pct(crashFree(d))}</td></tr>`).join('');
  const qaRows = qa.map((r) => `<div class="qa ${r.ok ? 'good' : 'bad'}"><h3>${r.ok ? '✓' : '✗'} ${esc(r.name)}${r.when ? ` <span class="meta">${esc(r.when)}</span>` : ''}</h3><ul>${r.lines.slice(0, 12).map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>
:root { --paper:#f4f1e8; --ink:#16130f; --muted:#6c655a; --line:#d9d2c3; --red:#c8102e; --green:#2f7a3a; --card:#fffdf7; }
@media (prefers-color-scheme: dark) { :root { --paper:#16130f; --ink:#f0ebe0; --muted:#a59d8f; --line:#3a342b; --card:#1f1b16; } }
* { box-sizing:border-box; } body { margin:0; padding:24px 16px 48px; background:var(--paper); color:var(--ink); font:15px/1.45 system-ui, sans-serif; }
main { max-width:1080px; margin:0 auto; } h1 { font-size:24px; margin:0 0 4px; } h2 { font-size:17px; margin:28px 0 10px; border-bottom:1px solid var(--line); padding-bottom:4px; }
h4 { margin:0 0 2px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); }
.meta { color:var(--muted); font-size:13px; font-weight:normal; margin-left:8px; } .tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; }
.tile { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:10px 12px; } .tile b { display:block; font-size:24px; }
table { width:100%; border-collapse:collapse; background:var(--card); } th, td { text-align:left; padding:5px 8px; border-bottom:1px solid var(--line); font-variant-numeric:tabular-nums; }
details { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:8px 12px; margin:8px 0; } summary { cursor:pointer; }
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:8px; margin:8px 0; } i { font-style:normal; color:var(--muted); }
pre { background:var(--paper); border:1px solid var(--line); padding:8px; overflow:auto; font-size:12px; max-height:220px; }
.good { color:var(--green); } .bad { color:var(--red); } .qa { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:6px 12px; margin:8px 0; } .qa h3 { margin:4px 0; font-size:15px; } .qa ul { margin:4px 0; padding-left:18px; color:var(--ink); }
.wrap { overflow-x:auto; }
</style></head><body><main>
<h1>${esc(title)}</h1>
<p class="meta" style="margin:0">Opt-in reports only · generated ${new Date(now).toISOString().replace('T', ' ').slice(0, 16)} UTC</p>
<div class="tiles" style="margin-top:14px">
  <div class="tile"><h4>Crash-free sessions</h4><b class="${(overall ?? 100) < 99 ? 'bad' : 'good'}">${pct(overall)}</b></div>
  <div class="tile"><h4>Players</h4><b>${s.installs}</b></div>
  <div class="tile"><h4>Sessions</h4><b>${s.sessions}</b></div>
  <div class="tile"><h4>Recovered crashes</h4><b>${s.crashes}</b></div>
  <div class="tile"><h4>Distinct errors</h4><b>${s.errors.length}</b></div>
</div>
<h2>Crash-free sessions by day</h2>${bars(daysSeries.map((v) => Math.max(0, v - 90)), '#2f7a3a', 600, 48)}<p class="meta" style="margin:0">bars show the part above 90%; last ${s.days.length} days</p>
${qa.length ? `<h2>Nightly QA</h2>${qaRows}` : ''}
<h2>Builds</h2><div class="wrap"><table><tr><th>Build</th><th>Players</th><th>Sessions</th><th>Crashes</th><th>Errors</th><th>Crash-free</th></tr>${buildRows || '<tr><td colspan="6">No reports yet</td></tr>'}</table></div>
<h2>Where the game crashed</h2><p>${top(s.crashPhases, 8)}</p>
<h2>Graphics cards</h2><p>${top(s.gpus, 10)}</p>
<h2>Errors</h2>${rows || '<p>No errors reported. 🎉</p>'}
<h2>Days</h2><div class="wrap"><table><tr><th>Day</th><th>Players</th><th>Sessions</th><th>Crashes</th><th>Errors</th><th>Crash-free</th></tr>${dayRows}</table></div>
</main></body></html>`;
}

/** Read the nightly QA reports (campaign.json, soak.json, leak.json) into dashboard rows. */
export function qaFromReports(reports: Partial<Record<'campaign' | 'soak' | 'leak', unknown>>): QaRun[] {
  const out: QaRun[] = [];
  for (const [name, raw] of Object.entries(reports)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as { ok?: boolean; failed?: number; when?: string; summary?: unknown; lines?: unknown };
    const lines = Array.isArray(r.lines) ? r.lines.map(String) : typeof r.summary === 'string' ? [r.summary] : [];
    out.push({ name: name === 'campaign' ? 'Campaign bot (45 levels)' : name === 'soak' ? 'Soak test' : 'Memory-leak run', ok: r.ok ?? (r.failed ?? 0) === 0, when: r.when, lines });
  }
  return out;
}
