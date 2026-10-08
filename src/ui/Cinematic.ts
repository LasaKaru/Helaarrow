import { h } from './dom';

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
  private captionText = '';

  constructor(parent: HTMLElement) {
    this.caption = h('div', { class: 'cine-caption' });
    this.title = h('div', { class: 'cine-title' },
      h('div', { class: 'cine-splat' }),
      h('h1', { class: 'logo', text: 'HELARROW' }),
      h('p', { class: 'tagline', text: 'Draw the line. Loose the arrow. Become the crow.' }));
    this.fadeEl = h('div', { class: 'cine-fade' });
    this.skip = h('div', { class: 'cine-skip', text: 'Press any key to skip' });
    this.root = h('div', { class: 'cine hidden' },
      h('div', { class: 'cine-bar top' }),
      h('div', { class: 'cine-bar bottom' }),
      this.caption, this.title, this.skip, this.fadeEl);
    parent.append(this.root);
  }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
    // Let the bars slide in on the next frame.
    requestAnimationFrame(() => this.root.classList.toggle('bars', on));
    if (!on) {
      this.setCaption('');
      this.title.classList.remove('slam');
      this.skip.classList.remove('visible');
    }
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

  slam(): void {
    this.title.classList.remove('slam');
    void this.title.offsetWidth;
    this.title.classList.add('slam');
  }

  showSkip(on: boolean): void {
    this.skip.classList.toggle('visible', on);
  }
}
