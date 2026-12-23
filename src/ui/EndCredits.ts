import { h } from './dom';
import { t } from '../i18n';
import { STUDIO, studioLogo } from './brand';
import { CREDIT_LINES } from './creditsList';
import { HEROES } from '../../shared/heroes';
import { ZONES } from '../../shared/zones';
import { ZoneId } from '../../shared/terrain';
import { ENDING_CODA, ENDING_NARRATION } from '../../shared/narration';

/** How long the credits take to roll past (s). */
export const ROLL_SECONDS = 88;

/** The speaking cast beside the heroes (the main roles of the story). */
const CAST: readonly [string, string][] = [
  ['The Scribe', 'who told it'],
  ['Archivist Rhea', 'who kept the record'],
  ['Akane', 'the shrine maiden'],
  ['Lord Ashgrave', 'of the Red Quill'],
  ['Morwen, the Grey Lady', 'of the Red Quill'],
  ['Minister Gwak', 'of the Red Quill'],
  ['The Erasure', 'the blank page'],
];

/**
 * The end of the story (END): THE END in ink, the credits rolling up the
 * paper of the scroll, and the last card. Driven by the ending's clock
 * (update), so it pauses with the game and can be skipped.
 */
export class EndCredits {
  readonly root: HTMLDivElement;
  private readonly end: HTMLDivElement;
  private readonly rollEl: HTMLDivElement;
  private readonly track: HTMLDivElement;
  private readonly coda: HTMLDivElement;
  private readonly codaNg: HTMLParagraphElement;
  private readonly codaEarned: HTMLParagraphElement;
  private rolling = false;
  private y = 0;
  private speed = 0;

  constructor(parent: HTMLElement) {
    this.end = h('div', { class: 'end-title' },
      h('div', { class: 'cine-splat end-splat' }),
      h('h1', { class: 'logo', text: 'THE END' }),
      h('p', { class: 'end-sub' }));
    this.track = h('div', { class: 'end-roll-track' });
    this.rollEl = h('div', { class: 'end-roll' }, this.track);
    this.codaNg = h('p', { class: 'end-coda-ng' });
    this.codaEarned = h('p', { class: 'end-coda-earned' });
    this.coda = h('div', { class: 'end-coda' },
      h('h1', { class: 'logo small', text: 'HELARROW' }),
      h('p', { class: 'end-coda-line' }),
      this.codaEarned,
      this.codaNg);
    this.root = h('div', { class: 'end-credits hidden' }, this.end, this.rollEl, this.coda);
    parent.append(this.root);
  }

  private build(): void {
    const sec = (title: string, ...rows: HTMLElement[]): HTMLElement => h('section', { class: 'end-sec' }, h('h2', { text: t(title) }), ...rows);
    const row = (role: string, who: string): HTMLElement => h('div', { class: 'end-row' }, h('span', { class: 'end-role', text: t(role) }), h('b', { text: who }));
    const lands = (Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[]).map((z) => ZONES[z]?.name).filter(Boolean) as string[];
    this.track.replaceChildren(
      h('div', { class: 'end-head' }, studioLogo('end-logo'), h('p', { class: 'lead', text: t('presents') }), h('h1', { class: 'logo', text: 'HELARROW' }), h('p', { class: 'tagline', text: t('Draw the line. Loose the arrow. Become the crow.') })),
      sec('The Cast', ...CAST.map(([who, role]) => row(role, who))),
      sec('The Heroes', ...HEROES.map((hr) => row(hr.title, hr.name))),
      sec('The Lands', h('p', { class: 'end-lands', text: lands.join(' · ') })),
      sec('Made by', ...CREDIT_LINES.map(([role, who]) => row(role, who))),
      sec('Special thanks', h('p', { class: 'end-thanks', text: t('To everyone who picked up the bow, and to everyone who painted a land back in colour.') })),
      h('div', { class: 'end-foot' },
        h('p', { class: 'end-big', text: t('Thank you for playing. Ayubowan!') }),
        h('p', { class: 'small', text: `© ${new Date().getFullYear()} ${STUDIO}` })),
    );
  }

  /** THE END, in ink on the paper. */
  showEnd(on: boolean): void {
    const sub = this.end.querySelector('.end-sub');
    if (sub) sub.textContent = t(ENDING_NARRATION[9]);
    this.root.classList.toggle('hidden', !on && !this.rolling && !this.coda.classList.contains('visible'));
    if (on) {
      this.end.classList.remove('visible');
      void this.end.offsetWidth;
    }
    this.end.classList.toggle('visible', on);
  }

  /** Start the roll from below the screen. */
  roll(): void {
    this.build();
    this.root.classList.remove('hidden');
    this.rollEl.classList.add('visible');
    this.rolling = true;
    const vh = this.rollEl.clientHeight || window.innerHeight;
    const content = this.track.scrollHeight || vh * 4;
    this.y = vh;
    this.speed = (vh + content) / ROLL_SECONDS;
    this.place();
  }

  /** Move the roll on; true once it has rolled off the top. */
  update(dt: number): boolean {
    if (!this.rolling) return true;
    this.y -= this.speed * dt;
    this.place();
    const content = this.track.scrollHeight || 0;
    return this.y < -content;
  }

  private place(): void {
    this.track.style.transform = `translate3d(0, ${this.y.toFixed(1)}px, 0)`;
  }

  stop(): void {
    this.rolling = false;
    this.rollEl.classList.remove('visible');
  }

  /** The last card: the Scribe's last line, and New Game+ when it is open. */
  showCoda(ngPlus: boolean, earned: string | null = null): void {
    this.codaEarned.textContent = earned ? `${t('Your ending')}: ${earned}` : '';
    this.root.classList.remove('hidden');
    const line = this.coda.querySelector('.end-coda-line');
    if (line) line.textContent = t(ENDING_CODA);
    this.codaNg.textContent = ngPlus ? t('New Game+ is open: begin the scroll again, harder, with everything you have earned.') : '';
    this.coda.classList.remove('visible');
    void this.coda.offsetWidth;
    this.coda.classList.add('visible');
  }

  hideCoda(): void {
    this.coda.classList.remove('visible');
    this.root.classList.add('hidden');
  }

  get isRolling(): boolean {
    return this.rolling;
  }
}
