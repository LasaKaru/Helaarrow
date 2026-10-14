import { h } from './dom';
import { BOARDS, BOARD_IDS, untilReset, type BoardId } from '../../shared/challenges';
import { ITEMS } from '../../shared/items';
import { heroById } from '../../shared/heroes';
import type { Challenges } from '../game/Challenges';
import { fetchBoard } from '../net/Leaderboard';

const dur = (ms: number): string => {
  const hTot = Math.floor(ms / 3_600_000);
  const d = Math.floor(hTot / 24), hr = hTot % 24, m = Math.floor((ms % 3_600_000) / 60_000);
  return d > 0 ? `${d}d ${hr}h` : `${hr}h ${m}m`;
};

/** Challenges & leaderboards screen (README §16.2). */
export interface ChallengeExtras {
  /** Your best on boards the challenge tracker does not keep (archery). */
  bestFor?(board: BoardId): number | null;
  /** Challenge scrolls and their stars (F22). */
  scrolls?: { name: string; zone: string; rule: string; stars: number }[];
}

export function buildChallengesPanel(ch: Challenges, me: string, act: { close(): void; click(): void }, extras: ChallengeExtras = {}): HTMLElement {
  const root = h('div', { class: 'panel wide challenges-panel' });
  let board: BoardId = 'endless-daily';
  const boardBox = h('div', { class: 'board' });
  const loadBoard = (): void => {
    boardBox.innerHTML = '';
    boardBox.append(h('p', { class: 'small', text: 'Loading…' }));
    const b = ch.bests;
    const mine = extras.bestFor?.(board) ?? (board === 'banish-weekly' ? b.weekBanish : board === 'endless-daily' ? b.waveToday : b.wave);
    void fetchBoard(board).then((r) => {
      boardBox.innerHTML = '';
      if (!r) {
        boardBox.append(h('p', { class: 'small', text: `Leaderboards are offline (no game server). Your best: ${mine} ${BOARDS[board].unit}.` }));
        return;
      }
      if (!r.entries.length) boardBox.append(h('p', { class: 'small', text: 'No scores yet — be the first.' }));
      boardBox.append(h('ol', { class: 'board-list' }, ...r.entries.map((e) => h('li', { class: e.name.toLowerCase() === me.toLowerCase() ? 'me' : '' },
        h('span', { class: 'b-name', text: e.name }), h('span', { class: 'b-hero', text: heroById(e.hero).name }), h('b', { text: String(e.score) })))));
      boardBox.append(h('p', { class: 'small', text: `Your best: ${mine} ${BOARDS[board].unit}` }));
    });
  };
  const render = (): void => {
    root.innerHTML = '';
    const t = Date.now();
    const row = (v: ReturnType<Challenges['list']>[number]): HTMLElement => {
      const mat = v.def.reward.mat ? ITEMS[v.def.reward.mat[0]] : undefined;
      return h('div', { class: `chal${v.done ? ' done' : ''}` },
        h('div', { class: 'chal-text' }, h('b', { text: `${v.done ? '✓ ' : ''}${v.def.text}` }),
          h('small', { text: `${v.def.reward.shards} ◆${v.def.reward.xp ? ` · ${v.def.reward.xp} XP` : ''}${mat ? ` · ${v.def.reward.mat![1]}× ${mat.icon} ${mat.name}` : ''}` })),
        h('div', { class: 'chal-bar' }, h('div', { style: `width:${Math.round((v.progress / v.def.goal) * 100)}%` })),
        h('small', { class: 'chal-num', text: `${v.progress} / ${v.def.goal}` }));
    };
    const list = ch.list();
    root.append(
      h('h2', { text: 'Challenges & Leaderboards' }),
      h('div', { class: 'chal-cols' },
        h('div', {},
          h('h3', { text: `Daily · resets in ${dur(untilReset(t, false))}` }), ...list.filter((v) => !v.weekly).map(row),
          h('h3', { text: `Weekly · resets in ${dur(untilReset(t, true))}` }), ...list.filter((v) => v.weekly).map(row),
          extras.scrolls ? h('h3', { text: `Challenge scrolls · ${extras.scrolls.reduce((a, s) => a + s.stars, 0)} / ${extras.scrolls.length * 3} ★` }) : null,
          ...(extras.scrolls ?? []).map((s) => h('div', { class: `chal${s.stars ? ' done' : ''}` },
            h('div', { class: 'chal-text' }, h('b', { text: `${'★'.repeat(s.stars)}${'☆'.repeat(3 - s.stars)} ${s.name}` }), h('small', { text: `${s.zone} · ${s.rule}` }))))),
        h('div', {},
          h('div', { class: 'chips inv-tabs' }, ...BOARD_IDS.map((id) => h('button', { class: `btn chip${board === id ? ' on' : ''}`, onclick: () => { act.click(); board = id; render(); } }, BOARDS[id].name))),
          boardBox)),
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn primary', onclick: () => { act.click(); act.close(); } }, 'Done')));
    loadBoard();
  };
  render();
  return root;
}
