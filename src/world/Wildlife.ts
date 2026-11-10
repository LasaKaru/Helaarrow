import * as THREE from 'three';
import { ElephantModel } from '../characters/ElephantModel';
import { terrainHeight, ZoneId, PLAY_RADIUS } from '../../shared/terrain';
import { flat, toonUniqueClean } from '../render/Materials';
import { rng, TAU } from '../core/math';
import type { GameContext } from '../game/context';
import { hypot } from '../../shared/fastmath';

export type Species = 'elephant' | 'peacock' | 'monkey' | 'leopard' | 'camel' | 'deer' | 'egret' | 'eagle' | 'yak';

interface Animal {
  species: Species;
  root: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
  fan: THREE.Group | null;
  elephant: ElephantModel | null;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  yaw: number;
  goal: THREE.Vector3;
  speed: number;
  /** Seconds left fleeing / charging. */
  alarm: number;
  phase: number;
  cooldown: number;
}

const SPAWNS: Record<ZoneId, [Species, number, number, number][]> = {
  [ZoneId.Meadows]: [['deer', 70, 60, 5], ['deer', -90, 40, 4], ['egret', 20, -20, 6], ['egret', -40, 150, 5], ['eagle', 0, 0, 2]],
  [ZoneId.Lanka]: [['elephant', -110, 170, 4], ['peacock', -60, 40, 3], ['peacock', 30, 70, 2], ['monkey', -20, 60, 5], ['monkey', 150, -10, 4], ['leopard', 60, 150, 1], ['egret', -100, -100, 4]],
  [ZoneId.Wonders]: [['camel', -250, 60, 4], ['camel', 120, -90, 3], ['eagle', 0, 0, 3], ['deer', -120, -140, 3]],
  [ZoneId.Highlands]: [['deer', 60, 120, 6], ['deer', -180, 220, 5], ['deer', 330, 40, 4], ['eagle', 0, 0, 3], ['egret', -200, -150, 4]],
  // Nara's bowing deer by the temples, snow monkeys in the hills, cranes on the lake.
  [ZoneId.Yamato]: [['deer', 40, -10, 7], ['deer', 200, -60, 5], ['monkey', -40, -210, 5], ['monkey', 320, 120, 3], ['egret', -150, 70, 6], ['eagle', 0, 0, 2]],
  // Roe deer in the maples, egrets along the river, a leopard in the eastern mountains, magpie-quick eagles.
  // Wild elephants coming down to the tank, peafowl by the dagobas, toque macaques on the ruins, spotted deer.
  [ZoneId.Anuradhapura]: [['elephant', -250, 140, 5], ['elephant', -330, -120, 3], ['peacock', 40, 40, 4], ['peacock', -60, 160, 3], ['monkey', 200, 30, 6], ['monkey', -110, -40, 4], ['deer', 100, -200, 5], ['egret', -150, 60, 7], ['leopard', -360, -280, 1], ['eagle', 0, 0, 2]],
  // Bactrian camels by the caravanserai and the oasis, gazelles on the gravel plain, a snow leopard in the northern passes.
  [ZoneId.SilkRoad]: [['camel', 80, 0, 5], ['camel', -100, 10, 4], ['camel', 230, -120, 3], ['deer', 120, 120, 5], ['deer', -60, -150, 4], ['egret', -60, 60, 4], ['leopard', 160, 380, 1], ['eagle', 0, 0, 3]],
  // Elephants on the old causeways, macaques on the temple walls, peafowl in the clearings, egrets on the lake, a leopard in the hills.
  [ZoneId.Angkor]: [['elephant', -60, -150, 4], ['elephant', 160, 120, 3], ['monkey', -170, -10, 7], ['monkey', -200, 200, 6], ['monkey', 40, 110, 4], ['peacock', -100, 140, 3], ['egret', 220, -20, 7], ['deer', 260, 120, 4], ['leopard', 40, 380, 1], ['eagle', 0, 0, 2]],
  // Yak herds on the pastures, blue sheep (deer) on the crags, a snow leopard above the glacier, lammergeiers riding the wind.
  [ZoneId.Himalaya]: [['yak', 220, -60, 6], ['yak', 300, 80, 5], ['yak', -300, 40, 4], ['deer', -160, 60, 5], ['deer', 100, 180, 4], ['leopard', 60, 300, 1], ['eagle', 0, 0, 4]],
  // Paper cranes (egrets) and ink crows (eagles) riding the margin's winds; a few deer sketched in pencil.
  [ZoneId.Bagan]: [['egret', -200, 0, 8], ['egret', -210, 200, 6], ['deer', 150, 120, 5], ['peacock', 60, 160, 4], ['monkey', 290, 230, 5], ['elephant', 260, 120, 2], ['eagle', 0, 0, 4]],
  // Peacocks everywhere in the king's land, monkeys at the falls, egrets on the river, an elephant herd in the north and a leopard in the highlands.
  [ZoneId.Lankapura]: [['peacock', 180, 120, 6], ['peacock', -100, 60, 4], ['monkey', -150, 60, 6], ['egret', -150, -100, 6], ['elephant', 160, 260, 3], ['deer', 260, 0, 5], ['leopard', -320, 100, 1], ['eagle', 0, 0, 4]],
  // Egrets on the lake, monkeys in the temple trees, deer and a leopard in the tea hills, eagles over Sri Pada.
  // Yala: leopards on the rocks and in the scrub, elephant herds at the waterholes, spotted deer, peafowl, egrets on the shore.
  [ZoneId.China]: [['egret', -200, -100, 8], ['egret', -210, 150, 6], ['monkey', 250, 200, 6], ['monkey', -160, -150, 4], ['deer', 150, 60, 5], ['deer', -60, 120, 4], ['peacock', 200, 90, 3], ['eagle', 0, 0, 4]],
  [ZoneId.Rus]: [['deer', -60, 80, 6], ['deer', 140, 200, 5], ['deer', -150, -120, 4], ['egret', -180, 220, 6], ['egret', -150, 80, 4], ['eagle', 0, 0, 4]],
  [ZoneId.Amazon]: [['monkey', -200, -110, 8], ['monkey', 150, 260, 6], ['monkey', -260, 230, 5], ['egret', 200, 160, 8], ['egret', -120, 90, 6], ['leopard', 360, 280, 1], ['eagle', 0, 0, 4]],
  [ZoneId.Rhine]: [['deer', 60, 120, 6], ['deer', 220, 220, 5], ['deer', -40, -60, 4], ['egret', -150, 40, 6], ['egret', -160, 220, 4], ['eagle', 0, 0, 4]],
  [ZoneId.Anatolia]: [['eagle', 100, 120, 4], ['eagle', 210, 330, 3], ['egret', -230, 60, 6], ['egret', -260, 190, 4], ['deer', -100, 280, 3], ['eagle', 0, 0, 3]],
  [ZoneId.Poland]: [['deer', -230, 60, 6], ['deer', -280, 120, 4], ['egret', 80, 40, 5], ['egret', 0, 260, 4], ['eagle', -110, 330, 3], ['eagle', 130, 360, 3]],
  [ZoneId.France]: [['deer', 40, 330, 5], ['deer', -60, 300, 4], ['egret', -200, -10, 6], ['egret', -280, 110, 5], ['eagle', 60, 300, 3], ['eagle', 0, 0, 3]],
  [ZoneId.Mexico]: [['eagle', 260, -250, 4], ['eagle', -110, 200, 3], ['egret', 140, -170, 6], ['egret', 330, -150, 5], ['deer', -40, 300, 4], ['deer', 60, 200, 3]],
  [ZoneId.Ayutthaya]: [['elephant', 40, -40, 3], ['elephant', -60, 220, 3], ['monkey', -70, 140, 6], ['monkey', 10, 205, 4], ['egret', -110, 30, 6], ['egret', -40, -205, 5], ['eagle', 300, 30, 2], ['deer', 60, 300, 4]],
  [ZoneId.Nile]: [['camel', 120, 260, 4], ['camel', -60, 300, 3], ['camel', 200, -120, 3], ['egret', 0, 40, 6], ['egret', -40, -200, 5], ['eagle', -230, 30, 2], ['eagle', 130, -40, 2]],
  [ZoneId.Yala]: [['leopard', -140, -110, 2], ['leopard', -60, 150, 1], ['leopard', -220, 120, 1], ['leopard', 40, 220, 1], ['elephant', -40, -10, 4], ['elephant', 90, 80, 3], ['elephant', -150, 190, 3], ['deer', -100, 0, 6], ['deer', 20, 120, 5], ['peacock', -20, -60, 4], ['peacock', -180, 20, 3], ['egret', 160, -100, 6], ['egret', 170, 120, 5], ['monkey', -200, 70, 5], ['eagle', 0, 0, 4]],
  [ZoneId.Kandy]: [['egret', 40, 20, 8], ['monkey', 60, 110, 6], ['peacock', -200, -60, 4], ['deer', 260, 120, 5], ['leopard', 300, -40, 1], ['elephant', -60, -120, 2], ['eagle', -130, 250, 4]],
  [ZoneId.Margin]: [['egret', 0, 40, 8], ['egret', 150, 150, 6], ['deer', -60, -80, 4], ['eagle', 0, 0, 5]],
  [ZoneId.Joseon]: [['deer', 120, 80, 6], ['deer', -160, 200, 4], ['egret', -95, -80, 6], ['egret', -80, 150, 4], ['leopard', 330, 0, 1], ['eagle', 0, 0, 3]],
};

const SPEED: Record<Species, number> = { elephant: 1.6, peacock: 1.2, monkey: 3, leopard: 2.4, camel: 1.8, deer: 2.2, egret: 1.4, eagle: 9, yak: 1.3 };
const FLEE: Record<Species, number> = { elephant: 0, peacock: 7, monkey: 12, leopard: 22, camel: 0, deer: 26, egret: 14, eagle: 0, yak: 0 };

/**
 * Ambient wildlife (README §12.3). Animals wander near home, react to the
 * player and to fights (deer, egrets, monkeys and leopards flee; peacocks
 * fan their tails), and wild elephants defend their range by charging
 * Yakshas. Visual-only except the elephant charge, which the authority
 * turns into damage.
 */
export class Wildlife {
  readonly group = new THREE.Group();
  private readonly animals: Animal[] = [];
  private readonly mats: THREE.Material[] = [];

  constructor(zone: ZoneId, private readonly ctx: GameContext) {
    const r = rng(777 + zone);
    for (const [species, hx, hz, count] of SPAWNS[zone]) {
      for (let i = 0; i < count; i++) {
        const a = r() * TAU, d = r() * 18;
        const x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d;
        this.animals.push(this.make(species, x, z, r));
      }
    }
  }

  private mat(c: number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
    const m = toonUniqueClean(c, { side });
    this.mats.push(m);
    return m;
  }

  private make(species: Species, x: number, z: number, r: () => number): Animal {
    const root = new THREE.Group();
    const legs: THREE.Object3D[] = [];
    let tail: THREE.Object3D | null = null;
    let fan: THREE.Group | null = null;
    let elephant: ElephantModel | null = null;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, parent: THREE.Object3D = root): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(px, py, pz);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    const quad = (len: number, hgt: number, color: number, legR: number): THREE.MeshToonMaterial => {
      const m = this.mat(color);
      add(new THREE.SphereGeometry(1, 14, 10), m, 0, hgt, 0).scale.set(len * 0.32, hgt * 0.32, len * 0.55);
      for (const [lx, lz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const leg = new THREE.Group();
        leg.position.set(lx * len * 0.18, hgt * 0.95, lz * len * 0.36);
        root.add(leg);
        add(new THREE.CylinderGeometry(legR, legR * 0.8, hgt, 6), m, 0, -hgt / 2, 0, leg);
        legs.push(leg);
      }
      return m;
    };
    switch (species) {
      case 'elephant':
        elephant = new ElephantModel({ size: 2.4 + r() * 0.8, skin: 0x6a625e, tusks: r() < 0.25, caparison: null });
        root.add(elephant.root);
        break;
      case 'deer': {
        const m = quad(1.4, 0.9, 0x9a6a3a, 0.05);
        const neck = add(new THREE.CylinderGeometry(0.08, 0.11, 0.6, 6), m, 0, 1.2, 0.55);
        neck.rotation.x = 0.5;
        add(new THREE.SphereGeometry(0.14, 10, 8), m, 0, 1.45, 0.75).scale.set(0.9, 0.9, 1.4);
        const antler = this.mat(0xe8e2d0);
        for (const s of [1, -1]) add(new THREE.ConeGeometry(0.025, 0.4, 4), antler, s * 0.08, 1.7, 0.7).rotation.z = -s * 0.4;
        tail = add(new THREE.SphereGeometry(0.06, 6, 5), this.mat(0xf4f2ec), 0, 1.05, -0.78);
        break;
      }
      case 'camel': {
        const m = quad(1.9, 1.5, 0xc9a26a, 0.07);
        add(new THREE.SphereGeometry(0.32, 10, 8), m, 0, 2.05, -0.1).scale.set(1, 1.1, 1.2);
        const neck = add(new THREE.CylinderGeometry(0.1, 0.16, 1.0, 8), m, 0, 2.0, 0.95);
        neck.rotation.x = 0.7;
        add(new THREE.SphereGeometry(0.2, 10, 8), m, 0, 2.45, 1.35).scale.set(0.8, 0.8, 1.5);
        tail = add(new THREE.CylinderGeometry(0.03, 0.02, 0.5, 5), m, 0, 1.4, -1.05);
        break;
      }
      case 'yak': {
        // A shaggy yak: a dark body with a skirt of long hair, a shoulder hump and pale curved horns.
        const m = quad(1.8, 1.1, r() < 0.3 ? 0xe8e0d0 : 0x2a1e18, 0.09);
        add(new THREE.SphereGeometry(0.5, 10, 8), m, 0, 1.55, 0.35).scale.set(1, 0.8, 1.2);
        add(new THREE.CylinderGeometry(0.62, 0.78, 0.7, 12, 1, true), m, 0, 0.8, 0).scale.set(1, 1, 1.7);
        add(new THREE.SphereGeometry(0.28, 10, 8), m, 0, 1.15, 1.05).scale.set(1, 0.9, 1.2);
        const horn = this.mat(0xe8e2d0);
        for (const s of [1, -1]) add(new THREE.ConeGeometry(0.06, 0.45, 5), horn, s * 0.25, 1.35, 1.05).rotation.z = -s * 1.0;
        tail = add(new THREE.CylinderGeometry(0.05, 0.12, 0.6, 5), m, 0, 1.0, -0.95);
        break;
      }
      case 'leopard': {
        const m = quad(1.5, 0.6, 0xd9a43a, 0.06);
        add(new THREE.SphereGeometry(0.18, 10, 8), m, 0, 0.75, 0.8);
        const spot = flat(0x2a1a0a);
        for (let i = 0; i < 18; i++) add(new THREE.SphereGeometry(0.035, 5, 4), spot, (r() - 0.5) * 0.4, 0.62 + r() * 0.15, (r() - 0.5) * 1.2);
        tail = add(new THREE.CylinderGeometry(0.035, 0.025, 0.9, 5), m, 0, 0.6, -1.15);
        tail.rotation.x = 1.0;
        break;
      }
      case 'monkey': {
        const m = quad(0.7, 0.35, 0x8a6a4a, 0.035);
        add(new THREE.SphereGeometry(0.13, 10, 8), m, 0, 0.55, 0.32);
        add(new THREE.SphereGeometry(0.08, 8, 6), this.mat(0xd99a8a), 0, 0.53, 0.42);
        tail = add(new THREE.CylinderGeometry(0.02, 0.012, 0.6, 5), m, 0, 0.55, -0.55);
        tail.rotation.x = -0.6;
        break;
      }
      case 'peacock': {
        const blue = this.mat(0x1e5ad6);
        add(new THREE.SphereGeometry(0.2, 10, 8), blue, 0, 0.55, 0).scale.set(0.9, 1, 1.4);
        add(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 6), blue, 0, 0.82, 0.18).rotation.x = 0.3;
        add(new THREE.SphereGeometry(0.07, 8, 6), blue, 0, 1.03, 0.25);
        for (let k = -1; k <= 1; k++) add(new THREE.SphereGeometry(0.02, 5, 4), blue, k * 0.025, 1.15, 0.24);
        for (const s of [1, -1]) {
          const leg = add(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 4), this.mat(0x8a8a8a), s * 0.06, 0.2, 0);
          legs.push(leg);
        }
        // Train: a fan of feathers with eye spots that opens when displaying.
        fan = new THREE.Group();
        fan.position.set(0, 0.55, -0.2);
        root.add(fan);
        const green = this.mat(0x2f8a4a, THREE.DoubleSide);
        const eye = flat(0x1e3bd6), ring = flat(0xf2c22e);
        for (let k = 0; k < 13; k++) {
          const f = new THREE.Group();
          f.rotation.z = (k / 12 - 0.5) * Math.PI * 0.95;
          fan.add(f);
          add(new THREE.PlaneGeometry(0.16, 1.1), green, 0, 0.55, 0, f);
          add(new THREE.CircleGeometry(0.07, 10), ring, 0, 0.95, 0.005, f);
          add(new THREE.CircleGeometry(0.04, 8), eye, 0, 0.95, 0.01, f);
        }
        break;
      }
      case 'egret':
      case 'eagle': {
        const color = species === 'egret' ? 0xf4f2ec : 0x6a4a2a;
        const m = this.mat(color, THREE.DoubleSide);
        add(new THREE.SphereGeometry(0.16, 10, 8), m, 0, 0.7, 0).scale.set(0.8, 0.9, 1.6);
        add(new THREE.CylinderGeometry(0.03, 0.05, 0.45, 6), m, 0, 0.98, 0.18).rotation.x = 0.4;
        add(new THREE.ConeGeometry(0.03, 0.18, 5), flat(0xf2c22e), 0, 1.18, 0.32).rotation.x = Math.PI / 2;
        for (const s of [1, -1]) {
          const wing = new THREE.Group();
          wing.position.set(s * 0.1, 0.75, 0);
          root.add(wing);
          add(new THREE.PlaneGeometry(species === 'eagle' ? 1.1 : 0.6, 0.3), m, s * (species === 'eagle' ? 0.55 : 0.3), 0, 0, wing).rotation.x = Math.PI / 2;
          legs.push(wing);
        }
        if (species === 'egret') for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), flat(0x222222), s * 0.04, 0.3, 0);
        if (species === 'eagle') root.scale.setScalar(1.6);
        break;
      }
    }
    const pos = new THREE.Vector3(x, terrainHeight(x, z), z);
    if (species === 'eagle') pos.y += 60 + r() * 30;
    root.position.copy(pos);
    this.group.add(root);
    return {
      species, root, legs, tail, fan, elephant, home: pos.clone(), pos, yaw: r() * TAU, goal: pos.clone(),
      speed: 0, alarm: 0, phase: r() * TAU, cooldown: 0,
    };
  }

  update(dt: number, player: THREE.Vector3, threats: { id: number; pos: THREE.Vector3 }[], t: number): void {
    for (const a of this.animals) {
      a.phase += dt;
      a.cooldown = Math.max(0, a.cooldown - dt);
      if (a.species === 'eagle') {
        // Lazy circles high above, wings gliding with the odd flap.
        const ang = t * 0.08 + a.home.x * 0.01 + a.phase * 0.02;
        const r = 70 + (a.home.z % 30);
        a.pos.set(Math.sin(ang) * r, a.home.y + Math.sin(t * 0.2 + a.phase) * 6, Math.cos(ang) * r);
        a.root.position.copy(a.pos);
        a.root.rotation.set(0, ang + Math.PI / 2, -0.35);
        a.legs.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * 2 + a.phase) * 0.15; });
        continue;
      }
      const dp = a.pos.distanceTo(player);
      let threat: { id: number; pos: THREE.Vector3 } | null = null;
      let td = 18;
      for (const e of threats) {
        const d = e.pos.distanceTo(a.pos);
        if (d < td) {
          td = d;
          threat = e;
        }
      }
      // Decide.
      if (a.species === 'elephant' && threat && td < 14) {
        // Defend the herd: charge the Yaksha.
        a.goal.copy(threat.pos);
        a.speed = 5;
        if (td < 3.2 && a.cooldown <= 0) {
          a.cooldown = 1.6;
          this.ctx.audio.horn2();
          this.ctx.shake(0.15);
          if (this.ctx.isAuthority) this.ctx.damageEnemy(threat.id, 45, 0, false, threat.pos.clone().sub(a.pos).setY(0).normalize());
        }
      } else if (FLEE[a.species] > 0 && (dp < FLEE[a.species] || (threat && td < 12))) {
        const from = dp < FLEE[a.species] ? player : threat!.pos;
        const away = a.pos.clone().sub(from).setY(0).normalize();
        a.goal.copy(a.pos).addScaledVector(away, 12);
        a.speed = SPEED[a.species] * 2.4;
        a.alarm = 2;
      } else {
        a.alarm = Math.max(0, a.alarm - dt);
        if (a.pos.distanceTo(a.goal) < 1.5 || Math.random() < dt * 0.05) {
          const ang = Math.random() * TAU, d = Math.random() * 22;
          a.goal.set(a.home.x + Math.cos(ang) * d, 0, a.home.z + Math.sin(ang) * d);
        }
        a.speed = a.pos.distanceTo(a.goal) > 1.5 && Math.sin(a.phase * 0.3) > -0.3 ? SPEED[a.species] : 0;
      }
      // Move.
      const to = new THREE.Vector3(a.goal.x - a.pos.x, 0, a.goal.z - a.pos.z);
      if (a.speed > 0 && to.lengthSq() > 0.01) {
        const want = Math.atan2(to.x, to.z);
        a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 4);
        a.pos.x += Math.sin(a.yaw) * a.speed * dt;
        a.pos.z += Math.cos(a.yaw) * a.speed * dt;
        const rr = hypot(a.pos.x, a.pos.z);
        if (rr > PLAY_RADIUS) a.pos.multiplyScalar(PLAY_RADIUS / rr);
        this.ctx.world.colliders.resolve(a.pos, a.species === 'elephant' ? 1.5 : 0.4, 2);
      }
      a.pos.y = terrainHeight(a.pos.x, a.pos.z);
      a.root.position.copy(a.pos);
      a.root.rotation.y = a.yaw;
      // Animate.
      if (a.elephant) a.elephant.update(dt, a.speed);
      const gait = a.speed > 0 ? Math.sin(a.phase * a.speed * 3) : 0;
      a.legs.forEach((leg, i) => {
        if (a.species === 'egret') leg.rotation.z = (i ? -1 : 1) * (a.alarm > 0 ? Math.sin(a.phase * 18) * 0.8 : 0.1);
        else leg.rotation.x = gait * 0.5 * (i % 2 ? -1 : 1) * (i < 2 ? 1 : -1);
      });
      if (a.species === 'egret' && a.alarm > 0) a.root.position.y += 1.5 + Math.sin(a.phase * 4) * 0.3;
      if (a.tail) a.tail.rotation.z = Math.sin(a.phase * 4) * 0.3;
      if (a.fan) {
        // Peacocks display when the player is near but not too near.
        const display = dp < 14 && dp > 5 ? 1 : 0;
        const open = a.fan.userData.open = (a.fan.userData.open ?? 0) + (display - (a.fan.userData.open ?? 0)) * Math.min(1, dt * 3);
        a.fan.rotation.x = -1.35 + open * 1.25;
        a.fan.scale.set(0.35 + open * 0.65, 1, 1);
        if (display) a.speed = 0;
      }
    }
  }

  /** Where every animal of a species is right now (photo missions). */
  positionsOf(species: string): THREE.Vector3[] {
    return this.animals.filter((a) => a.species === species).map((a) => a.pos.clone().setY(a.pos.y + 0.8));
  }

  /** Every animal on the ground (the photo contest; eagles are too high to count). */
  allPositions(): THREE.Vector3[] {
    return this.animals.filter((a) => a.species !== 'eagle').map((a) => a.pos.clone().setY(a.pos.y + 0.8));
  }

  /** Nearest animal species within `r` metres (codex discoveries). */
  nearest(p: THREE.Vector3, r: number): Species | null {
    let best: Species | null = null;
    let bd = r * r;
    for (const a of this.animals) {
      const d = (a.pos.x - p.x) ** 2 + (a.pos.z - p.z) ** 2 + (a.species === 'eagle' ? 0 : (a.pos.y - p.y) ** 2);
      if (d < bd) {
        bd = d;
        best = a.species;
      }
    }
    return best;
  }

  dispose(): void {
    for (const a of this.animals) {
      a.elephant?.dispose();
      a.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    }
    for (const m of this.mats) m.dispose();
    this.animals.length = 0;
  }
}
