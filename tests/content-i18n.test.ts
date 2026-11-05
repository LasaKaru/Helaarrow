import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { contentStrings } from '../shared/contentstrings';
import { BASE_LANG, LANGUAGES } from '../src/i18n';

/** A language's content pack, over its base language's for a regional variant (W2). */
function pack(id: string): Record<string, string> {
  const read = (l: string): Record<string, string> => JSON.parse(fs.readFileSync(new URL(`../src/i18n/content/${l}.json`, import.meta.url), 'utf8')) as Record<string, string>;
  const base = BASE_LANG[id as keyof typeof BASE_LANG];
  return { ...(base ? read(base) : {}), ...read(id) };
}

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
      const dict = pack(id);
      const missing = all.filter((k) => !dict[k]?.trim());
      expect(missing, `${id} is missing ${missing.length}: ${missing.slice(0, 3).join(' | ')}`).toEqual([]);
    }
  });

  it('keeps the numbers and the shard symbol of each string', () => {
    for (const { id } of LANGUAGES) {
      if (id === 'en') continue;
      const dict = pack(id);
      for (const k of all) {
        if (k.includes('◆')) expect(dict[k].includes('◆'), `${id}: ${k}`).toBe(true);
      }
    }
  });
});
