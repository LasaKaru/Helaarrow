import * as THREE from 'three';
import { terrainHeight, type ZoneId } from '../../../shared/terrain';
import { WHEELS, clayPile, cookSpots } from '../../../shared/crafts';
import { toonUnique } from '../../render/Materials';
import type { ZoneKit } from './kit';

const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

/** Cooking fires and the potter's wheel (F19). Returns where the fires ended up (moved off any building). */
export function buildCrafts(k: ZoneKit, zone: ZoneId): [number, number][] {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  const stone = t(0x8e8a82, 0.3), wood = t(0x6a4a2a, 0.08), iron = t(0x2a2a2a, 0.05), clay = t(0x9a8a7a, 0.15);
  const free = (x: number, z: number): boolean => !k.colliders.pointInside(new THREE.Vector3(x, terrainHeight(x, z) + 1, z)) && k.colliders.query(x, z, 1.4).length === 0;
  const spots = cookSpots(zone).map(([x0, z0]): [number, number] => {
    if (free(x0, z0)) return [x0, z0];
    for (let r = 2; r < 16; r += 2) for (let a = 0; a < 12; a++) {
      const x = x0 + Math.cos((a / 12) * Math.PI * 2) * r, z = z0 + Math.sin((a / 12) * Math.PI * 2) * r;
      if (free(x, z)) return [x, z];
    }
    return [x0, z0];
  });
  for (const [x, z] of spots) {
    const g = terrainHeight(x, z);
    // A ring of stones, a tripod and a pot over embers.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.batch.add(new THREE.DodecahedronGeometry(0.28, 0), stone, x + Math.cos(a) * 0.8, g + 0.15, z + Math.sin(a) * 0.8);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      k.batch.add(CYL, wood, x + Math.cos(a) * 0.55, g + 0.85, z + Math.sin(a) * 0.55, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35, 0.06, 1.8, 0.06);
    }
    k.batch.add(new THREE.SphereGeometry(0.38, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), iron, x, g + 0.75, z);
    k.batch.add(new THREE.ConeGeometry(0.25, 0.5, 6), k.mats.glow, x, g + 0.3, z);
    k.avoid.push([x, z, 2.5]);
  }
  const w = WHEELS[zone];
  if (w) {
    const [x, z] = w.at, g = terrainHeight(x, z);
    k.batch.add(CYL, wood, x, g + 0.35, z, 0, 0, 0, 0.9, 0.7, 0.9);
    k.batch.add(CYL, clay, x, g + 0.75, z, 0, 0, 0, 0.7, 0.1, 0.7);
    k.batch.add(CYL, wood, x - 0.9, g + 0.25, z, 0, 0, 0, 0.5, 0.5, 0.5);
    k.colliders.add({ kind: 'cyl', x, z, r: 0.5, y0: g - 1, y1: g + 0.8 });
    // A little domed kiln behind it, and the clay pile beside.
    k.batch.add(new THREE.SphereGeometry(1.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), t(0xa8603a, 0.15), x, g, z + 3);
    k.colliders.add({ kind: 'cyl', x, z: z + 3, r: 1.4, y0: g - 1, y1: g + 1.3 });
    const [cx, cz] = clayPile(w.at);
    k.batch.add(new THREE.SphereGeometry(0.8, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), clay, cx, terrainHeight(cx, cz) - 0.05, cz, 0, 0, 0, 1.2, 0.6, 1);
    k.avoid.push([x, z, 4]);
  }
  return spots;
}
