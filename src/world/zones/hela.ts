import * as THREE from 'three';
import type { GeoBatch } from '../GeoBatch';

/**
 * Shapes of the Hela kingdom (Act X): the peacock that carried King Ravana's
 * chariot, carved in stone or cast in gold, and the lion-footed pillars of his
 * halls. Shared by Lankapura's landmarks and its city, Alakamandawa.
 */

/**
 * A peacock statue facing +Z (yaw turns it), `s` metres to the crest: a body
 * on a plinth, an arched neck, a crest, and a tail fanned up behind it.
 */
export function peacock(B: GeoBatch, body: THREE.Material, gold: THREE.Material, x: number, y: number, z: number, yaw: number, s = 1): void {
  // Statue frame (position, heading, size) times each part's own placement, so parts tilt in the statue's frame.
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s));
  const part = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, lx: number, ly: number, lz: number, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1): void => {
    part.compose(new THREE.Vector3(lx, ly, lz), q.setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));
    B.addMatrix(g, m, part.premultiply(frame));
  };
  add(new THREE.BoxGeometry(1, 0.3, 1.4), gold, 0, 0.15, 0);
  add(new THREE.SphereGeometry(0.42, 12, 8), body, 0, 0.75, 0.05, 0, 0, 1, 0.9, 1.4);
  add(new THREE.CylinderGeometry(0.1, 0.18, 0.8, 8), body, 0, 1.25, 0.45, 0.45);
  add(new THREE.SphereGeometry(0.14, 10, 8), body, 0, 1.65, 0.62);
  add(new THREE.ConeGeometry(0.04, 0.18, 6), gold, 0, 1.63, 0.8, Math.PI / 2);
  for (let i = -1; i <= 1; i++) add(new THREE.SphereGeometry(0.04, 6, 5), gold, i * 0.05, 1.88, 0.58);
  // The tail: a fan of seven feathers rising behind, each tipped with a golden eye.
  for (let i = 0; i < 7; i++) {
    const a = -1.1 + (i / 6) * 2.2;
    const fx = Math.sin(a) * 0.9, fy = 0.75 + Math.cos(a) * 0.9;
    add(new THREE.BoxGeometry(0.14, 1.5, 0.05), body, fx * 0.55, 0.75 + (fy - 0.75) * 0.55, -0.5, -0.25, -a);
    add(new THREE.SphereGeometry(0.11, 8, 6), gold, fx, fy + 0.25, -0.6, 0, 0, 1, 1.3, 0.4);
  }
}

/** A lion-footed pillar `h` metres tall with a capital of dwarves (gana) holding up the beam. */
export function helaPillar(B: GeoBatch, stone: THREE.Material, gold: THREE.Material, x: number, y: number, z: number, h: number, r = 0.35): void {
  B.add(new THREE.BoxGeometry(r * 3, 0.4, r * 3), stone, x, y + 0.2, z);
  B.add(new THREE.CylinderGeometry(r, r * 1.1, h - 1, 8), stone, x, y + 0.4 + (h - 1) / 2, z);
  B.add(new THREE.CylinderGeometry(r * 1.6, r * 1.1, 0.4, 8), gold, x, y + h - 0.4, z);
  B.add(new THREE.BoxGeometry(r * 3.2, 0.25, r * 3.2), stone, x, y + h - 0.1, z);
}
