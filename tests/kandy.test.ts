import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { KANDY, ZoneId, setTerrainZone, terrainHeight, sriPadaPath, CITIES, cityHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { CHAPTERS } from '../shared/story';
import { PeraheraParade, Route } from '../src/world/Perahera';
import { Pilgrimage, SUNRISE_AT } from '../src/game/Pilgrimage';
import { Sky } from '../src/render/Sky';
import { Palette } from '../src/render/Palette';

describe('The Hill Country (I12, I13)', () => {
  it('digs Kandy Lake, levels the temple and raises Sri Pada with a climbing path', () => {
    setTerrainZone(ZoneId.Kandy);
    const w = ZONES[ZoneId.Kandy].water!;
    expect(terrainHeight(KANDY.lake[0], KANDY.lake[1])).toBeLessThan(w.level - 1);
    expect(terrainHeight(KANDY.temple[0], KANDY.temple[1])).toBeCloseTo(9, 0);
    expect(terrainHeight(KANDY.temple[0], KANDY.temple[1])).toBeGreaterThan(w.level + 3);
    // The lake fits inside its water rectangle.
    expect(KANDY.lake[0] - KANDY.lakeA).toBeGreaterThanOrEqual(w.x0);
    expect(KANDY.lake[0] + KANDY.lakeA).toBeLessThanOrEqual(w.x1);
    // The summit is the top of the mountain (no pit), and the pilgrim path climbs all the way.
    const top = terrainHeight(KANDY.peak[0], KANDY.peak[1]);
    expect(top).toBeCloseTo(KANDY.peakTop, 0);
    for (const d of [10, 14, 20, 40]) expect(terrainHeight(KANDY.peak[0] + d, KANDY.peak[1])).toBeLessThan(top + 0.5);
    let last = -Infinity;
    for (let t = 0.2; t <= 1.0001; t += 0.1) {
      const [x, z] = sriPadaPath(t);
      const h = terrainHeight(x, z);
      expect(h).toBeGreaterThan(last);
      last = h;
    }
    expect(terrainHeight(...sriPadaPath(0))).toBeLessThan(40);
    // The Perahera's loop stays on dry ground round the lake.
    for (const [x, z] of KANDY.perahera) expect(terrainHeight(x, z)).toBeGreaterThan(w.level + 3);
    const c = CITIES[ZoneId.Kandy];
    expect(terrainHeight(c.x, c.z)).toBeCloseTo(cityHeight(ZoneId.Kandy), 0);
  });

  it('marches a full instanced Perahera, with the great tusker in its heart', () => {
    setTerrainZone(ZoneId.Kandy);
    const parade = new PeraheraParade();
    const route = new Route(KANDY.perahera, true);
    expect(route.length).toBeGreaterThan(300);
    expect(parade.length).toBeGreaterThan(100);
    expect(parade.greatBack).toBeGreaterThan(parade.length / 2);
    parade.update(0.1, route, parade.greatBack);
    const meshes = parade.group.children as THREE.InstancedMesh[];
    // A few dozen draw calls for the whole procession, every instance placed.
    expect(meshes.length).toBeLessThan(40);
    const people = meshes.find((m) => m.count > 80);
    expect(people).toBeDefined();
    const tuskers = meshes.find((m) => m.geometry.type === 'SphereGeometry' && m.count >= 8 && m.count < 12);
    expect(tuskers).toBeDefined();
    // The great tusker sits at the start of the route, the front ahead of it, everyone on the ground.
    const mx = new THREE.Matrix4(), p = new THREE.Vector3();
    for (const m of meshes) for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mx);
      p.setFromMatrixPosition(mx);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(p.y).toBeGreaterThan(terrainHeight(p.x, p.z) - 1);
    }
    parade.dispose();
  });

  it('brings the sun up out of the clouds when you reach the summit in the dark', () => {
    setTerrainZone(ZoneId.Kandy);
    const sky = new Sky(new Palette());
    const base = sky.sunDirection.clone();
    const pil = new Pilgrimage();
    const [mx, mz] = sriPadaPath(0.5);
    const pos = new THREE.Vector3(mx, 80, mz);
    const input = { zone: ZoneId.Kandy, pos, wantNight: true, dark: 0, sky };
    // The chapter keeps the lantern road dark.
    for (let i = 0; i < 300; i++) pil.update(1 / 30, input);
    expect(pil.night).toBeGreaterThan(0.7);
    // Daylight at the summit does nothing; darkness brings the sunrise.
    pos.set(KANDY.peak[0] + 2, KANDY.peakTop + 1, KANDY.peak[1]);
    let fired = 0;
    for (let i = 0; i < 30; i++) if (pil.update(1 / 30, { ...input, dark: 0.1 })) fired++;
    expect(pil.rising).toBe(false);
    for (let t = 0; t < SUNRISE_AT + 2; t += 1 / 30) if (pil.update(1 / 30, { ...input, dark: 0.8 })) fired++;
    expect(fired).toBe(1);
    expect(pil.rising).toBe(true);
    expect(pil.dawn).toBeGreaterThan(0.8);
    expect(pil.night).toBeLessThan(0.1);
    expect(sky.sunDirection.x).toBeGreaterThan(0.8);
    expect(sky.sunDirection.y).toBeLessThan(0.25);
    // Then the sun goes back to its place, and it cannot fire again without leaving the summit.
    for (let t = 0; t < 120; t += 1 / 10) if (pil.update(1 / 10, { ...input, wantNight: false, dark: 0.8 })) fired++;
    expect(fired).toBe(1);
    expect(pil.rising).toBe(false);
    expect(sky.sunDirection.distanceTo(base)).toBeLessThan(1e-6);
    // Leaving the zone resets everything.
    pil.update(1 / 30, { ...input, zone: ZoneId.Lanka });
    expect(pil.night).toBe(0);
  });

  it('tells Act XI in four chapters with real NPCs and missions', () => {
    const act = CHAPTERS.filter((c) => c.act === 11);
    expect(act.map((c) => c.id)).toEqual(['senkadagala', 'esala', 'sri-pada', 'lamp-eater']);
    const block = MISSIONS[ZoneId.Kandy];
    for (const s of act.flatMap((c) => c.steps)) {
      if (s.goal.kind === 'talk') expect(block.npcs.some((n) => n.id === (s.goal as { npc: string }).npc)).toBe(true);
      if (s.goal.kind === 'mission') expect(block.missions.some((m) => m.id === (s.goal as { id: string }).id)).toBe(true);
    }
    expect(block.missions.find((m) => m.id === 'kd-perahera')!.type).toBe('perahera');
    expect(ZONES[ZoneId.Kandy].vehicles.filter((v) => v[0] === 'oruwa').length).toBe(2);
  });
});
