// Writes the level table in docs/LEVELS.md from shared/levels.ts (H8): npx tsx scripts/levels-doc.mjs
import fs from 'node:fs';
import { LEVELS, MILESTONES, TRAINING, actName, levelZoneName, MAX_STARS } from '../shared/levels.ts';
import { ITEMS } from '../shared/items.ts';

const file = new URL('../docs/LEVELS.md', import.meta.url);
const START = '<!-- levels:start -->', END = '<!-- levels:end -->';
const rows = [];
let act = 0;
rows.push(`| 0 | Training | — | ${TRAINING.steps.length} | — | | |`);
for (const l of LEVELS) {
  if (l.act !== act) {
    act = l.act;
    rows.push(`| | **Act ${act} · ${actName(act)}** | | | | | |`);
  }
  const m = MILESTONES.find((x) => x.level === l.n);
  rows.push(`| ${l.n} | ${l.title}${l.boss ? ' ⚔' : ''} | ${levelZoneName(l)} | ${l.steps.length} | ${l.par} min | ${l.steps.map((s, i) => `${i + 1}. ${s}`).join('<br>')} | ${m ? `🏅 ${m.title}: ${m.shards} ◆${m.item ? ` + ${ITEMS[m.item]?.icon ?? ''} ${ITEMS[m.item]?.name ?? m.item}` : ''}` : ''} |`);
}
const table = [`${LEVELS.length} levels plus Training, ${LEVELS.reduce((s, l) => s + l.steps.length, 0)} checkpoints, ${MAX_STARS} stars. ⚔ = boss level.`, '', '| Level | Title | Land | Checkpoints | Par | Steps | Milestone |', '| ---: | --- | --- | ---: | ---: | --- | --- |', ...rows].join('\n');
const text = fs.readFileSync(file, 'utf8');
const a = text.indexOf(START), b = text.indexOf(END);
fs.writeFileSync(file, `${text.slice(0, a + START.length)}\n${table}\n${text.slice(b)}`);
console.log(`docs/LEVELS.md: ${LEVELS.length} levels`);
