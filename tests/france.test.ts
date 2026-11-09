import { describe, expect, it } from 'vitest';
import { FRANCE, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight, roadDistance } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS, ALLY_NPCS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { MILESTONES } from '../shared/levels';
import { familyFor, FAMILY_TUNING } from '../shared/families';
import { WARLORDS } from '../shared/forts';

describe('France (Phase 10, X9, Act XIX)', () => {
  const zone = ZONES[ZoneId.France];
  const water = zone.water!;

  it('floods the bay inside its water and raises the Mount dry out of it', () => {
    setTerrainZone(ZoneId.France);
    const [bx, bz] = FRANCE.bay;
    expect(bx - FRANCE.bayR).toBeGreaterThan(water.x0);
    expect(bx + FRANCE.bayR).toBeLessThan(water.x1);
    expect(bz - FRANCE.bayR).toBeGreaterThan(water.z0);
    expect(bz + FRANCE.bayR).toBeLessThan(water.z1);
    expect(terrainHeight(bx - 40, bz)).toBeLessThan(water.level - 2);
    expect(terrainHeight(FRANCE.mont[0], FRANCE.mont[1])).toBeGreaterThan(water.level + FRANCE.montH * 0.8);
    for (let a = 0; a < 6.28; a += 0.4) expect(terrainHeight(bx + Math.cos(a) * (FRANCE.bayR + 8), bz + Math.sin(a) * (FRANCE.bayR + 8))).toBeGreaterThan(water.level);
  });

  it('levels Chambord, the lavender plateau and the Beast’s clearing, and raises the Gévaudan in the north', () => {
    setTerrainZone(ZoneId.France);
    expect(terrainHeight(FRANCE.chambord[0], FRANCE.chambord[1])).toBeCloseTo(FRANCE.chambordTop, 0);
    expect(terrainHeight(FRANCE.chambord[0] + 25, FRANCE.chambord[1])).toBeCloseTo(FRANCE.chambordTop, 0);
    expect(terrainHeight(FRANCE.lavender[0], FRANCE.lavender[1])).toBeCloseTo(FRANCE.lavenderH, 0);
    expect(terrainHeight(FRANCE.lavender[0] + 40, FRANCE.lavender[1] - 30)).toBeCloseTo(FRANCE.lavenderH, 0);
    expect(terrainHeight(FRANCE.field[0], FRANCE.field[1])).toBeCloseTo(14, 0);
    expect(terrainHeight(0, 400)).toBeGreaterThan(terrainHeight(0, -100) + 15);
  });

  it('builds Paris in the new parisian style and three mas villages on dry, gentle ground by the roads', () => {
    setTerrainZone(ZoneId.France);
    const c = CITIES[ZoneId.France];
    expect(c.style).toBe('parisian');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.France), 0);
    const villages = VILLAGES[ZoneId.France] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['gordes', 'giverny', 'roussillon']);
    for (const v of villages) {
      expect(v.style).toBe('mas');
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
      expect(roadDistance(v.x, v.z)).toBeLessThan(v.r);
    }
  });

  it('gives eleven folk eleven missions — Aurore among them — a race round the Mount that keeps clear of the rock', () => {
    setTerrainZone(ZoneId.France);
    const { npcs, missions } = MISSIONS[ZoneId.France];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    expect(ALLY_NPCS).toContain('aurore');
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) {
      expect(terrainHeight(x, z)).toBeLessThan(water.level);
      expect(Math.hypot(x - FRANCE.mont[0], z - FRANCE.mont[1])).toBeGreaterThan(FRANCE.montR + 4);
    }
    expect(championIn(ZoneId.France)?.id).toBe('tarasque');
    expect(familyFor(ZoneId.France)?.trait).toBe('pack');
    expect(FAMILY_TUNING.packSpeed).toBeGreaterThan(1);
    expect(WARLORDS[ZoneId.France]?.name).toBe('Sire Gaston');
  });

  it('tells Act XIX in four chapters, ending with the Beast, with the level-85 milestone', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.France);
    expect(act.map((c) => c.id)).toEqual(['bells', 'tide', 'lavender', 'beast']);
    expect(act.every((c) => c.act === 19)).toBe(true);
    expect(ACTS[19]).toContain('Beast');
    expect(zone.bossName).toContain('Gévaudan');
    expect(MILESTONES.find((m) => m.level === 85)?.title).toBe('Keeper of France');
  });
});
