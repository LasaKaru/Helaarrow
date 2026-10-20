import type { SeasonPass } from '../game/SeasonPass';
import { PASS_TIERS, PASS_XP, type Cosmetic } from '../../shared/seasonpass';
import { CLAN_COLORS, CLAN_POINTS } from '../../shared/clans';
import type { Clans } from '../game/Clans';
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
  /** Clans (F42). */
  clans?: Clans;
  /** The cosmetic seasonal pass (F43) and how to wear what it unlocks. */
  pass?: { pass: SeasonPass; wear(c: Cosmetic): void };
}

export function buildChallengesPanel(ch: Challenges, me: string, act: { close(): void; click(): void }, extras: ChallengeExtras = {}): HTMLElement {
  const root = h('div', { class: 'panel wide challenges-panel' });
  // Clans (F42): my clan card, create / join / leave, and this week's top clans.
  const clanBox = h('div', { class: 'clan-box' });
  const drawClan = (msg = ''): void => {
    const cl = extras.clans;
    if (!cl) return;
    clanBox.innerHTML = '';
    const mine = cl.mine;
    clanBox.append(h('h3', { text: 'Clan' }));
    if (mine) {
      clanBox.append(
        h('p', {}, h('b', { style: `color:${mine.color}`, text: `[${mine.tag}] ${mine.name}` }), h('span', { class: 'small', text: ` · ${mine.points} points this week · ${mine.members.length} member${mine.members.length === 1 ? '' : 's'}` })),
        h('p', { class: 'small', text: mine.members.slice(0, 12).map((m) => `${m}${mine.memberWeek[m] ? ` (${mine.memberWeek[m]})` : ''}`).join(', ') }),
        h('button', { class: 'btn chip', onclick: () => { act.click(); void cl.leave().then(() => drawClan('You left the clan')); } }, 'Leave clan'));
    } else {
      const tag = h('input', { class: 'clan-in', placeholder: 'TAG', maxlength: '4' }) as HTMLInputElement;
      const name = h('input', { class: 'clan-in wide', placeholder: 'Clan name', maxlength: '24' }) as HTMLInputElement;
      let color: string = CLAN_COLORS[0];
      const swatches = h('span', { class: 'clan-colors' }, ...CLAN_COLORS.map((c) => {
        const b = h('button', { class: 'clan-swatch', style: `background:${c}`, title: c, onclick: () => { act.click(); color = c; swatches.querySelectorAll('.clan-swatch').forEach((x) => x.classList.toggle('on', x === b)); } });
        if (c === color) b.classList.add('on');
        return b;
      }));
      clanBox.append(
        h('p', { class: 'small', text: `Band together: banishes (${CLAN_POINTS.banish}), missions (${CLAN_POINTS.mission}), Wardens (${CLAN_POINTS.warden}) and raids (${CLAN_POINTS.raid}) earn your clan weekly points.` }),
        h('div', { class: 'stack row' }, tag, name, swatches),
        h('div', { class: 'stack row' },
          h('button', { class: 'btn chip', onclick: () => { act.click(); void cl.create(tag.value.toUpperCase(), name.value, color).then((e) => drawClan(e ?? 'Clan founded')); } }, 'Found a clan'),
          h('button', { class: 'btn chip', onclick: () => { act.click(); void cl.join(tag.value).then((e) => drawClan(e ?? 'Welcome to the clan')); } }, 'Join by tag')));
    }
    if (msg) clanBox.append(h('p', { class: 'small', text: msg }));
    const top = h('ol', { class: 'board-list' });
    clanBox.append(h('small', { text: 'Top clans this week' }), top);
    void cl.top().then((list) => {
      if (!list) { top.replaceWith(h('p', { class: 'small', text: 'The clan board is offline (no game server).' })); return; }
      if (!list.length) top.append(h('li', {}, h('span', { class: 'b-name', text: 'No clans yet — found the first.' })));
      for (const c of list) top.append(h('li', { class: mine?.tag === c.tag ? 'me' : '' }, h('span', { class: 'b-name', style: `color:${c.color}`, text: `[${c.tag}] ${c.name}` }), h('span', { class: 'b-hero', text: `${c.members}` }), h('b', { text: String(c.points) })));
    });
  };
  if (extras.clans) void extras.clans.refresh().then(() => drawClan());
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
          extras.pass ? passBox(extras.pass, act.click) : null,
          extras.clans ? clanBox : null,
          h('div', { class: 'chips inv-tabs' }, ...BOARD_IDS.map((id) => h('button', { class: `btn chip${board === id ? ' on' : ''}`, onclick: () => { act.click(); board = id; render(); } }, BOARDS[id].name))),
          boardBox)),
      h('div', { class: 'stack row-end' }, h('button', { class: 'btn primary', onclick: () => { act.click(); act.close(); } }, 'Done')));
    loadBoard();
  };
  render();
  return root;
}

/** The seasonal pass (F43): theme, tier, the track, and cosmetics to wear. */
function passBox(px: { pass: SeasonPass; wear(c: Cosmetic): void }, click: () => void): HTMLElement {
  const p = px.pass;
  const box = h('div', { class: 'clan-box pass-box' });
  const draw = (): void => {
    box.innerHTML = '';
    const tier = p.tier;
    const track = p.track();
    const next = track.find((x) => !x.unlocked);
    box.append(
      h('h3', { text: `${p.themeName()} · tier ${tier} / ${PASS_TIERS}` }),
      h('p', { class: 'small', text: `Free and cosmetic only. Hero XP and challenges earn season XP; every ${PASS_XP} unlocks a cape dye, a bow tint or a title, yours for good. ${p.endsInDays()} days left this season.${next ? ` Next: ${next.reward.name}.` : ' Every tier unlocked!'}` }),
      h('div', { class: 'xpbar' }, h('div', { class: 'xpfill', style: `width:${Math.round(((p.xp % PASS_XP) / PASS_XP) * 100)}%` })),
      h('div', { class: 'pass-track' }, ...track.map((x) => h('span', { class: `pass-tier${x.unlocked ? ' on' : ''}`, title: `Tier ${x.tier}: ${x.reward.name}`, style: x.reward.kind === 'title' ? '' : `--c:${x.reward.value}`, text: x.reward.kind === 'title' ? '✦' : '' }))));
    const owned = p.owned;
    if (owned.length) {
      box.append(h('small', { text: 'Wear:' }), h('div', { class: 'chips' }, ...owned.slice(-12).map((c) => h('button', {
        class: `btn chip${c.kind === 'title' && p.title === c.value ? ' on' : ''}`, title: c.name,
        onclick: () => { click(); px.wear(c); draw(); },
      }, c.kind === 'title' ? `“${c.value}”` : h('span', {}, h('i', { class: 'pass-dot', style: `background:${c.value}` }), ` ${c.name}`)))));
    }
  };
  draw();
  return box;
}
