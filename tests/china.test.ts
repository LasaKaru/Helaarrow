import { describe, expect, it } from 'vitest';
import { CHINA, CITIES, VILLAGES, ZoneId, chinaRiverX, cityHeight, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';

describe('The Middle Kingdom (Phase 8, Act XIII)', () => {
  const zone = ZONES[ZoneId.China];
  const water = zone.water!;

  it('runs the Li River down the west, below the water line, between karst towers', () => {
    setTerrainZone(ZoneId.China);
    // (The world-edge rim lifts the bed beyond about ±390.)
    for (let z = -380; z <= 380; z += 20) {
      const x = chinaRiverX(z);
      expect(x).toBeGreaterThan(water.x0);
      expect(x).toBeLessThan(water.x1);
      expect(terrainHeight(x, z)).toBeLessThan(water.level - 1);
    }
    // Every karst stands tall out of the plain or the water.
    for (const [x, z, , height] of CHINA.karsts) expect(terrainHeight(x, z)).toBeGreaterThan(height * 0.9);
  });

  it('carves the Buddha cliff, sinks the warriors’ pit and raises the Lishan mound and the Yellow Mountain', () => {
    setTerrainZone(ZoneId.China);
    expect(terrainHeight(CHINA.buddha[0], CHINA.buddha[1])).toBeCloseTo(CHINA.buddhaTop, 0);
    // The pit is sunk below its court.
    const pit = terrainHeight(CHINA.pits[0], CHINA.pits[1]);
    expect(pit).toBeCloseTo(CHINA.pitFloor, 0);
    expect(terrainHeight(CHINA.pits[0] + CHINA.pitW + 4, CHINA.pits[1])).toBeGreaterThan(pit + 3);
    expect(terrainHeight(CHINA.mound[0], CHINA.mound[1])).toBeGreaterThan(CHINA.moundH * 0.9);
    expect(terrainHeight(CHINA.huangshan[0], CHINA.huangshan[1])).toBeCloseTo(CHINA.huangTop, 0);
    // The Warden's court is dry, level ground.
    expect(terrainHeight(CHINA.field[0], CHINA.field[1])).toBeGreaterThan(water.level + 3);
  });

  it('steps the Dragon’s Backbone into rice terraces that fall from the top', () => {
    setTerrainZone(ZoneId.China);
    const hs: number[] = [];
    for (let r = 0; r <= CHINA.terraceR; r += 2) hs.push(terrainHeight(CHINA.terraces[0] - r, CHINA.terraces[1]));
    for (let i = 1; i < hs.length; i++) expect(hs[i]).toBeLessThanOrEqual(hs[i - 1] + 0.05);
    expect(hs[0] - hs[hs.length - 1]).toBeGreaterThan(CHINA.terraceH * 0.8);
    // Steps, not a smooth slope: flat treads with sharp risers between them.
    const drops = hs.slice(1).map((h, i) => hs[i] - h);
    expect(drops.filter((d) => d < 0.15).length).toBeGreaterThan(drops.length / 3);
    expect(Math.max(...drops)).toBeGreaterThan(1);
  });

  it('flattens Chang’an and the three villages on dry ground', () => {
    setTerrainZone(ZoneId.China);
    const c = CITIES[ZoneId.China];
    expect(c.style).toBe('tang');
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.China), 0);
    const villages = VILLAGES[ZoneId.China] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['yangshuo', 'hongcun', 'longji']);
    for (const v of villages) expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
    expect(terrainHeight(zone.spawn[0], zone.spawn[1])).toBeGreaterThan(water.level + 2);
  });

  it('gives ten folk ten missions, every giver standing on dry land', () => {
    setTerrainZone(ZoneId.China);
    const { npcs, missions } = MISSIONS[ZoneId.China];
    expect(npcs.length).toBe(10);
    expect(missions.length).toBe(10);
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    // The dragon boat races on the river itself.
    const race = missions.find((m) => m.type === 'regatta');
    expect(race).toBeDefined();
    for (const [x, z] of race!.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.China)?.id).toBe('stonelion');
  });

  it('tells Act XIII in four chapters, ending with Nian', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.China);
    expect(act.map((c) => c.id)).toEqual(['li-river', 'silent-army', 'cloud-sea', 'nian']);
    expect(act.every((c) => c.act === 13)).toBe(true);
    expect(ACTS[13]).toContain('Middle Kingdom');
    expect(CHAPTERS[CHAPTERS.length - 1].id).toBe('nian');
    expect(zone.bossName).toBe('Nian, the New Year Beast');
  });
});
