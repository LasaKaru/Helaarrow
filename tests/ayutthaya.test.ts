import { describe, expect, it } from 'vitest';
import { AYUTTHAYA, CITIES, VILLAGES, ZoneId, cityHeight, setTerrainZone, terrainHeight, roadDistance, ayutthayaShore } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS, ALLY_NPCS } from '../shared/missions';
import { ACTS, CHAPTERS } from '../shared/story';
import { championIn } from '../shared/champions';
import { familyFor, FAMILY_TUNING } from '../shared/families';
import { WARLORDS } from '../shared/forts';
import { MILESTONES } from '../shared/levels';
import { ITEMS } from '../shared/items';

describe('Ayutthaya and Hạ Long Bay (Phase 10, X9, Act XXI)', () => {
  const zone = ZONES[ZoneId.Ayutthaya];
  const water = zone.water!;
  const C = CITIES[ZoneId.Ayutthaya];
  const A = AYUTTHAYA;

  it('rings the island city with its rivers, crossed dry by the east bridge, and brings the Chao Phraya and the canal in', () => {
    setTerrainZone(ZoneId.Ayutthaya);
    expect(terrainHeight(C.x, C.z)).toBeCloseTo(cityHeight(ZoneId.Ayutthaya), 0);
    expect(cityHeight(ZoneId.Ayutthaya)).toBeGreaterThan(water.level + 2);
    for (const a of [0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6]) {
      const r = C.r + (A.riverIn + A.riverOut) / 2;
      expect(terrainHeight(C.x + Math.cos(a) * r, C.z + Math.sin(a) * r), `angle ${a}`).toBeLessThan(water.level - 1);
    }
    for (const [[ax, az], [bx, bz]] of A.bridges) {
      for (let t = 0; t <= 1; t += 0.1) expect(terrainHeight(ax + (bx - ax) * t, az + (bz - az) * t)).toBeGreaterThan(water.level + 1);
      expect(roadDistance((ax + bx) / 2, (az + bz) / 2)).toBeLessThan(A.bridgeHalf);
    }
    for (const [[ax, az], [bx, bz]] of A.channels) expect(terrainHeight((ax + bx) / 2, (az + bz) / 2)).toBeLessThan(water.level - 1);
    const [[cx0, cz0], [cx1, cz1]] = A.canal;
    expect(terrainHeight((cx0 + cx1) / 2, (cz0 + cz1) / 2)).toBeLessThan(water.level - 1);
  });

  it('raises the platform of Wat Phra Si Sanphet, opens the sea of the bay with its stone islands, and leaves the cove dry', () => {
    setTerrainZone(ZoneId.Ayutthaya);
    expect(terrainHeight(A.sanphet[0], A.sanphet[1])).toBeCloseTo(A.sanphetH, 0);
    expect(terrainHeight(ayutthayaShore(-200) + 60, -200)).toBeLessThan(A.seaBed + 1);
    for (const [kx, kz, , kh] of A.karsts) {
      expect(terrainHeight(kx, kz)).toBeGreaterThan(A.seaBed + kh - 3);
      expect(Math.hypot(kx - A.field[0], kz - A.field[1])).toBeGreaterThan(70);
    }
    expect(terrainHeight(A.field[0], A.field[1])).toBeCloseTo(A.fieldH, 0);
    const [[sx0, sz0], [sx1, sz1]] = A.spit;
    for (let t = 0; t <= 1; t += 0.1) expect(terrainHeight(sx0 + (sx1 - sx0) * t, sz0 + (sz1 - sz0) * t)).toBeGreaterThan(water.level + 1.5);
    const [spx, spz] = zone.spawn;
    expect(terrainHeight(spx, spz)).toBeGreaterThan(water.level + 2);
  });

  it('builds Ayutthaya in the new siamese style and three stilt villages by the roads', () => {
    setTerrainZone(ZoneId.Ayutthaya);
    expect(C.style).toBe('siamese');
    const villages = VILLAGES[ZoneId.Ayutthaya] ?? [];
    expect(villages.map((v) => v.key)).toEqual(['bangpain', 'damnoen', 'cuavan']);
    for (const v of villages) {
      expect(terrainHeight(v.x, v.z)).toBeGreaterThan(water.level + 2);
      expect(roadDistance(v.x, v.z)).toBeLessThan(v.r);
    }
  });

  it('gives eleven folk eleven missions — Mai among them — and a boat race on open water among the stone islands', () => {
    setTerrainZone(ZoneId.Ayutthaya);
    const { npcs, missions } = MISSIONS[ZoneId.Ayutthaya];
    expect(npcs.length).toBe(11);
    expect(missions.length).toBe(11);
    expect(ALLY_NPCS).toContain('mai');
    const ids = new Set(missions.map((m) => m.id));
    for (const n of npcs) {
      expect(ids.has(n.mission)).toBe(true);
      expect(terrainHeight(n.pos[0], n.pos[1]), n.id).toBeGreaterThan(water.level + 1);
    }
    const race = missions.find((m) => m.type === 'regatta')!;
    for (const [x, z] of race.points ?? []) {
      expect(terrainHeight(x, z)).toBeLessThan(water.level - 1);
      for (const [kx, kz, kr] of A.karsts) expect(Math.hypot(x - kx, z - kz)).toBeGreaterThan(kr + 8);
    }
    for (const [vk, x, z] of zone.vehicles) if (vk === 'sampan') expect(terrainHeight(x, z), `${x},${z}`).toBeLessThan(water.level);
    expect(championIn(ZoneId.Ayutthaya)?.id).toBe('krahang');
    expect(familyFor(ZoneId.Ayutthaya)?.trait).toBe('veil');
    expect(FAMILY_TUNING.veil).toBeLessThan(1);
    expect(WARLORDS[ZoneId.Ayutthaya]?.name).toBe('Hắc Long');
  });

  it('tells Act XXI in four chapters, ending with Thuồng Luồng, and reaches the level-90 milestone', () => {
    const act = CHAPTERS.filter((c) => c.zone === ZoneId.Ayutthaya);
    expect(act.map((c) => c.id)).toEqual(['rising-river', 'sanphet', 'ha-long', 'thuong-luong']);
    expect(act.every((c) => c.act === 21)).toBe(true);
    expect(ACTS[21]).toContain('Pearl');
    expect(zone.bossName).toContain('Thuồng Luồng');
    const m = MILESTONES.find((x) => x.level === 90)!;
    expect(m.title).toBe('Keeper of the Dragon Bay');
    expect(ITEMS[m.item!].set).toBe('ayutthaya');
  });
});
