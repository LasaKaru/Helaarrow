/**
 * Client side of error reporting and analytics (README §22). Errors are
 * always kept in a small local log (for "Copy error report" in Settings and
 * bug reports), but nothing leaves the machine unless the player opted in:
 * `errors` sends crash reports, `analytics` sends gameplay events. Batches go
 * out every 30 s and on page hide (sendBeacon).
 */
import {
  MAX_BATCH, TELEMETRY_VERSION, fingerprint, newInstallId, scrub, scrubStack,
  type AnalyticsEvent, type ErrorReport, type TelemetryBatch, type TelemetryItem,
} from '../../shared/telemetry';

const ID_KEY = 'helarrow.tid';
export const BUILD = `${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`;

declare const __BUILD__: string | undefined;

export class Telemetry {
  errors = false;
  analytics = false;
  /** Local error log (newest last), whatever the opt-in state. */
  readonly recent: ErrorReport[] = [];
  /** Called when a new (not repeated) error is captured. */
  onError: ((r: ErrorReport) => void) | null = null;
  private queue: TelemetryItem[] = [];
  private readonly seen = new Map<string, ErrorReport>();
  private id = '';
  private timer = 0;
  private sentErrors = 0;

  /** Current game state for reports (set by the game once it exists). */
  state: () => string = () => 'boot';

  constructor(private readonly endpoint = '/api/telemetry') {}

  install(): void {
    window.addEventListener('error', (e) => this.capture(e.error ?? e.message, 'error'));
    window.addEventListener('unhandledrejection', (e) => this.capture(e.reason, 'rejection'));
    window.addEventListener('pagehide', () => this.flush(true));
    this.timer = window.setInterval(() => this.flush(false), 30_000);
  }

  dispose(): void {
    window.clearInterval(this.timer);
  }

  private installId(): string {
    if (this.id) return this.id;
    try {
      this.id = localStorage.getItem(ID_KEY) ?? '';
      if (!/^[a-z0-9]{16}$/.test(this.id)) {
        this.id = newInstallId(() => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
        localStorage.setItem(ID_KEY, this.id);
      }
    } catch {
      this.id ||= newInstallId();
    }
    return this.id;
  }

  /** Forget the anonymous id (Settings › reset telemetry id). */
  resetId(): void {
    this.id = '';
    try {
      localStorage.removeItem(ID_KEY);
    } catch {
      // ignore
    }
  }

  capture(err: unknown, src: ErrorReport['src'] = 'manual'): void {
    const e = err instanceof Error ? err : null;
    const msg = scrub(e ? `${e.name}: ${e.message}` : typeof err === 'string' ? err : JSON.stringify(err) ?? 'unknown');
    // Benign browser noise.
    if (/ResizeObserver loop|Script error\.?$/.test(msg)) return;
    const stack = scrubStack(e?.stack ?? '');
    const fp = fingerprint(msg, stack);
    const prev = this.seen.get(fp);
    if (prev) {
      prev.count++;
      prev.time = Date.now();
      return;
    }
    const r: ErrorReport = { t: 'error', msg, stack, src, state: this.state(), count: 1, time: Date.now() };
    this.seen.set(fp, r);
    this.recent.push(r);
    if (this.recent.length > 20) this.recent.shift();
    // At most 25 distinct errors per session go out.
    if (this.errors && this.sentErrors < 25) {
      this.sentErrors++;
      this.queue.push(r);
    }
    this.onError?.(r);
  }

  track(name: AnalyticsEvent, data: Record<string, string | number | boolean> = {}): void {
    if (!this.analytics) return;
    this.queue.push({ t: 'event', name, data, time: Date.now() });
    if (this.queue.length >= MAX_BATCH) this.flush(false);
  }

  /** Build the batch that would be sent (also used by tests and the privacy preview). */
  batch(items: TelemetryItem[]): TelemetryBatch {
    const gl = document.createElement('canvas').getContext('webgl2');
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = gl && dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    return {
      v: TELEMETRY_VERSION,
      id: this.installId(),
      build: BUILD,
      device: {
        platform: navigator.platform || 'web',
        lang: navigator.language.slice(0, 8),
        gpu: gpu.slice(0, 64),
        mem: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0,
        w: screen.width,
        h: screen.height,
      },
      items,
    };
  }

  flush(beacon: boolean): void {
    if (this.queue.length === 0) return;
    // Drop anything queued before the player opted out.
    const items = this.queue.splice(0, MAX_BATCH).filter((i) => (i.t === 'error' ? this.errors : this.analytics));
    if (items.length === 0) return;
    const body = JSON.stringify(this.batch(items));
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon(this.endpoint, new Blob([body], { type: 'application/json' }));
      return;
    }
    void fetch(this.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
  }

  /** Plain-text report of recent errors for bug reports. */
  report(): string {
    const lines = [`HELARROW ${BUILD} · ${navigator.userAgent}`, `state: ${this.state()}`, ''];
    if (this.recent.length === 0) lines.push('No errors recorded this session.');
    for (const r of this.recent) lines.push(`[${new Date(r.time).toISOString()}] ×${r.count} (${r.src}, ${r.state}) ${r.msg}`, r.stack, '');
    return lines.join('\n');
  }
}
