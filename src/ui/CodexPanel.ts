import { h } from './dom';
import { t, translateTree } from '../i18n';
import { ACHIEVEMENTS } from '../../shared/achievements';
import { CODEX, CODEX_CATEGORIES, type CodexCategory } from '../../shared/codex';
import type { Profile } from '../game/Profile';

/** Achievements & Lore Codex screen (README §16.3). */
export function buildCodexPanel(p: Profile, act: { close(): void; click(): void }): HTMLElement {
  const root = h('div', { class: 'panel wide codex-panel' });
  let tab: 'achievements' | CodexCategory = 'achievements';
  const render = (): void => {
    root.innerHTML = '';
    const got = ACHIEVEMENTS.filter((a) => p.unlocked.has(a.id)).length;
    const tabs = h('div', { class: 'chips inv-tabs' },
      h('button', { class: `btn chip${tab === 'achievements' ? ' on' : ''}`, onclick: () => { act.click(); tab = 'achievements'; render(); } }, `${t('Achievements')} ${got}/${ACHIEVEMENTS.length}`),
      ...CODEX_CATEGORIES.map(([id, name]) => {
        const all = CODEX.filter((c) => c.cat === id);
        const n = all.filter((c) => p.codex.has(c.id)).length;
        return h('button', { class: `btn chip${tab === id ? ' on' : ''}`, onclick: () => { act.click(); tab = id; render(); } }, `${t(name)} ${n}/${all.length}`);
      }));
    let body: HTMLElement;
    if (tab === 'achievements') {
      body = h('div', { class: 'ach-grid' }, ...ACHIEVEMENTS.map((a) => {
        const on = p.unlocked.has(a.id);
        const hide = a.secret && !on;
        const prog = Math.min(a.goal, Math.floor(p.get(a.stat)));
        return h('div', { class: `ach${on ? ' on' : ''}` },
          h('span', { class: 'ach-icon', text: hide ? '?' : a.icon }),
          h('div', {}, h('b', { text: hide ? 'Secret achievement' : a.name }), h('small', { text: hide ? 'Keep playing to reveal it.' : a.text }),
            !on && !hide && a.goal > 1 ? h('div', { class: 'chal-bar' }, h('div', { style: `width:${Math.round((prog / a.goal) * 100)}%` })) : null));
      }));
    } else {
      body = h('div', { class: 'codex-list' }, ...CODEX.filter((c) => c.cat === tab).map((c) => {
        const on = p.codex.has(c.id);
        return h('div', { class: `codex-entry${on ? '' : ' locked'}` }, h('b', { text: on ? c.title : '? ? ?' }), h('p', { text: on ? c.text : c.hint }));
      }));
    }
    root.append(
      h('div', { class: 'inv-head' }, h('h2', { text: 'Achievements & Lore Codex' }), h('div', { class: 'shards', text: `${t('Codex')} ${p.codexPercent}%` })),
      tabs, body,
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn primary', onclick: () => { act.click(); act.close(); } }, 'Done')));
    // Tabs rebuild the panel, so it translates itself (achievement and codex text are whole text nodes).
    translateTree(root);
  };
  render();
  return root;
}
