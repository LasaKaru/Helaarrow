import * as THREE from 'three';
import { terrainHeight, JOSEON, YAMATO, ANGKOR } from '../../../shared/terrain';
import { toonUniqueClean } from '../../render/Materials';
import { GeoBatch } from '../GeoBatch';
import { TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { eaveRoof } from './eastern';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);

/** Where the river's banks are along a line across it (first dry ground each side of the centre). */
function banks(cx: number, z: number, level: number): [number, number] {
  let l = cx, r = cx;
  while (l > cx - 80 && terrainHeight(l, z) < level - 0.4) l -= 0.5;
  while (r < cx + 80 && terrainHeight(r, z) < level - 0.4) r += 0.5;
  return [l, r];
}

/** A wooden landing stage running from the bank out over the water. */
function pier(k: ZoneKit, wood: THREE.Material, x0: number, x1: number, z: number, deck: number): void {
  const len = Math.abs(x1 - x0), cx = (x0 + x1) / 2;
  k.batch.add(BOX, wood, cx, deck - 0.1, z, 0, 0, 0, len, 0.2, 3);
  for (let d = 0; d <= len; d += 2) for (const s of [-1, 1]) {
    const px = Math.min(x0, x1) + d, g = terrainHeight(px, z + s * 1.3);
    k.batch.add(CYL, wood, px, (deck + g) / 2, z + s * 1.3, 0, 0, 0, 0.22, deck - g + 0.4, 0.22);
  }
  k.colliders.add({ kind: 'box', x: cx, z, hx: len / 2, hz: 1.5, yaw: 0, y0: deck - 1, y1: deck });
}

/**
 * The Han ferry (F10): a raft that poles itself back and forth across the
 * river between two landing stages, carrying whoever stands on it
 * (a moving kit.platform, like the train roofs).
 */
export function buildHanFerry(k: ZoneKit): void {
  const z = 60;
  const level = JOSEON.riverLevel;
  const cx = JOSEON.riverX + JOSEON.riverAmp * Math.sin(z * JOSEON.riverFreq);
  const [l, r] = banks(cx, z, level);
  const wood = k.palette.blend(toonUniqueClean(0x7a5a3a), 0x7a5a3a, 'stone', 0.12);
  const dark = k.palette.blend(toonUniqueClean(0x4a2e1a), 0x4a2e1a, 'stone', 0.08);
  const deck = level + 0.6;
  pier(k, wood, l - 4, l + 5, z, deck);
  pier(k, wood, r - 5, r + 4, z, deck);
  // The raft: planks, a rail, the ferryman's pole and a little straw shelter.
  const b = new GeoBatch();
  b.add(BOX, wood, 0, 0, 0, 0, 0, 0, 6, 0.35, 4);
  for (let i = -2; i <= 2; i++) b.add(BOX, dark, i * 1.2, 0.19, 0, 0, 0, 0, 0.08, 0.04, 4);
  for (const s of [-1, 1]) b.add(BOX, dark, 0, 0.6, s * 1.9, 0, 0, 0, 6, 0.08, 0.08);
  for (const [px, pz] of [[-2.9, -1.9], [2.9, -1.9], [-2.9, 1.9], [2.9, 1.9]]) b.add(CYL, dark, px, 0.4, pz, 0, 0, 0, 0.1, 0.7, 0.1);
  b.add(CYL, wood, 2.4, 2.2, -1.2, 0.35, 0, 0, 0.1, 5, 0.1);
  b.add(eaveRoof(2.2, 1.6, 0.6, 0.3, 0.3, 2), k.palette.blend(toonUniqueClean(0xb8a070), 0xb8a070, 'stone', 0.1), -1.6, 2, 0.6);
  for (const [px, pz] of [[-2.6, -0.1], [-0.6, -0.1], [-2.6, 1.3], [-0.6, 1.3]]) b.add(CYL, dark, px, 1, pz, 0, 0, 0, 0.08, 2, 0.08);
  const raft = b.build(true, true);
  k.group.add(raft);
  const xa = l + 8, xb = r - 8;
  const span = Math.max(1, xb - xa), cross = span / 2.6, wait = 6, period = 2 * (cross + wait);
  const vel = new THREE.Vector3();
  const stateAt = (t: number): { x: number; v: number } => {
    const p = t % period;
    if (p < wait) return { x: xa, v: 0 };
    if (p < wait + cross) { const f = (p - wait) / cross; const e = f * f * (3 - 2 * f); return { x: xa + span * e, v: span * 6 * f * (1 - f) / cross }; }
    if (p < 2 * wait + cross) return { x: xb, v: 0 };
    const f = (p - 2 * wait - cross) / cross; const e = f * f * (3 - 2 * f);
    return { x: xb - span * e, v: -span * 6 * f * (1 - f) / cross };
  };
  k.updaters.push((t) => {
    const s = stateAt(t);
    raft.position.set(s.x, deck - 0.2 + Math.sin(t * 1.3) * 0.05, z);
    vel.set(s.v, 0, 0);
  });
  k.platforms.push((x, pz, y) => {
    const top = raft.position.y + 0.18;
    if (top > y + 0.8 || top < y - 1.5) return null;
    return Math.abs(x - raft.position.x) <= 3 && Math.abs(pz - z) <= 2 ? { top, vel, id: 101 } : null;
  });
  k.avoid.push([l, z, 8], [r, z, 8]);
}

/**
 * A yakatabune pleasure barge (F10) drifting slowly round Yamato's lake
 * under red paper lanterns; step aboard from the Ōmi landing as it passes.
 */
export function buildLakeBarge(k: ZoneKit): void {
  const [cx, cz] = [YAMATO.lake[0] + 5, YAMATO.lake[1] + 5];
  const rx = 50, rz = 24;
  const level = YAMATO.lakeLevel;
  const t = (c: number, bl = 0.1): THREE.MeshToonMaterial => k.palette.blend(toonUniqueClean(c), c, 'stone', bl);
  const wood = t(0x6a4a2a), dark = t(0x2a1e16, 0.05), red = t(0xc8321e, 0.05), tile = t(0x3a3f48, 0.15), paper = t(0xf4ecd8, 0.08);
  const b = new GeoBatch();
  b.add(BOX, wood, 0, 0, 0, 0, 0, 0, 3.6, 0.5, 11);
  b.add(BOX, wood, 0, 0.12, 5.9, -0.3, 0, 0, 2.8, 0.45, 1.2);
  b.add(BOX, dark, 0, 0.27, 0, 0, 0, 0, 3.4, 0.04, 10.6);
  // The cabin: posts, paper screens half open, a curved roof.
  for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) b.add(CYL, dark, s * 1.6, 1.3, i * 1.8, 0, 0, 0, 0.12, 2.1, 0.12);
  for (const s of [-1, 1]) for (const zz of [-3.6, 3.6]) b.add(BOX, paper, s * 1.62, 1.4, zz, 0, 0, 0, 0.05, 1.4, 1.6);
  b.add(eaveRoof(8, 3.4, 0.9, 0.5, 0.25), tile, 0, 2.4, 0, 0, Math.PI / 2, 0);
  // A row of red lanterns along each eave.
  const glow = new THREE.MeshBasicMaterial({ color: 0xf26a3a });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    b.add(new THREE.SphereGeometry(0.2, 8, 6), red, s * 2.1, 2.05, -4.2 + i * 1.7, 0, 0, 0, 1, 1.3, 1);
    b.add(new THREE.SphereGeometry(0.12, 6, 5), glow, s * 2.1, 2.05, -4.2 + i * 1.7);
  }
  const barge = b.build(true, true);
  k.group.add(barge);
  const PERIOD = 150;
  const vel = new THREE.Vector3();
  let yaw = 0;
  k.updaters.push((time) => {
    const a = (time / PERIOD) * TAU;
    const x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
    const w = TAU / PERIOD;
    vel.set(-Math.sin(a) * rx * w, 0, Math.cos(a) * rz * w);
    yaw = Math.atan2(vel.x, vel.z);
    barge.position.set(x, level + 0.15 + Math.sin(time * 0.9) * 0.05, z);
    barge.rotation.y = yaw;
  });
  k.platforms.push((x, z, y) => {
    const top = barge.position.y + 0.3;
    if (top > y + 0.8 || top < y - 1.5) return null;
    const dx = x - barge.position.x, dz = z - barge.position.z;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) <= 1.8 && Math.abs(lz) <= 5.5 ? { top, vel, id: 102 } : null;
  });
}

/**
 * Racing boats for the Khmer Water Festival (F10): long dragon-prowed canoes
 * drawn up along the Tonlé Sap shore, ready for the regatta.
 */
export function buildRaceBoats(k: ZoneKit): void {
  const [lx, lz] = ANGKOR.lake;
  const t = (c: number): THREE.MeshToonMaterial => k.palette.blend(toonUniqueClean(c), c, 'stone', 0.08);
  const hull = [t(0xc8321e), t(0x2a5aa8), t(0xe8b02a)], gold = k.mats.gold;
  for (let i = 0; i < 3; i++) {
    const a = -0.5 + i * 0.22, x = lx + Math.sin(a + Math.PI) * (ANGKOR.lakeA + 4), z = lz + Math.cos(a + Math.PI) * (ANGKOR.lakeB + 4);
    const g = terrainHeight(x, z), yaw = a + Math.PI / 2;
    k.batch.add(BOX, hull[i], x, g + 0.35, z, 0, yaw, 0, 1.1, 0.5, 14);
    k.batch.add(new THREE.ConeGeometry(0.4, 2, 6), gold, x + Math.sin(yaw) * 7.4, g + 1.2, z + Math.cos(yaw) * 7.4, Math.cos(yaw) * 0.9, 0, -Math.sin(yaw) * 0.9);
  }
}
