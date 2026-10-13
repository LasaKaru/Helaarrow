/**
 * Localisation (README §20). English source strings are the keys; a key may
 * hold {0}, {1}… placeholders for numbers and names in dynamic text. Menus
 * are translated by walking their DOM after they are built, and HUD text
 * (banners, toasts, objectives, prompts) goes through `t()`.
 */
import { SI } from './si';
import { TA } from './ta';
import { HI } from './hi';
import { ES } from './es';

export type Lang = 'en' | 'si' | 'ta' | 'hi' | 'es';

export const LANGUAGES: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'si', name: 'සිංහල' },
  { id: 'ta', name: 'தமிழ்' },
  { id: 'hi', name: 'हिन्दी' },
  { id: 'es', name: 'Español' },
];

const DICTS: Record<Exclude<Lang, 'en'>, Record<string, string>> = { si: SI, ta: TA, hi: HI, es: ES };

let lang: Lang = 'en';
let exact = new Map<string, string>();
let patterns: { re: RegExp; to: string }[] = [];

function compile(dict: Record<string, string>): void {
  exact = new Map();
  patterns = [];
  for (const [k, v] of Object.entries(dict)) {
    if (/\{\d\}/.test(k)) {
      const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d)\\?\}/g, '(?<p$1>.+?)');
      patterns.push({ re: new RegExp(`^${src}$`), to: v });
    } else exact.set(k, v);
  }
}

export function setLanguage(l: Lang): void {
  lang = LANGUAGES.some((x) => x.id === l) ? l : 'en';
  compile(lang === 'en' ? {} : DICTS[lang]);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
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
      const v = m.groups![`p${i}`] ?? '';
      return exact.get(v) ?? v;
    });
    return lead + out + trail;
  }
  return s;
}

/** Translate every text node and placeholder under an element (menus, panels, prompts). */
export function translateTree(root: Node): void {
  if (lang === 'en') return;
  const walk = (n: Node): void => {
    if (n.nodeType === 3) {
      const v = n.textContent ?? '';
      const tr = t(v);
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

/** Keys every dictionary should cover (tests check this). */
export function dictionaries(): Record<string, Record<string, string>> {
  return DICTS;
}
