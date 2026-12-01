/**
 * Level flow (H9): turns the story into levels the player can follow at a
 * glance. It starts a timed run when a chapter begins, announces each
 * checkpoint, keeps a respawn checkpoint at the spot, counts banishes, and
 * when the chapter ends records the stars and shows the Level Complete
 * card with what comes next.
 */
import { CHAPTERS, ACTS, type Chapter } from '../../shared/story';
import { LEVELS, MILESTONES, levelForChapter, nextMilestone, parseLevels, recordRun, starsFor, totalStars, type LevelDef, type LevelProgress } from '../../shared/levels';
import { ZONES } from '../../shared/zones';
import { ITEMS } from '../../shared/items';
import { t } from '../i18n';

export interface LevelHost {
  /** Seconds played in this save (the run clock). */
  playTime(): number;
  banner(title: string, sub: string): void;
  /** Make the hero's spot the respawn checkpoint. */
  checkpoint(label: string): void;
  /** Milestone and star-chest rewards. */
  pay(shards: number, item?: string): void;
  /** Show the Level Complete card; the game pauses under it. */
  showCard(card: LevelCardData): void;
  save(): void;
}

/** A run in progress, kept in the save so a quit mid-level keeps its clock. */
export interface LevelRunState {
  chapter: string;
  /** playTime() when the level began. */
  start: number;
  banished: number;
}

export interface LevelCardData {
  level: LevelDef;
  stars: number;
  /** Best stars before this run (to animate only the new ones). */
  before: number;
  seconds: number;
  banished: number;
  reward: string;
  milestone: string | null;
  /** "Next reward: Level 10 · Banner Bearer" or a star chest. */
  teaser: string;
  /** What the next level is ("LEVEL 8 · Lanterns and Tuskers"), or null when the story is over. */
  next: string | null;
  /** A new act starts with the next level. */
  act: string | null;
  /** The next mission, shown as a preview: its story, its land and its first goal (null when the story is over). */
  preview: { title: string; land: string; synopsis: string; goal: string } | null;
  totalStars: number;
}

/** Stars needed for each star chest (H10). */
export const STARS_PER_CHEST = 15;

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class LevelFlow {
  records: LevelProgress = {};
  run: LevelRunState | null = null;
  /** The level finished last and its time: the HUD holds it at 100% while its card is up. */
  private lastDone: { chapter: string; seconds: number } | null = null;
  /** Star chests already opened. */
  chests = 0;

  constructor(private readonly host: LevelHost) {}

  load(raw: { records?: unknown; run?: unknown; chests?: unknown } | null | undefined): void {
    this.records = parseLevels(raw?.records);
    const r = raw?.run as Partial<LevelRunState> | undefined;
    this.run = r && typeof r.chapter === 'string' && typeof r.start === 'number' && levelForChapter(r.chapter)
      ? { chapter: r.chapter, start: r.start, banished: Math.max(0, Math.floor(Number(r.banished) || 0)) }
      : null;
    this.chests = Math.max(0, Math.floor(Number(raw?.chests) || 0));
  }

  toJSON(): { records: LevelProgress; run: LevelRunState | null; chests: number } {
    return { records: this.records, run: this.run, chests: this.chests };
  }

  /** The run for this chapter, started now if there is none (a loaded save mid-chapter). */
  private ensure(ch: Chapter): LevelRunState {
    if (!this.run || this.run.chapter !== ch.id) this.run = { chapter: ch.id, start: this.host.playTime(), banished: 0 };
    return this.run;
  }

  /** The chapter's run without disturbing another one: a finished level's run waits for its outro and card. */
  private peek(ch: Chapter): LevelRunState | null {
    if (this.run?.chapter === ch.id) return this.run;
    return this.run ? null : this.ensure(ch);
  }

  /** The chapter's intro is over: the level begins. */
  started(ch: Chapter): void {
    const level = levelForChapter(ch.id);
    if (!level) return;
    this.ensure(ch);
    this.host.banner(`${t('LEVEL')} ${level.n} · ${t(level.title).toUpperCase()}`,
      `${level.steps.length} ${t('checkpoints')} · ${t('par')} ${level.par} min, ${t('Step 1')}: ${t(level.steps[0])}`);
  }

  /** A step is done: checkpoint. */
  stepDone(ch: Chapter, step: number): void {
    const level = levelForChapter(ch.id);
    if (!level) return;
    this.peek(ch);
    const next = level.steps[step + 1];
    this.host.banner(`${t('CHECKPOINT')} ${step + 1}/${level.steps.length} ${t('COMPLETE')} ✓`, next ? `${t('Next')}: ${t(next)}` : '');
    this.host.checkpoint(`${t('Level')} ${level.n} · ${t('Step')} ${step + 2}`);
  }

  onBanished(ch: Chapter | null): void {
    const run = ch ? this.peek(ch) : null;
    if (run) run.banished++;
  }

  /**
   * The chapter (and its outro) is done: record the run and show the card. `next` names the mission the card
   * offers when it is not the following one (after a replay, the story as it stands).
   */
  done(ch: Chapter, reward: string, next?: Chapter | null): void {
    const level = levelForChapter(ch.id);
    if (!level) return;
    const run = this.ensure(ch);
    const seconds = Math.max(1, this.host.playTime() - run.start);
    const before = this.records[ch.id]?.stars ?? 0;
    const stars = starsFor(level, { seconds, banished: run.banished });
    this.records[ch.id] = recordRun(this.records[ch.id], level, { seconds, banished: run.banished });
    this.run = null;
    this.lastDone = { chapter: ch.id, seconds };
    // Milestone reward (every fifth level), once.
    const m = MILESTONES.find((x) => x.level === level.n);
    let milestone: string | null = null;
    if (m && before === 0) {
      this.host.pay(m.shards, m.item);
      const item = m.item ? ITEMS[m.item] : undefined;
      milestone = `🏅 ${t(m.title)} · +${m.shards} ◆${item ? ` · ${item.icon} ${t(item.name)}` : ''}`;
    }
    // Star chests (H10): every STARS_PER_CHEST stars.
    const total = totalStars(this.records);
    let chestNote = '';
    while (Math.floor(total / STARS_PER_CHEST) > this.chests) {
      this.chests++;
      const shards = 100 + this.chests * 50;
      this.host.pay(shards);
      chestNote = `🎁 ${t('Star chest')} ${this.chests} · +${shards} ◆`;
    }
    const nextCh = next !== undefined ? next ?? undefined : (CHAPTERS[level.n] as Chapter | undefined);
    const nm = nextMilestone(level.n);
    const toChest = STARS_PER_CHEST - (total % STARS_PER_CHEST);
    const teaser = [nm ? `${t('Next reward')}: ${t('Level')} ${nm.level} · ${t(nm.title)}` : '', `${toChest} ★ ${t('to the next star chest')}`].filter(Boolean).join(' · ');
    this.host.showCard({
      level, stars, before, seconds, banished: run.banished,
      reward: [reward, chestNote].filter(Boolean).join(' · '),
      milestone, teaser,
      next: nextCh ? `${t('LEVEL')} ${CHAPTERS.indexOf(nextCh) + 1} · ${t(nextCh.title)}${nextCh.zone !== ch.zone ? ` · ${t(ZONES[nextCh.zone].name)}` : ''}` : null,
      act: nextCh && nextCh.act !== ch.act ? t(ACTS[nextCh.act]) : null,
      preview: nextCh ? { title: t(nextCh.title), land: t(ZONES[nextCh.zone].name), synopsis: t(nextCh.synopsis), goal: nextCh.steps[0] ? t(nextCh.steps[0].text) : '' } : null,
      totalStars: total,
    });
    this.host.save();
  }

  /** Respawn checkpoint label for the current step ("Level 1 · Step 2"). */
  checkpointLabel(ch: Chapter | null, step: number): string {
    const level = ch ? levelForChapter(ch.id) : undefined;
    return level ? `${t('Level')} ${level.n} · ${t('Step')} ${step + 1}` : 'Story';
  }

  /** HUD strip: "LEVEL 7 · STEP 2/3", dots, and the clock against par. */
  hud(ch: Chapter | null, step: number, pct = 0): { label: string; done: number; total: number; clock: string; over: boolean; pct: number } | null {
    const level = ch ? levelForChapter(ch.id) : undefined;
    if (!ch || !level) return null;
    // Finished (its outro and card): every checkpoint, 100% and the time it took, without opening a new run.
    if (step >= level.steps.length) {
      const secs = this.run?.chapter === ch.id ? this.host.playTime() - this.run.start : this.lastDone?.chapter === ch.id ? this.lastDone.seconds : 0;
      return { label: `${t('LEVEL')} ${level.n} · ${t('STEP')} ${level.steps.length}/${level.steps.length}`, done: level.steps.length, total: level.steps.length, clock: `${formatClock(secs)} / ${level.par}:00`, over: secs > level.par * 60, pct: 100 };
    }
    const run = this.peek(ch);
    if (!run) return null;
    const secs = this.host.playTime() - run.start;
    return {
      label: `${t('LEVEL')} ${level.n} · ${t('STEP')} ${Math.min(step + 1, level.steps.length)}/${level.steps.length}`,
      done: step, total: level.steps.length,
      clock: `${formatClock(secs)} / ${level.par}:00`,
      over: secs > level.par * 60,
      pct,
    };
  }

  /** Level map rows: every level with its record and whether it is open. */
  map(current: number, trained = true): { level: LevelDef; stars: number; best: number; seal: boolean; state: 'done' | 'current' | 'locked' }[] {
    return LEVELS.map((level) => {
      const r = this.records[level.chapter];
      // Every level is locked until training is finished; then each opens when the one before reaches 100%.
      const state = !trained ? 'locked' : level.n - 1 < current ? 'done' : level.n - 1 === current ? 'current' : 'locked';
      return { level, stars: r?.stars ?? (state === 'done' ? 1 : 0), best: r?.best ?? 0, seal: r?.seal ?? false, state };
    });
  }
}
