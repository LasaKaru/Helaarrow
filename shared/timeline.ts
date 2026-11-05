/**
 * Steam game recording markers (W6). Steam records the game in the
 * background (Shift+Tab › Recordings); the game marks its big moments on that
 * timeline so players can find and clip them, and says whether they are
 * playing, in a menu or loading, and where.
 *
 * Pure: turns game moments into requests for the desktop shell
 * (desktop/timeline.cjs checks them again and calls Steam), with the
 * de-duplication and rate limits that keep the timeline readable.
 */
import type { LifeStat } from './achievements';

export type TimelineMode = 'playing' | 'staging' | 'menus' | 'loading';
export type TimelineClip = 'none' | 'standard' | 'featured';

export type TimelineRequest =
  | { kind: 'mode'; mode: TimelineMode }
  | { kind: 'state'; text: string }
  | { kind: 'event'; icon: string; title: string; text: string; priority: number; offset: number; duration: number; clip: TimelineClip };

/** A moment worth a marker. */
export type TimelineMoment =
  | { kind: 'stat'; stat: LifeStat; value: number; where: string }
  | { kind: 'achievement'; name: string }
  | { kind: 'downed'; where: string }
  | { kind: 'ending'; name: string };

interface Marker { icon: string; title: string; priority: number; offset: number; duration: number; clip: TimelineClip }

/** The moments the timeline shows, and how they are marked. Seconds: offset is when it began (before now), duration how long it lasted. */
const STAT_MARKERS: Partial<Record<LifeStat, Marker>> = {
  warden: { icon: 'steam_crown', title: 'Warden defeated', priority: 900, offset: -20, duration: 20, clip: 'featured' },
  colossus: { icon: 'steam_crown', title: 'Colossus felled', priority: 850, offset: -20, duration: 20, clip: 'featured' },
  chapter: { icon: 'steam_trophy', title: 'Chapter complete', priority: 700, offset: -8, duration: 8, clip: 'standard' },
  banner: { icon: 'steam_flag', title: 'Banner reclaimed', priority: 500, offset: -10, duration: 10, clip: 'standard' },
  mission: { icon: 'steam_marker', title: 'Mission complete', priority: 300, offset: -5, duration: 5, clip: 'none' },
  wave: { icon: 'steam_combat', title: 'Siege wave', priority: 200, offset: 0, duration: 0, clip: 'none' },
};

export function markerFor(m: TimelineMoment): TimelineRequest | null {
  let mk: Marker | undefined;
  let text = '';
  if (m.kind === 'stat') {
    mk = STAT_MARKERS[m.stat];
    if (!mk) return null;
    text = m.stat === 'wave' ? `Wave ${m.value} · ${m.where}` : m.where;
  } else if (m.kind === 'achievement') {
    mk = { icon: 'steam_achievement', title: 'Achievement', priority: 600, offset: -3, duration: 3, clip: 'standard' };
    text = m.name;
  } else if (m.kind === 'downed') {
    mk = { icon: 'steam_death', title: 'Downed', priority: 400, offset: -6, duration: 6, clip: 'standard' };
    text = m.where;
  } else {
    mk = { icon: 'steam_trophy', title: 'Ending', priority: 1000, offset: -30, duration: 30, clip: 'featured' };
    text = m.name;
  }
  return { kind: 'event', icon: mk.icon, title: mk.title, text, priority: mk.priority, offset: mk.offset, duration: mk.duration, clip: mk.clip };
}

/** What the game is doing, for Steam's mode bar. */
export function timelineMode(o: { state: string; loading: boolean; cutscene: boolean }): TimelineMode {
  if (o.loading) return 'loading';
  if (o.state === 'title' || o.state === 'paused' || o.state === 'ended') return 'menus';
  if (o.cutscene) return 'staging';
  return 'playing';
}

/**
 * Sends requests to Steam without flooding it: mode and state only when they
 * change, at most one marker of the same title every `gap` seconds (a wave of
 * banners or a mission chain stays one marker), and at most `perMinute`
 * markers a minute.
 */
export class TimelineFeed {
  private mode: TimelineMode | null = null;
  private state: string | null = null;
  private last = new Map<string, number>();
  private recent: number[] = [];

  constructor(private send: (r: TimelineRequest) => void, private gap = 20, private perMinute = 12) {}

  setMode(mode: TimelineMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.send({ kind: 'mode', mode });
  }

  setState(text: string): void {
    const t = text.trim().slice(0, 100);
    if (t === this.state) return;
    this.state = t;
    this.send({ kind: 'state', text: t });
  }

  /** Mark a moment; `now` in seconds. Returns whether a marker was sent. */
  moment(m: TimelineMoment, now: number): boolean {
    const r = markerFor(m);
    if (!r || r.kind !== 'event') return false;
    const prev = this.last.get(r.title);
    // The most important moments always get through.
    const vital = r.clip === 'featured';
    if (!vital && prev !== undefined && now - prev < this.gap) return false;
    this.recent = this.recent.filter((t) => now - t < 60);
    if (!vital && this.recent.length >= this.perMinute) return false;
    this.last.set(r.title, now);
    this.recent.push(now);
    this.send(r);
    return true;
  }
}
