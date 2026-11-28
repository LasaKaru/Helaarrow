import * as THREE from 'three';
import type { DeathStyle } from '../../shared/feel';
import { HeroModel, styleScale } from '../characters/HeroModel';
import { HorseModel } from '../characters/HorseModel';
import { PetModel } from '../characters/PetModel';
import { ROLE_DEFS, ROLE_TUNING, type HumanRole } from '../../shared/factions';
import { torchLit } from '../../shared/morale';
import { POSE } from '../../shared/emotes';
import type { PlayerLook } from '../../shared/protocol';
import type { WeaponId } from '../../shared/weapons';
import { YakshaModel, yakshaStyle, type YakshaLook } from '../characters/YakshaModel';
import { defaultAnimInput, type AnimInput } from '../characters/Humanoid';
import type { FamilyDef } from '../../shared/families';
import { ENEMIES, EnemyKind, type EnemyDef } from '../../shared/rules';
import { terrainHeight } from '../../shared/terrain';
import { flat } from '../render/Materials';
import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import { MASKS, maskHp, type MaskDef } from '../../shared/masks';

export enum AIState {
  Spawn = 0,
  Chase = 1,
  Circle = 2,
  Windup = 3,
  Strike = 4,
  Recover = 5,
  Stagger = 6,
  Dead = 7,
  Idle = 8,
  /** Boss signature move or phase roar (scripted by the BossDirector). */
  Cast = 9,
  /** A person who has thrown down their weapon and kneels (X3). */
  Yield = 10,
}

/** Body, armour and crown of each kind (cutscene stand-ins wear the same, J1). */
export const YAKSHA_LOOKS: Record<EnemyKind, { body: number; armor: number; crown: number }> = {
  [EnemyKind.Grunt]: { body: 0xd4102a, armor: 0x8a8a92, crown: 6 },
  [EnemyKind.Brute]: { body: 0xb30d22, armor: 0x5a5a62, crown: 8 },
  [EnemyKind.Thrower]: { body: 0xe0304a, armor: 0xa8a8b0, crown: 5 },
  [EnemyKind.Warden]: { body: 0x8e0a1a, armor: 0x2e2e36, crown: 10 },
};

/** The Anime look's horde: grey-green hides and leather (the Warden darker and heavier). */
export const ANIME_YAKSHA_LOOKS: Record<EnemyKind, { body: number; armor: number; crown: number }> = {
  [EnemyKind.Grunt]: { body: 0x7d8670, armor: 0x6e5236, crown: 0 },
  [EnemyKind.Brute]: { body: 0x6b755f, armor: 0x5a4430, crown: 0 },
  [EnemyKind.Thrower]: { body: 0x8a9078, armor: 0x7a5c3c, crown: 0 },
  [EnemyKind.Warden]: { body: 0x56604c, armor: 0x3a2c22, crown: 0 },
};

/** One Yaksha: AI state + model + health bar. */
// Shared attack-telegraph decals: a full disc (slams) and a 140° sector (swings), lying flat.
const DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const SECTOR = new THREE.CircleGeometry(1, 24, -Math.PI / 2 - 1.22, 2.44).rotateX(-Math.PI / 2);
const teleMat = (opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
  color: 0xe0102f, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
});
const AREA_MAT = teleMat(0.16);
const WEAK_GEO = new THREE.SphereGeometry(1, 16, 12);
const FILL_MAT = teleMat(0.42);
// Role gear (X2): a round shield and a tall wooden pavise.
const SHIELD_GEO = new THREE.CylinderGeometry(0.34, 0.34, 0.05, 18).rotateX(Math.PI / 2);
const SHIELD_MATS = new Map<string, THREE.MeshLambertMaterial>();
const shieldMat = (c: string): THREE.MeshLambertMaterial => {
  let m = SHIELD_MATS.get(c);
  if (!m) SHIELD_MATS.set(c, (m = new THREE.MeshLambertMaterial({ color: c })));
  return m;
};
const PAVISE_GEO = new THREE.BoxGeometry(0.75, 1.3, 0.08);
const PAVISE_MAT = new THREE.MeshLambertMaterial({ color: 0x6a4a2a });
// A sentry's torch after dark (X3).
const TORCH_STICK = new THREE.CylinderGeometry(0.025, 0.03, 0.55, 6);
const TORCH_FLAME = new THREE.ConeGeometry(0.08, 0.26, 7);
const TORCH_WOOD = new THREE.MeshLambertMaterial({ color: 0x4a3222 });
const TORCH_FIRE = new THREE.MeshBasicMaterial({ color: 0xffa23a });

export class Yaksha {
  readonly def: EnemyDef;
  model: YakshaModel;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  hp: number;
  /** Max health (Kora masks raise it). */
  maxHp: number;
  /** Share of the usual kill shards, XP and drops (G26): arena foes re-fought on demand are worth less. */
  rewardScale = 1;
  /** Sanni mask id (-1 none), its remaining toughness and whether it broke. */
  mask = -1;
  maskHp = 0;
  maskBroken = false;
  state = AIState.Spawn;
  stateT = 0;
  targetId: string | null = null;
  hasToken = false;
  burning = 0;
  /** Ink marks (README §7.5): Azure soak and Dream seed timers, and a short reaction cooldown. */
  soak = 0;
  seed = 0;
  reactCool = 0;
  rooted = 0;
  stagger = 0;
  /** Stun seconds (crow swarm, thunder): frozen in place. */
  stun = 0;
  readonly impulse = new THREE.Vector3();
  siteId = -1;
  struck = false;
  cooldown = 0;
  lastHitBy = '';
  hitShowT = 0;
  /** Stealth (README §8.6): sentries must notice you before they hunt. */
  sentry = false;
  /** Awareness 0..1 (1 = spotted) and whether it is hunting. */
  alert = 0;
  aware = true;
  readonly home = new THREE.Vector3();
  readonly patrol = new THREE.Vector3();
  readonly lastSeen = new THREE.Vector3();
  /** Seconds left searching the last place it saw you; pause between patrol legs; line-of-sight cache. */
  searchT = 0;
  lostT = 0;
  pauseT = 0;
  losT = 0;
  losOk = false;
  suspicious = false;
  spottedAt = -99;
  /** Story bosses cannot be taken down in one blow. */
  noTakedown = false;
  /** Running for this point (a fleeing target); `escaped` once there. */
  fleeTo: THREE.Vector3 | null = null;
  /** Where its head turns (P1), while `looking`. */
  readonly lookAt = new THREE.Vector3();
  looking = false;
  /** How it dies (P2), chosen by the killing blow. */
  deathKind: DeathStyle | undefined = undefined;
  escaped = false;
  /** Shielded: hits glance off (boss summon phases). */
  invuln = false;
  /** Extra move-speed multiplier (boss phases). */
  speedMul = 1;
  /** How quickly an unaware sentry notices intruders (a raid planned for the change of the watch lowers it, X10). */
  watchMul = 1;
  /** Patrol route for a sentry (walks waypoint to waypoint instead of loitering). */
  route: THREE.Vector3[] | null = null;
  routeI = 0;
  /** Human body (Red Quill lieutenants) drawn instead of the ogre. */
  private human: HeroModel | null = null;
  /** A cutscene stand-in is playing this Yaksha (J5): it is not drawn. */
  private cineHidden = false;

  /** Hide while a cutscene's stand-in plays this Yaksha, or show again. */
  hide(on: boolean): void {
    this.cineHidden = on;
    this.model.root.visible = !on && !this.human;
    if (this.human) {
      this.human.root.visible = !on;
      this.human.cape.mesh.visible = !on;
    }
    if (this.horse) this.horse.root.visible = !on;
    if (this.beast) this.beast.root.visible = !on;
    if (on) this.bar.visible = false;
  }
  private readonly sceneRef: THREE.Object3D;
  /** Directional hit tilt in body space (decays). */
  private tiltX = 0;
  private teleArea: THREE.Mesh | null = null;
  private teleFill: THREE.Mesh | null = null;
  private tiltZ = 0;
  circleDir = Math.random() < 0.5 ? 1 : -1;
  /** Non-authority interpolation buffer. */
  readonly netFrom = new THREE.Vector3();
  readonly netTo = new THREE.Vector3();
  netFromYaw = 0;
  netToYaw = 0;
  netT = 1;
  netHp01 = 1;
  removed = false;
  private readonly anim: AnimInput;
  private readonly bar: THREE.Group;
  private readonly barFill: THREE.Mesh;
  private flinch = 0;

  /** Eastern family (F26): its look, name and trait (null for Sanni Yakshas and Wardens). */
  family: FamilyDef | null;
  /** Family trait state: blink cooldown, skin shed. */
  blinkT = 3 + Math.random() * 3;
  shed = false;
  /** Squad tactics (D1): the flanking slot to hold (null: press straight in), falling back, cover. */
  squadSlot: THREE.Vector3 | null = null;
  /** Nailed to a wall by a trick shot (D3). */
  pinned = false;
  retreatT = 0;
  retreated = false;
  /** Hit-and-run doctrines back off after a blow. */
  backoffT = 0;
  coverAt: THREE.Vector3 | null = null;
  coverT = Math.random() * 2;
  /** A thrower's line of sight to its target (checked a few times a second). */
  shotClear = true;
  shotT = 0;
  /** Rival archer (F31): looses arrows instead of rocks; resists arrows; leaps away when crowded. */
  archer: { damage: number } | null = null;
  /** Faction human (X1): packed faction and role (0 = none), sent to co-op clients so they draw the same person. */
  humanCode = 0;
  /** Its fighting role (X2), and the role's gear and state. */
  role: HumanRole | null = null;
  /** Shield (X2): what it can still soak before it splinters. */
  shieldHp = 0;
  /** Pavise (X2): planted while a crossbow reloads; what it can still soak. */
  paviseHp = 0;
  /** Archer sidestep and spear brace cooldowns, the captain's next call. */
  dodgeT = 0;
  braceT = 0;
  callT = 0;
  /** A brace is set: the next blow comes fast and hard. */
  bracing = false;
  private shield: THREE.Mesh | null = null;
  private pavise: THREE.Mesh | null = null;
  private horse: HorseModel | null = null;
  private beast: PetModel | null = null;
  /** Riders on the ground after a bad hit (the horse bolts). */
  dismounted = false;
  /** Jiangshi (X5): already rose once. Leshy: when it was last hurt. */
  risen = false;
  hurtAt = -99;
  /** Blows land this much harder (a raging warlord, X4). */
  dmgMul = 1;
  /** A warlord (X4): its name shows over the fight and it cannot be taken down in one blow. */
  warlord = false;
  /** Morale (X3): where it started, where it is, whether the badly-hurt blow has been felt. */
  morale = 1;
  moraleBase = 1;
  hurtNoted = false;
  /** Broke and ran (X3); `fled` once it got away. */
  routed = false;
  routedAt = 0;
  fled = false;
  private torch: THREE.Group | null = null;
  /** How dark it is (set each frame by the enemy manager): sentries light torches (X3). */
  static night = 0;
  warded = false;
  wary = false;
  evadeT = 0;

  constructor(readonly id: number, readonly kind: EnemyKind, scene: THREE.Object3D, family: FamilyDef | null = null) {
    this.def = ENEMIES[kind];
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.family = kind === EnemyKind.Warden ? null : family;
    this.anime = yakshaStyle.anime;
    this.model = YakshaModel.take(this.bodyLook());
    scene.add(this.model.root);
    this.sceneRef = scene;
    const slam = kind === EnemyKind.Brute || kind === EnemyKind.Warden;
    if (kind !== EnemyKind.Thrower) {
      const geo = slam ? DISC : SECTOR;
      this.teleArea = new THREE.Mesh(geo, AREA_MAT);
      this.teleFill = new THREE.Mesh(geo, FILL_MAT);
      for (const m of [this.teleArea, this.teleFill]) {
        m.visible = false;
        m.renderOrder = 3;
        m.frustumCulled = false;
        scene.add(m);
      }
    }
    this.anim = defaultAnimInput(terrainHeight);

    // Billboard health bar (yellow-green fill, ref 16 s).
    this.bar = new THREE.Group();
    const w = 0.9 * Math.min(2, this.def.scale);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, 0.12), flat(0x111111, THREE.DoubleSide));
    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.07), flat(0xc8d43a, THREE.DoubleSide));
    this.barFill.position.z = 0.002;
    this.barFill.geometry.translate(w / 2, 0, 0);
    this.barFill.position.x = -w / 2;
    this.bar.add(bg, this.barFill);
    this.bar.visible = this.def.elite;
    scene.add(this.bar);
  }

  get alive(): boolean {
    return this.state !== AIState.Dead;
  }

  /** The mask def while it is still intact. */
  get maskDef(): MaskDef | null {
    return this.mask >= 0 && !this.maskBroken ? MASKS[this.mask] : null;
  }

  /** Wear a human body (Act V lieutenants): the ogre is hidden and a hero rig plays its moves. */
  setHuman(look: PlayerLook, weapon: WeaponId | null, scale = 1.1): void {
    if (this.human) return;
    const h = new HeroModel(look);
    if (weapon) h.setWeapon(weapon);
    h.freeze();
    h.rig.socketL.visible = weapon === 'bow';
    h.addTo(this.sceneRef);
    h.root.scale.setScalar(styleScale(scale));
    this.human = h;
    this.model.root.visible = false;
  }

  /** A musketeer's long gun in place of the bow (V6). */
  carryGun(): void {
    this.human?.setGun();
  }

  /** Move the mouth while a bark is spoken. */
  talk(seconds: number): void {
    if (this.human) this.human.talk(seconds);
    else this.model.talk(seconds);
  }

  get isHuman(): boolean {
    return this.human !== null || this.beast !== null;
  }

  /** A round shield on the left forearm (X2). */
  addShield(colour: string, hp: number): void {
    if (!this.human || this.shield) return;
    const m = new THREE.Mesh(SHIELD_GEO, shieldMat(colour));
    m.position.set(0.06, -0.05, 0.08);
    m.rotation.set(0, Math.PI / 2, 0);
    this.human.rig.foreArmL.add(m);
    this.shield = m;
    this.shieldHp = hp;
  }

  /** W4: the drum's beat lifting this fighter (seconds left), and a cannoneer's gun. */
  beatT = 0;
  cannon: THREE.Group | null = null;
  private cannonKick = 0;

  /**
   * What a W4 role carries: a grenadier's bomb and bandolier, a war-drummer's drum and sticks,
   * a brute's helmet (his tower shield comes with addShield), a cannoneer's linstock and gun.
   */
  carry(role: string): void {
    const h = this.human;
    if (!h) return;
    const r = h.rig;
    const mesh = (geo: THREE.BufferGeometry, color: number, parent: THREE.Object3D, x: number, y: number, z: number, rx = 0, rz = 0): THREE.Mesh => {
      const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color }));
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    if (role === 'grenadier') {
      // A bomb in the throwing hand, fuse up, and three more across the chest.
      mesh(new THREE.SphereGeometry(0.085, 10, 8), 0x1a1a1e, r.handR, 0, -0.06, 0.02);
      mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 4), 0xd8a050, r.handR, 0, 0.01, 0.02);
      mesh(new THREE.TorusGeometry(0.17, 0.018, 4, 18, Math.PI), 0x5a3a22, r.chest, 0, 0.1, 0.02, 0, 0.7);
      for (const k of [-1, 0, 1]) mesh(new THREE.SphereGeometry(0.05, 8, 6), 0x1a1a1e, r.chest, k * 0.07, 0.12 + k * 0.05, 0.14);
    } else if (role === 'drummer') {
      // A red war drum slung at the hip, heads up and out, and a stick in each hand.
      const drum = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 14), 0xa0161e, r.hips, 0, 0.0, 0.26, 1.2);
      for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.02, 14), 0xeee4cc, drum, 0, s * 0.135, 0);
      mesh(new THREE.TorusGeometry(0.205, 0.012, 4, 16), 0xd8a830, drum, 0, 0, 0, Math.PI / 2);
      for (const hand of [r.handL, r.handR]) {
        mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 5), 0x8a6a44, hand, 0, -0.12, 0.06, 1.2);
        mesh(new THREE.SphereGeometry(0.03, 6, 4), 0xeee4cc, hand, 0, -0.28, 0.16);
      }
    } else if (role === 'brute') {
      // An iron helmet with a nose guard.
      mesh(new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x5a5a62, r.head, 0, 0.1, 0);
      mesh(new THREE.BoxGeometry(0.02, 0.09, 0.02), 0x5a5a62, r.head, 0, 0.04, 0.13);
    } else if (role === 'cannoneer') {
      // The linstock: a pole with a smouldering match at its tip.
      mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.9, 5), 0x6a4a2a, r.handR, 0, -0.1, 0.05, 0.4);
      mesh(new THREE.SphereGeometry(0.02, 6, 4), 0xff6a1a, r.handR, 0, 0.32, 0.22);
      // The gun on its carriage, beside him in the world.
      const g = new THREE.Group();
      const iron = new THREE.MeshToonMaterial({ color: 0x2a2a30 }), oak = new THREE.MeshToonMaterial({ color: 0x6a4a2a });
      const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0): void => {
        const o = new THREE.Mesh(geo, m);
        o.position.set(x, y, z);
        o.rotation.set(rx, 0, rz);
        o.castShadow = true;
        g.add(o);
      };
      part(new THREE.CylinderGeometry(0.13, 0.19, 1.7, 12), iron, 0, 0.72, 0.2, Math.PI / 2 - 0.12);
      part(new THREE.TorusGeometry(0.15, 0.03, 6, 14), iron, 0, 0.82, 1.02, -0.12);
      part(new THREE.SphereGeometry(0.12, 8, 6), iron, 0, 0.62, -0.62);
      part(new THREE.BoxGeometry(0.5, 0.22, 1.3), oak, 0, 0.45, -0.05);
      for (const s of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 14), oak, s * 0.32, 0.36, 0.05, 0, Math.PI / 2);
        part(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), iron, s * 0.37, 0.36, 0.05, 0, Math.PI / 2);
      }
      part(new THREE.BoxGeometry(0.16, 0.12, 0.9), oak, 0, 0.12, -0.9, -0.25);
      this.sceneRef.add(g);
      this.cannon = g;
    }
  }

  /** The cannon kicks back as it fires (W4). */
  fireCannon(): void {
    this.cannonKick = 1;
  }

  /** Where a cannon's muzzle is, and which way it points (W4). */
  cannonMuzzle(out: THREE.Vector3): THREE.Vector3 {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    return out.set(this.pos.x + fx * 2.75, this.pos.y + 0.95, this.pos.z + fz * 2.75);
  }

  /** The shield splinters (X2). */
  breakShield(): void {
    if (!this.shield) return;
    this.shield.parent?.remove(this.shield);
    this.shield = null;
    this.shieldHp = 0;
  }

  get hasShield(): boolean {
    return this.shield !== null && this.shieldHp > 0;
  }

  /** A saddled horse under a rider (X2). */
  mount(coat: number): void {
    if (!this.human || this.horse) return;
    this.horse = new HorseModel({ coat, mane: 0x1a1210, tack: 'saddle', tackColor: 0x3a2214 });
    this.sceneRef.add(this.horse.root);
  }

  get mounted(): boolean {
    return this.horse !== null;
  }

  /** The rider comes down; the horse bolts and is gone (X2). */
  dismount(): void {
    if (!this.horse) return;
    this.sceneRef.remove(this.horse.root);
    this.horse.dispose();
    this.horse = null;
    this.dismounted = true;
    // On foot it is no faster than anyone else.
    this.speedMul *= ROLE_TUNING.rider.footSpeed / ROLE_DEFS.rider.speed;
  }

  /** A four-legged body instead of a person (X2: a scout's hound). */
  setBeast(): void {
    if (this.human || this.beast) return;
    this.beast = new PetModel('dog');
    this.beast.root.scale.setScalar(1.35);
    this.sceneRef.add(this.beast.root);
    this.model.root.visible = false;
  }

  /** Pavise planted in front while reloading (X2). */
  get paviseUp(): boolean {
    return this.pavise !== null && this.pavise.visible && this.paviseHp > 0;
  }

  /** Crossbowmen carry a pavise; it shows while they stand to shoot and reload. */
  addPavise(hp: number): void {
    if (this.pavise) return;
    const m = new THREE.Mesh(PAVISE_GEO, PAVISE_MAT);
    m.visible = false;
    m.castShadow = true;
    this.sceneRef.add(m);
    this.pavise = m;
    this.paviseHp = hp;
  }

  breakPavise(): void {
    if (!this.pavise) return;
    this.sceneRef.remove(this.pavise);
    this.pavise = null;
    this.paviseHp = 0;
  }

  /** Drawn as the Anime look's horde (set when the body was made). */
  private anime: boolean;

  /** The body this Yaksha wears in the current look. */
  private bodyLook(): YakshaLook {
    const anime = this.anime, kind = this.kind;
    // The Anime look: the horde from the reference film, grey-green and tusked; families keep their own colours.
    const look = anime ? ANIME_YAKSHA_LOOKS[kind] : YAKSHA_LOOKS[kind];
    const fam = (this.family?.looks as [number, number][] | undefined)?.[kind];
    return {
      scale: this.def.scale, body: fam?.[0] ?? look.body, armor: fam?.[1] ?? look.armor,
      weapon: kind === EnemyKind.Thrower ? 'rock' : 'club', crownSpikes: this.family || anime ? 0 : look.crown,
      head: this.family?.head ?? (anime ? 'mane' : undefined), tusks: anime,
      // Goblin raiders now (a rigged model with its own axe): the rank and file, the club brutes (a big goblin, by
      // the brute's scale) and the throwers. The Warden, a boss, keeps its own body.
      ...(kind !== EnemyKind.Warden ? { model: 'goblin' as const } : {}),
    };
  }

  /**
   * The look changed mid-game: change into the new look's body in place, keeping where it stands, its
   * mask, its weak point and whether it is shown. Returns false when nothing needed to change.
   */
  restyle(): boolean {
    if (this.anime === yakshaStyle.anime || this.removed) return false;
    this.anime = yakshaStyle.anime;
    const old = this.model;
    const next = YakshaModel.take(this.bodyLook());
    next.root.position.copy(old.root.position);
    next.root.quaternion.copy(old.root.quaternion);
    next.root.visible = old.root.visible;
    if (this.weak) next.root.add(this.weak);
    old.root.parent?.add(next.root);
    old.root.removeFromParent();
    this.model = next;
    if (this.mask >= 0) {
      next.setMask(MASKS[this.mask]);
      if (this.maskBroken) next.breakMask();
    }
    YakshaModel.give(old);
    return true;
  }

  setMask(id: number): void {
    const def = MASKS[id];
    if (!def || this.mask >= 0) return;
    this.mask = id;
    this.maskHp = maskHp(this.def.scale);
    this.model.setMask(def);
    if (def.trait === 'tough') {
      this.maxHp = this.def.hp * 1.6;
      this.hp = this.maxHp * this.hp01Raw;
    }
  }

  private get hp01Raw(): number {
    return clamp(this.hp / this.def.hp, 0, 1);
  }

  breakMask(): void {
    if (this.mask < 0 || this.maskBroken) return;
    this.maskBroken = true;
    this.model.breakMask();
  }

  get hp01(): number {
    return clamp(this.hp / this.maxHp, 0, 1);
  }

  setState(s: AIState): void {
    this.state = s;
    this.stateT = 0;
    this.struck = false;
  }

  /** Lean away from a hit coming along world direction `dir`. */
  /** Direction of the last hit (world) and how hard: a killing blow topples the body that way. */
  private readonly lastHitDir = new THREE.Vector3(0, 0, -1);
  private lastHitPower = 0;

  hitReact(dir: THREE.Vector3, strength: number): void {
    this.lastHitDir.set(dir.x, 0, dir.z);
    if (this.lastHitDir.lengthSq() > 1e-6) this.lastHitDir.normalize();
    this.lastHitPower = strength;
    const s = strength / Math.max(1, this.def.scale);
    this.tiltZ += (dir.x * Math.sin(this.yaw) + dir.z * Math.cos(this.yaw)) * s;
    this.tiltX += (dir.x * Math.cos(this.yaw) - dir.z * Math.sin(this.yaw)) * s;
    this.tiltX = clamp(this.tiltX, -0.6, 0.6);
    this.tiltZ = clamp(this.tiltZ, -0.6, 0.6);
  }

  flinchNow(): void {
    this.flinch = 1;
    this.hitShowT = 3;
    this.model.hitFlash();
  }

  /** Body capsule for hit tests. */
  capsule(): { x: number; z: number; y0: number; y1: number; r: number } {
    const s = this.def.scale;
    return { x: this.pos.x, z: this.pos.z, y0: this.pos.y + 0.25 * s, y1: this.pos.y + 1.55 * s, r: 0.3 * s };
  }

  private readonly _head = new THREE.Vector3();
  headCenter(): THREE.Vector3 {
    this.model.rig.headWorld(this._head);
    this._head.y += 0.08 * this.def.scale;
    return this._head;
  }

  get headRadius(): number {
    // A chunky Yaksha's head is drawn bigger; the hit area grows less, so headshots stay a skill.
    return 0.17 * this.def.scale * (this.model.chunky ? 1.22 : 1);
  }

  /** Drive model animation from AI state. */
  animate(dt: number, camera: THREE.Camera): void {
    const a = this.anim;
    const d = this.def;
    a.dt = dt;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    a.speed = this.state === AIState.Dead ? 0 : sp;
    a.moveX = 0;
    a.moveZ = 1;
    if (sp > 0.1) {
      const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
      a.moveX = (this.vel.x * c + this.vel.z * s) / sp;
      a.moveZ = (-this.vel.x * s + this.vel.z * c) / sp;
    }
    a.grounded = true;
    const isThrower = this.kind === EnemyKind.Thrower;
    a.upper = isThrower ? 'throw' : 'club';
    a.actionStage = 0;
    a.action = 0;
    if (this.state === AIState.Cast) {
      a.actionStage = 1;
      a.action = clamp(this.stateT / 0.4, 0, 1);
    } else if (this.state === AIState.Windup) {
      a.actionStage = 1;
      a.action = clamp(this.stateT / d.windup, 0, 1);
    } else if (this.state === AIState.Strike) {
      a.actionStage = 2;
      a.action = clamp(this.stateT / d.strike, 0, 1);
    } else if (this.state === AIState.Recover) {
      a.actionStage = 3;
      a.action = clamp(this.stateT / d.recover, 0, 1);
    }
    this.flinch = damp(this.flinch, 0, 5, dt);
    a.flinch = Math.max(this.flinch, this.state === AIState.Stagger ? 0.8 : 0);
    // Pinned to a wall by the arrow that banished it (D3): it sags there instead of falling.
    a.fall = this.state === AIState.Dead ? clamp(this.stateT / 0.55, 0, this.pinned ? 0.22 : 1) : 0;
    a.deathKind = this.state === AIState.Dead ? this.deathKind : undefined;
    // Which way the last blow came from (body-relative), for hit reactions that turn with it.
    {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      a.hitDir = Math.atan2(this.lastHitDir.x * fz - this.lastHitDir.z * fx, -(this.lastHitDir.x * fx + this.lastHitDir.z * fz));
    }
    let lift = 0;
    if (this.state === AIState.Dead && this.deathKind === 'crumple' && !this.pinned) {
      // Sink to the knees, then pitch forward.
      a.fall = clamp((this.stateT - 0.35) / 0.5, 0, 1);
      a.crouch = clamp(this.stateT / 0.3, 0, 1);
    }
    if (this.state === AIState.Dead && this.deathKind === 'launch' && !this.pinned && this.stateT < 0.6) lift = Math.sin((this.stateT / 0.6) * Math.PI) * 0.7 / Math.max(1, this.def.scale * 0.8);
    if (this.state === AIState.Dead) {
      // Topple away from the killing blow (body-relative), sliding a little on a heavy hit.
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const lx = this.lastHitDir.x * fz - this.lastHitDir.z * fx, lz = this.lastHitDir.x * fx + this.lastHitDir.z * fz;
      a.fallDir = this.deathKind === 'crumple' ? Math.PI : Math.atan2(lx, -lz);
      if (this.deathKind === 'launch' && this.stateT < 0.5 && !this.pinned) this.pos.addScaledVector(this.lastHitDir, dt * 5 * (1 - this.stateT / 0.5) / Math.max(1, this.def.scale));
      if (this.stateT < 0.35 && !this.pinned) this.pos.addScaledVector(this.lastHitDir, dt * (1 - this.stateT / 0.35) * (1.5 + this.lastHitPower * 6) / Math.max(1, this.def.scale));
    }
    if (!(this.state === AIState.Dead && this.deathKind === 'crumple')) a.crouch = this.state === AIState.Spawn ? 1 - clamp(this.stateT / 1.0, 0, 1) : 0;
    a.aimPitch = 0;
    a.lookYaw = 0;
    a.lookAt = this.looking && this.alive ? this.lookAt : null;
    a.noClip = this.pinned;
    const root = this.model.root;
    root.position.copy(this.pos);
    root.position.y += lift;
    if (this.state === AIState.Spawn) root.position.y -= (1 - clamp(this.stateT / 0.8, 0, 1)) * 2.2 * d.scale;
    if (this.state === AIState.Dead && this.stateT > 1.6) {
      const k = clamp((this.stateT - 1.6) / 0.6, 0, 1);
      root.scale.setScalar(d.scale * (1 - k * 0.9));
      root.position.y -= k * 0.4;
    }
    // Attack telegraph: the danger zone fills in red as the wind-up completes.
    const winding = this.state === AIState.Windup && this.alive;
    this.model.telegraph = winding ? clamp(this.stateT / d.windup, 0, 1) : this.state === AIState.Strike ? 1 : this.state === AIState.Cast ? 0.7 + 0.3 * Math.sin(this.stateT * 12) : 0;
    if (this.teleArea && this.teleFill) {
      const show = winding || (this.state === AIState.Strike && this.stateT < d.strike * 0.6);
      this.teleArea.visible = this.teleFill.visible = show;
      if (show) {
        const slam = this.kind === EnemyKind.Brute || this.kind === EnemyKind.Warden;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const cx = slam ? this.pos.x + fx * d.reach * 0.55 : this.pos.x;
        const cz = slam ? this.pos.z + fz * d.reach * 0.55 : this.pos.z;
        const r = slam ? d.reach * 0.85 : d.reach + 0.3;
        const k = winding ? clamp(this.stateT / d.windup, 0, 1) : 1;
        for (const m of [this.teleArea, this.teleFill]) {
          m.position.set(cx, terrainHeight(cx, cz) + 0.12, cz);
          m.rotation.y = this.yaw;
        }
        this.teleArea.scale.setScalar(r);
        this.teleFill.scale.setScalar(Math.max(0.01, r * k));
      }
    }
    this.tiltX = damp(this.tiltX, 0, 7, dt);
    this.tiltZ = damp(this.tiltZ, 0, 7, dt);
    root.rotation.set(this.tiltZ, this.yaw, -this.tiltX, 'YXZ');
    this.model.update(a, this.burning > 0);
    if (this.human) {
      const h = this.human;
      h.root.position.copy(root.position);
      h.root.rotation.copy(root.rotation);
      const s = h.root.scale.x;
      const ha: AnimInput = { ...a, speed: a.speed / s, upper: a.upper === 'club' ? 'melee' : a.upper, melee: 'slash', hitAt: 0.5 };
      if (a.upper === 'club') ha.action = a.actionStage === 1 ? a.action * 0.45 : a.actionStage === 2 ? 0.45 + a.action * 0.35 : a.actionStage === 3 ? 0.8 + a.action * 0.2 : 0;
      // A rider sits the saddle with the reins in both hands (X2); badly hurt, the horse bolts.
      if (this.horse && this.alive && this.hp01 < ROLE_TUNING.rider.dismountAt) this.dismount();
      if (this.horse) {
        const hr = this.horse.root;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
        // The same ride height and seat as the player's horse (VehicleModels: ride 0.4, seat 1.68 up, 0.02 back).
        hr.position.copy(root.position);
        hr.position.y += 0.4;
        hr.rotation.set(0, this.yaw, 0);
        this.horse.update(dt, this.alive ? Math.hypot(this.vel.x, this.vel.z) : 0);
        h.root.position.set(hr.position.x - fx * 0.02, hr.position.y + ROLE_TUNING.rider.saddle, hr.position.z - fz * 0.02);
        const y = h.root.position.y + 0.85;
        ha.seated = {
          handL: new THREE.Vector3(h.root.position.x + fx * 0.4 + rx * 0.14, y, h.root.position.z + fz * 0.4 + rz * 0.14),
          handR: new THREE.Vector3(h.root.position.x + fx * 0.4 - rx * 0.14, y, h.root.position.z + fz * 0.4 - rz * 0.14),
        };
        ha.speed = 0;
        if (!this.alive) this.dismount();
      }
      // Kneeling with hands up, weapon dropped (X3).
      if (this.state === AIState.Yield) {
        ha.emote = POSE.cower;
        ha.emoteT = this.stateT;
        ha.speed = 0;
        ha.action = 0;
      }
      // A musketeer reloads between shots (V8): the gun stands upright and the ramrod goes down the barrel.
      if (this.role === 'gunner') {
        const reloading = this.alive && this.state !== AIState.Yield && this.cooldown > 0.35
          && this.state !== AIState.Windup && this.state !== AIState.Strike && this.state !== AIState.Recover;
        h.setReload(reloading ? clamp(1 - (this.cooldown - 0.35) / (ROLE_TUNING.gunner.reload - 0.35), 0, 1) : null);
        if (reloading) ha.upper = 'relaxed';
      }
      h.update(ha, new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), false);
      // The cannon stands just in front of its crewman, laid on whatever he faces (W4).
      if (this.cannon) {
        this.cannonKick = Math.max(0, this.cannonKick - dt * 2.5);
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), back = this.cannonKick * this.cannonKick * 0.5;
        this.cannon.position.set(this.pos.x + fx * (1.6 - back), this.pos.y, this.pos.z + fz * (1.6 - back));
        this.cannon.rotation.y = this.yaw;
      }
      // A torch in the free hand after dark (X3).
      const torchHand = this.role !== null && this.role !== 'shield' && this.role !== 'archer' && this.role !== 'crossbow' && this.role !== 'gunner' && this.role !== 'fire';
      const lit = torchHand && this.alive && this.state !== AIState.Yield && !this.cineHidden && torchLit(Yaksha.night, this.role!);
      if (lit && !this.torch) {
        this.torch = new THREE.Group();
        const stick = new THREE.Mesh(TORCH_STICK, TORCH_WOOD);
        stick.position.y = -0.05;
        const flame = new THREE.Mesh(TORCH_FLAME, TORCH_FIRE);
        flame.position.y = 0.32;
        this.torch.add(stick, flame);
        this.torch.position.set(0, -0.06, 0.04);
        h.rig.handL.add(this.torch);
      }
      if (this.torch) {
        this.torch.visible = lit;
        if (lit) this.torch.children[1].scale.set(1, 0.85 + Math.sin(this.stateT * 11 + this.id) * 0.15, 1);
      }
    }
    if (this.beast) {
      this.beast.root.position.copy(root.position);
      this.beast.root.rotation.set(this.alive ? 0 : Math.PI / 2, this.yaw, 0, 'YXZ');
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const pose = !this.alive ? 'stand' : this.state === AIState.Windup || this.state === AIState.Strike ? 'alert' : sp > 3 ? 'run' : sp > 0.4 ? 'walk' : 'stand';
      this.beast.update(dt, sp, pose);
    }
    // The pavise stands in front of a crossbowman while it aims and reloads (X2).
    if (this.pavise) {
      const planted = this.alive && this.paviseHp > 0 && (this.state === AIState.Windup || this.state === AIState.Strike || this.state === AIState.Recover || (this.cooldown > 0.3 && Math.hypot(this.vel.x, this.vel.z) < 0.8));
      this.pavise.visible = planted && !this.cineHidden;
      if (planted) {
        const px = this.pos.x + Math.sin(this.yaw) * 0.85, pz = this.pos.z + Math.cos(this.yaw) * 0.85;
        this.pavise.position.set(px, terrainHeight(px, pz) + 0.65, pz);
        this.pavise.rotation.set(-0.12, this.yaw, 0, 'YXZ');
      }
    }

    // Health bar.
    this.hitShowT = Math.max(0, this.hitShowT - dt);
    this.bar.visible = !this.cineHidden && this.alive && (d.elite || this.mask >= 0 || this.hitShowT > 0) && this.state !== AIState.Spawn;
    if (this.bar.visible) {
      this.bar.position.copy(this.pos);
      this.bar.position.y += this.human ? 2.25 * this.human.root.scale.x : 2.35 * d.scale + 0.15;
      this.bar.quaternion.copy(camera.quaternion);
      this.barFill.scale.x = Math.max(0.001, this.hp01);
    }
  }

  /** Interpolate toward the latest snapshot (non-authority clients). */
  interpolate(dt: number): void {
    this.netT = Math.min(1, this.netT + dt / 0.1);
    const prev = this.pos.clone();
    this.pos.lerpVectors(this.netFrom, this.netTo, this.netT);
    this.yaw = this.netFromYaw + wrapAngle(this.netToYaw - this.netFromYaw) * this.netT;
    if (dt > 0) this.vel.subVectors(this.pos, prev).divideScalar(dt);
    this.vel.y = 0;
    this.stateT += dt;
    this.burning = Math.max(0, this.burning - dt);
    this.soak = Math.max(0, this.soak - dt);
    this.seed = Math.max(0, this.seed - dt);
  }

  faceToward(x: number, z: number, dt: number, rate = 8): void {
    this.yaw = dampAngle(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z), rate, dt);
  }

  /** The glowing weak point on a Warden (D2), made on first use. */
  private weak: THREE.Mesh | null = null;
  private weakPulse = 0;

  /** Show this phase's weak point: on the head, in a crack down the back, or the ink heart in its chest. */
  showWeakPoint(w: 'head' | 'back' | 'core', glow: number, dt: number): void {
    if (!this.weak) {
      this.weak = new THREE.Mesh(WEAK_GEO, new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.weak.renderOrder = 4;
      this.model.root.add(this.weak);
    }
    const s = this.def.scale;
    const at = w === 'head' ? [0, 1.78, 0.16] : w === 'back' ? [0, 1.2, -0.34] : [0, 1.12, 0.32];
    this.weak.position.set(at[0] * s, at[1] * s, at[2] * s);
    this.weakPulse += dt * (glow > 0.9 ? 9 : 4);
    const k = glow * (0.75 + 0.25 * Math.sin(this.weakPulse));
    (this.weak.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.55 * k;
    this.weak.scale.setScalar((w === 'core' ? 0.3 : 0.22) * s * (0.8 + 0.4 * k));
    this.weak.visible = !this.cineHidden;
  }

  dispose(scene: THREE.Object3D): void {
    scene.remove(this.model.root);
    if (this.human) {
      this.human.removeFrom(this.sceneRef);
      this.human.dispose();
      this.human = null;
    }
    this.dismount();
    this.breakPavise();
    if (this.cannon) {
      this.sceneRef.remove(this.cannon);
      this.cannon.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      this.cannon = null;
    }
    if (this.beast) {
      this.sceneRef.remove(this.beast.root);
      this.beast.dispose();
      this.beast = null;
    }
    if (this.teleArea) scene.remove(this.teleArea);
    if (this.teleFill) scene.remove(this.teleFill);
    scene.remove(this.bar);
    YakshaModel.give(this.model);
    for (const c of this.bar.children) (c as THREE.Mesh).geometry.dispose();
    this.removed = true;
  }
}
