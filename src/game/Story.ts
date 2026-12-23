import * as THREE from 'three';
import { t } from '../i18n';
import { ACTS, CHAPTERS, NEW_STORY, advance, chapterPercent, storyComplete, trialTotal, type Chapter, type CountStat, type Cutscene, type StoryGoal, type StoryProgress } from '../../shared/story';
import { WEAPONS, type WeaponId } from '../../shared/weapons';
import type { ZoneId } from '../../shared/terrain';
import { MISSIONS } from '../../shared/missions';
import { ZONES } from '../../shared/zones';
import { ITEMS } from '../../shared/items';
import type { JournalEntry } from '../ui/JournalPanel';

export interface StoryHost {
  zoneId(): ZoneId;
  playerPos(): THREE.Vector3;
  captured(): number;
  victory(): boolean;
  missionDone(id: string): boolean;
  talkingTo(): string | null;
  colossusFelled(): boolean;
  /** Play a cutscene; `meta` says it is a chapter's intro or outro (it is staged with a cast, J2). */
  play(scene: Cutscene, done: () => void, meta?: { kind: 'intro' | 'outro'; chapter: Chapter }): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string, weapon?: string): void;
  /** A chapter ended: ask its story choice, if it has one (F34). */
  choose?(chapter: string): void;
  /** A chapter was finished (the demo ends after its last chapter). */
  chapterDone?(chapter: string): void;
  /** The last chapter is paid: play the ending (END). */
  ending?(): void;
  save(): void;
  /** Hero level (level-gate steps). */
  level(): number;
  /** Missions finished in a zone. */
  missionsDone(zone: ZoneId): number;
  /** The arena trial for this step key has been won. */
  trialDone(key: string): boolean;
  /** Live trial status line for the HUD (null when it is not running). */
  trialStatus(key: string): string | null;
  /** A viewpoint has been synchronised. */
  synced(name: string): boolean;
  /** The assassination contract for this step key is complete. */
  contractDone(key: string): boolean;
  /** Where the live contract target is (null before it appears). */
  contractPos(key: string): [number, number] | null;
  /** Level flow (H9): the chapter's intro is over, a step is done, the chapter is done (call `after` when the card closes). */
  levelStart?(ch: Chapter): void;
  stepDone?(ch: Chapter, step: number): void;
  levelDone?(ch: Chapter, reward: string, after: () => void, next?: Chapter | null): void;
  /** A replayed level is over (finished or left): the story is back where it stands. */
  replayEnded?(): void;
  /** A checkpoint was reached (J3): play its scene and call `done` after; false when no scene plays. */
  checkpoint?(ch: Chapter, step: number, done: () => void): boolean;
  /** A cutscene is playing (an outro cut short by a land change never calls back, I4). */
  sceneActive?(): boolean;
}

/** A trial step the game should run right now. */
export type ActiveTrial = { key: string; goal: Extract<StoryGoal, { kind: 'trial' }> };
/** An assassination contract the game should run right now. */
export type ActiveContract = { key: string; goal: Extract<StoryGoal, { kind: 'assassinate' }> };

/**
 * Story director (README §5.6): tracks chapter and step progress, plays a
 * chapter's intro cutscene the first time the hero is in its zone, checks
 * each step's goal against live game state, and pays out chapter rewards.
 */
export class Story {
  progress: StoryProgress = { ...NEW_STORY };
  private busy = false;
  /** Announces the checkpoint whose scene is playing (once, J3). */
  private checkpointDone: (() => void) | null = null;
  private announced = -1;
  /** The chapter just finished: the HUD shows it at 100% until its Level Complete card closes. */
  private finishedShown: Chapter | null = null;
  /** While a finished level is replayed for stars, the story as it really stands (what is saved). */
  private replayFrom: StoryProgress | null = null;

  constructor(private readonly host: StoryHost) {}

  /** The story as it really stands, the one to save (a replayed level never moves it). */
  get saved(): StoryProgress {
    return this.replayFrom ?? this.progress;
  }

  /** The chapter index being replayed, or null when the story is played as it stands. */
  get replaying(): number | null {
    return this.replayFrom ? this.progress.chapter : null;
  }

  /**
   * Replay a finished level (the level map): its chapter from the start, for stars and a better time. The story
   * waits where it stood: nothing is paid twice, no choice is asked again, and finishing comes back to it.
   */
  replay(index: number): boolean {
    const real = this.saved;
    const ch = CHAPTERS[index];
    if (!ch || index >= real.chapter) return false;
    this.replayFrom = real;
    this.progress = { chapter: index, step: 0, count: 0, seen: false, id: ch.id, ...(real.choices ? { choices: real.choices } : {}) };
    this.busy = false;
    this.checkpointDone = null;
    this.finishedShown = null;
    this.announced = -1;
    return true;
  }

  /** Leave a replay unfinished: back to the story as it stands. */
  endReplay(): void {
    if (!this.replayFrom) return;
    this.progress = this.replayFrom;
    this.replayFrom = null;
    this.busy = false;
    this.checkpointDone = null;
    this.finishedShown = null;
    this.announced = -1;
    this.host.replayEnded?.();
  }

  /** The HUD's level strip: the chapter under way, or the one just finished at 100% while its card is up. */
  hudView(): { ch: Chapter; step: number; pct: number } | null {
    const done = this.finishedShown;
    if (done) return { ch: done, step: done.steps.length, pct: 100 };
    const ch = this.chapter;
    return ch ? { ch, step: this.progress.step, pct: this.percent() } : null;
  }

  get chapter(): Chapter | null {
    return CHAPTERS[this.progress.chapter] ?? null;
  }

  get complete(): boolean {
    return storyComplete(this.progress);
  }

  load(p: StoryProgress): void {
    this.progress = { ...p };
    this.replayFrom = null;
    this.finishedShown = null;
    this.busy = false;
    this.announced = -1;
  }

  /** A local banish; counts toward "banish" steps and weapon trials. */
  onBanish(weapon?: string): void {
    const g = this.goal();
    if (this.busy || !g) return;
    if (g.kind === 'banish') this.progress.count++;
    else if (g.kind === 'count' && g.stat === 'weapon' && g.weapon === weapon) this.progress.count++;
  }

  /** Headshots, reactions, shattered masks and perfect shots. */
  onEvent(stat: Exclude<CountStat, 'weapon'>): void {
    const g = this.goal();
    if (!this.busy && g?.kind === 'count' && g.stat === stat) this.progress.count++;
  }

  /** The assassination contract for the current step (in its zone), if any. */
  activeContract(): ActiveContract | null {
    const ch = this.chapter;
    const g = this.goal();
    if (!ch || !g || g.kind !== 'assassinate' || this.busy || this.host.zoneId() !== ch.zone) return null;
    return { key: `${ch.id}:${this.progress.step}`, goal: g };
  }

  /** NPC the current step wants you to talk to. */
  goalNpc(): string | null {
    const g = this.goal();
    return !this.busy && g?.kind === 'talk' ? g.npc : null;
  }

  /** The current step asks for a rescue raid in this zone's city. */
  wantsRaid(): boolean {
    const ch = this.chapter;
    const g = this.goal();
    return !!ch && !this.busy && this.host.zoneId() === ch.zone && g?.kind === 'count' && (g.stat === 'raid' || g.stat === 'saved');
  }

  /** The trial the game should run for the current step (in its zone), if any. */
  activeTrial(): ActiveTrial | null {
    const ch = this.chapter;
    const g = this.goal();
    if (!ch || !g || g.kind !== 'trial' || this.busy || this.host.zoneId() !== ch.zone) return null;
    return { key: `${ch.id}:${this.progress.step}`, goal: g };
  }

  private goal(): StoryGoal | null {
    return this.chapter?.steps[this.progress.step]?.goal ?? null;
  }

  update(): void {
    const h = this.host;
    const p = this.progress;
    // A cutscene that was cut short never calls back: carry on without it (I4).
    if (this.busy && h.sceneActive && !h.sceneActive()) {
      this.busy = false;
      // A checkpoint scene cut short (a land change) still announces its checkpoint.
      this.checkpointDone?.();
    }
    if (this.busy) return;
    // Someone else's scene (a land's flyover, a mission) plays first; the story waits for it.
    if (h.sceneActive?.()) return;
    // A finished chapter whose outro never ended (quit, crash, land change): pay it now.
    if (p.pending) {
      const done = CHAPTERS.find((c) => c.id === p.pending);
      if (done) this.finish(done, false);
      else delete p.pending;
      return;
    }
    const ch = this.chapter;
    if (!ch) return;
    const here = h.zoneId() === ch.intro.zone;
    if (!p.seen && here) {
      p.seen = true;
      this.busy = true;
      h.play(ch.intro, () => {
        this.busy = false;
        // The level flow (H9) announces the level instead of the chapter banner.
        if (h.levelStart) h.levelStart(ch);
        else h.banner(`${t(ch.numeral)} · ${t(ch.title).toUpperCase()}`, t(ch.steps[p.step]?.text ?? ''));
        h.save();
      }, { kind: 'intro', chapter: ch });
      return;
    }
    if (this.announced !== p.chapter && p.seen) this.announced = p.chapter;
    else if (this.announced !== p.chapter && !here) {
      // Chapter set somewhere else: point the way.
      this.announced = p.chapter;
      h.toast(`${t(ch.numeral)}: ${t(ch.title)} · ${t(ch.steps[p.step]?.text ?? '')}`);
    }
    const step = ch.steps[p.step];
    if (!step || !this.met(step.goal)) return;
    h.toast(`✓ ${t(step.text)}`);
    const stepIndex = p.step;
    const finished = advance(p);
    if (!finished) {
      h.save();
      // The checkpoint's scene first (J3); its banner follows when the scene is over.
      const done = (): void => {
        if (this.checkpointDone !== done) return;
        this.checkpointDone = null;
        this.busy = false;
        h.stepDone?.(ch, stepIndex);
      };
      this.checkpointDone = done;
      if (h.checkpoint?.(ch, stepIndex, done)) {
        this.busy = true;
        return;
      }
      this.checkpointDone = null;
      h.stepDone?.(ch, stepIndex);
      return;
    }
    // Remember the unpaid chapter before the outro, so it is never lost (I4).
    p.pending = ch.id;
    this.finishedShown = ch;
    h.save();
    this.finish(ch, true);
  }

  /** Pay a finished chapter: its outro (when here and wanted), reward, Level Complete card and what comes next. */
  private finish(ch: Chapter, withOutro: boolean): void {
    const h = this.host;
    this.finishedShown = ch;
    const done = (): void => {
      this.busy = false;
      if (this.progress.pending !== ch.id) return;
      delete this.progress.pending;
      if (this.replayFrom) {
        // A replay: stars and a best time on the card, nothing paid again, then back to the story as it stands.
        const back = CHAPTERS[this.replayFrom.chapter] ?? null;
        const home = (): void => {
          this.endReplay();
          h.save();
        };
        if (h.levelDone) h.levelDone(ch, t('Replay'), home, back);
        else {
          h.banner(t('{0} COMPLETE').replace('{0}', t(ch.numeral)), t(ch.title));
          home();
        }
        return;
      }
      h.reward(ch.reward.shards, ch.reward.item, ch.reward.weapon);
      // Paid: saved at once, so a crash while the card is up cannot pay it twice.
      h.save();
      const item = ch.reward.item ? ITEMS[ch.reward.item] : undefined;
      const weapon = ch.reward.weapon ? WEAPONS[ch.reward.weapon as WeaponId] : undefined;
      const reward = `+${ch.reward.shards} ◆${item ? ` · ${item.icon} ${item.name}` : ''}${weapon ? ` · ${weapon.icon} ${weapon.name}` : ''}`;
      const next = this.chapter;
      const after = (): void => {
        this.finishedShown = null;
        h.choose?.(ch.id);
        h.chapterDone?.(ch.id);
        if (this.complete) {
          if (h.ending) window.setTimeout(() => h.ending?.(), h.levelDone ? 400 : 3000);
          else window.setTimeout(() => h.banner('THE SCROLL IS FINISHED', 'Thank you for playing the story of Helarrow'), h.levelDone ? 600 : 4200);
        }
        else if (next && next.act !== ch.act) window.setTimeout(() => h.banner(t(ACTS[next.act]).toUpperCase(), t(next.synopsis)), h.levelDone ? 600 : 4200);
        h.save();
      };
      // The level flow (H9) shows the Level Complete card; choices and the next act wait until it closes.
      if (h.levelDone) h.levelDone(ch, reward, after);
      else {
        h.banner(t('{0} COMPLETE').replace('{0}', t(ch.numeral)), `${t(ch.title)} · ${reward}`);
        after();
      }
    };
    if (withOutro && ch.outro && h.zoneId() === ch.outro.zone) {
      this.busy = true;
      h.play(ch.outro, done, { kind: 'outro', chapter: ch });
    } else done();
  }

  private met(g: StoryGoal): boolean {
    const h = this.host;
    const ch = this.chapter!;
    const inZone = h.zoneId() === ch.zone;
    switch (g.kind) {
      case 'zone': return h.zoneId() === g.zone;
      case 'talk': return h.talkingTo() === g.npc;
      case 'reach': {
        const p = h.playerPos();
        return inZone && Math.hypot(p.x - g.x, p.z - g.z) < g.radius;
      }
      case 'banish': return this.progress.count >= g.count;
      case 'banners': return inZone && h.captured() >= g.count;
      case 'warden': return inZone && h.victory();
      case 'mission': return h.missionDone(g.id);
      case 'colossus': return inZone && h.colossusFelled();
      case 'count': return this.progress.count >= g.count;
      case 'level': return h.level() >= g.level;
      case 'missions': return h.missionsDone(g.zone) >= g.count;
      case 'trial': return h.trialDone(`${ch.id}:${this.progress.step}`);
      case 'viewpoint': return h.synced(g.name);
      case 'assassinate': return h.contractDone(`${ch.id}:${this.progress.step}`);
    }
  }

  /** How far through the current chapter (mission), 0..100, counting what is live (levels, missions, banners). */
  percent(): number {
    const ch = this.chapter;
    if (!ch) return 100;
    const g = this.goal();
    let part: number | undefined;
    if (g?.kind === 'level') part = this.host.level() / g.level;
    else if (g?.kind === 'missions') part = this.host.missionsDone(g.zone) / g.count;
    else if (g?.kind === 'banners' && this.host.zoneId() === ch.zone) part = this.host.captured() / g.count;
    return chapterPercent(this.progress, part);
  }

  /** HUD objective: text and a world target to point at. */
  objective(sites: { x: number; z: number; open: boolean; active?: boolean }[]): { text: string; target: [number, number] | null } | null {
    const ch = this.chapter;
    if (!ch) return null;
    const step = ch.steps[this.progress.step];
    if (!step) return null;
    const g = step.goal;
    const here = this.host.zoneId() === ch.zone;
    let text = `${t(ch.numeral)}: ${t(step.text)}`;
    let target: [number, number] | null = null;
    if (g.kind === 'banish' || g.kind === 'count') text += ` (${Math.min(this.progress.count, g.count)}/${g.count})`;
    if (g.kind === 'level') text += ` (Lv ${this.host.level()}/${g.level})`;
    if (g.kind === 'missions') text += ` (${Math.min(this.host.missionsDone(g.zone), g.count)}/${g.count})`;
    if (g.kind === 'trial') {
      const st = this.host.trialStatus(`${ch.id}:${this.progress.step}`);
      text += st ? ` · ${st}` : ` (${g.waves.length} waves, ${trialTotal(g.waves)} Yakshas)`;
    }
    if (g.kind === 'banners' && here) text += ` (${this.host.captured()}/${g.count})`;
    if (!here && g.kind !== 'zone') text = `${t(ch.numeral)}: ${t('Travel to {0}').replace('{0}', t(ZONES[ch.zone].name))}`;
    else if (g.kind === 'reach' || g.kind === 'trial' || g.kind === 'viewpoint') target = [g.x, g.z];
    else if (g.kind === 'assassinate') target = this.host.contractPos(`${ch.id}:${this.progress.step}`) ?? [g.x, g.z];
    else if (g.kind === 'talk') {
      const npc = MISSIONS[ch.zone].npcs.find((n) => n.id === g.npc);
      if (npc) target = npc.pos;
    } else if (g.kind === 'warden') target = ZONES[ch.zone].boss;
    else if (g.kind === 'banners') {
      const p = this.host.playerPos();
      let best = Infinity;
      // A banner under siege comes first: that is the fight to win (playtest: the marker pointed away from it).
      const held = sites.find((s) => s.active);
      if (held) target = [held.x, held.z];
      else for (const s of sites) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (s.open && d < best) {
          best = d;
          target = [s.x, s.z];
        }
      }
    }
    return { text, target };
  }

  /** Journal: every chapter, with the current one's steps; finished chapters filmed in this zone can be replayed. */
  journal(replay?: (c: Chapter) => void): JournalEntry[] {
    const p = this.progress;
    return CHAPTERS.filter((_, i) => i <= p.chapter).map((c, i): JournalEntry => {
      const state = i < p.chapter ? 'done' : 'active';
      const detail = state === 'done' ? t(c.synopsis)
        : `${t(c.synopsis)} ${c.steps.map((s, k) => `${k < p.step ? '✓' : k === p.step ? '▸' : '·'} ${t(s.text)}`).join(' ')}`;
      const item = c.reward.item ? ITEMS[c.reward.item] : undefined;
      const weapon = c.reward.weapon ? WEAPONS[c.reward.weapon as WeaponId] : undefined;
      const watch = replay && state === 'done' && c.intro.zone === this.host.zoneId() ? () => replay(c) : undefined;
      const where = replay && state === 'done' && !watch ? `▶ ${t('Replay in {0}').replace('{0}', t(ZONES[c.intro.zone].name))}` : undefined;
      return { replay: watch, replayWhere: where, title: `${t(c.numeral)} · ${t(c.title)}`, detail, state, kind: t(ACTS[c.act] ?? 'Story').split(' · ')[0], reward: `${c.reward.shards} ◆${item ? ` + ${item.icon} ${item.name}` : ''}${weapon ? ` + ${weapon.icon} ${weapon.name}` : ''}` };
    });
  }
}
