import { describe, expect, it } from 'vitest';
import { recognize, SIGILS, type Pt } from '../shared/sigils';

/** Draw a template at screen scale with hand jitter, optionally reversed. */
function draw(stroke: Pt[], scale: number, seed: number, reverse = false): Pt[] {
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647 - 0.5;
  };
  const out: Pt[] = [];
  for (let i = 1; i < stroke.length; i++) {
    const [ax, ay] = stroke[i - 1], [bx, by] = stroke[i];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      out.push([(ax + (bx - ax) * t) * scale + rnd() * scale * 0.06, (ay + (by - ay) * t) * scale + rnd() * scale * 0.06]);
    }
  }
  const last = stroke[stroke.length - 1];
  out.push([last[0] * scale, last[1] * scale]);
  return reverse ? out.reverse() : out;
}

describe('brush sigils', () => {
  it('recognises every sigil from jittered, rescaled strokes in both directions', () => {
    for (const def of SIGILS) {
      for (const [scale, seed, rev] of [[180, 7, false], [90, 13, true], [260, 21, false]] as const) {
        const r = recognize(draw(def.stroke, scale, seed, rev));
        expect(r?.def.id, `${def.id} scale ${scale}`).toBe(def.id);
      }
    }
  });

  it('rejects scribbles that are too short', () => {
    expect(recognize([[0, 0], [3, 2], [5, 1], [6, 3]])).toBeNull();
  });

  it('is orientation-sensitive: an upside-down V is not Rain', () => {
    const caret: Pt[] = [[0, 1], [0.5, 0], [1, 1]];
    expect(recognize(draw(caret, 200, 5))?.def.id).not.toBe('rain');
  });
});
