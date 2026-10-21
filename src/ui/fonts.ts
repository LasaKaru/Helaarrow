import type { Lang } from '../i18n';

/**
 * The Chinese, Japanese and Korean fonts come on demand (G25). Their
 * stylesheets hold hundreds of @font-face subsets each (about 400 KB of
 * CSS together), which every player used to download and parse at boot.
 * The browser still fetches only the glyph files a page actually uses.
 */
const CJK: Partial<Record<Lang, () => Promise<unknown>>> = {
  'zh-cn': () => import('@fontsource/noto-sans-sc/400.css'),
  'zh-tw': () => import('@fontsource/noto-sans-tc/400.css'),
  ja: () => import('@fontsource/noto-sans-jp/400.css'),
  ko: () => import('@fontsource/noto-sans-kr/400.css'),
};

/** Fonts the interface needs for this language (call before showing its text). */
export function fontsFor(lang: Lang): Promise<void> {
  return (CJK[lang]?.() ?? Promise.resolve()).then(() => undefined, () => undefined);
}

/** Every script, for the language picker, which names each language in its own script. */
export function allFonts(): Promise<void> {
  return Promise.all(Object.values(CJK).map((load) => load!().catch(() => undefined))).then(() => undefined);
}
