import * as THREE from 'three';
import { terrainHeight, MARGIN, HORIZON_SCALE } from '../../../shared/terrain';
import { toonUnique } from '../../render/Materials';
import { rng, TAU } from '../../core/math';
import type { ZoneKit } from './kit';
import { massif, roughen } from './shapes';
import { GeoBatch } from '../GeoBatch';

const BOX = new THREE.BoxGeometry(1, 1, 1);

interface MMats {
  paper: THREE.MeshToonMaterial; paperShade: THREE.MeshToonMaterial; ink: THREE.MeshToonMaterial; pencil: THREE.MeshToonMaterial;
  red: THREE.MeshToonMaterial; blue: THREE.MeshToonMaterial; gold: THREE.MeshToonMaterial; wood: THREE.MeshToonMaterial; leaf: THREE.MeshToonMaterial;
  books: THREE.MeshToonMaterial[]; flame: THREE.Material;
}

function mats(k: ZoneKit): MMats {
  const t = (c: number, b = 0.12): THREE.MeshToonMaterial => k.palette.blend(toonUnique(c), c, 'stone', b);
  return {
    paper: t(0xf6f3ea, 0.08), paperShade: t(0xd8d4ca, 0.1), ink: t(0x161616, 0.02), pencil: t(0x8a8884, 0.1),
    red: t(0xb5121b, 0.04), blue: t(0x1e3bd6, 0.04), gold: k.mats.gold, wood: k.mats.wood, leaf: k.mats.foliage,
    books: [0x8a1f2a, 0x1e3b6a, 0x2f6b34, 0x8a6a2a, 0x5a2a5a].map((c) => t(c, 0.06)), flame: k.mats.glow,
  };
}

/**
 * The Margin of the scroll (README §12.10): a blank sheet stretching to the
 * edge of the world, and above it the last drawn islands drifting in the
 * sky — reached on crow wings. Toward the edge of the page the world fades
 * to bare pencil (kit.sketchAt drives the palette's sketch blend).
 */
export function buildMargin(k: ZoneKit): void {
  const m = mats(k);
  MARGIN.islands.forEach((isl, i) => buildIsland(k, m, i, isl[1], isl[2], isl[3], isl[4]));
  MARGIN.islands.forEach((isl, i) => buildUpdraft(k, m, i, isl[1], isl[2], isl[3], isl[4]));
  buildDesk(k, m);
  buildBlankPage(k, m);
  buildHorizon(k);
  // The further from the inked middle (and the higher up), the more the world is only pencil.
  const ss = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  k.sketchAt = (x, y, z) => Math.min(1, ss(90, 430, Math.hypot(x, z)) * 0.85 + ss(50, 120, y) * 0.25);
}

/** A floating island: a paper disc with a torn rim, a hanging underside of layered paper, and its own feature on top. */
function buildIsland(k: ZoneKit, m: MMats, i: number, x: number, z: number, r: number, y: number): void {
  const B = k.batch;
  const rr = rng(9000 + i * 17);
  // The walkable top and its torn paper rim.
  B.add(new THREE.CylinderGeometry(r, r * 0.96, 1.6, 28), m.paper, x, y - 0.8, z);
  k.colliders.add({ kind: 'cyl', x, z, r, y0: y - 1.6, y1: y });
  for (let j = 0; j < 30; j++) {
    const a = (j / 30) * TAU + rr() * 0.1;
    B.add(BOX, m.paperShade, x + Math.sin(a) * r, y - 0.4 + rr() * 0.3, z + Math.cos(a) * r, rr() * 0.3, a, 0, 2.2, 0.8 + rr() * 0.6, 0.08);
  }
  // The underside: layers of paper narrowing to a curl, ink dripping off the bottom.
  for (let j = 1; j <= 6; j++) B.add(new THREE.CylinderGeometry(r * (1 - j * 0.14), r * (1 - (j - 0.5) * 0.14), 1.4, 20), j % 2 ? m.paperShade : m.paper, x, y - 1.6 - j * 1.6, z, 0, j * 0.4, 0);
  B.add(new THREE.ConeGeometry(r * 0.12, r * 0.5, 10), m.ink, x, y - 12 - r * 0.25, z, Math.PI, 0, 0);
  for (let j = 0; j < 4; j++) B.add(new THREE.CylinderGeometry(0.06, 0.12, 4 + rr() * 6, 6), m.ink, x + (rr() - 0.5) * r, y - 6 - rr() * 4, z + (rr() - 0.5) * r);
  // Faint pencil guide lines down to the page below, as if the island had been measured before it was drawn.
  const g = terrainHeight(x, z);
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * TAU + 0.4;
    const lx = x + Math.sin(a) * r * 0.7, lz = z + Math.cos(a) * r * 0.7;
    const h = y - 10 - g;
    if (h > 2) B.add(BOX, m.pencil, lx, g + h / 2, lz, 0, 0, 0, 0.05, h, 0.05);
  }
  // The feature on top.
  switch (i) {
    case 0: {
      // The Last Inked Page: colour still clings here — a garden round an unrolled scroll and a pot of the first ink.
      B.add(BOX, m.paper, x, y + 0.05, z - 4, 0, 0, 0, 10, 0.08, 14);
      for (let l = 0; l < 10; l++) B.add(BOX, m.ink, x - 3.5 + (l % 2) * 0.6, y + 0.1, z - 9.5 + l * 1.2, 0, 0, 0, 6 - (l % 3), 0.02, 0.12);
      for (const s of [-1, 1]) B.add(new THREE.CylinderGeometry(0.6, 0.6, 10.4, 12), m.paperShade, x, y + 0.6, z - 4 + s * 7.2, 0, 0, Math.PI / 2);
      B.add(new THREE.CylinderGeometry(1.4, 1.8, 2, 16), m.ink, x + 7, y + 1, z + 6);
      B.add(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 16), m.blue, x + 7, y + 2.02, z + 6);
      k.colliders.add({ kind: 'cyl', x: x + 7, z: z + 6, r: 1.8, y0: y - 1, y1: y + 2 });
      for (let f = 0; f < 40; f++) {
        const a = rr() * TAU, d = 8 + rr() * (r - 10);
        B.add(new THREE.SphereGeometry(0.3, 6, 5), [m.red, m.blue, m.gold, m.leaf][f % 4], x + Math.sin(a) * d, y + 0.3, z + Math.cos(a) * d);
      }
      for (let tr = 0; tr < 4; tr++) {
        const a = (tr / 4) * TAU + 0.5, tx = x + Math.sin(a) * (r - 5), tz = z + Math.cos(a) * (r - 5);
        B.add(new THREE.CylinderGeometry(0.4, 0.6, 4, 8), m.wood, tx, y + 2, tz);
        B.add(new THREE.IcosahedronGeometry(2.6, 1), m.leaf, tx, y + 5.2, tz);
        k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 0.6, y0: y - 1, y1: y + 4 });
      }
      break;
    }
    case 1: {
      // The Floating Library: shelves of books in a ring, a reading table, books drifting on the air.
      for (let s = 0; s < 8; s++) {
        const a = (s / 8) * TAU + 0.2, sx = x + Math.sin(a) * (r - 4), sz = z + Math.cos(a) * (r - 4);
        B.add(BOX, m.wood, sx, y + 2.5, sz, 0, a, 0, 6, 5, 1);
        for (let row = 0; row < 4; row++) for (let b = 0; b < 9; b++) B.add(BOX, m.books[(b + row + s) % 5], sx + Math.cos(a) * (-2.6 + b * 0.62), y + 0.7 + row * 1.15, sz - Math.sin(a) * (-2.6 + b * 0.62), 0, a, 0, 0.45, 0.85 + (b % 3) * 0.1, 0.7);
        k.colliders.add({ kind: 'box', x: sx, z: sz, hx: 3, hz: 0.5, yaw: a, y0: y - 1, y1: y + 5 });
      }
      B.add(BOX, m.wood, x, y + 1, z, 0, 0, 0, 4, 0.2, 2);
      for (const [lx, lz] of [[-1.8, -0.8], [1.8, -0.8], [-1.8, 0.8], [1.8, 0.8]]) B.add(BOX, m.wood, x + lx, y + 0.5, z + lz, 0, 0, 0, 0.15, 1, 0.15);
      k.colliders.add({ kind: 'box', x, z, hx: 2, hz: 1, yaw: 0, y0: y - 1, y1: y + 1.1 });
      for (let b = 0; b < 12; b++) {
        const a = rr() * TAU, d = 3 + rr() * 8;
        B.add(BOX, m.books[b % 5], x + Math.sin(a) * d, y + 4 + rr() * 6, z + Math.cos(a) * d, rr() * 0.6, rr() * 3, rr() * 0.6, 0.9, 0.25, 1.3);
      }
      break;
    }
    case 2: {
      // The Open Book: two great pages to walk on, lines of text running across them.
      for (const s of [-1, 1]) {
        const px = x + s * 7.5, py = y + 1.8;
        B.add(BOX, m.paper, px, py, z, 0, 0, s * 0.18, 14, 0.4, 20);
        for (let l = 0; l < 14; l++) B.add(BOX, m.ink, px, py + 0.22, z - 8.4 + l * 1.25, 0, 0, s * 0.18, 10 - (l % 4), 0.02, 0.14);
        k.colliders.add({ kind: 'box', x: px, z, hx: 7, hz: 10, yaw: 0, y0: y, y1: py + 0.4 + 1.2 });
      }
      B.add(new THREE.CylinderGeometry(0.9, 0.9, 20.4, 12), m.red, x, y + 0.9, z, Math.PI / 2, 0, 0);
      B.add(BOX, m.red, x, y + 0.4, z, 0, 0, 0, 30, 0.6, 21);
      break;
    }
    case 3: {
      // The Isle of Lost Letters: giant letters standing about like stones, blown here from every story.
      const letter = (lx: number, lz: number, yaw: number, strokes: [number, number, number, number, number][]): void => {
        for (const [ox, oy, w, h, rot] of strokes) {
          B.add(BOX, m.ink, lx + Math.cos(yaw) * ox, y + oy, lz - Math.sin(yaw) * ox, 0, yaw, rot, w, h, 0.6);
        }
        k.colliders.add({ kind: 'box', x: lx, z: lz, hx: 1.6, hz: 0.5, yaw, y0: y - 1, y1: y + 4 });
      };
      letter(x - 6, z - 4, 0.4, [[-0.8, 2, 0.5, 4.2, 0.2], [0.8, 2, 0.5, 4.2, -0.2], [0, 1.6, 1.6, 0.4, 0]]);
      letter(x + 5, z - 6, -0.3, [[-1, 2, 0.5, 4, 0], [0, 3.8, 2, 0.5, 0], [0, 2, 2, 0.5, 0], [0, 0.25, 2, 0.5, 0]]);
      letter(x + 7, z + 5, 1.1, [[0, 2, 0.5, 4, 0], [0, 0.25, 2.4, 0.5, 0]]);
      letter(x - 5, z + 7, -1.2, [[-1, 2, 0.5, 4, 0], [1, 2, 0.5, 4, 0], [0, 2, 1.4, 0.5, 0.7]]);
      letter(x, z + 1, 0, [[0, 2, 0.5, 4, 0], [0, 3.8, 2.4, 0.5, 0]]);
      break;
    }
    case 4: {
      // The Quill Spire: a giant quill planted nib-first, its feather thirty metres high.
      B.add(new THREE.CylinderGeometry(0.4, 1, 34, 10), m.paperShade, x, y + 17, z);
      B.add(new THREE.ConeGeometry(1, 3, 10), m.ink, x, y + 0.6, z, Math.PI, 0, 0);
      B.add(new THREE.SphereGeometry(1, 14, 10), m.paper, x + 1.6, y + 24, z, 0, 0, 0.1, 2.4, 11, 0.2);
      k.colliders.add({ kind: 'cyl', x, z, r: 1, y0: y - 1, y1: y + 34 });
      break;
    }
    case 5: {
      // The Candle Lighthouse: a great white candle with a steady flame, wax runs down its side.
      B.add(new THREE.CylinderGeometry(3, 3.4, 16, 20), m.paper, x, y + 8, z);
      for (let w = 0; w < 6; w++) B.add(new THREE.CylinderGeometry(0.4, 0.2, 3 + rr() * 4, 8), m.paperShade, x + Math.sin(w) * 3.1, y + 14 - rr() * 3, z + Math.cos(w) * 3.1);
      B.add(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), m.ink, x, y + 16.6, z);
      B.add(new THREE.ConeGeometry(0.9, 3, 10), m.flame, x, y + 18.4, z);
      k.colliders.add({ kind: 'cyl', x, z, r: 3.3, y0: y - 1, y1: y + 16 });
      break;
    }
    case 6: {
      // The Torn Corner: the page curls up here where it was torn, and a half-drawn bridge reaches for nothing.
      B.add(new THREE.CylinderGeometry(6, 6, 18, 20, 1, true, 0, Math.PI * 0.8), m.paper, x + r * 0.5, y + 4, z, 0, 0.8, Math.PI / 2);
      for (let p = 0; p < 7; p++) B.add(BOX, m.wood, x - r + 2 - p * 2.1, y - 0.2 - p * 0.15, z, 0, 0, 0, 1.8, 0.2, 2.4);
      break;
    }
    case 7: {
      // The Unwritten Tower: a tower only outlined in ink, never filled in, with a platform at the top.
      const H = 26, s = 4.5;
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add(BOX, m.ink, x + sx * s, y + H / 2, z + sz * s, 0, 0, 0, 0.3, H, 0.3);
      for (let l = 1; l <= 5; l++) {
        const ly = y + (l * H) / 5;
        for (const sz of [-1, 1]) B.add(BOX, m.ink, x, ly, z + sz * s, 0, 0, 0, s * 2, 0.3, 0.3);
        for (const sx of [-1, 1]) B.add(BOX, m.ink, x + sx * s, ly, z, 0, 0, 0, 0.3, 0.3, s * 2);
      }
      B.add(BOX, m.paper, x, y + H, z, 0, 0, 0, s * 2 + 0.4, 0.3, s * 2 + 0.4);
      k.colliders.add({ kind: 'box', x, z, hx: s + 0.2, hz: s + 0.2, yaw: 0, y0: y + H - 0.3, y1: y + H + 0.15 });
      // A spiral of floating steps up the outside.
      for (let st = 0; st < 26; st++) {
        const a = st * 0.5, sx2 = x + Math.sin(a) * (s + 1.4), sz2 = z + Math.cos(a) * (s + 1.4), sy = y + st * 1;
        B.add(BOX, m.paper, sx2, sy, sz2, 0, a, 0, 1.6, 0.25, 1);
        k.colliders.add({ kind: 'box', x: sx2, z: sz2, hx: 0.8, hz: 0.5, yaw: a, y0: sy - 0.3, y1: sy + 0.12 });
      }
      break;
    }
    case 8: {
      // Inkstone Reef: black rocks round pools of ink.
      for (let s = 0; s < 9; s++) {
        const a = rr() * TAU, d = 3 + rr() * (r - 5), sx = x + Math.sin(a) * d, sz = z + Math.cos(a) * d;
        B.add(roughen(new THREE.DodecahedronGeometry(1, 1), 0.2, 900 + s, 0.1), m.ink, sx, y + 1, sz, 0, rr() * 3, 0, 1.6 + rr() * 1.6, 1.2 + rr() * 2, 1.6 + rr() * 1.6);
        k.colliders.add({ kind: 'cyl', x: sx, z: sz, r: 1.5, y0: y - 1, y1: y + 2 });
      }
      B.add(new THREE.CylinderGeometry(4, 4, 0.06, 18), m.ink, x, y + 0.05, z);
      break;
    }
    default: {
      // The Paper Crane Roost: huge folded cranes perched round the edge.
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * TAU, cx2 = x + Math.sin(a) * (r - 4), cz2 = z + Math.cos(a) * (r - 4);
        B.add(new THREE.ConeGeometry(1.4, 3, 4), m.paper, cx2, y + 1.5, cz2, 0, a, 0);
        for (const s of [-1, 1]) B.add(new THREE.ConeGeometry(0.8, 4, 3), m.paper, cx2 + Math.cos(a) * s * 1.8, y + 2.6, cz2 - Math.sin(a) * s * 1.8, 0, a, s * 1.1);
        B.add(new THREE.ConeGeometry(0.25, 3, 4), m.paper, cx2 + Math.sin(a) * 1.6, y + 3.4, cz2 + Math.cos(a) * 1.6, Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8);
        k.colliders.add({ kind: 'cyl', x: cx2, z: cz2, r: 1.4, y0: y - 1, y1: y + 3 });
      }
    }
  }
}

/**
 * A paper updraft beside each island: a spiral of scraps turning in a column of wind that lifts the hero
 * just above the island's edge, to glide the last few metres on (World.updraftAt → Player).
 */
function buildUpdraft(k: ZoneKit, m: MMats, i: number, ix: number, iz: number, r: number, top: number): void {
  // Stand on the side facing the middle of the page (or toward the desk, for the island at the middle).
  const a = Math.hypot(ix, iz) < 60 ? Math.atan2(MARGIN.desk[0] - ix, MARGIN.desk[1] - iz) : Math.atan2(-ix, -iz);
  const x = ix + Math.sin(a) * (r + 4), z = iz + Math.cos(a) * (r + 4);
  const g = terrainHeight(x, z);
  k.updrafts.push({ x, z, r: 3, top: top + 6 });
  // A ring of inked arrows on the ground marks where to step in.
  for (let j = 0; j < 8; j++) {
    const b = (j / 8) * TAU;
    k.batch.add(new THREE.ConeGeometry(0.35, 0.9, 3), m.ink, x + Math.sin(b) * 3.4, g + 0.3, z + Math.cos(b) * 3.4, 0, 0, 0);
  }
  k.batch.add(new THREE.TorusGeometry(3, 0.08, 4, 32), m.ink, x, g + 0.08, z, Math.PI / 2, 0, 0);
  // The scraps: a helix from the ground to the top, turning as one piece.
  const b = new GeoBatch();
  const rr = rng(7700 + i);
  const h = top + 6 - g, n = Math.round(h * 1.2);
  for (let j = 0; j < n; j++) {
    const t = j / n, ang = t * h * 0.35 + rr() * 0.4, d = 1.2 + rr() * 1.6;
    b.add(BOX, rr() < 0.15 ? m.ink : j % 2 ? m.paper : m.paperShade, Math.sin(ang) * d, t * h, Math.cos(ang) * d, rr() * 0.8, ang, rr() * 0.8, 0.5 + rr() * 0.4, 0.02, 0.7 + rr() * 0.4);
  }
  const col = b.build(false, false);
  col.position.set(x, g, z);
  k.group.add(col);
  k.updaters.push((_t, dt) => { col.rotation.y += dt * 1.6; });
}

// --- The Scribe's Desk on the page below -------------------------------------------------------------------
function buildDesk(k: ZoneKit, m: MMats): void {
  const [cx, cz] = MARGIN.desk;
  const g = 1.5;
  const B = k.batch;
  // A sheet of writing, a giant inkwell, a quill laid across it and a ruler.
  B.add(BOX, m.paper, cx, g + 0.1, cz, 0, 0.2, 0, 26, 0.2, 34);
  for (let l = 0; l < 22; l++) B.add(BOX, m.ink, cx - 2 + (l % 3) * 0.8, g + 0.22, cz - 15 + l * 1.4, 0, 0.2, 0, 18 - (l % 5) * 2, 0.02, 0.2);
  B.add(new THREE.CylinderGeometry(6, 7, 7, 24), m.ink, cx + 18, g + 3.5, cz + 8);
  B.add(new THREE.CylinderGeometry(3, 6, 2, 24), m.ink, cx + 18, g + 8, cz + 8);
  B.add(new THREE.CylinderGeometry(2.6, 2.6, 0.2, 20), m.red, cx + 18, g + 9.1, cz + 8);
  k.colliders.add({ kind: 'cyl', x: cx + 18, z: cz + 8, r: 7, y0: g - 1, y1: g + 9 });
  B.add(new THREE.CylinderGeometry(0.5, 0.9, 36, 10), m.paperShade, cx - 4, g + 1.2, cz, 0, 0.6, Math.PI / 2);
  B.add(new THREE.SphereGeometry(1, 14, 10), m.paper, cx - 13, g + 2.2, cz - 6, 0, 0.6, 0, 9, 0.4, 2.2);
  k.colliders.add({ kind: 'box', x: cx - 4, z: cz, hx: 18, hz: 1, yaw: 0.6 + Math.PI / 2, y0: g - 1, y1: g + 2 });
  B.add(BOX, m.wood, cx - 16, g + 0.5, cz + 14, 0, -0.3, 0, 40, 1, 3);
  for (let i = 0; i < 20; i++) B.add(BOX, m.ink, cx - 16 + Math.cos(-0.3) * (-19 + i * 2), g + 1.02, cz + 14 - Math.sin(-0.3) * (-19 + i * 2) - 1, 0, -0.3, 0, 0.1, 0.02, i % 5 === 0 ? 1.2 : 0.6);
  k.colliders.add({ kind: 'box', x: cx - 16, z: cz + 14, hx: 20, hz: 1.5, yaw: -0.3, y0: g - 1, y1: g + 1 });
  // The blot that started it all, still wet.
  B.add(new THREE.CylinderGeometry(5, 5, 0.1, 18), m.red, cx + 6, g + 0.25, cz - 12, 0, 0, 0, 1.4, 1, 0.9);
  k.avoid.push([cx, cz, 40]);
}

// --- The Blank Page: the Blot's arena -----------------------------------------------------------------------
function buildBlankPage(k: ZoneKit, m: MMats): void {
  const [cx, cz] = MARGIN.field;
  const g = 2;
  const B = k.batch;
  // Faint pencil grid lines, as if someone planned to draw here and never did, inside an inked border.
  for (let i = -6; i <= 6; i++) {
    B.add(BOX, m.pencil, cx + i * 6, g + 0.05, cz, 0, 0, 0, 0.06, 0.02, 72);
    B.add(BOX, m.pencil, cx, g + 0.05, cz + i * 6, 0, 0, 0, 72, 0.02, 0.06);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    B.add(BOX, m.ink, cx + Math.sin(a) * 38, g + 0.06, cz + Math.cos(a) * 38, 0, a, 0, 5.2, 0.04, 0.4);
  }
}

// --- Horizon: the torn edge of the page ----------------------------------------------------------------------
function buildHorizon(k: ZoneKit): void {
  // Mountains drawn in pencil, and beyond them the page simply ends in a torn white edge.
  const ranges: [number, number, number, number, number][] = [[0, 640, 90, 400, 81], [-520, 400, 70, 320, 82], [520, 380, 80, 320, 83], [-640, -140, 60, 320, 84], [640, -160, 60, 320, 85], [0, -640, 50, 420, 86]];
  for (const [x0, z0, h, w, seed] of ranges) {
    const x = x0 * HORIZON_SCALE, z = z0 * HORIZON_SCALE;
    const yaw = Math.atan2(x, z) + Math.PI / 2;
    k.farBatch.add(massif(w, w * 0.5, h * 1.2, seed), k.mats.far(0xd8d6d0, 0.3), x, terrainHeight(x, z) - 6, z, 0, yaw, 0);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, d = 1000;
    k.farBatch.add(BOX, k.mats.far(0xfbfaf6, 0.15), Math.sin(a) * d, 40 + (i % 3) * 12, Math.cos(a) * d, 0, a, (i % 2 ? 0.08 : -0.08), 300, 140 + (i % 4) * 20, 2);
  }
}

