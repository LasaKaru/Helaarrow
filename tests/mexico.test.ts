import { describe, expect, it } from 'vitest';
import { MEXICO, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight, roadDistance } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS, ALLY_NPCS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { familyFor, FAMILY_TUNING } from '../shared/families';
import { WARLORDS } from '../shared/forts';

describe('the Valley of Mexico (Phase 10, X9, Act XX)', () => {
  const zone = ZONES[ZoneId.Mexico];
  const water = zone.water!;
  const C = CITIES[ZoneId.Mexico];

  it('rings the island city with Lake Texcoco, crossed dry by both causeways', () => {
    setTerrainZone(ZoneId.Mexico);
    expect(terrainHeight(C.x, C.z)).toBeCloseTo(cityHeight(ZoneId.Mexico), 0);
    // Water all round, between the city's edge and the lake's outer shore (away from the causeways).
    for (const a of [3.4, 4.0, 5.2, 0.4, 1.0]) {
      const r = C.r + (MEXICO.lakeIn + MEXICO.lakeOut) / 2;
      const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      if (Math.hypot(x, z) > 430) continue;
      expect(terrainHeight(x, z), `angle ${a}`).toBeLessThan(water.level - 1);
      expect(x).toBeGreaterThan(water.x0);
      expect(x).toBeLessThan(water.x1);
      expect(z).toBeGreaterThan(water.z0);
      expect(z).toBeLessThan(water.z1);
    }
    // The causeways stay dry from the city out to the shore.
    for (const [[ax, az], [bx, bz]] of MEXICO.causeways) {
      for (let t = 0; t <= 1; t += 0.1) expect(terrainHeight(ax + (bx - ax) * t, az + (bz - az) * t)).toBeGreaterThan(water.level + 1);
    }
    // The spawn road reaches the city along a causeway.
    const [[a0, a1], [b0, b1]] = MEXICO.causeways[0];
    expect(roadDistance((a0 + b0) / 2, (a1 + b1) / 2)).toBeLessThan(MEXICO.causewayHalf);
  });

  it('steps the Pyramids of the Sun and the Moon up from the levelled avenue, and levels the ball court', () => {
    setTerrainZone(ZoneId.Mexico);
    const [sx, sz] = MEXICO.sun;
    expect(terrainHeight(sx, sz)).toBeCloseTo(MEXICO.teoBase + MEXICO.sunH, 0);
    expect(terrainHeight(MEXICO.moon[0], MEXICO.moon[1])).toBeCloseTo(MEXICO.teoBase + MEXICO.moonH, 0);
    // Terraces: the height comes in 4 m steps on the way down.
    const hs = [0.3, 0.5, 0.7].map((f) => terrainHeight(sx + MEXICO.sunHalf * f, sz) - MEXICO.teoBase);
    for (const h of hs) expect(Math.abs(h / 4 - Math.round(h / 4))).toBeLessThan(0.3);
    expect(terrainHeight(MEXICO.avenueX, 180)).toBeCloseTo(MEXICO.teoBase, 0);
    expect(terrainHeight(MEXICO.field[0], MEXICO.field[1])).toBeCloseTo(7, 0);
  });

  it('builds Tenochtitlan in the new aztec style and three adobe villages by the roads', () => {
    setTerrainZone(ZoneId.Mexico);
    expect(C.style).toBe('aztec');
    const villages = VILLAGES[ZoneId.Mexico] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['xochimilco', 'coyoacan', 'tepoztlan']);
    for (const v of villages) {
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
      expect(roadDistance(v.x, v.z)).toBeLessThan(v.r);
    }
  });

  it('gives eleven folk eleven missions — Citlali among them — and a canoe race on open water between the causeways', () => {
    setTerrainZone(ZoneId.Mexico);
    const { npcs, missions } = MISSIONS[ZoneId.Mexico];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    expect(ALLY_NPCS).toContain('citlali');
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1])).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level);
    expect(championIn(ZoneId.Mexico)?.id).toBe('ahuizotl');
    expect(familyFor(ZoneId.Mexico)?.trait).toBe('pounce');
    expect(FAMILY_TUNING.pounceMax).toBeGreaterThan(FAMILY_TUNING.pounceMin);
    expect(WARLORDS[ZoneId.Mexico]?.name).toBe('Ocelotl');
  });

  it('tells Act XX in four chapters, ending with Cipactli', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Mexico);
    expect(act.map((c) => c.id)).toEqual(['fifth-sun', 'teotihuacan', 'chinampas', 'cipactli']);
    expect(act.every((c) => c.act === 20)).toBe(true);
    expect(ACTS[20]).toContain('Sun');
    expect(zone.bossName).toContain('Cipactli');
  });
});
