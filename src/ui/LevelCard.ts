import { h } from './dom';
import { t, translateTree } from '../i18n';
import { formatClock, type LevelCardData } from '../game/LevelFlow';

export interface LevelCardActions {
  /** On to the next level (travelling to its land if needed). */
  next(): void;
  /** The level map. */
  map(): void;
  /** Close and carry on exploring. */
  close(): void;
}

/**
 * Level Complete (H9): stars inked in one by one, time against par,
 * banishes, rewards, the next reward to aim for, and where to go next.
 */
/** Seconds the card waits for an answer before it goes on to the next mission by itself. */
export const AUTO_NEXT_SECONDS = 5;

export class LevelCard {
  private root: HTMLDivElement | null = null;
  private timer = 0;
  private stopWatch: (() => void) | null = null;

  constructor(private readonly parent: HTMLElement) {}

  get open(): boolean {
    return this.root !== null;
  }

  show(d: LevelCardData, a: LevelCardActions): void {
    this.close();
    const star = (i: number): HTMLElement => h('span', { class: `lc-star${i < d.stars ? ' on' : ''}${i >= d.before && i < d.stars ? ' new' : ''}`, style: `--i:${i}`, text: '★' });
    const line = (label: string, value: string, good: boolean | null = null): HTMLElement =>
      h('div', { class: `lc-line${good === true ? ' good' : good === false ? ' miss' : ''}` }, h('span', { text: label }), h('b', { text: value }));
    // Out with an ink wipe, then on.
    const done = (fn: () => void, wipe = false) => (): void => {
      const root = this.root;
      if (wipe && root) {
        this.stop();
        root.classList.add('lc-leaving');
        window.setTimeout(() => { if (this.root === root) { this.close(); fn(); } }, 650);
        return;
      }
      this.close();
      fn();
    };
    const par = d.level.par * 60;
    this.root = h('div', { class: 'level-card' },
      h('div', { class: 'panel center lc-panel' },
        h('div', { class: 'lc-kicker', text: `${t('LEVEL')} ${d.level.n}` }),
        h('h1', { class: 'logo small', text: 'LEVEL COMPLETE' }),
        h('p', { class: 'lead lc-title', text: t(d.level.title) }),
        h('div', { class: 'lc-stars' }, star(0), star(1), star(2)),
        h('div', { class: 'lc-lines' },
          line(t('Progress'), '100% ★', true),
          line(`${t('Time')} (${t('par')} ${formatClock(par)})`, formatClock(d.seconds), d.seconds <= par),
          line(t('Banished'), String(d.banished), d.banished === 0),
          line(t('Rewards'), d.reward),
          d.milestone ? line(t('Milestone'), d.milestone, true) : null,
          line(t('Stars'), `${d.totalStars} ★`)),
        h('p', { class: 'small lc-teaser', text: d.teaser }),
        d.act ? h('p', { class: 'lc-act', text: d.act }) : null,
        // The next mission: its story and its first goal, and the count to it.
        d.preview ? h('div', { class: 'lc-preview' },
          h('div', { class: 'lc-kicker', text: t('NEXT MISSION') }),
          h('b', { class: 'lc-prev-title', text: `${d.preview.title} · ${d.preview.land}` }),
          h('p', { class: 'small lc-prev-text', text: d.preview.synopsis }),
          d.preview.goal ? h('p', { class: 'small lc-prev-goal', text: `▸ ${d.preview.goal}` }) : null) : null,
        d.next ? h('div', { class: 'lc-auto' },
          h('span', { class: 'lc-ring', style: `--secs:${AUTO_NEXT_SECONDS}s` }, h('b', { class: 'lc-count', text: String(AUTO_NEXT_SECONDS) })),
          h('span', { class: 'small', text: t('Starting the next mission… press any key to stay') })) : null,
        h('div', { class: 'stack' },
          d.next ? h('button', { class: 'btn primary', onclick: done(a.next, true) }, `${t('Next level')} ▸ ${d.next}`) : h('p', { class: 'lead', text: 'The scroll is finished. Thank you for playing!' }),
          h('button', { class: 'btn', onclick: done(a.map) }, 'Level map'),
          h('button', { class: 'btn ghost', onclick: done(a.close) }, 'Explore this land, next mission later'))));
    translateTree(this.root);
    this.parent.append(this.root);
    (this.root.querySelector('button') as HTMLButtonElement | null)?.focus();
    // No answer in AUTO_NEXT_SECONDS: on to the next mission. Any key, click or touch means the player is choosing.
    if (d.next) {
      const root = this.root;
      let left = AUTO_NEXT_SECONDS;
      const count = root.querySelector('.lc-count') as HTMLElement | null;
      const tick = (): void => {
        left--;
        if (count) count.textContent = String(Math.max(0, left));
        if (left <= 0) {
          this.timer = 0;
          done(a.next, true)();
        } else this.timer = window.setTimeout(tick, 1000);
      };
      this.timer = window.setTimeout(tick, 1000);
      const hold = (): void => {
        this.stop();
        root.querySelector('.lc-auto')?.classList.add('held');
      };
      const opts = { capture: true };
      window.addEventListener('keydown', hold, opts);
      window.addEventListener('pointerdown', hold, opts);
      this.stopWatch = () => {
        window.removeEventListener('keydown', hold, opts);
        window.removeEventListener('pointerdown', hold, opts);
      };
    }
  }

  /** Stop counting (the player is choosing). */
  private stop(): void {
    if (this.timer) window.clearTimeout(this.timer);
    this.timer = 0;
    this.stopWatch?.();
    this.stopWatch = null;
  }

  close(): void {
    this.stop();
    this.root?.remove();
    this.root = null;
  }
}
