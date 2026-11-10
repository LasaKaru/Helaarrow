import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RAIDPLAN, RAIDPLAN_TEXT, allVoted, planPay, tally, type Plan } from '../shared/raidplan';
import { isGameEvent as validEvent, type GameEvent } from '../shared/protocol';
import { contentStrings } from '../shared/contentstrings';
import { FortRaid, type FortRaidHost } from '../src/game/FortRaid';

/** A fort and a party of `n`, with the host's and each client's FortRaid passing messages to each other. */
function party(n: number) {
  const fort = { taken: false, bell: false, gate: false, road: false, watch: 1 };
  const paid: number[][] = Array.from({ length: n }, () => []);
  const raids: FortRaid[] = [];
  // The table stands beside the horn: here, with the horn at (30, -4.5) facing +x.
  const pos = new THREE.Vector3(30, 0, -9);
  for (let i = 0; i < n; i++) {
    const host: FortRaidHost = {
      authority: () => i === 0, localId: () => `p${i}`, players: () => n, playerPositions: () => [pos],
      playerPos: () => pos, canAct: () => true, groundAt: () => 0,
      rally: () => (fort.taken ? null : { x: 30, z: -RAIDPLAN.side, yaw: Math.PI / 2 }),
      fortTaken: () => fort.taken, bellRang: () => fort.bell,
      blowGate: () => { fort.gate = true; }, cutRoad: () => { fort.road = true; }, setWatch: (m) => { fort.watch = m; },
      send: (e: GameEvent) => {
        expect(validEvent(e), JSON.stringify(e)).toBe(true);
        raids.forEach((r, j) => { if (j !== i) r.remote(`p${i}`, e as Extract<GameEvent, { k: 'fortplan' }>); });
      },
      toast: () => undefined, banner: () => undefined, sound: () => undefined,
      bonus: (m) => paid[i].push(m),
    };
    raids.push(new FortRaid(host));
  }
  raids.forEach((r) => r.load());
  return { fort, paid, raids, pos };
}

describe('co-op fort raids (Phase 10, X10)', () => {
  it('goes with the majority, a tie going silent, once everyone has voted', () => {
    expect(tally(['loud', 'loud', 'silent']).plan).toBe('loud');
    expect(tally(['loud', 'silent']).plan).toBe('silent');
    expect(tally([]).plan).toBe('silent');
    expect(allVoted(3, 4)).toBe(false);
    expect(allVoted(4, 4)).toBe(true);
    expect(allVoted(4, 6)).toBe(true);
  });

  it('pays double for a silent fort taken before the bell, half again for a fast loud one', () => {
    expect(planPay('silent', false, 999)).toBe(RAIDPLAN.silent.pay);
    expect(planPay('silent', true, 10)).toBe(1);
    expect(planPay('loud', true, RAIDPLAN.loud.within - 1)).toBe(RAIDPLAN.loud.pay);
    expect(planPay('loud', true, RAIDPLAN.loud.within + 1)).toBe(1);
  });

  it('checks the events it sends', () => {
    const ok: GameEvent[] = [{ k: 'fortplan', s: 'vote', v: 'loud' }, { k: 'fortplan', s: 'tally', c: [2, 1] }, { k: 'fortplan', s: 'go', v: 'silent' }, { k: 'fortplan', s: 'blown' }, { k: 'fortplan', s: 'end', m: 2 }];
    for (const e of ok) expect(validEvent(e)).toBe(true);
    for (const e of [{ k: 'fortplan', s: 'vote' }, { k: 'fortplan', s: 'go', v: 'quiet' }, { k: 'fortplan', s: 'tally', c: [9, 1] }, { k: 'fortplan', s: 'end', m: 50 }, { k: 'fortplan', s: 'nap' }]) expect(validEvent(e)).toBe(false);
  });

  it('runs a four-player loud raid: votes reach the host, the gate blows, the road is cut and everyone is paid', () => {
    const { fort, paid, raids } = party(4);
    const votes: Plan[] = ['loud', 'loud', 'silent', 'loud'];
    raids.forEach((r, i) => {
      // Tapping the table cycles silent → loud.
      r.interact(true, 'E');
      if (votes[i] === 'loud') r.interact(true, 'E');
    });
    expect(raids[2].tallies).toEqual([3, 1]);
    raids.forEach((r) => r.update(RAIDPLAN.countdown + 0.1));
    expect(raids.every((r) => r.active === 'loud')).toBe(true);
    expect(fort.gate && fort.road).toBe(true);
    expect(raids[1].damageMul()).toBe(RAIDPLAN.loud.damage);
    fort.taken = true;
    raids.forEach((r) => r.update(30));
    expect(paid.map((p) => p[0])).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(raids.every((r) => r.active === null)).toBe(true);
  });

  it('runs a silent raid that is blown when the bell rings, so it pays nothing extra', () => {
    const { fort, paid, raids } = party(2);
    raids.forEach((r) => r.interact(true, 'E'));
    raids.forEach((r) => r.update(RAIDPLAN.countdown + 0.1));
    expect(raids[0].active).toBe('silent');
    expect(fort.watch).toBe(RAIDPLAN.silent.watch);
    fort.bell = true;
    raids.forEach((r) => r.update(1));
    expect(fort.watch).toBe(1);
    fort.taken = true;
    raids.forEach((r) => r.update(1));
    expect(paid).toEqual([[], []]);
  });

  it('waits while anyone has not voted, and calls the raid off when the party walks away', () => {
    const { raids, pos } = party(3);
    raids[0].interact(true, 'E');
    raids[1].interact(true, 'E');
    raids[0].update(RAIDPLAN.countdown + 1);
    expect(raids[0].active).toBeNull();
    raids[2].interact(true, 'E');
    raids.forEach((r) => r.update(RAIDPLAN.countdown + 0.1));
    expect(raids[2].active).toBe('silent');
    pos.set(900, 0, 900);
    raids.forEach((r) => r.update(1));
    expect(raids.every((r) => r.active === null)).toBe(true);
  });

  it('has its text translated', () => {
    const c = contentStrings();
    const all = new Set([...c.missions, ...c.achievements, ...c.codex, ...c.systems]);
    for (const s of RAIDPLAN_TEXT) expect(all.has(s), s).toBe(true);
  });
});
