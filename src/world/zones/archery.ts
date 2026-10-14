import * as THREE from 'three';
import { terrainHeight, type ZoneId } from '../../../shared/terrain';
import { rangesIn, type ArcheryTarget } from '../../../shared/archery';
import { toonUnique } from '../../render/Materials';
import type { ZoneKit } from './kit';
import { eaveRoof, pavilion } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);

/** A target board on its post(s), with a collider so arrows stick in it. */
function target(k: ZoneKit, t: ArcheryTarget, face: THREE.Material, rings: THREE.Material[], post: THREE.Material, round: boolean): void {
  const g = terrainHeight(t.x, t.z), cy = g + t.h;
  const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
  if (round) k.batch.add(new THREE.CylinderGeometry(t.w, t.w, 0.2, 20), face, t.x, cy, t.z, Math.PI / 2, t.yaw, 0);
  else k.batch.add(BOX, face, t.x, cy, t.z, 0, t.yaw, 0, t.w * 2, t.hh * 2, 0.2);
  rings.forEach((m, i) => {
    const r = t.w * (1 - (i + 1) / (rings.length + 1));
    const off = 0.11 + i * 0.01;
    if (round || i > 0) k.batch.add(new THREE.CylinderGeometry(r, r, 0.02, 20), m, t.x + fx * off, cy, t.z + fz * off, Math.PI / 2, t.yaw, 0, 1, 1, t.hh / t.w);
    else k.batch.add(BOX, m, t.x + fx * off, cy, t.z + fz * off, 0, t.yaw, 0, r * 2, r * 2 * (t.hh / t.w), 0.02);
  });
  const legs = t.w > 0.8 ? [-t.w * 0.8, t.w * 0.8] : [0];
  for (const l of legs) {
    const px = t.x + Math.cos(t.yaw) * l - fx * 0.15, pz = t.z - Math.sin(t.yaw) * l - fz * 0.15;
    k.batch.add(CYL, post, px, g + (t.h - t.hh) / 2 + 0.1, pz, 0, 0, 0, 0.14, t.h - t.hh + 0.4, 0.14);
  }
  k.colliders.add({ kind: 'box', x: t.x, z: t.z, hx: t.w, hz: 0.3, yaw: t.yaw, y0: cy - t.hh, y1: cy + t.hh });
}

/** The archery ranges of a zone (F12): yabusame track, gungdo range, Dunu Shilpa targets. */
export function buildArcheryRanges(k: ZoneKit, zone: ZoneId): void {
  const t = (c: number, b = 0.1): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  const wood = t(0x8a6a48), dark = t(0x3a2a1e, 0.06), white = t(0xf4f0e6, 0.08), black = t(0x1e1a18, 0.04), red = t(0xc8321e, 0.05);
  const straw = t(0xd8c088), blue = t(0x2a5aa8, 0.05), yellow = t(0xe8b02a, 0.05);
  for (const r of rangesIn(zone)) {
    if (r.kind === 'yabusame') {
      for (const tg of r.targets) target(k, tg, white, [black, white, black], wood, false);
      // The track: a rope fence on the far side, a low railing on the targets' side, and a start gate.
      for (let x = 58; x <= 214; x += 4) {
        for (const z of [234, 244]) {
          const g = terrainHeight(x, z);
          k.batch.add(CYL, z === 234 ? wood : dark, x, g + 0.55, z, 0, 0, 0, 0.12, 1.1, 0.12);
        }
      }
      for (const z of [234, 244]) for (let x = 58; x < 214; x += 4) {
        const g = (terrainHeight(x, z) + terrainHeight(x + 4, z)) / 2;
        k.batch.add(BOX, z === 234 ? white : dark, x + 2, g + 1.0, z, 0, 0, 0, 4, 0.06, 0.06);
      }
      for (const z of [234, 244]) {
        const g = terrainHeight(62, z);
        k.batch.add(CYL, red, 62, g + 2, z, 0, 0, 0, 0.25, 4, 0.25);
      }
      const gg = terrainHeight(62, 239);
      k.batch.add(BOX, red, 62, gg + 4.1, 239, 0, 0, 0, 0.3, 0.3, 11);
      // The judges' enclosure: striped curtains and a roof.
      const [jx, jz] = r.judge;
      const jg = terrainHeight(jx, jz - 4);
      for (let i = 0; i < 8; i++) k.batch.add(BOX, i % 2 ? white : blue, jx - 3.5 + i, jg + 1, jz - 6, 0, 0, 0, 1, 2, 0.06);
      k.batch.add(eaveRoof(8, 3, 1, 0.6, 0.2, 2), dark, jx, jg + 2.6, jz - 4.5);
      for (const s of [-1, 1]) k.batch.add(CYL, dark, jx + s * 3.8, jg + 1.3, jz - 3, 0, 0, 0, 0.12, 2.6, 0.12);
      k.avoid.push([136, 239, 84], [jx, jz, 8]);
    } else if (r.kind === 'gungdo') {
      // The gwanyeok: a tall board, red above and below, black square in the middle.
      const tg = r.targets[0];
      target(k, tg, white, [black], wood, false);
      const g = terrainHeight(tg.x, tg.z), fx = Math.sin(tg.yaw), fz = Math.cos(tg.yaw);
      for (const s of [-1, 1]) k.batch.add(BOX, red, tg.x + fx * 0.11, g + tg.h + s * tg.hh * 0.85, tg.z + fz * 0.11, 0, tg.yaw, 0, tg.w * 2, tg.hh * 0.3, 0.02);
      // The archers' pavilion (sajeong) on the shooting line.
      const [lx, lz] = r.line!;
      const lg = terrainHeight(lx, lz);
      pavilion(k.batch, { plinth: white, post: red, roof: t(0x3c4046, 0.15), trim: t(0x2f7a5a, 0.06) }, lx, lg, lz + 3, 0, 6, 3.4, 2.8);
      k.colliders.add({ kind: 'box', x: lx, z: lz + 3, hx: 3.8, hz: 2.5, yaw: 0, y0: lg - 1, y1: lg + 0.8 });
      // Flags marking the line, and a flag-bearer's post beside the target.
      for (const s of [-1, 1]) {
        k.batch.add(CYL, dark, lx + s * 5, lg + 1.6, lz, 0, 0, 0, 0.08, 3.2, 0.08);
        k.batch.add(BOX, s > 0 ? red : blue, lx + s * 5 + 0.45, lg + 2.8, lz, 0, 0, 0, 0.9, 0.6, 0.03);
      }
      k.batch.add(CYL, dark, tg.x + 4, g + 2, tg.z, 0, 0, 0, 0.08, 4, 0.08);
      k.batch.add(BOX, yellow, tg.x + 4.5, g + 3.6, tg.z, 0, 0, 0, 1, 0.7, 0.03);
      k.avoid.push([lx, lz - 70, 12], [tg.x, tg.z, 8], [lx, lz, 10]);
    } else {
      // Dunu Shilpa: round straw targets on posts, ringed in red and white.
      for (const tg of r.targets) target(k, tg, straw, [red, white, red], wood, true);
      const [jx, jz] = r.judge;
      const jg = terrainHeight(jx, jz);
      k.batch.add(BOX, wood, jx, jg + 0.4, jz - 2, 0, 0, 0, 4, 0.8, 2);
      for (const s of [-1, 1]) k.batch.add(CYL, dark, jx + s * 1.8, jg + 1.6, jz - 2.8, 0, 0, 0, 0.1, 3.2, 0.1);
      k.batch.add(BOX, t(0xe8902a, 0.05), jx, jg + 3.1, jz - 2.8, 0, 0, 0, 3.8, 0.6, 0.04);
      k.avoid.push([-360, 20, 40]);
    }
  }
}
