import { describe, expect, it } from 'vitest';
import { AMAZON, CITIES, VILLAGES, ZoneId, amazonRiverZ, cityHeight, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { LIVE_EVENTS } from '../shared/liveEvents';

describe('The Green Sea (Phase 8, Act XV)', () => {
  const zone = ZONES[ZoneId.Amazon];
  const water = zone.water!;

  it('cuts the river across the whole land inside its water, with dry banks on both sides', () => {
    setTerrainZone(ZoneId.Amazon);
    for (let x = -380; x <= 380; x += 40) {
      const z = amazonRiverZ(x);
      expect(z - AMAZON.riverW).toBeGreaterThan(water.z0);
      expect(z + AMAZON.riverW).toBeLessThan(water.z1);
      expect(terrainHeight(x, z)).toBeLessThan(water.level - 3);
      expect(terrainHeight(x, z - AMAZON.riverW - 14)).toBeGreaterThan(water.level);
      // (the north bank opens into the lily lagoon at its east end)
      if (Math.hypot(x - AMAZON.lagoon[0], z + AMAZON.riverW + 14 - AMAZON.lagoon[1]) > AMAZON.lagoonR + 8) expect(terrainHeight(x, z + AMAZON.riverW + 14)).toBeGreaterThan(water.level);
    }
    // The lily lagoon is a shallow pool, also inside the water.
    expect(terrainHeight(AMAZON.lagoon[0], AMAZON.lagoon[1])).toBeLessThan(water.level - 1);
    expect(AMAZON.lagoon[1] + AMAZON.lagoonR).toBeLessThan(water.z1);
  });

  it('raises the tepui sheer and flat-topped, the Marajoara mound, and levels the beach', () => {
    setTerrainZone(ZoneId.Amazon);
    expect(terrainHeight(AMAZON.tepui[0], AMAZON.tepui[1])).toBeCloseTo(AMAZON.tepuiTop, 0);
    expect(terrainHeight(AMAZON.tepui[0] + AMAZON.tepuiR * 0.6, AMAZON.tepui[1])).toBeCloseTo(AMAZON.tepuiTop, 0);
    expect(terrainHeight(AMAZON.tepui[0] + AMAZON.tepuiR + 20, AMAZON.tepui[1])).toBeLessThan(AMAZON.tepuiTop - 40);
    expect(terrainHeight(AMAZON.mound[0], AMAZON.mound[1])).toBeGreaterThan(terrainHeight(AMAZON.mound[0] + 40, AMAZON.mound[1]) + AMAZON.moundH * 0.6);
    expect(terrainHeight(AMAZON.field[0], AMAZON.field[1])).toBeGreaterThan(water.level + 2);
  });

  it('builds Manaus in the new belle-époque style and three villages on dry ground', () => {
    setTerrainZone(ZoneId.Amazon);
    const c = CITIES[ZoneId.Amazon];
    expect(c.style).toBe('belle');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Amazon), 0);
    const villages = VILLAGES[ZoneId.Amazon] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['parintins', 'novoairao', 'tefe']);
    for (const v of villages) expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives ten folk ten missions: a canoe race on the river, everyone on dry land', () => {
    setTerrainZone(ZoneId.Amazon);
    const { npcs, missions } = MISSIONS[ZoneId.Amazon];
    expect(npcs.length).toBe(10);
    expect(missions.length).toBe(10);
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.Amazon)?.id).toBe('mapinguari');
  });

  it('tells Act XV in four chapters, ending with Boiúna, and gives the Festa Junina a home', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Amazon);
    expect(act.map((c) => c.id)).toEqual(['two-rivers', 'kapok', 'tepui', 'boiuna']);
    expect(act.every((c) => c.act === 15)).toBe(true);
    expect(ACTS[15]).toContain('Serpent');
    expect(zone.bossName).toContain('Boiúna');
    expect(LIVE_EVENTS.find((e) => e.id === 'festajunina')?.zone).toBe(ZoneId.Amazon);
  });
});
