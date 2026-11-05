import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { LANGUAGES, detectLanguage, dictionaries, loadLanguage, setLanguage, storyLoaded, t, translateTree } from '../src/i18n';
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

  it('ships 20 languages and picks one from the browser', async () => {
    expect(LANGUAGES).toHaveLength(20);
    expect(Object.keys(await dictionaries())).toHaveLength(19);
    expect(detectLanguage(['ja-JP', 'en'])).toBe('ja');
    expect(detectLanguage(['zh-TW'])).toBe('zh-tw');
    expect(detectLanguage(['zh-Hans-CN'])).toBe('zh-cn');
    expect(detectLanguage(['pt-PT'])).toBe('pt-br');
    expect(detectLanguage(['nl-NL', 'de-AT'])).toBe('de');
    expect(detectLanguage(['nl-NL'])).toBe('en');
    expect(detectLanguage(['es-ES'])).toBe('es');
    expect(detectLanguage(['es'])).toBe('es');
    expect(detectLanguage(['es-MX'])).toBe('es-419');
    expect(detectLanguage(['es-419'])).toBe('es-419');
    expect(detectLanguage(['es-AR', 'en'])).toBe('es-419');
    setLanguage('ru');
    expect(t('Play')).not.toBe('Play');
  });
});

describe('text built from parts (G23)', () => {
  afterEach(() => setLanguage('en'));

  it('translates nested phrases, icons, " · " and " + " parts, and "name: text" pairs', async () => {
    const de = (await dictionaries()).de;
    setLanguage('de');
    await storyLoaded();
    const c = (k: string): string => t(k);
    // A placeholder holding a phrase with its own pattern: "A {0}" ← "wild {0} horse" ← "bay".
    expect(t('A wild bay horse · crouch to approach it')).toBe(de['A {0} · crouch to approach it'].replace('{0}', de['wild {0} horse'].replace('{0}', c('bay'))));
    expect(c('bay')).not.toBe('bay');
    // An icon in front of a name.
    expect(t('🔥 Wildfire')).toBe(`🔥 ${c('Wildfire')}`);
    // An affix and what it does, and affixes joined with " + ".
    expect(t('Enraged: Below 30% health it moves 35% faster')).toBe(`${c('Enraged')}: ${c('Below 30% health it moves 35% faster')}`);
    expect(t('Enraged + Warded')).toBe(`${c('Enraged')} + ${c('Warded')}`);
    // The most specific pattern wins over the older, shorter "Talk to {0}".
    expect(t('Talk to Amara, the baker 💬')).toBe(de['Talk to {0}, {1} 💬'].replace('{0}', 'Amara').replace('{1}', c('the baker')));
    // Objective pieces, each translated on its own.
    expect(t('Ink Vault · wave 2 of 3 · 4 Yakshas left')).toBe([de['Ink Vault'], de['wave {0} of 3'].replace('{0}', '2'), de['{0} Yakshas left'].replace('{0}', '4')].join(' · '));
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

describe('festivals and endings in every language (W1, W3)', () => {
  afterEach(() => setLanguage('en'));

  it('translates every live event’s name, story, challenges, goal and seal', async () => {
    const { LIVE_EVENTS } = await import('../shared/liveEvents');
    const { ENDINGS, AFTERWORDS } = await import('../shared/endings');
    const texts = LIVE_EVENTS.flatMap((e) => [e.name, e.blurb, ...e.challenges.map((c) => c.text), e.community.text, e.reward.seal])
      .concat(ENDINGS.flatMap((e) => [e.title, ...e.lines]), Object.values(AFTERWORDS), ['Ending 3 of 5', 'All of Hela', 'ends in 3 days', 'starts in 5 h']);
    // Names kept as they are in some languages (Poson, Carnaval, Festa Junina, Hıdrellez...).
    const same = new Set(['Poson', 'Carnaval', 'Festa Junina', 'Hıdrellez', 'Bonfire Night', 'Vesak', 'Esala Perahera', 'Obon']);
    for (const l of LANGUAGES.filter((x) => x.id !== 'en')) {
      await loadLanguage(l.id);
      setLanguage(l.id);
      await storyLoaded();
      const missing = texts.filter((s) => !same.has(s) && t(s) === s);
      expect(missing, l.id).toEqual([]);
    }
  });
});

describe('Latin American Spanish (W2)', () => {
  afterEach(() => setLanguage('en'));

  it('is Spain’s Spanish with its own words for the controls and ustedes', async () => {
    await loadLanguage('es-419');
    setLanguage('es-419');
    await storyLoaded();
    expect(t('Play')).toBe('Jugar');
    expect(t('Mouse sensitivity')).toBe('Sensibilidad del mouse');
    expect(t('Gamepad sensitivity')).toBe('Sensibilidad del control');
    expect(t('You walked too far apart')).toBe('Se alejaron demasiado');
    expect(t('Fade, then. Rot, then. Change… and see how you like it.')).toMatch(/^Desvanézcanse/);
    setLanguage('es');
    await storyLoaded();
    expect(t('Mouse sensitivity')).toBe('Sensibilidad del ratón');
    expect(t('Fade, then. Rot, then. Change… and see how you like it.')).toMatch(/^Desvaneceos/);
  });

  it('leaves no Spain-only words behind', async () => {
    const all = await dictionaries();
    for (const v of Object.values(all['es-419'])) expect(v, v).not.toMatch(/\b(pulsa|Pulsa|ratón|mando|mandos|habéis|os lo)\b/);
  });
});

