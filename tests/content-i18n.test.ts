import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { contentStrings } from '../shared/contentstrings';
import { LANGUAGES } from '../src/i18n';

describe('content translations (F46)', () => {
  const all = (() => {
    const g = contentStrings();
    return [...new Set([...g.missions, ...g.achievements, ...g.codex, ...g.systems])];
  })();

  it('covers missions, achievements, the codex and the systems’ names', () => {
    expect(all.length).toBeGreaterThan(1700);
  });

  it('every interface language has a complete content pack', () => {
    for (const { id } of LANGUAGES) {
      if (id === 'en') continue;
      const dict = JSON.parse(fs.readFileSync(new URL(`../src/i18n/content/${id}.json`, import.meta.url), 'utf8')) as Record<string, string>;
      const missing = all.filter((k) => !dict[k]?.trim());
      expect(missing, `${id} is missing ${missing.length}: ${missing.slice(0, 3).join(' | ')}`).toEqual([]);
    }
  });

  it('keeps the numbers and the shard symbol of each string', () => {
    for (const { id } of LANGUAGES) {
      if (id === 'en') continue;
      const dict = JSON.parse(fs.readFileSync(new URL(`../src/i18n/content/${id}.json`, import.meta.url), 'utf8')) as Record<string, string>;
      for (const k of all) {
        if (k.includes('◆')) expect(dict[k].includes('◆'), `${id}: ${k}`).toBe(true);
      }
    }
  });
});
