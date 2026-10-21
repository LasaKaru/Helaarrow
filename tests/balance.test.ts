import { describe, expect, it } from 'vitest';
import { REPEAT, RepeatLog, repeatPay } from '../shared/balance';

describe('balance pass (G26)', () => {
  it('pays repeatable rewards in full once a day, then less, never below the floor', () => {
    expect(repeatPay(200, 0)).toBe(200);
    expect(repeatPay(200, 1)).toBe(120);
    expect(repeatPay(200, 2)).toBe(72);
    expect(repeatPay(200, 10)).toBe(200 * REPEAT.floor);
  });

  it('counts clears per key and forgets them the next day', () => {
    const log = new RepeatLog();
    const day = 86_400_000 * 20000;
    expect(log.clear('b-ravens', day + 1000)).toBe(0);
    expect(log.clear('b-ravens', day + 2000)).toBe(1);
    expect(log.clear('b-other', day + 3000)).toBe(0);
    expect(log.peek('b-ravens', day + 4000)).toBe(2);
    expect(log.clear('b-ravens', day + 86_400_000)).toBe(0);
    expect(log.peek('b-other', day + 86_400_000)).toBe(0);
  });

  it('keeps an hour of farming one bounty below an hour of fresh content', () => {
    // Fifteen clears of a 200 ◆ bounty in an hour (one per 4 minutes) versus a 200 ◆ mission each 4 minutes.
    let farmed = 0;
    for (let i = 0; i < 15; i++) farmed += repeatPay(200, i);
    expect(farmed).toBeLessThan(15 * 200 * 0.4);
  });
});
