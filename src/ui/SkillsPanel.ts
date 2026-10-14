import { h } from './dom';
import { HEROES, heroById } from '../../shared/heroes';
import { SKILLS, canPrestige, canRank, levelForXp, pointsFree, xpForLevel, MAX_LEVEL, MAX_PRESTIGE, PRESTIGE_BONUS, type SkillTree } from '../../shared/skills';
import type { Progression } from '../game/Progression';

const TREES: [SkillTree, string, string][] = [
  ['bow', 'Bow', 'The archer’s craft'],
  ['ink', 'Ink', 'Marks, reactions and powers'],
  ['wing', 'Wing', 'Movement and the crow'],
];

/** Hero skill trees (README §5.7): level, XP bar, points and three trees plus a signature. */
export function buildSkillsPanel(hero: string, prog: Progression, act: { rank(id: string): void; respec(): void; close(): void; click(): void; prestige?(): void }): HTMLElement {
  const def = heroById(hero);
  const p = prog.get(hero);
  const level = levelForXp(p.xp);
  const free = pointsFree(p);
  const next = level >= MAX_LEVEL ? null : xpForLevel(level + 1);
  const node = (id: string): HTMLElement => {
    const s = SKILLS.find((x) => x.id === id)!;
    const r = p.ranks[id] ?? 0;
    const why = canRank(hero, p, id);
    const pips = h('span', { class: 'pips' }, ...Array.from({ length: s.ranks }, (_, i) => h('i', { class: i < r ? 'on' : '' })));
    const locked = level < s.level || (s.requires && !(p.ranks[s.requires] > 0));
    return h('button', {
      class: `skill${r > 0 ? ' owned' : ''}${locked ? ' locked' : ''}${!why ? ' can' : ''}`,
      title: why ?? 'Spend a skill point',
      onclick: () => { act.click(); if (!why) act.rank(id); },
    },
    h('span', { class: 'skill-icon', text: s.icon }),
    h('span', { class: 'skill-body' },
      h('b', { text: s.name }),
      h('small', { text: s.text }),
      h('small', { class: 'skill-req', text: locked ? `Level ${s.level}${s.requires ? ` · after ${SKILLS.find((x) => x.id === s.requires)!.name}` : ''}` : '' })),
    pips);
  };
  const sig = SKILLS.find((s) => s.hero === hero);
  return h('div', { class: 'panel wide skills-panel' },
    h('div', { class: 'skills-head' },
      h('div', {},
        h('h2', { text: `${def.name} — ${def.title}${prog.stars(hero) ? ` ${'★'.repeat(prog.stars(hero))}` : ''}` }),
        h('p', { class: 'lead small', text: `Level ${level}${next ? ` · ${p.xp} / ${next} XP` : ' · mastered'} · ${free} skill point${free === 1 ? '' : 's'}` }),
        h('div', { class: 'xpbar' }, h('div', { class: 'xpfill', style: `width:${Math.round(prog.levelFraction(hero) * 100)}%` }))),
      h('div', { class: 'skills-roster' }, ...HEROES.map((x) => h('span', { class: x.id === hero ? 'me' : '', text: `${x.name} ${prog.level(x.id)}` })))),
    h('div', { class: 'skill-trees' },
      ...TREES.map(([tree, name, sub]) => h('div', { class: 'tree' },
        h('h3', { text: name }), h('p', { class: 'small', text: sub }),
        ...SKILLS.filter((s) => s.tree === tree).map((s) => node(s.id)))),
      sig ? h('div', { class: 'tree sig' }, h('h3', { text: 'Signature' }), h('p', { class: 'small', text: `${def.name} only` }), node(sig.id)) : null),
    h('p', { class: 'small', text: 'Earn XP by banishing Yakshas, setting off ink reactions, reclaiming banners and finishing missions and chapters. Each hero levels on their own; switch heroes in Heroes & Wardrobe.' }),
    h('div', { class: 'stack row-end' },
      canPrestige(p) && act.prestige ? h('button', { class: 'btn', title: `Back to level 1 for a prestige star: +${Math.round(PRESTIGE_BONUS * 100)}% damage and health for good`, onclick: () => { act.click(); act.prestige!(); } }, `Prestige ★ (${(p.prestige ?? 0) + 1}/${MAX_PRESTIGE})`) : null,
      h('button', { class: 'btn ghost', onclick: () => { act.click(); act.respec(); } }, 'Reset points'),
      h('button', { class: 'btn primary', onclick: () => { act.click(); act.close(); } }, 'Done')));
}
