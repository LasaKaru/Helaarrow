import * as THREE from 'three';
import { disposeTree } from '../render/dispose';
import { HOME, homePoint, parseHome, type HomeState } from '../../shared/home';
import { LORE } from '../../shared/lore';
import { ZONES } from '../../shared/zones';
import type { ZoneId } from '../../shared/terrain';
import type { BoxCollider, ColliderGrid } from '../world/Colliders';

export interface HomeHost {
  zone(): ZoneId;
  playerPos(): THREE.Vector3;
  groundAt(x: number, z: number): number;
  colliders(): ColliderGrid;
  shards(): number;
  spend(n: number): boolean;
  /** How many of an item the bag holds (pots and fish on the shelves). */
  count(prefix: string): number;
  loreFound(id: string): boolean;
  /** Sleep: skip to dawn, heal, and grant the rested bonus. */
  sleep(): void;
  banner(title: string, sub: string): void;
  toast(text: string): void;
}

const KEY = 'helarrow.home.v1';
const WARDEN_COLORS = [0xe0102f, 0xf2c22e, 0x1e3bd6, 0x2e7a4a, 0xc8201e, 0x2a5fb0, 0xb5121b, 0xc0a880, 0x2f7a4a, 0xe8e4dc, 0x161616];

/**
 * The player home (F36). A cottage near the meadow spawn: for sale until you
 * buy it, then a trophy wall (one plaque per Warden felled), shelves of the
 * pots and fish in your bag, a frame of lore pages found, and a bed.
 */
export class Home {
  readonly group = new THREE.Group();
  state: HomeState = { owned: false, trophies: [] };
  private colls: BoxCollider[] = [];
  private floorY = 0;
  private dynamic = new THREE.Group();
  private refreshT = 0;

  constructor(private readonly host: HomeHost) {
    try {
      this.state = parseHome(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      this.state = { owned: false, trophies: [] };
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* private mode */
    }
  }

  /** A zone's Warden fell: hang its trophy. */
  addTrophy(zone: ZoneId): void {
    if (this.state.trophies.includes(zone)) return;
    this.state.trophies.push(zone);
    this.save();
    if (this.state.owned) this.host.toast(`A trophy of ${ZONES[zone].bossName.split(',')[0]} hangs on your cottage wall`);
    this.refreshT = 0;
  }

  load(zone: ZoneId): void {
    for (const c of this.colls) this.host.colliders().remove(c);
    this.colls = [];
    for (const o of [...this.group.children]) {
      this.group.remove(o);
      disposeTree(o);
    }
    this.dynamic = new THREE.Group();
    if (zone !== HOME.zone) return;
    this.build();
    this.group.add(this.dynamic);
    this.refreshT = 0;
  }

  private build(): void {
    const [hx, hz] = HOME.half;
    const H = HOME.height;
    // Floor boards at the highest ground under the cottage; you walk on the ground itself, so the
    // door needs no step (the spot is chosen flat, so the boards never float far above it).
    let top = -Infinity;
    for (let x = -hx; x <= hx; x += 1.5) for (let z = -hz; z <= hz; z += 1.5) {
      const [wx, wz] = homePoint(x, z);
      top = Math.max(top, this.host.groundAt(wx, wz));
    }
    this.floorY = top + 0.02;
    const root = new THREE.Group();
    root.position.set(HOME.at[0], this.floorY, HOME.at[1]);
    root.rotation.y = HOME.yaw;
    this.group.add(root);
    this.dynamic.position.copy(root.position);
    this.dynamic.rotation.y = HOME.yaw;
    const mat = (c: number): THREE.MeshToonMaterial => new THREE.MeshToonMaterial({ color: c });
    const plaster = mat(0xf2ead8), timber = mat(0x4a2e1e), thatch = mat(0xb8913e), stone = mat(0x8a8680), wood = mat(0x7a5236);
    const box = (m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0): THREE.Mesh => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      b.position.set(x, y, z);
      b.rotation.y = ry;
      b.castShadow = true;
      b.receiveShadow = true;
      root.add(b);
      return b;
    };
    const coll = (lx: number, lz: number, chx: number, chz: number, y0: number, y1: number): void => {
      const [x, z] = homePoint(lx, lz);
      const c: BoxCollider = { kind: 'box', x, z, hx: chx, hz: chz, yaw: HOME.yaw, y0, y1 };
      this.host.colliders().add(c);
      this.colls.push(c);
    };
    // Stone footing and floor.
    box(stone, 0, -0.62, 0, hx * 2 + 0.6, 1.2, hz * 2 + 0.6);
    box(wood, 0, -0.01, 0, hx * 2 - 0.2, 0.04, hz * 2 - 0.2);
    // Walls: back, sides, and the front with a door gap.
    const t = 0.25;
    box(plaster, 0, H / 2, -hz, hx * 2, H, t);
    coll(0, -hz, hx, t / 2 + 0.05, this.floorY - 1, this.floorY + H);
    for (const s of [-1, 1]) {
      box(plaster, s * hx, H / 2, 0, t, H, hz * 2);
      coll(s * hx, 0, t / 2 + 0.05, hz, this.floorY - 1, this.floorY + H);
      const w = (hx - 0.8) ;
      box(plaster, s * (0.8 + w / 2), H / 2, hz, w, H, t);
      coll(s * (0.8 + w / 2), hz, w / 2, t / 2 + 0.05, this.floorY - 1, this.floorY + H);
    }
    box(plaster, 0, H - 0.35, hz, 1.6, 0.7, t);
    // Timber framing: corner posts, a beam round the top, a cross brace on each side.
    for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [-0.8, hz], [0.8, hz]]) box(timber, x, H / 2, z, 0.3, H, 0.3);
    box(timber, 0, H, -hz, hx * 2 + 0.3, 0.3, 0.3);
    box(timber, 0, H, hz, hx * 2 + 0.3, 0.3, 0.3);
    for (const s of [-1, 1]) {
      box(timber, s * hx, H, 0, 0.3, 0.3, hz * 2);
      const brace = box(timber, s * (hx + 0.02), H / 2, 0, 0.12, 0.2, hz * 2.1);
      brace.rotation.x = 0.7;
    }
    // Windows (dark panes with timber frames) on the sides.
    for (const s of [-1, 1]) {
      box(mat(0x22303a), s * (hx + 0.13), H * 0.55, -0.8, 0.04, 0.9, 1.1);
      box(timber, s * (hx + 0.15), H * 0.55, -0.8, 0.06, 1.05, 0.1);
    }
    // Thatched roof: two slopes meeting at the ridge, and plastered gables front and back.
    const pitch = 0.62, run = hx + 0.6, rise = Math.tan(pitch) * run;
    const slopeLen = run / Math.cos(pitch) + 0.3;
    for (const s of [-1, 1]) {
      const slope = box(thatch, s * run / 2, H + rise / 2 + 0.15, 0, slopeLen, 0.35, hz * 2 + 1.2);
      slope.rotation.z = -s * pitch;
    }
    box(timber, 0, H + rise + 0.25, 0, 0.35, 0.3, hz * 2 + 1.2);
    const gable = new THREE.Shape();
    gable.moveTo(-hx, 0);
    gable.lineTo(hx, 0);
    gable.lineTo(0, rise - 0.15);
    gable.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gable, { depth: t, bevelEnabled: false });
    for (const z of [-hz - t / 2, hz - t / 2]) {
      const g = new THREE.Mesh(gGeo, plaster);
      g.position.set(0, H, z);
      g.castShadow = true;
      root.add(g);
    }
    // Chimney.
    box(stone, hx - 1, H + 2.2, -hz + 0.9, 0.8, 3.2, 0.8);
    // Furniture: bed with a quilt, a table and a stool.
    box(wood, -hx + 1.3, 0.3, -hz + 1.1, 1.8, 0.4, 1.3);
    box(mat(0xb5121b), -hx + 1.3, 0.55, -hz + 1.25, 1.75, 0.12, 1.0);
    box(mat(0xf8f4ea), -hx + 0.65, 0.6, -hz + 1.1, 0.4, 0.14, 1.0);
    box(wood, 1.2, 0.75, 0.6, 1.4, 0.08, 0.9);
    for (const [x, z] of [[0.6, 0.25], [1.8, 0.25], [0.6, 0.95], [1.8, 0.95]]) box(wood, x, 0.37, z, 0.08, 0.74, 0.08);
    // Shelf on the right wall (pots and the mounted fish sit on it).
    box(wood, hx - 0.35, 1.3, -0.6, 0.4, 0.06, 2.4);
    // The trophy board on the back wall, and the lore frame beside the door.
    box(timber, 0.6, 2.0, -hz + 0.16, 4.2, 1.2, 0.06);
    box(timber, -hx + 0.16, 1.7, 1.4, 0.06, 1.1, 1.6);
    // A sign by the path.
    const [sx, sz] = homePoint(2.2, hz + 2.2);
    const sign = new THREE.Group();
    sign.position.set(sx, this.host.groundAt(sx, sz), sz);
    sign.rotation.y = HOME.yaw;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), timber);
    post.position.y = 0.7;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.06), this.state.owned ? mat(0x2e7a4a) : mat(0xb5121b));
    board.position.y = 1.3;
    board.name = 'sign';
    sign.add(post, board);
    this.group.add(sign);
  }

  /** Rebuild the trophies, shelves and lore frame from current progress. */
  private refresh(): void {
    for (const o of [...this.dynamic.children]) this.dynamic.remove(o);
    if (!this.state.owned) return;
    const [hx, hz] = HOME.half;
    const add = (m: THREE.Mesh, x: number, y: number, z: number): void => {
      m.position.set(x, y, z);
      this.dynamic.add(m);
    };
    // Warden trophies: eleven plaques, lit for each Warden felled.
    for (let i = 0; i < 11; i++) {
      const won = this.state.trophies.includes(i as ZoneId);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), new THREE.MeshToonMaterial({ color: won ? WARDEN_COLORS[i] : 0x3a3a3a }));
      m.rotation.x = Math.PI / 2;
      add(m, -1.0 + (i % 6) * 0.64 + (i >= 6 ? 0.32 : 0), 2.25 - Math.floor(i / 6) * 0.5, -hz + 0.22);
    }
    // Pots on the shelf (up to five) and the mounted fish.
    const pots = Math.min(5, this.host.count('pot-'));
    for (let i = 0; i < pots; i++) add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.3, 10), new THREE.MeshToonMaterial({ color: [0xb06a3a, 0x3a6aa8, 0x2e7a4a, 0xc8a040, 0x8a2a5a][i] })), hx - 0.35, 1.48, -1.6 + i * 0.45);
    if (this.host.count('fish-') > 0) {
      const fish = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshToonMaterial({ color: 0xe8902a }));
      fish.scale.set(2.2, 0.8, 0.3);
      add(fish, hx - 0.18, 2.1, -0.6);
      fish.rotation.y = Math.PI / 2;
    }
    // Lore frame: one tick per page found (11 × 3 grid).
    LORE.forEach((p, i) => {
      if (!this.host.loreFound(p.id)) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xf4efe0 }));
      m.rotation.y = Math.PI / 2;
      add(m, -hx + 0.2, 2.1 - Math.floor(i / 11) * 0.3, 0.75 + (i % 11) * 0.13);
    });
  }

  update(dt: number): void {
    if (this.host.zone() !== HOME.zone) return;
    this.refreshT -= dt;
    if (this.refreshT <= 0) {
      this.refreshT = 3;
      this.refresh();
    }
  }

  /** Door: buy the cottage. Bed: sleep. Trophy board: progress. */
  interact(pressed: boolean, key: string): string | null {
    if (this.host.zone() !== HOME.zone) return null;
    const p = this.host.playerPos();
    const near = (lx: number, lz: number, r: number): boolean => {
      const [x, z] = homePoint(lx, lz);
      return Math.hypot(p.x - x, p.z - z) < r && Math.abs(p.y - this.floorY) < 2.5;
    };
    const [hx, hz] = HOME.half;
    if (!this.state.owned) {
      const [sx, sz] = homePoint(2.2, hz + 2.2);
      if (!(near(0, hz + 0.8, 2.2) || Math.hypot(p.x - sx, p.z - sz) < 2)) return null;
      if (pressed) {
        if (!this.host.spend(HOME.price)) {
          this.host.toast(`The cottage costs ${HOME.price} ◆ — you have ${this.host.shards()}`);
          return null;
        }
        this.state.owned = true;
        this.save();
        const sign = this.group.getObjectByName('sign') as THREE.Mesh | undefined;
        if (sign) sign.material = new THREE.MeshToonMaterial({ color: 0x2e7a4a });
        this.refreshT = 0;
        this.host.banner('HOME, AT LAST', 'The cottage is yours: a bed, a trophy wall, shelves for your pottery and fish');
        return null;
      }
      return `<b>[${key}]</b> Buy the cottage — ${HOME.price} ◆`;
    }
    if (near(-hx + 1.3, -hz + 1.1, 1.8)) {
      if (pressed) {
        this.host.sleep();
        return null;
      }
      return `<b>[${key}]</b> Sleep until morning`;
    }
    if (near(0.6, -hz + 0.8, 1.6)) return `Trophy wall · ${this.state.trophies.length} / 11 Wardens · ${LORE.filter((x) => this.host.loreFound(x.id)).length} / ${LORE.length} lore pages framed`;
    return null;
  }

  /** Is the player inside their own cottage (fast travel back here)? */
  get owned(): boolean {
    return this.state.owned;
  }

  /** Where to stand when travelling home. */
  static doorstep(): [number, number] {
    return homePoint(0, HOME.half[1] + 2);
  }
}
