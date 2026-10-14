import * as THREE from 'three';
import type { ZoneId } from '../../../shared/terrain';
import { INK_COLORS, shrineCount, shrineSpot, shrineTablet, shrinesIn } from '../../../shared/shrines';
import { toonUnique } from '../../render/Materials';
import type { ZoneKit } from './kit';
import { eaveRoof } from './eastern';
import { plinth } from './plinth';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

/** Puzzle shrines (F17): the stone parts. Glows, flames and swinging bells live in game/Shrines.ts. */
export function buildShrines(k: ZoneKit, zone: ZoneId): void {
  const t = (c: number, b = 0.15): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  const stone = t(0x8e8a82, 0.3), dark = t(0x4a3a2e, 0.08), tile = t(0x3a3f48, 0.15), bronze = k.mats.bronze, red = t(0xb8321e, 0.06);
  for (const s of shrinesIn(zone)) {
    const [x, z] = s.at;
    const top = plinth(k, stone, x, z - 3, 11, 11, 0, 0.4);
    // The little shrine house at the back.
    k.batch.add(BOX, stone, x, top + 0.3, z + 4, 0, 0, 0, 5, 0.6, 4);
    for (const [dx, dz] of [[-2, 2.6], [2, 2.6], [-2, 5.4], [2, 5.4]]) k.batch.add(CYL, red, x + dx, top + 1.9, z + dz, 0, 0, 0, 0.3, 2.6, 0.3);
    k.batch.add(eaveRoof(4.8, 3.6, 1.6, 0.9, 0.5), tile, x, top + 3.2, z + 4);
    k.batch.add(BOX, dark, x, top + 1.4, z + 5.3, 0, 0, 0, 4, 2, 0.2);
    k.colliders.add({ kind: 'box', x, z: z + 4, hx: 2.4, hz: 1.9, yaw: 0, y0: top - 1, y1: top + 3.2 });
    // The tablet with the riddle.
    const [tx, tz] = shrineTablet(s);
    k.batch.add(BOX, stone, tx, top + 1.1, tz, 0, 0, 0, 1.4, 2.2, 0.35);
    k.batch.add(BOX, dark, tx, top + 1.3, tz - 0.19, 0, 0, 0, 1, 1.4, 0.02);
    k.colliders.add({ kind: 'box', x: tx, z: tz, hx: 0.7, hz: 0.2, yaw: 0, y0: top - 1, y1: top + 2.2 });
    for (let i = 0; i < shrineCount(s); i++) {
      const [px, pz] = shrineSpot(s, i);
      if (s.kind === 'bells') {
        // A frame with a bronze bell (or bowl on a stand for the Himalaya).
        for (const d of [-0.9, 0.9]) k.batch.add(CYL, dark, px + d, top + 1.6, pz, 0, 0, 0, 0.14, 3.2, 0.14);
        k.batch.add(BOX, dark, px, top + 3.2, pz, 0, 0, 0, 2.1, 0.18, 0.18);
        k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.75, y0: top + 1.2, y1: top + 2.9 });
      } else if (s.kind === 'braziers') {
        k.batch.add(CYL, stone, px, top + 0.6, pz, 0, 0, 0, 0.5, 1.2, 0.5);
        k.batch.add(new THREE.CylinderGeometry(0.75, 0.45, 0.45, 12), bronze, px, top + 1.4, pz);
        k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.75, y0: top - 1, y1: top + 1.6 });
      } else {
        // A pillar with a band of its ink's colour.
        k.batch.add(CYL, stone, px, top + 1.5, pz, 0, 0, 0, 0.9, 3, 0.9);
        k.batch.add(new THREE.CylinderGeometry(0.47, 0.47, 0.5, 12), t(INK_COLORS[s.inks![i]], 0.04), px, top + 2.4, pz);
        k.colliders.add({ kind: 'cyl', x: px, z: pz, r: 0.45, y0: top - 1, y1: top + 3 });
      }
    }
    k.avoid.push([x, z, 18]);
  }
}
