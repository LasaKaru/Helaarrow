import { h } from './dom';
import type { BoonDef, CurseDef } from '../../shared/modifiers';

/**
 * Endless Siege Omen card (README §6.4): shows the curse that just fell and
 * three boons to choose from (click, or keys 1–3 / D-pad + A).
 */
export class BoonPicker {
  readonly root: HTMLDivElement;
  private choices: BoonDef[] = [];
  private onPick: ((b: BoonDef) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = h('div', { class: 'boon-picker hidden' });
    parent.append(this.root);
  }

  get open(): boolean {
    return this.onPick !== null;
  }

  show(curse: CurseDef | null, choices: BoonDef[], multiplier: number, onPick: (b: BoonDef) => void, title?: string): void {
    this.choices = choices;
    this.onPick = onPick;
    this.root.innerHTML = '';
    this.root.append(
      h('div', { class: 'omen' }, h('small', { text: title ?? 'An Omen falls on the siege' }),
        curse ? h('b', { text: `${curse.icon} ${curse.name}` }) : h('b', { text: `score ×${multiplier.toFixed(2)}` }),
        curse ? h('span', { text: `${title ? 'Next floor: ' : ''}${curse.text} · score ×${multiplier.toFixed(2)}` }) : h('span', { text: 'No new curse on the next floor' })),
      h('h3', { text: 'Choose a boon' }),
      h('div', { class: 'boons' }, ...choices.map((b, i) => h('button', { class: 'boon', onclick: () => this.pick(i) },
        h('span', { class: 'boon-key', text: String(i + 1) }), h('span', { class: 'boon-icon', text: b.icon }), h('b', { text: b.name }), h('small', { text: b.text })))));
    this.root.classList.remove('hidden');
  }

  pick(i: number): void {
    const b = this.choices[i];
    const cb = this.onPick;
    if (!b || !cb) return;
    this.onPick = null;
    this.root.classList.add('hidden');
    cb(b);
  }

  close(): void {
    this.onPick = null;
    this.root.classList.add('hidden');
  }
}
