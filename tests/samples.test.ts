import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SAMPLES, SAMPLE_IDS, mergeExtra, pickVariant, stepLayer } from '../shared/samples';
import { STEPS } from '../shared/soundscape';

describe('recorded sound layer (P5)', () => {
  it('ships every listed recording, and credits them', () => {
    for (const id of SAMPLE_IDS) for (const f of SAMPLES[id]) {
      const p = `public/sfx/${f}`;
      expect(existsSync(p), p).toBe(true);
      expect(statSync(p).size).toBeGreaterThan(200);
    }
    expect(existsSync('public/sfx/CREDITS.txt')).toBe(true);
    expect(SAMPLES.step.length).toBe(8);
  });

  it('takes drop-ins for known slots only, and no paths', () => {
    const m = mergeExtra(SAMPLES, { bow: ['bow-1.ogg', '../evil.ogg', 'a/b.ogg', 'x.exe'], nonsense: ['n.ogg'], step: ['step-1.ogg', 'step-9.wav'] });
    expect(m.bow).toEqual(['bow-1.ogg']);
    expect(m.step).toContain('step-9.wav');
    expect(m.step.filter((f) => f === 'step-1.ogg').length).toBe(1);
    expect((m as Record<string, string[]>).nonsense).toBeUndefined();
    expect(SAMPLES.bow).toEqual([]);
    expect(mergeExtra(SAMPLES, null).step).toEqual(SAMPLES.step);
  });

  it('never repeats a variant twice running', () => {
    for (let last = 0; last < 8; last++) for (let r = 0; r < 1; r += 0.01) expect(pickVariant(8, last, r)).not.toBe(last);
    expect(pickVariant(1, 0, 0.5)).toBe(0);
  });

  it('shapes the recorded step to every surface', () => {
    for (const s of Object.keys(STEPS) as (keyof typeof STEPS)[]) expect(stepLayer(s).gain).toBeGreaterThanOrEqual(0);
    expect(stepLayer('stone').gain).toBeGreaterThan(stepLayer('grass').gain);
    expect(stepLayer('water').gain).toBe(0);
  });
});
