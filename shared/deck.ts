/**
 * Steam Deck support (G24): spotting the Deck, the graphics profile it
 * starts with, frame pacing for a frame-rate cap, and the dynamic-resolution
 * thresholds that follow the cap. Pure rules shared by the game and tests.
 */

/** Frame-rate caps offered in the settings (0 = uncapped). 40 matches the Deck's 40 Hz battery mode. */
export const FRAME_CAPS = [0, 30, 40, 60] as const;

export function sanitizeFrameCap(v: unknown): number {
  return FRAME_CAPS.includes(v as (typeof FRAME_CAPS)[number]) ? (v as number) : 0;
}

/** What the Deck starts with: medium detail at its native 800p, capped at 40 FPS, resolution holding the cap. */
export const DECK_PROFILE = {
  quality: 'medium',
  frameCap: 40,
  dynamicResolution: true,
  renderScale: 1,
  crowdDensity: 0.8,
} as const;

/**
 * Is this a Steam Deck? Steam sets SteamDeck=1 for games it launches on the
 * Deck (the desktop shell passes that on); otherwise a Linux touch screen of
 * exactly 1280×800 (either way round) is the Deck's panel.
 */
export function looksLikeDeck(info: { steamDeckEnv?: boolean; ua: string; width: number; height: number; touch: boolean }): boolean {
  if (info.steamDeckEnv) return true;
  if (!/Linux/.test(info.ua) || /Android/.test(info.ua) || !info.touch) return false;
  const w = Math.max(info.width, info.height), h = Math.min(info.width, info.height);
  return w === 1280 && h === 800;
}

/**
 * Frame pacing under a cap. `next` is when the next frame is due; a frame
 * runs when the display refresh reaches it (with a little slack for timer
 * jitter), and the due time then moves on by one period; after a stall of
 * more than a period it restarts from now, so frames never come in a burst.
 * Returns the new due time, or null to skip this refresh.
 */
export function paceFrame(now: number, next: number, cap: number): number | null {
  if (cap <= 0) return now;
  const period = 1000 / cap;
  if (now < next - 2) return null;
  return now - next > period ? now + period : next + period;
}

/** Dynamic resolution: average frame time (s) above `lower` drops resolution, below `raise` brings it back. */
export function resolutionThresholds(cap: number): { lower: number; raise: number } {
  const target = cap > 0 ? cap : 60;
  return { lower: 1 / (target * 0.83), raise: 1 / (target * 0.967) };
}
