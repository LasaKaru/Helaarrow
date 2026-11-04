import { h } from './dom';
import { communityProgress, timeLeft, upcomingEvents } from '../../shared/liveEvents';
import { ZONES } from '../../shared/zones';
import type { LiveEvents } from '../game/LiveEvents';

const fmt = (n: number): string => n.toLocaleString('en-US');

/**
 * Live events (L1): what is on now (its challenges, the community goal and
 * the reward), what is coming and when, and the seals you have earned.
 */
export function buildEventsPanel(ev: LiveEvents, act: { close(): void; click(): void }, now = Date.now()): HTMLElement {
  const root = h('div', { class: 'panel wide events-panel' });
  const bar = (frac: number): HTMLElement => h('div', { class: 'chal-bar' }, h('div', { style: `width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` }));
  const running = ev.running;
  root.append(h('h2', { text: 'Events' }));
  if (!running.length) root.append(h('p', { class: 'small', text: 'No festival is on right now. The next ones are below — they follow the real calendar.' }));
  for (const r of running) {
    const cs = ev.community.get(r.run);
    const mine = ev.yourPart(r.run);
    const total = cs ? cs.total : mine;
    root.append(h('section', { class: 'event-card' },
      h('h3', {}, r.def.name, h('span', { class: 'small', text: ` · ${ZONES[r.def.zone as keyof typeof ZONES]?.name ?? ''} · ends in ${timeLeft(r.end - now)}` })),
      h('p', { class: 'small', text: r.def.blurb }),
      r.def.festival ? h('p', { class: 'small', text: '🏮 Its festival is on in that land now, whatever the season.' }) : null,
      ...r.def.challenges.map((c) => {
        const p = ev.progress(r.run, c.id);
        return h('div', { class: `chal${p >= c.goal ? ' done' : ''}` }, h('span', { text: `${p >= c.goal ? '✔ ' : ''}${c.text}` }), bar(p / c.goal), h('small', { class: 'chal-num', text: `${fmt(Math.min(p, c.goal))} / ${fmt(c.goal)}` }));
      }),
      h('p', { class: 'small', text: ev.claimed(r.run) ? `Earned: ${r.def.reward.seal} and ${r.def.reward.shards} ◆` : `Finish all three: ${r.def.reward.seal} and ${r.def.reward.shards} ◆` }),
      h('div', { class: 'event-community' },
        h('b', { text: '🤝 Community goal' }), h('span', { class: 'small', text: ` ${r.def.community.text}` }),
        bar(communityProgress(total, r.def.community.target)),
        h('small', { class: 'chal-num', text: cs ? `${fmt(cs.total)} / ${fmt(cs.target)} · ${fmt(cs.players)} players · your part ${fmt(mine)}` : `Your part: ${fmt(mine)} (the world’s total shows when online)` }))));
  }
  const next = upcomingEvents(now, 4);
  if (next.length) {
    root.append(h('h3', { text: 'Coming up' }), h('ul', { class: 'event-next' }, ...next.map((r) => h('li', {}, h('b', { text: r.def.name }), h('span', { class: 'small', text: ` · ${ZONES[r.def.zone as keyof typeof ZONES]?.name ?? ''} · in ${timeLeft(r.start - now)}` })))));
  }
  if (ev.seals.length) root.append(h('h3', { text: 'Your seals' }), h('p', { class: 'small', text: ev.seals.join(' · ') }));
  root.append(h('div', { class: 'stack row-end' }, h('button', { class: 'btn', onclick: () => { act.click(); act.close(); } }, 'Back')));
  return root;
}
