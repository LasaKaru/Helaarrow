import { h } from './dom';
import { communityProgress, timeLeft, upcomingEvents } from '../../shared/liveEvents';
import { ZONES } from '../../shared/zones';
import { t } from '../i18n';
import type { LiveEvents } from '../game/LiveEvents';
import type { LiveEventDef } from '../../shared/liveEvents';

const fmt = (n: number): string => n.toLocaleString('en-US');
/** Where an event is celebrated: its land, or every land for festivals of the wider world (W3). */
const where = (def: LiveEventDef): string => (def.zone === undefined ? t('All of Hela') : t(ZONES[def.zone as keyof typeof ZONES]?.name ?? ''));

/**
 * Live events (L1): what is on now (its challenges, the community goal and
 * the reward), what is coming and when, and the seals you have earned.
 */
export function buildEventsPanel(ev: LiveEvents, act: { close(): void; click(): void }, now = Date.now()): HTMLElement {
  const root = h('div', { class: 'panel wide events-panel' });
  const bar = (frac: number): HTMLElement => h('div', { class: 'chal-bar' }, h('div', { style: `width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` }));
  const running = ev.running;
  root.append(h('h2', { text: t('Events') }));
  if (!running.length) root.append(h('p', { class: 'small', text: t('No festival is on right now. The next ones are below — they follow the real calendar.') }));
  for (const r of running) {
    const cs = ev.community.get(r.run);
    const mine = ev.yourPart(r.run);
    const total = cs ? cs.total : mine;
    const seal = t(r.def.reward.seal);
    root.append(h('section', { class: 'event-card' },
      h('h3', {}, t(r.def.name), h('span', { class: 'small', text: ` · ${where(r.def)} · ${t(`ends in ${timeLeft(r.end - now)}`)}` })),
      h('p', { class: 'small', text: t(r.def.blurb) }),
      r.def.festival ? h('p', { class: 'small', text: t('🏮 Its festival is on in that land now, whatever the season.') }) : null,
      ...r.def.challenges.map((c) => {
        const p = ev.progress(r.run, c.id);
        return h('div', { class: `chal${p >= c.goal ? ' done' : ''}` }, h('span', { text: `${p >= c.goal ? '✔ ' : ''}${t(c.text)}` }), bar(p / c.goal), h('small', { class: 'chal-num', text: `${fmt(Math.min(p, c.goal))} / ${fmt(c.goal)}` }));
      }),
      h('p', { class: 'small', text: ev.claimed(r.run) ? t(`Earned: ${seal} and ${r.def.reward.shards} ◆`) : t(`Finish all three: ${seal} and ${r.def.reward.shards} ◆`) }),
      h('div', { class: 'event-community' },
        h('b', { text: t('🤝 Community goal') }), h('span', { class: 'small', text: ` ${t(r.def.community.text)}` }),
        bar(communityProgress(total, r.def.community.target)),
        h('small', { class: 'chal-num', text: cs ? t(`${fmt(cs.total)} / ${fmt(cs.target)} · ${fmt(cs.players)} players · your part ${fmt(mine)}`) : t(`Your part: ${fmt(mine)} (the world’s total shows when online)`) }))));
  }
  const next = upcomingEvents(now, 4);
  if (next.length) {
    root.append(h('h3', { text: t('Coming up') }), h('ul', { class: 'event-next' }, ...next.map((r) => h('li', {}, h('b', { text: t(r.def.name) }), h('span', { class: 'small', text: ` · ${where(r.def)} · ${t(`starts in ${timeLeft(r.start - now)}`)}` })))));
  }
  if (ev.seals.length) root.append(h('h3', { text: t('Your seals') }), h('p', { class: 'small', text: ev.seals.map((x) => t(x)).join(' · ') }));
  root.append(h('div', { class: 'stack row-end' }, h('button', { class: 'btn', onclick: () => { act.click(); act.close(); } }, t('Back'))));
  return root;
}
