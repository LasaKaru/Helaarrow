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
  /** Lacquered armour plates. */
  armor: THREE.MeshToonMaterial;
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
  if (outfit === 'wrap') {
    // A villager's wrap tunic (reference: the woman in the temple hall): a crossover collar edged in
    // brown, short sleeves, a tunic panel to the thigh, a wrap skirt to the knee over gathered
    // trousers, and a sash knotted at the hip with a pouch and a hanging tail.
    for (const z of [0.116, -0.11]) {
      const edge = mesh(rig.chest, new THREE.BoxGeometry(0.026, 0.24, 0.012), mats.leather, out, 0.02, 0.12, z);
      edge.rotation.z = z > 0 ? -0.5 : 0.5;
    }
    mesh(rig.chest, new THREE.BoxGeometry(0.03, 0.2, 0.012), mats.leather, out, 0.045, 0.02, 0.118);
    // Sleeves to the elbow, wide and edged in brown.
    for (const upper of [rig.upperArmL, rig.upperArmR]) {
      const sleeve = new THREE.CylinderGeometry(0.056, 0.075, 0.27, 12, 1, true);
      sleeve.translate(0, -0.135, 0);
      mesh(upper, sleeve, mats.top, out);
      mesh(upper, new THREE.TorusGeometry(0.075, 0.009, 4, 14), mats.leather, out, 0, -0.27, 0).rotation.x = Math.PI / 2;
    }
    // The tunic's lower panel (green) to mid-thigh, edged in brown, open down the front.
    mesh(rig.hips, skirtGeometry(0.14, 0.2, 0.24, 14), mats.skirt, out, 0, 0.01, 0, 1, 1, 0.86);
    mesh(rig.hips, new THREE.TorusGeometry(0.2, 0.008, 4, 22), mats.leather, out, 0, -0.225, 0, 1, 1, 0.86).rotation.x = Math.PI / 2;
    mesh(rig.hips, new THREE.BoxGeometry(0.018, 0.24, 0.012), mats.leather, out, 0.03, -0.11, 0.17).rotation.x = -0.25;
    // The wrap skirt to the knee, and gathered trousers to mid-calf below it.
    mesh(rig.hips, new THREE.CylinderGeometry(0.17, 0.22, 0.36, 16, 1, true), mats.top, out, 0, -0.33, 0, 1, 1, 0.86);
    mesh(rig.hips, new THREE.BoxGeometry(0.16, 0.34, 0.015), mats.top, out, -0.02, -0.33, 0.18).rotation.set(-0.12, 0, 0.06);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.085, 0.075), mats.top, out);
    for (const shin of [rig.shinL, rig.shinR]) {
      mesh(shin, limbGeometry(0.2, 0.08, 0.065), mats.top, out);
      mesh(shin, new THREE.TorusGeometry(0.06, 0.012, 4, 12), mats.top, out, 0, -0.2, 0).rotation.x = Math.PI / 2;
      mesh(shin, limbGeometry(0.42, 0.045, 0.032), mats.skin, out);
    }
    const sash = mesh(rig.hips, new THREE.TorusGeometry(0.142, 0.03, 6, 22), mats.scarf, out, 0, 0.05, 0, 1, 1, 0.86);
    sash.rotation.x = Math.PI / 2;
    // The knot at the right hip, a pouch tied below it, and the sash's long end hanging down.
    mesh(rig.hips, new THREE.SphereGeometry(0.035, 10, 8), mats.scarf, out, -0.1, 0.05, 0.11, 1.3, 1, 0.8);
    mesh(rig.hips, new THREE.SphereGeometry(0.045, 10, 8), mats.scarf, out, -0.13, -0.04, 0.1, 1, 1.25, 0.85);
    mesh(rig.hips, new THREE.BoxGeometry(0.075, 0.26, 0.018), mats.scarf, out, 0.08, -0.09, 0.13).rotation.set(-0.1, 0, 0.05);
  } else if (outfit === 'rags') {
    // A village child's ragged tunic (reference: the boy by the hut): short frayed sleeves, a hem torn
    // into tatters, and a wrap of brown cloth at the waist.
    for (const upper of [rig.upperArmL, rig.upperArmR]) {
      const sleeve = new THREE.CylinderGeometry(0.06, 0.08, 0.22, 10, 1, true);
      sleeve.translate(0, -0.11, 0);
      mesh(upper, sleeve, mats.top, out);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        mesh(upper, new THREE.ConeGeometry(0.018, 0.04 + (i % 2) * 0.02, 3), mats.top, out, Math.sin(a) * 0.078, -0.23, Math.cos(a) * 0.078).rotation.x = Math.PI;
      }
    }
    // The shirt hangs loose to the hip over the wrap, its hem torn into tatters; a ragged notch at the neck.
    mesh(rig.hips, new THREE.CylinderGeometry(0.15, 0.185, 0.16, 14, 1, true), mats.top, out, 0, 0.06, 0, 1, 1, 0.88);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const t = mesh(rig.hips, new THREE.ConeGeometry(0.03, 0.04 + (i % 3) * 0.025, 3), mats.top, out, Math.sin(a) * 0.182, -0.035, Math.cos(a) * 0.182 * 0.88);
      t.rotation.x = Math.PI;
    }
    mesh(rig.chest, new THREE.ConeGeometry(0.03, 0.06, 3), mats.skin, out, 0, 0.19, 0.118).rotation.x = Math.PI;
    // A short wrap of brown cloth, folded over in front.
    mesh(rig.hips, skirtGeometry(0.15, 0.19, 0.2, 10), mats.skirt, out, 0, -0.1, 0, 1, 1, 0.86);
    mesh(rig.hips, new THREE.BoxGeometry(0.1, 0.2, 0.015), mats.skirt, out, 0.03, -0.17, 0.16).rotation.set(-0.15, 0, -0.1);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.058, 0.045), mats.skin, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.045, 0.032), mats.skin, out);
  } else if (outfit === 'drape') {
    // A toddler's drape (reference: the little one with the rattle): cream cloth over one shoulder and
    // across the chest, a short wrap round the hips, and a pink sash with a hanging end.
    // From the right shoulder down across the chest to the left hip, leaving the left shoulder and arms bare.
    for (const z of [0.118, -0.112]) {
      const band = mesh(rig.chest, new THREE.BoxGeometry(0.075, 0.3, 0.028), mats.scarf, out, -0.02, 0.1, z);
      band.rotation.z = z > 0 ? 0.6 : -0.6;
      const fold = mesh(rig.chest, new THREE.BoxGeometry(0.075, 0.012, 0.03), mats.skirt, out, -0.02, 0.1, z + (z > 0 ? 0.002 : -0.002));
      fold.rotation.z = z > 0 ? 0.6 - Math.PI / 2 : -0.6 + Math.PI / 2;
    }
    mesh(rig.chest, sphereShell(0.07, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.scarf, out, -0.14, 0.17, 0, 1, 0.75, 1).rotation.z = 0.5;
    mesh(rig.hips, skirtGeometry(0.14, 0.2, 0.24, 10), mats.scarf, out, 0, -0.04, 0, 1, 1, 0.86);
    const sash = mesh(rig.hips, new THREE.TorusGeometry(0.14, 0.022, 6, 20), mats.skirt, out, 0, 0.02, 0, 1, 1, 0.86);
    sash.rotation.x = Math.PI / 2;
    mesh(rig.hips, new THREE.BoxGeometry(0.06, 0.2, 0.015), mats.skirt, out, 0.03, -0.16, 0.13);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.07, 0.055), mats.skin, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.055, 0.04), mats.skin, out);
  } else if (outfit === 'samurai') {
    // A masked warrior's armour (reference: the oni on the temple stair): a dark robe and divided skirt to
    // the boots, a wide sash knotted in front, lacquered plates in rows on the shoulders and over the hips,
    // and studded bracers.
    mesh(rig.hips, new THREE.CylinderGeometry(0.15, 0.3, 0.8, 18, 2, true), mats.skirt, out, 0, -0.36, 0, 1, 1, 0.82);
    for (const thigh of [rig.thighL, rig.thighR]) mesh(thigh, limbGeometry(0.43, 0.08, 0.065), mats.skirt, out);
    for (const shin of [rig.shinL, rig.shinR]) mesh(shin, limbGeometry(0.42, 0.06, 0.045), mats.legs, out);
    const obi = mesh(rig.hips, new THREE.CylinderGeometry(0.15, 0.15, 0.13, 18), mats.leather, out, 0, 0.04, 0, 1, 1, 0.84);
    obi.castShadow = true;
    mesh(rig.hips, new THREE.SphereGeometry(0.045, 8, 6), mats.leather, out, -0.03, 0.05, 0.13, 1.3, 1, 0.7);
    mesh(rig.hips, new THREE.BoxGeometry(0.05, 0.22, 0.02), mats.leather, out, -0.045, -0.08, 0.13);
    // Kusazuri: four rows of plates on the front and sides of the hips.
    for (const [x, z, yaw] of [[0, 0.14, 0], [0.14, 0.02, Math.PI / 2], [-0.14, 0.02, -Math.PI / 2]] as const) {
      for (let r = 0; r < 4; r++) {
        const plate = mesh(rig.hips, new THREE.BoxGeometry(0.19, 0.075, 0.02), mats.armor, out, x * (1 + r * 0.06), -0.08 - r * 0.075, z * (1 + r * 0.06));
        plate.rotation.set(0.12, yaw, 0);
        const rim = mesh(rig.hips, new THREE.BoxGeometry(0.19, 0.008, 0.024), mats.gold, out, x * (1 + r * 0.06), -0.115 - r * 0.075, z * (1 + r * 0.06));
        rim.rotation.set(0.12, yaw, 0);
      }
    }
    // Long black hair falling in front of the shoulders, either side of the mask.
    for (const sd of [1, -1]) {
      const lock = mesh(rig.head, new THREE.BoxGeometry(0.045, 0.4, 0.035), mats.hair, out, sd * 0.1, -0.14, 0.045, 1, 1, 1, true);
      lock.rotation.set(0.12, 0, sd * 0.06);
    }
    // The robe's crossed collar, left over right, edged in gold.
    for (const [x, rz] of [[0.035, -0.55], [-0.035, 0.55]] as const) {
      mesh(rig.chest, new THREE.BoxGeometry(0.05, 0.26, 0.016), mats.topDark, out, x, 0.11, 0.118).rotation.z = rz;
      mesh(rig.chest, new THREE.BoxGeometry(0.008, 0.26, 0.018), mats.gold, out, x + (rz < 0 ? 0.024 : -0.024), 0.11, 0.122).rotation.z = rz;
    }
    // Sode: big rows of lacquered plates hanging from each shoulder.
    for (const upper of [rig.upperArmL, rig.upperArmR]) {
      for (let r = 0; r < 5; r++) {
        mesh(upper, new THREE.BoxGeometry(0.18, 0.058, 0.17), mats.armor, out, 0, 0.0 - r * 0.058, 0, 1 + r * 0.04, 1, 1 + r * 0.04);
        mesh(upper, new THREE.BoxGeometry(0.185, 0.008, 0.175), mats.gold, out, 0, -0.03 - r * 0.058, 0, 1 + r * 0.04, 1, 1 + r * 0.04);
      }
      const sleeve = new THREE.CylinderGeometry(0.055, 0.07, 0.26, 12, 1, true);
      sleeve.translate(0, -0.13, 0);
      mesh(upper, sleeve, mats.top, out);
    }
    for (const fore of [rig.foreArmL, rig.foreArmR]) {
      mesh(fore, new THREE.CylinderGeometry(0.064, 0.056, 0.16, 12), mats.armor, out, 0, -0.11, 0);
      mesh(fore, new THREE.TorusGeometry(0.064, 0.008, 4, 14), mats.gold, out, 0, -0.03, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) mesh(fore, new THREE.SphereGeometry(0.009, 5, 4), mats.gold, out, Math.sin(i * 1.57) * 0.064, -0.11, Math.cos(i * 1.57) * 0.064);
    }
  } else if (outfit === 'tunic') {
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
    case 'oni': {
      // An oni mask (reference: the warrior on the temple stair): a red lacquered face with white horns,
      // a red headband with flared ears, glaring white eyes, a scowl of white teeth and painted cheeks.
      const plate = new THREE.SphereGeometry(0.122, 20, 14, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.1, Math.PI * 0.72);
      mesh(h, plate, flat(0xc8201e, THREE.DoubleSide), out, 0, 0.07, 0.014, 1, 1.12, 1.1, true);
      mesh(h, new THREE.CylinderGeometry(0.135, 0.135, 0.05, 20, 1, true), flat(0xd0281e, THREE.DoubleSide), out, 0, HAIR_Y + 0.045, 0, 1, 1, 1.05, true);
      for (const sd of [1, -1]) {
        const ear = mesh(h, new THREE.ConeGeometry(0.035, 0.09, 4), flat(0xd0281e), out, sd * 0.13, HAIR_Y + 0.06, 0.02, 0.5, 1, 1, true);
        ear.rotation.z = -sd * 0.9;
        const horn = mesh(h, new THREE.ConeGeometry(0.018, 0.09, 6), flat(0xf2ead8), out, sd * 0.06, HAIR_Y + 0.11, 0.04, 1, 1, 1, true);
        horn.rotation.set(0.2, 0, -sd * 0.3);
        // Glaring eyes: white, ringed in gold, with a black pupil, standing proud of the lacquer.
        mesh(h, new THREE.SphereGeometry(0.026, 12, 8), flat(0xe2a72e), out, sd * 0.043, 0.092, 0.128, 1.15, 1, 0.45, true);
        mesh(h, new THREE.SphereGeometry(0.022, 12, 8), flat(0xf6f2e8), out, sd * 0.043, 0.092, 0.134, 1.15, 1, 0.45, true);
        mesh(h, new THREE.SphereGeometry(0.01, 10, 6), flat(0x111111), out, sd * 0.043, 0.091, 0.142, 1, 1, 0.4, true);
        const brow = mesh(h, new THREE.BoxGeometry(0.05, 0.012, 0.01), flat(0xf2ead8), out, sd * 0.045, 0.118, 0.13, 1, 1, 1, true);
        brow.rotation.set(0, sd * 0.3, sd * 0.35);
        // Painted cheeks: a green swirl edged in white, and a white stroke up from the eye.
        mesh(h, new THREE.CircleGeometry(0.02, 12), flat(0xf2ead8), out, sd * 0.078, 0.035, 0.126, 1, 1.3, 1, true).rotation.y = sd * 0.6;
        mesh(h, new THREE.CircleGeometry(0.014, 12), flat(0x2a8a5a), out, sd * 0.079, 0.035, 0.128, 1, 1.3, 1, true).rotation.y = sd * 0.6;
        mesh(h, new THREE.BoxGeometry(0.008, 0.05, 0.008), flat(0xf2ead8), out, sd * 0.06, 0.135, 0.126, 1, 1, 1, true).rotation.z = sd * 0.5;
      }
      mesh(h, new THREE.BoxGeometry(0.06, 0.012, 0.012), flat(0xf2ead8), out, 0, 0.135, 0.128, 1, 1, 1, true);
      mesh(h, new THREE.SphereGeometry(0.022, 8, 6), flat(0xb01818), out, 0, 0.055, 0.14, 1, 1.4, 1, true);
      mesh(h, new THREE.BoxGeometry(0.07, 0.022, 0.012), flat(0xf6f2e8), out, 0, 0.012, 0.128, 1, 1, 1, true);
      mesh(h, new THREE.BoxGeometry(0.075, 0.006, 0.014), flat(0x1a0a0a), out, 0, 0.012, 0.13, 1, 1, 1, true);
      break;
    }
    case 'none':
      break;
  }
  return out;
}

/** What the figure carries: a clay pendant on a cord at the chest, or a toy rattle in the right hand. */
export function buildCharm(kind: 'pendant' | 'rattle', rig: Humanoid): BuiltParts {
  const out: BuiltParts = { meshes: [], head: [], sway: [] };
  if (kind === 'pendant') {
    const cord = mesh(rig.chest, new THREE.TorusGeometry(0.1, 0.004, 4, 20, Math.PI), flat(0x8a6a4a), out, 0, 0.17, 0.06, 1, 1.2, 1);
    cord.rotation.set(0.25, 0, Math.PI);
    mesh(rig.chest, new THREE.BoxGeometry(0.06, 0.035, 0.018), flat(0xc87a5a), out, 0, 0.065, 0.13);
    mesh(rig.chest, new THREE.BoxGeometry(0.014, 0.022, 0.016), flat(0xc87a5a), out, 0.024, 0.045, 0.13);
    mesh(rig.chest, new THREE.BoxGeometry(0.014, 0.022, 0.016), flat(0xc87a5a), out, -0.024, 0.045, 0.13);
  } else {
    // Little gold hoops in the ears.
    for (const sd of [1, -1]) mesh(rig.head, new THREE.TorusGeometry(0.012, 0.003, 4, 10), flat(0xe2a72e), out, sd * 0.108, 0.035, 0.0, 1, 1, 1, true).rotation.y = Math.PI / 2;
    const stick = mesh(rig.handR, new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), flat(0xd8b070), out, 0, -0.08, 0.02);
    stick.castShadow = false;
    [0xe060a0, 0xf2c22e, 0x2aa86a, 0x8a5ad8].forEach((c, i) => mesh(rig.handR, new THREE.CylinderGeometry(0.03 - i * 0.004, 0.03 - i * 0.004, 0.018, 12), flat(c), out, 0, -0.15 - i * 0.02, 0.02));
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
