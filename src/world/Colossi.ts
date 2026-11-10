import * as THREE from 'three';
import { YakshaModel } from '../characters/YakshaModel';
import { CrowModel } from '../characters/CrowModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import { terrainHeight, ZoneId } from '../../shared/terrain';
import type { Palette } from '../render/Palette';

interface Walker {
  model: YakshaModel;
  anim: AnimInput;
  radius: number;
  angle: number;
  /** Radians per second around the horizon (sign = direction). */
  speed: number;
  scale: number;
}

interface Glider {
  crow: CrowModel;
  radius: number;
  height: number;
  angle: number;
  speed: number;
}

const LOOKS: Record<ZoneId, { body: number; armor: number; scale: number; crown: number }[]> = {
  [ZoneId.Meadows]: [
    { body: 0xb30d22, armor: 0x3a3a42, scale: 110, crown: 9 },
    { body: 0x8e8c86, armor: 0x5a5852, scale: 140, crown: 6 },
  ],
  [ZoneId.Lanka]: [
    // Stone dvarapala guardians, weathered and mossy.
    { body: 0x9a8f80, armor: 0x5f7a52, scale: 130, crown: 8 },
    { body: 0xb30d22, armor: 0xe2a72e, scale: 100, crown: 10 },
  ],
  [ZoneId.Wonders]: [
    // A bronze colossus in the spirit of Rhodes, and an ash titan.
    { body: 0x8a6a3a, armor: 0x5a4a2a, scale: 150, crown: 7 },
    { body: 0x4a4a52, armor: 0x2a2a30, scale: 115, crown: 9 },
  ],
  [ZoneId.Highlands]: [
    // A granite giant and a frost-blue winter titan striding over the bens.
    { body: 0x8a8a86, armor: 0x4a5a4a, scale: 135, crown: 6 },
    { body: 0x9ab0c0, armor: 0x3a4a5a, scale: 120, crown: 11 },
  ],
  [ZoneId.Yamato]: [
    // A vermilion Niō temple guardian and an indigo thunder oni.
    { body: 0xb8321e, armor: 0x2a2a30, scale: 125, crown: 8 },
    { body: 0x2a3a6a, armor: 0xd8a83a, scale: 110, crown: 10 },
  ],
  [ZoneId.Joseon]: [
    // A granite Buddha of the mountain and a painted tomb guardian.
    { body: 0xb8b2a6, armor: 0x6a6a62, scale: 140, crown: 7 },
    { body: 0x2f7a5a, armor: 0xc8321e, scale: 105, crown: 9 },
  ],
  [ZoneId.Anuradhapura]: [
    // A moonstone-white Naga guardian king and a red-ochre yaksha gatekeeper.
    { body: 0xe8e2d4, armor: 0x8a6a3a, scale: 130, crown: 9 },
    { body: 0xa8452a, armor: 0x2a2a2a, scale: 115, crown: 8 },
  ],
  [ZoneId.SilkRoad]: [
    // A sandstone colossus wrapped in a dust-coloured cloak, and a lapis-blue giant crowned with turquoise tiles.
    { body: 0xc8a46a, armor: 0x8a6a3a, scale: 140, crown: 7 },
    { body: 0x2a4a8a, armor: 0x2a8a9a, scale: 115, crown: 10 },
  ],
  [ZoneId.Angkor]: [
    // A moss-grey stone deva from the churning, and a jungle-green asura with a gilded crown.
    { body: 0x9a9a8a, armor: 0x4a6a3a, scale: 135, crown: 9 },
    { body: 0x2a5a3a, armor: 0xd8a83a, scale: 120, crown: 11 },
  ],
  [ZoneId.Himalaya]: [
    // A snow-white mountain guardian draped in prayer flags, and a dark storm protector with a crown of skulls of ice.
    { body: 0xe8eef2, armor: 0xc8321e, scale: 150, crown: 8 },
    { body: 0x2a3a5a, armor: 0xe8902a, scale: 125, crown: 12 },
  ],
  [ZoneId.Bagan]: [
    // A gilded chinthe-crowned guardian like the lions at the temple gates, and a red-lacquered ogre giant.
    { body: 0xc8a040, armor: 0xc8321e, scale: 145, crown: 10 },
    { body: 0x8a2a2a, armor: 0xe8c02a, scale: 125, crown: 7 },
  ],
  [ZoneId.Lankapura]: [
    // A gilded giant of the old kingdom in a ten-tiered crown, and a dark Yaksha guardian of the hills.
    { body: 0xd8a83a, armor: 0x1e5aa8, scale: 150, crown: 10 },
    { body: 0x3a2a2a, armor: 0xa8222a, scale: 125, crown: 6 },
  ],
  [ZoneId.China]: [
    // A jade guardian giant striding through the karsts, and a red lantern-bearer the size of a pagoda.
    { body: 0x3a7a5a, armor: 0xc8a02a, scale: 135, crown: 4 },
    { body: 0xb8321e, armor: 0x2a2a2a, scale: 125, crown: 6 },
  ],
  [ZoneId.Rus]: [
    // A birch-white forest giant striding over the taiga, and a black iron knight the size of a bell tower.
    { body: 0xe8e4dc, armor: 0x3a5a2a, scale: 130, crown: 3 },
    { body: 0x2a2a30, armor: 0xc8a02a, scale: 125, crown: 5 },
  ],
  [ZoneId.Amazon]: [
    // A moss-green forest giant wading the river, and a scarlet macaw-headed guardian above the canopy.
    { body: 0x3a6a2a, armor: 0x8a5a2a, scale: 130, crown: 2 },
    { body: 0xc8281e, armor: 0x2a5aa8, scale: 120, crown: 6 },
  ],
  [ZoneId.Rhine]: [
    // A grey-green river giant wading the Rhine, and a dark forest king crowned with antlers above the firs.
    { body: 0x5a6a5a, armor: 0x8a8478, scale: 125, crown: 3 },
    { body: 0x1e2e22, armor: 0x6a5a3a, scale: 130, crown: 5 },
  ],
  [ZoneId.Anatolia]: [
    // A tuff-coloured giant with a dark cap stone for a crown, and a one-eyed shepherd giant over the steppe.
    { body: 0xc8a882, armor: 0x8a6a54, scale: 125, crown: 2 },
    { body: 0x8a7a5a, armor: 0x5a3a22, scale: 135, crown: 4 },
  ],
  [ZoneId.Poland]: [
    // A granite giant with a crown of Tatra snow, and a dark bog giant out of the old forest.
    { body: 0x8a8a84, armor: 0x5a5a54, scale: 130, crown: 3 },
    { body: 0x4a5a3a, armor: 0x3a2a1e, scale: 125, crown: 1 },
  ],
  [ZoneId.France]: [
    // A limestone giant with a crown of slate, and a dark wolf-grey giant out of the Gévaudan pines.
    { body: 0xd8ccb0, armor: 0x5a6470, scale: 125, crown: 2 },
    { body: 0x5a5a5a, armor: 0x2a2a2a, scale: 130, crown: 1 },
  ],
  [ZoneId.Mexico]: [
    // A giant of black basalt with a crown of feathers, and a stucco-white giant with turquoise armour.
    { body: 0x3a3a3a, armor: 0x2aa8a0, scale: 125, crown: 4 },
    { body: 0xe0d8c8, armor: 0xc8281e, scale: 130, crown: 2 },
  ],
  [ZoneId.Ayutthaya]: [
    // A green temple guardian with a gilded crown, and a red one in green armour, as at the gates of the wats.
    { body: 0x3a6a4a, armor: 0xe8c02a, scale: 125, crown: 3 },
    { body: 0xc8461e, armor: 0x2a6a4a, scale: 130, crown: 4 },
  ],
  [ZoneId.Nile]: [
    // A sandstone giant in a lapis headcloth, and a black basalt giant with a gold crown.
    { body: 0xd8b878, armor: 0x2a5aa8, scale: 125, crown: 2 },
    { body: 0x3a3a3a, armor: 0xe8c02a, scale: 130, crown: 4 },
  ],
  [ZoneId.Yala]: [
    // A salt-white giant wading in from the sea, and a great spotted hunter stalking the scrub.
    { body: 0xe4ded0, armor: 0x2a4a6a, scale: 140, crown: 5 },
    { body: 0xb8863a, armor: 0x2a2a2a, scale: 125, crown: 7 },
  ],
  [ZoneId.Kandy]: [
    // A mist giant of the tea hills carrying a dark lantern, and a great caparisoned guardian.
    { body: 0x6a7a6a, armor: 0x2a2a2a, scale: 145, crown: 6 },
    { body: 0x5e5854, armor: 0xb5121b, scale: 130, crown: 9 },
  ],
  [ZoneId.Margin]: [
    // A giant half-sketched in pencil, and one drawn only in red ink.
    { body: 0xd8d6d0, armor: 0x5a5a58, scale: 150, crown: 6 },
    { body: 0xb5121b, armor: 0x1a1a1a, scale: 120, crown: 9 },
  ],
};

/**
 * Background colossi: giant figures that walk slowly around the horizon and
 * a vast ink crow circling high above — scale and wonder in every vista.
 * Hazed toward the fog colour so they read as far away, but never fogged out.
 */
export class Colossi {
  readonly group = new THREE.Group();
  private readonly walkers: Walker[] = [];
  private readonly gliders: Glider[] = [];
  private readonly hazed: THREE.Material[] = [];

  constructor(zone: ZoneId, private readonly palette: Palette) {
    LOOKS[zone].forEach((look, i) => {
      const model = new YakshaModel({ scale: look.scale, body: look.body, armor: look.armor, weapon: 'club', crownSpikes: look.crown });
      this.haze(model.root, 0.3);
      this.group.add(model.root);
      this.walkers.push({
        model,
        anim: defaultAnimInput(terrainHeight),
        radius: 760 + i * 130,
        angle: i * Math.PI + 0.8,
        speed: (i % 2 ? -1 : 1) * 0.0035,
        scale: look.scale,
      });
    });
    const crow = new CrowModel();
    crow.root.scale.setScalar(26);
    this.haze(crow.root, 0.35);
    this.group.add(crow.root);
    this.gliders.push({ crow, radius: 620, height: 260, angle: 0, speed: 0.01 });
  }

  /** Fade a model's materials toward the fog so it sits in the far haze. */
  private haze(root: THREE.Object3D, amount: number): void {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      const mat = mesh.material as THREE.MeshToonMaterial;
      if (!(mat instanceof THREE.MeshToonMaterial)) return;
      // Clone shared materials so hazing never leaks into gameplay models.
      const m = mat.clone();
      m.fog = false;
      this.palette.blend(m, mat.color.getHex(), 'fog', amount);
      mesh.material = m;
      this.hazed.push(m);
    });
  }

  private acc = 0;

  update(time: number, dt: number): void {
    // Distant giants move slowly: animate them at 20 Hz.
    this.acc += dt;
    if (this.acc < 1 / 20) return;
    dt = this.acc;
    this.acc = 0;
    for (const w of this.walkers) {
      w.angle += w.speed * dt;
      const x = Math.sin(w.angle) * w.radius, z = Math.cos(w.angle) * w.radius;
      const root = w.model.root;
      root.position.set(x, terrainHeight(x, z) - 2, z);
      // Face along the direction of travel (tangent to the circle).
      root.rotation.y = w.angle + (w.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
      const a = w.anim;
      a.dt = dt;
      a.speed = Math.abs(w.speed) * w.radius;
      a.upper = 'club';
      a.actionStage = 0;
      a.lookYaw = Math.sin(time * 0.05) * 0.4;
      w.model.update(a, false);
    }
    for (const g of this.gliders) {
      g.angle += g.speed * dt;
      const x = Math.sin(g.angle) * g.radius, z = Math.cos(g.angle) * g.radius;
      g.crow.root.position.set(x, g.height + Math.sin(time * 0.1) * 15, z);
      g.crow.root.rotation.y = g.angle + Math.PI / 2;
      g.crow.update(dt, 0.15 + 0.15 * Math.max(0, Math.sin(time * 0.3)), 0.35, 0.05, false);
    }
  }

  dispose(): void {
    for (const m of this.hazed) {
      this.palette.unbind(m);
      m.dispose();
    }
    for (const w of this.walkers) w.model.dispose();
  }
}
