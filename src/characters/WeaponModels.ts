import * as THREE from 'three';
import { toonUnique, flat } from '../render/Materials';
import { WEAPONS, type WeaponId } from '../../shared/weapons';

/**
 * Procedural hero weapons (README §7.4). Each model is built along +Y from
 * the grip at the origin, so a hand socket oriented "up = blade direction"
 * holds it correctly. Two-handed hafts start below the grip.
 */
export function buildWeapon(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  g.name = `weapon-${id}`;
  const def = WEAPONS[id];
  const metal = toonUnique(def.metal);
  const trim = toonUnique(def.trim);
  const wood = toonUnique(0x4a2e1e);
  const dark = flat(0x111111);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  if (id === 'kastane') {
    // Grip, knuckle-guard crossbar and a lion-head pommel.
    add(new THREE.CylinderGeometry(0.022, 0.026, 0.15, 8), wood, 0, 0, 0);
    add(new THREE.SphereGeometry(0.04, 10, 8), trim, 0, -0.1, 0).scale.set(1, 0.8, 1.3);
    add(new THREE.BoxGeometry(0.16, 0.02, 0.035), trim, 0, 0.085, 0);
    add(new THREE.TorusGeometry(0.06, 0.008, 6, 12, Math.PI), trim, 0, 0.02, 0.03).rotation.set(0, Math.PI / 2, Math.PI / 2);
    // Slightly curved single-edged blade.
    const shape = new THREE.Shape();
    shape.moveTo(-0.03, 0);
    shape.quadraticCurveTo(-0.045, 0.4, 0.015, 0.76);
    shape.lineTo(0.05, 0.68);
    shape.quadraticCurveTo(0.05, 0.36, 0.034, 0);
    shape.lineTo(-0.03, 0);
    const blade = add(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 10 }), metal, 0, 0.09, -0.004);
    blade.rotation.y = Math.PI / 2;
    // Ink fuller line.
    add(new THREE.BoxGeometry(0.004, 0.5, 0.004), dark, 0, 0.36, 0);
  } else if (id === 'vel') {
    // Haft held near its middle, leaf blade on top, red tassel.
    add(new THREE.CylinderGeometry(0.022, 0.024, 1.75, 8), wood, 0, 0.35, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), trim, 0, 1.22, 0);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0);
    leaf.bezierCurveTo(0.11, 0.08, 0.1, 0.24, 0, 0.42);
    leaf.bezierCurveTo(-0.1, 0.24, -0.11, 0.08, 0, 0);
    const b = add(new THREE.ExtrudeGeometry(leaf, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }), metal, 0, 1.25, -0.005);
    b.castShadow = true;
    add(new THREE.ConeGeometry(0.035, 0.12, 6), trim, 0, 1.16, 0).rotation.x = Math.PI;
    add(new THREE.CylinderGeometry(0.012, 0.03, 0.04, 6), trim, 0, -0.52, 0);
  } else if (id === 'gada') {
    // Haft, gold ribbed head and a spike.
    add(new THREE.CylinderGeometry(0.026, 0.03, 0.95, 8), wood, 0, 0.25, 0);
    add(new THREE.SphereGeometry(0.035, 8, 6), trim, 0, -0.24, 0);
    const head = add(new THREE.SphereGeometry(0.17, 14, 10), metal, 0, 0.82, 0);
    head.scale.set(1, 1.15, 1);
    for (let i = 0; i < 3; i++) {
      const r = add(new THREE.TorusGeometry(0.165 - Math.abs(i - 1) * 0.04, 0.014, 6, 18), trim, 0, 0.72 + i * 0.1, 0);
      r.rotation.x = Math.PI / 2;
    }
    add(new THREE.ConeGeometry(0.04, 0.14, 8), trim, 0, 1.06, 0);
    add(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), trim, 0, 0.62, 0);
  } else if (id === 'chakram') {
    // A flat razor ring held at its rim.
    const ring = add(new THREE.TorusGeometry(0.17, 0.018, 6, 28), metal, 0, 0.17, 0);
    ring.scale.z = 0.5;
    const edge = add(new THREE.TorusGeometry(0.2, 0.006, 4, 28), trim, 0, 0.17, 0);
    edge.scale.z = 0.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = add(new THREE.ConeGeometry(0.014, 0.05, 4), trim, Math.cos(a) * 0.215, 0.17 + Math.sin(a) * 0.215, 0);
      s.rotation.z = a - Math.PI / 2;
    }
  }
  return g;
}

/** A spinning chakram / flying vel used as a projectile (bigger and brighter than the held one). */
export function buildProjectile(id: WeaponId): THREE.Group {
  const g = buildWeapon(id);
  g.traverse((o) => { o.castShadow = false; });
  if (id === 'chakram') {
    g.children.forEach((c) => c.position.y -= 0.17);
    g.scale.setScalar(1.4);
  }
  return g;
}
