import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TOWER, floorScore, towerBoons, towerCurses, towerCursesAt, towerFloor } from '../shared/tower';
import { CURSES } from '../shared/modifiers';
import { BOARDS } from '../shared/challenges';
import { Tower, type TowerHost } from '../src/game/Tower';
import { setTerrainZone, ZoneId } from '../shared/terrain';
import type { Yaksha } from '../src/ai/Yaksha';
import { EnemyKind } from '../shared/rules';

describe('Ink Tower (F24)', () => {
  it('shuffles every curse once per week, the same for everyone', () => {
    const a = towerCurses(42);
    expect([...a].sort()).toEqual(CURSES.map((c) => c.id).sort());
    expect(towerCurses(42)).toEqual(a);
    expect(towerCurses(43)).not.toEqual(a);
  });

  it('adds a curse every other floor and a Warden every fifth', () => {
    expect(towerFloor(7, 1).curse).toBeNull();
    expect(towerFloor(7, 2).curse).toBe(towerCurses(7)[0]);
    expect(towerFloor(7, 4).curse).toBe(towerCurses(7)[1]);
    expect(towerFloor(7, 5).warden).not.toBeNull();
    expect(towerFloor(7, 4).warden).toBeNull();
    expect(towerCursesAt(7, 5)).toEqual(towerCurses(7).slice(0, 2));
    expect(towerFloor(7, 40).curse).toBeNull();
    expect(towerFloor(7, 12).grunts).toBeGreaterThan(towerFloor(7, 2).grunts);
  });

  it('offers the same three boons to every climber', () => {
    const a = towerBoons(9, 3, []).map((b) => b.id);
    expect(a).toHaveLength(3);
    expect(towerBoons(9, 3, []).map((b) => b.id)).toEqual(a);
    expect(towerBoons(9, 3, ['volley']).some((b) => b.id === 'volley')).toBe(false);
  });

  it('scores higher, more cursed and faster floors better, within the board limit', () => {
    expect(floorScore(4, [], 30)).toBeGreaterThan(floorScore(2, [], 30));
    expect(floorScore(4, ['iron'], 30)).toBeGreaterThan(floorScore(4, [], 30));
    expect(floorScore(4, [], 20)).toBeGreaterThan(floorScore(4, [], 80));
    let total = 0;
    for (let n = 1; n <= 30; n++) total += floorScore(n, towerCursesAt(1, n), 0);
    expect(total).toBeLessThan(BOARDS['tower-weekly'].max);
  });

  it('climbs: waves, boons, curses and a weekly score', () => {
    setTerrainZone(ZoneId.Margin);
    const pos = new THREE.Vector3(TOWER.at[0], 0, TOWER.at[1]);
    const foes: { alive: boolean; kind: EnemyKind; maxHp: number; hp: number; id: number }[] = [];
    const submitted: number[] = [];
    let offered: ((i: number) => void) | null = null;
    let downed = false;
    const mk = (kind: EnemyKind): Yaksha => {
      const e = { alive: true, kind, maxHp: 100, hp: 100, id: foes.length };
      foes.push(e);
      return e as unknown as Yaksha;
    };
    const host: TowerHost = {
      authority: true,
      zone: () => ZoneId.Margin,
      playerPos: () => pos,
      downed: () => downed,
      heal: () => {},
      clock: () => 1_800_000_000_000,
      spawn: (k) => mk(k),
      spawnWarden: () => mk(EnemyKind.Warden),
      despawn: (e) => { (e as unknown as { alive: boolean }).alive = false; },
      offer: (_c, _t, choices, _m, pick) => { offered = (i) => pick(choices[i]); },
      changed: () => {},
      banner: () => {},
      toast: () => {},
      reward: () => {},
      submit: (_b, s) => submitted.push(s),
      audio: { victory() {}, hurt() {}, horn() {} },
    };
    const t = new Tower(host);
    t.load(ZoneId.Margin);
    const [sx, sz] = Tower.stoneAt();
    pos.set(sx, 0, sz);
    expect(t.interact(false, 'E')).toContain('Ink Tower');
    t.interact(true, 'E');
    expect(t.active).toBe(true);
    for (let floor = 1; floor <= 5; floor++) {
      for (let i = 0; i < 100 && !foes.some((e) => e.alive); i++) t.update(0.1);
      expect(foes.some((e) => e.alive)).toBe(true);
      if (floor === 5) expect(foes.some((e) => e.alive && e.kind === EnemyKind.Warden)).toBe(true);
      for (const e of foes) e.alive = false;
      t.update(0.1);
      expect(offered).not.toBeNull();
      offered!(0);
      offered = null;
    }
    expect(t.boons).toHaveLength(5);
    expect(t.curses).toHaveLength(2);
    downed = true;
    t.update(0.1);
    expect(t.active).toBe(false);
    expect(t.curses).toHaveLength(0);
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toBeGreaterThan(0);
    expect(t.best).toBe(submitted[0]);
  });
});
