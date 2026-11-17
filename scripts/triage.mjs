// Playtest feedback → tickets, before the Gold Master.
//
//   node scripts/triage.mjs docs/playtest/sample-observations.csv [out-dir]
//
// Reads the observation sheets from think-aloud sessions (docs/playtest/observation-sheet.csv: one row per thing a
// facilitator saw or a player said) and the survey answers, and writes:
//   tickets.md   — tickets by kind (bug, balance, performance, usability), worst first, with every report merged in,
//   tickets.csv  — the same, one row per ticket, to import into an issue tracker (title, kind, severity, labels, body),
//   and prints the Gold Master gate: no open S1 or S2 bug, no S1 performance ticket.
// A row's kind and severity come from its own columns when the facilitator filled them in; otherwise they are guessed
// from the words (a crash is an S1 bug, "too hard" is balance, "stutter" is performance, "didn't know" is usability).
// Reports of the same problem by different players (same area, mostly the same words) become one ticket, and the
// number of players who hit it raises its priority: one player stuck is an anecdote, four is a release blocker.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KINDS = ['bug', 'balance', 'performance', 'usability'];

// Words that say what kind of problem a note is about, strongest first.
const SIGNS = {
  bug: /\b(crash\w*|froze|freez\w*|hang|hung|soft-?lock\w*|stuck|black screen|error|broken|bug\w*|glitch\w*|fell through|clip\w*|missing|wrong|lost (my )?(save|progress)|save (gone|lost)|didn'?t (save|load)|won'?t (load|start)|can'?t (move|continue)|disappear\w*|reset)\b/i,
  performance: /\b(lag\w*|stutter\w*|fps|frame ?rate|hitch\w*|slow (to )?load\w*|loading (took|forever)|choppy|jank\w*|freezes? for|drop\w* frames|hot|fan|memory|long load)\b/i,
  balance: /\b(too (hard|easy|strong|weak|many|few|much|little|long|short|expensive|cheap)|unfair|overpowered|op\b|underpowered|one-?shot\w*|grind\w*|tedious|spong\w*|cheap death|no challenge|trivial|economy|price\w*|damage|health)\b/i,
  usability: /\b(confus\w*|didn'?t (know|see|notice|understand|find)|couldn'?t (find|tell|read)|where (do|is|am)|what (do|does|is)|unclear|lost\b|hard to (read|see|find)|tiny|small text|hidden|no idea|tutorial|prompt|menu|button|controls?)\b/i,
};
// What makes something worse.
const S1 = /\b(crash\w*|black screen|soft-?lock\w*|lost (my )?(save|progress)|lost everything|save (gone|lost|didn'?t load)|won'?t (start|load)|corrupt\w*|can'?t continue|stuck forever|froze)\b/i;
const S3 = /\b(unfair|one-?shot\w*|cheap|impossible)\b/i;
const S2 = /\b(stuck|quit|gave up|rage|can'?t (finish|progress|beat)|blocked|unplayable|every time|always|fell through)\b/i;

/** Splits CSV text (quoted fields, doubled quotes, newlines inside quotes) into rows of fields. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

/** The kind of a note: the facilitator's own call when there is one, else the strongest sign in its words. */
export function classify(row) {
  const own = (row.type || row.kind || '').toLowerCase();
  if (own.startsWith('perf')) return 'performance';
  if (own.startsWith('ux') || own.startsWith('usab')) return 'usability';
  if (KINDS.includes(own)) return own;
  if (own === 'praise' || own === 'note') return own;
  const text = `${row.observation ?? ''} ${row.quote ?? ''}`;
  for (const k of ['bug', 'performance', 'balance', 'usability']) if (SIGNS[k].test(text)) return k;
  return 'usability';
}

/** S1 (blocks release) to S4 (polish): the facilitator's own call, else from the words. */
export function severity(row, kind = classify(row)) {
  const own = String(row.severity ?? '').replace(/^s/i, '');
  if (/^[1-4]$/.test(own)) return Number(own);
  const text = `${row.observation ?? ''} ${row.quote ?? ''}`;
  if (S1.test(text)) return kind === 'balance' ? 2 : 1;
  if (S2.test(text)) return 2;
  if (S3.test(text)) return 3;
  return kind === 'bug' || kind === 'performance' ? 3 : 4;
}

const STOP = new Set('a an the and or but i i\'m im it its it\'s is was were be to of in on at for with my me this that there they he she you we so then just really very what when where how do did does not no can could would after before into out up down got get'.split(' '));
const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')));
/** How alike two notes are: shared words over all words (Jaccard), 0..1. */
export function likeness(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

/** Notes → tickets: same kind, same area and alike enough (LIKENESS, 0.3 by default) merge into one. */
export function triage(rows, { likenessMin = 0.3 } = {}) {
  const tickets = [];
  for (const row of rows) {
    const kind = classify(row);
    if (kind === 'praise' || kind === 'note') continue;
    const text = row.observation || row.quote || '';
    if (!text) continue;
    const area = (row.area || 'general').toLowerCase();
    const sev = severity(row, kind);
    let t = tickets.find((t) => t.kind === kind && t.area === area && t.reports.some((r) => likeness(r.text, text) >= likenessMin));
    if (!t) {
      t = { id: 0, kind, area, title: text.length > 90 ? `${text.slice(0, 87)}…` : text, severity: sev, reports: [], players: new Set(), builds: new Set(), hardware: new Set() };
      tickets.push(t);
    }
    t.severity = Math.min(t.severity, sev);
    t.reports.push({ text, quote: row.quote || '', session: row.session || '', tester: row.tester || '', time: row.time || '', repro: row.repro || '' });
    if (row.tester || row.session) t.players.add(row.tester || row.session);
    if (row.build) t.builds.add(row.build);
    if (row.hardware) t.hardware.add(row.hardware);
  }
  // Several players hitting the same problem makes it worse: three or more raises it one step (never above S1).
  for (const t of tickets) if (t.players.size >= 3 && t.severity > 1) t.severity--;
  tickets.sort((a, b) => a.severity - b.severity || b.players.size - a.players.size || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  tickets.forEach((t, i) => { t.id = i + 1; });
  return tickets;
}

/** The Gold Master gate: what still blocks it. */
export function goldMasterBlockers(tickets) {
  return tickets.filter((t) => (t.kind === 'bug' && t.severity <= 2) || (t.kind === 'performance' && t.severity === 1));
}

const SEV_NAME = { 1: 'S1 blocker', 2: 'S2 major', 3: 'S3 minor', 4: 'S4 polish' };
export function ticketsMarkdown(tickets, source = '') {
  const block = goldMasterBlockers(tickets);
  const out = [`# Playtest tickets${source ? ` — ${source}` : ''}`, '',
    `${tickets.length} tickets from ${tickets.reduce((a, t) => a + t.reports.length, 0)} notes. ` +
    `Gold Master gate: **${block.length ? `blocked by ${block.length} ticket(s): ${block.map((t) => `#${t.id}`).join(', ')}` : 'clear'}** (no open S1/S2 bug, no S1 performance ticket).`, ''];
  for (const kind of KINDS) {
    const list = tickets.filter((t) => t.kind === kind);
    if (!list.length) continue;
    out.push(`## ${kind[0].toUpperCase()}${kind.slice(1)} (${list.length})`, '', '| # | Severity | Area | Players | Ticket |', '|---|---|---|---|---|');
    for (const t of list) out.push(`| ${t.id} | ${SEV_NAME[t.severity]} | ${t.area} | ${t.players.size || 1} | ${t.title.replace(/\|/g, '/')} |`);
    out.push('');
  }
  out.push('## Details', '');
  for (const t of tickets) {
    out.push(`### #${t.id} ${t.title}`, '', `${SEV_NAME[t.severity]} · ${t.kind} · ${t.area} · ${t.players.size || 1} player(s)${t.builds.size ? ` · build ${[...t.builds].join(', ')}` : ''}${t.hardware.size ? ` · ${[...t.hardware].join('; ')}` : ''}`, '');
    for (const r of t.reports) out.push(`- ${r.session ? `[${r.session}${r.time ? ` @ ${r.time}` : ''}] ` : ''}${r.text}${r.quote && r.quote !== r.text ? ` — “${r.quote}”` : ''}${r.repro ? ` (repro: ${r.repro})` : ''}`);
    out.push('');
  }
  return out.join('\n');
}

export function ticketsCsv(tickets) {
  const rows = [['id', 'title', 'kind', 'severity', 'area', 'players', 'labels', 'body']];
  for (const t of tickets) {
    const body = t.reports.map((r) => `- ${r.session ? `[${r.session}${r.time ? ` @ ${r.time}` : ''}] ` : ''}${r.text}${r.quote && r.quote !== r.text ? ` — "${r.quote}"` : ''}${r.repro ? ` (repro: ${r.repro})` : ''}`).join('\n');
    rows.push([t.id, t.title, t.kind, `S${t.severity}`, t.area, t.players.size || 1, [t.kind, `S${t.severity}`, `area:${t.area}`, 'playtest'].join(';'), body]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const files = process.argv.slice(2).filter((a) => a.endsWith('.csv'));
  const outDir = process.argv.slice(2).find((a) => !a.endsWith('.csv')) || '.';
  if (!files.length) {
    console.error('usage: node scripts/triage.mjs <observations.csv> [more.csv …] [out-dir]');
    process.exit(2);
  }
  const rows = files.flatMap((f) => parseCsv(fs.readFileSync(f, 'utf8')));
  const tickets = triage(rows, { likenessMin: Number(process.env.LIKENESS || 0.3) });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'tickets.md'), ticketsMarkdown(tickets, files.map((f) => path.basename(f)).join(', ')));
  fs.writeFileSync(path.join(outDir, 'tickets.csv'), ticketsCsv(tickets));
  const block = goldMasterBlockers(tickets);
  for (const k of KINDS) console.log(`${k}: ${tickets.filter((t) => t.kind === k).length}`);
  console.log(`${tickets.length} tickets from ${rows.length} notes → ${path.join(outDir, 'tickets.md')}, tickets.csv`);
  console.log(block.length ? `Gold Master gate: BLOCKED by ${block.map((t) => `#${t.id} (${t.kind} S${t.severity})`).join(', ')}` : 'Gold Master gate: clear');
  process.exit(block.length ? 1 : 0);
}
