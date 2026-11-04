import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { F, FRAME, blendPose, clipDrift, clipsReady, installClips, newPose, restPose, sampleAt, sampleTime, track } from '../src/characters/Clips';
import { HERO_DIMS, Humanoid, defaultAnimInput } from '../src/characters/Humanoid';

beforeAll(() => installClips(JSON.parse(readFileSync('public/anim/clips.json', 'utf8'))));

const qlen = (p: Float32Array, o: number): number => Math.hypot(p[o], p[o + 1], p[o + 2], p[o + 3]);

describe('authored clips (P1)', () => {
  it('has the human and ogre sets with their clips', () => {
    expect(clipsReady('human')).toBe(true);
    expect(clipsReady('ogre')).toBe(true);
    for (const n of ['idle', 'walk', 'run', 'runBack', 'runLeft', 'runRight', 'death', 'hit', 'hit2']) expect(track('human', n), n).not.toBeNull();
    for (const n of ['idle', 'walk', 'run', 'death', 'hit']) expect(track('ogre', n), n).not.toBeNull();
  });

  it('samples smooth, normalised poses that loop', () => {
    const walk = track('human', 'walk')!;
    const a = sampleAt(walk, 0, true, newPose()), b = sampleAt(walk, 1, true, newPose());
    for (let j = 0; j < FRAME; j++) expect(a[j]).toBeCloseTo(b[j], 4);
    const mid = sampleTime(walk, walk.dur * 0.37, true, newPose());
    for (const q of [F.qHips, F.qChest, F.qHead]) expect(qlen(mid, q)).toBeCloseTo(1, 5);
    // A walk swings the feet: one is ahead of the other half a cycle later.
    const h = sampleAt(walk, 0.5, true, newPose());
    expect(Math.sign(a[F.footL + 2] - a[F.footR + 2])).toBe(-Math.sign(h[F.footL + 2] - h[F.footR + 2]));
  });

  it('blends poses and keeps quaternions on the short path', () => {
    const idle = restPose('human')!, run = sampleAt(track('human', 'run')!, 0.25, true, newPose());
    const half = blendPose(newPose(), idle, run, 0.5);
    expect(half[F.hips + 1]).toBeCloseTo((idle[F.hips + 1] + run[F.hips + 1]) / 2, 4);
    const neg = run.slice();
    for (let j = 0; j < 4; j++) neg[F.qChest + j] *= -1;
    const same = blendPose(newPose(), run, neg, 0.5);
    expect(qlen(same, F.qChest)).toBeCloseTo(1, 5);
  });

  it('deaths move the body somewhere', () => {
    const d = clipDrift(track('human', 'death')!);
    expect(Number.isFinite(d.x) && Number.isFinite(d.z)).toBe(true);
  });

  it('drives a body through walking, a hit and a death without breaking it', () => {
    const rig = new Humanoid(HERO_DIMS);
    rig.clipSet = 'human';
    const inp = defaultAnimInput(() => 0);
    inp.dt = 1 / 60;
    const head = new THREE.Vector3();
    for (let i = 0; i < 240; i++) {
      inp.speed = i < 60 ? 0 : 4;
      inp.flinch = i === 120 ? 0.9 : Math.max(0, inp.flinch - 0.05);
      inp.lookAt = new THREE.Vector3(3, 1.6, 4);
      if (i > 180) inp.fall = Math.min(1, (i - 180) / 30);
      rig.update(inp);
      rig.root.updateMatrixWorld(true);
      rig.head.getWorldPosition(head);
      expect(Number.isFinite(head.x + head.y + head.z), `frame ${i}`).toBe(true);
      if (i === 100) expect(head.y).toBeGreaterThan(1.2);
    }
    // Fallen: the head is near the ground.
    expect(head.y).toBeLessThan(0.9);
  });
});
