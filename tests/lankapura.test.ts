import { describe, expect, it } from 'vitest';
import { LANKAPURA, ZoneId, setTerrainZone, terrainHeight, lankapuraRiverX, CITIES, cityHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { CHAPTERS } from '../shared/story';
import { Vehicle } from '../src/vehicles/Vehicle';
import { flies } from '../src/vehicles/VehicleModels';
import { ColliderGrid } from '../src/world/Colliders';

const L = LANKAPURA;

describe('Ravana’s Kingdom (I11)', () => {
  it('raises the highlands behind the falls and levels the landmarks', () => {
    setTerrainZone(ZoneId.Lankapura);
    // The escarpment: high plateau to the west of the falls, valley floor to the east.
    expect(terrainHeight(L.cliffX - 40, -100) - terrainHeight(L.cliffX + 20, -100)).toBeGreaterThan(20);
    // Water in the pool and down the river; dry land on the palace top, at Weragantota and on Ussangoda.
    const w = ZONES[ZoneId.Lankapura].water!;
    expect(terrainHeight(L.pool[0], L.pool[1])).toBeLessThan(w.level - 1);
    expect(terrainHeight(lankapuraRiverX(-200), -200)).toBeLessThan(w.level - 1);
    expect(terrainHeight(L.palace[0], L.palace[1])).toBeCloseTo(L.palaceTop, 0);
    expect(terrainHeight(L.palace[0] + 20, L.palace[1])).toBeCloseTo(L.palaceTop, 0);
    expect(terrainHeight(L.weragantota[0] + 10, L.weragantota[1])).toBeCloseTo(6, 0);
    expect(terrainHeight(L.ussangoda[0], L.ussangoda[1])).toBeGreaterThan(30);
    expect(terrainHeight(L.cave[0], L.cave[1])).toBeCloseTo(L.caveFloor, 0);
    // The city sits on its plateau, clear of the river.
    const c = CITIES[ZoneId.Lankapura];
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Lankapura), 0);
    expect(c.x - c.r).toBeGreaterThan(w.x1);
  });

  it('parks the Dandu Monara at Weragantota and flies a sky race with it', () => {
    expect(ZONES[ZoneId.Lankapura].vehicles.filter((v) => v[0] === 'monara').length).toBeGreaterThanOrEqual(1);
    expect(flies('monara') && flies('balloon') && !flies('jeep')).toBe(true);
    const race = MISSIONS[ZoneId.Lankapura].missions.find((m) => m.type === 'skyrace')!;
    expect(race).toBeDefined();
    expect(race.heights!.length).toBe(race.points.length);
    expect(Math.min(...race.heights!)).toBeGreaterThanOrEqual(8);
  });

  it('climbs on the jump key, glides with speed, sinks when slow and lands', () => {
    setTerrainZone(ZoneId.Lankapura);
    const grid = new ColliderGrid();
    const [x, z] = L.weragantota;
    const v = new Vehicle(1, 'monara', x, z, 0);
    const ground = (): number => terrainHeight(v.pos.x, v.pos.z) + v.spec.rideHeight;
    for (let i = 0; i < 180; i++) v.update(1 / 60, { throttle: 1, steer: 0, handbrake: true, boost: false }, grid);
    expect(v.airborne).toBe(true);
    const high = v.pos.y - ground();
    expect(high).toBeGreaterThan(8);
    // Full speed ahead with no climb: it holds most of its height.
    for (let i = 0; i < 120; i++) v.update(1 / 60, { throttle: 1, steer: 0, handbrake: false, boost: false }, grid);
    expect(v.forwardSpeed).toBeGreaterThan(14);
    expect(v.pos.y - ground()).toBeGreaterThan(high - 6);
    // Brake in the air: it slows and settles to the ground.
    for (let i = 0; i < 900 && v.airborne; i++) v.update(1 / 60, { throttle: -1, steer: 0, handbrake: false, boost: false }, grid);
    expect(v.airborne).toBe(false);
    for (let i = 0; i < 60; i++) v.update(1 / 60, null, grid);
    expect(v.pos.y).toBeCloseTo(ground(), 1);
    v.dispose();
  });

  it('tells Act X in four chapters that end with the Ten-Faced Shadow', () => {
    const act = CHAPTERS.filter((c) => c.act === 10);
    expect(act.map((c) => c.id)).toEqual(['ravana-falls', 'peacock-chariot', 'grove-of-sorrow', 'ten-faces']);
    expect(new Set(act.map((c) => c.zone))).toEqual(new Set([ZoneId.Lankapura]));
    expect(act[3].steps.some((s) => s.goal.kind === 'warden')).toBe(true);
    // Every talk step names a real mission giver in the land; every mission step a real mission.
    const block = MISSIONS[ZoneId.Lankapura];
    for (const s of act.flatMap((c) => c.steps)) {
      if (s.goal.kind === 'talk') expect(block.npcs.some((n) => n.id === (s.goal as { npc: string }).npc)).toBe(true);
      if (s.goal.kind === 'mission') expect(block.missions.some((m) => m.id === (s.goal as { id: string }).id)).toBe(true);
    }
  });
});
