import * as THREE from 'three';
import { flat, toonUniqueClean } from '../render/Materials';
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
  const metal = toonUniqueClean(def.metal);
  const trim = toonUniqueClean(def.trim);
  const wood = toonUniqueClean(0x4a2e1e);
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
  } else if (id === 'katana') {
    // Cord-wrapped grip, a round tsuba and a long, gently curved blade.
    add(new THREE.CylinderGeometry(0.02, 0.022, 0.26, 8), dark, 0, -0.05, 0);
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.022, 0.004, 4, 8), trim, 0, -0.15 + i * 0.05, 0).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 16), trim, 0, 0.09, 0);
    add(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 8), toonUniqueClean(0xc8a040), 0, 0.11, 0);
    const shape = new THREE.Shape();
    shape.moveTo(-0.016, 0);
    shape.quadraticCurveTo(-0.01, 0.5, 0.03, 0.92);
    shape.lineTo(0.02, 1.0);
    shape.quadraticCurveTo(0.028, 0.5, 0.018, 0);
    shape.lineTo(-0.016, 0);
    const blade = add(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 12 }), metal, 0, 0.12, -0.003);
    blade.rotation.y = Math.PI / 2;
    // The hamon: a pale temper line along the edge.
    add(new THREE.BoxGeometry(0.003, 0.7, 0.012), flat(0xffffff), 0, 0.5, 0.012);
  } else if (id === 'woldo') {
    // A long red-lacquered haft, a dragon-mouth collar and a broad crescent blade.
    add(new THREE.CylinderGeometry(0.024, 0.026, 1.9, 8), toonUniqueClean(0x7a1a14), 0, 0.3, 0);
    add(new THREE.CylinderGeometry(0.036, 0.03, 0.1, 8), trim, 0, 1.26, 0);
    const crescent = new THREE.Shape();
    crescent.moveTo(0, 0);
    crescent.quadraticCurveTo(0.2, 0.18, 0.12, 0.58);
    crescent.quadraticCurveTo(0.06, 0.32, -0.05, 0.06);
    crescent.lineTo(0, 0);
    const b = add(new THREE.ExtrudeGeometry(crescent, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 10 }), metal, 0, 1.3, -0.006);
    b.rotation.y = Math.PI / 2;
    add(new THREE.ConeGeometry(0.02, 0.08, 5), trim, 0, 1.34, -0.07).rotation.x = -Math.PI / 2;
    add(new THREE.ConeGeometry(0.03, 0.08, 6), trim, 0, -0.68, 0).rotation.x = Math.PI;
  } else if (id === 'shuriken') {
    // A four-pointed iron star held between the fingers.
    const star = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, r = i % 2 === 0 ? 0.08 : 0.022;
      if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, 0.01, 0, Math.PI * 2, true);
    star.holes.push(hole);
    add(new THREE.ExtrudeGeometry(star, { depth: 0.006, bevelEnabled: false }), metal, 0, 0.08, -0.003);
    add(new THREE.TorusGeometry(0.014, 0.003, 4, 10), trim, 0, 0.08, 0.004);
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
  if (id === 'shuriken') {
    g.children.forEach((c) => c.position.y -= 0.08);
    g.scale.setScalar(1.8);
  }
  return g;
}
