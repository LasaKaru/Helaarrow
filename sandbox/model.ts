/**
 * Model sandbox: load a rigged character (.glb, Mixamo skeleton, T-pose) on its own, outside the game,
 * to check it before it goes in: its size and bones, how it looks as exported and in the game's ink
 * style, and how its skin bends in the poses the game uses (walk, run, the bow draw, crouch).
 *
 * Open /sandbox/model.html?src=models/test.glb on the dev server (npm run dev). The page also answers
 * `window.sandbox` for scripted screenshots.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type V = [number, number, number];
/**
 * A pose, as the game will drive models: where each limb points (a direction in the model's own space:
 * +X its left, +Y up, +Z its front), plus turns of the body and head. Directions, not bone angles, so
 * any Mixamo-rigged model takes the same pose whatever its bones' own axes.
 */
interface Pose { aim?: [string, string, V][]; turn?: [string, V, number][] }

// The loader drops the ':' from node names (mixamorig:LeftArm → mixamorigLeftArm).
const B = (n: string): string => `mixamorig${n}`;
const DOWN: V = [0, -1, 0];
const arms = (l: V, r: V, lf: V = l, rf: V = r): [string, string, V][] => [
  [B('LeftArm'), B('LeftForeArm'), l], [B('LeftForeArm'), B('LeftHand'), lf],
  [B('RightArm'), B('RightForeArm'), r], [B('RightForeArm'), B('RightHand'), rf],
];
const legs = (l: V, r: V, ls: V, rs: V): [string, string, V][] => [
  [B('LeftUpLeg'), B('LeftLeg'), l], [B('LeftLeg'), B('LeftFoot'), ls],
  [B('RightUpLeg'), B('RightLeg'), r], [B('RightLeg'), B('RightFoot'), rs],
];

const POSES: Record<string, (t: number) => Pose> = {
  'T-pose (as exported)': () => ({}),
  Idle: (t) => ({
    aim: arms([0.18, -1, 0.02], [-0.18, -1, 0.02], [0.1, -1, 0.18], [-0.1, -1, 0.18]),
    turn: [[B('Head'), [0, 1, 0], 0.15 * Math.sin(t * 0.5)]],
  }),
  Walk: (t) => {
    const s = Math.sin(t * 6), k = Math.sin(t * 6 + 1.2);
    return {
      aim: [
        ...arms([0.12, -1, -0.45 * s], [-0.12, -1, 0.45 * s], [0.08, -1, -0.2 * s + 0.35], [-0.08, -1, 0.2 * s + 0.35]),
        ...legs([0, -1, 0.5 * s], [0, -1, -0.5 * s], [0, -1, 0.5 * s - Math.max(0, 0.9 * k)], [0, -1, -0.5 * s - Math.max(0, -0.9 * k)]),
      ],
      turn: [[B('Spine'), [0, 1, 0], 0.08 * s]],
    };
  },
  Run: (t) => {
    const s = Math.sin(t * 10), k = Math.sin(t * 10 + 1.3);
    return {
      turn: [[B('Spine'), [1, 0, 0], 0.3], [B('Spine1'), [0, 1, 0], 0.15 * s]],
      aim: [
        ...arms([0.15, -0.8, -0.9 * s], [-0.15, -0.8, 0.9 * s], [0.1, 0.3, 1], [-0.1, 0.3, 1]),
        ...legs([0, -0.7, 1.1 * s], [0, -0.7, -1.1 * s], [0, -1, 0.5 * s - Math.max(0.3, 1.6 * k)], [0, -1, -0.5 * s - Math.max(0.3, -1.6 * k)]),
      ],
    };
  },
  'Bow draw': () => ({
    // Side-on to the target on the archer's left: the bow arm points at it, the draw hand comes back to the cheek.
    turn: [[B('Spine1'), [0, 1, 0], -0.25], [B('Head'), [0, 1, 0], 1.0]],
    aim: [
      ...arms([1, 0.08, 0.02], [-1, 0.12, -0.25], [1, 0.08, 0.02], [1, 0.15, 0.45]),
      ...legs([0.22, -1, 0], [-0.22, -1, 0], DOWN, DOWN),
    ],
  }),
  Crouch: () => ({
    turn: [[B('Spine'), [1, 0, 0], 0.45]],
    aim: [
      ...arms([0.2, -1, 0.35], [-0.2, -1, 0.35], [0.1, -0.6, 1], [-0.1, -0.6, 1]),
      ...legs([0.15, -0.35, 1], [-0.15, -0.35, 1], [0, -1, -0.55], [0, -1, -0.55]),
    ],
  }),
};

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xefede6);
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.position.set(2.5, 5, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb8b0a0, 1.3));
const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe6e1d4 }));
ground.receiveShadow = true;
scene.add(ground);

/** The game's three-band ink shading ramp. */
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 196, 196, 196, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

/**
 * Cape fix: an auto-rigger weights a T-posed cape to the arms it hangs from, so lowering the arms bunches
 * the cape up behind the shoulders. Weight on an arm bone, carried by a point far from that arm, moves to
 * the upper back (Spine2): sleeves and bracers stay on the arms, the cape hangs from the shoulders.
 * Returns how many vertices changed.
 */
function fixCape(mesh: THREE.SkinnedMesh, height: number): number {
  const sk = mesh.skeleton;
  const idx = (n: string): number => sk.bones.findIndex((b) => b.name === B(n));
  const back = idx('Spine2');
  if (back < 0) return 0;
  // Each arm bone's segment in bind space (mesh space), to its child.
  const seg = new Map<number, [THREE.Vector3, THREE.Vector3]>();
  const pos = (i: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  for (const side of ['Left', 'Right']) {
    for (const [a, b] of [['Shoulder', 'Arm'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) {
      const i = idx(side + a), j = idx(side + b);
      if (i >= 0 && j >= 0) seg.set(i, [pos(i), pos(j)]);
    }
    const hand = idx(side + 'Hand');
    if (hand >= 0) for (let i = 0; i < sk.bones.length; i++) if (sk.bones[i].name.startsWith(B(side + 'Hand'))) seg.set(i, [pos(hand), pos(hand)]);
  }
  const reach = height * 0.075;
  const g = mesh.geometry;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const v = new THREE.Vector3(), line = new THREE.Line3(), close = new THREE.Vector3();
  let changed = 0;
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix);
    let moved = 0;
    for (let c = 0; c < 4; c++) {
      const j = J.getComponent(k, c), w = W.getComponent(k, c);
      const s2 = seg.get(j);
      if (!s2 || w === 0) continue;
      line.set(s2[0], s2[1]).closestPointToPoint(v, true, close);
      if (close.distanceTo(v) > reach) {
        moved += w;
        W.setComponent(k, c, 0);
      }
    }
    if (moved > 0) {
      // Onto Spine2: into its slot if it has one, else the emptied slot.
      let slot = -1;
      for (let c = 0; c < 4; c++) if (J.getComponent(k, c) === back && W.getComponent(k, c) > 0) slot = c;
      if (slot < 0) for (let c = 0; c < 4; c++) if (W.getComponent(k, c) === 0) { slot = c; break; }
      J.setComponent(k, slot, back);
      W.setComponent(k, slot, W.getComponent(k, slot) + moved);
      changed++;
    }
  }
  J.needsUpdate = W.needsUpdate = true;
  return changed;
}

let model: THREE.Object3D | null = null;
const bones = new Map<string, THREE.Bone>();
const bind = new Map<string, THREE.Quaternion>();
const rawMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
const inkMats = new Map<THREE.Mesh, THREE.Material>();
const outlines: THREE.Mesh[] = [];
let height = 1.7;
let poseName = 'T-pose (as exported)';
let clock = 0;
let spin = 0;

const info = document.getElementById('info')!;
const poseSel = document.getElementById('pose') as HTMLSelectElement;
for (const p of Object.keys(POSES)) poseSel.append(new Option(p, p));
poseSel.onchange = () => { poseName = poseSel.value; };
const styleSel = document.getElementById('style') as HTMLSelectElement;
styleSel.onchange = () => setStyle(styleSel.value as 'raw' | 'ink');
const spinBox = document.getElementById('spin') as HTMLInputElement;

/** The game's ink style: cel-shaded colour from the model's own texture, and a black outline (inverted hull). */
function setStyle(style: 'raw' | 'ink'): void {
  for (const [mesh, raw] of rawMats) mesh.material = style === 'ink' ? inkMats.get(mesh)! : raw;
  for (const o of outlines) o.visible = style === 'ink';
  scene.background = new THREE.Color(style === 'ink' ? 0xf2efe6 : 0xefede6);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3();
const _q = new THREE.Quaternion(), _bw = new THREE.Quaternion(), _pw = new THREE.Quaternion();

/** Turn a bone in world space by `q`, keeping its children where they belong. */
function rotateWorld(b: THREE.Object3D, q: THREE.Quaternion): void {
  b.getWorldQuaternion(_bw);
  b.parent!.getWorldQuaternion(_pw);
  b.quaternion.copy(_pw.invert().multiply(q.clone().multiply(_bw)));
  b.updateMatrixWorld(true);
}

function applyPose(p: Pose): void {
  for (const [name, b] of bones) b.quaternion.copy(bind.get(name)!);
  if (!model) return;
  model.updateMatrixWorld(true);
  for (const [name, axis, angle] of p.turn ?? []) {
    const b = bones.get(name);
    if (b) rotateWorld(b, _q.setFromAxisAngle(_w.set(...axis).normalize(), angle));
  }
  // Each limb, top down: turn the bone so the way to its child points where the pose says.
  for (const [name, child, dir] of p.aim ?? []) {
    const b = bones.get(name), c = bones.get(child);
    if (!b || !c) continue;
    b.getWorldPosition(_a);
    c.getWorldPosition(_b);
    const cur = _b.sub(_a).normalize();
    const want = _w.set(...dir).normalize();
    rotateWorld(b, _q.setFromUnitVectors(cur, want));
  }
}

function frame(view: 'front' | 'side' | 'back' | 'three-quarter' = 'three-quarter'): void {
  const a = { front: 0, side: Math.PI / 2, back: Math.PI, 'three-quarter': 0.6 }[view] + spin;
  const d = height * 2.25;
  camera.position.set(Math.sin(a) * d, height * 0.62, Math.cos(a) * d);
  camera.lookAt(0, height * 0.5, 0);
}

new GLTFLoader().load(params.get('src') ?? 'models/test.glb', (gltf) => {
  model = gltf.scene;
  // Stand it on the ground at the game hero's height (1.7 m), whatever units it was exported in.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const scale = 1.7 / size.y;
  model.scale.setScalar(scale);
  model.position.set(-((box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, -((box.min.z + box.max.z) / 2) * scale);
  height = 1.7;
  let tris = 0;
  let capeFixed = 0;
  const wantFix = params.get('capefix') !== '0';
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      bones.set(o.name, o as THREE.Bone);
      bind.set(o.name, o.quaternion.clone());
    }
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (wantFix && (mesh as THREE.SkinnedMesh).isSkinnedMesh) capeFixed += fixCape(mesh, size.y);
    mesh.frustumCulled = false;
    tris += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
    rawMats.set(mesh, mesh.material);
    const src = mesh.material as THREE.MeshStandardMaterial;
    inkMats.set(mesh, new THREE.MeshToonMaterial({ map: src.map, gradientMap: ramp, side: THREE.DoubleSide }));
    // Outline: the same skinned mesh drawn black, back faces only, pushed out along its normals.
    const line = new THREE.SkinnedMesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide }));
    (line.material as THREE.MeshBasicMaterial).onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(objectNormal) * 0.006;');
    };
    line.bind(mesh.skeleton, mesh.bindMatrix);
    line.frustumCulled = false;
    line.visible = false;
    mesh.parent!.add(line);
    line.position.copy(mesh.position);
    line.quaternion.copy(mesh.quaternion);
    line.scale.copy(mesh.scale);
    outlines.push(line);
  });
  scene.add(model);
  info.textContent = ` · ${bones.size} bones · ${Math.round(tris).toLocaleString()} triangles · ${(size.y).toFixed(2)} units tall as exported`;
  (window as unknown as { sandbox: unknown }).sandbox = {
    ready: true, bones: [...bones.keys()], triangles: Math.round(tris), exportedHeight: size.y, capeFixed,
    setStyle, frame, setPose: (p: string, t = 0.4) => { poseName = p; clock = t; applyPose(POSES[p](t)); }, poses: Object.keys(POSES),
    render: () => renderer.render(scene, camera),
  };
  frame();
}, undefined, (e) => { info.textContent = ` · could not load: ${String(e)}`; });

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!model) return;
  clock += dt;
  if (spinBox.checked) spin += dt * 0.6;
  applyPose(POSES[poseName](clock));
  if (spinBox.checked) frame();
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
