import { h } from './dom';
import type { StoryChoice, ChoiceOption } from '../../shared/choices';

/**
 * Story choice card (F34): the moment, its question and two answers
 * (click, or keys 1–2 / D-pad + A), styled like the Omen boon card.
 */
export class ChoicePanel {
  readonly root: HTMLDivElement;
  private choice: StoryChoice | null = null;
  private onPick: ((o: ChoiceOption) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = h('div', { class: 'boon-picker hidden' });
    parent.append(this.root);
  }

  get open(): boolean {
    return this.onPick !== null;
  }

  show(c: StoryChoice, onPick: (o: ChoiceOption) => void): void {
    this.choice = c;
    this.onPick = onPick;
    this.root.innerHTML = '';
    this.root.append(
      h('div', { class: 'omen' }, h('small', { text: 'A choice' }), h('b', { text: c.title }), h('span', { text: c.prompt })),
      h('div', { class: 'boons' }, ...c.options.map((o, i) => h('button', { class: 'boon', onclick: () => this.pick(i) },
        h('span', { class: 'boon-key', text: String(i + 1) }), h('b', { text: o.label }), h('small', { text: o.effect })))));
    this.root.classList.remove('hidden');
  }

  pick(i: number): void {
    const o = this.choice?.options[i];
    const cb = this.onPick;
    if (!o || !cb) return;
    this.onPick = null;
    this.root.classList.add('hidden');
    cb(o);
  }
}
