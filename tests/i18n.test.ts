import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LANGUAGES, detectLanguage, dictionaries, loadLanguage, setLanguage, t, translateTree } from '../src/i18n';
import { SI } from '../src/i18n/si';

describe('localisation', () => {
  afterEach(() => setLanguage('en'));
  beforeAll(async () => { await dictionaries(); });

  it('every dictionary covers the same keys with matching placeholders', async () => {
    const keys = Object.keys(SI).sort();
    for (const [lang, dict] of Object.entries(await dictionaries())) {
      expect(Object.keys(dict).sort(), lang).toEqual(keys);
      for (const [k, v] of Object.entries(dict)) {
        const ph = (x: string): string[] => (x.match(/\{\d\}/g) ?? []).sort();
        expect(ph(v), `${lang}: ${k}`).toEqual(ph(k));
        expect(v.trim().length, `${lang}: ${k}`).toBeGreaterThan(0);
      }
    }
  });

  it('translates exact strings, keeps padding and passes unknown text through', () => {
    setLanguage('si');
    expect(t('Play')).toBe('ක්‍රීඩා කරන්න');
    expect(t('  Settings ')).toBe('  සැකසුම් ');
    expect(t('Some story line')).toBe('Some story line');
    setLanguage('en');
    expect(t('Play')).toBe('Play');
  });

  it('fills placeholders and translates captured words', () => {
    setLanguage('ta');
    expect(t('WAVE 3 / 5')).toBe('அலை 3 / 5');
    expect(t('YAKSHAS BANISHED 12')).toBe('விரட்டிய இயக்கர்கள் 12');
    expect(t('DOWN — an ally can revive you (4s)')).toBe('வீழ்ந்தீர் — நண்பர் உயிர்ப்பிக்கலாம் (4s)');
    setLanguage('es');
    expect(t('Defend the banner — wave 2/4 · 7 left')).toBe('Defiende el estandarte — oleada 2/4 · quedan 7');
  });

  it('translates prompt words between key glyphs piece by piece', () => {
    setLanguage('si');
    const el = { nodeType: 3, textContent: ' Play · Settings ' } as unknown as Node;
    translateTree(el);
    expect(el.textContent).toBe(' ක්‍රීඩා කරන්න · සැකසුම් ');
  });

  it('falls back to English for unknown languages', () => {
    setLanguage('xx' as never);
    expect(t('Play')).toBe('Play');
  });

  it('ships 19 languages and picks one from the browser', async () => {
    expect(LANGUAGES).toHaveLength(19);
    expect(Object.keys(await dictionaries())).toHaveLength(18);
    expect(detectLanguage(['ja-JP', 'en'])).toBe('ja');
    expect(detectLanguage(['zh-TW'])).toBe('zh-tw');
    expect(detectLanguage(['zh-Hans-CN'])).toBe('zh-cn');
    expect(detectLanguage(['pt-PT'])).toBe('pt-br');
    expect(detectLanguage(['nl-NL', 'de-AT'])).toBe('de');
    expect(detectLanguage(['nl-NL'])).toBe('en');
    setLanguage('ru');
    expect(t('Play')).not.toBe('Play');
  });
});

describe('on-demand dictionaries', () => {
  it('loads a language before it can be used', async () => {
    await loadLanguage('de');
    setLanguage('de');
    expect(t('Play')).not.toBe('Play');
    setLanguage('en');
  });
});
