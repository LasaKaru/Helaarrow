import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { YALA, ZoneId, setTerrainZone, terrainHeight, yalaCoastX, CITIES, cityHeight, VILLAGES } from '../shared/terrain';
import { ZONES } from '../shared/zones';
import { MISSIONS } from '../shared/missions';
import { CHAPTERS } from '../shared/story';
import { Player } from '../src/player/Player';
import { ColliderGrid } from '../src/world/Colliders';
import type { Action, InputLike } from '../src/core/Input';
import { DEFAULT_LOOK } from '../shared/protocol';
import { Palette } from '../src/render/Palette';

/** A stand-in for the game around one player: terrain ground, the zone's sea, no props. */
function harness(): { player: Player; hold: Set<Action>; press: (a: Action) => void; step: (n: number) => void } {
  const water = ZONES[ZoneId.Yala].water!;
  const noop = new Proxy({}, { get: () => () => undefined });
  const world = {
    colliders: new ColliderGrid(),
    groundAt: (x: number, z: number) => terrainHeight(x, z),
    waterAt: (x: number, z: number) => (x >= water.x0 && x <= water.x1 && z >= water.z0 && z <= water.z1 && terrainHeight(x, z) < water.level - 0.2 ? water.level : null),
    updraftAt: () => 0,
    platformAt: () => null,
    vineAt: () => null,
  };
  const ctx = new Proxy({ scene: new THREE.Scene(), palette: new Palette(), world, effects: noop, audio: noop, shake: () => undefined }, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : noop) });
  const msgs: string[] = [];
  const events = new Proxy({ onMessage: (m: string) => msgs.push(m) }, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => undefined) });
  const player = new Player('p', 'Archer', DEFAULT_LOOK, ctx as never, events as never);
  const hold = new Set<Action>();
  let pressed = new Set<Action>();
  const input: InputLike = { isDown: (a) => hold.has(a) || pressed.has(a), pressed: (a) => pressed.has(a), released: () => false, move: () => ({ x: 0, y: 0 }) };
  const dir = (v: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 => v.set(0, 0, 1);
  const cam = new Proxy({ yaw: 0, pitch: 0, zoom: 0, mode: 'explore', flatForward: dir, forward: dir, camera: new THREE.PerspectiveCamera() } as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : () => undefined), set: (t, k, v) => { t[k] = v; return true; } });
  return {
    player, hold,
    press: (a) => { pressed.add(a); },
    step: (n) => { for (let i = 0; i < n; i++) { player.update(1 / 60, input, cam as never, true); pressed = new Set(); } },
  };
}

describe('The Southern Shore (I14)', () => {
  it('runs a beach down to a reef shelf, a deep wreck basin and Swami Rock out of the sea', () => {
    setTerrainZone(ZoneId.Yala);
    const w = ZONES[ZoneId.Yala].water!;
    for (const z of [-300, 0, 300]) {
      const c = yalaCoastX(z);
      expect(terrainHeight(c - 30, z)).toBeGreaterThan(w.level + 2);
      expect(terrainHeight(c + 30, z)).toBeLessThan(w.level - 3);
    }
    // The coral garden is shallow enough to dive from the shore; the wreck is deep.
    const reef = w.level - terrainHeight(YALA.reef[0], YALA.reef[1]);
    expect(reef).toBeGreaterThan(2.5);
    expect(reef).toBeLessThan(6);
    expect(w.level - terrainHeight(YALA.wreck[0], YALA.wreck[1])).toBeGreaterThan(10);
    // Swami Rock and Sithulpawwa are the tops of their hills (no pits round the levelled summits).
    for (const [p, top] of [[YALA.swami, YALA.swamiTop], [YALA.sithulpawwa, YALA.sithulTop]] as const) {
      expect(terrainHeight(p[0], p[1])).toBeCloseTo(top, 0);
      for (const d of [14, 20, 30]) expect(terrainHeight(p[0] + d, p[1])).toBeLessThan(top + 1);
    }
    // The city and villages stand on dry land.
    expect(terrainHeight(CITIES[ZoneId.Yala].x, CITIES[ZoneId.Yala].z)).toBeCloseTo(cityHeight(ZoneId.Yala), 0);
    for (const v of VILLAGES[ZoneId.Yala]) expect(v.x).toBeLessThan(yalaCoastX(v.z) - v.r - 5);
  });

  it('dives under the water on crouch, comes back up on jump, and runs out of breath', () => {
    setTerrainZone(ZoneId.Yala);
    const { player, hold, press, step } = harness();
    // In the sea over the reef: swimming at the surface.
    player.spawn(YALA.reef[0], YALA.reef[1], 0);
    step(10);
    expect(player.swimming).toBe(true);
    expect(player.underwater).toBe(false);
    // Crouch: under we go, and holding crouch sinks to the bed.
    press('crouch');
    hold.add('crouch');
    step(90);
    expect(player.underwater).toBe(true);
    expect(player.pos.y).toBeLessThan(YALA.waterLevel - 2);
    expect(player.breath).toBeLessThan(1);
    // Jump: back up to the surface, and breath refills there.
    hold.delete('crouch');
    hold.add('jump');
    step(120);
    expect(player.underwater).toBe(false);
    expect(player.swimming).toBe(true);
    hold.delete('jump');
    step(240);
    expect(player.breath).toBeGreaterThan(0.99);
    // Stay down too long: breath runs out and it hurts.
    press('crouch');
    hold.add('crouch');
    const hp = player.health;
    let least = 1;
    for (let i = 0; i < 44; i++) {
      step(60);
      least = Math.min(least, player.breath);
    }
    expect(least).toBeLessThan(0.02);
    expect(player.health).toBeLessThan(hp);
    // Out of breath it is kicked back up to the surface.
    expect(player.underwater).toBe(false);
  });

  it('only dives where the water is deep', () => {
    setTerrainZone(ZoneId.Yala);
    const { player, press, step } = harness();
    // At the water's edge the sea is only waist deep: crouch does nothing.
    const z = 0, x = yalaCoastX(z) + 6;
    player.spawn(x, z, 0);
    step(10);
    press('crouch');
    step(10);
    expect(player.underwater).toBe(false);
  });

  it('tells Act XII with real NPCs and missions, and sets relics on the seabed', () => {
    const act = CHAPTERS.filter((c) => c.act === 12);
    expect(act.map((c) => c.id)).toEqual(['leopard-country', 'dry-waterholes', 'coral-garden', 'salt-witch']);
    const block = MISSIONS[ZoneId.Yala];
    for (const s of act.flatMap((c) => c.steps)) {
      if (s.goal.kind === 'talk') expect(block.npcs.some((n) => n.id === (s.goal as { npc: string }).npc)).toBe(true);
      if (s.goal.kind === 'mission') expect(block.missions.some((m) => m.id === (s.goal as { id: string }).id)).toBe(true);
    }
    // The pearl and wreck hunts lie under the sea; the safari photographs a leopard.
    setTerrainZone(ZoneId.Yala);
    for (const id of ['yl-pearls', 'yl-wreck']) {
      const m = block.missions.find((mm) => mm.id === id)!;
      expect(terrainHeight(m.points[0][0], m.points[0][1])).toBeLessThan(YALA.waterLevel - 2.5);
    }
    expect(block.missions.find((m) => m.id === 'yl-safari')!.shots!.some((s) => s.animal === 'leopard')).toBe(true);
    // The regatta course stays in the sea.
    const race = block.missions.find((m) => m.id === 'yl-regatta')!;
    for (const [x, z] of race.points) expect(terrainHeight(x, z)).toBeLessThan(YALA.waterLevel - 1);
  });
});
