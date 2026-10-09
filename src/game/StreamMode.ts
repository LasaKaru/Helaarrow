import * as THREE from 'three';
import { StreamPoll, parseVote, pickEffects, type StreamEffect } from '../../shared/twitch';
import { TwitchChat } from '../net/Twitch';

export interface StreamHost {
  readonly time: number;
  playing(): boolean;
  apply(effect: StreamEffect, voters: string[]): void;
  toast(text: string): void;
  playerPos(): THREE.Vector3;
}

/** How often a poll opens and how long voting lasts (seconds). */
const POLL_EVERY = 75;
const POLL_FOR = 25;

/**
 * Stream mode (README §18): reads the streamer's Twitch chat and runs
 * "Chat decides" polls — viewers type !1, !2 or !3 and the winning effect
 * lands in the game. Chat-summoned Yakshas carry their voters' names.
 */
export class StreamMode {
  readonly chat = new TwitchChat();
  poll: StreamPoll | null = null;
  private nextPoll = 20;
  status = '';
  /** Named Yakshas: enemy id → viewer name and nameplate. */
  private readonly named = new Map<number, { name: string; el: HTMLDivElement }>();

  constructor(private readonly host: StreamHost, private readonly widget: HTMLDivElement, private readonly labels: HTMLElement) {
    this.chat.onMessage = (user, text) => this.onChat(user, text);
    this.chat.onStatus = (s) => {
      this.status = s;
      this.host.toast(`📺 ${s}`);
    };
  }

  get enabled(): boolean {
    return this.chat.connected || this.simulated;
  }

  /** Tests and offline demos can feed chat lines directly. */
  simulated = false;

  onChat(user: string, text: string): void {
    const p = this.poll;
    if (!p) return;
    const v = parseVote(text, p.options.length);
    if (v !== null) p.vote(user, v);
  }

  name(enemyId: number, viewer: string): void {
    const el = document.createElement('div');
    el.className = 'nameplate chat-name';
    el.textContent = `📺 ${viewer}`;
    this.labels.append(el);
    this.named.set(enemyId, { name: viewer, el });
  }

  nameOf(enemyId: number): string | null {
    return this.named.get(enemyId)?.name ?? null;
  }

  update(dt: number, enemies: Map<number, { pos: THREE.Vector3; alive: boolean }>, camera: THREE.Camera, w: number, h: number): void {
    // Nameplates over chat-summoned Yakshas.
    for (const [id, n] of this.named) {
      const e = enemies.get(id);
      if (!e || !e.alive) {
        n.el.remove();
        this.named.delete(id);
        continue;
      }
      const p = e.pos.clone().setY(e.pos.y + 2.6).project(camera);
      const vis = p.z > -1 && p.z < 1;
      n.el.style.display = vis ? 'block' : 'none';
      if (vis) n.el.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * w}px, ${(-p.y * 0.5 + 0.5) * h}px)`;
    }
    if (!this.enabled || !this.host.playing()) {
      this.widget.classList.add('hidden');
      return;
    }
    const t = this.host.time;
    if (!this.poll) {
      this.nextPoll -= dt;
      if (this.nextPoll <= 0) {
        this.poll = new StreamPoll(pickEffects(Math.random), t + POLL_FOR);
        this.host.toast('📺 Chat decides! Type !1, !2 or !3');
      }
    } else if (t >= this.poll.endsAt) {
      const p = this.poll;
      this.poll = null;
      this.nextPoll = POLL_EVERY;
      const win = p.winner();
      if (win === null) this.host.toast('📺 Chat stayed quiet — no effect this time');
      else this.host.apply(p.options[win], p.voters(win));
    }
    this.render();
  }

  private renderKey = '';
  private render(): void {
    const p = this.poll;
    if (!p) {
      const key = `next:${Math.ceil(this.nextPoll)}`;
      if (key !== this.renderKey) {
        this.renderKey = key;
        this.widget.innerHTML = `<b>📺 CHAT DECIDES</b><span class="sw-next">next poll in ${Math.ceil(this.nextPoll)}s</span>`;
      }
      this.widget.classList.remove('hidden');
      return;
    }
    const c = p.counts();
    const total = Math.max(1, c.reduce((a, b) => a + b, 0));
    const left = Math.max(0, Math.ceil(p.endsAt - this.host.time));
    const key = `${c.join()}|${left}`;
    if (key === this.renderKey) return;
    this.renderKey = key;
    this.widget.innerHTML = `<b>📺 CHAT DECIDES · ${left}s</b>` + p.options.map((o, i) =>
      `<div class="sw-opt"><span>!${i + 1} ${o.icon} ${o.name}</span><i style="width:${Math.round((c[i] / total) * 100)}%"></i><em>${c[i]}</em></div>`).join('');
    this.widget.classList.remove('hidden');
  }

  stop(): void {
    this.chat.disconnect();
    this.simulated = false;
    this.poll = null;
    this.widget.classList.add('hidden');
  }
}
