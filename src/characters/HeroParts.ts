import * as THREE from 'three';
import type { Humanoid } from './Humanoid';
import { limbGeometry, skirtGeometry, sphereShell } from './parts';
import { flat } from '../render/Materials';
import type { HairStyle, Outfit, Headgear } from '../../shared/protocol';

/** Materials the swappable parts draw from (owned by HeroModel). */
export interface PartMaterials {
  skin: THREE.MeshToonMaterial;
  hair: THREE.MeshToonMaterial;
  top: THREE.MeshToonMaterial;
  topDark: THREE.MeshToonMaterial;
  skirt: THREE.MeshToonMaterial;
  legs: THREE.MeshToonMaterial;
  boots: THREE.MeshToonMaterial;
  gold: THREE.MeshToonMaterial;
  scarf: THREE.MeshToonMaterial;
  /** Tooled leather: belts, bracers, pouches. */
  leather: THREE.MeshToonMaterial;
}

export interface BuiltParts {
  /** Every mesh added, so the part set can be rebuilt. */
  meshes: THREE.Object3D[];
  /** Meshes hidden in first-person view. */
  head: THREE.Object3D[];
  /** Pivots that swing with head motion (ponytails, twin tails, long hair). */
  sway: THREE.Object3D[];
}

const HAIR_Y = 0.085;

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, out: BuiltParts, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, head = false): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  out.meshes.push(m);
  if (head) out.head.push(m);
  return m;
}

/** A tail of tapered segments hanging from a pivot (swings via `sway`). */
function tail(parent: THREE.Object3D, mat: THREE.Material, out: BuiltParts, x: number, y: number, z: number, length: number, radius: number): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  out.meshes.push(pivot);
  out.sway.push(pivot);
  mesh(pivot, limbGeometry(length, radius, radius * 0.35, 8), mat, out, 0, 0, 0, 1, 1, 0.8, true);
  mesh(pivot, new THREE.SphereGeometry(radius * 1.15, 10, 8), mat, out, 0, 0, 0, 1, 1, 1, true);
  return pivot;
}

/** Hair cap + fringe shared by every style, then the style's silhouette. */
export function buildHair(style: HairStyle, rig: Humanoid, mats: PartMaterials): BuiltParts {
  const out: BuiltParts = { meshes: [], head: [], sway: [] };
  const h = rig.head;
  const hm = mats.hair;
  mesh(h, sphereShell(0.127, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.62), hm, out, 0, HAIR_Y, 0, 1, 1, 1, true);
  if (style === 'short') {
    // Spiky short crop.
    mesh(h, sphereShell(0.13, Math.PI / 2 - 1.05, 2.1, 0, Math.PI * 0.36), hm, out, 0, HAIR_Y, 0.002, 1, 1, 1, true);
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + i * 0.3;
      const spike = mesh(h, new THREE.ConeGeometry(0.025, 0.07, 5), hm, out, Math.sin(a) * 0.11, HAIR_Y + 0.07, Math.cos(a) * 0.09, 1, 1, 1, true);
      spike.rotation.set(0.9, 0, -a * 0.6);
    }
    return out;
  }
  mesh(h, sphereShell(0.131, Math.PI / 2 - 1.05, 2.1, 0, Math.PI * 0.43), hm, out, 0, HAIR_Y, 0.002, 1, 1, 1, true);
  const locks = (len: number): void => {
    for (const s of [1, -1]) {
      const lock = mesh(h, new THREE.ConeGeometry(0.03, len, 6), hm, out, s * 0.098, HAIR_Y - 0.03 - len / 2 + 0.05, 0.07, 1, 1, 1, true);
      lock.rotation.set(Math.PI, 0, s * 0.1);
    }
  };
  switch (style) {
    case 'bob':
      mesh(h, new THREE.CylinderGeometry(0.133, 0.15, 0.15, 24, 1, true, 0.95, Math.PI * 2 - 1.9), hm, out, 0, HAIR_Y - 0.075, -0.004, 1, 1, 1, true);
      locks(0.17);
      break;
    case 'long': {
      mesh(h, new THREE.CylinderGeometry(0.133, 0.14, 0.12, 24, 1, true, 0.95, Math.PI * 2 - 1.9), hm, out, 0, HAIR_Y - 0.06, -0.004, 1, 1, 1, true);
      // A long curtain down the back that sways.
      const pivot = new THREE.Group();
      pivot.position.set(0, HAIR_Y - 0.05, -0.08);
      h.add(pivot);
      out.meshes.push(pivot);
      out.sway.push(pivot);
      // To the shoulder blades, ending in loose strands rather than a straight edge.
      const curtain = new THREE.CylinderGeometry(0.12, 0.15, 0.34, 16, 3, true, Math.PI * 0.6, Math.PI * 0.8);
      curtain.translate(0, -0.17, 0.04);
      mesh(pivot, curtain, hm, out, 0, 0, 0, 1, 1, 0.75, true);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * 0.68 + (i / 5) * Math.PI * 0.64;
        const strand = mesh(pivot, new THREE.ConeGeometry(0.028, 0.1 + (i % 2) * 0.05, 5), hm, out, Math.sin(a) * 0.145, -0.36 - (i % 2) * 0.025, 0.04 + Math.cos(a) * 0.145 * 0.75, 1, 1, 0.6, true);
        strand.rotation.x = Math.PI;
      }
      locks(0.3);
      break;
    }
    case 'ponytail':
      mesh(h, sphereShell(0.128, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.2), hm, out, 0, HAIR_Y, 0, 1, 1, 1, true);
      mesh(h, new THREE.TorusGeometry(0.03, 0.012, 6, 12), mats.scarf, out, 0, HAIR_Y + 0.06, -0.12, 1, 1, 1, true);
      tail(h, hm, out, 0, HAIR_Y + 0.06, -0.13, 0.36, 0.045);
      locks(0.12);
      break;
    case 'twin':
      for (const s of [1, -1]) {
        mesh(h, new THREE.TorusGeometry(0.025, 0.01, 6, 12), mats.scarf, out, s * 0.11, HAIR_Y + 0.05, -0.05, 1, 1, 1, true);
        tail(h, hm, out, s * 0.12, HAIR_Y + 0.05, -0.05, 0.42, 0.04);
      }
      locks(0.14);
      break;
    case 'bun':
      mesh(h, new THREE.SphereGeometry(0.06, 12, 10), hm, out, 0, HAIR_Y + 0.11, -0.07, 1, 1, 1, true);
      mesh(h, new THREE.CylinderGeometry(0.004, 0.004, 0.18, 4), mats.gold, out, 0.02, HAIR_Y + 0.12, -0.07, 1, 1, 1, true).rotation.z = 1.2;
      locks(0.12);
      break;
  }
  return out;
}

/** Lower-body garments: pleated skirt, trousers, a full robe with sleeves, or a ranger's tunic. */
export function buildOutfit(outfit: Outfit, rig: Humanoid, mats: PartMaterials): BuiltParts {
  const out: BuiltParts = { meshes: [], head: [], sway: [] };
  if (outfit === 'tunic') {
    // A ranger's tunic: a skirt to mid-thigh over dark leggings, a wide belt with a buckle and a pouch,
    // a strap across the chest, and laced leather bracers.
    mesh(rig.hips, skirtGeometry(0.135, 0.24, 0.3), mats.skirt, out, 0, -0.04, 0, 1, 1, 0.86);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.07, 0.052), mats.legs, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.052, 0.037), mats.legs, out);
    const belt = mesh(rig.hips, new THREE.TorusGeometry(0.138, 0.024, 6, 22), mats.leather, out, 0, 0.02, 0, 1, 1, 0.86);
    belt.rotation.x = Math.PI / 2;
    const belt2 = mesh(rig.hips, new THREE.TorusGeometry(0.146, 0.012, 5, 22), mats.leather, out, 0, -0.03, 0, 1, 1, 0.86);
    belt2.rotation.set(Math.PI / 2 + 0.12, 0, 0);
    mesh(rig.hips, new THREE.BoxGeometry(0.045, 0.04, 0.012), mats.gold, out, 0, 0.02, 0.122);
    mesh(rig.hips, new THREE.BoxGeometry(0.07, 0.07, 0.04), mats.leather, out, 0.12, -0.03, 0.06).rotation.y = 0.9;
    // The strap across the chest, front and back, from the right shoulder to the left hip.
    for (const z of [0.108, -0.1]) {
      const strap = mesh(rig.chest, new THREE.BoxGeometry(0.032, 0.34, 0.012), mats.leather, out, 0, 0.09, z);
      strap.rotation.z = z > 0 ? 0.62 : -0.62;
    }
    const collar = mesh(rig.neck, new THREE.TorusGeometry(0.072, 0.042, 8, 18), mats.scarf, out, 0, 0.0, 0.006, 1.05, 1, 0.95);
    collar.rotation.x = Math.PI / 2 - 0.15;
    const tie = mesh(rig.chest, new THREE.BoxGeometry(0.07, 0.15, 0.022), mats.scarf, out, -0.035, 0.16, 0.115);
    tie.rotation.set(0.15, 0, 0.18);
    for (const fore of [rig.foreArmL, rig.foreArmR]) {
      // A plain cylinder sleeve (it wraps the forearm, so it must face outwards).
      mesh(fore, new THREE.CylinderGeometry(0.063, 0.057, 0.15, 12), mats.leather, out, 0, -0.115, 0);
      for (const y of [-0.08, -0.15]) mesh(fore, new THREE.TorusGeometry(0.062, 0.007, 4, 14), mats.boots, out, 0, y, 0).rotation.x = Math.PI / 2;
    }
  } else if (outfit === 'skirt') {
    mesh(rig.hips, skirtGeometry(0.13, 0.25, 0.22), mats.skirt, out, 0, -0.07, 0, 1, 1, 0.86);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.074, 0.054), mats.legs, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.054, 0.038), mats.legs, out);
  } else if (outfit === 'pants') {
    for (const thigh of [rig.thighL, rig.thighR]) {
      mesh(thigh, limbGeometry(0.43, 0.078, 0.06), mats.skirt, out);
      mesh(thigh, new THREE.TorusGeometry(0.075, 0.012, 5, 14), mats.gold, out, 0, -0.02, 0).rotation.x = Math.PI / 2;
    }
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.06, 0.045), mats.skirt, out);
    // Short tabard flaps over trousers.
    mesh(rig.hips, new THREE.BoxGeometry(0.2, 0.26, 0.02), mats.topDark, out, 0, -0.16, 0.12).rotation.x = 0.1;
    mesh(rig.hips, new THREE.BoxGeometry(0.22, 0.28, 0.02), mats.topDark, out, 0, -0.17, -0.12).rotation.x = -0.1;
  } else {
    // Robe: a long flared skirt to the ankles and wide sleeves.
    const robe = new THREE.CylinderGeometry(0.15, 0.34, 0.82, 22, 3, true);
    mesh(rig.hips, robe, mats.skirt, out, 0, -0.38, 0, 1, 1, 0.82);
    mesh(rig.hips, new THREE.CylinderGeometry(0.135, 0.15, 0.12, 18), mats.gold, out, 0, 0.0, 0, 1, 1, 0.82);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.06, 0.045), mats.legs, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.045, 0.035), mats.legs, out);
    for (const upper of [rig.upperArmL, rig.upperArmR]) {
      const sleeve = new THREE.CylinderGeometry(0.05, 0.09, 0.26, 12, 1, true);
      sleeve.translate(0, -0.15, 0);
      mesh(upper, sleeve, mats.skirt, out);
    }
  }
  return out;
}

/** Headgear: circlet, hood, Raksha mask, straw hat, feathered cap. */
export function buildHeadgear(kind: Headgear, rig: Humanoid, mats: PartMaterials): BuiltParts {
  const out: BuiltParts = { meshes: [], head: [], sway: [] };
  const h = rig.head;
  switch (kind) {
    case 'circlet': {
      const c = mesh(h, new THREE.TorusGeometry(0.128, 0.008, 6, 32), mats.gold, out, 0, HAIR_Y + 0.025, 0, 1, 1, 1, true);
      c.rotation.x = Math.PI / 2 - 0.15;
      mesh(h, new THREE.OctahedronGeometry(0.018), flat(0xe0102f), out, 0, HAIR_Y + 0.045, 0.128, 1, 1.3, 0.6, true);
      break;
    }
    case 'hood':
      mesh(h, sphereShell(0.15, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, Math.PI * 0.7), mats.scarf, out, 0, HAIR_Y - 0.005, -0.01, 1, 1.05, 1.05, true);
      mesh(h, new THREE.TorusGeometry(0.12, 0.018, 6, 20, Math.PI * 1.3), mats.scarf, out, 0, HAIR_Y - 0.03, 0.04, 1, 1.1, 1, true).rotation.set(0.35, 0, -Math.PI * 0.15 + Math.PI);
      break;
    case 'mask': {
      // Raksha mask: red face plate, bulging white eyes, fangs, flame crest.
      const plate = new THREE.SphereGeometry(0.118, 18, 14, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.18, Math.PI * 0.62);
      mesh(h, plate, flat(0xc8102a, THREE.DoubleSide), out, 0, 0.075, 0.012, 1, 1.05, 1.08, true);
      for (const s of [1, -1]) {
        mesh(h, new THREE.SphereGeometry(0.024, 10, 8), flat(0xffffff), out, s * 0.045, 0.08, 0.11, 1, 1, 0.6, true);
        mesh(h, new THREE.SphereGeometry(0.01, 8, 6), flat(0x111111), out, s * 0.045, 0.08, 0.124, 1, 1, 0.6, true);
        mesh(h, new THREE.ConeGeometry(0.008, 0.03, 5), flat(0xffffff), out, s * 0.02, 0.0, 0.118, 1, 1, 1, true).rotation.x = Math.PI;
      }
      for (let i = 0; i < 5; i++) {
        const a = -0.6 + i * 0.3;
        const flame = mesh(h, new THREE.ConeGeometry(0.02, 0.09, 5), mats.gold, out, Math.sin(a) * 0.1, HAIR_Y + 0.08, 0.06 + Math.cos(a) * 0.04, 1, 1, 1, true);
        flame.rotation.z = -a * 0.7;
      }
      break;
    }
    case 'hat': {
      // Wide straw hat with a red band.
      mesh(h, new THREE.ConeGeometry(0.32, 0.14, 24, 1, true), mats.gold, out, 0, HAIR_Y + 0.11, 0, 1, 1, 1, true);
      mesh(h, new THREE.CylinderGeometry(0.33, 0.33, 0.008, 24), mats.gold, out, 0, HAIR_Y + 0.04, 0, 1, 1, 1, true);
      mesh(h, new THREE.CylinderGeometry(0.135, 0.135, 0.03, 18, 1, true), mats.scarf, out, 0, HAIR_Y + 0.06, 0, 1, 1, 1, true);
      break;
    }
    case 'cap': {
      // A ranger's cap in the tunic's colour: a soft crown, a brim turned up at the sides, gold trim,
      // a red jewel on the band and a long white feather sweeping back.
      mesh(h, sphereShell(0.138, 0, Math.PI * 2, 0, Math.PI * 0.44), mats.top, out, 0, HAIR_Y + 0.005, -0.004, 1.04, 0.95, 1.1, true);
      mesh(h, new THREE.CylinderGeometry(0.25, 0.15, 0.065, 28), mats.top, out, 0, HAIR_Y + 0.012, -0.004, 1, 1, 0.9, true);
      mesh(h, new THREE.TorusGeometry(0.248, 0.008, 5, 32), mats.gold, out, 0, HAIR_Y + 0.045, -0.004, 1, 0.9, 1, true).rotation.x = Math.PI / 2;
      mesh(h, new THREE.TorusGeometry(0.141, 0.011, 5, 28), mats.gold, out, 0, HAIR_Y + 0.045, -0.004, 1, 1.1, 1, true).rotation.x = Math.PI / 2;
      mesh(h, new THREE.OctahedronGeometry(0.016), flat(0xc8102a), out, 0, HAIR_Y + 0.05, 0.152, 1, 1.2, 0.6, true);
      // The feather: a long vane on the left side, curving up and back, with a dark quill.
      const quill = new THREE.Group();
      quill.position.set(0.12, HAIR_Y + 0.07, -0.02);
      quill.rotation.set(-0.95, 0.15, -0.35);
      h.add(quill);
      out.meshes.push(quill);
      const vane = new THREE.SphereGeometry(0.04, 10, 8);
      vane.scale(0.5, 5.2, 1);
      vane.translate(0, 0.19, 0);
      mesh(quill, vane, flat(0xf6f3ea, THREE.DoubleSide), out, 0, 0, 0, 1, 1, 1, true);
      mesh(quill, new THREE.CylinderGeometry(0.004, 0.004, 0.4, 4), flat(0x6a5a48), out, 0, 0.18, 0.016, 1, 1, 1, true);
      break;
    }
    case 'none':
      break;
  }
  return out;
}

/** Pointed, elf ears, swept up and back from the sides of the head. */
export function buildEars(rig: Humanoid, mats: PartMaterials): BuiltParts {
  const out: BuiltParts = { meshes: [], head: [], sway: [] };
  for (const s of [1, -1]) {
    // Long enough to clear the hair and a hat's brim, swept out and a little back, as in the reference art.
    const ear = new THREE.ConeGeometry(0.03, 0.17, 6);
    ear.translate(0, 0.085, 0);
    const m = mesh(rig.head, ear, mats.skin, out, s * 0.1, 0.045, -0.015, 0.45, 1, 1, true);
    m.rotation.set(-0.55, 0, -s * 1.3);
  }
  return out;
}
