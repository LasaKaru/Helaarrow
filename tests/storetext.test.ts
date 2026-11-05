import { describe, it, expect } from 'vitest';
import { loadStoreText, checkStoreText, steamMarkup, SHORT_MAX } from '../scripts/store-text.mjs';

const all = loadStoreText();

describe('Steam store text (W6)', () => {
  it('covers the big Steam store languages', () => {
    for (const l of ['en', 'de', 'es', 'es-419', 'fr', 'it', 'pt-br', 'pl', 'ru', 'uk', 'tr', 'ja', 'ko', 'zh-cn', 'zh-tw', 'th', 'vi']) expect(all[l], l).toBeTruthy();
  });

  it('every language is complete and within Steam limits', () => {
    for (const [l, t] of Object.entries(all)) expect(checkStoreText(t, all.en), l).toEqual([]);
  });

  it('flags a short description that is too long', () => {
    const t = { ...all.en, short: 'x'.repeat(SHORT_MAX + 1) };
    expect(checkStoreText(t, all.en).join()).toMatch(/characters/);
  });

  it('uses each language’s own Steam language name, once each', () => {
    const names = Object.values(all).map((t) => t.steamLanguage);
    expect(new Set(names).size).toBe(names.length);
    expect(all['zh-cn'].steamLanguage).toBe('schinese');
    expect(all['pt-br'].steamLanguage).toBe('brazilian');
  });

  it('translations are not English copies', () => {
    for (const [l, t] of Object.entries(all)) if (l !== 'en') expect(t.short, l).not.toBe(all.en.short);
  });

  it('renders Steam markup with a list of features', () => {
    const m = steamMarkup(all.en);
    expect(m).toContain('[list]');
    expect(m.match(/\[\*\]/g)?.length).toBe(all.en.features.length);
  });
});
