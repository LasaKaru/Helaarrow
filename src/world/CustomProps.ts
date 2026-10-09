import * as THREE from 'three';
import { PROPS, type MapProp } from '../../shared/maps';
import { terrainHeight } from '../../shared/terrain';
import { GeoBatch } from './GeoBatch';
import type { ColliderGrid, Collider } from './Colliders';
import type { ZoneMaterials } from './zones/kit';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const cone = new THREE.ConeGeometry(0.5, 1, 9);
const ico = new THREE.IcosahedronGeometry(0.5, 1);
const sphere = new THREE.SphereGeometry(0.5, 10, 8);

/**
 * Builds placed map props (README §17) in the ink style from the zone's
 * shared materials, merged into a few draw calls, with colliders so they
 * can be climbed, vaulted and fought around.
 */
export function buildProps(props: readonly MapProp[], mats: ZoneMaterials, colliders: ColliderGrid | null): { group: THREE.Group; colliders: Collider[] } {
  const batch = new GeoBatch();
  const out: Collider[] = [];
  const m = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of props) {
    const def = PROPS.find((d) => d.type === p.type);
    if (!def) continue;
    const s = p.scale;
    const y = terrainHeight(p.x, p.z);
    m.compose(new THREE.Vector3(p.x, y, p.z), q.setFromAxisAngle(up, p.rot), new THREE.Vector3(s, s, s));
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, py: number, z: number, sx: number, sy: number, sz: number, ry = 0): void => {
      local.compose(new THREE.Vector3(x, py, z), new THREE.Quaternion().setFromAxisAngle(up, ry), new THREE.Vector3(sx, sy, sz));
      batch.addMatrix(geo, mat, new THREE.Matrix4().multiplyMatrices(m, local));
    };
    const boxCol = (hx: number, hz: number, y0: number, y1: number, ox = 0, oz = 0): void => {
      const c = Math.cos(p.rot), sn = Math.sin(p.rot);
      out.push({ kind: 'box', x: p.x + (ox * c + oz * sn) * s, z: p.z + (-ox * sn + oz * c) * s, hx: hx * s, hz: hz * s, yaw: p.rot, y0: y + y0 * s - 1, y1: y + y1 * s });
    };
    const cylCol = (r: number, h: number): void => {
      out.push({ kind: 'cyl', x: p.x, z: p.z, r: r * s, y0: y - 1, y1: y + h * s });
    };
    switch (p.type) {
      case 'block':
        part(box, mats.stone, 0, 1, 0, 3, 2, 3);
        part(box, mats.stoneDark, 0, 2.05, 0, 3.1, 0.12, 3.1);
        boxCol(1.5, 1.5, 0, 2);
        break;
      case 'pillar':
        part(cyl, mats.marble, 0, 3, 0, 1.2, 6, 1.2);
        part(box, mats.stone, 0, 0.2, 0, 1.6, 0.4, 1.6);
        part(box, mats.stone, 0, 6.1, 0, 1.6, 0.3, 1.6);
        cylCol(0.7, 6.25);
        break;
      case 'wall':
        part(box, mats.stone, 0, 2, 0, 8, 4, 1);
        part(box, mats.stoneDark, -2.5, 4.3, 0, 2.4, 0.6, 1.05);
        part(box, mats.stoneDark, 2.2, 4.15, 0, 1.6, 0.3, 1.05);
        boxCol(4, 0.5, 0, 4);
        break;
      case 'steps':
        for (let k = 0; k < 4; k++) {
          part(box, mats.sandstone, 0, 0.25 + k * 0.5, -1.5 + k, 4, 0.5 + k * 1.0, 1, 0);
          boxCol(2, 0.5, 0, 0.5 * (k + 1), 0, -1.5 + k);
        }
        break;
      case 'rock':
        part(ico, mats.rock, 0, 1.2, 0, 4, 2.6, 3.6, 0.4);
        cylCol(1.9, 2.4);
        break;
      case 'tree':
        part(cyl, mats.wood, 0, 2, 0, 0.6, 4, 0.6);
        part(sphere, mats.foliage, 0, 5, 0, 4.2, 3.4, 4.2);
        part(sphere, mats.foliageDark, 0.8, 4.2, 0.5, 2.6, 2.2, 2.6);
        cylCol(0.4, 7);
        break;
      case 'palm':
        part(cyl, mats.wood, 0, 3.6, 0, 0.45, 7.2, 0.45);
        for (let k = 0; k < 6; k++) part(box, mats.foliage, Math.cos((k / 6) * Math.PI * 2) * 1.4, 7.1, Math.sin((k / 6) * Math.PI * 2) * 1.4, 2.8, 0.1, 0.7, -(k / 6) * Math.PI * 2);
        cylCol(0.3, 7.5);
        break;
      case 'arch':
        part(box, mats.sandstone, -2.4, 2.5, 0, 1.2, 5, 1.4);
        part(box, mats.sandstone, 2.4, 2.5, 0, 1.2, 5, 1.4);
        part(box, mats.sandstone, 0, 5.5, 0, 6.2, 1, 1.4);
        boxCol(0.6, 0.7, 0, 5, -2.4, 0);
        boxCol(0.6, 0.7, 0, 5, 2.4, 0);
        boxCol(3.1, 0.7, 5, 6, 0, 0);
        break;
      case 'tower':
        part(box, mats.wood, 0, 6, 0, 3.2, 12, 3.2);
        part(box, mats.roof, 0, 12.3, 0, 4.4, 0.6, 4.4);
        part(cone, mats.roof, 0, 13.6, 0, 5, 2.2, 5);
        boxCol(1.6, 1.6, 0, 12.6);
        break;
      case 'platform':
        for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) part(box, mats.wood, lx, 1.4, lz, 0.5, 2.8, 0.5);
        part(box, mats.wood, 0, 2.9, 0, 6, 0.3, 6);
        boxCol(3, 3, 2.7, 3.05);
        break;
      case 'lantern':
        part(cyl, mats.wood, 0, 1.5, 0, 0.18, 3, 0.18);
        part(box, mats.glow, 0, 3.1, 0, 0.5, 0.6, 0.5);
        cylCol(0.2, 3);
        break;
      case 'crate':
        part(box, mats.wood, 0, 0.7, 0, 1.4, 1.4, 1.4);
        part(box, mats.ink, 0, 0.7, 0, 1.45, 0.15, 1.45);
        boxCol(0.7, 0.7, 0, 1.4);
        break;
    }
  }
  if (colliders) for (const c of out) colliders.add(c);
  const group = batch.build(true, true);
  group.name = 'custom-props';
  return { group, colliders: out };
}
