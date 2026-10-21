import { describe, expect, it } from 'vitest';
import { DECK_PROFILE, looksLikeDeck, paceFrame, resolutionThresholds, sanitizeFrameCap } from '../shared/deck';

describe('Steam Deck (G24)', () => {
  it('spots the Deck from Steam’s flag or its 1280×800 Linux touch screen', () => {
    const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/128 Electron/32';
    expect(looksLikeDeck({ steamDeckEnv: true, ua: 'Windows', width: 1920, height: 1080, touch: false })).toBe(true);
    expect(looksLikeDeck({ ua, width: 1280, height: 800, touch: true })).toBe(true);
    expect(looksLikeDeck({ ua, width: 800, height: 1280, touch: true })).toBe(true);
    expect(looksLikeDeck({ ua, width: 1280, height: 800, touch: false })).toBe(false);
    expect(looksLikeDeck({ ua, width: 1920, height: 1080, touch: true })).toBe(false);
    expect(looksLikeDeck({ ua: 'Mozilla/5.0 (Linux; Android 14)', width: 1280, height: 800, touch: true })).toBe(false);
  });

  it('starts the Deck capped at 40 FPS with resolution holding the cap', () => {
    expect(DECK_PROFILE.frameCap).toBe(40);
    expect(DECK_PROFILE.dynamicResolution).toBe(true);
    expect(sanitizeFrameCap(40)).toBe(40);
    expect(sanitizeFrameCap(45)).toBe(0);
    expect(sanitizeFrameCap('60')).toBe(0);
  });

  it('paces a 40 FPS cap on a 60 Hz display to 40 frames a second, and runs every refresh uncapped', () => {
    const run = (cap: number, hz: number, seconds: number): number => {
      let next = 0, frames = 0;
      for (let t = 0; t < seconds * 1000; t += 1000 / hz) {
        const n = paceFrame(t, next, cap);
        if (n !== null) { frames++; next = n; }
      }
      return frames;
    };
    expect(run(40, 60, 10)).toBeGreaterThan(395);
    expect(run(40, 60, 10)).toBeLessThan(405);
    expect(run(30, 60, 10)).toBeCloseTo(300, -1);
    expect(run(40, 40, 10)).toBeCloseTo(400, -1);
    expect(run(0, 90, 10)).toBe(900);
  });

  it('never bursts frames after a stall', () => {
    const next = paceFrame(5000, 1000, 40)!;
    expect(next).toBeGreaterThan(5000);
    expect(paceFrame(5001, next, 40)).toBeNull();
  });

  it('dynamic resolution thresholds follow the cap (60 FPS when uncapped)', () => {
    const u = resolutionThresholds(0);
    expect(u.lower).toBeCloseTo(1 / 50, 3);
    expect(u.raise).toBeCloseTo(1 / 58, 3);
    const d = resolutionThresholds(40);
    expect(d.lower).toBeGreaterThan(1 / 40);
    expect(d.raise).toBeGreaterThan(1 / 40);
  });
});
