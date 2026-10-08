import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { solveTwoBone, segmentSphere, segmentCapsule, wrapAngle, rng, aimBoneWorld } from '../src/core/math';
import { terrainHeight, terrainNormal, TERRAIN_GLSL } from '../shared/terrain';

describe('two-bone IK', () => {
  it('keeps bone lengths and reaches reachable targets', () => {
    const root = new THREE.Vector3(0, 1, 0);
    const target = new THREE.Vector3(0.3, 0.3, 0.2);
    const pole = new THREE.Vector3(0, 1, 1);
    const joint = solveTwoBone(root, target, pole, 0.43, 0.42, new THREE.Vector3());
    expect(joint.distanceTo(root)).toBeCloseTo(0.43, 5);
    expect(joint.distanceTo(target)).toBeCloseTo(0.42, 3);
  });

  it('bends toward the pole', () => {
    const root = new THREE.Vector3(0, 1, 0);
    const target = new THREE.Vector3(0, 0.3, 0);
    const joint = solveTwoBone(root, target, new THREE.Vector3(0, 0.6, 1), 0.43, 0.42, new THREE.Vector3());
    expect(joint.z).toBeGreaterThan(0);
  });

  it('aimBoneWorld points the -Y axis along the direction', () => {
    const parent = new THREE.Group();
    parent.rotation.y = 0.7;
    const bone = new THREE.Group();
    parent.add(bone);
    parent.updateMatrixWorld(true);
    const dir = new THREE.Vector3(0.3, -0.8, 0.5).normalize();
    aimBoneWorld(bone, dir, new THREE.Vector3(0, 0, 1));
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
    expect(down.distanceTo(dir)).toBeLessThan(1e-5);
  });
});

describe('collision helpers', () => {
  it('segment hits sphere at the right parameter', () => {
    const t = segmentSphere(new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0), new THREE.Vector3(0, 0, 0), 1);
    expect(t).toBeCloseTo(0.25, 5);
  });

  it('segment misses a sphere that is off to the side', () => {
    expect(segmentSphere(new THREE.Vector3(-2, 3, 0), new THREE.Vector3(2, 3, 0), new THREE.Vector3(), 1)).toBe(-1);
  });

  it('segment passes through a vertical capsule', () => {
    const t = segmentCapsule(new THREE.Vector3(-3, 1, 0), new THREE.Vector3(3, 1, 0), 0, 0, 0.2, 1.6, 0.3);
    expect(t).toBeGreaterThan(0.3);
    expect(t).toBeLessThan(0.6);
  });
});

describe('misc', () => {
  it('wrapAngle stays in [-PI, PI]', () => {
    for (const a of [0, 3, -3, 7, -7, 100]) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThanOrEqual(-Math.PI);
      expect(w).toBeLessThanOrEqual(Math.PI);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a), 6);
    }
  });

  it('rng is deterministic', () => {
    const a = rng(42), b = rng(42);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
  });

  it('terrain is smooth, finite and the GLSL port mentions the same constants', () => {
    for (let i = 0; i < 100; i++) {
      const x = (i - 50) * 9.3, z = (i * 7) % 600 - 300;
      const h = terrainHeight(x, z);
      expect(Number.isFinite(h)).toBe(true);
      expect(Math.abs(terrainHeight(x + 0.1, z) - h)).toBeLessThan(0.1);
      const n = terrainNormal(x, z);
      expect(n[1]).toBeGreaterThan(0.5);
    }
    for (const k of ['0.011', '0.027', '0.061', '0.047', '7.0', '3.2']) expect(TERRAIN_GLSL).toContain(k);
  });
});
