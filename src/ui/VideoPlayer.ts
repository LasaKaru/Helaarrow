import { h } from './dom';
import { t } from '../i18n';

/** The videos the game ships (public/video, made by scripts/trailer: README there). */
export const VIDEOS = {
  intro: { file: 'video/intro.webm', poster: 'video/intro.jpg', title: 'The story', text: 'How the colour left Hela, and who went to bring it back.' },
  trailer: { file: 'video/trailer.webm', poster: 'video/trailer.jpg', title: 'Trailer', text: 'The one-minute trailer.' },
  gameplay: { file: 'video/gameplay.webm', poster: 'video/gameplay.jpg', title: 'Gameplay', text: 'Missions, heroes, companions and the lands, as you play them.' },
  first: { file: 'video/trailer-2026.webm', poster: 'video/trailer-2026.jpg', title: 'The first trailer', text: 'From before the heroes had their 3D models.' },
} as const;
export type VideoId = keyof typeof VIDEOS;

export interface VideoPlayOptions {
  /** 0..1, the player's master volume. */
  volume: number;
  /** Ended, skipped or closed. `played` is false when the file could not be played at all (fall back). */
  done: (played: boolean) => void;
  /** First-visit intro: Skip says "Skip intro". */
  skipLabel?: string;
}

/**
 * Full-screen video with sound (the intro, the trailers). The desktop build lets it start with sound at once;
 * a browser that holds sound back until the player has clicked shows a "Play with sound" button rather than
 * playing silently. Esc, Enter, Space or a pad button (Game forwards those) skips.
 */
export class VideoPlayer {
  private root: HTMLDivElement | null = null;
  private video: HTMLVideoElement | null = null;
  private finish: ((played: boolean) => void) | null = null;
  private onKey = (e: KeyboardEvent): void => {
    if (!this.root) return;
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    }
  };

  constructor(private readonly parent: HTMLElement) {}

  get open(): boolean {
    return this.root !== null;
  }

  play(id: VideoId, opts: VideoPlayOptions): void {
    this.close(false);
    const def = VIDEOS[id];
    const base = import.meta.env?.BASE_URL ?? '/';
    const video = h('video', { class: 'vp-video', playsinline: 'true', preload: 'auto' }) as HTMLVideoElement;
    video.src = `${base}${def.file}`;
    video.poster = `${base}${def.poster}`;
    video.volume = Math.max(0, Math.min(1, opts.volume));
    video.muted = opts.volume <= 0;
    const skip = h('button', { class: 'btn ghost vp-skip', onclick: () => this.skip() }, `${t(opts.skipLabel ?? 'Skip')} ▸`);
    const start = h('button', { class: 'btn primary vp-start hidden', onclick: () => { start.classList.add('hidden'); void video.play().catch(() => this.fail()); } }, `▶ ${t('Play with sound')}`);
    this.root = h('div', { class: 'video-player' }, video, start, h('div', { class: 'vp-bar' }, h('span', { class: 'vp-title', text: t(def.title) }), skip)) as HTMLDivElement;
    this.video = video;
    this.finish = opts.done;
    video.addEventListener('ended', () => this.close(true));
    video.addEventListener('error', () => this.fail());
    this.parent.append(this.root);
    window.addEventListener('keydown', this.onKey, true);
    // With sound, always: if the browser refuses to start with sound (no click yet), ask for the click.
    void video.play().catch((e: unknown) => {
      if ((e as { name?: string })?.name === 'NotAllowedError') start.classList.remove('hidden');
      else this.fail();
    });
  }

  /** The player asked to move on. */
  skip(): void {
    this.close(true);
  }

  private fail(): void {
    this.close(false);
  }

  private close(played: boolean): void {
    const fin = this.finish;
    this.finish = null;
    window.removeEventListener('keydown', this.onKey, true);
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video = null;
    }
    if (this.root) {
      const r = this.root;
      this.root = null;
      r.classList.add('vp-out');
      window.setTimeout(() => r.remove(), 400);
    }
    fin?.(played);
  }
}
