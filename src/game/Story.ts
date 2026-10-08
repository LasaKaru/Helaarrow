import * as THREE from 'three';
import { CHAPTERS, NEW_STORY, advance, storyComplete, type Chapter, type Cutscene, type StoryGoal, type StoryProgress } from '../../shared/story';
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
  play(scene: Cutscene, done: () => void): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
  save(): void;
}

/**
 * Story director (README §5.6): tracks chapter and step progress, plays a
 * chapter's intro cutscene the first time the hero is in its zone, checks
 * each step's goal against live game state, and pays out chapter rewards.
 */
export class Story {
  progress: StoryProgress = { ...NEW_STORY };
  private busy = false;
  private announced = -1;

  constructor(private readonly host: StoryHost) {}

  get chapter(): Chapter | null {
    return CHAPTERS[this.progress.chapter] ?? null;
  }

  get complete(): boolean {
    return storyComplete(this.progress);
  }

  load(p: StoryProgress): void {
    this.progress = { ...p };
    this.busy = false;
    this.announced = -1;
  }

  /** A local banish; counts toward "banish" steps. */
  onBanish(): void {
    const g = this.goal();
    if (g?.kind === 'banish' && !this.busy) this.progress.count++;
  }

  private goal(): StoryGoal | null {
    return this.chapter?.steps[this.progress.step]?.goal ?? null;
  }

  update(): void {
    const ch = this.chapter;
    if (!ch || this.busy) return;
    const h = this.host;
    const p = this.progress;
    const here = h.zoneId() === ch.intro.zone;
    if (!p.seen && here) {
      p.seen = true;
      this.busy = true;
      h.play(ch.intro, () => {
        this.busy = false;
        h.banner(`${ch.numeral} · ${ch.title.toUpperCase()}`, ch.steps[p.step]?.text ?? '');
        h.save();
      });
      return;
    }
    if (this.announced !== p.chapter && p.seen) this.announced = p.chapter;
    else if (this.announced !== p.chapter && !here) {
      // Chapter set somewhere else: point the way.
      this.announced = p.chapter;
      h.toast(`${ch.numeral}: ${ch.title} — ${ch.steps[p.step]?.text ?? ''}`);
    }
    const step = ch.steps[p.step];
    if (!step || !this.met(step.goal)) return;
    h.toast(`✓ ${step.text}`);
    const finished = advance(p);
    if (!finished) {
      h.save();
      return;
    }
    const done = (): void => {
      this.busy = false;
      h.reward(ch.reward.shards, ch.reward.item);
      const item = ch.reward.item ? ITEMS[ch.reward.item] : undefined;
      h.banner(`${ch.numeral} COMPLETE`, `${ch.title} · +${ch.reward.shards} ◆${item ? ` · ${item.icon} ${item.name}` : ''}`);
      if (this.complete) window.setTimeout(() => h.banner('THE SCROLL IS FINISHED', 'Thank you for playing the story of Helarrow'), 4200);
      h.save();
    };
    if (ch.outro && h.zoneId() === ch.outro.zone) {
      this.busy = true;
      h.play(ch.outro, done);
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
    }
  }

  /** HUD objective: text and a world target to point at. */
  objective(sites: { x: number; z: number; open: boolean }[]): { text: string; target: [number, number] | null } | null {
    const ch = this.chapter;
    if (!ch) return null;
    const step = ch.steps[this.progress.step];
    if (!step) return null;
    const g = step.goal;
    const here = this.host.zoneId() === ch.zone;
    let text = `${ch.numeral}: ${step.text}`;
    let target: [number, number] | null = null;
    if (g.kind === 'banish') text += ` (${Math.min(this.progress.count, g.count)}/${g.count})`;
    if (g.kind === 'banners' && here) text += ` (${this.host.captured()}/${g.count})`;
    if (!here && g.kind !== 'zone') text = `${ch.numeral}: Travel to ${ZONES[ch.zone].name}`;
    else if (g.kind === 'reach') target = [g.x, g.z];
    else if (g.kind === 'talk') {
      const npc = MISSIONS[ch.zone].npcs.find((n) => n.id === g.npc);
      if (npc) target = npc.pos;
    } else if (g.kind === 'warden') target = ZONES[ch.zone].boss;
    else if (g.kind === 'banners') {
      const p = this.host.playerPos();
      let best = Infinity;
      for (const s of sites) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (s.open && d < best) {
          best = d;
          target = [s.x, s.z];
        }
      }
    }
    return { text, target };
  }

  /** Journal: every chapter, with the current one's steps. */
  journal(): JournalEntry[] {
    const p = this.progress;
    return CHAPTERS.filter((_, i) => i <= p.chapter).map((c, i): JournalEntry => {
      const state = i < p.chapter ? 'done' : 'active';
      const detail = state === 'done' ? c.synopsis
        : `${c.synopsis} ${c.steps.map((s, k) => `${k < p.step ? '✓' : k === p.step ? '▸' : '·'} ${s.text}`).join(' ')}`;
      const item = c.reward.item ? ITEMS[c.reward.item] : undefined;
      return { title: `${c.numeral} — ${c.title}`, detail, state, kind: 'Story', reward: `${c.reward.shards} ◆${item ? ` + ${item.icon} ${item.name}` : ''}` };
    });
  }
}
