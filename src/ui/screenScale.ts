/**
 * The HUD and menus are laid out in CSS pixels for a 1080p screen. On a tall window at 100 % display scaling — a
 * 1440p or 4K monitor that Windows leaves at 100 % — that makes them a fraction of the screen: 10 px text on a 2160 px
 * screen. Above 1296 px tall (1.2 × 1080) they grow with the window's height, up to twice their size; the player's own
 * UI scale applies on top. A 4K monitor at 200 % scaling is 1080 CSS pixels tall and gets 1, as it already looks right.
 */
export const SCREEN_SCALE_FROM = 1296;
export const SCREEN_SCALE_MAX = 2;

/** How much bigger the HUD should be for a window this many CSS pixels tall. */
export function screenUiFactor(cssHeight: number): number {
  if (!(cssHeight >= SCREEN_SCALE_FROM)) return 1;
  return Math.round(Math.min(SCREEN_SCALE_MAX, cssHeight / 1080) * 100) / 100;
}

/** Sets --ui-res (the screen's part) and --ui-scale (the screen's part times the player's UI scale) on the page. */
export function applyUiScale(playerScale: number, cssHeight: number, root: HTMLElement = document.documentElement): number {
  const res = screenUiFactor(cssHeight);
  root.style.setProperty('--ui-res', String(res));
  root.style.setProperty('--ui-scale', String(Math.round(playerScale * res * 1000) / 1000));
  return res;
}
