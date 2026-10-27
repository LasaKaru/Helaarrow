import { h } from './dom';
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
    this.skip = h('div', { class: 'cine-skip', text: 'Press any key to skip' });
    this.studioEl = h('div', { class: 'cine-studio' }, studioPresents());
    this.root = h('div', { class: 'cine hidden' },
      h('div', { class: 'cine-bar top' }),
      h('div', { class: 'cine-bar bottom' }),
      this.caption, this.line, this.title, this.fadeEl, this.studioEl, this.skip);
    parent.append(this.root);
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
    this.title.classList.remove('slam');
    void this.title.offsetWidth;
    this.title.classList.add('slam');
  }

  showSkip(on: boolean): void {
    this.skip.classList.toggle('visible', on);
  }
}
