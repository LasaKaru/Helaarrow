import { describe, expect, it } from 'vitest';
import {
  BATTLE, BATTLE_TEXT, RANGED_ROLES, armySize, battleOutcome, battlePurse, battleSpot, battleWarlord, enemyHost, enemyOrder, fieldPoint, hostSize, morale, parseBattles,
  roleKind, standards, theirLine, yourLine,
} from '../shared/fieldbattle';
import { CITIES, ZoneId, setTerrainZone, terrainHeight } from '../shared/terrain';
import { WARLORDS } from '../shared/forts';
import { FACTION_IDS } from '../shared/factions';
import { MILITIA } from '../shared/militia';
import { EnemyKind } from '../shared/rules';
import { BACKGROUND_SYSTEMS, SYSTEM_NAMES } from '../shared/crashguard';
import { REP_GAIN } from '../shared/reputation';

const ZONES_WITH_LORDS = (Object.values(ZoneId).filter((v) => typeof v === 'number') as ZoneId[]).filter((z) => WARLORDS[z]);

describe('field battles (W5)', () => {
  it('finds open, gentle ground for a battle in every land with a warlord, and none in the Margin', () => {
    for (const z of ZONES_WITH_LORDS) {
      setTerrainZone(z);
      const f = battleSpot(z);
      expect(f, ZoneId[z]).not.toBeNull();
      const city = CITIES[z];
      expect(Math.hypot(f!.x - city.x, f!.z - city.z)).toBeGreaterThan(city.r);
      let lo = Infinity, hi = -Infinity;
      for (let a = -BATTLE.apart / 2; a <= BATTLE.apart / 2; a += 4) {
        const p = fieldPoint(f!, a, 0);
        lo = Math.min(lo, terrainHeight(p.x, p.z));
        hi = Math.max(hi, terrainHeight(p.x, p.z));
      }
      expect(hi - lo, ZoneId[z]).toBeLessThanOrEqual(BATTLE.slope);
    }
    expect(battleSpot(ZoneId.Margin)).toBeNull();
    // The game's own obstacles push it elsewhere; with everything blocked there is no field at all.
    setTerrainZone(ZoneId.Meadows);
    const open = battleSpot(ZoneId.Meadows)!;
    const moved = battleSpot(ZoneId.Meadows, (x, z) => Math.hypot(x - open.x, z - open.z) < 20);
    expect(moved && (moved.x !== open.x || moved.z !== open.z)).toBe(true);
    expect(battleSpot(ZoneId.Meadows, () => true)).toBeNull();
  });

  it('places the standards behind each line, facing each other', () => {
    const f = { x: 10, z: -20, yaw: 0.6 };
    const st = standards(f);
    const along = (p: { x: number; z: number }): number => (p.x - f.x) * Math.sin(f.yaw) + (p.z - f.z) * Math.cos(f.yaw);
    expect(along(st.yours)).toBeLessThan(-BATTLE.apart / 2);
    expect(along(st.theirs)).toBeGreaterThan(BATTLE.apart / 2);
  });

  it('sizes your army by the land\'s goodwill and his host by your level', () => {
    expect(armySize(0)).toBe(BATTLE.army);
    expect(armySize(1e6)).toBeLessThanOrEqual(BATTLE.maxArmy);
    expect(armySize(1e6)).toBeGreaterThan(armySize(0));
    expect(hostSize(1)).toBe(BATTLE.host);
    expect(hostSize(40)).toBeGreaterThan(hostSize(1));
    expect(hostSize(400)).toBe(BATTLE.maxHost);
  });

  it('draws a host with a backbone: shooters, a drummer, a brute, a cannon in a big one; never a captain, hound or rider', () => {
    for (const f of FACTION_IDS) {
      for (const n of [12, 14, 18]) {
        const host = enemyHost(f, n, 7);
        expect(host).toHaveLength(n);
        expect(host).toContain('drummer');
        expect(host).toContain('brute');
        if (n >= 14) expect(host).toContain('cannoneer');
        expect(host.some((r) => r === 'captain' || r === 'hound' || r === 'rider')).toBe(false);
        expect(host.filter((r) => RANGED_ROLES.has(r)).length).toBeGreaterThanOrEqual(Math.ceil(n / 3));
      }
      expect(enemyHost(f, 12, 3)).toEqual(enemyHost(f, 12, 3));
    }
    // Shooters are spawned as throwers, brutes as brutes.
    expect(roleKind('archer')).toBe(EnemyKind.Thrower);
    expect(roleKind('brute')).toBe(EnemyKind.Brute);
  });

  it('forms your army in two ranks, spears in front and bows behind, in muster order', () => {
    const f = { x: 0, z: 0, yaw: 0 };
    const line = yourLine(f, 12);
    expect(line).toHaveLength(12);
    line.forEach((p, i) => {
      const bow = i % MILITIA.archerEvery === MILITIA.archerEvery - 1;
      expect(p.z, `${i}`).toBeCloseTo(bow ? -BATTLE.apart / 2 - 3.2 : -BATTLE.apart / 2);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(BATTLE.width / 2);
      expect(p.yaw).toBe(0);
    });
    // No two people stand on the same spot.
    const keys = new Set(line.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`));
    expect(keys.size).toBe(12);
  });

  it('forms his host facing you with the shooters behind, the commander behind them', () => {
    const f = { x: 0, z: 0, yaw: 0 };
    const roles = enemyHost('mercs', 14, 2);
    const { places, commander } = theirLine(f, roles);
    roles.forEach((r, i) => {
      expect(places[i].z).toBeCloseTo(RANGED_ROLES.has(r) ? BATTLE.apart / 2 + 3.6 : BATTLE.apart / 2);
      expect(places[i].yaw).toBeCloseTo(Math.PI);
    });
    expect(commander.z).toBeGreaterThan(BATTLE.apart / 2 + 3.6);
  });

  it('weighs morale between how many stand and how the commander fares', () => {
    expect(morale(10, 10, 1)).toBe(100);
    expect(morale(0, 10, 0)).toBe(0);
    expect(morale(5, 10, 1)).toBe(65);
    expect(morale(10, 10, 0)).toBe(70);
    expect(morale(3, 0, 1)).toBe(0);
  });

  it('gives his orders in turn: form up, loose, advance, then all in when it goes badly or drags on', () => {
    expect(enemyOrder(0, 100)).toBe('form');
    expect(enemyOrder(BATTLE.deploy + BATTLE.volleyAt + 0.1, 100)).toBe('volley');
    expect(enemyOrder(BATTLE.deploy + BATTLE.advanceAt + 0.1, 100)).toBe('advance');
    expect(enemyOrder(BATTLE.deploy + BATTLE.advanceAt + 0.1, BATTLE.joinMorale - 1)).toBe('all-in');
    expect(enemyOrder(BATTLE.deploy + BATTLE.advanceAt + BATTLE.joinAfter + 1, 100)).toBe('all-in');
    // Not before the armies have formed, however badly it is going.
    expect(enemyOrder(BATTLE.deploy - 1, 0)).toBe('form');
  });

  it('decides the day', () => {
    const fine = { commanderDown: false, foeMorale: 80, yourMorale: 80, youDown: false, left: false };
    expect(battleOutcome(fine)).toBeNull();
    expect(battleOutcome({ ...fine, commanderDown: true })).toBe('won');
    expect(battleOutcome({ ...fine, foeMorale: BATTLE.breakFoe })).toBe('won');
    expect(battleOutcome({ ...fine, yourMorale: BATTLE.breakYou })).toBe('lost');
    expect(battleOutcome({ ...fine, youDown: true, commanderDown: true })).toBe('lost');
    expect(battleOutcome({ ...fine, left: true })).toBe('lost');
  });

  it('pays more for a bigger host, keeps its saved wins clean, and is guarded and translated', () => {
    expect(battlePurse(18)).toBeGreaterThan(battlePurse(12));
    expect(parseBattles([0, 0, 10, 99, 'x', 4.5, 4])).toEqual([0, 4]);
    expect(parseBattles(null)).toEqual([]);
    expect(battleWarlord(ZoneId.Meadows)?.name).toBe('Black Rowan');
    expect(REP_GAIN.battle).toBeGreaterThan(REP_GAIN.mission);
    expect(BACKGROUND_SYSTEMS).toContain('battle');
    expect(SYSTEM_NAMES.battle).toBe('Field battles');
    expect(new Set(BATTLE_TEXT).size).toBe(BATTLE_TEXT.length);
  });
});
