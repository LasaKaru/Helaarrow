import { describe, it, expect } from 'vitest';
import { screenUiFactor, applyUiScale } from '../src/ui/screenScale';

describe('HUD scale for big screens', () => {
  it('leaves 1080p, the Steam Deck, 1200p and 4K at 200 % alone', () => {
    for (const h of [540, 720, 800, 1080, 1200, 1280]) expect(screenUiFactor(h)).toBe(1);
    expect(screenUiFactor(NaN)).toBe(1);
  });

  it('grows with a tall window, up to twice the size at 4K', () => {
    expect(screenUiFactor(1296)).toBe(1.2);
    expect(screenUiFactor(1440)).toBe(1.33);
    expect(screenUiFactor(1600)).toBe(1.48);
    expect(screenUiFactor(2160)).toBe(2);
    expect(screenUiFactor(2880)).toBe(2);
  });

  it("multiplies the player's own UI scale", () => {
    const vars: Record<string, string> = {};
    const root = { style: { setProperty: (k: string, v: string) => { vars[k] = v; } } } as unknown as HTMLElement;
    expect(applyUiScale(1.25, 2160, root)).toBe(2);
    expect(vars).toEqual({ '--ui-res': '2', '--ui-scale': '2.5' });
    applyUiScale(1, 1080, root);
    expect(vars).toEqual({ '--ui-res': '1', '--ui-scale': '1' });
  });
});
