import * as THREE from 'three';
import { terrainHeight, ZoneId } from '../../shared/terrain';
import type { FxKind } from '../../shared/protocol';
import type { GameContext, TargetInfo } from '../game/context';
import { AIState, type Yaksha } from './Yaksha';
import { EXPOSED_TIME, FINISH_AT, FINISH_RECOVER, FINISH_WINDOW, arenaFor, finisherLands, ringRadius, weakMultiplier, weakPointFor, type WeakPoint } from '../../shared/setpiece';
import { bossPhaseCount, phaseFor, unboundWeakPoint } from '../../shared/remix';

const TAU = Math.PI * 2;
const RED = 0xe0102f;

type HazardKind = 'bwave' | 'bbone' | 'bpool' | 'bline' | 'bleap' | 'bring';

interface Hazard {
  kind: HazardKind;
  pos: THREE.Vector3;
  c: number;
  t: number;
  authoritative: boolean;
  meshes: THREE.Mesh[];
  hit: Set<string>;
  tick: number;
}

const discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const ringGeo = new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2);
const lineGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
const spearGeo = new THREE.ConeGeometry(0.35, 3.2, 6);
/** The closing ring of fire (D2): an open wall one unit across, scaled to the radius. */
const wallGeo = new THREE.CylinderGeometry(1, 1, 3, 72, 1, true).translate(0, 1.5, 0);
const mat = (color: number, opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
});

/** Lifetimes, seconds. */
const BONE_DELAY = 1.3;
const LINE_TIME = 1.1;
const CHARGE_LEN = 26;

/**
 * Boss arena hazards: shockwave rings to jump over, bone-rain strikes,
 * lingering ink pools, and the telegraphs for leaps and charges. They run
 * on every client for visuals; only the authority's copy deals damage.
 */
export class Hazards {
  private readonly list: Hazard[] = [];

  constructor(private readonly ctx: GameContext) {}

  add(kind: HazardKind, pos: THREE.Vector3, c: number, authoritative: boolean): void {
    const h: Hazard = { kind, pos: pos.clone(), c, t: 0, authoritative, meshes: [], hit: new Set(), tick: 0 };
    const y = terrainHeight(pos.x, pos.z) + 0.14;
    const place = (m: THREE.Mesh): THREE.Mesh => {
      m.position.set(pos.x, y, pos.z);
      m.renderOrder = 3;
      m.frustumCulled = false;
      this.ctx.scene.add(m);
      h.meshes.push(m);
      return m;
    };
    switch (kind) {
      case 'bwave':
        place(new THREE.Mesh(ringGeo, mat(0x111111, 0.85)));
        break;
      case 'bbone':
      case 'bleap': {
        const r = kind === 'bbone' ? 2.4 : 6;
        place(new THREE.Mesh(discGeo, mat(RED, 0.16))).scale.setScalar(r);
        place(new THREE.Mesh(discGeo, mat(RED, 0.42))).scale.setScalar(0.01);
        break;
      }
      case 'bpool': {
        const m = place(new THREE.Mesh(discGeo, mat(0x5a0010, 0.7)));
        m.scale.setScalar(0.01);
        break;
      }
      case 'bring': {
        const wall = place(new THREE.Mesh(wallGeo, mat(0xe0402a, 0.45)));
        wall.position.y -= 0.14;
        place(new THREE.Mesh(ringGeo, mat(0xe0102f, 0.6)));
        break;
      }
      case 'bline': {
        const area = place(new THREE.Mesh(lineGeo, mat(RED, 0.16)));
        const fill = place(new THREE.Mesh(lineGeo, mat(RED, 0.42)));
        for (const m of [area, fill]) m.rotation.y = c;
        area.scale.set(3.2, 1, CHARGE_LEN);
        fill.scale.set(3.2, 1, 0.01);
        break;
      }
    }
    this.list.push(h);
  }

  update(dt: number): void {
    const targets = this.list.some((h) => h.authoritative) ? this.ctx.targets() : [];
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i];
      h.t += dt;
      let done = false;
      switch (h.kind) {
        case 'bwave': {
          const r = 2 + h.t * 13;
          h.meshes[0].scale.setScalar(r);
          (h.meshes[0].material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - Math.max(0, r / h.c - 0.7) / 0.3);
          if (h.authoritative) {
            for (const t of targets) {
              if (!t.alive || h.hit.has(t.id)) continue;
              const alt = t.pos.y - terrainHeight(t.pos.x, t.pos.z);
              const d = Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z);
              if (alt < 0.8 && Math.abs(d - r) < 1.1) {
                h.hit.add(t.id);
                this.ctx.damagePlayer(t.id, 18, h.pos);
              }
            }
          }
          done = r >= h.c;
          break;
        }
        case 'bbone':
        case 'bleap': {
          const dur = h.kind === 'bbone' ? BONE_DELAY : h.c;
          const r = h.kind === 'bbone' ? 2.4 : 6;
          h.meshes[1].scale.setScalar(Math.max(0.01, r * Math.min(1, h.t / dur)));
          if (h.kind === 'bbone' && h.t >= dur && h.meshes.length === 2) {
            // The bone spear drops.
            const spear = new THREE.Mesh(spearGeo, new THREE.MeshToonMaterial({ color: 0xe8e2d0 }));
            spear.rotation.x = Math.PI;
            spear.position.set(h.pos.x, terrainHeight(h.pos.x, h.pos.z) + 1.2, h.pos.z);
            this.ctx.scene.add(spear);
            h.meshes.push(spear);
            this.ctx.effects.shardBurst(h.pos.clone().setY(h.pos.y + 0.4), 14, 6, 0xe8e2d0);
            this.ctx.effects.ring(h.pos, 2.6, 0x111111, 0.35);
            this.ctx.audio.thud();
            if (h.authoritative) {
              for (const t of targets) {
                if (t.alive && Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z) < r) this.ctx.damagePlayer(t.id, 22, h.pos);
              }
            }
          }
          done = h.kind === 'bbone' ? h.t > dur + 1.2 : h.t > dur;
          break;
        }
        case 'bpool': {
          const grow = Math.min(1, h.t / 0.5), fade = Math.min(1, (h.c - h.t) / 0.8);
          h.meshes[0].scale.setScalar(Math.max(0.01, 3.2 * grow));
          (h.meshes[0].material as THREE.MeshBasicMaterial).opacity = 0.7 * Math.max(0, fade);
          if (Math.random() < dt * 6) this.ctx.effects.ember(h.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, 0.2, (Math.random() - 0.5) * 5)));
          h.tick -= dt;
          if (h.authoritative && h.tick <= 0) {
            h.tick = 0.5;
            for (const t of targets) {
              const alt = t.pos.y - terrainHeight(t.pos.x, t.pos.z);
              if (t.alive && alt < 1 && Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z) < 3.2) this.ctx.damagePlayer(t.id, 4, h.pos);
            }
          }
          done = h.t >= h.c;
          break;
        }
        case 'bring': {
          // The ring of fire closes in; outside it, the flames burn (D2).
          const r = ringRadius(h.t);
          for (const m of h.meshes) m.scale.set(r, 1, r);
          const fade = Math.min(1, h.t / 1.5, (h.c - h.t) / 1.5);
          (h.meshes[0].material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.max(0, fade);
          if (Math.random() < dt * 30) {
            const a = Math.random() * TAU;
            this.ctx.effects.ember(new THREE.Vector3(h.pos.x + Math.sin(a) * r, terrainHeight(h.pos.x + Math.sin(a) * r, h.pos.z + Math.cos(a) * r) + Math.random() * 2.5, h.pos.z + Math.cos(a) * r));
          }
          h.tick -= dt;
          if (h.authoritative && h.tick <= 0) {
            h.tick = 0.5;
            for (const t of targets) {
              if (t.alive && Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z) > r + 0.5) this.ctx.damagePlayer(t.id, 6, h.pos);
            }
          }
          done = h.t >= h.c;
          break;
        }
        case 'bline':
          h.meshes[1].scale.set(3.2, 1, Math.max(0.01, CHARGE_LEN * Math.min(1, h.t / LINE_TIME)));
          done = h.t > LINE_TIME + 0.9;
          break;
      }
      if (done) {
        for (const m of h.meshes) {
          this.ctx.scene.remove(m);
          (m.material as THREE.Material).dispose();
        }
        this.list.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const h of this.list) for (const m of h.meshes) {
      this.ctx.scene.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.list.length = 0;
  }
}

type Move = 'wave' | 'bone' | 'leap' | 'charge';

const MOVES: Record<ZoneId, Move[]> = {
  [ZoneId.Meadows]: ['bone', 'wave', 'bone'],
  [ZoneId.Lanka]: ['leap', 'wave', 'leap'],
  [ZoneId.Wonders]: ['charge', 'wave', 'charge'],
  [ZoneId.Highlands]: ['bone', 'charge', 'leap'],
  [ZoneId.Yamato]: ['leap', 'wave', 'charge'],
  [ZoneId.Joseon]: ['charge', 'bone', 'charge'],
  [ZoneId.Anuradhapura]: ['wave', 'leap', 'bone'],
  [ZoneId.SilkRoad]: ['charge', 'wave', 'leap'],
  [ZoneId.Angkor]: ['leap', 'bone', 'wave'],
  [ZoneId.Himalaya]: ['leap', 'charge', 'wave'],
  [ZoneId.Margin]: ['wave', 'bone', 'leap'],
  [ZoneId.Bagan]: ['charge', 'leap', 'bone'],
  [ZoneId.Lankapura]: ['wave', 'charge', 'leap'],
  [ZoneId.Kandy]: ['leap', 'wave', 'bone'],
  [ZoneId.Yala]: ['charge', 'wave', 'leap'],
  [ZoneId.China]: ['leap', 'charge', 'wave'],
  [ZoneId.Rus]: ['wave', 'leap', 'charge'],
  [ZoneId.Amazon]: ['wave', 'charge', 'leap'],
  [ZoneId.Rhine]: ['wave', 'leap', 'charge'],
  [ZoneId.Anatolia]: ['charge', 'wave', 'leap'],
  [ZoneId.Poland]: ['wave', 'charge', 'bone'],
  [ZoneId.France]: ['leap', 'charge', 'wave'],
  [ZoneId.Mexico]: ['charge', 'wave', 'bone'],
  [ZoneId.Ayutthaya]: ['wave', 'charge', 'leap'],
  [ZoneId.Nile]: ['charge', 'bone', 'wave'],
};

export const PHASE_LINES: Record<ZoneId, string[]> = {
  [ZoneId.Meadows]: ['', 'Maha Kola calls down the bone rain', 'Maha Kola is enraged'],
  [ZoneId.Lanka]: ['', 'Mahasona bares the Lion Gate’s fangs', 'Mahasona’s fury shakes the highlands'],
  [ZoneId.Wonders]: ['', 'The Ash Gladiator lowers his spear', 'The arena burns for the Ash Gladiator'],
  [ZoneId.Highlands]: ['', 'The Cailleach calls the winter down', 'The stones crack with the Cailleach’s frost'],
  [ZoneId.Yamato]: ['', 'Ō-Tengu beats the storm from his wings', 'The Field of Swords howls with Ō-Tengu’s gale'],
  [ZoneId.Joseon]: ['', 'Bulgasari swallows the iron of the fortress', 'Bulgasari’s iron hide glows red-hot'],
  [ZoneId.Anuradhapura]: ['', 'Riri Yaka drinks the red dust of the field', 'Riri Yaka’s blood-mask splits into a hundred faces'],
  [ZoneId.SilkRoad]: ['', 'Azhdaha coils the sand into a storm', 'The Singing Sands scream as Azhdaha breathes fire'],
  [ZoneId.Angkor]: ['', 'Kala Rahu opens his jaws to swallow the sun', 'The sky goes dark as Kala Rahu devours the light'],
  [ZoneId.Himalaya]: ['', 'The Migoi beats its chest and the snow answers', 'The Windhorse Plateau shakes under the Migoi’s avalanche roar'],
  [ZoneId.Margin]: ['', 'The Blot spreads across the Blank Page', 'The Blot soaks the whole page red'],
  [ZoneId.Bagan]: ['', 'Bilu Ma bares her fangs and the temple bells crack', 'Bilu Ma calls every ogre on the plain to her court'],
  [ZoneId.Lankapura]: ['', 'The Shadow splits into ten faces, and every one of them laughs', 'All ten faces scream at once and the court goes dark'],
  [ZoneId.Yala]: ['', 'The Salt Witch drags the sea back from the shore', 'A crust of salt hardens over her — only the cracks will take an arrow'],
  [ZoneId.China]: ['', 'Nian roars, and every lantern in the court gutters out', 'Nian’s hide hardens — only red fire and noise will drive it back'],
  [ZoneId.Rus]: ['', 'Koschei laughs, and the iron cages swing open', 'Koschei’s armour knits itself back together — strike while his death is in your hand'],
  [ZoneId.Amazon]: ['', 'Boiúna rears out of the river, and the water rises over the sandbar', 'Boiúna coils round her stolen colours — strike the scales that shine'],
  [ZoneId.Rhine]: ['', 'The Lorelei sings, and the river rises over the meadow', 'The Lorelei draws the Rhinegold round her like a cloak — strike while she sings'],
  [ZoneId.Anatolia]: ['', 'Tepegöz stamps, and the plain cracks open around you', 'Tepegöz shields his eye with his arm — strike when he lowers it'],
  [ZoneId.Poland]: ['', 'Smok Wawelski breathes smoke across the meadow — keep moving', 'Smok Wawelski coils round his cave mouth — strike his belly when he rears'],
  [ZoneId.France]: ['', 'The Beast howls, and the pines close in around you', 'The Beast circles you in the dark — strike when it leaps'],
  [ZoneId.Mexico]: ['', 'Cipactli thrashes its tail, and the lake floods the court', 'Cipactli opens its jaws wide — strike inside before they snap shut'],
  [ZoneId.Ayutthaya]: ['', 'Thuồng Luồng lashes its coils, and the tide floods the cove', 'Thuồng Luồng rears up to strike — the pearl is open to you now'],
  [ZoneId.Nile]: ['', 'Ammit roars, and the sand of the valley rises in a storm', 'Ammit lowers her jaws to swallow — strike her head before they close'],
  [ZoneId.Kandy]: ['', 'The Lamp-Eater swallows the glade’s last light', 'In the dark, only its stolen lanterns glow inside it'],
};

/**
 * Authority-side Warden brain (README §11.4): three HP phases with an
 * invulnerable roar between them, zone-specific signature moves on a
 * timer, arena hazards from phase two, and a rage speed-up in phase three.
 */
export class BossDirector {
  phase = 1;
  /** Speed multiplier (phase three). */
  rage = 1;
  private specialT = 7;
  private poolT = 10;
  private move: Move | null = null;
  private moveT = 0;
  private roarT = 0;
  private vulnerableT = 0;
  private moveIndex = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private chargeDir = new THREE.Vector3();
  private chargeHit = new Set<string>();
  /** Set pieces (D2): the arena's middle, the heart showing after a big attack, the kneel for the finishing blow. */
  private center: THREE.Vector3 | null = null;
  private exposedT = 0;
  finishT = 0;
  finished = false;
  /** Kneeling for the finishing blow, rising again, or the finishing blow itself. */
  onEvent: (kind: 'kneel' | 'rise' | 'finale', boss: Yaksha) => void = () => undefined;
  /** New Game+ (L2): the fourth phase, Ink Unbound, begins (the manager spills the echoes). */
  onUnbound: (boss: Yaksha) => void = () => undefined;
  /** Seconds into phase four (its weak point moves). */
  private unboundT = 0;

  constructor(
    private readonly ctx: GameContext,
    private readonly hazards: Hazards,
    private readonly zone: ZoneId,
    private readonly onPhase: (phase: number, boss: Yaksha) => void,
    /** New Game+ cycle: from NG+1 the fight has a fourth phase. */
    private readonly ngPlus = 0,
  ) {}

  /** The last phase (where the Warden kneels instead of dying). */
  get lastPhase(): number {
    return bossPhaseCount(this.ngPlus);
  }

  /** This moment's weak point: the phase's own, or in phase four one that moves every few seconds. */
  get weakPoint(): WeakPoint {
    return this.phase >= 4 ? unboundWeakPoint(this.unboundT) : weakPointFor(this.zone, this.phase);
  }

  private fx(f: FxKind, p: THREE.Vector3, c: number): void {
    this.ctx.send({ k: 'fx', f, p: [p.x, p.y, p.z], c });
  }

  private hazard(kind: HazardKind, p: THREE.Vector3, c: number): void {
    this.hazards.add(kind, p, c, true);
    this.fx(kind, p, c);
  }

  /** Damage multiplier: 0 while roaring between phases, 1.5 when stunned after a charge. */
  damageScale(): number {
    return this.roarT > 0 ? 0 : this.vulnerableT > 0 ? 1.5 : 1;
  }

  /** The heart shows: just after a big attack, or stunned after a charge (D2). */
  get exposed(): boolean {
    return this.exposedT > 0 || this.vulnerableT > 0;
  }

  /**
   * A blow against the Warden (D2): scaled by this phase's weak point; in
   * the last phase it kneels instead of dying, and only a headshot or a
   * blade then finishes it. Returns the damage to apply and whether this
   * was the finishing blow.
   */
  hit(e: Yaksha, dmg: number, h: { head: boolean; fromBehind: boolean; ink: number }): { dmg: number; finale: boolean } {
    if (this.finishT > 0) {
      if (!finisherLands(h.head, h.ink)) return { dmg: 0, finale: false };
      this.finished = true;
      this.finishT = 0;
      this.onEvent('finale', e);
      this.fx('bphase', e.pos, 5);
      return { dmg: e.hp + 1, finale: true };
    }
    const k = this.damageScale();
    if (k === 0) return { dmg: 0, finale: false };
    let out = dmg * k * weakMultiplier(this.weakPoint, { head: h.head, fromBehind: h.fromBehind, exposed: this.exposed });
    if (this.phase === this.lastPhase && !this.finished && e.hp - out < e.maxHp * FINISH_AT) {
      out = Math.max(0, e.hp - e.maxHp * FINISH_AT * 0.98);
      this.kneel(e);
    }
    return { dmg: out, finale: false };
  }

  private kneel(e: Yaksha): void {
    this.finishT = FINISH_WINDOW;
    this.move = null;
    e.vel.set(0, 0, 0);
    e.setState(AIState.Stagger);
    e.stateT = -FINISH_WINDOW;
    this.onEvent('kneel', e);
    this.fx('bphase', e.pos, 4);
  }

  /** The arena turns at a new phase: a ring of fire or a flood of ink (gales and darkness are drawn by every client). */
  private turnArena(e: Yaksha, phase: number): void {
    const c = this.center ?? e.pos;
    // Ink Unbound (phase four): both of the arena's turns at once.
    if (phase >= 4) {
      for (const p of [2, 3]) this.turnArenaEvent(c, arenaFor(this.zone, p));
      return;
    }
    this.turnArenaEvent(c, arenaFor(this.zone, phase));
  }

  private turnArenaEvent(c: THREE.Vector3, ev: ReturnType<typeof arenaFor>): void {
    if (ev === 'ring') this.hazard('bring', c, 60);
    else if (ev === 'flood') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + Math.random() * 0.4, d = 8 + Math.random() * 20;
        this.hazard('bpool', new THREE.Vector3(c.x + Math.sin(a) * d, c.y, c.z + Math.cos(a) * d), 40);
      }
    }
  }

  /**
   * Run the boss this frame. Returns true when a scripted move owns the
   * boss (the normal AI must not move it).
   */
  control(e: Yaksha, dt: number, targets: TargetInfo[]): boolean {
    if (!this.center) this.center = e.pos.clone();
    this.exposedT = Math.max(0, this.exposedT - dt);
    // Kneeling for the finishing blow: it rises again if nobody lands it (D2).
    if (this.finishT > 0) {
      this.finishT -= dt;
      e.vel.set(0, 0, 0);
      if (this.finishT <= 0) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * FINISH_RECOVER);
        this.roarT = 1.6;
        e.setState(AIState.Cast);
        this.onEvent('rise', e);
        this.fx('bphase', e.pos, 6);
      }
      return true;
    }
    // Phase transitions.
    const want = phaseFor(e.hp01, this.ngPlus);
    if (this.phase >= 4) this.unboundT += dt;
    if (want > this.phase) {
      this.phase = want;
      this.turnArena(e, want);
      this.roarT = 2.4;
      this.move = null;
      this.rage = want >= 4 ? 1.45 : want === 3 ? 1.3 : 1;
      if (want >= 4) {
        this.unboundT = 0;
        this.onUnbound(e);
      }
      e.setState(AIState.Cast);
      this.onPhase(want, e);
      // Phase four goes out as 7 (4–6 already mean kneel, finish and rise).
      this.fx('bphase', e.pos, want >= 4 ? 7 : want);
    }
    this.vulnerableT = Math.max(0, this.vulnerableT - dt);
    if (this.roarT > 0) {
      this.roarT -= dt;
      e.vel.set(0, 0, 0);
      if (this.roarT <= 0) {
        this.hazard('bwave', e.pos, 30);
        this.ctx.audio.slam();
        this.ctx.shake(0.5);
        e.setState(AIState.Chase);
      }
      return true;
    }

    // Ink pools from phase two.
    if (this.phase >= 2) {
      this.poolT -= dt;
      if (this.poolT <= 0) {
        this.poolT = this.phase >= 4 ? 5 : this.phase === 3 ? 7 : 10;
        for (const t of targets) {
          if (!t.alive || t.crow) continue;
          const a = Math.random() * TAU, d = 2 + Math.random() * 5;
          this.hazard('bpool', new THREE.Vector3(t.pos.x + Math.cos(a) * d, t.pos.y, t.pos.z + Math.sin(a) * d), 8);
        }
      }
    }

    if (!this.move) {
      this.specialT -= dt;
      const free = e.state === AIState.Chase || e.state === AIState.Circle || e.state === AIState.Idle;
      if (this.specialT > 0 || !free) return false;
      const target = this.nearest(e, targets);
      if (!target) return false;
      const list = MOVES[this.zone];
      this.move = list[this.moveIndex++ % list.length];
      this.moveT = 0;
      this.specialT = this.phase === 1 ? 9 : this.phase === 2 ? 7 : this.phase === 3 ? 5 : 4;
      this.start(e, target, targets);
    }
    this.moveT += dt;
    this.step(e, dt, targets);
    return true;
  }

  private nearest(e: Yaksha, targets: TargetInfo[]): TargetInfo | null {
    let best: TargetInfo | null = null, bd = 60;
    for (const t of targets) {
      if (!t.alive || t.crow) continue;
      const d = t.pos.distanceTo(e.pos);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  private start(e: Yaksha, target: TargetInfo, targets: TargetInfo[]): void {
    e.vel.set(0, 0, 0);
    e.setState(AIState.Cast);
    e.faceToward(target.pos.x, target.pos.z, 1, 60);
    this.ctx.audio.telegraph(1.1);
    switch (this.move) {
      case 'bone': {
        const n = this.phase === 1 ? 4 : this.phase === 2 ? 6 : 8;
        const alive = targets.filter((t) => t.alive && !t.crow);
        for (let i = 0; i < n; i++) {
          const t = alive[i % alive.length];
          const a = Math.random() * TAU, d = i < alive.length ? 0.5 : 2 + Math.random() * 6;
          this.hazard('bbone', new THREE.Vector3(t.pos.x + Math.cos(a) * d, t.pos.y, t.pos.z + Math.sin(a) * d), BONE_DELAY);
        }
        break;
      }
      case 'leap':
        this.from.copy(e.pos);
        this.to.set(target.pos.x, terrainHeight(target.pos.x, target.pos.z), target.pos.z);
        this.hazard('bleap', this.to, 1.5);
        break;
      case 'charge': {
        this.from.copy(e.pos);
        this.chargeDir.set(target.pos.x - e.pos.x, 0, target.pos.z - e.pos.z).normalize();
        this.chargeHit.clear();
        this.hazard('bline', e.pos, Math.atan2(this.chargeDir.x, this.chargeDir.z));
        break;
      }
      case 'wave':
        break;
    }
  }

  private step(e: Yaksha, dt: number, targets: TargetInfo[]): void {
    const t = this.moveT;
    const end = (): void => {
      this.move = null;
      // Spent after a big attack: its heart shows for a moment (D2).
      this.exposedT = EXPOSED_TIME;
      e.setState(AIState.Chase);
      e.pos.y = terrainHeight(e.pos.x, e.pos.z);
    };
    switch (this.move) {
      case 'wave':
        if (t >= 1.1) {
          this.hazard('bwave', e.pos, this.phase >= 3 ? 30 : 24);
          this.ctx.audio.slam();
          this.ctx.shake(0.4);
          end();
        }
        break;
      case 'bone':
        if (t >= 1.4) end();
        break;
      case 'leap': {
        // Crouch 0.5 s, fly 1 s on an arc, slam.
        if (t < 0.5) break;
        const k = Math.min(1, (t - 0.5) / 1.0);
        e.pos.lerpVectors(this.from, this.to, k);
        e.pos.y = terrainHeight(e.pos.x, e.pos.z) + Math.sin(k * Math.PI) * 9;
        if (k >= 1) {
          this.ctx.effects.ring(e.pos, 6, 0x111111, 0.5);
          this.ctx.effects.shardBurst(e.pos.clone().setY(e.pos.y + 0.4), 24, 9);
          this.ctx.audio.slam();
          this.ctx.shake(0.7);
          for (const p of targets) {
            if (p.alive && Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 6 && p.pos.y - terrainHeight(p.pos.x, p.pos.z) < 2) this.ctx.damagePlayer(p.id, 30, e.pos);
          }
          if (this.phase >= 2) this.hazard('bwave', e.pos, 14);
          end();
        }
        break;
      }
      case 'charge': {
        if (t < LINE_TIME) break;
        const k = (t - LINE_TIME) * 22;
        if (k < CHARGE_LEN) {
          e.pos.copy(this.from).addScaledVector(this.chargeDir, k);
          const blocked = this.ctx.world.colliders.resolve(e.pos, 0.4 * e.def.scale, 2 * e.def.scale);
          e.pos.y = terrainHeight(e.pos.x, e.pos.z);
          if (Math.random() < dt * 30) this.ctx.effects.dust(e.pos.clone(), 2, 2);
          for (const p of targets) {
            if (!p.alive || this.chargeHit.has(p.id)) continue;
            if (Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z) < 2.4) {
              this.chargeHit.add(p.id);
              this.ctx.damagePlayer(p.id, 28, e.pos);
            }
          }
          if (!blocked) break;
        }
        // Spent: open to punishment.
        this.vulnerableT = 2.2;
        this.ctx.shake(0.3);
        this.move = null;
        e.setState(AIState.Stagger);
        e.stateT = -1.7;
        break;
      }
    }
  }
}
