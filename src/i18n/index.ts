/**
 * Localisation (README §20). English source strings are the keys; a key may
 * hold {0}, {1}… placeholders for numbers and names in dynamic text. Menus
 * are translated by walking their DOM after they are built, and HUD text
 * (banners, toasts, objectives, prompts) goes through `t()`.
 */

export type Lang = 'en' | 'zh-cn' | 'ru' | 'es' | 'es-419' | 'pt-br' | 'de' | 'ja' | 'fr' | 'pl' | 'ko' | 'tr' | 'zh-tw' | 'it' | 'uk' | 'th' | 'vi' | 'si' | 'ta' | 'hi';

/** Ordered roughly by Steam's language share, then the Sri Lankan and Indian languages. `tag` is the BCP 47 code. */
export const LANGUAGES: { id: Lang; name: string; tag: string }[] = [
  { id: 'en', name: 'English', tag: 'en' },
  { id: 'zh-cn', name: '简体中文', tag: 'zh-CN' },
  { id: 'ru', name: 'Русский', tag: 'ru' },
  { id: 'es', name: 'Español (España)', tag: 'es' },
  { id: 'es-419', name: 'Español (Latinoamérica)', tag: 'es-419' },
  { id: 'pt-br', name: 'Português (Brasil)', tag: 'pt-BR' },
  { id: 'de', name: 'Deutsch', tag: 'de' },
  { id: 'ja', name: '日本語', tag: 'ja' },
  { id: 'fr', name: 'Français', tag: 'fr' },
  { id: 'pl', name: 'Polski', tag: 'pl' },
  { id: 'ko', name: '한국어', tag: 'ko' },
  { id: 'tr', name: 'Türkçe', tag: 'tr' },
  { id: 'zh-tw', name: '繁體中文', tag: 'zh-TW' },
  { id: 'it', name: 'Italiano', tag: 'it' },
  { id: 'uk', name: 'Українська', tag: 'uk' },
  { id: 'th', name: 'ไทย', tag: 'th' },
  { id: 'vi', name: 'Tiếng Việt', tag: 'vi' },
  { id: 'si', name: 'සිංහල', tag: 'si' },
  { id: 'ta', name: 'தமிழ்', tag: 'ta' },
  { id: 'hi', name: 'हिन्दी', tag: 'hi' },
];

/**
 * Interface dictionaries, one chunk per language, loaded on demand: only the
 * language you play in is downloaded (README §20, bundle size).
 */
const DICT_FILES = import.meta.glob<Record<string, Record<string, string>>>(['./*.ts', '!./index.ts']);

/**
 * Regional variants (W2) are a few changes over a base language: Latin
 * American Spanish is the Spanish text with its own words for the controls
 * (presiona, control, mouse, manejar) and ustedes for vosotros. Their files
 * hold only what differs; the rest comes from the base.
 */
export const BASE_LANG: Partial<Record<Lang, Lang>> = { 'es-419': 'es' };
const DICTS = new Map<Lang, Record<string, string>>();
const ready = new Map<Lang, Promise<void>>();
const listeners: (() => void)[] = [];

/** Fetch a language's interface (and story) text; resolves once it is usable. */
export function loadLanguage(l: Lang): Promise<void> {
  if (l === 'en' || DICTS.has(l)) return Promise.resolve();
  let p = ready.get(l);
  if (!p) {
    const load = DICT_FILES[`./${l}.ts`];
    const base = BASE_LANG[l];
    const own = load ? load().then((m) => Object.values(m)[0]) : Promise.resolve({});
    p = Promise.all([base ? loadLanguage(base).then(() => DICTS.get(base) ?? {}) : Promise.resolve({}), own])
      .then(([b, o]) => { DICTS.set(l, { ...b, ...o }); })
      .catch(() => undefined);
    ready.set(l, p);
  }
  return p;
}

/** Called when a language finishes loading after it was chosen (menus re-translate). */
export function onLanguageLoaded(cb: () => void): void {
  listeners.push(cb);
}

/**
 * Long-form text per language, loaded on demand to keep the bundle small:
 * the story (chapter titles, steps, cutscene lines) and the game's content
 * (missions, achievements, the lore codex).
 */
const STORY = import.meta.glob<{ default: Record<string, string> }>('./story/*.json');
const CONTENT = import.meta.glob<{ default: Record<string, string> }>('./content/*.json');
let storyReady: Promise<void> = Promise.resolve();

function loadStory(l: Lang): void {
  // A regional variant's own lines first, so they win over its base language's (W2).
  const langs = [l, BASE_LANG[l]].filter((x): x is Lang => !!x);
  const packs = langs.flatMap((x) => [STORY[`./story/${x}.json`], CONTENT[`./content/${x}.json`]]).filter((x) => x !== undefined);
  if (!packs.length) return;
  storyReady = Promise.all(packs.map((load) => load().then((m) => m.default).catch(() => ({} as Record<string, string>)))).then((dicts) => {
    if (lang !== l) return;
    for (const d of dicts) for (const [k, v] of Object.entries(d)) if (!exact.has(k) && v) exact.set(k, v);
  });
}

/** Resolves once the current language's story text is in (tests, loading screen). */
export function storyLoaded(): Promise<void> {
  return storyReady;
}

/** Best interface language for a browser language list (first-run default). */
export function detectLanguage(prefs: readonly string[]): Lang {
  for (const raw of prefs) {
    const p = raw.toLowerCase();
    if (p.startsWith('zh')) return /tw|hk|mo|hant/.test(p) ? 'zh-tw' : 'zh-cn';
    if (p.startsWith('pt')) return 'pt-br';
    // Spanish from Spain keeps Spain's Spanish; every other Spanish-speaking region gets Latin American (W2).
    if (p === 'es' || p.startsWith('es-es')) return 'es';
    if (p.startsWith('es-')) return 'es-419';
    const hit = LANGUAGES.find((l) => l.id === p.split('-')[0]);
    if (hit) return hit.id;
  }
  return 'en';
}

let lang: Lang = 'en';
let exact = new Map<string, string>();
let patterns: { re: RegExp; to: string; fixed: number }[] = [];

function compile(dict: Record<string, string>): void {
  exact = new Map();
  patterns = [];
  for (const [k, v] of Object.entries(dict)) {
    if (/\{\d\}/.test(k)) {
      // A placeholder at either end never swallows a " · " list ("{0} Yakshas left" must not
      // take "Ink Vault · wave 2 of 3 · 4"): the line is then translated piece by piece instead.
      const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d)\\?\}/g, (m: string, i: string, at: number, all: string) =>
        at === 0 || at + m.length === all.length ? `(?<p${i}>(?:(?! · ).)+?)` : `(?<p${i}>.+?)`);
      patterns.push({ re: new RegExp(`^${src}$`), to: v, fixed: k.replace(/\{\d\}/g, '').length });
    } else exact.set(k, v);
  }
  // The most specific pattern wins: "Talk to {0}, {1} 💬" before "Talk to {0}".
  patterns.sort((a, b) => b.fixed - a.fixed);
}

export function setLanguage(l: Lang): void {
  lang = LANGUAGES.some((x) => x.id === l) ? l : 'en';
  const want = lang;
  const dict = want === 'en' ? {} : DICTS.get(want);
  if (dict) {
    compile(dict);
    if (want !== 'en') loadStory(want);
  } else {
    // Not downloaded yet: English for a moment, then switch over when it arrives.
    compile({});
    void loadLanguage(want).then(() => {
      if (lang !== want) return;
      compile(DICTS.get(want) ?? {});
      loadStory(want);
      for (const cb of listeners) cb();
    });
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = LANGUAGES.find((x) => x.id === lang)?.tag ?? 'en';
    document.documentElement.dataset.lang = lang;
  }
}

export function language(): Lang {
  return lang;
}

/** Translate one string (exact match, then placeholder patterns); unknown text passes through. */
export function t(s: string): string {
  if (lang === 'en' || !s) return s;
  const lead = /^\s*/.exec(s)![0], trail = /\s*$/.exec(s)![0];
  const core = s.trim();
  if (!core) return s;
  const hit = exact.get(core);
  if (hit !== undefined) return lead + hit + trail;
  for (const p of patterns) {
    const m = p.re.exec(core);
    if (!m?.groups) continue;
    const out = p.to.replace(/\{(\d)\}/g, (_, i: string) => {
      // A placeholder can hold a name or a phrase that has its own translation ("wild {0} horse").
      return t(m.groups![`p${i}`] ?? '');
    });
    return lead + out + trail;
  }
  // Built from parts joined with " · " or " + " (objectives, toasts, prompts): translate each part on its own.
  for (const sep of [' · ', ' + ']) {
    if (!core.includes(sep)) continue;
    const parts = core.split(sep);
    const tr = parts.map((part) => t(part));
    if (tr.some((x, i) => x !== parts[i])) return lead + tr.join(sep) + trail;
  }
  // An icon, then text: "🔥 Wildfire".
  const icon = /^(\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D]*\s+)(.+)$/u.exec(core);
  if (icon) {
    const rest = t(icon[2]);
    if (rest !== icon[2]) return lead + icon[1] + rest + trail;
  }
  // A name and what it does: "Enraged: Below 30% health it moves 35% faster".
  const colon = core.indexOf(': ');
  if (colon > 0) {
    const a = core.slice(0, colon), b = core.slice(colon + 2);
    const ta = t(a), tb = t(b);
    if (ta !== a || tb !== b) return lead + ta + ': ' + tb + trail;
  }
  return s;
}

/** Translate every text node and placeholder under an element (menus, panels, prompts). */
export function translateTree(root: Node): void {
  if (lang === 'en') return;
  const walk = (n: Node): void => {
    if (n.nodeType === 3) {
      const v = n.textContent ?? '';
      let tr = t(v);
      // Prompts mix key glyphs and words: " rein in · " is translated piece by piece.
      if (tr === v && v.includes('·')) tr = v.split('·').map((part) => t(part)).join('·');
      if (tr !== v) n.textContent = tr;
      return;
    }
    if (n instanceof HTMLElement) {
      if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.dataset.noI18n !== undefined) return;
      if (n instanceof HTMLInputElement && n.placeholder) n.placeholder = t(n.placeholder);
      if (n.title) n.title = t(n.title);
    }
    for (const c of Array.from(n.childNodes)) walk(c);
  };
  walk(root);
}

/** Every dictionary, loading them all first (tests check they cover the same keys). */
export async function dictionaries(): Promise<Record<string, Record<string, string>>> {
  await Promise.all(LANGUAGES.map((l) => loadLanguage(l.id)));
  return Object.fromEntries(DICTS);
}
