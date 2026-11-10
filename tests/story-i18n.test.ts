import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { ACTS, CHAPTERS } from '../shared/story';
import { BASE_LANG, dictionaries, type Lang } from '../src/i18n';

/** Every string the story shows: acts, titles, synopses, steps, cutscene lines and speakers. */
function storyStrings(): Set<string> {
  const out = new Set<string>(ACTS.filter(Boolean));
  for (const c of CHAPTERS) {
    out.add(c.title);
    out.add(c.synopsis);
    for (const s of c.steps) out.add(s.text);
    for (const sc of [c.intro, c.outro]) for (const sh of sc?.shots ?? []) for (const l of sh.lines ?? []) {
      out.add(l.text);
      out.add(l.speaker);
    }
  }
  return out;
}

describe('story translations', () => {
  it('every interface language has a complete story file', async () => {
    const keys = storyStrings();
    for (const lang of Object.keys(await dictionaries())) {
      // A regional variant (W2) holds only its differences over its base language.
      const read = (l: string): Record<string, string> => JSON.parse(fs.readFileSync(new URL(`../src/i18n/story/${l}.json`, import.meta.url), 'utf8')) as Record<string, string>;
      const base = BASE_LANG[lang as Lang];
      const dict = { ...(base ? read(base) : {}), ...read(lang) };
      for (const k of keys) expect(dict[k]?.trim(), `${lang}: ${k}`).toBeTruthy();
    }
  });
});
