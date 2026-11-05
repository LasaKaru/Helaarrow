import * as THREE from 'three';
import { flat, toonUniqueClean } from '../render/Materials';
import { HorseModel } from '../characters/HorseModel';
import { ElephantModel } from '../characters/ElephantModel';

export type VehicleKind = 'tuktuk' | 'jeep' | 'bike' | 'oruwa' | 'balloon' | 'horse' | 'carriage' | 'elephant' | 'sloop' | 'sampan' | 'monara';

/** Flying vehicles: the balloon drifts, the Dandu Monara flies (Act X). */
export function flies(kind: VehicleKind): boolean {
  return kind === 'balloon' || kind === 'monara';
}

/** Boats float on the zone's water and stop at the shore. */
export function floats(kind: VehicleKind): boolean {
  return kind === 'oruwa' || kind === 'sloop' || kind === 'sampan';
}

/** Mounts are animals (or drawn by them): hoofbeats instead of an engine, a call instead of a horn. */
export const MOUNTS: readonly VehicleKind[] = ['horse', 'carriage', 'elephant'];
export function isMount(kind: VehicleKind): boolean {
  return MOUNTS.includes(kind);
}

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
  bike: {
    kind: 'bike', name: 'Motorbike', wheels: [[0, 0, 0.72], [0, 0, -0.66]], wheelRadius: 0.34,
    rideHeight: 0.5, maxSpeed: 32, accel: 15, brake: 24, grip: 8, wheelbase: 1.4, maxSteer: 0.55, radius: 0.8,
    seat: [0, 0.62, -0.18], handL: [0.3, 1.0, 0.42], handR: [-0.3, 1.0, 0.42], color: 0xb5121b,
  },
  oruwa: {
    kind: 'oruwa', name: 'Oruwa canoe', wheels: [[0, 0, 1.8], [0, 0, -1.8], [1.3, 0, 0]], wheelRadius: 0.3,
    rideHeight: 0.22, maxSpeed: 9, accel: 4, brake: 6, grip: 3, wheelbase: 3, maxSteer: 0.8, radius: 1.3,
    seat: [0, 0.3, -0.6], handL: [0.35, 0.75, 0.15], handR: [-0.35, 0.75, 0.15], color: 0x8a5a3a,
  },
  sampan: {
    kind: 'sampan', name: 'Sampan', wheels: [[0, 0, 2.0], [0, 0, -2.0], [0.8, 0, 0], [-0.8, 0, 0]], wheelRadius: 0.3,
    rideHeight: 0.25, maxSpeed: 11, accel: 4.5, brake: 6, grip: 3.2, wheelbase: 3.2, maxSteer: 0.75, radius: 1.5,
    seat: [0, 0.45, -1.6], handL: [0.2, 1.05, -2.05], handR: [-0.05, 1.0, -2.25], color: 0x6a4a2a,
  },
  balloon: {
    kind: 'balloon', name: 'Hot-air balloon', wheels: [[0, 0, 0]], wheelRadius: 0.3,
    rideHeight: 0.15, maxSpeed: 8, accel: 2.5, brake: 3, grip: 1, wheelbase: 2, maxSteer: 0.6, radius: 1.4,
    seat: [0, 0.35, -0.3], handL: [0.35, 1.25, 0.25], handR: [-0.35, 1.25, 0.25], color: 0xe0102f,
  },
  monara: {
    kind: 'monara', name: 'Dandu Monara', wheels: [[0, 0, 0]], wheelRadius: 0.3,
    rideHeight: 0.2, maxSpeed: 34, accel: 10, brake: 12, grip: 2, wheelbase: 3, maxSteer: 0.6, radius: 2.2,
    seat: [0, 2.12, -0.4], handL: [0.3, 2.55, 0.15], handR: [-0.3, 2.55, 0.15], color: 0x1e5aa8,
  },
  sloop: {
    kind: 'sloop', name: 'Harbour sloop', wheels: [[0, 0, 2.2], [0, 0, -2.0], [1.1, 0, 0], [-1.1, 0, 0]], wheelRadius: 0.3,
    rideHeight: 0.3, maxSpeed: 13, accel: 5, brake: 7, grip: 3.5, wheelbase: 3.4, maxSteer: 0.7, radius: 1.8,
    seat: [0, 0.75, -1.7], handL: [0.12, 1.25, -1.15], handR: [-0.12, 1.25, -1.15], color: 0x1e3bd6,
  },
  horse: {
    kind: 'horse', name: 'Horse', wheels: [[0.2, 0, 0.62], [-0.2, 0, 0.62], [0.2, 0, -0.62], [-0.2, 0, -0.62]], wheelRadius: 0.4,
    rideHeight: 0.4, maxSpeed: 19, accel: 8, brake: 16, grip: 11, wheelbase: 1.3, maxSteer: 0.62, radius: 0.9,
    seat: [0, 1.68, -0.02], handL: [0.14, 1.98, 0.42], handR: [-0.14, 1.98, 0.42], color: 0x6a4024,
  },
  carriage: {
    kind: 'carriage', name: 'Carriage', wheels: [[0.78, 0, -0.55], [-0.78, 0, -0.55], [0.78, 0, -2.2], [-0.78, 0, -2.2]], wheelRadius: 0.55,
    rideHeight: 0.55, maxSpeed: 15, accel: 5.5, brake: 12, grip: 8, wheelbase: 3, maxSteer: 0.5, radius: 1.6,
    seat: [0, 1.62, -0.42], handL: [0.14, 1.85, 0.12], handR: [-0.14, 1.85, 0.12], color: 0x1a2a4a,
  },
  elephant: {
    kind: 'elephant', name: 'Elephant', wheels: [[0.7, 0, 1.05], [-0.7, 0, 1.05], [0.68, 0, -1.22], [-0.68, 0, -1.22]], wheelRadius: 0.6,
    rideHeight: 0.6, maxSpeed: 10, accel: 3.5, brake: 8, grip: 12, wheelbase: 2.3, maxSteer: 0.5, radius: 2.0,
    seat: [0, 3.62, -0.1], handL: [0.32, 3.92, 0.32], handR: [-0.32, 3.92, 0.32], color: 0x6a625e,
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
  /** Animals that walk with the vehicle's speed (mounts and carriage horses). */
  animals: { update(dt: number, speed: number): void; dispose(): void }[];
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
  const paint = toonUniqueClean(color ?? spec.color);
  const dark = toonUniqueClean(0x1a1a1e);
  const chrome = toonUniqueClean(0xcfd2d6);
  const seatMat = toonUniqueClean(0x7a1f2a);
  const yellow = toonUniqueClean(0xf2c22e);
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfd8e0, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const wheels: THREE.Group[] = [];
  const steer: THREE.Group[] = [];
  let handlebar: THREE.Object3D | null = null;
  const animals: VehicleRig['animals'] = [];
  const extra: THREE.Material[] = [];

  if (kind === 'monara') {
    // The Dandu Monara: King Ravana's peacock chariot. A peacock-blue body with a gilded throne on its back,
    // two great wings that beat, and a fan of eyed tail feathers that folds back in flight and opens on the ground.
    const gold = toonUniqueClean(0xe2b23a);
    const green = toonUniqueClean(0x1f7a5a);
    const eye = toonUniqueClean(0x16285a);
    const bronze = toonUniqueClean(0x9a6a2a);
    const red = toonUniqueClean(0xa8222a);
    extra.push(gold, green, eye, bronze, red);
    add(body, new THREE.SphereGeometry(1, 18, 12), paint, 0, 1.45, 0.1, 0.95, 0.8, 1.55);
    add(body, new THREE.SphereGeometry(1, 14, 10), green, 0, 1.35, -0.9, 0.75, 0.55, 0.8);
    const neck = add(body, new THREE.CylinderGeometry(0.22, 0.42, 1.6, 12), paint, 0, 2.25, 1.25);
    neck.rotation.x = 0.45;
    add(body, new THREE.SphereGeometry(0.3, 12, 10), paint, 0, 3.0, 1.62, 1, 1, 1.15);
    const beak = add(body, new THREE.ConeGeometry(0.08, 0.36, 8), gold, 0, 2.97, 1.98);
    beak.rotation.x = Math.PI / 2;
    for (const sx of [0.16, -0.16]) add(body, new THREE.SphereGeometry(0.05, 8, 6), eye, sx, 3.08, 1.82);
    // The crest: a little fan of gold-tipped quills.
    for (let i = -2; i <= 2; i++) {
      const q = add(body, new THREE.CylinderGeometry(0.012, 0.012, 0.45, 4), eye, i * 0.05, 3.42, 1.55);
      q.rotation.set(-0.3, 0, i * 0.18);
      add(body, new THREE.SphereGeometry(0.05, 6, 5), gold, i * 0.13, 3.64, 1.48);
    }
    // Gilded harness bands and the throne car with its canopy posts.
    add(body, new THREE.TorusGeometry(0.88, 0.05, 6, 20), gold, 0, 1.55, 0.55).rotation.y = Math.PI / 2;
    add(body, BOX, gold, 0, 2.05, -0.4, 1.1, 0.18, 1.1);
    add(body, BOX, red, 0, 2.2, -0.4, 0.8, 0.12, 0.8);
    add(body, BOX, gold, 0, 2.7, -0.95, 1.0, 1.1, 0.12);
    for (const sx of [0.52, -0.52]) {
      add(body, BOX, gold, sx, 2.35, -0.4, 0.08, 0.5, 1.0);
      add(body, new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), gold, sx, 2.85, 0.1);
    }
    add(body, new THREE.ConeGeometry(0.8, 0.5, 4), red, 0, 3.7, -0.4).rotation.y = Math.PI / 4;
    add(body, new THREE.SphereGeometry(0.1, 8, 6), gold, 0, 4.0, -0.4);
    // Reins up to the neck.
    for (const sx of [0.3, -0.3]) {
      const r = add(body, new THREE.CylinderGeometry(0.01, 0.01, 1.3, 4), bronze, sx * 0.7, 2.6, 0.75);
      r.rotation.x = 1.1;
    }
    // Legs.
    for (const sx of [0.35, -0.35]) {
      add(body, new THREE.CylinderGeometry(0.06, 0.05, 1.0, 6), gold, sx, 0.55, 0.2);
      add(body, BOX, gold, sx, 0.05, 0.35, 0.18, 0.06, 0.4);
    }
    // Wings: pivots at the shoulders, flat feathered panels reaching out sideways.
    for (const s of [1, -1]) {
      const w = new THREE.Group();
      w.name = s > 0 ? 'wingL' : 'wingR';
      w.position.set(s * 0.75, 1.8, 0.35);
      body.add(w);
      add(w, BOX, paint, s * 1.1, 0, 0, 2.2, 0.08, 1.2);
      add(w, BOX, green, s * 2.4, 0, -0.15, 1.2, 0.06, 0.95);
      for (let f = 0; f < 5; f++) add(w, BOX, f % 2 ? bronze : green, s * (0.6 + f * 0.62), -0.02, -0.75, 0.5, 0.04, 0.6);
    }
    // The tail: fifteen eyed feathers fanned from one root.
    const tail = new THREE.Group();
    tail.name = 'tail';
    tail.position.set(0, 1.6, -1.45);
    body.add(tail);
    const feather = new THREE.BoxGeometry(0.2, 3.2, 0.03).translate(0, 1.6, 0);
    const spot = new THREE.SphereGeometry(0.16, 10, 6);
    for (let i = 0; i < 15; i++) {
      const a = -1.35 + (i / 14) * 2.7;
      const f = new THREE.Group();
      f.rotation.z = a;
      tail.add(f);
      add(f, feather, i % 2 ? green : paint, 0, 0, 0);
      add(f, spot, gold, 0, 3.0, 0.02, 1.3, 1.6, 0.25);
      add(f, spot, eye, 0, 3.0, 0.04, 0.7, 0.9, 0.25);
    }
  } else if (kind === 'sloop') {
    // Planked hull with a pointed bow, deck, mast and lateen sail, a tiller and a bow ink cannon.
    const wood = toonUniqueClean(0x6a4428);
    const hull = new THREE.Shape();
    hull.moveTo(0, 2.6);
    hull.quadraticCurveTo(1.15, 1.2, 1.05, -1.6);
    hull.lineTo(0.85, -2.3);
    hull.lineTo(-0.85, -2.3);
    hull.lineTo(-1.05, -1.6);
    hull.quadraticCurveTo(-1.15, 1.2, 0, 2.6);
    const hg = new THREE.ExtrudeGeometry(hull, { depth: 0.75, bevelEnabled: false });
    hg.rotateX(Math.PI / 2);
    add(body, hg, wood, 0, 0.85, 0);
    add(body, BOX, paint, 0, 0.68, -0.1, 1.95, 0.12, 3.6);
    add(body, BOX, toonUniqueClean(0xc8a87a), 0, 0.86, -0.1, 1.8, 0.04, 3.9);
    const mast = add(body, new THREE.CylinderGeometry(0.06, 0.08, 4.6, 8), wood, 0, 3.1, 0.5);
    mast.name = 'mast';
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0, 3.6);
    sailShape.lineTo(-2.4, 0.2);
    sailShape.lineTo(0, 0);
    const sail = add(body, new THREE.ShapeGeometry(sailShape), toonUniqueClean(0xf2ead8, { side: THREE.DoubleSide }), 0, 1.3, 0.5);
    sail.rotation.y = Math.PI / 2;
    sail.name = 'sail';
    add(body, BOX, wood, 0, 1.3, -0.4, 0.05, 0.05, 2.0);
    // Bow cannon on a swivel.
    const swivel = new THREE.Group();
    swivel.position.set(0, 1.05, 1.75);
    swivel.name = 'cannon';
    body.add(swivel);
    const barrel = new THREE.CylinderGeometry(0.12, 0.16, 0.9, 10);
    barrel.rotateX(Math.PI / 2);
    add(swivel, barrel, dark, 0, 0.12, 0.25);
    add(swivel, BOX, wood, 0, -0.05, 0, 0.35, 0.2, 0.4);
    add(body, BOX, wood, 0, 1.05, -2.15, 0.08, 0.08, 0.7).rotation.x = -0.3;
    handlebar = null;
  } else if (kind === 'horse') {
    const horse = new HorseModel({ coat: color ?? spec.color, mane: 0x1a1210, tack: 'saddle', tackColor: 0x4a2a18 });
    body.add(horse.root);
    animals.push(horse);
  } else if (kind === 'elephant') {
    const el = new ElephantModel({ size: 2.9, skin: color ?? spec.color, tusks: true, caparison: 0xb5121b, canopy: false });
    body.add(el.root);
    animals.push(el);
  } else if (kind === 'carriage') {
    // Two horses in harness ahead of an enclosed cab with a driver's bench.
    for (const sx of [0.45, -0.45]) {
      const h = new HorseModel({ coat: sx > 0 ? 0x2a1a12 : 0x3a2418, mane: 0x111111, tack: 'harness', tackColor: 0x1a1a1a });
      h.root.position.set(sx, 0, 1.75);
      h.root.scale.setScalar(0.95);
      body.add(h.root);
      animals.push(h);
    }
    // Shaft poles from the cab to the horses.
    for (const sx of [0.8, -0.8]) add(body, BOX, dark, sx, 1.05, 0.7, 0.05, 0.05, 2.4);
    const cab = new THREE.Group();
    body.add(cab);
    add(cab, BOX, paint, 0, 1.45, -1.55, 1.45, 1.3, 1.7);
    add(cab, BOX, dark, 0, 2.15, -1.55, 1.55, 0.1, 1.85);
    add(cab, BOX, toonUniqueClean(0xc8a040), 0, 2.24, -1.55, 0.5, 0.08, 0.5);
    for (const sx of [0.73, -0.73]) {
      add(cab, BOX, glass, sx, 1.65, -1.55, 0.02, 0.5, 0.75);
      add(cab, BOX, toonUniqueClean(0xc8a040), sx, 1.25, -1.55, 0.03, 0.05, 1.6);
      // Carriage lamps.
      add(cab, new THREE.BoxGeometry(0.12, 0.2, 0.12), flat(0xffe08a), sx * 1.05, 1.95, -0.72);
    }
    // Driver's box seat up front, footboard and boot.
    add(cab, BOX, seatMat, 0, 1.55, -0.45, 1.0, 0.12, 0.45);
    add(cab, BOX, dark, 0, 1.12, -0.38, 1.1, 0.7, 0.35);
    add(cab, BOX, dark, 0, 0.92, 0.0, 1.1, 0.06, 0.45);
    add(cab, BOX, dark, 0, 0.95, -2.55, 1.2, 0.55, 0.35);
    for (const [i, p] of spec.wheels.entries()) {
      const g = new THREE.Group();
      g.position.set(p[0], spec.wheelRadius, p[2]);
      body.add(g);
      wheels.push(wheel(g, spec.wheelRadius, 0.1, toonUniqueClean(0x2a1a10), toonUniqueClean(0xc8a040)));
      if (i < 2) steer.push(g);
    }
  } else if (kind === 'bike') {
    // Frame, tank, seat, exhaust and a steering head with handlebars.
    add(body, BOX, dark, 0, 0.42, 0, 0.18, 0.2, 1.1).rotation.x = -0.1;
    add(body, new THREE.SphereGeometry(0.22, 12, 8), paint, 0, 0.72, 0.22, 1, 0.8, 1.5);
    add(body, BOX, seatMat, 0, 0.66, -0.22, 0.28, 0.1, 0.6);
    add(body, BOX, paint, 0, 0.62, -0.62, 0.3, 0.12, 0.3);
    const ex = new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8);
    ex.rotateX(Math.PI / 2);
    add(body, ex, chrome, 0.2, 0.35, -0.35);
    const head = new THREE.Group();
    head.position.set(0, 0.75, 0.55);
    body.add(head);
    steer.push(head);
    add(head, BOX, chrome, 0, 0.18, 0, 0.7, 0.05, 0.05);
    add(head, new THREE.SphereGeometry(0.1, 10, 8), yellow, 0, 0.0, 0.12);
    const fork = new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6);
    for (const sx of [0.08, -0.08]) add(head, fork, chrome, sx, -0.3, 0.12).rotation.x = 0.3;
    const front = wheel(new THREE.Group(), spec.wheelRadius, 0.12, dark, chrome);
    const fp = new THREE.Group();
    fp.position.set(0, spec.wheelRadius - spec.rideHeight + 0.5, 0.72);
    body.add(fp);
    fp.add(front);
    steer.push(fp);
    wheels.push(front);
    const rear = wheel(body, spec.wheelRadius, 0.14, dark, chrome);
    rear.position.set(0, spec.wheelRadius - spec.rideHeight + 0.5, -0.66);
    wheels.push(rear);
  } else if (kind === 'oruwa') {
    // Dugout hull, raised washstrakes, outrigger float on two booms, and a paddle.
    const hull = new THREE.CylinderGeometry(0.42, 0.3, 4.4, 14, 1, false, 0, Math.PI);
    hull.rotateX(Math.PI / 2);
    hull.rotateZ(Math.PI);
    add(body, hull, paint, 0, 0.42, 0);
    for (const sx of [1, -1]) add(body, BOX, toonUniqueClean(0x5a3a22), sx * 0.4, 0.55, 0, 0.06, 0.25, 4.0);
    for (const z of [1.1, -1.1]) {
      const boom = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6);
      boom.rotateZ(Math.PI / 2);
      add(body, boom, toonUniqueClean(0x8a6a4a), 0.85, 0.65, z);
    }
    const float = new THREE.CylinderGeometry(0.13, 0.13, 3, 8);
    float.rotateX(Math.PI / 2);
    add(body, float, toonUniqueClean(0x6a4a2a), 1.6, 0.28, 0);
    add(body, BOX, toonUniqueClean(0x8a6a4a), 0, 0.95, 0.4, 0.05, 1.3, 0.05).rotation.z = 0.5;
  } else if (kind === 'sampan') {
    // Flat-bottomed river boat: planked hull with a raised bow, a woven-mat canopy amidships and a sculling oar at the stern.
    const wood = toonUniqueClean(0x8a6a48);
    add(body, BOX, paint, 0, 0.32, -0.2, 1.5, 0.4, 4.2);
    add(body, BOX, paint, 0, 0.42, 2.15, 1.1, 0.4, 0.6).rotation.x = -0.35;
    for (const sx of [1, -1]) add(body, BOX, wood, sx * 0.76, 0.58, -0.1, 0.08, 0.2, 4.4);
    add(body, BOX, wood, 0, 0.53, -0.2, 1.4, 0.04, 3.9);
    const mat = new THREE.CylinderGeometry(0.85, 0.85, 1.8, 14, 1, true, -Math.PI / 2, Math.PI);
    mat.rotateX(Math.PI / 2);
    const canopy = add(body, mat, toonUniqueClean(0xb8a070), 0, 0.6, 0.2);
    (canopy.material as THREE.MeshToonMaterial).side = THREE.DoubleSide;
    for (const z of [-0.65, 0.2, 1.05]) add(body, new THREE.TorusGeometry(0.86, 0.03, 4, 12, Math.PI), wood, 0, 0.6, z);
    const oar = add(body, BOX, wood, 0.1, 0.8, -2.6, 0.06, 0.06, 2.6);
    oar.rotation.x = 0.35;
    add(body, BOX, wood, 0.1, 0.36, -3.75, 0.05, 0.28, 0.5);
    // A paper lantern hanging at the bow.
    add(body, BOX, wood, 0, 1.1, 1.9, 0.04, 0.9, 0.04);
    add(body, new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf2a85a }), 0, 0.62, 1.9, 1, 1.3, 1);
  } else if (kind === 'balloon') {
    // Striped envelope, ropes, wicker basket and a burner that flares.
    const stripes = [paint, yellow, toonUniqueClean(0x1e3bd6), yellow];
    const prof = [[0.2, 0], [1.2, 0.6], [3.4, 2.6], [4.2, 4.6], [4.0, 6.2], [3.0, 7.6], [1.4, 8.4], [0, 8.6]].map(([r, y]) => new THREE.Vector2(r, y));
    const gores = 12;
    for (let i = 0; i < gores; i++) {
      const g = new THREE.LatheGeometry(prof, 6, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores);
      const m = add(body, g, stripes[i % stripes.length], 0, 3.2, 0);
      (m.material as THREE.MeshToonMaterial).side = THREE.DoubleSide;
    }
    add(body, BOX, toonUniqueClean(0x8a6a3a), 0, 0.45, 0, 1.4, 0.9, 1.4);
    add(body, BOX, toonUniqueClean(0x6a4a2a), 0, 0.92, 0, 1.5, 0.08, 1.5);
    for (const [x, z] of [[0.65, 0.65], [-0.65, 0.65], [0.65, -0.65], [-0.65, -0.65]]) {
      const rope = new THREE.CylinderGeometry(0.015, 0.015, 2.5, 4);
      const r = add(body, rope, dark, x * 0.9, 2.15, z * 0.9);
      r.rotation.set(-z * 0.2, 0, x * 0.2);
    }
    add(body, new THREE.CylinderGeometry(0.18, 0.22, 0.3, 10), chrome, 0, 3.2, 0);
    const flame = add(body, new THREE.ConeGeometry(0.22, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0xf2a01e }), 0, 3.85, 0);
    flame.name = 'flame';
    flame.visible = false;
  } else if (kind === 'tuktuk') {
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
  return { root, body, wheels, steer, handlebar, materials: [paint, dark, chrome, seatMat, yellow, glass, ...extra], animals };
}
