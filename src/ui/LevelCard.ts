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
export class LevelCard {
  private root: HTMLDivElement | null = null;

  constructor(private readonly parent: HTMLElement) {}

  get open(): boolean {
    return this.root !== null;
  }

  show(d: LevelCardData, a: LevelCardActions): void {
    this.close();
    const star = (i: number): HTMLElement => h('span', { class: `lc-star${i < d.stars ? ' on' : ''}${i >= d.before && i < d.stars ? ' new' : ''}`, style: `--i:${i}`, text: '★' });
    const line = (label: string, value: string, good: boolean | null = null): HTMLElement =>
      h('div', { class: `lc-line${good === true ? ' good' : good === false ? ' miss' : ''}` }, h('span', { text: label }), h('b', { text: value }));
    const done = (fn: () => void) => (): void => { this.close(); fn(); };
    const par = d.level.par * 60;
    this.root = h('div', { class: 'level-card' },
      h('div', { class: 'panel center lc-panel' },
        h('div', { class: 'lc-kicker', text: `${t('LEVEL')} ${d.level.n}` }),
        h('h1', { class: 'logo small', text: 'LEVEL COMPLETE' }),
        h('p', { class: 'lead lc-title', text: t(d.level.title) }),
        h('div', { class: 'lc-stars' }, star(0), star(1), star(2)),
        h('div', { class: 'lc-lines' },
          line(t('Finished'), '★', true),
          line(`${t('Time')} (${t('par')} ${formatClock(par)})`, formatClock(d.seconds), d.seconds <= par),
          line(t('Banished'), String(d.banished), d.banished === 0),
          line(t('Rewards'), d.reward),
          d.milestone ? line(t('Milestone'), d.milestone, true) : null,
          line(t('Stars'), `${d.totalStars} ★`)),
        h('p', { class: 'small lc-teaser', text: d.teaser }),
        d.act ? h('p', { class: 'lc-act', text: d.act }) : null,
        h('div', { class: 'stack' },
          d.next ? h('button', { class: 'btn primary', onclick: done(a.next) }, `${t('Next level')} ▸ ${d.next}`) : h('p', { class: 'lead', text: 'The scroll is finished. Thank you for playing!' }),
          h('button', { class: 'btn', onclick: done(a.map) }, 'Level map'),
          h('button', { class: 'btn ghost', onclick: done(a.close) }, 'Keep exploring'))));
    translateTree(this.root);
    this.parent.append(this.root);
    (this.root.querySelector('button') as HTMLButtonElement | null)?.focus();
  }

  close(): void {
    this.root?.remove();
    this.root = null;
  }
}
