import { describe, it, expect } from 'vitest';
import { REQUIRED, checkManifest, normalizeBone, removeRootMotion, resolveBones } from '../shared/rignames';

const QUATERNIUS = ['Root', 'Hips', 'Torso', 'Chest', 'Neck', 'Head', 'UpperArmL', 'LowerArmL', 'WristL', 'UpperArmR', 'LowerArmR', 'WristR', 'UpperLegL', 'LowerLegL', 'FootL', 'UpperLegR', 'LowerLegR', 'FootR'];
const MIXAMO = ['mixamorigHips', 'mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2', 'mixamorigNeck', 'mixamorigHead', 'mixamorigLeftShoulder', 'mixamorigLeftArm', 'mixamorigLeftForeArm', 'mixamorigLeftHand', 'mixamorigRightShoulder', 'mixamorigRightArm', 'mixamorigRightForeArm', 'mixamorigRightHand', 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'mixamorigRightFoot'];
const UNREAL = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const RIGIFY = ['DEF-spine', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-spine.004', 'DEF-spine.006', 'DEF-upper_arm.L', 'DEF-forearm.L', 'DEF-hand.L', 'DEF-upper_arm.R', 'DEF-forearm.R', 'DEF-hand.R', 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L', 'DEF-thigh.R', 'DEF-shin.R', 'DEF-foot.R'];

describe('mocap import: skeleton names (Phase 9)', () => {
  it('ignores namespaces, separators and case', () => {
    expect(normalizeBone('mixamorig:LeftForeArm')).toBe('leftforearm');
    expect(normalizeBone('Armature|UpperArm.L')).toBe('upperarml');
    expect(normalizeBone('upper_arm.L')).toBe('upperarml');
  });

  for (const [name, rig] of [['Quaternius', QUATERNIUS], ['Mixamo', MIXAMO], ['Unreal / Rokoko', UNREAL], ['Rigify', RIGIFY]] as const) {
    it(`finds every joint of a ${name} skeleton`, () => {
      const m = resolveBones(rig);
      expect(m.missing).toEqual([]);
      expect(new Set(Object.values(m.bones)).size).toBe(Object.values(m.bones).length);
    });
  }

  it('maps the right bones on Mixamo and Unreal', () => {
    expect(resolveBones(MIXAMO).bones).toMatchObject({ hips: 'mixamorigHips', chest: 'mixamorigSpine2', loL: 'mixamorigLeftForeArm', shR: 'mixamorigRightLeg', footL: 'mixamorigLeftFoot' });
    expect(resolveBones(UNREAL).bones).toMatchObject({ hips: 'pelvis', chest: 'spine_03', upR: 'upperarm_r', shL: 'calf_l' });
    expect(resolveBones(QUATERNIUS).bones).toMatchObject({ chest: 'Chest', handL: 'WristL' });
  });

  it('names what is missing', () => {
    const m = resolveBones(['Hips', 'Head']);
    expect(m.missing).toContain('chest');
    expect(m.missing.length).toBe(REQUIRED.length - 2);
  });

  it('checks a mocap manifest', () => {
    expect(checkManifest({ sets: { human: { file: 'session.glb', clips: { walk: 'Walk_Loop', bowDraw: 'Take 012' } } } })).toEqual([]);
    expect(checkManifest({ sets: { human: { file: 'session.fbx', clips: { walk: 'x' } } } }).join()).toMatch(/glb/);
    expect(checkManifest({})).toEqual(['no "sets"']);
    expect(checkManifest({ sets: { 'bad set': { file: 'a.glb', clips: {} } } }).length).toBe(2);
  });

  it('takes root motion out of a walk that travels, and leaves an in-place clip alone', () => {
    const frame = (z: number, arm: number): number[] => { const f = new Array(39).fill(0); f[1] = 1; f[2] = z; f[17] = z; f[23] = z + 0.3; f[27] = arm; return f; };
    const walk = [frame(0, 1), frame(1, 0.5), frame(2, 1)];
    removeRootMotion(walk);
    expect(walk.map((f) => f[2])).toEqual([0, 0, 0]);
    expect(walk.map((f) => +f[23].toFixed(3))).toEqual([0.3, 0.3, 0.3]);
    expect(walk.map((f) => f[27])).toEqual([1, 0.5, 1]);
    const idle = [frame(0, 1), frame(0.05, 1), frame(0.1, 1)];
    removeRootMotion(idle);
    expect(idle[2][2]).toBe(0.1);
  });
});

