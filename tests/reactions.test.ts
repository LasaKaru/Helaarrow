import { describe, expect, it } from 'vitest';
import { REACTIONS, markFor, react } from '../shared/reactions';

const none = { burn: false, soak: false, seed: false };

describe('ink reactions', () => {
  it('ids match their index', () => REACTIONS.forEach((r, i) => expect(r.id).toBe(i)));

  it('marks come from coloured inks only', () => {
    expect([0, 1, 2, 3].map(markFor)).toEqual([null, 'burn', 'soak', 'seed']);
  });

  it('nothing reacts on an unmarked target, or with its own mark', () => {
    for (const ink of [0, 1, 2, 3]) expect(react(ink, none)).toBeNull();
    expect(react(1, { ...none, burn: true })).toBeNull();
    expect(react(2, { ...none, soak: true })).toBeNull();
    expect(react(3, { ...none, seed: true })).toBeNull();
  });

  it('pairs are symmetric and consume the existing mark', () => {
    expect(react(1, { ...none, soak: true })).toMatchObject({ reaction: { key: 'steam' }, consumes: 'soak' });
    expect(react(2, { ...none, burn: true })).toMatchObject({ reaction: { key: 'steam' }, consumes: 'burn' });
    expect(react(1, { ...none, seed: true })?.reaction.key).toBe('wildfire');
    expect(react(3, { ...none, burn: true })?.reaction.key).toBe('wildfire');
    expect(react(2, { ...none, seed: true })?.reaction.key).toBe('overgrowth');
    expect(react(3, { ...none, soak: true })?.reaction.key).toBe('overgrowth');
  });

  it('bone cashes in marks, burning first', () => {
    expect(react(0, { burn: true, soak: true, seed: true })?.reaction.key).toBe('shatter');
    expect(react(0, { ...none, soak: true })?.reaction.key).toBe('pinned');
    expect(react(0, { ...none, seed: true })?.reaction.key).toBe('thorns');
    expect(react(8, { burn: true, soak: true, seed: true })).toBeNull();
  });
});
