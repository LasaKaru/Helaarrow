#!/usr/bin/env node
/**
 * The Steam store page text in every store language (W6), ready to paste
 * into Steamworks › Edit Store Page › Description (each language's tab).
 *
 *   node scripts/store-text.mjs            # list the languages and check them
 *   node scripts/store-text.mjs ja         # print the Japanese text (Steam markup)
 *   node scripts/store-text.mjs --out build/store-text   # write one .txt per language
 *
 * The text lives in desktop/steam/store-text/<lang>.json:
 *   { steamLanguage, short (≤ 300 characters), about, features[] }
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const STORE_TEXT_DIR = join(ROOT, 'desktop', 'steam', 'store-text');
/** Steam's own limit for the short description. */
export const SHORT_MAX = 300;

export function loadStoreText(dir = STORE_TEXT_DIR) {
  const out = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    out[f.replace(/\.json$/, '')] = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  }
  return out;
}

/** Problems with one language's text (empty when it is ready). */
export function checkStoreText(t, en) {
  const bad = [];
  if (!t.steamLanguage || typeof t.steamLanguage !== 'string') bad.push('steamLanguage missing');
  if (!t.short) bad.push('short missing');
  else if ([...t.short].length > SHORT_MAX) bad.push(`short is ${[...t.short].length} characters (Steam allows ${SHORT_MAX})`);
  if (!t.about) bad.push('about missing');
  if (!Array.isArray(t.features) || t.features.some((f) => !f)) bad.push('features missing');
  else if (en && t.features.length !== en.features.length) bad.push(`${t.features.length} features, English has ${en.features.length}`);
  return bad;
}

/** The long description in Steam's markup. */
export function steamMarkup(t, heading = 'Features') {
  return `${t.about}\n\n[h2]${heading}[/h2]\n[list]\n${t.features.map((f) => `[*] ${f}`).join('\n')}\n[/list]\n`;
}

function main(argv) {
  const all = loadStoreText();
  const en = all.en;
  const outAt = argv.indexOf('--out');
  if (outAt >= 0) {
    const dir = argv[outAt + 1] ?? 'build/store-text';
    mkdirSync(dir, { recursive: true });
    for (const [lang, t] of Object.entries(all)) {
      writeFileSync(join(dir, `${lang}.txt`), `SHORT DESCRIPTION\n${t.short}\n\nABOUT THIS GAME\n${steamMarkup(t)}`);
    }
    console.log(`wrote ${Object.keys(all).length} languages to ${dir}`);
    return 0;
  }
  const lang = argv.find((a) => !a.startsWith('-'));
  if (lang) {
    const t = all[lang];
    if (!t) {
      console.error(`no store text for ${lang}; have ${Object.keys(all).join(', ')}`);
      return 1;
    }
    console.log(`SHORT DESCRIPTION (${t.steamLanguage})\n${t.short}\n\nABOUT THIS GAME\n${steamMarkup(t)}`);
    return 0;
  }
  let failed = 0;
  for (const [l, t] of Object.entries(all)) {
    const bad = checkStoreText(t, en);
    if (bad.length) failed++;
    console.log(`${bad.length ? '✗' : '✓'} ${l.padEnd(6)} ${t.steamLanguage ?? '?'}${bad.length ? ': ' + bad.join('; ') : ''}`);
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main(process.argv.slice(2)));
