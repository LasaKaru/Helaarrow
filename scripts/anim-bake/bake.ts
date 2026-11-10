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
import { removeRootMotion, resolveBones, type Joint } from '../../shared/rignames';

const FPS = 30;

interface Spec { url: string; clips: Record<string, string> }

async function bake(spec: Spec): Promise<Record<string, unknown>> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(spec.url);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  // Any common skeleton (Quaternius, Mixamo, Unreal / Rokoko, Rigify, BVH names): match its joints by name (Phase 9).
  const names: string[] = [];
  scene.traverse((o) => { if (o.name) names.push(o.name); });
  const map = resolveBones(names);
  if (map.missing.length) throw new Error(`${spec.url}: no bone for ${map.missing.join(', ')} (bones: ${names.slice(0, 40).join(', ')}…)`);
  const get = (j: Joint): THREE.Object3D => scene.getObjectByName(map.bones[j]!)!;
  const opt = (j: Joint): THREE.Object3D | null => (map.bones[j] ? scene.getObjectByName(map.bones[j]!) ?? null : null);
  const J = {
    hips: get('hips'), chest: get('chest'), head: get('head'),
    upL: get('upL'), loL: get('loL'), upR: get('upR'), loR: get('loR'),
    thL: get('thL'), shL: get('shL'), thR: get('thR'), shR: get('shR'),
  };
  const ends = { handL: opt('handL'), handR: opt('handR'), footL: opt('footL'), footR: opt('footR') };
  const wp = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  const wq = (o: THREE.Object3D): THREE.Quaternion => o.getWorldQuaternion(new THREE.Quaternion());
  // The end of a limb: the wrist or ankle joint when the skeleton has one; otherwise along the bone's own +Y axis
  // (Blender and Mixamo bones point that way), by the limb's rest length.
  const lenFore = ends.handL ? wp(J.loL).distanceTo(wp(ends.handL)) : 0.3;
  const lenShin = ends.footL ? wp(J.shL).distanceTo(wp(ends.footL)) : 0.45;
  const endOf: Map<THREE.Object3D, THREE.Object3D | null> = new Map([[J.loL, ends.handL], [J.loR, ends.handR], [J.shL, ends.footL], [J.shR, ends.footR]]);
  const end = (o: THREE.Object3D, len: number): THREE.Vector3 => {
    const tip = endOf.get(o);
    return tip ? wp(tip) : wp(o).add(new THREE.Vector3(0, 1, 0).applyQuaternion(wq(o)).multiplyScalar(len));
  };
  // Rest pose: scale and the rest turns of hips, chest and head.
  const H = wp(J.hips).y - Math.min(end(J.shL, lenShin).y, end(J.shR, lenShin).y);
  const armLen = wp(J.upL).distanceTo(wp(J.loL)) + lenFore;
  const rest = { hips: wq(J.hips), chest: wq(J.chest), head: wq(J.head) };
  const floor = Math.min(end(J.shL, lenShin).y, end(J.shR, lenShin).y);
  // Check the limb-end guess against the real ankle at rest.
  const ankleErr = ends.footL ? wp(J.shL).add(new THREE.Vector3(0, 1, 0).applyQuaternion(wq(J.shL)).multiplyScalar(lenShin)).distanceTo(wp(ends.footL)) : 0;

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
    removeRootMotion(frames);
    out[name] = { fps: FPS, n, dur: clip.duration, frames };
  }
  return out;
}

(window as unknown as { bake: typeof bake }).bake = bake;
(window as unknown as { ready: boolean }).ready = true;
