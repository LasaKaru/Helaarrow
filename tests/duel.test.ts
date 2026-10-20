import { describe, expect, it } from 'vitest';
import { DUEL, addDamage, canHit, downed, duelMarks, expected, newDuel, parseDuel, postRace, rankFor, rated, stepDuel, syncDuelists } from '../shared/duel';

const run = (s: ReturnType<typeof newDuel>, secs: number): void => {
  for (let t = 0; t < secs; t += 0.5) stepDuel(s, 0.5);
};

describe('PvP archery duels (F44)', () => {
  it('waits for two archers, then counts down to the first round', () => {
    const s = newDuel('duel');
    syncDuelists(s, ['host']);
    expect(s.phase).toBe('wait');
    syncDuelists(s, ['host', 'b', 'c']);
    expect([s.a, s.b, s.phase, s.round]).toEqual(['host', 'b', 'ready', 1]);
    expect(canHit(s, 'host', 'b')).toBe(false);
    run(s, DUEL.ready);
    expect(s.phase).toBe('fight');
    expect(canHit(s, 'host', 'b')).toBe(true);
    // The third archer only watches.
    expect(canHit(s, 'c', 'b')).toBe(false);
  });

  it('a down wins the round; three rounds win the match', () => {
    const s = newDuel('duel');
    syncDuelists(s, ['a', 'b']);
    for (let i = 0; i < 3; i++) {
      run(s, DUEL.ready);
      downed(s, 'b');
      if (i < 2) {
        expect(s.phase).toBe('between');
        run(s, DUEL.between);
      }
    }
    expect(s.wins.a).toBe(3);
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('a');
  });

  it('a timed-out round goes to whoever dealt more damage, or is drawn', () => {
    const s = newDuel('duel');
    syncDuelists(s, ['a', 'b']);
    run(s, DUEL.ready);
    addDamage(s, 'b', 120);
    addDamage(s, 'a', 60);
    run(s, DUEL.round);
    expect(s.last).toBe('b');
    run(s, DUEL.between + DUEL.ready + DUEL.round);
    expect(s.last).toBe('-');
    expect(s.wins).toEqual({ a: 0, b: 1 });
  });

  it('the match ends after seven rounds even if drawn', () => {
    const s = newDuel('duel');
    syncDuelists(s, ['a', 'b']);
    run(s, (DUEL.ready + DUEL.round + DUEL.between) * 8);
    expect(s.phase).toBe('over');
    expect(s.round).toBe(DUEL.maxRounds.duel);
    expect(s.winner).toBe('-');
  });

  it('a duelist leaving hands the match to the other', () => {
    const s = newDuel('duel');
    syncDuelists(s, ['a', 'b']);
    syncDuelists(s, ['b']);
    expect(s.winner).toBe('b');
    expect(s.phase).toBe('over');
  });

  it('race heats go to the higher score once both riders finish', () => {
    const s = newDuel('race');
    syncDuelists(s, ['a', 'b']);
    run(s, DUEL.raceReady);
    postRace(s, 'a', 34);
    expect(s.phase).toBe('fight');
    postRace(s, 'a', 99); // only the first score counts
    postRace(s, 'b', 30);
    expect(s.last).toBe('a');
    run(s, DUEL.between + DUEL.raceReady);
    postRace(s, 'b', 12);
    run(s, DUEL.raceHeat); // a never finished: b takes it
    expect(s.wins).toEqual({ a: 1, b: 1 });
    run(s, DUEL.between + DUEL.raceReady);
    postRace(s, 'a', 20);
    postRace(s, 'b', 10);
    expect(s.winner).toBe('a');
    // Race riders never hurt each other.
    expect(canHit(s, 'a', 'b')).toBe(false);
  });

  it('Elo: upsets pay more, ranks climb with rating', () => {
    expect(expected(1000, 1000)).toBeCloseTo(0.5);
    expect(rated(1000, 1000, 1)).toBe(1016);
    expect(rated(1000, 1400, 1) - 1000).toBeGreaterThan(rated(1400, 1000, 1) - 1400);
    expect(rated(100, 100, 0)).toBe(100);
    expect(rankFor(1000).name).toBe('Bronze');
    expect(rankFor(1700).name).toBe('Ink Master');
  });

  it('marks face each other across the centre', () => {
    const [m0, m1] = duelMarks(0, 0, 0);
    expect(Math.hypot(m0[0] - m1[0], m0[1] - m1[1])).toBeCloseTo(DUEL.gap);
    // Facing yaw points at the other mark (the game's +z-forward yaw convention).
    expect(Math.sin(m0[2])).toBeCloseTo(Math.sign(m1[0] - m0[0]));
  });

  it('parses a snapshot and rejects junk', () => {
    const s = newDuel('race');
    syncDuelists(s, ['a', 'b']);
    s.ratings = { a: 1200, b: 990 };
    expect(parseDuel(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parseDuel({ ...s, kind: 'war' })).toBeNull();
    expect(parseDuel({ ...s, phase: 'boom' })).toBeNull();
    expect(parseDuel(null)).toBeNull();
  });
});
