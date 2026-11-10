/**
 * Levels (H8): the campaign told as a numbered run of levels, so the player
 * always knows where they are and what comes next. Level 0 is Training (the
 * tutorial); every story chapter is one level, and each of its steps is a
 * checkpoint ("Step 2 of 4"). A level awards up to three stars:
 *
 *  ★ finish it
 *  ★ finish it within its par time
 *  ★ finish it without being banished
 *
 * Every fifth level is a milestone with a reward, and stars add up toward
 * star chests (H10). Pure data and helpers: the game, saves and tests share
 * them. The design write-up is docs/LEVELS.md.
 */
import { CHAPTERS, ACTS, type Chapter, type StoryGoal } from './story';
import { ZONES } from './zones';
import type { ZoneId } from './terrain';

export interface LevelDef {
  /** 1-based level number (chapter index + 1). */
  n: number;
  chapter: string;
  act: number;
  title: string;
  zone: ZoneId;
  /** Checkpoints: one per chapter step. */
  steps: string[];
  /** Minutes for the par-time star. */
  par: number;
  /** A boss level (a Warden or a named villain). */
  boss: boolean;
}

/** Rough minutes a step of each kind takes a player who knows what to do (H8 pacing). */
const STEP_MINUTES: Record<StoryGoal['kind'], number> = {
  talk: 1, zone: 1.5, reach: 2, viewpoint: 2.5, banish: 3, count: 4, trial: 4, banners: 3.5, warden: 5, colossus: 6,
  mission: 5, missions: 9, level: 6, assassinate: 5,
};

function stepMinutes(g: StoryGoal): number {
  if (g.kind === 'banners') return STEP_MINUTES.banners * g.count;
  return STEP_MINUTES[g.kind];
}

/** Par time: the steps' minutes with half again on top, rounded up to a whole minute. */
export function parMinutes(c: Chapter): number {
  return Math.ceil(c.steps.reduce((s, st) => s + stepMinutes(st.goal), 0) * 1.5);
}

export const LEVELS: readonly LevelDef[] = CHAPTERS.map((c, i) => ({
  n: i + 1,
  chapter: c.id,
  act: c.act,
  title: c.title,
  zone: c.zone,
  steps: c.steps.map((s) => s.text),
  par: parMinutes(c),
  boss: c.steps.some((s) => s.goal.kind === 'warden' || s.goal.kind === 'colossus' || (s.goal.kind === 'assassinate' && !!s.goal.boss)) || c.steps[c.steps.length - 1]?.goal.kind === 'assassinate',
}));

/** Level 0: the tutorial, shown first on the level map. */
export const TRAINING = { n: 0, title: 'Training', steps: ['Move and look', 'Draw and loose', 'Inks and powers', 'Plant the Blue Banner'] };

/** The act names without the numeral ("The Meadow"), for the level map rows. */
export function actName(act: number): string {
  return (ACTS[act] ?? '').split(' · ')[1] ?? '';
}

export function levelForChapter(id: string): LevelDef | undefined {
  return LEVELS.find((l) => l.chapter === id);
}

export function levelsInAct(act: number): LevelDef[] {
  return LEVELS.filter((l) => l.act === act);
}

/** How one finished level went. */
export interface LevelRun {
  /** Seconds from the level's first step to its last. */
  seconds: number;
  /** Times the hero was banished during it. */
  banished: number;
}

/** Stars for a finished run (1–3). */
export function starsFor(level: LevelDef, run: LevelRun): number {
  return 1 + (run.seconds <= level.par * 60 ? 1 : 0) + (run.banished === 0 ? 1 : 0);
}

/** What the player has done on one level. */
export interface LevelRecord {
  stars: number;
  /** Best time, seconds. */
  best: number;
  /** Fewest banishes in a finishing run. */
  fewest: number;
  /** The level's hidden ink seal was found (H10). */
  seal: boolean;
}

export type LevelProgress = Record<string, LevelRecord>;

/** Keep the best of an old record and a new run. */
export function recordRun(prev: LevelRecord | undefined, level: LevelDef, run: LevelRun): LevelRecord {
  const stars = starsFor(level, run);
  return {
    stars: Math.max(prev?.stars ?? 0, stars),
    best: prev ? Math.min(prev.best, run.seconds) : run.seconds,
    fewest: prev ? Math.min(prev.fewest, run.banished) : run.banished,
    seal: prev?.seal ?? false,
  };
}

export function totalStars(p: LevelProgress): number {
  return Object.values(p).reduce((s, r) => s + r.stars, 0);
}

/** Every three stars per level: the most there are. */
export const MAX_STARS = LEVELS.length * 3;

/** Read stored progress defensively. */
export function parseLevels(raw: unknown): LevelProgress {
  const out: LevelProgress = {};
  if (!raw || typeof raw !== 'object') return out;
  const ids = new Set(LEVELS.map((l) => l.chapter));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ids.has(k) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const num = (x: unknown, lo: number, hi: number, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
    out[k] = { stars: Math.round(num(r.stars, 0, 3, 0)), best: num(r.best, 0, 1e7, 0), fewest: Math.round(num(r.fewest, 0, 999, 0)), seal: r.seal === true };
  }
  return out;
}

/** Milestone levels (every fifth) and what finishing them unlocks (H8/H10). */
export interface Milestone {
  level: number;
  title: string;
  shards: number;
  item?: string;
}

export const MILESTONES: readonly Milestone[] = [
  { level: 5, title: 'Seasoned Archer', shards: 150, item: 'quiver-lacquer' },
  { level: 10, title: 'Banner Bearer', shards: 250, item: 'charm-elephant' },
  { level: 15, title: 'Wonder Walker', shards: 300, item: 'bow-swift' },
  { level: 20, title: 'Quill Hunter', shards: 350, item: 'charm-sun' },
  { level: 25, title: 'Northern Star', shards: 400, item: 'quiver-well' },
  { level: 30, title: 'Eastern Blade', shards: 450, item: 'charm-antler' },
  { level: 35, title: 'Keeper of Gates', shards: 500, item: 'quiver-hunter' },
  { level: 40, title: 'Scribe’s Heir', shards: 600, item: 'charm-tusk' },
  { level: 45, title: 'Finisher of the Scroll', shards: 1000, item: 'bow-scribe' },
  { level: 50, title: 'Keeper of the Lantern Road', shards: 1200, item: 'bow-sen' },
  { level: 55, title: 'Keeper of the Southern Shore', shards: 1400, item: 'bow-ruh' },
  { level: 60, title: 'Keeper of the Middle Kingdom', shards: 1600, item: 'bow-tang' },
  { level: 65, title: 'Keeper of the Birch Kingdom', shards: 1700, item: 'bow-rus' },
  { level: 70, title: 'Keeper of the Rhine', shards: 1900, item: 'bow-rh' },
  { level: 75, title: 'Keeper of Anatolia', shards: 2000, item: 'bow-an' },
  { level: 80, title: 'Keeper of Poland', shards: 2100, item: 'bow-pl' },
  { level: 85, title: 'Keeper of France', shards: 2200, item: 'bow-fr' },
  { level: 90, title: 'Keeper of the Dragon Bay', shards: 2300, item: 'bow-ay' },
  { level: 95, title: 'Keeper of the Two Lands', shards: 2400, item: 'bow-eg' },
];

/** The next milestone after level `n` (for "Next reward at Level 10"). */
export function nextMilestone(n: number): Milestone | null {
  return MILESTONES.find((m) => m.level > n) ?? null;
}

/** "LEVEL 7 · STEP 2/3" for the HUD. */
export function stepLabel(level: LevelDef, step: number): string {
  return `LEVEL ${level.n} · STEP ${Math.min(step + 1, level.steps.length)}/${level.steps.length}`;
}

/** Zone name for a level (map rows). */
export function levelZoneName(level: LevelDef): string {
  return ZONES[level.zone]?.name ?? '';
}
