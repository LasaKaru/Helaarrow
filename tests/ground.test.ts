import { describe, expect, it } from 'vitest';
import { GROUND_DETAIL, TRAMPLE_SECONDS, WEAR_CELL, WEAR_SIZE, WearMap } from '../shared/ground';

describe('Ground detail (I10)', () => {
  it('draws more ground cover at higher quality', () => {
    const q = ['low', 'medium', 'high', 'ultra'] as const;
    for (let i = 1; i < q.length; i++) {
      expect(GROUND_DETAIL[q[i]].pebbles).toBeGreaterThan(GROUND_DETAIL[q[i - 1]].pebbles);
      expect(GROUND_DETAIL[q[i]].flowers).toBeGreaterThanOrEqual(GROUND_DETAIL[q[i - 1]].flowers);
    }
    expect(WEAR_CELL * WEAR_SIZE).toBeGreaterThanOrEqual(960);
  });

  it('flattens the grass under a footstep, which springs back', () => {
    const m = new WearMap();
    m.step(10, -5);
    expect(m.at(10, -5).trample).toBeGreaterThan(0.5);
    expect(m.at(40, -5).trample).toBe(0);
    expect(m.dirty).toBe(true);
    m.decay(TRAMPLE_SECONDS);
    expect(m.at(10, -5).trample).toBe(0);
  });

  it('wears a lasting path where people keep walking', () => {
    const m = new WearMap();
    for (let pass = 0; pass < 30; pass++) {
      for (let x = -20; x <= 20; x += 1.5) m.step(x, 0);
      m.decay(2);
    }
    expect(m.at(0, 0).wear).toBeGreaterThan(0.7);
    expect(m.at(0, 12).wear).toBe(0);
    m.decay(60);
    expect(m.at(0, 0).trample).toBe(0);
    expect(m.at(0, 0).wear).toBeGreaterThan(0.5); // a minute later the path is still there
    m.decay(600);
    expect(m.at(0, 0).wear).toBe(0);
    expect(m.busy).toBe(0);
  });

  it('encodes trample and wear as bytes for the shader, and ignores steps off the map', () => {
    const m = new WearMap();
    m.step(0, 0);
    const c = m.cell(0, 0);
    expect(m.data[c * 2]).toBe(Math.round(0.6 * 255));
    expect(m.data[c * 2 + 1]).toBeGreaterThan(0);
    expect(m.cell(5000, 0)).toBe(-1);
    m.step(5000, 5000);
    m.clear();
    expect(m.data.every((v) => v === 0)).toBe(true);
  });
});
