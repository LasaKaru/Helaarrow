import * as THREE from 'three';
import { toonUnique, flat } from '../render/Materials';

export type VehicleKind = 'tuktuk' | 'jeep';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  /** Wheel positions in chassis space (x right… note: +X is the vehicle's left). */
  wheels: [number, number, number][];
  wheelRadius: number;
  /** Rest height of the chassis origin above the ground. */
  rideHeight: number;
  maxSpeed: number;
  accel: number;
  brake: number;
  grip: number;
  wheelbase: number;
  maxSteer: number;
  radius: number;
  seat: [number, number, number];
  /** Where the driver's hands go (chassis space). */
  handL: [number, number, number];
  handR: [number, number, number];
  color: number;
}

export const SPECS: Record<VehicleKind, VehicleSpec> = {
  tuktuk: {
    kind: 'tuktuk', name: 'Tuk-tuk', wheels: [[0, 0, 1.05], [0.62, 0, -0.75], [-0.62, 0, -0.75]], wheelRadius: 0.28,
    rideHeight: 0.42, maxSpeed: 19, accel: 9, brake: 18, grip: 7, wheelbase: 1.8, maxSteer: 0.6, radius: 1.2,
    seat: [0, 0.55, 0.25], handL: [0.28, 1.15, 0.78], handR: [-0.28, 1.15, 0.78], color: 0x1f7a3a,
  },
  jeep: {
    kind: 'jeep', name: 'Highland Jeep', wheels: [[0.85, 0, 1.35], [-0.85, 0, 1.35], [0.85, 0, -1.35], [-0.85, 0, -1.35]], wheelRadius: 0.42,
    rideHeight: 0.62, maxSpeed: 27, accel: 12, brake: 22, grip: 9, wheelbase: 2.7, maxSteer: 0.5, radius: 1.8,
    seat: [0.42, 0.75, -0.1], handL: [0.62, 1.32, 0.45], handR: [0.24, 1.32, 0.45], color: 0x5a6a3a,
  },
};

export interface VehicleRig {
  root: THREE.Group;
  /** Chassis body (pitches/rolls on the suspension). */
  body: THREE.Group;
  /** Wheel pivots (spin on X); front wheels steer on Y via `steer`. */
  wheels: THREE.Group[];
  steer: THREE.Group[];
  handlebar: THREE.Object3D | null;
  materials: THREE.Material[];
}

function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);

function wheel(parent: THREE.Object3D, r: number, width: number, tyre: THREE.Material, hub: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  parent.add(g);
  const t = new THREE.CylinderGeometry(r, r, width, 18);
  t.rotateZ(Math.PI / 2);
  add(g, t, tyre, 0, 0, 0);
  const h = new THREE.CylinderGeometry(r * 0.55, r * 0.55, width + 0.02, 8);
  h.rotateZ(Math.PI / 2);
  add(g, h, hub, 0, 0, 0);
  // Spokes so rotation reads clearly.
  for (let i = 0; i < 3; i++) add(g, BOX, tyre, 0, 0, 0, width + 0.04, r * 0.9, 0.05).rotation.x = (i * Math.PI) / 3;
  return g;
}

/**
 * Procedural vehicles: the Sri Lankan three-wheeler (tuk-tuk) with its
 * canvas roof and chrome trim, and an open-top highland jeep.
 */
export function buildVehicle(kind: VehicleKind, color?: number): VehicleRig {
  const spec = SPECS[kind];
  const paint = toonUnique(color ?? spec.color);
  const dark = toonUnique(0x1a1a1e);
  const chrome = toonUnique(0xcfd2d6);
  const seatMat = toonUnique(0x7a1f2a);
  const yellow = toonUnique(0xf2c22e);
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfd8e0, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const wheels: THREE.Group[] = [];
  const steer: THREE.Group[] = [];
  let handlebar: THREE.Object3D | null = null;

  if (kind === 'tuktuk') {
    // Floor pan and rear body.
    add(body, BOX, paint, 0, 0.18, -0.35, 1.32, 0.42, 1.55);
    // Front cowl tapering to the nose.
    const cowl = new THREE.CylinderGeometry(0.42, 0.62, 0.9, 4, 1);
    cowl.rotateY(Math.PI / 4);
    add(body, cowl, paint, 0, 0.55, 0.78, 1.15, 1, 0.8);
    // Canvas roof frame + roof.
    for (const [x, z] of [[0.62, 0.42], [-0.62, 0.42], [0.62, -1.08], [-0.62, -1.08]]) add(body, BOX, dark, x, 1.05, z, 0.05, 1.3, 0.05);
    const roof = new THREE.CylinderGeometry(0.9, 0.9, 1.65, 18, 1, false, -Math.PI / 2, Math.PI);
    roof.rotateZ(Math.PI / 2);
    roof.rotateY(Math.PI / 2);
    add(body, roof, dark, 0, 1.68, -0.32, 0.75, 0.32, 1);
    // Windscreen and headlamp.
    add(body, BOX, glass, 0, 1.15, 0.52, 1.1, 0.75, 0.03).rotation.x = -0.18;
    add(body, new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), chrome, 0, 0.82, 1.18).rotation.x = Math.PI / 2;
    add(body, new THREE.CircleGeometry(0.09, 14), flat(0xfffbe0), 0, 0.82, 1.225);
    // Yellow trim stripe and rear bench.
    add(body, BOX, yellow, 0, 0.42, -0.35, 1.34, 0.06, 1.57);
    add(body, BOX, seatMat, 0, 0.6, -0.75, 1.18, 0.2, 0.55);
    add(body, BOX, seatMat, 0, 0.92, -1.02, 1.18, 0.55, 0.12);
    add(body, BOX, seatMat, 0, 0.55, 0.22, 0.42, 0.14, 0.42);
    // Handlebar on the front fork.
    const fork = new THREE.Group();
    fork.position.set(0, 0.95, 0.72);
    body.add(fork);
    add(fork, BOX, chrome, 0, 0, 0, 0.75, 0.04, 0.04);
    add(fork, BOX, dark, 0.36, 0, 0, 0.12, 0.06, 0.06);
    add(fork, BOX, dark, -0.36, 0, 0, 0.12, 0.06, 0.06);
    handlebar = fork;
    // Mudguard over the single front wheel.
    const guard = new THREE.TorusGeometry(spec.wheelRadius + 0.05, 0.04, 6, 12, Math.PI);
    guard.rotateY(Math.PI / 2);
    const fs = new THREE.Group();
    fs.position.set(...spec.wheels[0]);
    body.add(fs);
    add(fs, guard, paint, 0, 0, 0);
    const w = wheel(fs, spec.wheelRadius, 0.16, dark, chrome);
    steer.push(fs);
    wheels.push(w);
    for (const p of spec.wheels.slice(1)) {
      const g = new THREE.Group();
      g.position.set(...p);
      body.add(g);
      wheels.push(wheel(g, spec.wheelRadius, 0.18, dark, chrome));
    }
  } else {
    // Jeep: tub body, bonnet, grille, roll bar, spare tyre, seats.
    add(body, BOX, paint, 0, 0.35, -0.25, 1.75, 0.6, 2.8);
    add(body, BOX, paint, 0, 0.5, 1.45, 1.65, 0.45, 1.1);
    add(body, BOX, dark, 0, 0.45, 2.02, 1.4, 0.4, 0.04);
    for (const s of [1, -1]) {
      add(body, new THREE.CylinderGeometry(0.12, 0.12, 0.06, 14), chrome, s * 0.55, 0.55, 2.04).rotation.x = Math.PI / 2;
      add(body, new THREE.CircleGeometry(0.1, 14), flat(0xfffbe0), s * 0.55, 0.55, 2.075);
      // Fenders.
      add(body, BOX, dark, s * 0.9, 0.62, 1.35, 0.18, 0.06, 1.0);
      add(body, BOX, dark, s * 0.9, 0.62, -1.35, 0.18, 0.06, 1.0);
    }
    add(body, BOX, glass, 0, 1.05, 0.88, 1.5, 0.55, 0.03).rotation.x = -0.25;
    add(body, BOX, chrome, 0, 0.78, 0.88, 1.55, 0.04, 0.06);
    // Roll bar.
    for (const s of [1, -1]) add(body, BOX, dark, s * 0.82, 1.15, -0.65, 0.06, 1.2, 0.06);
    add(body, BOX, dark, 0, 1.75, -0.65, 1.7, 0.06, 0.06);
    // Seats.
    for (const s of [1, -1]) {
      add(body, BOX, seatMat, s * 0.42, 0.75, -0.1, 0.55, 0.15, 0.55);
      add(body, BOX, seatMat, s * 0.42, 1.05, -0.38, 0.55, 0.55, 0.12);
    }
    // Spare tyre on the tailgate.
    const spare = new THREE.TorusGeometry(0.34, 0.12, 8, 18);
    add(body, spare, dark, 0, 0.75, -1.72);
    // Steering wheel.
    const sw = new THREE.Group();
    sw.position.set(0.42, 1.22, 0.42);
    sw.rotation.x = -0.9;
    body.add(sw);
    add(sw, new THREE.TorusGeometry(0.18, 0.025, 6, 16), dark, 0, 0, 0);
    handlebar = sw;
    for (let i = 0; i < 4; i++) {
      const p = spec.wheels[i];
      const g = new THREE.Group();
      g.position.set(...p);
      body.add(g);
      wheels.push(wheel(g, spec.wheelRadius, 0.3, dark, chrome));
      if (i < 2) steer.push(g);
    }
  }
  return { root, body, wheels, steer, handlebar, materials: [paint, dark, chrome, seatMat, yellow, glass] };
}
