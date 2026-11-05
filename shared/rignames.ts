/**
 * Mocap import (Phase 9): the joints the clip baker needs, under the names
 * each common skeleton gives them, so recorded motion from a mocap session
 * or library bakes onto the game's rig like the Quaternius clips (P1).
 *
 * Covered: Quaternius / Blender-style ('UpperArm.L'), Mixamo
 * ('mixamorig:LeftForeArm'), Unreal / Rokoko / MetaHuman ('lowerarm_l'),
 * Blender Rigify deform bones ('DEF-forearm.L'), and generic BVH names
 * ('LeftElbow', 'RightKnee'). Matching ignores case, separators and a
 * namespace prefix ('mixamorig:', 'Armature|').
 */

export const JOINTS = ['hips', 'chest', 'head', 'upL', 'loL', 'handL', 'upR', 'loR', 'handR', 'thL', 'shL', 'footL', 'thR', 'shR', 'footR'] as const;
export type Joint = (typeof JOINTS)[number];

/** Joints the baker can't work without; hands and feet are optional (it extends the limb instead). */
export const REQUIRED: readonly Joint[] = ['hips', 'chest', 'head', 'upL', 'loL', 'upR', 'loR', 'thL', 'shL', 'thR', 'shR'];

/** Candidate names for each joint, most specific first. 'L'/'R' sides are written out per joint. */
const NAMES: Record<Joint, readonly string[]> = {
  hips: ['Hips', 'pelvis', 'DEF-spine', 'Pelvis', 'Root_Hips', 'hip'],
  chest: ['Chest', 'Torso', 'Spine2', 'spine_03', 'Spine3', 'DEF-spine.003', 'UpperChest', 'chest', 'Spine1', 'spine_02'],
  head: ['Head', 'head', 'DEF-spine.006'],
  upL: ['UpperArm.L', 'LeftArm', 'upperarm_l', 'DEF-upper_arm.L', 'LeftShoulder2', 'l_upperarm', 'LeftUpperArm', 'LeftShoulderJoint'],
  loL: ['LowerArm.L', 'LeftForeArm', 'lowerarm_l', 'DEF-forearm.L', 'LeftElbow', 'l_forearm', 'LeftLowerArm'],
  handL: ['Wrist.L', 'Hand.L', 'LeftHand', 'hand_l', 'DEF-hand.L', 'LeftWrist', 'l_hand'],
  upR: ['UpperArm.R', 'RightArm', 'upperarm_r', 'DEF-upper_arm.R', 'RightShoulder2', 'r_upperarm', 'RightUpperArm', 'RightShoulderJoint'],
  loR: ['LowerArm.R', 'RightForeArm', 'lowerarm_r', 'DEF-forearm.R', 'RightElbow', 'r_forearm', 'RightLowerArm'],
  handR: ['Wrist.R', 'Hand.R', 'RightHand', 'hand_r', 'DEF-hand.R', 'RightWrist', 'r_hand'],
  thL: ['UpperLeg.L', 'LeftUpLeg', 'thigh_l', 'DEF-thigh.L', 'LeftHip', 'l_thigh', 'LeftUpperLeg', 'LeftThigh'],
  shL: ['LowerLeg.L', 'LeftLeg', 'calf_l', 'DEF-shin.L', 'LeftKnee', 'l_calf', 'LeftLowerLeg', 'LeftShin'],
  footL: ['Foot.L', 'LeftFoot', 'foot_l', 'DEF-foot.L', 'LeftAnkle', 'l_foot'],
  thR: ['UpperLeg.R', 'RightUpLeg', 'thigh_r', 'DEF-thigh.R', 'RightHip', 'r_thigh', 'RightUpperLeg', 'RightThigh'],
  shR: ['LowerLeg.R', 'RightLeg', 'calf_r', 'DEF-shin.R', 'RightKnee', 'r_calf', 'RightLowerLeg', 'RightShin'],
  footR: ['Foot.R', 'RightFoot', 'foot_r', 'DEF-foot.R', 'RightAnkle', 'r_foot'],
};

/** A name without its namespace ('mixamorig:', 'Armature|', 'Character1_'), separators or case. */
export function normalizeBone(name: string): string {
  const bare = name.replace(/^.*[:|]/, '').replace(/^(mixamorig\d*|character\d*_|bip\d*_?|armature_?)/i, '');
  return bare.replace(/[\s._\-]/g, '').toLowerCase();
}

export interface BoneMap {
  bones: Partial<Record<Joint, string>>;
  missing: Joint[];
}

/** Match a skeleton's bone names to the baker's joints. `missing` lists required joints with no match. */
export function resolveBones(names: readonly string[]): BoneMap {
  const byNorm = new Map<string, string>();
  for (const n of names) {
    const k = normalizeBone(n);
    if (!byNorm.has(k)) byNorm.set(k, n);
  }
  const bones: Partial<Record<Joint, string>> = {};
  for (const j of JOINTS) {
    for (const cand of NAMES[j]) {
      const hit = byNorm.get(normalizeBone(cand));
      if (hit !== undefined && !Object.values(bones).includes(hit)) {
        bones[j] = hit;
        break;
      }
    }
  }
  return { bones, missing: REQUIRED.filter((j) => !bones[j]) };
}

/** A mocap manifest: which file holds a set's clips, and which source clip becomes each of the game's clips. */
export interface MocapManifest {
  sets: Record<string, { file: string; clips: Record<string, string>; source?: string }>;
}

/** The clip names the game plays for each set (src/characters/Clips.ts); a manifest may replace these or add new ones. */
export const GAME_CLIPS: Record<'human' | 'ogre', readonly string[]> = {
  human: ['idle', 'walk', 'run', 'runBack', 'runLeft', 'runRight', 'death', 'hit', 'hit2', 'roll', 'punch', 'kick', 'slash', 'wave', 'interact'],
  ogre: ['idle', 'walk', 'run', 'death', 'hit', 'punch', 'weapon', 'land'],
};

/** Problems with a manifest (empty when it can be baked). */
export function checkManifest(m: unknown): string[] {
  const bad: string[] = [];
  const sets = (m as MocapManifest | null)?.sets;
  if (!sets || typeof sets !== 'object') return ['no "sets"'];
  for (const [set, spec] of Object.entries(sets)) {
    if (!/^[a-z][a-zA-Z0-9]*$/.test(set)) bad.push(`set "${set}": letters and digits only`);
    if (!spec || typeof spec.file !== 'string' || !/\.(glb|gltf)$/i.test(spec.file)) bad.push(`set "${set}": "file" must be a .glb or .gltf (convert FBX or BVH in Blender first)`);
    if (!spec?.clips || typeof spec.clips !== 'object' || !Object.keys(spec.clips).length) bad.push(`set "${set}": no clips`);
    else for (const [name, src] of Object.entries(spec.clips)) if (!/^[a-z][a-zA-Z0-9]*$/.test(name) || typeof src !== 'string' || !src) bad.push(`set "${set}": clip "${name}"`);
  }
  return bad;
}

/**
 * Mocap clips often walk forward through space (root motion); the game moves
 * characters itself, so a baked clip must stay in place. Takes the hips'
 * steady drift across the clip out of the hips, feet and knees alike (arms
 * are already relative to the shoulders). Frames are the baker's layout:
 * hips xyz (0), three turns (3..14), foot L (15), knee L (18), foot R (21),
 * knee R (24), then the arms. Clips that stay in place are left as they are.
 */
export function removeRootMotion(frames: number[][]): void {
  const n = frames.length;
  if (n < 2) return;
  const dx = frames[n - 1][0] - frames[0][0], dz = frames[n - 1][2] - frames[0][2];
  if (Math.hypot(dx, dz) < 0.2) return;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    for (const at of [0, 15, 18, 21, 24]) {
      frames[i][at] -= dx * k;
      frames[i][at + 2] -= dz * k;
    }
  }
}
