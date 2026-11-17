/**
 * Crash guard decisions (H2), kept pure so they can be tested: when a run
 * of errors means the game is wedged, when a background system should be
 * switched off, whether the last session ended cleanly, and what Safe Mode
 * changes.
 */

/** A sliding window of error times. */
export class ErrorWindow {
  private times: number[] = [];
  constructor(readonly windowMs: number, readonly limit: number) {}

  /** Record an error at `now` (ms); true when `limit` errors fell inside the window. */
  hit(now: number): boolean {
    this.times.push(now);
    const from = now - this.windowMs;
    while (this.times.length && this.times[0] < from) this.times.shift();
    return this.times.length >= this.limit;
  }

  reset(): void {
    this.times = [];
  }

  get count(): number {
    return this.times.length;
  }
}

/**
 * The whole frame failing this often (about every frame for a second and a
 * half), or this many frames in a row on a slow machine, means the game
 * cannot carry on by itself: show the recovery screen.
 */
export const FRAME_ERRORS = { windowMs: 1500, limit: 45, streak: 30 };
/** A background system failing this often is switched off for the session. */
export const SYSTEM_ERRORS = { windowMs: 10_000, limit: 3 };

/**
 * Systems that make the world feel alive but that no mission depends on.
 * When one keeps throwing it is paused rather than taking the game down.
 */
export const BACKGROUND_SYSTEMS = [
  'bounties', 'warbands', 'forts', 'props', 'trades', 'shrines', 'crafts', 'hunting', 'taming', 'rebuilding', 'stronghold', 'battle', 'husbandry', 'vault', 'disasters', 'trading', 'scrolls',
  'lore', 'home', 'rival', 'events', 'champions', 'outposts', 'territory', 'civilians', 'crowd', 'traffic',
  'villagers', 'villageLife', 'townLife', 'spectators', 'festivalCrowd', 'regulars', 'chases', 'harbour', 'pets', 'stream',
  'colossus', 'wildlife', 'sides', 'allies',
] as const;
export type BackgroundSystem = (typeof BACKGROUND_SYSTEMS)[number];

/** Readable names for the toast when a system is paused. */
export const SYSTEM_NAMES: Record<BackgroundSystem, string> = {
  bounties: 'Bounties', warbands: 'Roadside camps', forts: 'Forts', props: 'Props', trades: 'Workers at their trades', shrines: 'Puzzle shrines', crafts: 'Crafts', hunting: 'Hunting', taming: 'Wild mounts',
  rebuilding: 'Village rebuilding', stronghold: 'Your keep', battle: 'Field battles', husbandry: 'Stables and kennel', vault: 'Daily dungeons', disasters: 'Natural disasters', trading: 'Trading',
  scrolls: 'Lore scrolls', lore: 'Lore pages', home: 'Player home', rival: 'The rival archer', events: 'World events',
  champions: 'Champions', outposts: 'Outposts', territory: 'Yaksha territory', civilians: 'Civilians', crowd: 'City crowds',
  traffic: 'Road traffic', villagers: 'Villagers', villageLife: 'Village life', townLife: 'Town life', spectators: 'Spectators',
  festivalCrowd: 'Festival crowds', regulars: 'Named regulars', chases: 'Chases', harbour: 'The harbour',
  pets: 'Your pet', stream: 'Stream mode', colossus: 'The colossus', wildlife: 'Wildlife', sides: 'Side stories',
  allies: 'Allies',
};

/** What the last session left behind in storage. */
export interface SessionMark {
  v: 1;
  /** When it started and last checked in (ms since epoch). */
  start: number;
  beat: number;
  /** It closed normally (page hidden / app quit). */
  clean: boolean;
  /** What the game was doing ('boot', 'title', 'loading Lanka', 'playing'…). */
  phase: string;
  /** How many sessions in a row ended without closing cleanly, including this one if it does. */
  unclean: number;
  build: string;
  /** It ran in Safe Mode. */
  safe: boolean;
}

export function parseSessionMark(raw: unknown): SessionMark | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  if (r.v !== 1) return null;
  return {
    v: 1,
    start: num(r.start),
    beat: num(r.beat),
    clean: r.clean === true,
    phase: typeof r.phase === 'string' ? r.phase.slice(0, 48) : '',
    unclean: Math.max(0, Math.min(99, Math.floor(num(r.unclean)))),
    build: typeof r.build === 'string' ? r.build.slice(0, 40) : '',
    safe: r.safe === true,
  };
}

export type BootChoice =
  /** Start as usual. */
  | 'normal'
  /** The last session crashed once: ask whether to use Safe Mode. */
  | 'offer-safe'
  /** It crashed again, during start-up or loading: go straight to Safe Mode and say so. */
  | 'auto-safe';

/**
 * How to start, given the previous session. A session that never got past a
 * few seconds is not counted (closing the tab during boot is not a crash).
 */
export function bootChoice(prev: SessionMark | null): BootChoice {
  if (!prev || prev.clean) return 'normal';
  if (prev.beat - prev.start < 3000 && prev.phase !== 'boot' && !prev.phase.startsWith('loading')) return 'normal';
  const early = prev.phase === 'boot' || prev.phase.startsWith('loading');
  if (prev.unclean >= 2 && early && !prev.safe) return 'auto-safe';
  return 'offer-safe';
}

/** The next session's unclean streak: grows while sessions keep crashing, resets after a clean one. */
export function uncleanStreak(prev: SessionMark | null): number {
  if (!prev || prev.clean) return 1;
  return prev.unclean + 1;
}

/**
 * Safe Mode (H2): the lightest settings that still look like the game. Applied
 * on top of the player's settings for one session and never saved unless the
 * player chooses to keep them.
 */
export const SAFE_MODE = {
  quality: 'low',
  renderScale: 0.75,
  shadows: false,
  renderer: 'webgl',
  dynamicResolution: true,
  frameCap: 60,
  crowdDensity: 0.4,
  weather: false,
  lightFx: false,
  grain: 0,
  speedLines: false,
} as const;
