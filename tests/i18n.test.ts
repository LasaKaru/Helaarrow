import { afterEach, describe, expect, it } from 'vitest';
import { dictionaries, setLanguage, t } from '../src/i18n';
import { SI } from '../src/i18n/si';

describe('localisation', () => {
  afterEach(() => setLanguage('en'));

  it('every dictionary covers the same keys with matching placeholders', () => {
    const keys = Object.keys(SI).sort();
    for (const [lang, dict] of Object.entries(dictionaries())) {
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

  it('falls back to English for unknown languages', () => {
    setLanguage('xx' as never);
    expect(t('Play')).toBe('Play');
  });
});
