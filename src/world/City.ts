import * as THREE from 'three';
import { toonUnique } from '../render/Materials';
import { roundArchWall, hipRoof, pointedArchWall, dagoba, onionDome } from './zones/shapes';
import { eaveRoof, pagoda, pavilion, ridge, stoneLantern, torii, bell } from './zones/eastern';
import { prang, towerFaces, nagaRail } from './zones/khmer';
import { burmeseStupa, chinthe, pyatthat } from './zones/burmese';
import { peacock } from './zones/hela';
import type { ZoneKit } from './zones/kit';
import { placeProp, placePropAt, type PropId } from './ModelProps';
import { GeoBatch } from './GeoBatch';
import { terrainHeight, roadDistance, ROAD_HALF_WIDTH, type CityDef, type CityStyle } from '../../shared/terrain';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const TAU = Math.PI * 2;

/** What the rest of the game needs to know about a built city. */
export interface CityInfo {
  def: CityDef;
  /** Plateau height. */
  y: number;
  /** Hay carts (leap of faith targets), world space, top of the hay. */
  hay: THREE.Vector3[];
  /** Tall climbable landmarks: top of the climb, where a viewpoint syncs. */
  viewpoints: { name: string; pos: THREE.Vector3; hay: THREE.Vector3 }[];
  /** Street graph for civilians: node positions (x, z) and edges (index pairs). */
  nodes: [number, number][];
  edges: [number, number][];
  /** Doorways of enterable buildings (inside point, facing out), with the room's width and depth. */
  doors: { x: number; z: number; yaw: number; name: string; w?: number; d?: number }[];
  /** Benches and stalls civilians can loiter at. */
  spots: { x: number; z: number; yaw: number; kind: 'bench' | 'stall' | 'door' | 'plaza' }[];
  /** Market stalls (W2): centre, facing (customers stand at local +Z) and ground height. */
  stalls: { x: number; z: number; yaw: number; y: number }[];
  /** Street lamps (x, z) the lamplighter walks to at dusk. */
  lamps: [number, number][];
  /** Windows that glow warm after dark (the game sets the emissive from the night). */
  windowLit: THREE.MeshToonMaterial | null;
}

interface Mats {
  wall: THREE.Material; wall2: THREE.Material; wall3: THREE.Material;
  trim: THREE.Material; timber: THREE.Material; roof: THREE.Material; roof2: THREE.Material;
  window: THREE.Material; windowLit: THREE.MeshToonMaterial; door: THREE.Material; street: THREE.Material; curb: THREE.Material;
  cityWall: THREE.Material; wood: THREE.Material; hay: THREE.Material; cloth: THREE.Material; cloth2: THREE.Material;
  metal: THREE.Material; clock: THREE.Material; leaf: THREE.Material; rug: THREE.Material;
}

function cityMats(k: ZoneKit, style: CityStyle): Mats {
  const p = k.palette;
  const t = (c: number, blend = 0.18): THREE.MeshToonMaterial => p.blend(toonUnique(c), c, 'stone', blend);
  const base = {
    window: k.mats.ink, windowLit: toonUnique(0x1a1612, { emissive: 0x000000 }), door: t(0x4a2e1e, 0.1), street: t(0x8d8a84, 0.25), curb: t(0x6f6c66, 0.25),
    wood: k.mats.wood, hay: k.mats.thatch, metal: t(0x2a2a2e, 0.05), clock: t(0xf6f1e0, 0.1), leaf: k.mats.foliage,
    timber: t(0x3a2a1e, 0.05), rug: t(0x8a1f2a, 0.1),
  };
  if (style === 'tudor') {
    return { ...base, wall: t(0xf1e6cc), wall2: t(0xe8dcc0), wall3: t(0xdcd0b4), trim: k.mats.stone, roof: t(0x4a4f5a), roof2: k.mats.thatch,
      cityWall: k.mats.stone, cloth: t(0xb5121b, 0.1), cloth2: t(0x1e3bd6, 0.1) };
  }
  if (style === 'colonial') {
    return { ...base, wall: t(0xfbf6ea), wall2: t(0xe9c27a), wall3: t(0xa9c6cf), trim: t(0xffffff, 0.1), roof: k.mats.roof, roof2: t(0xa8452a),
      cityWall: t(0xc9b48c, 0.3), cloth: t(0xe2a72e, 0.1), cloth2: t(0x2f6b34, 0.1), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'edo') {
    // Kyōhana: white plaster and dark timber machiya, grey kawara tiles, vermilion lacquer, indigo noren.
    return { ...base, wall: t(0xf2ede0, 0.12), wall2: t(0x5a3e2a, 0.08), wall3: t(0xd2b88c, 0.18), trim: t(0xb8321e, 0.08), roof: t(0x3a3f48, 0.15), roof2: t(0x2c3036, 0.15),
      cityWall: t(0x8e8a82, 0.3), cloth: t(0x1e2a5a, 0.08), cloth2: t(0xc8321e, 0.08), timber: t(0x3a2618, 0.05) };
  }
  if (style === 'tang') {
    // Chang'an: rammed-earth walls washed white and ochre, vermilion columns, grey tile roofs, gold and jade silk.
    return { ...base, wall: t(0xf0e8d8, 0.12), wall2: t(0xb8321e, 0.08), wall3: t(0xd8b880, 0.18), trim: t(0xc8a02a, 0.08), roof: t(0x4a4e54, 0.15), roof2: t(0x3a3e44, 0.15),
      cityWall: t(0xa89880, 0.3), cloth: t(0xc8a02a, 0.08), cloth2: t(0x2a7a5a, 0.08), timber: t(0x8a2a1a, 0.05) };
  }
  if (style === 'ottoman') {
    // Istanbul: whitewashed and ochre houses with timber upper floors, lead-grey domes, red tile, İznik blue and pomegranate red.
    return { ...base, wall: t(0xf2ece0, 0.12), wall2: t(0xd8b07a, 0.14), wall3: t(0xb8604a, 0.14), trim: t(0xe8e0cc, 0.2), roof: t(0x8a929a, 0.15), roof2: t(0xa8452e, 0.15),
      cityWall: t(0xc8b494, 0.3), cloth: t(0xd8283a, 0.08), cloth2: t(0x2a5aa8, 0.08), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'egyptian') {
    // Thebes: white-plastered mud brick, limestone temples, flat roofs, painted bands of blue and red, linen awnings.
    return { ...base, wall: t(0xe8dcc0, 0.12), wall2: t(0xc8a878, 0.14), wall3: t(0xd8c098, 0.14), trim: t(0x2a5aa8, 0.12), roof: t(0xd8c8a8, 0.15), roof2: t(0xb89a70, 0.15),
      cityWall: t(0xb89868, 0.3), cloth: t(0xf4f0e6, 0.08), cloth2: t(0x2a8aa8, 0.08), timber: t(0x6a4a2a, 0.05) };
  }
  if (style === 'siamese') {
    // Ayutthaya: whitewash and old red brick, tiered roofs of orange and green glazed tile, gilded eaves, saffron and plum cloth.
    return { ...base, wall: t(0xf2ece0, 0.12), wall2: t(0xe8d8b8, 0.14), wall3: t(0xb85a3a, 0.14), trim: t(0xd8a830, 0.06), roof: t(0xc8461e, 0.15), roof2: t(0x2a6a4a, 0.15),
      cityWall: t(0xb8704a, 0.25), cloth: t(0xe8862a, 0.08), cloth2: t(0x8a2a5a, 0.08), timber: t(0x5a3a22, 0.05), curb: t(0xc8b498, 0.3) };
  }
  if (style === 'aztec') {
    // Tenochtitlan: whitewashed stucco with red-ochre bands, flat roofs, turquoise and red cloth, cedar beams.
    return { ...base, wall: t(0xf2ece0, 0.12), wall2: t(0xe0c8a0, 0.14), wall3: t(0xc87a5a, 0.14), trim: t(0xa8452e, 0.2), roof: t(0xd8c8a8, 0.15), roof2: t(0x8a7a64, 0.15),
      cityWall: t(0xd8ccb0, 0.3), cloth: t(0xc8281e, 0.08), cloth2: t(0x2aa8a0, 0.08), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'parisian') {
    // Paris: cream limestone fronts, blue-grey slate mansards, black ironwork balconies, café awnings in red and green.
    return { ...base, wall: t(0xeee4cc, 0.12), wall2: t(0xe0d4b4, 0.14), wall3: t(0xd8c8a8, 0.14), trim: t(0xc8b894, 0.25), roof: t(0x5a6470, 0.15), roof2: t(0x4a525c, 0.15),
      cityWall: t(0xb8ac90, 0.3), cloth: t(0xa8201e, 0.08), cloth2: t(0x2a5a3a, 0.08), timber: t(0x2a2a2a, 0.05) };
  }
  if (style === 'polish') {
    // Kraków: pastel townhouses (ochre, rose, sage) round the market square, red brick churches, red tile roofs and green copper helms.
    return { ...base, wall: t(0xe8c88a, 0.12), wall2: t(0xe0a8a0, 0.14), wall3: t(0xb8c8a0, 0.14), trim: t(0xa8452e, 0.2), roof: t(0xa8452e, 0.15), roof2: t(0x5a9a7a, 0.15),
      cityWall: t(0x9a4a32, 0.3), cloth: t(0xd8283a, 0.08), cloth2: t(0xf4f0e6, 0.08), timber: t(0x4a3222, 0.05) };
  }
  if (style === 'rhenish') {
    // Cologne: white and ochre plaster between dark oak beams, steep red tile and grey slate, sandstone, the guild colours.
    return { ...base, wall: t(0xf2ece0, 0.12), wall2: t(0xe8c88a, 0.14), wall3: t(0xd8a888, 0.14), trim: t(0x8a7a64, 0.25), roof: t(0xa8452e, 0.15), roof2: t(0x4a5058, 0.15),
      cityWall: t(0x9a8a74, 0.3), cloth: t(0xc8281e, 0.08), cloth2: t(0xf4f0e6, 0.08), timber: t(0x3a2a1e, 0.05) };
  }
  if (style === 'belle') {
    // Manaus: pastel stucco in rose, cream and ochre, white cornices, red tile, iron balconies; festival red and blue.
    return { ...base, wall: t(0xe8b0a8, 0.12), wall2: t(0xf0e0b0, 0.12), wall3: t(0xe8a07a, 0.14), trim: t(0xf6f2ea, 0.1), roof: t(0xb0502e, 0.15), roof2: t(0x8a3a22, 0.15),
      cityWall: t(0xd8c8a8, 0.25), cloth: t(0xe8302a, 0.08), cloth2: t(0x2a5aa8, 0.08), timber: t(0x3a2a1e, 0.05) };
  }
  if (style === 'terem') {
    // Novgorod: log houses with white carved frames, silver-grey shingle and green roofs, a red-brick kremlin, red and blue cloth.
    return { ...base, wall: t(0x8a6a44, 0.12), wall2: t(0xf2eee4, 0.12), wall3: t(0xf4f0e6, 0.12), trim: t(0xf4f0e6, 0.1), roof: t(0x4a6a4a, 0.15), roof2: t(0x9aa2a6, 0.18),
      cityWall: t(0xa8452e, 0.25), cloth: t(0xb8281e, 0.08), cloth2: t(0x2a5a9a, 0.08), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'hanok') {
    // Hanyang: whitewashed walls between timber posts, dark tile roofs, dancheong green and red.
    return { ...base, wall: t(0xefe8dc, 0.12), wall2: t(0xd8c8a8, 0.15), wall3: t(0xc4b294, 0.18), trim: t(0x2f7a5a, 0.08), roof: t(0x3c4046, 0.15), roof2: t(0x4a4e54, 0.15),
      cityWall: t(0x9a968c, 0.3), cloth: t(0x2a5aa8, 0.08), cloth2: t(0xc8321e, 0.08), timber: t(0x6a3a1e, 0.05) };
  }
  if (style === 'sketch') {
    // Marginalia: paper-white walls outlined in ink, pencil-grey roofs, one red and one blue for the cloth.
    return { ...base, wall: t(0xf6f3ea, 0.1), wall2: t(0xe8e6e0, 0.1), wall3: t(0xdcdad4, 0.12), trim: t(0x2a2a2a, 0.04), roof: t(0x8a8884, 0.15), roof2: t(0x5a5a58, 0.15),
      cityWall: t(0xd2d0ca, 0.2), cloth: t(0xb5121b, 0.06), cloth2: t(0x1e3bd6, 0.06), timber: t(0x1a1a1a, 0.04) };
  }
  if (style === 'dzong') {
    // Dzongkhar: lime-white stone, a maroon kemar band under the eaves, dark timber, grey slate and gilded roofs.
    return { ...base, wall: t(0xf4f2ec, 0.12), wall2: t(0x6a3a22, 0.08), wall3: t(0xe8e2d6, 0.14), trim: t(0x7a1a1a, 0.06), roof: t(0x5a5e66, 0.18), roof2: k.mats.gold,
      cityWall: t(0xe8e4dc, 0.2), cloth: t(0xe8902a, 0.08), cloth2: t(0x2a4aa8, 0.08), timber: t(0x3a2014, 0.05) };
  }
  if (style === 'burmese') {
    // Arimaddana: teak walls and bamboo screens, red brick and whitewash, gilded finials, lacquer red and jade cloth.
    return { ...base, wall: t(0x7a4a2a, 0.1), wall2: t(0x9a6a3a, 0.12), wall3: t(0xf2ece0, 0.12), trim: t(0xc8a040, 0.06), roof: t(0x5a3a22, 0.16), roof2: t(0x8a3a22, 0.15),
      cityWall: t(0xa8553a, 0.25), cloth: t(0xc8321e, 0.08), cloth2: t(0x2a8a5a, 0.08), timber: t(0x4a2a18, 0.05), curb: t(0xb8a88a, 0.3) };
  }
  if (style === 'khmer') {
    // Yasodharapura: teak and woven-bamboo houses on stilts, palm thatch and clay tile, laterite walls, saffron and jade cloth.
    return { ...base, wall: t(0x8a5a32, 0.1), wall2: t(0xa87a4a, 0.12), wall3: t(0xc8a870, 0.15), trim: t(0xc8321e, 0.06), roof: t(0x8a6a3a, 0.18), roof2: t(0xa8452a, 0.15),
      cityWall: t(0xa29480, 0.25), cloth: t(0xe8902a, 0.08), cloth2: t(0x2a6a4a, 0.08), timber: t(0x4a2a18, 0.05), curb: t(0xa89a84, 0.3) };
  }
  if (style === 'oasis') {
    // Marakanda: sun-baked adobe in three shades, turquoise and lapis tilework, carpets of madder red and indigo.
    return { ...base, wall: t(0xd8b48a, 0.18), wall2: t(0xe6c8a0, 0.16), wall3: t(0xc8a078, 0.2), trim: t(0x2a8a9a, 0.06), roof: t(0xc8a078, 0.2), roof2: t(0x2a6aa8, 0.06),
      cityWall: t(0xb8946a, 0.25), cloth: t(0xa8323a, 0.08), cloth2: t(0x2a3a7a, 0.08), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'ruhuna') {
    // Mahagama: ochre and whitewashed walls, terracotta roofs, sea-blue doors and batik cloth.
    return { ...base, wall: t(0xf2e6cc, 0.12), wall2: t(0xe8c890, 0.14), wall3: t(0xf6f0e2, 0.12), trim: t(0x2a5a8a, 0.06), roof: t(0xb4562e, 0.15), roof2: t(0x9a4a28, 0.15),
      cityWall: t(0xd8c4a0, 0.25), cloth: t(0x2a5a8a, 0.08), cloth2: t(0xe8a02a, 0.08), timber: t(0x5a3a22, 0.05) };
  }
  if (style === 'kandyan') {
    // Senkadagala: lime-white walls on stone plinths, dark timber, steep double roofs of brown clay tiles, red and saffron cloth.
    return { ...base, wall: t(0xf6f2e8, 0.12), wall2: t(0xece2cc, 0.14), wall3: t(0xf0e6d4, 0.14), trim: t(0x5a3a22, 0.06), roof: t(0x8a4a2a, 0.15), roof2: t(0x6a3a22, 0.15),
      cityWall: t(0xd8ccb4, 0.25), cloth: t(0xc8321e, 0.08), cloth2: t(0xe8a02a, 0.08), timber: t(0x4a2a18, 0.05) };
  }
  if (style === 'hela') {
    // Alakamandawa: white plaster and gilded trim, red lacquered timber, peacock-blue and saffron cloth, tiles the colour of red earth.
    return { ...base, wall: t(0xf6f2e8, 0.12), wall2: t(0xf0dcae, 0.14), wall3: t(0xf4ead8, 0.14), trim: t(0xd8a83a, 0.06), roof: t(0xa8452a, 0.15), roof2: t(0x1e5aa8, 0.1),
      cityWall: t(0xc8b48a, 0.25), cloth: t(0x1e5aa8, 0.08), cloth2: t(0xe8a02a, 0.08), timber: t(0x7a1f1a, 0.05) };
  }
  if (style === 'sinhala') {
    // Vijithapura: lime-washed walls and ochre plaster, half-round terracotta tiles, red-brick ramparts, saffron and maroon cloth.
    return { ...base, wall: t(0xf6f2e8, 0.12), wall2: t(0xe6c48a, 0.15), wall3: t(0xf0e2c8, 0.14), trim: t(0x8a2a1e, 0.08), roof: t(0xb0502e, 0.15), roof2: t(0x8a3a22, 0.15),
      cityWall: t(0xa8553a, 0.25), cloth: t(0xe8a02a, 0.08), cloth2: t(0x8a1f2a, 0.08), timber: t(0x4a2a18, 0.05) };
  }
  if (style === 'baronial') {
    // Dunmarrow: grey granite, harled walls, dark slate and tartan banners.
    return { ...base, wall: t(0x9a9893, 0.3), wall2: t(0xb8b2a6, 0.25), wall3: t(0x8a8580, 0.3), trim: t(0x6e6a66, 0.3), roof: t(0x353a44), roof2: t(0x2a2e36),
      cityWall: t(0x7a7672, 0.3), cloth: t(0x8a1a1a, 0.1), cloth2: t(0x1e4a2a, 0.1) };
  }
  return { ...base, wall: k.mats.brick, wall2: t(0x9a4532), wall3: t(0xc9a27a), trim: t(0xefe9dc, 0.12), roof: t(0x3e434d), roof2: t(0x2f333b),
    cityWall: t(0x8f4a36, 0.25), cloth: t(0x1f4f2a, 0.1), cloth2: t(0x6a1f2a, 0.1) };
}

/** Gable roof: ridge along local X (length w), slopes falling toward ±Z (span d), height h. */
function gableRoof(w: number, d: number, h: number, over = 0.35): THREE.BufferGeometry {
  const x = w / 2 + over, z = d / 2 + over;
  const v = [
    // Slopes.
    -x, 0, z, x, 0, z, x, h, 0, -x, 0, z, x, h, 0, -x, h, 0,
    x, 0, -z, -x, 0, -z, -x, h, 0, x, 0, -z, -x, h, 0, x, h, 0,
    // Gable ends.
    -x, 0, -z, -x, 0, z, -x, h, 0,
    x, 0, z, x, 0, -z, x, h, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** Deterministic PRNG so every player sees the same city. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A walled city on its terrain plateau (README §12.5). Layout: a central
 * square, four avenues out to gatehouses, a ring street, house plots along
 * both, three style landmarks (one a climbable viewpoint) and street props.
 * About a third of the houses can be walked into.
 */
export function buildCity(k: ZoneKit, def0: CityDef, y: number): CityInfo {
  const m = cityMats(k, def0.style);
  // Arimaddana (Act IX) shares the Khmer city's plan of teak houses on stilts; where Burma differs —
  // brick and gilt, bell stupas on the towers, pyatthat roofs and chinthe lions at the gates — `burmese` is checked.
  const burmese = def0.style === 'burmese';
  // Alakamandawa (Act X) is built on the Sinhala plan; `hela` adds the gold, the peacocks and the Peacock Tower.
  const hela = def0.style === 'hela';
  // Senkadagala (Act XI) is Kandy's old name: the Sinhala plan again, in Kandyan white, timber and brown tile.
  const kandyan = def0.style === 'kandyan';
  // Mahagama (Act XII), the old capital of Ruhuna in the south: the Sinhala plan in ochre, whitewash and terracotta.
  const ruhuna = def0.style === 'ruhuna';
  // Chang'an (Act XIII) is built on the eastern plan of Hanyang, in Tang vermilion and gold, with the Great Wild Goose Pagoda.
  const tang = def0.style === 'tang';
  // Novgorod (Act XIV) is built on the walled plan of Dunmarrow, in log and red brick, with St Sophia's golden domes for its keep.
  const terem = def0.style === 'terem';
  // Manaus (Act XV) is built on the Victorian plan of Kingsbridge, in pastel stucco, with the opera house dome for its tower.
  const belle = def0.style === 'belle';
  // Cologne (Act XVI) is built on the Tudor plan of Ravensmoor, half-timbered, with the cathedral's twin spires for its tower.
  const rhenish = def0.style === 'rhenish';
  // Istanbul (Act XVII) is built on the domed plan of Marakanda, with a great mosque dome and four minarets for its tower.
  const ottoman = def0.style === 'ottoman';
  // Kraków (Act XVIII) is built on the Tudor plan of Ravensmoor, in pastel and red brick, with St Mary's two unequal towers for its tower.
  const polish = def0.style === 'polish';
  // Paris (Act XIX) is built on the Victorian plan of Kingsbridge, in limestone and slate, with Notre-Dame's towers for its tower.
  const parisian = def0.style === 'parisian';
  // Tenochtitlan (Act XX) is built on the flat-roofed plan of Marakanda, in stucco and ochre, with the Templo Mayor for its tower.
  const aztec = def0.style === 'aztec';
  // Ayutthaya (Act XXI) is built on the Khmer plan of Yasodharapura, in whitewash and old brick, with Wat Chaiwatthanaram's prang for its tower.
  const siamese = def0.style === 'siamese';
  // Thebes (Act XXII) is built on the flat-roofed plan of Marakanda, in plastered mud brick, with the pylon of Karnak for its tower.
  const egyptian = def0.style === 'egyptian';
  const def: CityDef = burmese || siamese ? { ...def0, style: 'khmer' } : hela || kandyan || ruhuna ? { ...def0, style: 'sinhala' } : tang ? { ...def0, style: 'hanok' } : terem ? { ...def0, style: 'baronial' } : belle || parisian ? { ...def0, style: 'victorian' } : rhenish || polish ? { ...def0, style: 'tudor' } : ottoman || aztec || egyptian ? { ...def0, style: 'oasis' } : def0;
  const r = rng(def.key.length * 977 + Math.round(def.x * 13 + def.z * 7));
  const cx = def.x, cz = def.z;
  const R = def.r;
  const RW = R - 3; // wall radius
  const RR = Math.round(R * 0.58); // ring street radius
  // Bigger cities (H6) get an outer ring street with its own rows of houses.
  const RR2 = R >= 72 ? Math.round(R * 0.84) : 0;
  const PL = 13; // plaza half size
  const info: CityInfo = { def: def0, y, hay: [], viewpoints: [], nodes: [], edges: [], doors: [], spots: [], stalls: [], lamps: [], windowLit: m.windowLit };
  stallLog = info.stalls;
  stallStyle = def0.style;
  const footprints: { x: number; z: number; rad: number }[] = [];
  const free = (x: number, z: number, rad: number): boolean => footprints.every((f) => Math.hypot(f.x - x, f.z - z) > f.rad + rad);
  const reserve = (x: number, z: number, rad: number): void => { footprints.push({ x, z, rad }); };
  const w = (lx: number, lz: number): [number, number] => [cx + lx, cz + lz];
  const B = k.batch;
  const box = (mat: THREE.Material, x: number, yy: number, z: number, sx: number, sy: number, sz: number, yaw = 0): void => B.add(BOX, mat, x, yy, z, 0, yaw, 0, sx, sy, sz);
  const solid = (x: number, z: number, hx: number, hz: number, yaw: number, top: number): void => k.colliders.add({ kind: 'box', x, z, hx, hz, yaw, y0: y - 2, y1: top });
  /** Local building frame → world: front faces +Z local. */
  const frame = (bx: number, bz: number, yaw: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return (lx: number, lz: number): [number, number] => [bx + lx * c + lz * s, bz - lx * s + lz * c];
  };
  k.avoid.push([cx, cz, R + 6]);

  // --- Streets ------------------------------------------------------------------------------
  const sy = y + 0.05;
  box(m.street, cx, sy, cz, PL * 2, 0.12, PL * 2);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const len = RW + 6 - PL;
    const mid = PL + len / 2;
    const [x, z] = w(Math.sin(a) * mid, Math.cos(a) * mid);
    box(m.street, x, sy, z, 7, 0.12, len, a);
    for (const side of [-1, 1]) {
      const [kx, kz] = w(Math.sin(a) * mid + Math.cos(a) * side * 3.7, Math.cos(a) * mid - Math.sin(a) * side * 3.7);
      box(m.curb, kx, sy + 0.08, kz, 0.4, 0.2, len, a);
    }
  }
  const ringSeg = 40;
  for (let i = 0; i < ringSeg; i++) {
    const a0 = (i / ringSeg) * TAU, a1 = ((i + 1) / ringSeg) * TAU, am = (a0 + a1) / 2;
    const [x, z] = w(Math.sin(am) * RR, Math.cos(am) * RR);
    box(m.street, x, sy + 0.01, z, 6, 0.12, RR * (a1 - a0) + 0.6, am + Math.PI / 2);
  }
  if (RR2) {
    const seg2 = 56;
    for (let i = 0; i < seg2; i++) {
      const a0 = (i / seg2) * TAU, a1 = ((i + 1) / seg2) * TAU, am = (a0 + a1) / 2;
      const [x, z] = w(Math.sin(am) * RR2, Math.cos(am) * RR2);
      box(m.street, x, sy + 0.01, z, 5, 0.12, RR2 * (a1 - a0) + 0.6, am + Math.PI / 2);
    }
  }
  // Street graph: plaza corners, avenue points, ring points.
  const node = (x: number, z: number): number => info.nodes.push([cx + x, cz + z]) - 1;
  const plazaN = [node(-PL + 2, -PL + 2), node(PL - 2, -PL + 2), node(PL - 2, PL - 2), node(-PL + 2, PL - 2)];
  info.edges.push([plazaN[0], plazaN[1]], [plazaN[1], plazaN[2]], [plazaN[2], plazaN[3]], [plazaN[3], plazaN[0]]);
  const ringN: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    ringN.push(node(Math.sin(a) * RR, Math.cos(a) * RR));
    if (i > 0) info.edges.push([ringN[i - 1], ringN[i]]);
  }
  info.edges.push([ringN[15], ringN[0]]);
  const ring2N: number[] = [];
  if (RR2) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ring2N.push(node(Math.sin(a) * RR2, Math.cos(a) * RR2));
      if (i > 0) info.edges.push([ring2N[i - 1], ring2N[i]]);
    }
    info.edges.push([ring2N[15], ring2N[0]]);
  }
  const gateN: number[] = [];
  [0, 4, 8, 12].forEach((ri, i) => {
    const a = (ri / 16) * TAU;
    const inner = node(Math.sin(a) * (PL + 2), Math.cos(a) * (PL + 2));
    const gate = node(Math.sin(a) * (RW - 4), Math.cos(a) * (RW - 4));
    gateN.push(gate);
    if (RR2) info.edges.push([inner, ringN[ri]], [ringN[ri], ring2N[ri]], [ring2N[ri], gate], [inner, plazaN[i]], [inner, plazaN[(i + 3) % 4]]);
    else info.edges.push([inner, ringN[ri]], [ringN[ri], gate], [inner, plazaN[i]], [inner, plazaN[(i + 3) % 4]]);
  });

  // --- City wall and gatehouses -------------------------------------------------------------
  const eastern = def.style === 'edo' || def.style === 'hanok';
  const wallH = def.style === 'colonial' ? 5 : 6.5;
  const wallT = def.style === 'colonial' ? 3 : 1.6;
  const segs = 44;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU, am = (a0 + a1) / 2;
    const nearGate = [0, Math.PI / 2, Math.PI, Math.PI * 1.5, TAU].some((g) => Math.abs(am - g) < 0.09);
    if (nearGate) continue;
    const len = RW * (a1 - a0) + 0.4;
    const [x, z] = w(Math.sin(am) * RW, Math.cos(am) * RW);
    const yaw = am + Math.PI / 2;
    box(m.cityWall, x, y + wallH / 2 - 0.5, z, wallT, wallH + 1, len, yaw);
    if (eastern) {
      if (def.style === 'edo') {
        // White plaster parapet under a little tile coping, on the stone base.
        box(m.wall, x, y + wallH + 0.9, z, 0.6, 1.8, len, yaw);
        B.add(eaveRoof(len, 0.6, 0.5, 0.45, 0.05, 2), m.roof, x, y + wallH + 1.8, z, 0, yaw + Math.PI / 2, 0);
      } else {
        // Hanyang wall: a stepped stone parapet (yeojang) with gun loops.
        for (let c = -1; c <= 1; c++) box(m.cityWall, x + Math.cos(am) * c * len * 0.33, y + wallH + 0.5, z - Math.sin(am) * c * len * 0.33, 0.8, 1, len * 0.28, yaw);
      }
      solid(x, z, wallT / 2, len / 2, yaw, y + wallH);
      if (i % 6 === 3) {
        const [tx, tz] = w(Math.sin(am) * (RW + 1), Math.cos(am) * (RW + 1));
        if (def.style === 'edo') {
          // A two-storey corner turret (yagura).
          box(m.wall, tx, y + wallH + 2, tz, 5.4, 4, 5.4, am);
          B.add(eaveRoof(5.4, 5.4, 1.6, 1.1, 0.35), m.roof, tx, y + wallH + 4, tz, 0, am, 0);
          box(m.wall, tx, y + wallH + 6, tz, 3.8, 2.4, 3.8, am);
          B.add(eaveRoof(3.8, 3.8, 1.5, 0.9, 0.35), m.roof, tx, y + wallH + 7.2, tz, 0, am, 0);
        } else {
          // A small gate pavilion on the wall.
          pavilion(B, { plinth: m.cityWall, post: m.timber, roof: m.roof, trim: m.trim }, tx, y + wallH, tz, am, 4.5, 3.6, 2.4, { plinth: 0.2, lift: 1.1 });
        }
        k.colliders.add({ kind: 'box', x: tx, z: tz, hx: 2.7, hz: 2.7, yaw: am, y0: y - 2, y1: y + wallH + 4 });
      }
      continue;
    }
    // Crenellations.
    for (let c = -1; c <= 1; c += 2) {
      const [px, pz] = [x + Math.sin(am) * (wallT / 2 - 0.25), z + Math.cos(am) * (wallT / 2 - 0.25)];
      box(m.cityWall, px + Math.cos(am) * c * len * 0.25, y + wallH + 0.45, pz - Math.sin(am) * c * len * 0.25, 0.5, 0.9, len * 0.3, yaw);
    }
    solid(x, z, wallT / 2, len / 2, yaw, y + wallH);
    if (i % 6 === 3) {
      // Towers (round in Ravensmoor/Kingsbridge, angular bastions in the fort).
      const [tx, tz] = w(Math.sin(am) * (RW + 1), Math.cos(am) * (RW + 1));
      if (def.style === 'colonial') {
        box(m.cityWall, tx, y + 2.6, tz, 7, 6.2, 7, am + Math.PI / 4);
        solid(tx, tz, 3.5, 3.5, am + Math.PI / 4, y + 5.6);
      } else if (def.style === 'sinhala') {
        // A square brick bastion with a little tiled watch pavilion.
        box(m.cityWall, tx, y + 4, tz, 6, 9, 6, am);
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const lx = sx * 2.4, lz = sz * 2.4;
          B.add(CYL, m.timber, tx + lx * Math.cos(am) + lz * Math.sin(am), y + 9.9, tz - lx * Math.sin(am) + lz * Math.cos(am), 0, 0, 0, 0.25, 2, 0.25);
        }
        B.add(hipRoof(5.2, 5.2, 2.2, 0.6), m.roof, tx, y + 10.8, tz, 0, am, 0);
        solid(tx, tz, 3, 3, am, y + 8.5);
      } else if (def.style === 'dzong') {
        // A white watchtower with a maroon band and a slate roof under a gilded finial.
        box(m.cityWall, tx, y + 4.5, tz, 5.4, 9, 5.4, am);
        box(m.trim, tx, y + 8.4, tz, 5.6, 1, 5.6, am);
        B.add(hipRoof(5.4, 5.4, 2, 0.8), m.roof, tx, y + 9, tz, 0, am, 0);
        B.add(new THREE.ConeGeometry(0.25, 1.2, 6), k.mats.gold, tx, y + 11.4, tz);
        solid(tx, tz, 2.7, 2.7, am, y + 9);
      } else if (def.style === 'khmer') {
        // A square laterite tower crowned with a little prang — or, in Burma, a brick bastion under a gilded bell stupa.
        box(m.cityWall, tx, y + 4, tz, 5.4, 8, 5.4, am);
        if (burmese) for (const g of burmeseStupa(1.5, 2)) B.add(g, k.mats.gold, tx, y + 8, tz, 0, am, 0);
        else B.add(prang(2.2, 5), m.curb, tx, y + 8, tz, 0, am, 0);
        solid(tx, tz, 2.7, 2.7, am, y + 8);
      } else if (def.style === 'oasis') {
        // A tapering round mud-brick tower with a crenellated top and a band of blue tile.
        B.add(new THREE.CylinderGeometry(2.6, 3.2, 10, 14), m.cityWall, tx, y + 4.5, tz);
        B.add(new THREE.CylinderGeometry(2.7, 2.7, 0.6, 14), m.trim, tx, y + 8.2, tz);
        for (let c = 0; c < 8; c++) B.add(BOX, m.cityWall, tx + Math.sin((c / 8) * TAU) * 2.3, y + 10, tz + Math.cos((c / 8) * TAU) * 2.3, 0, (c / 8) * TAU, 0, 0.9, 0.9, 0.5);
        k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2.9, y0: y - 2, y1: y + 9.5 });
      } else {
        B.add(CYL, m.cityWall, tx, y + 4.5, tz, 0, 0, 0, 5.5, 10, 5.5);
        B.add(new THREE.ConeGeometry(3.4, 4, 12), m.roof, tx, y + 11.5, tz);
        k.colliders.add({ kind: 'cyl', x: tx, z: tz, r: 2.8, y0: y - 2, y1: y + 9.5 });
      }
    }
  }
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const [gx, gz] = w(Math.sin(a) * RW, Math.cos(a) * RW);
    const yaw = a;
    if (eastern) {
      const f = frame(gx, gz, yaw);
      if (def.style === 'edo') {
        // A yagura gate: stone pylons, a timber gate house, iron-strapped doors left open.
        for (const sd of [-1, 1]) {
          const [px, pz] = f(sd * 5, 0);
          box(m.cityWall, px, y + 3.5, pz, 4, 7, 5, yaw);
          solid(px, pz, 2, 2.5, yaw, y + 10);
          const [dx, dz] = f(sd * 2.4, 2.4);
          box(m.timber, dx, y + 2.4, dz, 0.25, 4.8, 2.4, yaw + sd * 0.9);
        }
        box(m.wall, gx, y + 8.4, gz, 14, 3.4, 5, yaw);
        box(m.timber, gx, y + 6.6, gz, 6, 0.6, 5.2, yaw);
        B.add(eaveRoof(14, 5, 2.4, 1.5, 0.4), m.roof, gx, y + 10.1, gz, 0, yaw, 0);
        ridge(B, m.roof2, gx, y + 12.5, gz, yaw, 13);
        box(m.cloth, ...withY(f(0, 2.6), y + 5.2), 3.4, 1.2, 0.08, yaw);
      } else {
        // A Hanyang gate: a stone base with an arched tunnel under a two-tier pavilion.
        B.add(roundArchWall(12, 7, 5, [{ x: 0, half: 2.4, spring: 4 }]), m.cityWall, gx, y - 0.5, gz, 0, yaw, 0);
        for (const sd of [-1, 1]) {
          const [px, pz] = f(sd * 4.3, 0);
          solid(px, pz, 1.7, 2.5, yaw, y + 6.5);
        }
        pavilion(B, { plinth: m.cityWall, post: m.cloth2, roof: m.roof, trim: m.trim }, gx, y + 6.4, gz, yaw, 9, 3.6, 2.6, { tiers: 2, plinth: 0.2, lift: 1.2 });
      }
      continue;
    }
    const arch = def.style === 'victorian' || def.style === 'oasis' ? pointedArchWall(12, 11, 4, [{ x: 0, half: 2.8, spring: 4.6 }]) : roundArchWall(12, 10, 4, [{ x: 0, half: 2.8, spring: 4.2 }]);
    B.add(arch, m.cityWall, gx, y - 0.5, gz, 0, yaw, 0);
    const f = frame(gx, gz, yaw);
    for (const s of [-1, 1]) {
      const [px, pz] = f(s * 4.5, 0);
      solid(px, pz, 1.6, 2.1, yaw, y + 10);
      const [tx, tz] = f(s * 6.2, 0);
      box(m.cityWall, tx, y + 6, tz, 3, 13, 4.6, yaw);
    }
    box(m.cloth, ...withY(f(0, 2.3), y + 8), 3.2, 3.6, 0.1, yaw);
    if (def.style === 'dzong') {
      // A timber gate house cantilevered over the arch, a maroon band and a slate roof with a gilded finial.
      box(m.wall2, gx, y + 11.4, gz, 10, 2.8, 5.6, yaw);
      box(m.trim, gx, y + 13, gz, 10.4, 0.6, 6, yaw);
      for (let i = -2; i <= 2; i++) box(m.windowLit, ...withY(f(i * 1.8, 2.85), y + 11.4), 0.9, 1.2, 0.06, yaw);
      B.add(hipRoof(10, 5.6, 2.6, 1), m.roof, gx, y + 13.3, gz, 0, yaw, 0);
      B.add(new THREE.ConeGeometry(0.3, 1.4, 6), k.mats.gold, gx, y + 16.4, gz);
    }
    if (burmese) {
      // A brick gate under a five-tiered pyatthat, guarded by a pair of chinthe lions.
      box(m.cityWall, gx, y + 11.2, gz, 9, 2.4, 5.4, yaw);
      box(m.trim, gx, y + 12.5, gz, 9.4, 0.4, 5.8, yaw);
      for (const g of pyatthat(7, 5)) B.add(g, k.mats.gold, gx, y + 12.7, gz, 0, yaw, 0);
      for (const sd of [-1, 1]) {
        const [lx, lz] = f(sd * 4.6, 6.5);
        chinthe(B, m.wall3, k.mats.gold, lx, y, lz, yaw, 1.3);
        solid(lx, lz, 0.9, 1.2, yaw, y + 3);
      }
    } else if (def.style === 'khmer') {
      // A gate of faces: a sandstone tower over the arch, smiling to all four winds, and naga rails leading in.
      box(m.curb, gx, y + 11.6, gz, 5.6, 3.2, 5.6, yaw);
      towerFaces(B, m.curb, m.window, gx, y + 11.6, gz, 2.8, 2.2, yaw);
      B.add(prang(2.6, 7), m.curb, gx, y + 13.2, gz, 0, yaw, 0);
      for (const side of [-1, 1]) for (const s2 of [-1, 1]) {
        const [ax, az] = f(s2 * 3.6, side * 3), [bx, bz] = f(s2 * 3.6, side * 9);
        nagaRail(B, m.curb, bx, bz, ax, az, y);
      }
    }
    if (def.style === 'oasis') {
      // A tiled band and a little ribbed dome over the gate.
      box(m.trim, ...withY(f(0, 2.05), y + 11.2), 12.2, 0.8, 0.1, yaw);
      B.add(new THREE.SphereGeometry(2.2, 12, 8, 0, TAU, 0, Math.PI / 2), m.roof2, gx, y + 11.6, gz);
    }
    if (def.style === 'sinhala') {
      // A tiled gate pavilion over the arch, and a moonstone with guardstones at its foot (inside and out).
      B.add(hipRoof(13, 5, 3, 0.8), m.roof, gx, y + 12.5, gz, 0, yaw, 0);
      // Alakamandawa's gates are watched by a pair of gilded peacocks on the pavilion.
      if (hela) for (const sd of [-1, 1]) peacock(B, m.roof2, k.mats.gold, ...withY(f(sd * 6.1, 0), y + 12.6), yaw, 1.1);
      for (const side of [-1, 1]) {
        moonstone(B, m, k, ...f(0, side * 3.4), y, yaw + (side > 0 ? 0 : Math.PI));
        for (const s of [-1, 1]) guardstone(B, m, ...f(s * 2.2, side * 2.9), y, yaw + (side > 0 ? 0 : Math.PI));
      }
    }
  }

  /**
   * A viewpoint summit: a beam jutting out from a tower top towards the city
   * centre, with a hay cart right below it for the leap of faith.
   */
  const summit = (name: string, tx: number, tz: number, inner: number, top: number): void => {
    const dx = cx - tx, dz = cz - tz;
    const dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl;
    const yaw = Math.atan2(ux, uz);
    const outer = inner + 2;
    const mid = (inner - 0.6 + outer) / 2;
    box(m.wood, tx + ux * mid, top - 0.15, tz + uz * mid, 0.6, 0.3, outer - inner + 0.6, yaw);
    box(m.wood, tx + ux * (outer - 0.1), top - 0.9, tz + uz * (outer - 0.1), 0.12, 1.2, 0.12, yaw + Math.PI / 4);
    k.colliders.add({ kind: 'box', x: tx + ux * mid, z: tz + uz * mid, hx: 0.3, hz: (outer - inner + 0.6) / 2, yaw, y0: top - 0.3, y1: top });
    const hx = tx + ux * (outer + 0.6), hz = tz + uz * (outer + 0.6);
    hayCart(B, m, hx, hz, yaw, y);
    k.colliders.add({ kind: 'box', x: hx, z: hz, hx: 1.1, hz: 1.7, yaw, y0: y - 1, y1: y + 0.9 });
    reserve(hx, hz, 2.2);
    const hay = new THREE.Vector3(hx, y + 1.6, hz);
    info.hay.push(hay);
    info.viewpoints.push({ name, pos: new THREE.Vector3(tx + ux * (outer - 0.4), top + 0.05, tz + uz * (outer - 0.4)), hay });
  };

  // --- Landmarks ------------------------------------------------------------------------------
  const lm = (rad: number, ang: number): [number, number, number] => {
    const [x, z] = w(Math.sin(ang) * rad, Math.cos(ang) * rad);
    return [x, z, ang + Math.PI];
  };
  {
    // The tall one: church spire / clock tower — climbable viewpoint.
    const [x, z, yaw] = lm(RR + 14, Math.PI / 4);
    reserve(x, z, 13);
    if (rhenish) {
      // Cologne Cathedral: a tall Gothic nave of dark sandstone under a steep slate roof, and the west front's twin openwork spires.
      const f = frame(x, z, yaw);
      const [nx, nz] = f(0, -6);
      box(m.trim, nx, y + 8, nz, 10, 16, 20, yaw);
      B.add(gableRoof(20, 10, 7), m.roof2, nx, y + 16, nz, 0, yaw + Math.PI / 2, 0);
      solid(nx, nz, 5, 10, yaw, y + 16);
      for (let i = 0; i < 5; i++) for (const sx of [-5.05, 5.05]) box(m.window, ...withY(f(sx, -14 + i * 4), y + 8), 0.1, 7, 1.4, yaw);
      for (const sx of [-3.2, 3.2]) {
        const [tx, tz] = f(sx, 6);
        box(m.trim, tx, y + 14, tz, 4.6, 28, 4.6, yaw);
        B.add(new THREE.ConeGeometry(2.8, 16, 8), m.trim, tx, y + 36, tz, 0, yaw + Math.PI / 8, 0);
        for (let j = 0; j < 4; j++) box(m.window, ...withY(f(sx, 3.65), y + 6 + j * 6), 1.2, 3.6, 0.1, yaw);
        B.add(new THREE.ConeGeometry(0.4, 1.6, 6), k.mats.gold, tx, y + 44.8, tz);
        solid(tx, tz, 2.3, 2.3, yaw, y + 28);
      }
      const [px, pz] = f(0, 6);
      box(m.trim, px, y + 10, pz, 2, 20, 4.6, yaw);
      k.colliders.add({ kind: 'box', x: px, z: pz, hx: 5.4, hz: 2.3, yaw, y0: y + 27.8, y1: y + 28.2 });
      box(m.window, ...withY(f(0, 8.35), y + 13), 2.6, 2.6, 0.1, yaw);
      summit('The Cathedral’s Twin Spires', px, pz, 5.4, y + 28.2);
    } else if (egyptian) {
      // The pylon of Karnak: two great sloping towers either side of a tall gate, flagpoles in their niches, a painted band
      // along the top, and a granite obelisk with a gilded tip in front; the top of the western tower is the place to stand.
      const f = frame(x, z, yaw);
      for (const sd of [-1, 1]) {
        const [tx, tz] = f(sd * 7.5, 0);
        B.add(new THREE.CylinderGeometry(4.6 * Math.SQRT2, 6 * Math.SQRT2, 18, 4, 1), m.wall2, tx, y + 9, tz, 0, yaw + Math.PI / 4, 0, 1.25, 1, 0.62);
        box(m.trim, tx, y + 17.6, tz, 11.6, 0.8, 5.8, yaw);
        solid(tx, tz, 5.8, 2.9, yaw, y + 18);
        for (const k2 of [-1, 1]) {
          const [px, pz] = f(sd * 7.5 + k2 * 2.6, 3.6);
          B.add(CYL, m.timber, px, y + 11, pz, 0, 0, 0, 0.28, 22, 0.28);
          box(m.cloth, px + 0.6, y + 20.5, pz, 1.2, 1.6, 0.06, yaw);
        }
      }
      box(m.wall2, x, y + 6.5, z, 5, 13, 5, yaw);
      box(m.window, ...withY(f(0, 2.55), y + 4.5), 3, 9, 0.1, yaw);
      box(m.trim, x, y + 12.8, z, 5.4, 0.5, 5.4, yaw);
      const [ox, oz] = f(0, 12);
      B.add(new THREE.CylinderGeometry(0.55 * Math.SQRT2, 1.0 * Math.SQRT2, 15, 4, 1), m.wall3, ox, y + 7.5, oz, 0, yaw + Math.PI / 4, 0);
      B.add(new THREE.ConeGeometry(0.55 * Math.SQRT2, 1.4, 4), k.mats.gold, ox, y + 15.7, oz, 0, yaw + Math.PI / 4, 0);
      k.colliders.add({ kind: 'box', x: ox, z: oz, hx: 1, hz: 1, yaw, y0: y - 1, y1: y + 15 });
      summit('The Pylon of Karnak', ...f(-7.5, 0), 2.6, y + 18);
    } else if (aztec) {
      // The Templo Mayor: four stepped tiers of stuccoed stone, a double stair up the front, and the twin shrines on top —
      // Tlaloc's painted blue and white, Huitzilopochtli's red — with the platform between them to stand on.
      const f = frame(x, z, yaw);
      const tiers: [number, number][] = [[24, 5], [20, 5], [16, 5], [12, 5]];
      let ty = y;
      for (const [w, h] of tiers) {
        box(m.wall, x, ty + h / 2, z, w, h, w, yaw);
        box(m.trim, x, ty + h - 0.3, z, w + 0.2, 0.6, w + 0.2, yaw);
        solid(x, z, w / 2, w / 2, yaw, ty + h);
        ty += h;
      }
      for (const sx of [-2.6, 2.6]) {
        const [sxx, szz] = f(sx, 12.5);
        B.add(BOX, m.wall2, sxx, y + 10, szz, -0.72, yaw, 0, 4, 1, 26);
      }
      for (const [sx, mat] of [[-3, m.cloth2], [3, m.cloth]] as const) {
        const [hx, hz] = f(sx, -2);
        box(m.wall, hx, ty + 2.5, hz, 4.4, 5, 5, yaw);
        box(mat, hx, ty + 5.6, hz, 4.8, 1.2, 5.4, yaw);
        box(m.window, ...withY(f(sx, 0.55), ty + 1.6), 1.6, 3, 0.1, yaw);
        solid(hx, hz, 2.2, 2.5, yaw, ty + 6.2);
      }
      k.colliders.add({ kind: 'box', x, z, hx: 6, hz: 6, yaw, y0: ty - 0.2, y1: ty + 0.1 });
      summit('The Templo Mayor', ...f(0, 3), 2.4, ty + 0.1);
    } else if (parisian) {
      // Notre-Dame: a long nave of pale stone under a lead roof with its slender spire, and the west front's two square towers
      // joined by the gallery of the chimeras, where you stand among the gargoyles; the rose window between them.
      const f = frame(x, z, yaw);
      const [nx, nz] = f(0, -7);
      box(m.trim, nx, y + 8, nz, 11, 16, 22, yaw);
      B.add(gableRoof(22, 11, 6), m.roof, nx, y + 16, nz, 0, yaw + Math.PI / 2, 0);
      solid(nx, nz, 5.5, 11, yaw, y + 16);
      const [sx0, sz0] = f(0, -10);
      B.add(new THREE.ConeGeometry(1.1, 14, 8), m.roof2, sx0, y + 29, sz0);
      for (let i = 0; i < 5; i++) for (const sx of [-5.55, 5.55]) box(m.window, ...withY(f(sx, -15 + i * 4), y + 9), 0.1, 7, 1.4, yaw);
      for (const sx of [-3.6, 3.6]) {
        const [tx, tz] = f(sx, 6);
        box(m.trim, tx, y + 15, tz, 5, 30, 5, yaw);
        for (let j = 0; j < 2; j++) box(m.window, ...withY(f(sx, 3.45), y + 21 + j * 4.5), 1.0, 3.6, 0.1, yaw);
        solid(tx, tz, 2.5, 2.5, yaw, y + 30);
      }
      const [px, pz] = f(0, 6);
      box(m.trim, px, y + 12.5, pz, 2.4, 25, 5, yaw);
      B.add(new THREE.CylinderGeometry(2.1, 2.1, 0.12, 20), m.window, ...withY(f(0, 8.55), y + 16), Math.PI / 2, yaw, 0);
      for (const sx of [-1.8, 1.8]) box(m.window, ...withY(f(sx, 8.55), y + 5), 1.2, 6, 0.1, yaw);
      // The gallery's balustrade and a pair of gargoyles leaning out.
      box(m.trim, ...withY(f(0, 8.4), y + 25.6), 12.2, 1.1, 0.3, yaw);
      for (const sx of [-6, 6]) box(m.roof2, ...withY(f(sx, 8.8), y + 26.4), 0.6, 0.6, 1.2, yaw);
      k.colliders.add({ kind: 'box', x: px, z: pz, hx: 6.1, hz: 2.5, yaw, y0: y + 24.8, y1: y + 25.2 });
      summit('The Gallery of the Chimeras', px, pz, 5.6, y + 25.2);
    } else if (polish) {
      // St Mary's Basilica: a red brick nave under a steep roof, and two unequal towers on the west front — the taller crowned with a
      // ring of little spires round a green helm (the trumpeter's tower), the shorter with a plain copper cap.
      const f = frame(x, z, yaw);
      const [nx, nz] = f(0, -6);
      box(m.cityWall, nx, y + 7.5, nz, 10, 15, 20, yaw);
      B.add(gableRoof(20, 10, 7), m.roof, nx, y + 15, nz, 0, yaw + Math.PI / 2, 0);
      solid(nx, nz, 5, 10, yaw, y + 15);
      for (let i = 0; i < 5; i++) for (const sx of [-5.05, 5.05]) box(m.window, ...withY(f(sx, -14 + i * 4), y + 7.5), 0.1, 7, 1.4, yaw);
      const tall = f(-3.2, 6), short = f(3.2, 6);
      box(m.cityWall, tall[0], y + 15, tall[1], 4.6, 30, 4.6, yaw);
      // The trumpeter's belfry: four corner posts holding the helm up, open between them.
      B.add(new THREE.ConeGeometry(2.6, 11, 8), m.roof2, tall[0], y + 39, tall[1], 0, yaw + Math.PI / 8, 0);
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [sx2, sz2] = f(-3.2 + cx * 2, 6 + cz * 2);
        box(m.cityWall, sx2, y + 31.75, sz2, 0.4, 3.5, 0.4, yaw);
        B.add(new THREE.ConeGeometry(0.5, 3.6, 6), m.roof2, sx2, y + 35.3, sz2);
      }
      B.add(new THREE.SphereGeometry(0.5, 8, 6), k.mats.gold, tall[0], y + 44.9, tall[1]);
      solid(tall[0], tall[1], 2.3, 2.3, yaw, y + 30);
      box(m.cityWall, short[0], y + 12, short[1], 4.4, 24, 4.4, yaw);
      B.add(new THREE.SphereGeometry(2.4, 10, 6, 0, TAU, 0, Math.PI / 2), m.roof2, short[0], y + 24, short[1]);
      B.add(new THREE.ConeGeometry(0.9, 4, 8), m.roof2, short[0], y + 27.5, short[1]);
      solid(short[0], short[1], 2.2, 2.2, yaw, y + 24);
      for (let j = 0; j < 4; j++) for (const t of [tall, short]) box(m.window, t[0] + Math.sin(yaw) * 2.35, y + 6 + j * 5, t[1] + Math.cos(yaw) * 2.35, 1.2, 3, 0.1, yaw);
      const [px, pz] = f(0, 6);
      box(m.cityWall, px, y + 9, pz, 2, 18, 4.4, yaw);
      k.colliders.add({ kind: 'box', x: tall[0], z: tall[1], hx: 2.3, hz: 2.3, yaw, y0: y + 29.8, y1: y + 30.2 });
      summit('The Trumpeter’s Tower', tall[0], tall[1], 2.2, y + 30.2);
    } else if (def.style === 'tudor') {
      const f = frame(x, z, yaw);
      const [nx, nz] = f(0, -4);
      box(m.trim, nx, y + 4.5, nz, 9, 9, 18, yaw);
      B.add(gableRoof(18, 9, 5), m.roof, nx, y + 9, nz, 0, yaw + Math.PI / 2, 0);
      solid(nx, nz, 4.5, 9, yaw, y + 9);
      const [tx, tz] = f(0, 7);
      box(m.trim, tx, y + 9, tz, 5.5, 18, 5.5, yaw);
      B.add(new THREE.ConeGeometry(3.6, 12, 4), m.roof, tx, y + 24, tz, 0, yaw + Math.PI / 4, 0);
      solid(tx, tz, 2.75, 2.75, yaw, y + 18);
      for (let i = 0; i < 3; i++) box(m.window, ...withY(f(-4.55, -10 + i * 6), y + 4.5), 0.1, 3.4, 1.4, yaw);
      clockFace(B, m, f, 0, 9.8, y + 14, yaw);
      summit('St. Corvin’s Spire', tx, tz, 3.6, y + 18);
    } else if (def.style === 'colonial') {
      box(m.trim, x, y + 9, z, 4.4, 18, 4.4);
      box(m.wall, x, y + 18.6, z, 3.6, 1.2, 3.6);
      B.add(new THREE.ConeGeometry(2.4, 3.6, 4), m.roof, x, y + 21, z, 0, Math.PI / 4, 0);
      for (let i = 0; i < 4; i++) clockFace(B, m, frame(x, z, (i * Math.PI) / 2), 0, 2.25, y + 15, (i * Math.PI) / 2);
      solid(x, z, 2.2, 2.2, 0, y + 18);
      k.colliders.add({ kind: 'box', x, z, hx: 1.8, hz: 1.8, yaw: 0, y0: y + 18, y1: y + 19.2 });
      summit('The Clock Tower', x, z, 2.6, y + 18);
      // The lighthouse on the ramparts.
      const [lx, lz] = w(Math.sin(Math.PI * 0.75) * (RW - 2), Math.cos(Math.PI * 0.75) * (RW - 2));
      B.add(new THREE.CylinderGeometry(2.2, 3.2, 24, 16), m.wall, lx, y + 12, lz);
      B.add(new THREE.CylinderGeometry(2.6, 2.6, 0.6, 16), m.metal, lx, y + 24.3, lz);
      B.add(new THREE.CylinderGeometry(1.6, 1.6, 2.4, 12), k.mats.glow, lx, y + 25.8, lz);
      B.add(new THREE.ConeGeometry(2, 2, 12), m.roof, lx, y + 28, lz);
      k.colliders.add({ kind: 'cyl', x: lx, z: lz, r: 2.9, y0: y - 2, y1: y + 24 });
      summit('Galle Lighthouse', lx, lz, 3.3, y + 24.6);
    } else if (eastern) {
      // A five-storey wooden pagoda: Kyōhana's lacquered red, Hanyang's painted green (Palsangjeon).
      // Kyōhana's is the modelled Japanese pagoda (as tall as the built one, which still gives its storeys' colliders).
      const edo = def.style === 'edo';
      const p = pagoda(edo ? new GeoBatch() : B, { body: edo ? m.wall : m.wall2, roof: m.roof, trim: m.trim, finial: k.mats.bronze }, x, y, z, 5, 8.4, yaw, edo ? 0.5 : 0.9, 4.2);
      if (edo) B.addProp(placePropAt('pagoda', x, y, z, yaw, p.top - y));
      for (const st of p.storeys) k.colliders.add({ kind: 'box', x, z, hx: st.half, hz: st.half, yaw, y0: st.y0 - 0.2, y1: st.y1 });
      k.colliders.add({ kind: 'box', x, z, hx: 5.2, hz: 5.2, yaw, y0: y - 2, y1: y + 0.8 });
      summit(def.style === 'edo' ? 'Kyōhana Pagoda' : tang ? 'The Great Wild Goose Pagoda' : 'Palsang Pagoda', x, z, p.storeys[p.storeys.length - 1].half, p.top);
    } else if (def.style === 'sketch') {
      // The Inkwell Tower: a squat inkwell of black glass, a white tower rising out of it ringed in ink, and a quill leaning on it.
      B.add(new THREE.CylinderGeometry(6, 6.6, 5, 20), m.timber, x, y + 2.5, z);
      B.add(new THREE.CylinderGeometry(3.6, 6, 1.6, 20), m.timber, x, y + 5.8, z);
      const H = 22;
      B.add(new THREE.CylinderGeometry(3, 3.4, H, 16), m.wall, x, y + 6.6 + H / 2, z);
      for (let i = 1; i <= 5; i++) B.add(new THREE.CylinderGeometry(3.35 - i * 0.07, 3.35 - i * 0.07, 0.35, 16), m.trim, x, y + 6.6 + i * 3.8, z);
      const top = y + 6.6 + H;
      B.add(new THREE.CylinderGeometry(4, 3, 1, 16), m.wall2, x, top + 0.5, z);
      B.add(new THREE.ConeGeometry(3.4, 4, 16), m.roof2, x, top + 3.4, z);
      // The quill: a long shaft and a feather vane, leaning against the tower.
      const qx = x + 4.2, qz = z - 2;
      B.add(new THREE.CylinderGeometry(0.12, 0.25, 30, 8), m.wall3, qx, y + 15, qz, 0, 0, -0.18);
      B.add(new THREE.SphereGeometry(1, 10, 8), m.wall, qx - 2.4, y + 25, qz, 0, 0, -0.18, 1.1, 7, 0.12);
      k.colliders.add({ kind: 'cyl', x, z, r: 6.3, y0: y - 2, y1: y + 6.6 });
      k.colliders.add({ kind: 'cyl', x, z, r: 3.4, y0: y + 6, y1: top });
      k.colliders.add({ kind: 'cyl', x, z, r: 4, y0: top - 0.2, y1: top + 1 });
      summit('The Inkwell Tower', x, z, 4, top + 1);
    } else if (def.style === 'dzong') {
      // The Utse: the central tower of the dzong, tapering white walls, rows of dark windows, a maroon band and a golden roof.
      const H = 24;
      B.add(new THREE.CylinderGeometry(4.6 * Math.SQRT2, 6 * Math.SQRT2, H, 4, 1), m.wall, x, y + H / 2, z, 0, yaw + Math.PI / 4, 0);
      for (let fl = 0; fl < 5; fl++) {
        const half = 6 - (1.4 * (fl * 4.4 + 3)) / H;
        for (let i = 0; i < 4; i++) {
          const a = yaw + (i * Math.PI) / 2;
          for (const sd of [-1, 0, 1]) {
            const [wx, wz] = frame(x, z, a)(sd * half * 0.5, half + 0.05);
            box(fl === 4 ? m.windowLit : m.window, wx, y + 3 + fl * 4.4, wz, 1, 1.5, 0.08, a);
          }
        }
      }
      box(m.trim, x, y + H - 0.6, z, 9.6, 1.2, 9.6, yaw);
      const top = y + H;
      box(m.cityWall, x, top + 0.15, z, 10, 0.3, 10, yaw);
      for (const [sx, sz2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [px, pz] = frame(x, z, yaw)(sx * 2.2, sz2 * 2.2);
        B.add(CYL, m.timber, px, top + 1.6, pz, 0, 0, 0, 0.3, 2.8, 0.3);
      }
      B.add(hipRoof(5, 5, 2.4, 1.2), m.roof2, x, top + 3, z, 0, yaw, 0);
      B.add(new THREE.CylinderGeometry(0.2, 0.5, 2.2, 8), k.mats.gold, x, top + 6.4, z);
      k.colliders.add({ kind: 'box', x, z, hx: 4.8, hz: 4.8, yaw, y0: y - 2, y1: top + 0.3 });
      summit('The Utse Tower', x, z, 4.8, top + 0.3);
    } else if (burmese) {
      // The Golden Pagoda: a great gilded bell stupa on three brick terraces, with chinthe at the stairs.
      box(m.cityWall, x, y + 1.5, z, 15, 3, 15, yaw);
      solid(x, z, 7.5, 7.5, yaw, y + 3);
      const parts = burmeseStupa(4.4, 3);
      parts.forEach((g, i) => B.add(g, i < 3 ? m.wall3 : k.mats.gold, x, y + 3, z, 0, yaw, 0));
      k.colliders.add({ kind: 'cyl', x, z, r: 5.6, y0: y + 2.8, y1: y + 3 + 4.4 * 0.84 });
      k.colliders.add({ kind: 'cyl', x, z, r: 4.6, y0: y + 6, y1: y + 3 + 4.4 * 2.2 });
      for (let i = 0; i < 4; i++) {
        const a = yaw + (i * Math.PI) / 2;
        const [lx, lz] = frame(x, z, a)(2.6, 8.4);
        chinthe(B, m.wall3, k.mats.gold, lx, y, lz, a, 1.1);
      }
      summit('The Golden Pagoda', x, z, 2.2, y + 3 + 4.4 * 2.2);
    } else if (siamese) {
      // Wat Chaiwatthanaram: three laterite terraces with a little prang at each corner, a gallery-ringed shaft, and the tall
      // corncob prang of the central tower over the river; the balcony round the prang's foot is the place to stand.
      const terr: [number, number][] = [[20, 4], [15, 4], [10.5, 4]];
      let ty = y;
      terr.forEach(([w, h], i) => {
        box(i === 1 ? m.wall3 : m.cityWall, x, ty + h / 2, z, w, h, w, yaw);
        box(m.trim, x, ty + h - 0.2, z, w + 0.2, 0.4, w + 0.2, yaw);
        solid(x, z, w / 2, w / 2, yaw, ty + h);
        ty += h;
        if (i === 0) for (const [sx, sz2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const [cx2, cz2] = frame(x, z, yaw)(sx * 8.4, sz2 * 8.4);
          box(m.curb, cx2, ty + 1.2, cz2, 2.4, 2.4, 2.4, yaw);
          B.add(prang(1.2, 4.2), m.curb, cx2, ty + 2.4, cz2, 0, yaw, 0);
          solid(cx2, cz2, 1.2, 1.2, yaw, ty + 2.4);
        }
      });
      box(m.curb, x, ty + 3, z, 7.2, 6, 7.2, yaw);
      k.colliders.add({ kind: 'box', x, z, hx: 3.6, hz: 3.6, yaw, y0: ty - 0.2, y1: ty + 6 });
      box(m.trim, x, ty + 6, z, 7.6, 0.3, 7.6, yaw);
      B.add(prang(2.5, 13), m.curb, x, ty + 6, z, 0, yaw, 0);
      B.add(new THREE.ConeGeometry(0.22, 2.4, 6), k.mats.gold, x, ty + 6 + 14.2, z);
      summit('The Prang of Wat Chaiwatthanaram', x, z, 3.6, ty + 6);
    } else if (def.style === 'khmer') {
      // The Tower of Faces: two terraces, a shaft smiling to the four winds, and a lotus-bud prang on top.
      box(m.cityWall, x, y + 2, z, 13, 4, 13, yaw);
      box(m.curb, x, y + 6, z, 9.5, 4, 9.5, yaw);
      solid(x, z, 6.5, 6.5, yaw, y + 4);
      k.colliders.add({ kind: 'box', x, z, hx: 4.75, hz: 4.75, yaw, y0: y + 3.8, y1: y + 8 });
      box(m.curb, x, y + 14, z, 6.4, 12, 6.4, yaw);
      k.colliders.add({ kind: 'box', x, z, hx: 3.2, hz: 3.2, yaw, y0: y + 7.8, y1: y + 20 });
      towerFaces(B, m.curb, m.window, x, y + 14, z, 3.2, 3.6, yaw);
      towerFaces(B, m.curb, m.window, x, y + 6, z, 4.75, 2.2, yaw + Math.PI / 4);
      B.add(prang(2.4, 9), m.curb, x, y + 20, z, 0, yaw, 0);
      summit('The Tower of Faces', x, z, 3.2, y + 20);
    } else if (ottoman) {
      // The great mosque: a square hall under a grey lead dome with half-domes, and four pencil minarets at its corners.
      box(m.wall, x, y + 7, z, 22, 14, 22);
      B.add(new THREE.SphereGeometry(9, 20, 12, 0, TAU, 0, Math.PI / 2), m.roof, x, y + 16, z);
      B.add(new THREE.CylinderGeometry(9.2, 9.6, 2.2, 20), m.wall, x, y + 15, z);
      for (const [dx, dz] of [[11, 0], [-11, 0], [0, 11], [0, -11]]) B.add(new THREE.SphereGeometry(5, 14, 8, 0, TAU, 0, Math.PI / 2), m.roof, x + dx * 0.7, y + 14, z + dz * 0.7);
      B.add(new THREE.ConeGeometry(0.5, 2.6, 8), k.mats.gold, x, y + 26.2, z);
      solid(x, z, 11, 11, 0, y + 14);
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const mx = x + dx * 13, mz = z + dz * 13;
        B.add(new THREE.CylinderGeometry(1.1, 1.3, 34, 12), m.trim, mx, y + 17, mz);
        B.add(new THREE.CylinderGeometry(1.8, 1.8, 0.5, 12), m.trim, mx, y + 26, mz);
        B.add(new THREE.ConeGeometry(1.2, 6, 12), m.roof, mx, y + 37, mz);
        solid(mx, mz, 1.1, 1.1, 0, y + 34);
      }
      k.colliders.add({ kind: 'cyl', x, z, r: 9, y0: y + 24.6, y1: y + 25.1 });
      summit('The Great Dome', x, z, 6, y + 25.1);
    } else if (def.style === 'oasis') {
      // The Blue Minaret: a tapering brick shaft banded with turquoise and lapis, a lantern gallery on its corbels.
      const H = 32;
      B.add(new THREE.CylinderGeometry(4.2, 5, 1.6, 16), m.cityWall, x, y + 0.8, z);
      B.add(new THREE.CylinderGeometry(2.4, 3.6, H, 16), m.wall3, x, y + 1.6 + H / 2, z);
      for (let i = 1; i <= 6; i++) {
        const r0 = 3.6 - (1.2 * i * 5) / H;
        B.add(new THREE.CylinderGeometry(r0 + 0.08, r0 + 0.12, 0.7, 16), i % 2 ? m.trim : m.roof2, x, y + 1.6 + i * 5, z);
      }
      const top = y + 1.6 + H;
      B.add(new THREE.CylinderGeometry(3.6, 2.4, 1.6, 16), m.wall2, x, top + 0.2, z);
      B.add(new THREE.CylinderGeometry(3.6, 3.6, 0.3, 16), m.trim, x, top + 1.1, z);
      for (let c = 0; c < 12; c++) {
        const a = (c / 12) * TAU;
        B.add(CYL, m.timber, x + Math.sin(a) * 3.2, top + 2.3, z + Math.cos(a) * 3.2, 0, 0, 0, 0.2, 2.2, 0.2);
      }
      B.add(new THREE.ConeGeometry(3.8, 2.6, 16), m.roof2, x, top + 4.7, z);
      B.add(new THREE.ConeGeometry(0.2, 1.4, 6), k.mats.gold, x, top + 6.6, z);
      k.colliders.add({ kind: 'cyl', x, z, r: 3, y0: y - 2, y1: top - 0.2 });
      k.colliders.add({ kind: 'cyl', x, z, r: 3.6, y0: top - 0.6, y1: top + 1.25 });
      summit('The Blue Minaret', x, z, 3.6, top + 1.25);
    } else if (def.style === 'sinhala') {
      // Ratnaprasada: a four-storey palace tower, lime-white with double tiled roofs, each storey a ledge to climb.
      let ty = y;
      const sizes = [11, 9, 7.2, 5.6];
      sizes.forEach((sz, i) => {
        const h = 4.2;
        box(i % 2 ? m.wall3 : m.wall, x, ty + h / 2, z, sz, h, sz, yaw);
        for (const sd of [-1, 1]) box(m.window, ...withY(frame(x, z, yaw)(sd * sz * 0.25, sz / 2 + 0.05), ty + h * 0.55), 0.9, 1.4, 0.06, yaw);
        k.colliders.add({ kind: 'box', x, z, hx: sz / 2, hz: sz / 2, yaw, y0: i === 0 ? y - 2 : ty - 0.2, y1: ty + h });
        ty += h;
        B.add(hipRoof(sz, sz, 1.2, 0.9), m.roof, x, ty - 0.1, z, 0, yaw, 0);
        box(m.trim, x, ty + 0.1, z, sz + 0.4, 0.3, sz + 0.4, yaw);
        ty += 0.3;
      });
      // The crowning pavilion: four posts and a steep tiled roof with a gilt finial.
      const top = ty;
      for (const [sx, sz2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [px, pz] = frame(x, z, yaw)(sx * 1.9, sz2 * 1.9);
        B.add(CYL, m.timber, px, top + 1.4, pz, 0, 0, 0, 0.28, 2.8, 0.28);
      }
      B.add(hipRoof(4.2, 4.2, 2.6, 0.8), m.roof2, x, top + 2.8, z, 0, yaw, 0);
      if (hela) peacock(B, m.roof2, k.mats.gold, x, top + 5.3, z, yaw, 1.3);
      else B.add(new THREE.ConeGeometry(0.25, 1.4, 6), k.mats.gold, x, top + 6, z);
      summit(hela ? 'The Peacock Tower' : kandyan ? 'The Octagon Tower' : ruhuna ? 'The Lighthouse Tower' : 'Ratnaprasada Tower', x, z, sizes[sizes.length - 1] / 2, top);
    } else if (terem) {
      // St Sophia: a white stone church on a square plan, a great golden onion dome on a tall drum and four smaller ones.
      box(m.wall3, x, y + 10, z, 14, 20, 14);
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) box(m.window, x + sd * 7.05, y + 6 + i * 3.6, z, 0.1, 2, 0.9, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        B.add(gableRoof(14, 2.2, 1.4), m.roof2, x + Math.sin(a) * 6, y + 20, z + Math.cos(a) * 6, 0, a + Math.PI / 2, 0);
      }
      B.add(new THREE.CylinderGeometry(3.2, 3.2, 7, 16), m.wall3, x, y + 23.5, z);
      const onion = (r: number, h: number): THREE.BufferGeometry => new THREE.LatheGeometry([[r * 0.78, 0], [r, h * 0.16], [r * 0.98, h * 0.36], [r * 0.76, h * 0.56], [r * 0.42, h * 0.74], [r * 0.16, h * 0.9], [0.02, h]].map(([a, b]) => new THREE.Vector2(a, b)), 18);
      B.add(onion(3.8, 8), k.mats.gold, x, y + 27, z);
      B.add(new THREE.BoxGeometry(0.2, 2.4, 0.2), k.mats.gold, x, y + 36.2, z);
      B.add(new THREE.BoxGeometry(1.4, 0.2, 0.2), k.mats.gold, x, y + 36.6, z);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        B.add(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 12), m.wall3, x + sx * 4.6, y + 21.7, z + sz * 4.6);
        B.add(onion(1.9, 4), m.roof2, x + sx * 4.6, y + 23.4, z + sz * 4.6);
      }
      solid(x, z, 7, 7, 0, y + 20);
      k.colliders.add({ kind: 'box', x, z, hx: 7.2, hz: 7.2, yaw: 0, y0: y + 19.9, y1: y + 20.4 });
      summit('St Sophia’s Domes', x, z, 6.8, y + 20.4);
    } else if (def.style === 'baronial') {
      // Dunmarrow Keep: a granite tower house with corner bartizans and a parapet walk.
      box(m.wall3, x, y + 13, z, 9, 26, 9);
      box(m.trim, x, y + 26.4, z, 10, 0.8, 10);
      for (let i = -2; i <= 2; i++) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        box(m.trim, x + sx * 4.8 + sz * i * 2, y + 27.3, z + sz * 4.8 + sx * i * 2, sz ? 1 : 0.5, 1, sx ? 1 : 0.5);
      }
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        B.add(new THREE.CylinderGeometry(1.3, 1.1, 5, 10), m.wall3, x + sx * 4.6, y + 24.5, z + sz * 4.6);
        B.add(new THREE.ConeGeometry(1.6, 3.4, 10), m.roof, x + sx * 4.6, y + 28.7, z + sz * 4.6);
      }
      box(m.wall3, x, y + 29.5, z, 4.4, 5, 4.4);
      B.add(gableRoof(4.4, 4.4, 2.6), m.roof, x, y + 32, z, 0, 0, 0);
      for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) box(m.window, x + sd * 4.55, y + 4 + i * 4.5, z, 0.1, 1.8, 0.9, 0);
      for (let i = 0; i < 4; i++) clockFace(B, m, frame(x, z, (i * Math.PI) / 2), 0, 4.6, y + 21, (i * Math.PI) / 2, 1.8);
      solid(x, z, 4.5, 4.5, 0, y + 26);
      k.colliders.add({ kind: 'box', x, z, hx: 5, hz: 5, yaw: 0, y0: y + 25.9, y1: y + 26.8 });
      summit('Dunmarrow Keep', x, z, 4.4, y + 26.8);
    } else if (belle) {
      // The Teatro Amazonas: a rose-pink hall with white columns under a dome of glazed tiles in green, gold and blue.
      box(m.wall, x, y + 9, z, 18, 18, 24);
      for (let i = -3; i <= 3; i++) box(m.trim, x + i * 2.4, y + 5, z + 12.3, 0.9, 10, 0.9);
      box(m.trim, x, y + 10.6, z + 12.4, 18, 1.2, 1.2);
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) box(m.window, x + sd * 9.05, y + 4 + i * 3.6, z - 6 + i * 4, 0.1, 2.2, 1.2, 0);
      B.add(new THREE.CylinderGeometry(6, 6, 4, 24), m.trim, x, y + 20, z - 3);
      const tiles = [0x2a7a3a, 0xf2c22e, 0x2a5aa8].map((c) => toonUnique(c));
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2;
        B.add(new THREE.SphereGeometry(6.2, 6, 10, a0, Math.PI / 6, 0, Math.PI / 2), tiles[i % 3], x, y + 22, z - 3);
      }
      B.add(new THREE.CylinderGeometry(0.8, 1.2, 3, 10), m.trim, x, y + 29.5, z - 3);
      B.add(new THREE.ConeGeometry(0.5, 2.4, 8), k.mats.gold, x, y + 32, z - 3);
      solid(x, z, 9, 12, 0, y + 18);
      k.colliders.add({ kind: 'box', x, z, hx: 9.2, hz: 12.2, yaw: 0, y0: y + 17.9, y1: y + 18.3 });
      summit('The Opera House Dome', x, z - 3, 6, y + 18.3);
    } else {
      // A great clock tower over Kingsbridge.
      box(m.wall3, x, y + 16, z, 6.5, 32, 6.5);
      box(m.trim, x, y + 32.6, z, 7.4, 1.4, 7.4);
      box(m.wall3, x, y + 35, z, 5.6, 3.6, 5.6);
      B.add(new THREE.ConeGeometry(4.2, 10, 4), m.roof2, x, y + 41.8, z, 0, Math.PI / 4, 0);
      B.add(new THREE.ConeGeometry(0.4, 4, 6), k.mats.gold, x, y + 48.6, z);
      for (let i = 0; i < 4; i++) clockFace(B, m, frame(x, z, (i * Math.PI) / 2), 0, 3.3, y + 28, (i * Math.PI) / 2, 2.4);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) box(m.window, x + s * 3.3, y + 4 + i * 4, z, 0.1, 2.4, 1, 0);
      solid(x, z, 3.25, 3.25, 0, y + 32);
      k.colliders.add({ kind: 'box', x, z, hx: 3.7, hz: 3.7, yaw: 0, y0: y + 31.9, y1: y + 33.3 });
      k.colliders.add({ kind: 'box', x, z, hx: 2.8, hz: 2.8, yaw: 0, y0: y + 33.2, y1: y + 36.8 });
      summit('The Great Clock', x, z, 4.1, y + 33.3);
    }
  }
  {
    // The tavern: a big enterable building off the ring.
    const [x, z, yaw] = lm(RR - 13, Math.PI * 1.25);
    reserve(x, z, 10);
    const name = rhenish ? 'The Golden Barrel' : polish ? 'The Pierogi Cellar' : parisian ? 'Le Chat Noir' : aztec ? 'The House of Chocolate' : egyptian ? 'The House of Beer' : siamese ? 'The Boat Noodle House' : ottoman ? 'The Copper Kettle Coffeehouse' : def.style === 'tudor' ? 'The Crow & Quill' : def.style === 'colonial' ? 'The Rampart Arms' : terem ? 'The Kvass Cellar' : belle ? 'The Rubber Barons’ Café' : def.style === 'baronial' ? 'The Thistle & Dirk' : def.style === 'edo' ? 'The Plum Blossom Teahouse' : def.style === 'hanok' ? 'The Willow Jumak' : def.style === 'sinhala' ? 'The Jaggery Ambalama' : def.style === 'oasis' ? 'The Caravan Chaikhana' : hela ? 'The Ravanahatha House' : kandyan ? 'The Kiri Te Kade' : ruhuna ? 'The Curd and Treacle House' : burmese ? 'The Laphet Tea Shop' : def.style === 'khmer' ? 'The Lotus Sala' : def.style === 'dzong' ? 'The Butter Lamp Inn' : def.style === 'sketch' ? 'The Blank Page Inn' : 'The Brass Lantern';
    house(B, k, m, def.style, x, z, yaw, 12, 10, 2, true, name, info, r, solid, y);
  }
  {
    // The hall (guildhall / Dutch church / grand hall).
    const [x, z, yaw] = lm(RR + 14, Math.PI * 0.75);
    reserve(x, z, 13);
    const f = frame(x, z, yaw);
    const wd = 20, dp = 12, hh = def.style === 'victorian' ? 12 : eastern ? 6.5 : 9;
    if (eastern) {
      // A temple hall (Kyōhana) or a palace hall (Hanyang) on a stone platform, under a great curved roof.
      box(m.cityWall, x, y + 0.6, z, wd + 3, 1.2, dp + 3, yaw);
      box(m.wall, x, y + 1.2 + hh / 2, z, wd, hh, dp, yaw);
      for (let i = -3; i <= 3; i++) {
        const [px, pz] = f(i * (wd / 6.4), dp / 2 + 0.25);
        box(def.style === 'edo' ? m.trim : m.cloth2, px, y + 1.2 + hh / 2, pz, 0.45, hh, 0.45, yaw);
      }
      box(m.trim, x, y + 1.2 + hh - 0.3, z, wd + 0.6, 0.6, dp + 0.6, yaw);
      B.add(eaveRoof(wd, dp, 4.8, 2.4, def.style === 'edo' ? 0.6 : 1.4), m.roof, x, y + 1.2 + hh, z, 0, yaw, 0);
      ridge(B, m.roof2, x, y + 1.2 + hh + 4.8, z, yaw, wd - dp + 1, 0.8);
      solid(x, z, wd / 2 + 1.5, dp / 2 + 1.5, yaw, y + 1.2);
      solid(x, z, wd / 2, dp / 2, yaw, y + 1.2 + hh);
      const [dx, dz] = f(0, dp / 2 + 0.06);
      box(m.door, dx, y + 2.9, dz, 3, 3.4, 0.12, yaw);
      const [lx, lz] = f(-4, dp / 2 + 3.2), [rx2, rz2] = f(4, dp / 2 + 3.2);
      stoneLantern(B, m.cityWall, k.mats.glow, lx, y, lz, 1.2);
      stoneLantern(B, m.cityWall, k.mats.glow, rx2, y, rz2, 1.2);
    }
    const sinh = def.style === 'sinhala' || def.style === 'oasis' || def.style === 'khmer' || def.style === 'dzong';
    if (def.style === 'dzong') {
      // A lhakhang: white walls on a stone footing, a maroon kemar band, and a golden roof in two tiers.
      box(m.cityWall, x, y + 0.5, z, wd + 2, 1, dp + 2, yaw);
      box(m.wall, x, y + 1 + hh / 2, z, wd, hh, dp, yaw);
      box(m.trim, x, y + 1 + hh - 0.6, z, wd + 0.2, 1.2, dp + 0.2, yaw);
      for (let i = -3; i <= 3; i++) box(m.window, ...withY(f(i * 2.6, dp / 2 + 0.05), y + 1 + hh * 0.5), 1, 1.6, 0.08, yaw);
      B.add(hipRoof(wd, dp, 2.4, 1.2), m.roof2, x, y + 1 + hh, z, 0, yaw, 0);
      box(m.wall2, x, y + 1 + hh + 2.4, z, wd * 0.35, 1.4, dp * 0.35, yaw);
      B.add(hipRoof(wd * 0.35, dp * 0.35, 1.8, 0.8), m.roof2, x, y + 1 + hh + 3.1, z, 0, yaw, 0);
      B.add(new THREE.ConeGeometry(0.3, 1.6, 6), k.mats.gold, x, y + 1 + hh + 5.6, z);
      solid(x, z, wd / 2 + 1, dp / 2 + 1, yaw, y + 1);
      solid(x, z, wd / 2, dp / 2, yaw, y + 1 + hh);
      const [dx, dz] = f(0, dp / 2 + 0.06);
      box(m.door, dx, y + 2.8, dz, 2.6, 3.6, 0.12, yaw);
      box(m.trim, ...withY(f(0, dp / 2 + 0.08), y + 4.9), 3.4, 0.4, 0.06, yaw);
    } else if (def.style === 'khmer') {
      // A royal sala: a teak hall on a laterite platform under three tiers of tiled roof with naga finials.
      box(m.cityWall, x, y + 0.6, z, wd + 3, 1.2, dp + 3, yaw);
      for (let i = -3; i <= 3; i++) for (const sd of [-1, 1]) {
        const [px, pz] = f(i * (wd / 6.4), sd * (dp / 2 + 0.6));
        B.add(CYL, m.trim, px, y + 1.2 + 3, pz, 0, 0, 0, 0.45, 6, 0.45);
      }
      box(m.wall, x, y + 1.2 + 2.6, z, wd - 2, 5.2, dp - 2, yaw);
      let ry = y + 7.2;
      [[wd + 1.6, dp + 1.6, 2.6], [wd * 0.7, dp * 0.8, 2.4], [wd * 0.4, dp * 0.6, 2.2]].forEach(([rw, rd, rh], i) => {
        B.add(gableRoof(rw, rd, rh, 0.6), i === 0 ? m.roof2 : m.roof2, x, ry, z, 0, yaw, 0);
        for (const sd of [-1, 1]) {
          const [nx, nz] = f(sd * (rw / 2 + 0.4), 0);
          B.add(new THREE.ConeGeometry(0.18, 1.4, 6), k.mats.gold, nx, ry + rh + 0.3, nz, 0, 0, sd * 0.5);
        }
        ry += rh * 0.75;
      });
      solid(x, z, wd / 2 + 1.5, dp / 2 + 1.5, yaw, y + 1.2);
      solid(x, z, wd / 2 - 1, dp / 2 - 1, yaw, y + 7.2);
      const [dx, dz] = f(0, dp / 2 - 0.95);
      box(m.door, dx, y + 3.2, dz, 2.6, 4, 0.12, yaw);
    } else if (def.style === 'oasis') {
      // A madrasa: a tiled iwan portal before a hall crowned with a ribbed turquoise dome.
      box(m.wall, x, y + 4.5, z, wd, 9, dp, yaw);
      solid(x, z, wd / 2, dp / 2, yaw, y + 9);
      const [px, pz] = f(0, dp / 2 + 0.8);
      B.add(pointedArchWall(9, 13, 1.6, [{ x: 0, half: 2.6, spring: 7 }]), m.wall2, px, y, pz, 0, yaw, 0);
      box(m.trim, ...withY(f(0, dp / 2 + 1.65), y + 11.4), 8.6, 1.6, 0.08, yaw);
      for (const sd of [-1, 1]) {
        const [mx, mz] = f(sd * 4.8, dp / 2 + 0.8);
        B.add(new THREE.CylinderGeometry(0.6, 0.7, 14, 10), m.trim, mx, y + 7, mz);
        k.colliders.add({ kind: 'cyl', x: mx, z: mz, r: 0.7, y0: y - 1, y1: y + 14 });
      }
      B.add(new THREE.CylinderGeometry(4.2, 4.2, 2.4, 20), m.wall2, x, y + 10.2, z);
      const dome = onionDome(4.4, 24);
      B.add(dome, m.roof2, x, y + 11.2, z, 0, 0, 0, 1, 0.75, 1);
      B.add(new THREE.ConeGeometry(0.2, 1.6, 6), k.mats.gold, x, y + 11.2 + 4.4 * 2.15 * 0.75 + 0.6, z);
      const [dx, dz] = f(0, dp / 2 + 0.9);
      box(m.door, dx, y + 2.2, dz, 2.6, 4.4, 0.12, yaw);
    } else if (def.style === 'sinhala') {
      // An image house on a stone platform: stone pillars, a double tiled roof, a moonstone and guardstones at the steps.
      box(m.curb, x, y + 0.5, z, wd + 3, 1, dp + 3, yaw);
      box(m.wall, x, y + 1 + hh / 2, z, wd, hh, dp, yaw);
      for (let i = -3; i <= 3; i++) {
        const [px, pz] = f(i * (wd / 6.4), dp / 2 + 1);
        box(m.curb, px, y + 1 + hh / 2, pz, 0.5, hh, 0.5, yaw);
      }
      B.add(hipRoof(wd + 2, dp + 2.4, 2.4, 0.6), m.roof, x, y + 1 + hh, z, 0, yaw, 0);
      box(m.wall, x, y + 1 + hh + 2.8, z, wd * 0.5, 1.4, dp * 0.4, yaw);
      B.add(hipRoof(wd * 0.5, dp * 0.4, 2.2, 0.7), m.roof2, x, y + 1 + hh + 3.5, z, 0, yaw, 0);
      solid(x, z, wd / 2 + 1.5, dp / 2 + 1.5, yaw, y + 1);
      solid(x, z, wd / 2, dp / 2, yaw, y + 1 + hh);
      const [dx, dz] = f(0, dp / 2 + 0.06);
      box(m.door, dx, y + 2.8, dz, 2.6, 3.4, 0.12, yaw);
      moonstone(B, m, k, ...f(0, dp / 2 + 2.6), y, yaw);
      for (const sd of [-1, 1]) guardstone(B, m, ...f(sd * 1.9, dp / 2 + 1.9), y, yaw);
    }
    if (!eastern && !sinh) {
    box(def.style === 'tudor' ? m.trim : m.wall, x, y + hh / 2, z, wd, hh, dp, yaw);
    solid(x, z, wd / 2, dp / 2, yaw, y + hh);
    }
    if (eastern || sinh) {
      // Built above.
    } else if (def.style === 'colonial') {
      // Curved Dutch gable on the front.
      const [gx, gz] = f(0, dp / 2 + 0.1);
      B.add(new THREE.CylinderGeometry(4, 4, 0.6, 16, 1, false, -Math.PI / 2, Math.PI), m.wall, gx, y + hh, gz, Math.PI / 2, yaw, 0);
      B.add(hipRoof(wd, dp, 4), m.roof, x, y + hh, z, 0, yaw, 0);
    } else if (def.style === 'victorian') {
      B.add(gableRoof(wd, dp, 4), m.roof, x, y + hh, z, 0, yaw, 0);
      for (let i = -3; i <= 3; i++) {
        const [px, pz] = f(i * 2.8, dp / 2 + 0.3);
        box(m.trim, px, y + hh + 1.5, pz, 0.5, 3, 0.5, yaw);
        B.add(new THREE.ConeGeometry(0.4, 1.4, 4), m.trim, px, y + hh + 3.6, pz);
      }
    } else {
      B.add(gableRoof(wd, dp, 5), m.roof2, x, y + hh, z, 0, yaw, 0);
    }
    if (!eastern && !sinh) {
      for (let i = -3; i <= 3; i++) {
        const [px, pz] = f(i * 2.6, dp / 2 + 0.05);
        box(m.window, px, y + hh * 0.6, pz, 1.1, hh * 0.45, 0.1, yaw);
      }
      const [dx, dz] = f(0, dp / 2 + 0.06);
      box(m.door, dx, y + 1.6, dz, 2.2, 3.2, 0.12, yaw);
    }
  }
  {
    // Plaza centrepiece.
    if (def.style === 'colonial' || def.style === 'victorian') {
      // A white clock tower: Galle's on the ramparts square, Kingsbridge's in the market (a model).
      B.addProp(placePropAt('clock-tower', cx, y, cz, 0, 9));
      k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: 3.4, y0: y - 2, y1: y + 9 });
    } else if (def.style === 'tudor') {
      B.add(CYL, m.trim, cx, y + 0.6, cz, 0, 0, 0, 4, 1.2, 4);
      box(m.trim, cx, y + 3.5, cz, 0.6, 5, 0.6);
      box(m.trim, cx, y + 5, cz, 2.2, 0.5, 0.5);
    } else if (def.style === 'edo') {
      // A torii before a great stone lantern, the town's shrine on the square.
      stoneLantern(B, m.cityWall, k.mats.glow, cx, y, cz, 1.8);
      torii(B, m.trim, m.metal, cx, y, cz - 4.5, 0, 4.2, 4.6, true);
      for (const sd of [-1, 1]) k.colliders.add({ kind: 'cyl', x: cx + sd * 2.1, z: cz - 4.5, r: 0.3, y0: y - 1, y1: y + 4.6 });
    } else if (def.style === 'hanok') {
      // Bosingak: the bell pavilion that rang the city gates open and shut.
      pavilion(B, { plinth: m.cityWall, post: m.cloth2, roof: m.roof, trim: m.trim }, cx, y, cz, 0, 4.8, 4.8, 3.6, { tiers: 2, lift: 1.3 });
      bell(B, k.mats.bronze, m.timber, cx, y + 4.2, cz, 1.1);
    } else if (def.style === 'dzong') {
      // A white chorten on the square, ringed with prayer wheels in little shelters.
      box(m.cityWall, cx, y + 0.5, cz, 5, 1, 5);
      box(m.wall, cx, y + 1.5, cz, 4, 1, 4);
      B.add(new THREE.SphereGeometry(1.7, 14, 10, 0, TAU, 0, Math.PI / 2), m.wall, cx, y + 2, cz, 0, 0, 0, 1, 1.2, 1);
      box(m.wall, cx, y + 4.2, cz, 0.9, 0.6, 0.9);
      B.add(new THREE.ConeGeometry(0.45, 2.2, 10), k.mats.gold, cx, y + 5.6, cz);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const wx = cx + Math.sin(a) * 4.2, wz = cz + Math.cos(a) * 4.2;
        B.add(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 10), i % 2 ? k.mats.gold : m.trim, wx, y + 1.1, wz);
      }
    } else if (def.style === 'khmer') {
      // A lotus pond guarded by a pair of stone lions.
      box(m.cityWall, cx, y + 0.25, cz, 9, 0.5, 9);
      box(k.mats.water, cx, y + 0.45, cz, 8, 0.1, 8);
      for (let i = 0; i < 9; i++) B.add(new THREE.SphereGeometry(0.22, 8, 6), k.mats.lotus, cx - 3 + (i % 3) * 3, y + 0.62, cz - 3 + Math.floor(i / 3) * 3);
      for (const sd of [-1, 1]) {
        const lx = cx + sd * 3, lz = cz - 5.6;
        box(m.cityWall, lx, y + 0.5, lz, 1.2, 1, 1.6);
        B.add(new THREE.SphereGeometry(0.6, 10, 8), m.curb, lx, y + 1.5, lz, 0, 0, 0, 0.8, 1.2, 1);
        B.add(new THREE.SphereGeometry(0.45, 10, 8), m.curb, lx, y + 2.3, lz - 0.3);
      }
    } else if (def.style === 'oasis') {
      // A hauz: an octagonal pool of tiled steps with a little fountain, shaded by mulberries.
      B.add(new THREE.CylinderGeometry(6, 6.2, 0.6, 8), m.trim, cx, y + 0.3, cz);
      B.add(new THREE.CylinderGeometry(5.3, 5.3, 0.1, 8), k.mats.water, cx, y + 0.62, cz);
      B.add(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 8), m.wall2, cx, y + 1.3, cz);
      B.add(new THREE.SphereGeometry(0.6, 10, 8, 0, TAU, 0, Math.PI / 2), m.roof2, cx, y + 2.1, cz);
    } else if (def.style === 'sinhala') {
      // A small white dagoba on a round terrace, its spire gilt.
      B.add(CYL, m.curb, cx, y + 0.3, cz, 0, 0, 0, 6.4, 0.6, 6.4);
      dagoba(2.2).forEach((g, i) => B.add(g, i === 3 ? k.mats.gold : k.mats.white, cx, y + 0.6, cz));
    } else if (def.style === 'baronial') {
      // A mercat cross with a unicorn finial.
      B.add(new THREE.CylinderGeometry(3.6, 3.8, 1.6, 8), m.trim, cx, y + 0.8, cz);
      B.add(CYL, m.wall3, cx, y + 4, cz, 0, 0, 0, 0.7, 5, 0.7);
      B.add(new THREE.SphereGeometry(0.7, 10, 8), m.wall2, cx, y + 6.9, cz);
      B.add(new THREE.ConeGeometry(0.12, 1.4, 6), k.mats.gold, cx, y + 7.9, cz);
    } else {
      B.add(CYL, m.trim, cx, y + 0.5, cz, 0, 0, 0, 7, 1, 7);
      B.add(CYL, k.mats.water, cx, y + 0.9, cz, 0, 0, 0, 6, 0.2, 6);
      box(m.trim, cx, y + 2.6, cz, 1.2, 3.4, 1.2);
      B.add(new THREE.SphereGeometry(0.9, 10, 8), m.metal, cx, y + 4.8, cz);
    }
    k.colliders.add({ kind: 'cyl', x: cx, z: cz, r: def.style === 'victorian' ? 3.4 : 2.2, y0: y - 2, y1: y + 1.2 });
    reserve(cx, cz, PL - 1);
    // A pair of stone elephants guards the square of a southern or eastern city.
    if (SOUTHERN.has(def.style)) {
      for (const sx of [-4.2, 4.2]) {
        B.addProp(placePropAt('elephant-statue', cx + sx, y, cz + 3.2, 0, 2.4));
        k.colliders.add({ kind: 'box', x: cx + sx, z: cz + 3.2, hx: 0.7, hz: 1.3, yaw: 0, y0: y - 1, y1: y + 2.4 });
      }
    }
    // Market stalls on the square.
    [[-8, -8], [8, -8], [-8, 8], [8, 8]].forEach(([sx, sz], i) => {
      const yaw = Math.atan2(-sx, -sz);
      stall(B, m, cx + sx, cz + sz, yaw, y, i % 2 === 0 ? m.cloth : m.cloth2);
      k.colliders.add({ kind: 'box', x: cx + sx, z: cz + sz, hx: 1.6, hz: 1.1, yaw, y0: y - 1, y1: y + 1 });
      info.spots.push({ x: cx + sx - Math.sin(yaw) * 2, z: cz + sz - Math.cos(yaw) * 2, yaw, kind: 'stall' });
    });
    for (const [tx, tz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
      B.add(CYL, m.wood, cx + tx, y + 1.5, cz + tz, 0, 0, 0, 0.4, 3, 0.4);
      B.add(new THREE.SphereGeometry(1.8, 10, 8), m.leaf, cx + tx, y + 4, cz + tz);
      k.colliders.add({ kind: 'cyl', x: cx + tx, z: cz + tz, r: 0.35, y0: y - 1, y1: y + 3 });
    }
    for (let i = 0; i < 4; i++) info.spots.push({ x: cx + Math.sin(i * 1.7) * 6, z: cz + Math.cos(i * 1.7) * 6, yaw: i, kind: 'plaza' });
  }

  // --- Houses along the avenues and the ring ------------------------------------------------
  let houses = 0;
  const tryHouse = (lx: number, lz: number, yaw: number): void => {
    const wd = 6 + Math.floor(r() * 3), dp = 6 + Math.floor(r() * 2);
    const rad = Math.hypot(wd, dp) / 2;
    const [x, z] = w(lx, lz);
    const dc = Math.hypot(lx, lz);
    if (dc + rad > RW - 1.5 || Math.max(Math.abs(lx), Math.abs(lz)) < PL + rad) return;
    // Keep clear of the ring streets and avenues.
    if (Math.abs(dc - RR) < 3.4 + rad * 0.8) return;
    if (RR2 && Math.abs(dc - RR2) < 2.9 + rad * 0.8) return;
    if (Math.min(Math.abs(lx), Math.abs(lz)) < 3.6 + rad * 0.75) return;
    if (!free(x, z, rad * 0.95)) return;
    reserve(x, z, rad * 0.95);
    const floors = def.style === 'victorian' || def.style === 'baronial' ? 3 : def.style === 'hanok' ? 1 : def.style === 'sinhala' ? 1 + (r() < 0.35 ? 1 : 0) : def.style === 'oasis' ? 1 + (r() < 0.5 ? 1 : 0) : def.style === 'khmer' ? 2 : def.style === 'dzong' ? 2 + (r() < 0.3 ? 1 : 0) : def.style === 'edo' ? 1 + (r() < 0.6 ? 1 : 0) : 2 + (r() < 0.25 ? 1 : 0);
    const enterable = houses % 3 === 1;
    house(B, k, m, def.style, x, z, yaw, wd, dp, floors, enterable, enterable ? houseName(def0.style, houses) : '', info, r, solid, y);
    houses++;
  };
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const dir = [Math.sin(a), Math.cos(a)], side = [Math.cos(a), -Math.sin(a)];
    for (let t = PL + 6; t < RW - 4; t += 9.5) {
      for (const s of [-1, 1]) {
        const off = 3.6 + 4.2;
        // Face the avenue.
        tryHouse(dir[0] * t + side[0] * s * off, dir[1] * t + side[1] * s * off, a + (s > 0 ? -Math.PI / 2 : Math.PI / 2));
      }
    }
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU + 0.11;
    for (const s of [-1, 1]) {
      const rad = RR + s * 7.6;
      tryHouse(Math.sin(a) * rad, Math.cos(a) * rad, a + (s > 0 ? Math.PI : 0));
    }
  }
  if (RR2) {
    // Rows of houses facing the outer ring, and a second row between the rings.
    const n2 = Math.round((TAU * RR2) / 9.5);
    for (let i = 0; i < n2; i++) {
      const a = (i / n2) * TAU + 0.07;
      for (const s of [-1, 1]) {
        const rad = RR2 + s * 7;
        tryHouse(Math.sin(a) * rad, Math.cos(a) * rad, a + (s > 0 ? Math.PI : 0));
      }
    }
    const mid = (RR + RR2) / 2;
    const n3 = Math.round((TAU * mid) / 10);
    for (let i = 0; i < n3; i++) {
      const a = (i / n3) * TAU + 0.21;
      tryHouse(Math.sin(a) * mid, Math.cos(a) * mid, a + Math.PI);
    }
  }

  // --- Props: lamps, benches, hay carts, barrels -----------------------------------------------
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    for (let t = PL + 4; t < RW - 6; t += 12) {
      for (const s of [-1, 1]) {
        const [x, z] = w(Math.sin(a) * t + Math.cos(a) * s * 4.2, Math.cos(a) * t - Math.sin(a) * s * 4.2);
        lamp(B, m, k, x, z, y, def.style);
        info.lamps.push([x, z]);
        k.colliders.add({ kind: 'cyl', x, z, r: 0.15, y0: y - 1, y1: y + 3.4 });
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.35;
    const [x, z] = w(Math.sin(a) * (RR - 3.6), Math.cos(a) * (RR - 3.6));
    const yaw = a + Math.PI;
    if (!free(x, z, 1)) continue;
    bench(B, m, x, z, yaw, y);
    info.spots.push({ x, z, yaw, kind: 'bench' });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4 + 0.25;
    const [x, z] = w(Math.sin(a) * (RR + 3.3), Math.cos(a) * (RR + 3.3));
    if (!free(x, z, 1.5)) continue;
    const yaw = a + Math.PI / 2;
    hayCart(B, m, x, z, yaw, y);
    k.colliders.add({ kind: 'box', x, z, hx: 1.1, hz: 1.7, yaw, y0: y - 1, y1: y + 0.9 });
    info.hay.push(new THREE.Vector3(x, y + 1.6, z));
  }
  if (RR2) {
    // Lamps, benches and stalls along the outer ring.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + 0.13;
      const [x, z] = w(Math.sin(a) * (RR2 - 3), Math.cos(a) * (RR2 - 3));
      if (!free(x, z, 0.6)) continue;
      if (i % 2 === 0) {
        lamp(B, m, k, x, z, y, def.style);
        info.lamps.push([x, z]);
        k.colliders.add({ kind: 'cyl', x, z, r: 0.15, y0: y - 1, y1: y + 3.4 });
      } else if (i % 4 === 1) {
        bench(B, m, x, z, a + Math.PI, y);
        info.spots.push({ x, z, yaw: a + Math.PI, kind: 'bench' });
      } else {
        stall(B, m, x, z, a + Math.PI, y, i % 8 === 3 ? m.cloth : m.cloth2);
        info.spots.push({ x, z, yaw: a + Math.PI, kind: 'stall' });
        k.colliders.add({ kind: 'box', x, z, hx: 1.3, hz: 0.8, yaw: a + Math.PI, y0: y - 1, y1: y + 2.4 });
      }
    }
  }
  outerTown(k, m, def, info, R, RW, gateN, r, solid);
  return info;
}

/**
 * The outer town (H6): houses, stalls and carts along the road out of the
 * gate that faces the middle of the land, so the city spills past its walls.
 * Houses stand on stone plinths over the falling ground; nothing is placed
 * on a road or in a spot the land has reserved.
 */
function outerTown(k: ZoneKit, m: Mats, def: CityDef, info: CityInfo, R: number, RW: number, gateN: number[], r: () => number, solid: Solid): void {
  const B = k.batch;
  const cx = def.x, cz = def.z;
  // The gate facing the land's centre (gates at 0, ¼, ½, ¾ turns, as the avenues).
  const toMid = Math.atan2(-cx, -cz);
  let gi = 0, bestDot = -2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const dot = Math.cos(a - toMid);
    if (dot > bestDot) { bestDot = dot; gi = i; }
  }
  const a = (gi / 4) * TAU;
  const dir = [Math.sin(a), Math.cos(a)], side = [Math.cos(a), -Math.sin(a)];
  const reserved = (x: number, z: number, rad: number): boolean =>
    k.avoid.some(([ax, az, ar]) => (Math.abs(ax - cx) > 0.01 || Math.abs(az - cz) > 0.01) && Math.hypot(x - ax, z - az) < ar + rad);
  const footY = (x: number, z: number, rad: number): [number, number] => {
    let lo = Infinity, hi = -Infinity;
    for (const [ox, oz] of [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]]) {
      const h = terrainHeight(x + ox, z + oz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return [lo, hi];
  };
  const placed: { x: number; z: number; rad: number }[] = [];
  let prevNode = gateN[gi];
  const len = Math.max(48, R * 0.75);
  for (let t = RW + 9; t < RW + len; t += 9) {
    const [nx, nz] = [cx + dir[0] * t, cz + dir[1] * t];
    // Street graph: walkers can stroll out of the gate and along the outer town.
    const n = info.nodes.push([nx, nz]) - 1;
    info.edges.push([prevNode, n]);
    prevNode = n;
    for (const s of [-1, 1]) {
      const off = 8.2 + r() * 1.6;
      const x = nx + side[0] * s * off, z = nz + side[1] * s * off;
      const wd = 6 + Math.floor(r() * 3), dp = 6 + Math.floor(r() * 2);
      const rad = Math.hypot(wd, dp) / 2;
      if (reserved(x, z, rad + 1) || roadDistance(x, z) < ROAD_HALF_WIDTH + rad * 0.7 || placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.rad + rad)) continue;
      const [lo, hi] = footY(x, z, rad);
      // Too steep for a house: a stall or a cart instead, on the spot.
      if (hi - lo > 2.6) continue;
      placed.push({ x, z, rad });
      const yaw = a + (s > 0 ? -Math.PI / 2 : Math.PI / 2);
      // In the old towns of Europe, every other house is the modelled stone house, fitted to the plot and solid.
      const stone = STONE_TOWNS.has(def.style) && r() < 0.5;
      // A stone plinth hides the slope under the floor (tucked under the modelled house's own stone base).
      const pk = stone ? 0.7 : 1;
      B.add(BOX, m.trim, x, (hi + lo) / 2 - 0.6, z, 0, yaw, 0, (wd + 0.6) * pk, hi - lo + 1.4, (dp + 0.6) * pk);
      const floors = def.style === 'victorian' || def.style === 'baronial' ? 2 : 1 + (r() < 0.4 ? 1 : 0);
      if (stone) {
        B.addProp(placeProp('stone-house', x, hi + 0.1 - 0.4, z, yaw, wd + 0.4, 7.5));
        solid(x, z, wd / 2, dp / 2, yaw, hi + 7.5);
      } else house(B, k, m, def.style, x, z, yaw, wd, dp, floors, false, '', info, r, solid, hi + 0.1);
      k.avoid.push([x, z, rad + 1.5]);
    }
    // A market stall or hay cart by the road every other step.
    const ss = r() < 0.5 ? -1 : 1;
    const [px, pz] = [nx + side[0] * ss * 4.6, nz + side[1] * ss * 4.6];
    if (!reserved(px, pz, 2) && roadDistance(px, pz) > ROAD_HALF_WIDTH + 1) {
      const py = terrainHeight(px, pz);
      if ((t / 9) % 2 < 1) {
        stall(B, m, px, pz, a + (ss > 0 ? -Math.PI / 2 : Math.PI / 2), py, r() < 0.5 ? m.cloth : m.cloth2);
        info.spots.push({ x: px, z: pz, yaw: a + (ss > 0 ? -Math.PI / 2 : Math.PI / 2), kind: 'stall' });
      } else {
        hayCart(B, m, px, pz, a, py);
        info.hay.push(new THREE.Vector3(px, py + 1.6, pz));
      }
      k.colliders.add({ kind: 'box', x: px, z: pz, hx: 1.3, hz: 1.7, yaw: a, y0: py - 1, y1: py + 2.2 });
      k.avoid.push([px, pz, 2.5]);
    }
  }
}

const withY = (p: [number, number], y: number): [number, number, number] => [p[0], y, p[1]];

function houseName(style: CityStyle, i: number): string {
  const names: Record<CityStyle, string[]> = {
    tudor: ['the Weaver’s Cottage', 'the Cooper’s House', 'the Old Bakehouse', 'the Chandler’s', 'the Scrivener’s Rooms', 'the Apothecary'],
    colonial: ['the Spice Merchant’s', 'the Gem Trader’s', 'the Customs House', 'the Lace Maker’s', 'the Harbour Clerk’s', 'the Tea Broker’s'],
    victorian: ['No. 7 Lamplight Row', 'the Printing House', 'the Clockmaker’s', 'the Tailor’s', 'the Reading Room', 'the Tea Room'],
    baronial: ['the Weaver’s Close', 'the Distillery', 'the Piper’s House', 'the Wool Exchange', 'the Kirk Manse', 'the Tartan Mill'],
    edo: ['the Sake Brewer’s', 'the Fan Maker’s', 'the Sword Polisher’s', 'the Woodblock Printer’s', 'the Tea Merchant’s', 'the Paper Lantern Shop'],
    hanok: ['the Hanji Maker’s', 'the Celadon Potter’s', 'the Scholar’s House', 'the Herbalist’s', 'the Brass Smith’s', 'the Silk Weaver’s'],
    burmese: ['the Lacquer Maker’s', 'the Parasol Maker’s', 'the Tea Shop', 'the Puppeteer’s', 'the Palm-Leaf Scribe’s', 'the Thanaka Seller’s'],
    sketch: ['the Pencil Maker’s', 'the Eraser’s Workshop', 'the Ink Mixer’s', 'the Unfinished House', 'the Letter Press', 'the Margin Notes'],
    dzong: ['the Thangka Painter’s', 'the Incense Maker’s', 'the Silversmith’s', 'the Bow Maker’s', 'the Paper Maker’s', 'the Healer’s House'],
    khmer: ['the Silk Weaver’s', 'the Palm-Sugar Boiler’s', 'the Bronze Caster’s', 'the Rice Merchant’s', 'the Healer’s House', 'the Mask Carver’s'],
    oasis: ['the Carpet Weaver’s', 'the Spice Seller’s', 'the Paper Mill', 'the Silk Dyer’s', 'the Coppersmith’s', 'the Bread Oven'],
    tang: ['the Silk Merchant’s', 'the Tea House', 'the Calligrapher’s', 'the Porcelain Shop', 'the Herbalist’s', 'the Paper Lantern Maker’s'],
    ottoman: ['the Spice Merchant’s', 'the Coppersmith’s', 'the Tile Painter’s', 'the Simit Baker’s', 'the Carpet Seller’s', 'the Hammam'],
    egyptian: ['the Papyrus Maker’s', 'the Faience Workshop', 'the Scribes’ School', 'the Perfumer’s', 'the Linen Weaver’s', 'the Amulet Seller’s'],
    siamese: ['the Gold-Leaf Beater’s', 'the Silk Weaver’s', 'the Lantern Maker’s', 'the Boat Noodle Stall', 'the Umbrella Painter’s', 'the Jasmine Garland Seller’s'],
    aztec: ['the Cacao Seller’s', 'the Featherworker’s', 'the Obsidian Knapper’s', 'the Tortilla Maker’s', 'the Jade Carver’s', 'the Flower Market'],
    parisian: ['the Boulangerie', 'the Chocolatier’s', 'the Bouquiniste’s Stall', 'the Cheesemonger’s', 'the Hatter’s', 'the Café de la Paix'],
    polish: ['the Amber Seller’s', 'the Bagel Baker’s', 'the Cloth Hall Stall', 'the Gingerbread Baker’s', 'the Mead Cellar', 'the Glassblower’s'],
    rhenish: ['the Perfumer’s', 'the Clock Maker’s', 'the Glove Maker’s', 'the Gingerbread Baker’s', 'the Cathedral Masons’ Lodge', 'the Wine Merchant’s'],
    belle: ['the Rubber Exporter’s', 'the Hammock Weaver’s', 'the Brazil-Nut Merchant’s', 'the Piano Tuner’s', 'the Guaraná Seller’s', 'the Fish Market'],
    terem: ['the Icon Painter’s', 'the Bell Founder’s', 'the Fur Trader’s', 'the Birch-Bark Scribe’s', 'the Honey Merchant’s', 'the Samovar Maker’s'],
    ruhuna: ['the Net Mender’s', 'the Curd Potter’s', 'the Batik Dyer’s', 'the Toddy Tapper’s', 'the Salt Raker’s', 'the Boat Builder’s House'],
    kandyan: ['the Brass Worker’s', 'the Mask Carver’s', 'the Drum Maker’s', 'the Lacquer Worker’s', 'the Tea Merchant’s', 'the Dance Master’s House'],
    hela: ['the Physician’s House', 'the Veena Maker’s', 'the Gem Cutter’s', 'the Mask Carver’s', 'the Ola-Leaf Scribe’s', 'the Spice Grinder’s'],
    sinhala: ['the Gem Cutter’s', 'the Ola-Leaf Library', 'the Drum Maker’s', 'the Ayurveda House', 'the Brass Lamp Smith’s', 'the Lacquer Worker’s'],
  };
  const list = names[style];
  return list[i % list.length];
}

function clockFace(B: GB, m: Mats, f: (lx: number, lz: number) => [number, number], lx: number, lz: number, y: number, yaw: number, size = 1.6): void {
  const [x, z] = f(lx, lz);
  B.add(new THREE.CylinderGeometry(size, size, 0.2, 20), m.clock, x, y, z, Math.PI / 2, yaw, 0);
  const [hx, hz] = f(lx, lz + 0.12);
  B.add(BOX, m.window, hx, y + size * 0.3, hz, 0, yaw, 0, 0.12, size * 0.6, 0.06);
  B.add(BOX, m.window, hx + Math.cos(yaw) * size * 0.25, y, hz - Math.sin(yaw) * size * 0.25, 0, yaw, 0, size * 0.5, 0.12, 0.06);
}

type GB = import('./GeoBatch').GeoBatch;
type Solid = (x: number, z: number, hx: number, hz: number, yaw: number, top: number) => void;

/** One house. Enterable houses are built as four walls with a doorway and a furnished room. */
function house(B: GB, k: ZoneKit, m: Mats, style: CityStyle, bx: number, bz: number, yaw: number, wd: number, dp: number, floors: number, enterable: boolean, name: string, info: CityInfo, r: () => number, solid: Solid, y: number): void {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const f = (lx: number, lz: number): [number, number] => [bx + lx * c + lz * s, bz - lx * s + lz * c];
  const fh = 3.2;
  const H = fh * floors;
  const walls = [m.wall, m.wall2, m.wall3];
  const wall = style === 'tudor' ? m.wall : walls[Math.floor(r() * 3)];
  const add = (mat: THREE.Material, lx: number, yy: number, lz: number, sx: number, sy: number, sz: number): void => {
    const [x, z] = f(lx, lz);
    B.add(BOX, mat, x, yy, z, 0, yaw, 0, sx, sy, sz);
  };
  const t = 0.35; // wall thickness
  if (style === 'sketch' && !enterable && r() < 0.35) {
    // A house only half drawn: the ink outline of walls and roof, nothing filled in yet.
    const e = 0.12;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(m.timber, sx * wd / 2, y + H / 2, sz * dp / 2, e, H, e);
    for (const yy of [0.06, H]) {
      for (const sz of [-1, 1]) add(m.timber, 0, y + yy, sz * dp / 2, wd, e, e);
      for (const sx of [-1, 1]) add(m.timber, sx * wd / 2, y + yy, 0, e, e, dp);
    }
    for (const sx of [-1, 1]) {
      const [px, pz] = f(sx * wd / 2, 0);
      B.add(BOX, m.timber, px, y + H + 1.2, pz + 0, 0, yaw, 0, e, e, dp + 0.1);
      for (const sz of [-1, 1]) {
        const [qx, qz] = f(sx * wd / 2, sz * dp / 4);
        B.add(BOX, m.timber, qx, y + H + 0.6, qz, sz * 0.7, yaw, 0, e, 1.5, e);
      }
    }
    add(m.timber, 0, y + H + 1.2, 0, wd, e, e);
    return;
  }
  if (style === 'khmer' && !enterable) {
    // A house on stilts: an open space beneath for looms and buffalo, a ladder up to the door, a steep thatched gable.
    const up = 2.4, hh = 3;
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) add(m.timber, sx * (wd / 2 - 0.2), y + up / 2, sz * (dp / 2 - 0.2), 0.25, up, 0.25);
    add(m.wood, 0, y + up, 0, wd + 0.4, 0.2, dp + 0.4);
    add(wall, 0, y + up + hh / 2, 0, wd, hh, dp);
    add(m.door, 0, y + up + 1.1, dp / 2 + 0.03, 1.1, 2, 0.06);
    add(m.windowLit, -wd * 0.3, y + up + 1.6, dp / 2 + 0.03, 0.8, 0.8, 0.05);
    for (let i = 0; i < 6; i++) add(m.timber, 0, y + 0.3 + i * 0.4, dp / 2 + 0.6 + (5 - i) * 0.12, 0.9, 0.06, 0.12);
    B.add(CYL, m.rug, ...withY(f(wd * 0.25, 0), y + 0.4), 0, 0, 0, 0.7, 0.8, 0.7);
    B.add(gableRoof(wd, dp, 3.4, 0.6), r() < 0.3 ? m.roof2 : m.roof, ...withY(f(0, 0), y + up + hh), 0, yaw, 0);
    const [x, z] = f(0, 0);
    solid(x, z, wd / 2, dp / 2, yaw, y + up + hh);
    return;
  }
  if (enterable) {
    const door = 1.8;
    // Ground floor: back, sides, and the front split around the doorway.
    add(wall, 0, y + fh / 2, -dp / 2 + t / 2, wd, fh, t);
    add(wall, -wd / 2 + t / 2, y + fh / 2, 0, t, fh, dp);
    add(wall, wd / 2 - t / 2, y + fh / 2, 0, t, fh, dp);
    const side = (wd - door) / 2;
    add(wall, -wd / 2 + side / 2, y + fh / 2, dp / 2 - t / 2, side, fh, t);
    add(wall, wd / 2 - side / 2, y + fh / 2, dp / 2 - t / 2, side, fh, t);
    add(wall, 0, y + fh - 0.4, dp / 2 - t / 2, door, 0.8, t);
    // Colliders for each wall.
    const col = (lx: number, lz: number, hx: number, hz: number): void => {
      const [x, z] = f(lx, lz);
      solid(x, z, hx, hz, yaw, y + fh);
    };
    col(0, -dp / 2 + t / 2, wd / 2, t / 2);
    col(-wd / 2 + t / 2, 0, t / 2, dp / 2);
    col(wd / 2 - t / 2, 0, t / 2, dp / 2);
    col(-wd / 2 + side / 2, dp / 2 - t / 2, side / 2, t / 2);
    col(wd / 2 - side / 2, dp / 2 - t / 2, side / 2, t / 2);
    // Floor, ceiling and furniture.
    add(m.wood, 0, y + 0.08, 0, wd - t * 2, 0.12, dp - t * 2);
    add(m.wood, 0, y + fh - 0.05, 0, wd, 0.1, dp);
    add(m.rug, 0, y + 0.16, 0.4, wd * 0.45, 0.03, dp * 0.4);
    add(m.wood, -wd * 0.18, y + 0.75, -dp * 0.12, 1.6, 0.1, 0.9);
    add(m.wood, -wd * 0.18, y + 0.37, -dp * 0.12, 0.12, 0.74, 0.12);
    for (const sx of [-1, 1]) add(m.wood, -wd * 0.18 + sx * 1.1, y + 0.25, -dp * 0.12, 0.45, 0.5, 0.45);
    add(m.trim, wd / 2 - 0.7, y + 0.9, -dp * 0.15, 0.6, 1.8, 1.6);
    add(m.window, wd / 2 - 0.45, y + 0.6, -dp * 0.15, 0.1, 0.7, 0.9);
    add(m.wood, -wd / 2 + 0.6, y + 1.1, dp * 0.15, 0.5, 2.2, 1.6);
    B.add(CYL, m.wood, ...withY(f(wd * 0.25, -dp / 2 + 0.8), y + 0.5), 0, 0, 0, 0.7, 1, 0.7);
    const [ix, iz] = f(0, dp / 2 - 1.2);
    info.doors.push({ x: ix, z: iz, yaw, name, w: wd, d: dp });
    const [ox, oz] = f(0, dp / 2 + 1.5);
    info.spots.push({ x: ox, z: oz, yaw, kind: 'door' });
    if (floors > 1) add(wall, 0, y + fh + (H - fh) / 2, 0, wd, H - fh, dp);
  } else {
    add(wall, 0, y + H / 2, 0, wd, H, dp);
    const [x, z] = f(0, 0);
    solid(x, z, wd / 2, dp / 2, yaw, y + H);
    add(m.door, 0, y + 1.2, dp / 2 + 0.03, 1.3, 2.4, 0.08);
  }
  // Windows on the front (and sides); some homes have their lamps lit after dark.
  const lit = r() < 0.8;
  for (let fl = 0; fl < floors; fl++) {
    const wy = y + fl * fh + 1.8;
    const n = Math.max(1, Math.floor(wd / 2.4));
    for (let i = 0; i < n; i++) {
      const lx = -wd / 2 + (i + 0.5) * (wd / n);
      if (fl === 0 && Math.abs(lx) < 1.3) continue;
      add(lit && (i + fl) % 3 !== 2 ? m.windowLit : m.window, lx, wy, dp / 2 + 0.04, 0.9, 1.2, 0.06);
      if (style === 'colonial') for (const sx of [-1, 1]) add(m.timber, lx + sx * 0.7, wy, dp / 2 + 0.06, 0.35, 1.3, 0.05);
      if (style === 'victorian') add(m.trim, lx, wy - 0.7, dp / 2 + 0.1, 1.2, 0.15, 0.2);
    }
    add(lit && fl % 2 === 0 ? m.windowLit : m.window, wd / 2 + 0.04, wy, 0, 0.06, 1.2, 0.9);
    add(lit && fl % 2 === 1 ? m.windowLit : m.window, -wd / 2 - 0.04, wy, 0, 0.06, 1.2, 0.9);
  }
  // Style dressing and roof.
  if (style === 'tudor') {
    // Timber framing: posts, floor beams, braces; jettied upper floor.
    for (let i = 0; i <= 4; i++) add(m.timber, -wd / 2 + (i / 4) * wd, y + H / 2, dp / 2 + 0.06, 0.22, H, 0.08);
    for (let fl = 1; fl <= floors; fl++) add(m.timber, 0, y + fl * fh - 0.1, dp / 2 + 0.08, wd + 0.2, 0.22, 0.1);
    for (const sx of [-1, 1]) {
      const [x, z] = f(sx * wd * 0.37, dp / 2 + 0.09);
      B.add(BOX, m.timber, x, y + fh + fh / 2, z, 0, yaw, sx * 0.62, 0.18, fh * 1.15, 0.08);
    }
    add(m.timber, 0, y + H / 2, -dp / 2 - 0.06, 0.22, H, 0.08);
    B.add(gableRoof(wd, dp, 3.4), r() < 0.3 ? m.roof2 : m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
    add(k.mats.brick, wd * 0.3, y + H + 2.2, -dp * 0.15, 0.8, 2.6, 0.8);
  } else if (style === 'colonial') {
    // Arcaded veranda along the front, under a pent roof.
    for (let i = 0; i <= 3; i++) {
      const [x, z] = f(-wd / 2 + (i / 3) * wd, dp / 2 + 1.6);
      B.add(CYL, m.trim, x, y + 1.5, z, 0, 0, 0, 0.32, 3, 0.32);
      k.colliders.add({ kind: 'cyl', x, z, r: 0.18, y0: y - 1, y1: y + 3 });
    }
    const [vx, vz] = f(0, dp / 2 + 0.9);
    B.add(BOX, m.roof2, vx, y + 3.2, vz, -0.25, yaw, 0, wd + 0.4, 0.15, 2.2);
    B.add(hipRoof(wd, dp, 2.4), m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
  } else if (style === 'edo') {
    // Machiya: dark lattice (kōshi) across the front, a pent roof over the shop floor, noren at the door, a curved tile roof.
    for (let i = 0; i <= Math.floor(wd / 0.5); i++) add(m.timber, -wd / 2 + i * 0.5, y + fh * 0.5, dp / 2 + 0.07, 0.08, fh * 0.9, 0.06);
    add(m.timber, 0, y + fh - 0.1, dp / 2 + 0.08, wd + 0.1, 0.2, 0.1);
    const [px, pz] = f(0, dp / 2 + 0.55);
    B.add(BOX, m.roof, px, y + fh + 0.05, pz, -0.32, yaw, 0, wd + 0.4, 0.14, 1.3);
    add(m.cloth, 0, y + 2.2, dp / 2 + 0.12, 1.5, 0.9, 0.04);
    for (const sx of [-1, 1]) add(m.timber, sx * (wd / 2 + 0.05), y + H / 2, dp / 2 + 0.05, 0.22, H, 0.22);
    B.add(eaveRoof(wd, dp, 2.6, 0.9, 0.35), r() < 0.25 ? m.roof2 : m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
    ridge(B, m.roof2, ...withY(f(0, 0), y + H + 2.6), yaw, Math.max(0.6, wd - dp), 0.25);
  } else if (style === 'hanok') {
    // Hanok: a stone platform, timber posts framing white walls, hanji lattice windows and a deep upswept tile roof.
    add(m.cityWall, 0, y + 0.25, 0.3, wd + 1.2, 0.5, dp + 1.8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(m.timber, sx * (wd / 2 + 0.02), y + H / 2, sz * (dp / 2 + 0.02), 0.28, H, 0.28);
    add(m.timber, 0, y + H - 0.15, dp / 2 + 0.05, wd + 0.2, 0.3, 0.12);
    add(m.timber, 0, y + H - 0.15, -dp / 2 - 0.05, wd + 0.2, 0.3, 0.12);
    for (const lx of [-wd * 0.28, wd * 0.28]) {
      add(m.clock, lx, y + 1.6, dp / 2 + 0.06, 1.3, 1.5, 0.04);
      for (let i = -1; i <= 1; i++) add(m.timber, lx + i * 0.42, y + 1.6, dp / 2 + 0.08, 0.05, 1.5, 0.03);
    }
    add(m.trim, 0, y + H + 0.1, 0, wd + 0.4, 0.3, dp + 0.4);
    B.add(eaveRoof(wd, dp, 2.4, 1.4, 0.9), r() < 0.2 ? m.hay : m.roof, ...withY(f(0, 0), y + H + 0.2), 0, yaw, 0);
    ridge(B, m.roof2, ...withY(f(0, 0), y + H + 2.6), yaw, Math.max(0.6, wd - dp), 0.5);
  } else if (style === 'sketch') {
    // A paper house drawn in ink: every edge outlined, a pencil-grey gable roof.
    const e = 0.08;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(m.timber, sx * (wd / 2 + 0.02), y + H / 2, sz * (dp / 2 + 0.02), e, H, e);
    for (const sz of [-1, 1]) add(m.timber, 0, y + H, sz * (dp / 2 + 0.03), wd + 0.1, e, e);
    for (let fl = 1; fl < floors; fl++) add(m.timber, 0, y + fl * fh, dp / 2 + 0.04, wd + 0.1, e, e);
    B.add(gableRoof(wd, dp, 2.6, 0.3), r() < 0.3 ? m.roof2 : m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
  } else if (style === 'dzong') {
    // A Himalayan town house: whitewashed stone below, a timber top floor of carved windows, a low slate roof lifted on posts, a flag pole.
    add(m.wall2, 0, y + H - 1.3, 0, wd + 0.16, 2.6, dp + 0.16);
    for (let i = -1; i <= 1; i++) add(m.windowLit, i * wd * 0.28, y + H - 1.3, dp / 2 + 0.12, 1.2, 1.2, 0.05);
    add(m.trim, 0, y + H - 2.7, dp / 2 + 0.1, wd + 0.2, 0.18, 0.1);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(m.timber, sx * (wd / 2 - 0.3), y + H + 0.4, sz * (dp / 2 - 0.3), 0.18, 0.8, 0.18);
    B.add(hipRoof(wd, dp, 1.2, 0.7), m.roof, ...withY(f(0, 0), y + H + 0.8), 0, yaw, 0);
    if (r() < 0.6) {
      const [fx, fz] = f(wd / 2 - 0.4, -dp / 2 + 0.4);
      B.add(CYL, m.timber, fx, y + H + 3, fz, 0, 0, 0, 0.08, 6, 0.08);
      B.add(BOX, r() < 0.5 ? m.cloth : m.cloth2, fx + 0.35, y + H + 4.6, fz, 0, yaw, 0, 0.7, 2.6, 0.03);
    }
  } else if (style === 'khmer') {
    // A ground-floor shop-house: a steep palm-thatch gable with a carved bargeboard.
    B.add(gableRoof(wd, dp, 3.4, 0.6), m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
    add(m.trim, 0, y + H + 0.1, dp / 2 + 0.5, wd + 0.8, 0.2, 0.1);
  } else if (style === 'oasis') {
    // An adobe house: a flat roof behind a parapet, poplar beam ends jutting from the wall, a wind-catcher or a little dome.
    add(m.roof, 0, y + H + 0.08, 0, wd + 0.1, 0.16, dp + 0.1);
    for (const sd of [-1, 1]) {
      add(wall, 0, y + H + 0.45, sd * (dp / 2 - 0.15), wd, 0.6, 0.3);
      add(wall, sd * (wd / 2 - 0.15), y + H + 0.45, 0, 0.3, 0.6, dp);
    }
    for (let i = 0; i < Math.floor(wd / 1.2); i++) add(m.timber, -wd / 2 + 0.6 + i * 1.2, y + H - 0.4, dp / 2 + 0.25, 0.14, 0.14, 0.5);
    add(m.trim, 0, y + 2.6, dp / 2 + 0.04, 1.8, 0.3, 0.05);
    add(m.cloth, 0, y + 1.1, dp / 2 + 0.06, 1.3, 2.2, 0.03);
    const pick = r();
    if (pick < 0.3) {
      // A badgir: a wind-catcher tower that breathes cool air into the house.
      add(wall, wd * 0.25, y + H + 1.6, -dp * 0.2, 1.4, 3.2, 1.4);
      for (const sd of [-1, 1]) add(m.window, wd * 0.25 + sd * 0.71, y + H + 2.4, -dp * 0.2, 0.04, 1.2, 0.5);
    } else if (pick < 0.55) {
      const [dx, dz] = f(-wd * 0.15, -dp * 0.1);
      B.add(new THREE.SphereGeometry(Math.min(wd, dp) * 0.28, 12, 8, 0, TAU, 0, Math.PI / 2), r() < 0.5 ? m.roof2 : wall, dx, y + H + 0.16, dz);
    }
  } else if (style === 'sinhala') {
    // A lime-washed house on a low plinth: a timber veranda under a pent of half-round tiles and a hipped terracotta roof.
    add(m.curb, 0, y + 0.15, 0.6, wd + 0.8, 0.3, dp + 2.6);
    for (let i = 0; i <= 3; i++) {
      const [x, z] = f(-wd / 2 + 0.3 + (i / 3) * (wd - 0.6), dp / 2 + 1.2);
      B.add(CYL, m.timber, x, y + 1.35, z, 0, 0, 0, 0.24, 2.4, 0.24);
      k.colliders.add({ kind: 'cyl', x, z, r: 0.14, y0: y - 1, y1: y + 2.6 });
    }
    const [vx, vz] = f(0, dp / 2 + 0.75);
    B.add(BOX, m.roof, vx, y + 2.65, vz, -0.28, yaw, 0, wd + 0.4, 0.14, 1.9);
    add(m.trim, 0, y + 1.2, dp / 2 + 0.05, 1.5, 2.4, 0.05);
    add(m.timber, 0, y + H - 0.12, dp / 2 + 0.06, wd + 0.1, 0.24, 0.1);
    B.add(hipRoof(wd, dp, 2.3, 0.55), r() < 0.25 ? m.roof2 : m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
  } else if (style === 'baronial') {
    // Scots baronial: crow-stepped gables, a corner bartizan, slate roof, gable chimneys.
    B.add(gableRoof(wd, dp, 3.2, 0.1), m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
    for (const sx of [-1, 1]) {
      for (let st = 0; st < 4; st++) {
        const half = (dp / 2) * (1 - st / 4);
        for (const sz of [-1, 1]) add(m.trim, sx * (wd / 2 + 0.05), y + H + st * 0.8 + 0.4, sz * (half - 0.35), 0.5, 0.8, 0.7);
      }
      add(m.wall3, sx * (wd / 2 - 0.3), y + H + 3.6, 0, 0.8, 1.6, 1.4);
    }
    for (let fl = 1; fl < floors; fl++) add(m.trim, 0, y + fl * fh, dp / 2 + 0.06, wd + 0.1, 0.14, 0.1);
    if (r() < 0.55) {
      const [tx, tz] = f(wd / 2 - 0.2, dp / 2 - 0.2);
      B.add(new THREE.CylinderGeometry(0.9, 0.7, fh * 1.2, 10), wall, tx, y + H - fh * 0.4, tz);
      B.add(new THREE.ConeGeometry(1.15, 2.4, 10), m.roof, tx, y + H + 1.4, tz);
    }
  } else {
    // Victorian: bay window, stone string courses, chimney stacks.
    add(m.wall, -wd * 0.22, y + fh * 0.9, dp / 2 + 0.6, wd * 0.36, fh * 1.6, 1.2);
    add(m.window, -wd * 0.22, y + fh * 0.9, dp / 2 + 1.22, wd * 0.28, 1.4, 0.05);
    add(m.trim, -wd * 0.22, y + fh * 1.72, dp / 2 + 0.62, wd * 0.4, 0.2, 1.3);
    for (let fl = 1; fl < floors; fl++) add(m.trim, 0, y + fl * fh, dp / 2 + 0.08, wd + 0.1, 0.18, 0.12);
    B.add(gableRoof(wd, dp, 2.8, 0.2), m.roof, ...withY(f(0, 0), y + H), 0, yaw, 0);
    for (const sx of [-1, 1]) {
      add(k.mats.brick, sx * (wd / 2 - 0.5), y + H + 2, 0, 0.9, 2.6, 1.6);
      for (const pz of [-0.4, 0.4]) {
        const [x, z] = f(sx * (wd / 2 - 0.5), pz);
        B.add(CYL, m.wall3, x, y + H + 3.5, z, 0, 0, 0, 0.25, 0.6, 0.25);
      }
    }
  }
}

/** Where the stalls of the city being built are noted down (W2). */
let stallLog: CityInfo['stalls'] = [];

/**
 * The market stall models (src/world/ModelProps.ts): their height in metres and the turn that brings their open
 * side to local +Z (where customers stand). The meat stalls only in the southern and eastern markets.
 */
const STALLS: { id: PropId; height: number; turn: number; south?: boolean }[] = [
  { id: 'stall-cloth', height: 2.7, turn: 0 },
  { id: 'stall-a', height: 2.6, turn: -Math.PI / 2 },
  { id: 'stall-b', height: 2.6, turn: -Math.PI / 2 },
  { id: 'stall-c', height: 2.6, turn: -Math.PI / 2 },
  { id: 'stall-meat-a', height: 3, turn: 0, south: true },
  { id: 'stall-meat-b', height: 3, turn: 0, south: true },
];
/** Markets that sell meat off the hook, and squares guarded by stone elephants. */
const SOUTHERN = new Set<CityStyle>(['sinhala', 'kandyan', 'ruhuna', 'hela', 'khmer', 'burmese', 'siamese']);
let stallStyle: CityStyle = 'tudor';
/** Towns whose outer houses can be the modelled old stone house. */
const STONE_TOWNS = new Set<CityStyle>(['tudor', 'baronial', 'victorian', 'colonial', 'rhenish', 'polish', 'parisian']);

function stall(B: GB, _m: Mats, x: number, z: number, yaw: number, y: number, _cloth: THREE.Material): void {
  stallLog.push({ x, z, yaw, y });
  // A modelled stall, chosen by where it stands (the same one in every game).
  const pool = STALLS.filter((s) => !s.south || SOUTHERN.has(stallStyle));
  const h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  const st = pool[Math.floor(h * pool.length) % pool.length];
  B.addProp(placePropAt(st.id, x, y, z, yaw + st.turn, st.height));
}

function bench(B: GB, m: Mats, x: number, z: number, yaw: number, y: number): void {
  B.add(BOX, m.wood, x, y + 0.48, z, 0, yaw, 0, 1.8, 0.1, 0.5);
  B.add(BOX, m.wood, x - Math.sin(yaw) * 0.22, y + 0.85, z - Math.cos(yaw) * 0.22, -0.2, yaw, 0, 1.8, 0.5, 0.08);
  for (const sx of [-0.75, 0.75]) B.add(BOX, m.metal, x + Math.cos(yaw) * sx, y + 0.24, z - Math.sin(yaw) * sx, 0, yaw, 0, 0.08, 0.48, 0.45);
}

function lamp(B: GB, m: Mats, k: ZoneKit, x: number, z: number, y: number, style: CityStyle): void {
  if (style === 'edo') {
    stoneLantern(B, m.cityWall, k.mats.glow, x, y, z, 1.2);
    return;
  }
  if (style === 'hanok') {
    // A silk lantern (cheongsachorong) hung from a timber post.
    B.add(CYL, m.timber, x, y + 1.7, z, 0, 0, 0, 0.16, 3.4, 0.16);
    B.add(BOX, m.timber, x + 0.35, y + 3.35, z, 0, 0, 0, 0.8, 0.1, 0.1);
    B.add(new THREE.CylinderGeometry(0.28, 0.24, 0.6, 8), k.mats.glow, x + 0.65, y + 2.9, z);
    B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 8), m.cloth2, x + 0.65, y + 3.25, z);
    B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 8), m.cloth, x + 0.65, y + 2.55, z);
    return;
  }
  if (style === 'sinhala' || style === 'khmer' || style === 'dzong') {
    // A stone lamp pillar (pahan kanuwa) with a clay oil lamp burning on top.
    B.add(BOX, m.curb, x, y + 1.3, z, 0, 0, 0, 0.36, 2.6, 0.36);
    B.add(new THREE.CylinderGeometry(0.4, 0.2, 0.25, 10), m.roof, x, y + 2.72, z);
    B.add(new THREE.ConeGeometry(0.12, 0.36, 6), k.mats.glow, x, y + 3.02, z);
    return;
  }
  B.add(CYL, m.metal, x, y + 1.7, z, 0, 0, 0, 0.14, 3.4, 0.14);
  B.add(BOX, style === 'tudor' ? m.wood : m.metal, x, y + 3.5, z, 0, 0, 0, 0.5, 0.6, 0.5);
  B.add(BOX, k.mats.glow, x, y + 3.5, z, 0, 0, 0, 0.36, 0.42, 0.36);
  B.add(new THREE.ConeGeometry(0.4, 0.35, 4), m.metal, x, y + 3.95, z, 0, Math.PI / 4, 0);
}

/** A sandakada pahana: a half-moon threshold stone with rings of flame, animals, creeper and lotus. */
function moonstone(B: GB, m: Mats, k: ZoneKit, x: number, z: number, y: number, yaw: number): void {
  const rings: [number, THREE.Material][] = [[1.9, m.curb], [1.6, m.wall2], [1.25, m.curb], [0.9, m.wall3], [0.5, m.curb]];
  rings.forEach(([rad, mat], i) => {
    // A half disc facing outwards from the step (flat side against the stair).
    B.add(new THREE.CylinderGeometry(rad, rad, 0.06, 20, 1, false, -Math.PI / 2, Math.PI), mat, x, y + 0.05 + i * 0.012, z, 0, yaw, 0);
  });
  B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 12, 1, false, -Math.PI / 2, Math.PI), k.mats.lotus, x, y + 0.12, z, 0, yaw, 0);
}

/** The rounded top of a guardstone: a half disc standing upright, facing local +Z. */
const GUARD_TOP = (() => {
  const g = new THREE.CylinderGeometry(0.4, 0.4, 0.18, 12, 1, false, Math.PI / 2, Math.PI);
  g.rotateX(Math.PI / 2);
  return g;
})();

/** A muragala: a guardstone with a rounded top, flanking a stair. */
function guardstone(B: GB, m: Mats, x: number, z: number, y: number, yaw: number): void {
  B.add(BOX, m.curb, x, y + 0.6, z, 0, yaw, 0, 0.8, 1.2, 0.18);
  B.add(GUARD_TOP, m.curb, x, y + 1.2, z, 0, yaw, 0);
}

function hayCart(B: GB, m: Mats, x: number, z: number, yaw: number, y: number): void {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  B.add(BOX, m.wood, x, y + 0.7, z, 0, yaw, 0, 2, 0.25, 3.2);
  for (const sx of [-1, 1]) B.add(BOX, m.wood, x + c * sx * 0.95, y + 1.05, z - s * sx * 0.95, 0, yaw, 0, 0.1, 0.6, 3.2);
  B.add(BOX, m.hay, x, y + 1.25, z, 0, yaw, 0, 1.8, 0.9, 3);
  B.add(new THREE.SphereGeometry(1, 10, 6), m.hay, x, y + 1.55, z, 0, yaw, 0, 0.95, 0.45, 1.5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * 1.05, lz = sz * 1.05;
    B.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 12), m.wood, x + lx * c + lz * s, y + 0.45, z - lx * s + lz * c, 0, yaw, Math.PI / 2);
  }
}
