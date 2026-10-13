/**
 * Controller glyph styles (README §16.2). Prompts are written in Xbox naming
 * (the standard Gamepad mapping, also the Steam Deck's labels) and
 * translated per controller family: PlayStation shapes and L1/R1, or
 * Nintendo letters (which sit in mirrored positions on the face buttons).
 */
export type PadStyle = 'xbox' | 'playstation' | 'nintendo';
export type PadGlyphSetting = 'auto' | PadStyle;
export const PAD_GLYPH_SETTINGS: readonly PadGlyphSetting[] = ['auto', 'xbox', 'playstation', 'nintendo'];

const STYLE_TOKENS: Record<Exclude<PadStyle, 'xbox'>, Record<string, string>> = {
  playstation: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Menu: 'Options', View: 'Create' },
  // Same button positions as Xbox, different letters: bottom = B, right = A, left = Y, top = X.
  nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', Menu: '+', View: '−' },
};

/** Guess the family from the Gamepad id (vendor ids: Sony 054c, Nintendo 057e). */
export function padStyleFromId(id: string): PadStyle {
  if (/054c|playstation|dualshock|dualsense|wireless controller|ps[345]/i.test(id)) return 'playstation';
  if (/057e|nintendo|switch|pro controller|joy-con/i.test(id)) return 'nintendo';
  return 'xbox';
}

export function resolvePadStyle(setting: PadGlyphSetting, padId: string): PadStyle {
  return setting === 'auto' ? padStyleFromId(padId) : setting;
}

/** Translate an Xbox-named glyph ('LB+X', 'View+B', 'RT') into the given style. */
export function styleGlyph(glyph: string, style: PadStyle): string {
  if (style === 'xbox') return glyph;
  const map = STYLE_TOKENS[style];
  return glyph.split('+').map((t) => map[t] ?? t).join('+');
}
