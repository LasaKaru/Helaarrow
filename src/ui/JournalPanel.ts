import { h } from './dom';
import { t } from '../i18n';

export interface JournalEntry {
  title: string;
  detail: string;
  state: 'open' | 'active' | 'done';
  kind: string;
  reward?: string;
  /** Watch this chapter's cutscenes again (finished story chapters). */
  replay?: () => void;
  /** A finished chapter filmed in another land: where to go to watch it again (J8). */
  replayWhere?: string;
}

/** Mission journal: every objective in the zone with its status. */
export function journalScreen(entries: JournalEntry[], close: () => void, click: () => void): HTMLElement {
  const groups: Record<JournalEntry['state'], JournalEntry[]> = { active: [], open: [], done: [] };
  for (const e of entries) groups[e.state].push(e);
  const section = (title: string, list: JournalEntry[]): HTMLElement | null =>
    list.length === 0 ? null : h('div', { class: 'journal-section' },
      h('h3', { text: title }),
      ...list.map((e) => h('div', { class: `quest ${e.state}` },
        h('div', { class: 'quest-head' }, h('span', { class: 'quest-kind', text: e.kind }), h('span', { class: 'quest-title', text: e.title })),
        h('div', { class: 'quest-detail', text: e.detail }),
        e.reward ? h('div', { class: 'quest-reward', text: `${t('Reward')}: ${e.reward}` }) : null,
        e.replay ? h('button', { class: 'btn ghost small quest-replay', onclick: () => { click(); e.replay!(); } }, '▶ Replay cutscenes')
          : e.replayWhere ? h('div', { class: 'quest-reward small', text: e.replayWhere }) : null)));
  return h('div', { class: 'panel wide journal' },
    h('h2', { text: 'Journal' }),
    section('In progress', groups.active),
    section('Available', groups.open),
    section('Completed', groups.done),
    h('div', { class: 'stack row-end' }, h('button', { class: 'btn ghost', onclick: () => { click(); close(); } }, '‹ Back')),
  );
}
