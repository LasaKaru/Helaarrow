import { describe, expect, it } from 'vitest';
import { CITIES, RUS, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { LIVE_EVENTS } from '../shared/liveEvents';

describe('The Birch Kingdom (Phase 8, Act XIV)', () => {
  const zone = ZONES[ZoneId.Rus];
  const water = zone.water!;

  it('sinks Lake Svetloyar inside its water, with Kizhi dry in the middle and Kitezh on the bed', () => {
    setTerrainZone(ZoneId.Rus);
    const [lx, lz] = RUS.lake;
    expect(lx - RUS.lakeR).toBeGreaterThan(water.x0);
    expect(lx + RUS.lakeR).toBeLessThan(water.x1);
    expect(lz - RUS.lakeR).toBeGreaterThan(water.z0);
    expect(lz + RUS.lakeR).toBeLessThan(water.z1);
    expect(terrainHeight(lx, lz)).toBeLessThan(water.level - 4);
    expect(terrainHeight(RUS.kitezh[0], RUS.kitezh[1])).toBeLessThan(water.level - 4);
    expect(terrainHeight(RUS.kizhi[0], RUS.kizhi[1])).toBeGreaterThan(water.level + 2);
    // The shore beyond the lake stays dry, and the ferry jetty runs from dry land out over the water.
    for (let a = 0; a < 6.28; a += 0.4) expect(terrainHeight(lx + Math.cos(a) * (RUS.lakeR + 8), lz + Math.sin(a) * (RUS.lakeR + 8))).toBeGreaterThan(water.level);
    expect(terrainHeight(RUS.jetty[0], RUS.jetty[1])).toBeGreaterThan(water.level);
    expect(terrainHeight(RUS.jetty[0] - 20, RUS.jetty[1])).toBeLessThan(water.level + 0.5);
  });

  it('raises Koschei’s crag flat on top, the hill of Buyan, and levels the clearing and the court', () => {
    setTerrainZone(ZoneId.Rus);
    expect(terrainHeight(RUS.tower[0], RUS.tower[1])).toBeCloseTo(RUS.towerTop, 0);
    expect(terrainHeight(RUS.tower[0] + 30, RUS.tower[1])).toBeLessThan(RUS.towerTop - 10);
    expect(terrainHeight(RUS.oak[0], RUS.oak[1])).toBeGreaterThan(terrainHeight(RUS.oak[0] + 90, RUS.oak[1]) + RUS.oakH * 0.7);
    expect(terrainHeight(RUS.hut[0], RUS.hut[1])).toBeCloseTo(6, 0);
    expect(terrainHeight(RUS.hut[0] + RUS.hutR * 0.8, RUS.hut[1])).toBeCloseTo(6, 0);
    expect(terrainHeight(RUS.field[0], RUS.field[1])).toBeCloseTo(5, 0);
  });

  it('builds Novgorod in the new terem style and three izba villages on dry ground', () => {
    setTerrainZone(ZoneId.Rus);
    const c = CITIES[ZoneId.Rus];
    expect(c.style).toBe('terem');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Rus), 0);
    const villages = VILLAGES[ZoneId.Rus] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['suzdal', 'mstyora', 'vladimirskoye']);
    for (const v of villages) {
      expect(v.style).toBe('izba');
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
    }
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives ten folk ten missions: bells to dive for, a race on the lake, everyone on dry land', () => {
    setTerrainZone(ZoneId.Rus);
    const { npcs, missions } = MISSIONS[ZoneId.Rus];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const bells = missions.find((m) => m.id === 'ru-bells')!;
    expect(terrainHeight(bells.points![0][0], bells.points![0][1])).toBeLessThan(water.level - 3);
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.Rus)?.id).toBe('leshy');
  });

  it('tells Act XIV in four chapters, ending with Koschei, and gives Maslenitsa and Kupala a home', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Rus);
    expect(act.map((c) => c.id)).toEqual(['birch-woods', 'baba-yaga', 'kitezh', 'koschei']);
    expect(act.every((c) => c.act === 14)).toBe(true);
    expect(ACTS[14]).toContain('Deathless');
    expect(zone.bossName).toBe('Koschei the Deathless');
    for (const id of ['maslenitsa', 'kupala']) expect(LIVE_EVENTS.find((e) => e.id === id)?.zone).toBe(ZoneId.Rus);
  });
});
