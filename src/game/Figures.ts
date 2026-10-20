import * as THREE from 'three';
import { toonUnique } from '../render/Materials';
import type { PlayerLook } from '../../shared/protocol';

/** The parts of a background figure, each one InstancedMesh for the whole batch. */
const PARTS = ['torso', 'lower', 'legL', 'legR', 'armL', 'armR', 'head', 'hair'] as const;
type Part = (typeof PARTS)[number];

function partGeometry(p: Part): THREE.BufferGeometry {
  switch (p) {
    case 'torso': return new THREE.CylinderGeometry(0.2, 0.16, 0.58, 8).translate(0, 1.15, 0);
    case 'lower': return new THREE.CylinderGeometry(0.19, 0.29, 0.5, 8).translate(0, -0.25, 0);
    case 'legL': case 'legR': return new THREE.CylinderGeometry(0.068, 0.055, 0.84, 6).translate(0, -0.42, 0);
    case 'armL': case 'armR': return new THREE.CylinderGeometry(0.05, 0.042, 0.6, 6).translate(0, -0.3, 0);
    case 'head': return new THREE.SphereGeometry(0.115, 10, 8).translate(0, 1.6, 0);
    case 'hair': return new THREE.SphereGeometry(0.125, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 0.95, 1.06).translate(0, 1.63, -0.015);
  }
}

/** Lower-body shape for a look: skirt, robe or trousers. */
export function lowerShape(look: PlayerLook): 0 | 1 | 2 {
  return look.outfit === 'robe' ? 1 : look.outfit === 'pants' ? 2 : 0;
}

export interface FigurePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  lower: 0 | 1 | 2;
  /** Limb swing (radians) for walking. */
  swing: number;
  /** One arm up, waving (haggling at a stall, hailing). */
  wave?: boolean;
  /** Seated (a rider or a cart driver): legs forward, arms holding reins. */
  seat?: boolean;
  /** Animation clock for waving. */
  t?: number;
  /** Stoop forward from the hips (radians): planting a paddy, scrubbing laundry. */
  bend?: number;
  /** Arm angles (radians, forward is negative) instead of the walking swing. */
  arms?: [number, number];
}

const _m = new THREE.Matrix4();
const _base = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _upper = new THREE.Matrix4();
const _hip = new THREE.Matrix4();
const _rot = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * A batch of low-poly people drawn in eight instanced meshes (G1, shared
 * with road traffic in G3): a torso, skirt/robe/hips, two legs, two arms,
 * a head and hair, each tinted per figure from a look.
 */
export class Figures {
  readonly meshes: Record<Part, THREE.InstancedMesh>;
  private readonly c = new THREE.Color();

  constructor(readonly group: THREE.Group, readonly count: number) {
    this.meshes = {} as Record<Part, THREE.InstancedMesh>;
    for (const p of PARTS) {
      const mesh = new THREE.InstancedMesh(partGeometry(p), toonUnique(0xffffff), Math.max(1, count));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.meshes[p] = mesh;
      group.add(mesh);
    }
    for (let i = 0; i < count; i++) this.hide(i);
  }

  /** Tint figure `i` from a look. Call `commitColors` after the last one. */
  setLook(i: number, look: PlayerLook): void {
    const m = this.meshes, c = this.c;
    m.torso.setColorAt(i, c.set(look.top));
    m.armL.setColorAt(i, c.set(look.top));
    m.armR.setColorAt(i, c.set(look.top));
    m.lower.setColorAt(i, c.set(look.skirt));
    m.legL.setColorAt(i, c.set(look.legs));
    m.legR.setColorAt(i, c.set(look.legs));
    m.head.setColorAt(i, c.set(look.skin));
    m.hair.setColorAt(i, c.set(look.hair));
  }

  commitColors(): void {
    for (const p of PARTS) if (this.meshes[p].instanceColor) this.meshes[p].instanceColor!.needsUpdate = true;
  }

  hide(i: number): void {
    for (const part of PARTS) this.meshes[part].setMatrixAt(i, _zero);
  }

  /** Write one figure's eight part matrices. */
  pose(i: number, f: FigurePose): void {
    const m = this.meshes;
    _q.setFromEuler(_e.set(0, f.yaw, 0));
    // Seated figures sink so the hips rest on the saddle or bench they are placed at.
    _base.compose(_p.set(f.x, f.y - (f.seat ? 0.8 * f.scale : 0), f.z), _q, _s.set(f.scale, f.scale, f.scale));
    // The upper body pivots at the hips when stooping.
    const bend = f.bend ?? 0;
    if (bend) _upper.multiplyMatrices(_base, _hip.makeTranslation(0, 0.9, 0)).multiply(_rot.makeRotationX(bend)).multiply(_hip.makeTranslation(0, -0.9, 0));
    else _upper.copy(_base);
    m.torso.setMatrixAt(i, _upper);
    m.head.setMatrixAt(i, _upper);
    m.hair.setMatrixAt(i, _upper);
    // Lower body: a short skirt, a long robe, or just the hips over trousers.
    const ly = f.lower === 1 ? 0.92 : 0.9, ls = f.seat ? 0.34 : f.lower === 1 ? 1.75 : f.lower === 2 ? 0.34 : 1;
    _local.makeScale(1, ls, 1).setPosition(0, ly, 0);
    m.lower.setMatrixAt(i, _m.multiplyMatrices(_base, _local));
    const limb = (part: Part, x: number, yy: number, angle: number, from = _base): void => {
      _rot.makeRotationX(angle);
      _local.makeTranslation(x, yy, 0).multiply(_rot);
      m[part].setMatrixAt(i, _m.multiplyMatrices(from, _local));
    };
    const s = f.swing;
    const arms = (l: number, r: number): void => {
      // Arms hang from the stooped shoulders, so undo the bend to keep them pointing down.
      limb('armL', 0.235, 1.4, (f.arms ? f.arms[0] : l) - bend, _upper);
      limb('armR', -0.235, 1.4, (f.arms ? f.arms[1] : r) - bend, _upper);
    };
    if (f.seat) {
      // Thighs forward, a little apart; hands forward on the reins.
      limb('legL', 0.13, 0.86, -1.35 + s * 0.15);
      limb('legR', -0.13, 0.86, -1.35 - s * 0.15);
      arms(-0.7, -0.7);
      return;
    }
    limb('legL', 0.095, 0.86, s);
    limb('legR', -0.095, 0.86, -s);
    arms(-s * 0.8, f.wave ? -1.5 + Math.sin((f.t ?? 0) * 7.2 + i) * 0.35 : s * 0.8);
  }

  commit(): void {
    for (const part of PARTS) this.meshes[part].instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const p of PARTS) {
      const m = this.meshes[p];
      this.group.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
