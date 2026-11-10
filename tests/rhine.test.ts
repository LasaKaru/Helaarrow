import { describe, expect, it } from 'vitest';
import { CITIES, RHINE, VILLAGES, ZoneId, cityHeight, rhineRiverX, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { LIVE_EVENTS } from '../shared/liveEvents';
import { MILESTONES } from '../shared/levels';

describe('The Rhineland (Phase 8, Act XVI)', () => {
  const zone = ZONES[ZoneId.Rhine];
  const water = zone.water!;

  it('runs the Rhine down the whole land inside its water, with dry banks and the Pfalz island above it', () => {
    setTerrainZone(ZoneId.Rhine);
    for (let z = -380; z <= 380; z += 40) {
      const x = rhineRiverX(z);
      expect(x - RHINE.riverW).toBeGreaterThan(water.x0);
      expect(x + RHINE.riverW).toBeLessThan(water.x1);
      if (Math.hypot(x - RHINE.pfalz[0], z - RHINE.pfalz[1]) > RHINE.pfalzR + 4) expect(terrainHeight(x, z)).toBeLessThan(water.level - 3);
      expect(terrainHeight(x - RHINE.riverW - 14, z)).toBeGreaterThan(water.level);
      expect(terrainHeight(x + RHINE.riverW + 14, z)).toBeGreaterThan(water.level);
    }
    expect(terrainHeight(RHINE.pfalz[0], RHINE.pfalz[1])).toBeGreaterThan(water.level + 1.5);
  });

  it('raises the Lorelei sheer from the bank, the castle hill flat on top, and steps the vineyards', () => {
    setTerrainZone(ZoneId.Rhine);
    expect(terrainHeight(RHINE.lorelei[0], RHINE.lorelei[1])).toBeCloseTo(RHINE.loreleiTop, 0);
    expect(terrainHeight(RHINE.lorelei[0] + 30, RHINE.lorelei[1])).toBeLessThan(RHINE.loreleiTop - 20);
    expect(terrainHeight(RHINE.castle[0], RHINE.castle[1])).toBeCloseTo(RHINE.castleTop, 0);
    expect(terrainHeight(RHINE.castle[0] + 8, RHINE.castle[1])).toBeCloseTo(RHINE.castleTop, 0);
    // The terraces: flat treads, each a step above the next one down the hill.
    const [vx, vz] = RHINE.vines;
    expect(terrainHeight(vx + 20, vz)).toBeGreaterThan(terrainHeight(vx + 50, vz) + 2);
    expect(terrainHeight(RHINE.witch[0], RHINE.witch[1])).toBeCloseTo(12, 0);
    expect(terrainHeight(RHINE.field[0], RHINE.field[1])).toBeCloseTo(4, 0);
  });

  it('builds Cologne in the new rhenish style and three half-timbered villages on dry ground', () => {
    setTerrainZone(ZoneId.Rhine);
    const c = CITIES[ZoneId.Rhine];
    expect(c.style).toBe('rhenish');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Rhine), 0);
    const villages = VILLAGES[ZoneId.Rhine] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['bacharach', 'ruedesheim', 'triberg']);
    for (const v of villages) {
      expect(v.style).toBe('fachwerk');
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
    }
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives ten folk ten missions: a race past the Lorelei, everyone on dry land', () => {
    setTerrainZone(ZoneId.Rhine);
    const { npcs, missions } = MISSIONS[ZoneId.Rhine];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.Rhine)?.id).toBe('erlking');
  });

  it('tells Act XVI in four chapters, ending with the Lorelei, with the level-70 milestone and the Winter Markets', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Rhine);
    expect(act.map((c) => c.id)).toEqual(['toll-castle', 'gingerbread', 'cuckoo', 'lorelei']);
    expect(act.every((c) => c.act === 16)).toBe(true);
    expect(ACTS[16]).toContain('Siren');
    expect(zone.bossName).toContain('Lorelei');
    expect(MILESTONES.find((m) => m.level === 70)?.title).toBe('Keeper of the Rhine');
    expect(LIVE_EVENTS.find((e) => e.id === 'wintermarkets')?.zone).toBe(ZoneId.Rhine);
  });
});
