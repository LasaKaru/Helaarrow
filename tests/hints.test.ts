import { describe, expect, it } from 'vitest';
import { HINTS, HINT_ORDER, hintText, parseSeen } from '../shared/hints';

describe('field guide hints', () => {
  it('lists every hint once', () => {
    expect(new Set(HINT_ORDER).size).toBe(Object.keys(HINTS).length);
  });

  it('fills key placeholders', () => {
    expect(hintText(HINTS.takedown, (a) => a.toUpperCase())).toContain('<b>MELEE</b>');
    expect(hintText(HINTS.hide, () => 'X')).not.toContain('[KEY');
  });

  it('parses stored progress, dropping junk', () => {
    expect([...parseSeen(['city', 'nope', 3, 'leap'])]).toEqual(['city', 'leap']);
    expect(parseSeen(null).size).toBe(0);
  });
});
