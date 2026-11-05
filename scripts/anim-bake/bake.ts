/**
 * Clip baker (P1), run in a browser by scripts/anim-bake.mjs. Loads a
 * rigged glTF character, plays each animation clip and samples, at 30 fps,
 * where its feet, knees, hands and elbows are, how its hips sit and how its
 * hips, chest and head are turned — all in the character's own space and
 * scaled by its hip height (limbs by its own arm length), so any rig with
 * any proportions can follow them with IK. Output: one track per clip.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const FPS = 30;

interface Spec { url: string; clips: Record<string, string> }

async function bake(spec: Spec): Promise<Record<string, unknown>> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(spec.url);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  // The loader sanitises node names ('UpperArm.L' becomes 'UpperArmL').
  const clean = (n: string): string => THREE.PropertyBinding.sanitizeNodeName(n);
  const bone = (n: string): THREE.Object3D => {
    const b = scene.getObjectByName(clean(n));
    if (!b) throw new Error(`no bone ${n} in ${spec.url}`);
    return b;
  };
  const has = (n: string): boolean => !!scene.getObjectByName(clean(n));
  const chestName = has('Chest') ? 'Chest' : 'Torso';
  const J = {
    hips: bone('Hips'), chest: bone(chestName), head: bone('Head'),
    upL: bone('UpperArm.L'), loL: bone('LowerArm.L'), upR: bone('UpperArm.R'), loR: bone('LowerArm.R'),
    thL: bone('UpperLeg.L'), shL: bone('LowerLeg.L'), thR: bone('UpperLeg.R'), shR: bone('LowerLeg.R'),
  };
  const wp = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  const wq = (o: THREE.Object3D): THREE.Quaternion => o.getWorldQuaternion(new THREE.Quaternion());
  // The end of a limb: along the bone's own +Y axis (Blender bones), by its rest length.
  const restLen = (o: THREE.Object3D, child: string[]): number => {
    for (const c of child) if (has(c)) return wp(o).distanceTo(wp(bone(c)));
    return 0.3;
  };
  const sideOf = (n: string): string => n.slice(-2);
  const lenFore = restLen(J.loL, ['Wrist' + sideOf('.L'), 'Middle1.L']);
  const lenShin = restLen(J.shL, ['Foot.L']);
  const end = (o: THREE.Object3D, len: number): THREE.Vector3 => wp(o).add(new THREE.Vector3(0, 1, 0).applyQuaternion(wq(o)).multiplyScalar(len));
  // Rest pose: scale and the rest turns of hips, chest and head.
  const H = wp(J.hips).y - Math.min(end(J.shL, lenShin).y, end(J.shR, lenShin).y);
  const armLen = wp(J.upL).distanceTo(wp(J.loL)) + lenFore;
  const rest = { hips: wq(J.hips), chest: wq(J.chest), head: wq(J.head) };
  const floor = Math.min(end(J.shL, lenShin).y, end(J.shR, lenShin).y);
  // Check the limb-end guess against the real ankle at rest.
  const ankleErr = has('Foot.L') ? end(J.shL, lenShin).distanceTo(wp(bone('Foot.L'))) : 0;

  const mixer = new THREE.AnimationMixer(scene);
  const out: Record<string, unknown> = { _meta: { url: spec.url, H, armLen, ankleErr } };
  for (const [name, src] of Object.entries(spec.clips)) {
    const clip = gltf.animations.find((a) => a.name.split('|').pop() === src);
    if (!clip) throw new Error(`no clip ${src} in ${spec.url}`);
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset().play();
    const n = Math.max(2, Math.round(clip.duration * FPS));
    const frames: number[][] = [];
    for (let i = 0; i < n; i++) {
      mixer.setTime((i / n) * clip.duration);
      scene.updateMatrixWorld(true);
      const f: number[] = [];
      const push = (v: THREE.Vector3, s: number): void => { f.push(v.x / s, v.y / s, v.z / s); };
      const hp = wp(J.hips);
      push(new THREE.Vector3(hp.x, hp.y - floor, hp.z), H);
      for (const [o, r] of [[J.hips, rest.hips], [J.chest, rest.chest], [J.head, rest.head]] as const) {
        const q = wq(o).multiply(r.clone().invert());
        f.push(q.x, q.y, q.z, q.w);
      }
      for (const [th, sh] of [[J.thL, J.shL], [J.thR, J.shR]] as const) {
        const foot = end(sh, lenShin);
        push(new THREE.Vector3(foot.x, foot.y - floor, foot.z), H);
        const knee = wp(sh);
        push(new THREE.Vector3(knee.x, knee.y - floor, knee.z), H);
        void th;
      }
      for (const [up, lo] of [[J.upL, J.loL], [J.upR, J.loR]] as const) {
        const sh = wp(up);
        push(end(lo, lenFore).sub(sh), armLen);
        push(wp(lo).sub(sh), armLen);
      }
      frames.push(f);
    }
    action.stop();
    out[name] = { fps: FPS, n, dur: clip.duration, frames };
  }
  return out;
}

(window as unknown as { bake: typeof bake }).bake = bake;
(window as unknown as { ready: boolean }).ready = true;
