// Voice-acting pipeline (G27).
//   npx tsx scripts/voice.mjs script   → voice/script/<lang>.csv (one per language) and
//                                        voice/script/actors/<speaker>.csv (English, per actor)
//   npx tsx scripts/voice.mjs jobs [--all] [--lang ja] > jobs.json
//                                      → the English lines still without a take, each with its
//                                        cast voice (shared/casting.ts), for scripts/voice-gen.py
//   npx tsx scripts/voice.mjs check    → reads public/voice/<lang>/<id>.ogg|wav, measures each take,
//                                        writes public/voice/<lang>/manifest.json, reports coverage
// Barks are recorded in English for every language (they aren't translated yet).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { coverage, voiceScript } from '../shared/voicescript.ts';
import { VOICED_LANGUAGES, castFor } from '../shared/casting.ts';
const root = new URL('../', import.meta.url);
// English plus every language with a story translation (src/i18n/index.ts needs Vite to load).
const LANGUAGES = [{ id: 'en' }, ...readdirSync(new URL('src/i18n/story/', root)).filter((f) => f.endsWith('.json')).map((f) => ({ id: f.slice(0, -5) }))];
const script = voiceScript();
const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
const cols = ['id', 'kind', 'speaker', 'voice', 'context', 'max_seconds', 'text', 'english'];

/** Every translation the game has for a language, merged as the game merges them (UI first, then story and content). */
const textCache = new Map();
/** Regional variants hold only their differences over a base language (W2; BASE_LANG in src/i18n/index.ts). */
const BASE_LANG = { 'es-419': 'es' };
async function loadText(lang) {
  if (lang === 'en' || textCache.has(lang)) return;
  const out = {};
  const base = BASE_LANG[lang];
  if (base) {
    await loadText(base);
    // The variant's own lines are read below; anything it doesn't change comes from the base.
    const own = {};
    const ui = new URL(`src/i18n/${lang}.ts`, root);
    if (existsSync(ui)) for (const v of Object.values(await import(ui.href))) if (v && typeof v === 'object') Object.assign(own, v);
    for (const dir of ['story', 'content']) {
      const f = new URL(`src/i18n/${dir}/${lang}.json`, root);
      if (existsSync(f)) Object.assign(own, JSON.parse(readFileSync(f, 'utf8')));
    }
    textCache.set(lang, { ...textCache.get(base), ...own });
    return;
  }
  const ui = new URL(`src/i18n/${lang}.ts`, root);
  if (existsSync(ui)) for (const v of Object.values(await import(ui.href))) if (v && typeof v === 'object') Object.assign(out, v);
  for (const dir of ['story', 'content']) {
    const f = new URL(`src/i18n/${dir}/${lang}.json`, root);
    if (!existsSync(f)) continue;
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(f, 'utf8')))) if (v && !(k in out)) out[k] = v;
  }
  textCache.set(lang, out);
}

function storyText(lang) {
  return lang === 'en' ? {} : textCache.get(lang) ?? {};
}

function writeScripts() {
  const dir = new URL('voice/script/', root);
  mkdirSync(new URL('actors/', dir), { recursive: true });
  for (const { id: lang } of LANGUAGES) {
    const tr = storyText(lang);
    const rows = script
      .filter((l) => lang === 'en' || l.kind !== 'bark')
      .map((l) => [l.id, l.kind, l.speaker, l.voice, l.context, l.seconds, tr[l.text] ?? l.text, l.text]);
    writeFileSync(new URL(`${lang}.csv`, dir), [cols.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n');
  }
  const bySpeaker = new Map();
  for (const l of script) bySpeaker.set(l.speaker, [...(bySpeaker.get(l.speaker) ?? []), l]);
  for (const [speaker, lines] of bySpeaker) {
    const file = speaker.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'unknown';
    writeFileSync(new URL(`actors/${file}.csv`, dir), [cols.slice(0, 7).join(','), ...lines.map((l) => [l.id, l.kind, l.speaker, l.voice, l.context, l.seconds, l.text].map(esc).join(','))].join('\n') + '\n');
  }
  const cut = script.filter((l) => l.kind !== 'bark').length;
  console.log(`${script.length} lines (${cut} cutscene, ${script.length - cut} bark takes), ${bySpeaker.size} speakers → voice/script/`);
}

/** Seconds in an Ogg (Vorbis or Opus) file: last page's granule position over the sample rate. */
function oggSeconds(b) {
  let rate = 0, opus = false, preSkip = 0;
  const head = b.indexOf(Buffer.from('OpusHead'));
  if (head >= 0) { opus = true; rate = 48000; preSkip = b.readUInt16LE(head + 10); }
  const vorbis = b.indexOf(Buffer.from('\x01vorbis', 'latin1'));
  if (!opus && vorbis >= 0) rate = b.readUInt32LE(vorbis + 12);
  if (!rate) return 0;
  const last = b.lastIndexOf(Buffer.from('OggS'));
  if (last < 0) return 0;
  const granule = Number(b.readBigUInt64LE(last + 6));
  return Math.max(0, granule - preSkip) / rate;
}

/** Seconds in a PCM WAV file. */
function wavSeconds(b) {
  if (b.toString('latin1', 0, 4) !== 'RIFF') return 0;
  let off = 12, byteRate = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('latin1', off, off + 4), size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') byteRate = b.readUInt32LE(off + 16);
    if (id === 'data' && byteRate) return size / byteRate;
    off += 8 + size + (size & 1);
  }
  return 0;
}

function check() {
  const base = new URL('public/voice/', root);
  let any = false;
  for (const { id: lang } of LANGUAGES) {
    const dir = new URL(`${lang}/`, base);
    if (!existsSync(dir)) continue;
    any = true;
    const clips = {};
    for (const f of readdirSync(dir)) {
      const m = /^(v[0-9a-f]{8})\.(ogg|opus|wav)$/.exec(f);
      if (!m) continue;
      const b = readFileSync(new URL(f, dir));
      const seconds = m[2] === 'wav' ? wavSeconds(b) : oggSeconds(b);
      if (seconds > 0) clips[m[1]] = { file: f, seconds: Math.round(seconds * 100) / 100 };
      else console.warn(`  ${lang}/${f}: could not read its length, skipped`);
    }
    writeFileSync(new URL('manifest.json', dir), JSON.stringify({ lang, clips }, null, 1) + '\n');
    const lines = script.filter((l) => lang === 'en' || l.kind !== 'bark');
    const c = coverage(lines, { lang, clips });
    console.log(`${lang}: ${c.recorded}/${c.total} recorded (${Math.round((100 * c.recorded) / c.total)}%)` +
      (c.stale.length ? `, ${c.stale.length} out of date (the line changed: ${c.stale.slice(0, 3).join(' ')})` : '') +
      (c.long.length ? `, ${c.long.length} too long for their line (${c.long.slice(0, 3).join(' ')})` : ''));
  }
  if (!any) console.log('No recordings yet: put takes in public/voice/<lang>/<id>.ogg (ids are in voice/script/<lang>.csv).');
}

/**
 * The neural-voice jobs: every line without a take (or every line, with --all).
 * English by default (V1); with --lang <id>, a voiced translation (W1): the
 * translated cutscene lines (barks stay English) in that language's voices.
 * Lines not translated yet are left out, so the game plays the English take.
 */
function jobs(all, lang) {
  if (lang !== 'en' && !VOICED_LANGUAGES[lang]) {
    console.error(`${lang} is not a voiced language (Kokoro speaks: ${Object.keys(VOICED_LANGUAGES).join(', ')})`);
    process.exit(1);
  }
  const dir = new URL(`public/voice/${lang}/`, root);
  const have = existsSync(dir) ? new Set(readdirSync(dir).map((f) => f.replace(/\.\w+$/, ''))) : new Set();
  const tr = storyText(lang);
  const lines = lang === 'en' ? script : script.filter((l) => l.kind !== 'bark' && tr[l.text]);
  const out = lines
    .filter((l) => all || !have.has(l.id))
    .map((l) => ({ id: l.id, speaker: l.speaker, text: lang === 'en' ? l.text : tr[l.text], ...castFor(l.speaker, lang) }));
  process.stdout.write(JSON.stringify(out, null, 1) + '\n');
}

await Promise.all(LANGUAGES.map((l) => loadText(l.id)));
const cmd = process.argv[2];
const langArg = process.argv.includes('--lang') ? process.argv[process.argv.indexOf('--lang') + 1] : 'en';
if (cmd === 'script') writeScripts();
else if (cmd === 'check') check();
else if (cmd === 'jobs') jobs(process.argv.includes('--all'), langArg);
else console.log('usage: npx tsx scripts/voice.mjs script|check|jobs [--all] [--lang <id>]');
