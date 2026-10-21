import { describe, expect, it } from 'vitest';
import { THEMES, parsePhotoBest, scorePhoto, themeFor } from '../shared/photocontest';
import { BOARDS, BOARD_IDS } from '../shared/challenges';

const DAY = { night: false, rain: false, snow: false };
const horde = THEMES.find((t) => t.id === 'horde')!;

describe('weekly photo contest (G20)', () => {
  it('cycles through every theme, one a week', () => {
    const seen = new Set(Array.from({ length: THEMES.length }, (_, w) => themeFor(w).id));
    expect(seen.size).toBe(THEMES.length);
    expect(themeFor(10)).toEqual(themeFor(10));
  });

  it('has a weekly board for it', () => {
    expect(BOARD_IDS).toContain('photo-weekly');
    expect(BOARDS['photo-weekly']).toMatchObject({ max: 1000, period: 'week' });
  });

  it('scores nothing without the subject, or out of range', () => {
    expect(scorePhoto(horde, [], DAY).score).toBe(0);
    expect(scorePhoto(horde, [{ x: 0, y: 0, dist: horde.range + 1 }], DAY).score).toBe(0);
  });

  it('rewards numbers, framing on the thirds and filling the frame', () => {
    const one = scorePhoto(horde, [{ x: 0, y: 0, dist: 40 }], DAY).score;
    const many = scorePhoto(horde, Array.from({ length: 10 }, (_, i) => ({ x: -0.5 + i * 0.1, y: 0, dist: 40 })), DAY).score;
    expect(many).toBeGreaterThan(one);
    const centred = scorePhoto(horde, [{ x: 0, y: 0, dist: 40 }], DAY).parts.thirds;
    const thirds = scorePhoto(horde, [{ x: 1 / 3, y: 1 / 3, dist: 40 }], DAY).parts.thirds;
    expect(thirds).toBeGreaterThan(centred);
    const far = scorePhoto(horde, [{ x: 0, y: 0, dist: 60 }], DAY).parts.size;
    const near = scorePhoto(horde, [{ x: 0, y: 0, dist: 10 }], DAY).parts.size;
    expect(near).toBeGreaterThan(far);
    expect(scorePhoto(horde, Array.from({ length: 12 }, () => ({ x: 1 / 3, y: 1 / 3, dist: 1 })), DAY).score).toBeLessThanOrEqual(1000);
  });

  it('needs the right light or weather when the theme asks for it', () => {
    const night = THEMES.find((t) => t.when === 'night')!;
    const s = [{ x: 0.3, y: 0.3, dist: 50 }];
    expect(scorePhoto(night, s, DAY).score).toBe(0);
    expect(scorePhoto(night, s, { ...DAY, night: true }).score).toBeGreaterThan(400);
    const golden = THEMES.find((t) => t.when === 'day')!;
    expect(scorePhoto(golden, s, { ...DAY, night: true }).score).toBe(0);
  });

  it('keeps only this week’s best', () => {
    expect(parsePhotoBest({ week: 3, score: 700, thumb: 'data:image/jpeg;base64,xx' }, 3)?.score).toBe(700);
    expect(parsePhotoBest({ week: 2, score: 700, thumb: 'data:image/jpeg;base64,xx' }, 3)).toBeNull();
    expect(parsePhotoBest({ week: 3, score: 700, thumb: 'javascript:1' }, 3)).toBeNull();
  });
});
