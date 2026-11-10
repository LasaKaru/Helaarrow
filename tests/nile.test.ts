import { describe, expect, it } from 'vitest';
import { NILE, nileRiverX, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight, roadDistance } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS, ALLY_NPCS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { familyFor, FAMILY_TUNING } from '../shared/families';
import { WARLORDS } from '../shared/forts';
import { MILESTONES } from '../shared/levels';
import { ITEMS } from '../shared/items';

describe('the Nile (Phase 10, X9, Act XXII)', () => {
  const zone = ZONES[ZoneId.Nile];
  const water = zone.water!;
  const C = CITIES[ZoneId.Nile];

  it('runs the river north through the zone, with dry sandbar fords, a green floodplain and the desert beyond', () => {
    setTerrainZone(ZoneId.Nile);
    for (const z of [-350, -200, -60, 100, 320]) expect(terrainHeight(nileRiverX(z), z), `z ${z}`).toBeLessThan(water.level - 1);
    for (const fz of NILE.fords) {
      for (let dx = -NILE.riverHalf; dx <= NILE.riverHalf; dx += 5) expect(terrainHeight(nileRiverX(fz) + dx, fz)).toBeGreaterThan(water.level + 1);
      expect(roadDistance(nileRiverX(fz), fz)).toBeLessThan(8);
    }
    expect(terrainHeight(nileRiverX(-300) + 40, -300)).toBeCloseTo(NILE.plainH, 0);
    expect(terrainHeight(nileRiverX(-300) + 200, -300)).toBeGreaterThan(NILE.desertH - 2.5);
    expect(terrainHeight(C.x, C.z)).toBeCloseTo(cityHeight(ZoneId.Nile), 0);
    const [sx, sz] = zone.spawn;
    expect(terrainHeight(sx, sz)).toBeGreaterThan(water.level + 2);
  });

  it('raises the Theban cliffs, cuts the Valley of the Kings into them, and builds the pyramids on the northern desert', () => {
    setTerrainZone(ZoneId.Nile);
    expect(terrainHeight(-260, -120)).toBeGreaterThan(NILE.desertH + NILE.cliffH - 4);
    expect(terrainHeight(NILE.field[0], NILE.field[1])).toBeCloseTo(NILE.desertH, 0);
    expect(terrainHeight(-230, NILE.valleyZ)).toBeLessThan(NILE.desertH + 3);
    for (const [px, pz, , ph] of NILE.pyramids) expect(terrainHeight(px, pz)).toBeCloseTo(NILE.desertH + ph, 0);
    // No cliffs in the north, where the pyramids stand.
    expect(terrainHeight(-260, 320)).toBeLessThan(NILE.desertH + 4);
  });

  it('builds Thebes in the new egyptian style and three adobe villages by the roads', () => {
    setTerrainZone(ZoneId.Nile);
    expect(C.style).toBe('egyptian');
    const villages = VILLAGES[ZoneId.Nile] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['deirmedina', 'edfu', 'komombo']);
    for (const v of villages) {
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
      expect(roadDistance(v.x, v.z)).toBeLessThan(v.r);
    }
  });

  it('gives eleven folk eleven missions — Kiya among them — and a felucca race on the river', () => {
    setTerrainZone(ZoneId.Nile);
    const { npcs, missions } = MISSIONS[ZoneId.Nile];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    expect(ALLY_NPCS).toContain('kiya');
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1]), n.id).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) expect(terrainHeight(x, z)).toBeLessThan(water.level - 1);
    for (const [vk, x, z] of zone.vehicles) if (vk === 'sampan') expect(terrainHeight(x, z), `${x},${z}`).toBeLessThan(water.level);
    expect(championIn(ZoneId.Nile)?.id).toBe('sha');
    expect(familyFor(ZoneId.Nile)?.trait).toBe('gilded');
    expect(FAMILY_TUNING.gilded).toBeLessThan(1);
    expect(WARLORDS[ZoneId.Nile]?.name).toBe('Sennefer');
  });

  it('tells Act XXII in four chapters, ending with Ammit, and reaches the level-95 milestone', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Nile);
    expect(act.map((c) => c.id)).toEqual(['erased-names', 'giza', 'felucca', 'ammit']);
    expect(act.every((c) => c.act === 22)).toBe(true);
    expect(ACTS[22]).toContain('Heart');
    expect(zone.bossName).toContain('Ammit');
    const m = MILESTONES.find((x) => x.level === 95)!;
    expect(m.title).toBe('Keeper of the Two Lands');
    expect(ITEMS[m.item!].set).toBe('thebes');
  });
});
