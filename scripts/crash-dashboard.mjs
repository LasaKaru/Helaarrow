/**
 * Crash dashboard, offline (Q1): builds the same page the server serves at
 * /admin/crashes from the saved telemetry files and, if given, the nightly
 * QA reports.
 *
 *   npm run dashboard -- [--telemetry data/telemetry] [--qa test-results] [--out test-results/dashboard.html]
 *
 * With no telemetry folder it still writes the QA part (the nightly workflow
 * uses it that way).
 */
import fs from 'node:fs';
import path from 'node:path';
import { CrashBook, qaFromReports, readLines, renderDashboard } from '../shared/crashdash.ts';
import { parseBatch } from '../shared/telemetry.ts';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const telemetryDir = arg('telemetry', path.join('data', 'telemetry'));
const qaDir = arg('qa', '');
const out = arg('out', path.join('test-results', 'dashboard.html'));
const title = arg('title', 'HELARROW · Crash dashboard');

const book = new CrashBook();
let files = [];
try {
  files = fs.readdirSync(telemetryDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).sort().slice(-30);
} catch {
  console.log(`no telemetry at ${telemetryDir}: QA only`);
}
let batches = 0;
for (const f of files) {
  for (const { at, batch } of readLines(fs.readFileSync(path.join(telemetryDir, f), 'utf8'))) {
    const clean = parseBatch(batch, at);
    if (clean) {
      book.add(clean, at);
      batches++;
    }
  }
}
const read = (name) => {
  if (!qaDir) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(qaDir, `${name}.json`), 'utf8'));
  } catch {
    return null;
  }
};
const qa = qaFromReports({ campaign: read('campaign'), soak: read('soak'), leak: read('leak') });
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, renderDashboard(book.snapshot(), qa, title));
console.log(`dashboard: ${out} (${files.length} days, ${batches} batches, ${qa.length} QA runs)`);
