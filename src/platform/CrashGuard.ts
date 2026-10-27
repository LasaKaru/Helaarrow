/**
 * Crash guard (H2). Keeps one bad frame or one broken system from ending a
 * session: background systems that keep throwing are paused, a frame loop
 * that keeps failing stops and shows a recovery screen, a lost graphics
 * device is waited for, and a session that did not close cleanly is noticed
 * on the next launch so the player can start in Safe Mode.
 */
import {
  ErrorWindow, FRAME_ERRORS, SAFE_MODE, SYSTEM_ERRORS, SYSTEM_NAMES,
  bootChoice, parseSessionMark, uncleanStreak, type BackgroundSystem, type BootChoice, type SessionMark,
} from '../../shared/crashguard';
import { h } from '../ui/dom';
import { t, translateTree } from '../i18n';
import type { Settings } from '../game/Settings';

const MARK_KEY = 'helarrow.session.v1';
const SAFE_KEY = 'helarrow.safeMode';
const RESUME_KEY = 'helarrow.resume';

function readJSON(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function session(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return sessionStorage.getItem(key);
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the choice only lasts until the reload.
  }
  return null;
}

/** Called by the recovery screen; supplied by the game. */
export interface RecoveryHost {
  /** Leave the recovery screen and carry on. */
  resume(): void;
  /** Write the active save slot; returns the slot, or null when nothing was saved. */
  save(): number | null;
  /** The slot being played, if any. */
  slot(): number | null;
  /** Back to the title screen. */
  quit(): void;
  /** Text for "Copy error report". */
  report(): string;
}

export class CrashGuard {
  /** The previous session, as found at boot. */
  readonly previous: SessionMark | null;
  readonly choice: BootChoice;
  /** This session runs in Safe Mode. */
  readonly safeMode: boolean;
  /** Background systems switched off this session. */
  readonly disabled = new Set<string>();
  /** The frame loop stopped and the recovery screen is up. */
  halted = false;
  host: RecoveryHost | null = null;
  /** Toast hook (set by the game). */
  notify: (text: string) => void = () => undefined;
  /** Error capture (set by the game: the telemetry log). */
  capture: (err: unknown) => void = () => undefined;
  private readonly mark: SessionMark;
  private readonly frames = new ErrorWindow(FRAME_ERRORS.windowMs, FRAME_ERRORS.limit);
  private readonly systems = new Map<string, ErrorWindow>();
  private overlay: HTMLDivElement | null = null;
  private lastError = '';
  private recoveries = 0;
  /** Frames in a row that failed. */
  private streak = 0;
  private gpuTimer = 0;

  constructor(build: string, now = Date.now()) {
    this.previous = parseSessionMark(readJSON(MARK_KEY));
    this.choice = bootChoice(this.previous);
    if (this.choice === 'auto-safe') session(SAFE_KEY, '1');
    this.safeMode = session(SAFE_KEY) === '1' || new URLSearchParams(location.search).has('safe');
    this.mark = { v: 1, start: now, beat: now, clean: false, phase: 'boot', unclean: uncleanStreak(this.previous), build, safe: this.safeMode };
    this.write();
    window.addEventListener('pagehide', () => {
      this.mark.clean = true;
      this.write();
    });
    // A page restored from the back/forward cache is a running session again.
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      this.mark.clean = false;
      this.write();
    });
    window.setInterval(() => {
      this.mark.beat = Date.now();
      this.write();
    }, 5000);
  }

  private write(): void {
    try {
      localStorage.setItem(MARK_KEY, JSON.stringify(this.mark));
    } catch {
      // Storage unavailable: crash detection is simply off.
    }
  }

  /** What the game is doing, kept so a crash on the next launch can say where it happened. */
  phase(p: string): void {
    if (p === this.mark.phase) return;
    this.mark.phase = p;
    this.mark.beat = Date.now();
    this.write();
  }

  /** Safe Mode settings on top of the player's own, for this session only. */
  applySafeMode(s: Settings): Partial<Settings> {
    const original: Partial<Settings> = {};
    for (const k of Object.keys(SAFE_MODE) as (keyof typeof SAFE_MODE)[]) {
      (original as Record<string, unknown>)[k] = s[k];
      (s as unknown as Record<string, unknown>)[k] = SAFE_MODE[k];
    }
    return original;
  }

  /** Reload into Safe Mode, or out of it. */
  restart(safe: boolean, resumeSlot: number | null): void {
    session(SAFE_KEY, safe ? '1' : null);
    session(RESUME_KEY, resumeSlot === null ? null : String(resumeSlot));
    this.mark.clean = true;
    this.write();
    location.reload();
  }

  /** The slot to continue after a recovery restart (read once). */
  static takeResume(): number | null {
    const v = session(RESUME_KEY);
    session(RESUME_KEY, null);
    const n = v === null ? NaN : Number(v);
    return Number.isInteger(n) && n >= 0 && n < 9 ? n : null;
  }

  /** Run a background system, pausing it for the session if it keeps throwing. */
  system(name: BackgroundSystem, fn: () => void): void {
    if (this.disabled.has(name)) return;
    try {
      fn();
    } catch (e) {
      this.capture(e);
      let w = this.systems.get(name);
      if (!w) this.systems.set(name, (w = new ErrorWindow(SYSTEM_ERRORS.windowMs, SYSTEM_ERRORS.limit)));
      if (w.hit(performance.now())) {
        this.disabled.add(name);
        this.notify(`${t(SYSTEM_NAMES[name])} paused after an error — the rest of the game carries on`);
      }
    }
  }

  /** A frame went through: a failing streak is over. */
  frameOk(): void {
    this.streak = 0;
  }

  /** A whole frame failed. Returns true when the game should stop and show the recovery screen. */
  frameError(e: unknown): boolean {
    this.capture(e);
    this.lastError = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    this.streak++;
    const bunched = this.frames.hit(performance.now());
    if (this.halted || (!bunched && this.streak < FRAME_ERRORS.streak)) return false;
    this.halted = true;
    this.streak = 0;
    this.recoveries++;
    this.showRecovery('error');
    return true;
  }

  /** Something failed that the game cannot retry by itself (a land that will not build): stop and offer the ways out. */
  fail(e: unknown): void {
    this.capture(e);
    this.lastError = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    this.halted = true;
    this.recoveries++;
    this.showRecovery('error');
  }

  /** The WebGL context was lost: wait for the browser to give it back. */
  contextLost(): void {
    this.showRecovery('gpu-wait');
    window.clearTimeout(this.gpuTimer);
    // Most drivers come back within a second or two; after 8 s offer a restart.
    this.gpuTimer = window.setTimeout(() => this.showRecovery('gpu-stuck'), 8000);
  }

  contextRestored(): void {
    window.clearTimeout(this.gpuTimer);
    this.hideRecovery();
    this.notify('Graphics restored');
  }

  /** At boot: ask about Safe Mode, or say it was switched on. */
  bootNotice(): void {
    const where = this.previous?.phase ?? '';
    if (this.choice === 'auto-safe') this.notify('HELARROW closed unexpectedly twice, so it started in Safe Mode. Settings › Troubleshooting to leave it.');
    else if (this.safeMode) this.notify('Safe Mode: light graphics for this session. Settings › Troubleshooting to leave it.');
    else if (this.choice === 'offer-safe') this.showRecovery('unclean', where);
  }

  private hideRecovery(): void {
    this.overlay?.remove();
    this.overlay = null;
  }

  private showRecovery(kind: 'error' | 'gpu-wait' | 'gpu-stuck' | 'unclean', detail = ''): void {
    this.hideRecovery();
    const host = this.host;
    const btn = (label: string, fn: () => void, cls = ''): HTMLButtonElement => h('button', { class: `btn ${cls}`, onclick: fn }, label);
    const slot = host?.slot() ?? null;
    const copy = btn('Copy error report', () => {
      void navigator.clipboard?.writeText(host?.report() ?? this.lastError).then(() => { copy.textContent = t('Copied'); }).catch(() => undefined);
    }, 'ghost');
    const body: (HTMLElement | null)[] = [];
    if (kind === 'error') {
      body.push(
        h('h2', { text: 'Something went wrong' }),
        h('p', { text: 'The game hit an error it could not get past. Your progress up to the last save is safe.' }),
        h('p', { class: 'small mono', text: this.lastError.slice(0, 160) }),
        h('div', { class: 'stack' },
          this.recoveries < 3 ? btn('Keep playing', () => { this.halted = false; this.frames.reset(); this.hideRecovery(); host?.resume(); }, 'primary') : null,
          slot !== null ? btn('Save and restart', () => this.restart(this.safeMode, host?.save() ?? slot)) : btn('Restart', () => this.restart(this.safeMode, null)),
          btn('Restart in Safe Mode', () => this.restart(true, host?.save() ?? slot)),
          btn('Return to title', () => { this.halted = false; this.frames.reset(); this.hideRecovery(); host?.quit(); }, 'ghost'),
          copy));
    } else if (kind === 'gpu-wait') {
      body.push(h('h2', { text: 'Restoring graphics…' }), h('p', { text: 'The graphics driver restarted. The game is paused and will carry on as soon as it is back.' }), h('div', { class: 'load-enso' }));
    } else if (kind === 'gpu-stuck') {
      body.push(
        h('h2', { text: 'Graphics did not come back' }),
        h('p', { text: 'The graphics driver has not recovered. Restarting the game fixes this; Safe Mode uses lighter graphics.' }),
        h('div', { class: 'stack' },
          btn(slot !== null ? 'Save and restart' : 'Restart', () => this.restart(this.safeMode, host?.save() ?? slot), 'primary'),
          btn('Restart in Safe Mode', () => this.restart(true, host?.save() ?? slot)),
          copy));
    } else {
      body.push(
        h('h2', { text: 'HELARROW did not close properly last time' }),
        h('p', { text: 'It may have crashed or run out of memory. Safe Mode starts with light graphics for this session; you can leave it any time.' }),
        detail ? h('p', { class: 'small', text: `Last seen: ${detail}` }) : null,
        h('div', { class: 'stack' },
          btn('Start in Safe Mode', () => this.restart(true, null), 'primary'),
          btn('Start normally', () => this.hideRecovery()),
          copy));
    }
    this.overlay = h('div', { class: 'recovery' }, h('div', { class: 'panel center recovery-panel' }, ...body));
    translateTree(this.overlay);
    document.body.append(this.overlay);
    (this.overlay.querySelector('button') as HTMLButtonElement | null)?.focus();
  }
}

