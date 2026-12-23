import { h } from './dom';
import { t } from '../i18n';
import { studioPresents } from './brand';

/**
 * Film-style overlay for the intro: letterbox bars, story captions, paper
 * white fades between locations, the title slam and a skip hint.
 */
export class CinematicOverlay {
  readonly root: HTMLDivElement;
  private readonly caption: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly fadeEl: HTMLDivElement;
  private readonly skip: HTMLDivElement;
  private readonly studioEl: HTMLElement;
  private captionText = '';
  private readonly line: HTMLDivElement;
  private readonly lineName: HTMLSpanElement;
  private readonly lineText: HTMLSpanElement;
  private lineKey = '';
  private lineShown = -1;
  private readonly cardEl: HTMLDivElement;
  private readonly cardTitle: HTMLHeadingElement;
  private readonly cardSub: HTMLParagraphElement;
  private cardKey = '';
  private readonly wipeEl: HTMLDivElement;
  private readonly skipFill: HTMLSpanElement;
  private readonly skipText: HTMLSpanElement;

  constructor(parent: HTMLElement) {
    this.caption = h('div', { class: 'cine-caption' });
    this.lineName = h('span', { class: 'cine-speaker' });
    this.lineText = h('span', { class: 'cine-line-text' });
    this.line = h('div', { class: 'cine-line' }, this.lineName, this.lineText);
    this.title = h('div', { class: 'cine-title' },
      h('div', { class: 'cine-splat' }),
      h('h1', { class: 'logo', text: 'HELARROW' }),
      h('p', { class: 'tagline', text: 'Draw the line. Loose the arrow. Become the crow.' }));
    this.fadeEl = h('div', { class: 'cine-fade' });
    this.skipText = h('span', { text: 'Press any key to skip' });
    this.skipFill = h('span', { class: 'cine-skip-fill' });
    this.skip = h('div', { class: 'cine-skip' }, this.skipText, h('span', { class: 'cine-skip-bar' }, this.skipFill));
    this.cardTitle = h('h2', {});
    this.cardSub = h('p', {});
    this.cardEl = h('div', { class: 'cine-card' }, h('div', { class: 'cine-card-stroke' }), this.cardTitle, this.cardSub);
    this.wipeEl = h('div', { class: 'cine-wipe' });
    this.studioEl = h('div', { class: 'cine-studio' }, studioPresents());
    this.root = h('div', { class: 'cine hidden' },
      h('div', { class: 'cine-bar top' }),
      h('div', { class: 'cine-bar bottom' }),
      this.caption, this.line, this.cardEl, this.title, this.wipeEl, this.fadeEl, this.studioEl, this.skip);
    parent.append(this.root);
  }

  /** Put a layer of the caller's over the paper fade and under the skip hint (the end credits). */
  mount(el: HTMLElement): void {
    this.root.insertBefore(el, this.skip);
  }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
    // Let the bars slide in on the next frame.
    requestAnimationFrame(() => this.root.classList.toggle('bars', on));
    if (!on) {
      this.setCaption('');
      this.setLine('', '', 0);
      this.title.classList.remove('slam');
      this.skip.classList.remove('visible');
      this.studio(false);
      this.card(null);
      this.wipe(0);
      this.fadeTone('white');
    }
  }

  /** The "HelaO2 presents" card that opens the intro (H1). */
  studio(on: boolean): void {
    this.studioEl.classList.toggle('visible', on);
  }

  /** Paper-white fade, 0 = clear, 1 = solid. Stays usable while the overlay is hidden. */
  fade(a: number): void {
    this.fadeEl.style.opacity = a.toFixed(3);
    this.fadeEl.style.display = a > 0.001 ? 'block' : 'none';
  }

  /** White (paper) or black fades. */
  fadeTone(tone: 'white' | 'black'): void {
    this.fadeEl.classList.toggle('black', tone === 'black');
  }

  /** Ink wipe across the frame: 0 = gone, 0..1 sweeping in, 1 = covered, 1..2 sweeping out the far side. */
  wipe(k: number): void {
    if (k <= 0.001 || k >= 1.999) {
      this.wipeEl.style.display = 'none';
      return;
    }
    // A ragged brush edge: the leading edge comes in from the left, the trailing edge leaves on the right.
    const edge = (x: number, i: number): number => x + Math.sin(i * 2.3) * 3 + Math.sin(i * 5.1) * 2;
    const lead = k <= 1 ? k * 118 - 9 : 109;
    const tail = k <= 1 ? -9 : (k - 1) * 118 - 9;
    const n = 10;
    const pts: string[] = [];
    for (let i = 0; i <= n; i++) pts.push(`${edge(lead, i).toFixed(1)}% ${(i * 100 / n).toFixed(1)}%`);
    for (let i = n; i >= 0; i--) pts.push(`${edge(tail, i + 7).toFixed(1)}% ${(i * 100 / n).toFixed(1)}%`);
    this.wipeEl.style.clipPath = `polygon(${pts.join(',')})`;
    this.wipeEl.style.display = 'block';
  }

  /** A title card (a chapter, a land, a Warden's name); null hides it. */
  card(c: { title: string; sub?: string } | null): void {
    const key = c ? `${c.title}|${c.sub ?? ''}` : '';
    if (key === this.cardKey) return;
    this.cardKey = key;
    this.cardEl.classList.remove('visible');
    if (!c) return;
    this.cardTitle.textContent = c.title;
    this.cardSub.textContent = c.sub ?? '';
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('visible');
  }

  setCaption(text: string): void {
    if (text === this.captionText) return;
    this.captionText = text;
    this.caption.classList.remove('visible');
    if (!text) return;
    this.caption.textContent = text;
    // Restart the transition.
    void this.caption.offsetWidth;
    this.caption.classList.add('visible');
  }

  /**
   * A spoken line: the speaker's name on an ink plate and the words typed
   * out `shown` characters at a time (the whole line once it is spoken).
   */
  setLine(speaker: string, text: string, shown: number): void {
    const key = `${speaker}|${text}`;
    if (!text) {
      if (this.lineKey) this.line.classList.remove('visible');
      this.lineKey = '';
      return;
    }
    if (key !== this.lineKey) {
      this.lineKey = key;
      this.lineShown = -1;
      this.lineName.textContent = speaker;
      this.line.classList.remove('visible');
      void this.line.offsetWidth;
      this.line.classList.add('visible');
    }
    const n = Math.min(text.length, Math.max(0, Math.floor(shown)));
    if (n === this.lineShown) return;
    this.lineShown = n;
    // Keep the full line laid out (invisible tail) so the box does not grow as it types.
    this.lineText.replaceChildren(document.createTextNode(text.slice(0, n)), h('span', { class: 'cine-tail', text: text.slice(n) }));
  }

  slam(): void {
    // Built before the language loads: word it now (playtest: the slam line stayed English).
    const line = this.title.querySelector('.tagline');
    if (line) line.textContent = t('Draw the line. Loose the arrow. Become the crow.');
    this.title.classList.remove('slam');
    void this.title.offsetWidth;
    this.title.classList.add('slam');
  }

  showSkip(on: boolean): void {
    this.skip.classList.toggle('visible', on);
    this.skip.classList.remove('hold');
    // The intro's own hint (a cutscene's "hold to skip" may have been left here), in the player's language.
    const text = t('Press any key to skip');
    if (on && this.skipText.textContent !== text) this.skipText.textContent = text;
  }

  /** Hold-to-skip (cutscenes, J1): the hint and how far the hold has got (0..1). */
  skipHold(on: boolean, text: string, progress: number): void {
    this.skip.classList.toggle('visible', on);
    this.skip.classList.add('hold');
    if (this.skipText.textContent !== text) this.skipText.textContent = text;
    this.skipFill.style.transform = `scaleX(${Math.max(0, Math.min(1, progress)).toFixed(3)})`;
  }
}
