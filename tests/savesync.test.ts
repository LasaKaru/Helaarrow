import { describe, expect, it } from 'vitest';
import { freeSlot, parseSyncRecord, syncDecision } from '../shared/savesync';

const s = (updated: number) => ({ updated });

describe('save conflicts (G29)', () => {
  it('lets the side that changed win when only one did', () => {
    expect(syncDecision(s(100), s(200), 100)).toBe('cloud');
    expect(syncDecision(s(300), s(100), 100)).toBe('local');
    expect(syncDecision(s(100), s(100), 50)).toBe('same');
    expect(syncDecision(null, s(100), undefined)).toBe('cloud');
    expect(syncDecision(s(100), null, undefined)).toBe('local');
    expect(syncDecision(null, null, undefined)).toBe('none');
  });

  it('asks when both copies moved on since they last agreed — even if one is newer', () => {
    expect(syncDecision(s(300), s(200), 100)).toBe('conflict');
    expect(syncDecision(s(200), s(300), 100)).toBe('conflict');
    expect(syncDecision(s(200), s(300), undefined)).toBe('conflict');
  });

  it('reads the stored record safely and finds a slot for a second copy', () => {
    expect(parseSyncRecord({ 0: 100, 2: 300, x: 5, 1: 'no', 99: 4 })).toEqual({ 0: 100, 2: 300 });
    expect(parseSyncRecord(null)).toEqual({});
    expect(freeSlot([true, false, true])).toBe(1);
    expect(freeSlot([true, true, true])).toBeNull();
  });
});
