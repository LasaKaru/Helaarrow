import { describe, expect, it } from 'vitest';
import { NARRATOR, VOICED_LANGUAGES, castFor } from '../shared/casting';
import { voiceScript } from '../shared/voicescript';

const speakers = [...new Set(voiceScript().filter((l) => l.kind !== 'bark').map((l) => l.speaker))];
const main = (spec: string): string => spec.split('+')[0].split(':')[0];
const female = (spec: string): boolean => main(spec)[1] === 'f';

describe('voiced translations (W1)', () => {
  it('casts every speaker in every voiced language with that language’s voices', () => {
    for (const [lang, lv] of Object.entries(VOICED_LANGUAGES)) {
      for (const sp of speakers) {
        const c = castFor(sp, lang);
        expect(c.lang, `${sp} ${lang}`).toBe(lv.lang);
        expect([...lv.men, ...lv.women], `${sp} ${lang}`).toContain(main(c.voice));
      }
    }
  });

  it('keeps each character’s sex, pace and pitch from the English cast', () => {
    for (const lang of Object.keys(VOICED_LANGUAGES)) {
      for (const sp of speakers) {
        const en = castFor(sp), tr = castFor(sp, lang);
        expect(female(tr.voice), `${sp} ${lang}`).toBe(female(en.voice));
        expect(tr.speed).toBe(en.speed);
        expect(tr.pitch).toBe(en.pitch);
      }
    }
  });

  it('blends weights that add up to one, and is stable', () => {
    for (const sp of speakers.slice(0, 40)) {
      const c = castFor(sp, 'ja');
      const w = c.voice.split('+').map((p) => Number(p.split(':')[1] ?? 1));
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
      expect(castFor(sp, 'ja')).toEqual(c);
    }
  });

  it('gives the narrator the deepest native man’s voice in each language', () => {
    for (const [lang, lv] of Object.entries(VOICED_LANGUAGES)) expect(main(castFor(NARRATOR, lang).voice)).toBe(lv.men[0]);
  });

  it('gives several voices to a language’s cast, not one for everyone', () => {
    const voices = new Set(speakers.map((s) => castFor(s, 'zh-cn').voice));
    expect(voices.size).toBeGreaterThan(8);
  });

  it('leaves unvoiced languages on the English cast', () => {
    expect(castFor(NARRATOR, 'ru')).toEqual(castFor(NARRATOR));
    expect(castFor('Archivist Rhea', 'de')).toEqual(castFor('Archivist Rhea'));
  });
});
