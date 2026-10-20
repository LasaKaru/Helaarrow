import * as THREE from 'three';
import { SIDE_STORIES, nextChapter, parseSide, sideStory, type SideChapter, type SideProgress } from '../../shared/sidestories';
import type { ZoneId } from '../../shared/terrain';

export interface SideHost {
  /** The ally following you right now (null when alone). */
  companion(): string | null;
  companionPos(): THREE.Vector3 | null;
  bond(ally: string): number;
  name(ally: string): string;
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  /** The zone's Warden has fallen (siege victory). */
  victory(): boolean;
  dialog(html: string | null): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
  reward(shards: number, item?: string): void;
}

type Stat = 'headshot' | 'reaction' | 'perfect' | 'mask';
const KEY = 'helarrow.sideStories.v1';

/**
 * Companion side stories (F33): talk to the ally following you to begin
 * their next chapter once your bond is high enough; progress counts only
 * while they are at your side.
 */
export class SideStories {
  private progress: Record<string, SideProgress> = {};
  private talking = false;

  constructor(private readonly host: SideHost) {
    try {
      this.progress = parseSide(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.progress = {};
    }
  }

  private get(ally: string): SideProgress {
    return (this.progress[ally] ??= { done: 0, active: false, count: 0 });
  }

  /** Has this ally's whole story been told? */
  finished(ally: string): boolean {
    const s = sideStory(ally);
    return !!s && this.get(ally).done >= s.chapters.length;
  }

  /** Chapters told per ally (for the companions panel). */
  told(ally: string): number {
    return this.get(ally).done;
  }

  private current(): { ally: string; ch: SideChapter; p: SideProgress } | null {
    const ally = this.host.companion();
    if (!ally) return null;
    const s = sideStory(ally);
    const p = this.get(ally);
    if (!s || !p.active || p.done >= s.chapters.length) return null;
    return { ally, ch: s.chapters[p.done], p };
  }

  /** E near the companion: begin their next chapter (or hear how it is going). */
  interact(pressed: boolean, key: string): string | null {
    const ally = this.host.companion();
    const cp = this.host.companionPos();
    if (!ally || !cp) return this.close();
    const p = this.host.playerPos();
    if (Math.hypot(cp.x - p.x, cp.z - p.z) > 2.6) return this.close();
    const s = sideStory(ally);
    const prog = this.get(ally);
    const ch = prog.active ? s?.chapters[prog.done] ?? null : nextChapter(ally, prog, this.host.bond(ally));
    if (!s || !ch) return this.close();
    const name = this.host.name(ally);
    if (this.talking) {
      if (!pressed) return prog.active ? null : `<b>[${key}]</b> Begin “${ch.title}” · walk away to wait`;
      this.talking = false;
      this.host.dialog(null);
      if (!prog.active) {
        prog.active = true;
        prog.count = 0;
        this.host.banner(`${s.title.toUpperCase()} · ${['I', 'II', 'III'][prog.done]}`, `${ch.title} — ${ch.objective}`);
        this.save();
      }
      return null;
    }
    if (pressed) {
      this.talking = true;
      const body = prog.active ? `<p>${ch.objective}. ${this.status(ch, prog)}</p>` : ch.intro.map((l) => `<p>${l}</p>`).join('');
      this.host.dialog(`<div class="dlg-name">${name}<span>${s.title} · chapter ${prog.done + 1} of 3</span></div>${body}`);
      return null;
    }
    return `<b>[${key}]</b> Talk with ${name}${prog.active ? '' : ' · a story to tell'}`;
  }

  private close(): null {
    if (this.talking) {
      this.talking = false;
      this.host.dialog(null);
    }
    return null;
  }

  private status(ch: SideChapter, p: SideProgress): string {
    const g = ch.goal;
    if (g.kind === 'banish' || g.kind === 'count') return `${p.count} of ${g.count} so far.`;
    return '';
  }

  /** A Yaksha banished by the player. */
  onKill(): void {
    const c = this.current();
    if (c?.ch.goal.kind === 'banish') this.bump(c);
  }

  onStat(stat: Stat): void {
    const c = this.current();
    if (c?.ch.goal.kind === 'count' && c.ch.goal.stat === stat) this.bump(c);
  }

  private bump(c: { ally: string; ch: SideChapter; p: SideProgress }): void {
    const g = c.ch.goal as { count: number };
    c.p.count++;
    if (c.p.count >= g.count) this.complete(c);
    else if (c.p.count % 5 === 0) this.save();
  }

  update(): void {
    const c = this.current();
    if (!c) return;
    const g = c.ch.goal;
    const p = this.host.playerPos();
    if (g.kind === 'zone' && this.host.zone() === g.zone) this.complete(c);
    else if (g.kind === 'reach' && this.host.zone() === g.zone && Math.hypot(p.x - g.x, p.z - g.z) < g.radius) this.complete(c);
    else if (g.kind === 'warden' && this.host.zone() === g.zone && this.host.victory()) this.complete(c);
  }

  private complete(c: { ally: string; ch: SideChapter; p: SideProgress }): void {
    const s = sideStory(c.ally)!;
    c.p.active = false;
    c.p.count = 0;
    c.p.done++;
    const name = this.host.name(c.ally);
    this.host.toast(`${name}: “${c.ch.outro}”`);
    if (c.p.done >= s.chapters.length) {
      this.host.banner(`${s.title.toUpperCase()} · TOLD`, `${name}’s story is finished — their ability now comes round faster`);
      this.host.reward(s.reward.shards, s.reward.item);
    } else {
      this.host.banner(`${c.ch.title.toUpperCase()} · DONE`, `${name} will have more to tell as your bond grows`);
      this.host.reward(150);
    }
    this.save();
  }

  objective(): string | null {
    const c = this.current();
    if (!c) return null;
    const g = c.ch.goal;
    const n = this.host.name(c.ally);
    if (g.kind === 'banish' || g.kind === 'count') return `${n}: ${c.ch.objective} · ${c.p.count}/${g.count}`;
    if (g.kind === 'reach') return `${n}: ${c.ch.objective}${this.host.zone() === g.zone ? ` · ${Math.round(Math.hypot(this.host.playerPos().x - g.x, this.host.playerPos().z - g.z))} m` : ''}`;
    return `${n}: ${c.ch.objective}`;
  }

  /** Where the current chapter wants you (for a map waypoint), in this zone. */
  target(): [number, number] | null {
    const c = this.current();
    const g = c?.ch.goal;
    return g?.kind === 'reach' && this.host.zone() === g.zone ? [g.x, g.z] : null;
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.progress));
    } catch {
      /* private mode */
    }
  }

  /** Every ally with a story (for tests and the panel). */
  static allies(): string[] {
    return SIDE_STORIES.map((s) => s.ally);
  }
}
