import { describe, expect, it } from 'vitest';
import { ANATOLIA, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { LIVE_EVENTS } from '../shared/liveEvents';
import { MILESTONES } from '../shared/levels';

describe('Anatolia (Phase 8, Act XVII)', () => {
  const zone = ZONES[ZoneId.Anatolia];
  const water = zone.water!;

  it('sinks Lake Van inside its water, with Akdamar dry in it and the shore dry all round', () => {
    setTerrainZone(ZoneId.Anatolia);
    const [lx, lz] = ANATOLIA.lake;
    expect(lx - ANATOLIA.lakeR).toBeGreaterThan(water.x0);
    expect(lx + ANATOLIA.lakeR).toBeLessThan(water.x1);
    expect(lz - ANATOLIA.lakeR).toBeGreaterThan(water.z0);
    expect(lz + ANATOLIA.lakeR).toBeLessThan(water.z1);
    expect(terrainHeight(lx, lz)).toBeLessThan(water.level - 4);
    expect(terrainHeight(ANATOLIA.akdamar[0], ANATOLIA.akdamar[1])).toBeGreaterThan(water.level + 3);
    for (let a = 0; a < 6.28; a += 0.4) expect(terrainHeight(lx + Math.cos(a) * (ANATOLIA.lakeR + 8), lz + Math.sin(a) * (ANATOLIA.lakeR + 8))).toBeGreaterThan(water.level);
  });

  it('raises Nemrut flat on top, steps Pamukkale, lifts Göbekli Tepe and levels the plain', () => {
    setTerrainZone(ZoneId.Anatolia);
    expect(terrainHeight(ANATOLIA.nemrut[0], ANATOLIA.nemrut[1])).toBeCloseTo(ANATOLIA.nemrutTop, 0);
    expect(terrainHeight(ANATOLIA.nemrut[0] + 10, ANATOLIA.nemrut[1])).toBeCloseTo(ANATOLIA.nemrutTop, 0);
    expect(terrainHeight(ANATOLIA.nemrut[0] + 80, ANATOLIA.nemrut[1])).toBeLessThan(ANATOLIA.nemrutTop - 30);
    const [px, pz] = ANATOLIA.pamukkale;
    expect(terrainHeight(px + 20, pz)).toBeGreaterThan(terrainHeight(px + 40, pz) + 5);
    expect(terrainHeight(ANATOLIA.gobekli[0], ANATOLIA.gobekli[1])).toBeGreaterThan(terrainHeight(ANATOLIA.gobekli[0] + 60, ANATOLIA.gobekli[1]) + ANATOLIA.gobekliH * 0.6);
    expect(terrainHeight(ANATOLIA.field[0], ANATOLIA.field[1])).toBeCloseTo(6, 0);
  });

  it('builds Istanbul in the new ottoman style and three konak villages on dry ground', () => {
    setTerrainZone(ZoneId.Anatolia);
    const c = CITIES[ZoneId.Anatolia];
    expect(c.style).toBe('ottoman');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Anatolia), 0);
    const villages = VILLAGES[ZoneId.Anatolia] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['goreme', 'sirince', 'tatvan']);
    for (const v of villages) {
      expect(v.style).toBe('konak');
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
    }
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives ten folk ten missions: a race round Akdamar, everyone on dry land', () => {
    setTerrainZone(ZoneId.Anatolia);
    const { npcs, missions } = MISSIONS[ZoneId.Anatolia];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) {
      expect(terrainHeight(x, z)).toBeLessThan(water.level);
      expect(Math.hypot(x - ANATOLIA.akdamar[0], z - ANATOLIA.akdamar[1])).toBeGreaterThan(ANATOLIA.akdamarR + 4);
    }
    expect(championIn(ZoneId.Anatolia)?.id).toBe('sahmaran');
  });

  it('tells Act XVII in four chapters, ending with Tepegöz, with the level-75 milestone and Hıdrellez', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Anatolia);
    expect(act.map((c) => c.id)).toEqual(['chimneys', 'nemrut', 'gobekli', 'tepegoz']);
    expect(act.every((c) => c.act === 17)).toBe(true);
    expect(ACTS[17]).toContain('Giant');
    expect(zone.bossName).toContain('Tepegöz');
    expect(MILESTONES.find((m) => m.level === 75)?.title).toBe('Keeper of Anatolia');
    expect(LIVE_EVENTS.find((e) => e.id === 'hidrellez')?.zone).toBe(ZoneId.Anatolia);
  });
});
