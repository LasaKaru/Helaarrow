import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Procedural body-part geometry. Everything is generated from profiles so the
 * game ships with zero model downloads and any part can be re-proportioned
 * from data (body sliders, Yaksha variants).
 */

const cache = new Map<string, THREE.BufferGeometry>();
const shared = new WeakSet<THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
    shared.add(g);
  }
  return g;
}

/**
 * Free GPU buffers owned by a character hierarchy, keeping shared cached
 * part geometries alive for the next spawn.
 */
export function disposeOwnedGeometry(root: THREE.Object3D): void {
  root.traverse((o) => {
    // Meshes and lines (the bowstring) own their geometry unless it comes from the shared part cache.
    const mesh = o as THREE.Mesh;
    if ((mesh.isMesh || (o as THREE.Line).isLine) && !shared.has(mesh.geometry)) mesh.geometry.dispose();
  });
}

/** Tapered limb running from y=0 down to y=-len, with rounded ends. */
export function limbGeometry(len: number, r0: number, r1: number, segments = 12): THREE.BufferGeometry {
  return cached(`limb|${len}|${r0}|${r1}|${segments}`, () => {
    // A rounded cap at each end and, between them, a muscle's curve (V3): the limb swells a
    // little below its top (a thigh, a calf, a forearm) before it narrows to the joint.
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 4; i++) {
      const a = (i / 4) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.sin(a) * r0, Math.cos(a) * r0));
    }
    const long = len > Math.max(r0, r1) * 3;
    if (long) {
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const belly = 1 + 0.2 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.35);
        pts.push(new THREE.Vector2((r0 + (r1 - r0) * t) * belly, -len * t));
      }
    }
    for (let i = long ? 0 : 1; i <= 4; i++) {
      const a = Math.PI / 2 + (i / 4) * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.sin(a) * r1, -len + Math.cos(a) * r1));
    }
    pts[0].x = 0.0001;
    pts[pts.length - 1].x = 0.0001;
    return new THREE.LatheGeometry(pts, segments);
  });
}

/** Lathe from a radius profile [radius, y][] (bottom → top). */
export function latheGeometry(key: string, profile: [number, number][], segments = 14): THREE.BufferGeometry {
  return cached(`lathe|${key}`, () => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), segments));
}

/** Pleated skirt: open cone with alternating hem depth. */
export function skirtGeometry(rTop: number, rBottom: number, height: number, pleats = 18): THREE.BufferGeometry {
  return cached(`skirt|${rTop}|${rBottom}|${height}|${pleats}`, () => {
    const g = new THREE.CylinderGeometry(rTop, rBottom, height, pleats * 2, 2, true);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = (height / 2 - y) / height; // 0 top → 1 bottom
      const x = p.getX(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const pleat = Math.sign(Math.sin(a * pleats)) * 0.012 * t;
      const r = Math.hypot(x, z) + pleat;
      p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    }
    g.computeVertexNormals();
    return g;
  });
}

/** Partial sphere (used for hair caps and fringes). */
export function sphereShell(r: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number, w = 24, h = 14): THREE.BufferGeometry {
  return cached(`shell|${r}|${phiStart}|${phiLength}|${thetaStart}|${thetaLength}`, () =>
    new THREE.SphereGeometry(r, w, h, phiStart, phiLength, thetaStart, thetaLength));
}

/** Simple recurve bow along +Y with limbs curving toward +Z. */
export function bowGeometry(length: number): THREE.BufferGeometry {
  return cached(`bow|${length}`, () => {
    const h = length / 2;
    // String side is z=0 (archer side); limbs bow out toward +Z
    // (the target) and the tips recurve forward.
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, h, 0.0),
      new THREE.Vector3(0, h * 0.86, -0.02),
      new THREE.Vector3(0, h * 0.5, 0.075),
      new THREE.Vector3(0, 0, 0.1),
      new THREE.Vector3(0, -h * 0.5, 0.075),
      new THREE.Vector3(0, -h * 0.86, -0.02),
      new THREE.Vector3(0, -h, 0.0),
    ]);
    return new THREE.TubeGeometry(curve, 40, 0.022, 6, false);
  });
}

/** Spiked club along +Y (grip at origin). */
export function clubGeometry(length: number, radius: number): THREE.BufferGeometry {
  return cached(`club|${length}|${radius}`, () => {
    const body = new THREE.CylinderGeometry(radius, radius * 0.35, length, 10);
    body.translate(0, length / 2 - 0.15, 0);
    const parts: THREE.BufferGeometry[] = [body.toNonIndexed()];
    const spike = new THREE.ConeGeometry(radius * 0.32, radius * 0.9, 5);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let ring = 0; ring < 7; ring++) {
      const y = length * (0.35 + ring * 0.1) - 0.15;
      const rr = radius * (0.35 + (0.65 * (ring + 3.5)) / 10);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + ring * 0.5;
        const dir = new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)).normalize();
        q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        m.compose(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr), q, new THREE.Vector3(1, 1, 1));
        parts.push(spike.clone().toNonIndexed().applyMatrix4(m));
      }
    }
    const merged = mergeNonIndexed(parts);
    merged.computeVertexNormals();
    return merged;
  });
}

function mergeNonIndexed(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array as Float32Array, o);
    o += g.attributes.position.count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return out;
}

/** Arrow (shaft + head + fletching) along +Z, nock at origin. */
export function arrowGeometry(): THREE.BufferGeometry {
  return cached('arrow', () => {
    const parts: THREE.BufferGeometry[] = [];
    const shaft = new THREE.CylinderGeometry(0.008, 0.008, 0.78, 5);
    shaft.rotateX(Math.PI / 2);
    shaft.translate(0, 0, 0.39);
    parts.push(shaft.toNonIndexed());
    const head = new THREE.ConeGeometry(0.022, 0.08, 4);
    head.rotateX(Math.PI / 2);
    head.translate(0, 0, 0.82);
    parts.push(head.toNonIndexed());
    for (let k = 0; k < 3; k++) {
      const f = new THREE.PlaneGeometry(0.12, 0.035);
      f.translate(0, 0.024, 0);
      f.rotateY(Math.PI / 2);
      f.rotateZ((k / 3) * Math.PI * 2);
      f.translate(0, 0, 0.08);
      parts.push(f.toNonIndexed());
    }
    const m = mergeNonIndexed(parts);
    m.computeVertexNormals();
    return m;
  });
}

/**
 * Draw-call reduction for rigs: merge every bone's static child meshes that
 * share a material (and shadow flags) into one mesh. Bones keep animating;
 * only the decorative pieces glued to each bone are combined. Meshes in
 * `keep` (toggled or animated on their own) are left alone.
 */
export function mergeRigParts(root: THREE.Object3D, keep: ReadonlySet<THREE.Object3D> = new Set()): number {
  const nodes: THREE.Object3D[] = [];
  root.traverse((o) => nodes.push(o));
  let saved = 0;
  for (const node of nodes) {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const c of node.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || keep.has(m) || m.children.length > 0 || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.visible) continue;
      if (Array.isArray(m.material)) continue;
      const key = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}`;
      let list = groups.get(key);
      if (!list) groups.set(key, (list = []));
      list.push(m);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      for (const m of list) {
        m.updateMatrix();
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        g = g.applyMatrix4(m.matrix);
        geos.push(g);
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const first = list[0];
      const mesh = new THREE.Mesh(merged, first.material);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder;
      node.add(mesh);
      for (const m of list) {
        node.remove(m);
        if (!shared.has(m.geometry)) m.geometry.dispose();
      }
      saved += list.length - 1;
    }
  }
  return saved;
}
