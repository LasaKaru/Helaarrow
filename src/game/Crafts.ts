import * as THREE from 'three';
import { terrainHeight, type ZoneId } from '../../shared/terrain';
import { BITE, DISHES, WHEELS, catchFor, clayPile, dishCost, potQuality } from '../../shared/crafts';
import { ITEMS } from '../../shared/items';

export interface CraftHost {
  playerPos(): THREE.Vector3;
  playerYaw(): number;
  /** On foot, not a crow, not swimming, not in a fight's way. */
  canAct(): boolean;
  waterAt(x: number, z: number): number | null;
  cookSpots(): [number, number][];
  night(): boolean;
  count(id: string): number;
  add(id: string, n: number): void;
  remove(id: string, n: number): void;
  toast(text: string): void;
  audio: { pickup(): void; thud(): void; chime(note: number): void };
  effects: { bubbleBurst(p: THREE.Vector3, n: number, s: number): void; ember(p: THREE.Vector3): void; dust(p: THREE.Vector3, n: number, s: number): void };
}

const FISH = ['fish-carp', 'fish-koi', 'fish-mandarin', 'fish-lula', 'fish-catfish', 'fish-trout', 'fish-moon'];

/**
 * Fishing, cooking and pottery (F19). Cast a line where you face open water
 * and strike when it bites; cook what you catch at any village or city fire;
 * throw pots at the city kilns from riverbank clay in three timed presses.
 */
export class Crafts {
  readonly group = new THREE.Group();
  private zone: ZoneId | null = null;
  private fish: { spot: THREE.Vector3; from: THREE.Vector3; wait: number; bite: number } | null = null;
  private pot: { stage: number; t: number; scores: number[] } | null = null;
  private clayCd = 0;
  private readonly bobber: THREE.Mesh;

  constructor(private readonly host: CraftHost) {
    this.bobber = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe0102f }));
    this.bobber.visible = false;
    this.group.add(this.bobber);
  }

  load(zone: ZoneId): void {
    this.zone = zone;
    this.cancel();
  }

  get busy(): boolean {
    return this.fish !== null || this.pot !== null;
  }

  private cancel(): void {
    this.fish = null;
    this.pot = null;
    this.bobber.visible = false;
  }

  /** The open-water point in front of you, if you stand at a shore. */
  private castPoint(): THREE.Vector3 | null {
    const p = this.host.playerPos();
    if (this.host.waterAt(p.x, p.z) !== null && p.y < (this.host.waterAt(p.x, p.z) ?? 0) + 0.3) return null;
    const yaw = this.host.playerYaw();
    for (const d of [3, 5, 7]) {
      const x = p.x + Math.sin(yaw) * d, z = p.z + Math.cos(yaw) * d;
      const w = this.host.waterAt(x, z);
      if (w !== null) return new THREE.Vector3(x, w + 0.05, z);
    }
    return null;
  }

  interact(pressed: boolean, key: string): string | null {
    if (this.zone === null) return null;
    if (!this.host.canAct()) {
      if (this.busy) this.cancel();
      return null;
    }
    const p = this.host.playerPos();
    // --- Fishing in progress.
    const f = this.fish;
    if (f) {
      if (p.distanceTo(f.from) > 2.5) {
        this.cancel();
        this.host.toast('You reel in your line');
        return null;
      }
      const biting = f.wait >= f.bite && f.wait < f.bite + BITE.window;
      if (pressed) {
        if (biting) {
          const id = catchFor(this.zone, this.host.night(), Math.random());
          this.host.add(id, 1);
          this.host.audio.pickup();
          this.host.effects.bubbleBurst(f.spot, 10, 0.5);
          this.host.toast(`${ITEMS[id].icon} You caught a ${ITEMS[id].name}!`);
        } else {
          this.host.toast(f.wait < f.bite ? 'Too soon — the fish swims off' : 'It got away');
        }
        this.cancel();
        return null;
      }
      return biting ? `<b>[${key}]</b> <span style="color:#e0102f">Strike now!</span>` : `Waiting for a bite… <b>[${key}]</b> to reel in`;
    }
    // --- Pottery in progress: three timed presses.
    const pt = this.pot;
    if (pt) {
      const v = (Math.sin(pt.t * (2.2 + pt.stage * 0.8)) + 1) / 2;
      if (pressed) {
        const score = Math.max(0, 1 - Math.abs(v - 0.8) / 0.25);
        pt.scores.push(score);
        this.host.audio.chime(Math.round(score * 4));
        pt.stage++;
        if (pt.stage >= 3) {
          const out = potQuality(pt.scores);
          this.host.add(out, 1);
          this.host.toast(`${ITEMS[out].icon} ${ITEMS[out].name}${out === 'pot-master' ? ' — the kiln master bows!' : ''}`);
          this.pot = null;
        }
        return null;
      }
      const bar = Array.from({ length: 12 }, (_, i) => {
        const at = (i + 0.5) / 12;
        const sweet = Math.abs(at - 0.8) < 0.1;
        const here = Math.abs(at - v) < 0.05;
        return `<span style="color:${here ? '#e0102f' : sweet ? '#2f9a4a' : '#888'}">${here ? '◆' : '▮'}</span>`;
      }).join('');
      return `${['Centre the clay', 'Pull up the walls', 'Shape the lip'][pt.stage]} ${bar} <b>[${key}]</b> in the green`;
    }
    // --- The potter's wheel and its clay.
    const w = WHEELS[this.zone];
    if (w) {
      const [cx, cz] = clayPile(w.at);
      if (Math.hypot(p.x - cx, p.z - cz) < 2) {
        if (this.clayCd > 0) return `Clay pile · come back in ${Math.ceil(this.clayCd)}s`;
        if (pressed) {
          this.host.add('mat-clay', 3);
          this.clayCd = 45;
          this.host.audio.pickup();
          this.host.toast('🟫 +3 Riverbank Clay');
          return null;
        }
        return `<b>[${key}]</b> Dig clay`;
      }
      if (Math.hypot(p.x - w.at[0], p.z - w.at[1]) < 2.2) {
        const clay = this.host.count('mat-clay');
        if (clay < 2) return `${w.name} · you need 2 clay (dig some from the pile)`;
        if (pressed) {
          this.host.remove('mat-clay', 2);
          this.pot = { stage: 0, t: 0, scores: [] };
          return null;
        }
        return `<b>[${key}]</b> Throw a pot at the ${w.name} (2 clay)`;
      }
    }
    // --- Cooking fires.
    const fire = this.host.cookSpots().find(([x, z]) => Math.hypot(p.x - x, p.z - z) < 2.4);
    if (fire) {
      const d = DISHES.find((x) => dishCost(x, (id) => this.host.count(id)));
      if (!d) return FISH.some((id) => this.host.count(id) > 0) || this.host.count('game-meat') > 0 ? 'Cooking fire' : 'Cooking fire · catch fish or hunt game first';
      if (pressed) {
        const spend = dishCost(d, (id) => this.host.count(id))!;
        for (const [id, n] of Object.entries(spend)) this.host.remove(id, n);
        this.host.add(d.id, 1);
        this.host.audio.pickup();
        this.host.effects.ember(new THREE.Vector3(fire[0], terrainHeight(fire[0], fire[1]) + 1, fire[1]));
        this.host.toast(`${ITEMS[d.id].icon} You cooked ${ITEMS[d.id].name}`);
        return null;
      }
      return `<b>[${key}]</b> Cook ${ITEMS[d.id].name}`;
    }
    // --- Facing open water: cast a line.
    const spot = this.castPoint();
    if (spot) {
      if (pressed) {
        this.fish = { spot, from: p.clone(), wait: 0, bite: BITE.min + Math.random() * (BITE.max - BITE.min) };
        this.bobber.position.copy(spot);
        this.bobber.visible = true;
        this.host.effects.bubbleBurst(spot, 4, 0.3);
        return null;
      }
      return `<b>[${key}]</b> Cast a line`;
    }
    return null;
  }

  update(dt: number): void {
    this.clayCd = Math.max(0, this.clayCd - dt);
    const f = this.fish;
    if (f) {
      const was = f.wait;
      f.wait += dt;
      const biting = f.wait >= f.bite && f.wait < f.bite + BITE.window;
      this.bobber.position.y = f.spot.y + (biting ? -0.12 + Math.sin(f.wait * 30) * 0.05 : Math.sin(f.wait * 2) * 0.03);
      if (was < f.bite && f.wait >= f.bite) {
        this.host.audio.thud();
        this.host.effects.bubbleBurst(f.spot, 8, 0.4);
      }
      if (f.wait > f.bite + BITE.window) {
        this.host.toast('The fish stole your bait');
        this.cancel();
      }
    }
    if (this.pot) this.pot.t += dt;
  }
}
