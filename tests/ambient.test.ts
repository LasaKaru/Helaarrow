import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Ambient } from '../src/world/Ambient';
import { ROAD_HALF_WIDTH, ZoneId, roadDistance, setTerrainZone, terrainHeight } from '../shared/terrain';
import { ZONES } from '../shared/zones';

/** The ambient dressing for a land, with water taken from the zone's own lake or river. */
function build(zone: ZoneId) {
  setTerrainZone(zone);
  const w = ZONES[zone].water;
  const waterAt = (x: number, z: number): number | null => (w && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && terrainHeight(x, z) < w.level ? w.level : null);
  const colliders: unknown[] = [];
  const amb = new Ambient(zone, { waterAt, blocked: () => false, avoid: [], addCollider: (c) => colliders.push(c) });
  return { amb, waterAt, colliders };
}

/** Every placed instance of the dressing (not the lily pads, which float). */
function spots(amb: Ambient): { name: number; x: number; z: number }[] {
  const out: { name: number; x: number; z: number }[] = [];
  const m = new THREE.Matrix4();
  amb.group.children.forEach((o, k) => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh || im.count === 0 || !(im.material as THREE.MeshToonMaterial).isMeshToonMaterial) return;
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, m);
      out.push({ name: k, x: m.elements[12], z: m.elements[14] });
    }
  });
  return out;
}

describe('ambient detail (V7)', () => {
  it('dresses a green land with logs, stumps, mushrooms, ferns and boulders, and its shore with reeds and lily pads', () => {
    const { amb, colliders } = build(ZoneId.Yamato);
    const p = amb.placed;
    for (const k of ['log', 'stump', 'mushrooms', 'fern', 'boulders']) expect(p[k], k).toBeGreaterThan(10);
    expect(p.reeds).toBeGreaterThan(20);
    expect(p.lily).toBeGreaterThan(10);
    expect(p.rocks ?? 0).toBe(0);
    // Boulders are solid; the small things you walk through.
    expect(colliders.length).toBe(p.boulders);
  });

  it('keeps off the roads, and out of deep water except the reeds at the edge', () => {
    const { amb, waterAt } = build(ZoneId.Yamato);
    const all = spots(amb);
    expect(all.length).toBeGreaterThan(200);
    for (const s of all) {
      const lv = waterAt(s.x, s.z);
      const deep = lv !== null ? lv - terrainHeight(s.x, s.z) : 0;
      expect(deep).toBeLessThan(0.9);
      if (lv === null) expect(roadDistance(s.x, s.z)).toBeGreaterThan(ROAD_HALF_WIDTH);
    }
  });

  it('gives dry lands bleached rocks and scrub instead, and leaves the Margin bare', () => {
    const nile = build(ZoneId.Nile).amb.placed;
    expect(nile.rocks).toBeGreaterThan(10);
    expect(nile.scrub).toBeGreaterThan(10);
    expect(nile.fern ?? 0).toBe(0);
    expect(Object.keys(build(ZoneId.Margin).amb.placed)).toEqual([]);
  });

  it('flies butterflies by day near the camera, fireflies at night, and hides lily pads under ice', () => {
    const { amb } = build(ZoneId.Yamato);
    const cam = new THREE.Vector3(-60, 10, 40);
    amb.update(10, 1 / 60, cam, 0, 0, false, 0);
    expect(amb.group.children.some((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial && (o as THREE.InstancedMesh).count > 0)).toBe(true);
    const glow = amb.group.children.find((o) => (o as THREE.Points).isPoints)!;
    expect(glow.visible).toBe(false);
    amb.update(11, 1 / 60, cam, 1, 0, true, 0.4);
    expect(glow.visible).toBe(true);
    expect(amb.pads.visible).toBe(false);
    expect(amb.pads.position.y).toBe(0.4);
  });
});
