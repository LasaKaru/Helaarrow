import { describe, expect, it } from 'vitest';
import { POLAND, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight, roadDistance } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS, ALLY_NPCS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { MILESTONES } from '../shared/levels';
import { familyFor } from '../shared/families';
import { WARLORDS } from '../shared/forts';

describe('Poland (Phase 10, X9, Act XVIII)', () => {
  const zone = ZONES[ZoneId.Poland];
  const water = zone.water!;

  it('sinks Morskie Oko inside its water under the Tatras, with the shore dry all round', () => {
    setTerrainZone(ZoneId.Poland);
    const [lx, lz] = POLAND.lake;
    expect(lx - POLAND.lakeR).toBeGreaterThan(water.x0);
    expect(lx + POLAND.lakeR).toBeLessThan(water.x1);
    expect(lz - POLAND.lakeR).toBeGreaterThan(water.z0);
    expect(lz + POLAND.lakeR).toBeLessThan(water.z1);
    expect(terrainHeight(lx, lz)).toBeLessThan(water.level - 3);
    for (let a = 0; a < 6.28; a += 0.4) expect(terrainHeight(lx + Math.cos(a) * (POLAND.lakeR + 8), lz + Math.sin(a) * (POLAND.lakeR + 8))).toBeGreaterThan(water.level);
  });

  it('raises the Tatras in the north with Rysy highest, flattens Malbork and the mine yard, and levels the meadow', () => {
    setTerrainZone(ZoneId.Poland);
    const lowland = terrainHeight(0, -100);
    expect(terrainHeight(POLAND.rysy[0], POLAND.rysy[1])).toBeGreaterThan(lowland + 60);
    expect(terrainHeight(POLAND.giewont[0], POLAND.giewont[1])).toBeGreaterThan(lowland + 50);
    expect(terrainHeight(POLAND.malbork[0], POLAND.malbork[1])).toBeCloseTo(POLAND.malborkTop, 0);
    expect(terrainHeight(POLAND.malbork[0] + 20, POLAND.malbork[1])).toBeCloseTo(POLAND.malborkTop, 0);
    expect(terrainHeight(POLAND.mine[0], POLAND.mine[1])).toBeCloseTo(7, 0);
    expect(terrainHeight(POLAND.wawel[0], POLAND.wawel[1])).toBeGreaterThan(terrainHeight(POLAND.field[0], POLAND.field[1]) + POLAND.wawelH * 0.6);
    expect(terrainHeight(POLAND.field[0], POLAND.field[1])).toBeCloseTo(5, 0);
    expect(terrainHeight(POLAND.field[0] + 30, POLAND.field[1])).toBeCloseTo(5, 0);
  });

  it('builds Kraków in the new polish style and three chata villages on dry, gentle ground', () => {
    setTerrainZone(ZoneId.Poland);
    const c = CITIES[ZoneId.Poland];
    expect(c.style).toBe('polish');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Poland), 0);
    const villages = VILLAGES[ZoneId.Poland] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['zakopane', 'zalipie', 'kazimierz']);
    for (const v of villages) {
      expect(v.style).toBe('chata');
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
      // Every village sits on a road.
      expect(roadDistance(v.x, v.z)).toBeLessThan(v.r);
    }
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives eleven folk eleven missions — Janosik among them — a race round the lake, everyone on dry land', () => {
    setTerrainZone(ZoneId.Poland);
    const { npcs, missions } = MISSIONS[ZoneId.Poland];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    expect(ALLY_NPCS).toContain('janosik');
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.Poland)?.id).toBe('poludnica');
    expect(familyFor(ZoneId.Poland)?.trait).toBe('twinsoul');
    expect(WARLORDS[ZoneId.Poland]?.name).toBe('Komtur Ulrich');
  });

  it('tells Act XVIII in four chapters, ending with Smok Wawelski, with the level-80 milestone', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Poland);
    expect(act.map((c) => c.id)).toEqual(['hejnal', 'salt', 'tatras', 'smok']);
    expect(act.every((c) => c.act === 18)).toBe(true);
    expect(ACTS[18]).toContain('Dragon');
    expect(zone.bossName).toContain('Smok Wawelski');
    expect(MILESTONES.find((m) => m.level === 80)?.title).toBe('Keeper of Poland');
  });
});
